#!/usr/bin/env python3
"""Generuje nagrania lektora (MP3) dla wszystkich fraz gry i sprawdza je rozpoznawaniem mowy.

Przygotowanie (raz):
    python3 -m venv .tts && .tts/bin/pip install sherpa-onnx numpy soundfile soxr faster-whisper
    .tts/bin/python -I tools/tts/fetch_model.py MODEL_TTS
    (opcjonalnie) model Whisper „small” w formacie CTranslate2 w KATALOG_ASR – do weryfikacji
Generowanie:
    npm run -s audio:phrases > frazy.json
    .tts/bin/python -I tools/tts/generate.py frazy.json --model MODEL_TTS [--asr KATALOG_ASR]
    npm run audio:manifest

Istniejące pliki są pomijane (usuń plik, żeby nagrać go od nowa, albo użyj --force).
`--repair RAPORT.jsonl` nagrywa od nowa pliki słabo rozpoznane (więcej prób, także inne głosy tej samej płci).
Wolne wersje zbyt podobne do zwykłych (krótkie słowa) powstają z rozciągnięcia zwykłych (ffmpeg atempo).
Głosy: Supertonic 3 (model na licencji OpenRAIL-M). ffmpeg musi być w PATH.
"""
import argparse
import difflib
import json
import os
import re
import subprocess
import sys
import tempfile
import unicodedata
from multiprocessing import Pool
from pathlib import Path

import numpy as np

# numery głosów w modelu: 0–4 żeńskie, 5–9 męskie
VOICES = {'en': 9, 'es': 1, 'pl': 0}
# zapasowe głosy tej samej płci – tylko dla słów, których podstawowy głos nie mówi wyraźnie
SPARE = {'en': [5, 7], 'es': [3, 0], 'pl': [3]}
# słowa brzmiące tak samo – rozpoznawanie mowy może wybrać inną pisownię
HOMOPHONES = {'en': {'be': 'bee', 'see': 'sea', 'i': 'eye', 'aye': 'eye', 'ai': 'eye', 'ate': 'eight', 'to': 'two', 'too': 'two', 'for': 'four', 'won': 'one', 'bawl': 'ball', 'son': 'sun', 'hi': 'high', 'wich': 'which', 'mom': 'mum', 'flour': 'flower', 'pair': 'pear', 'hear': 'here', 'deer': 'dear', 'knew': 'new', 'right': 'write', 'b': 'bee'}}
SLOW = 0.75
# syntezator ledwo zwalnia krótkie słowa – wtedy wolną wersję robimy przez rozciągnięcie zwykłego nagrania
SLOW_MIN, SLOW_STRETCH = 1.2, 0.75
OUT = Path('public/audio')
NUMBERS = {
    'en': 'zero one two three four five six seven eight nine ten eleven twelve'.split(),
    'es': 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce'.split(),
    'pl': 'zero jeden dwa trzy cztery pięć sześć siedem osiem dziewięć dziesięć jedenaście dwanaście'.split(),
}

tts = None
asr = None


def init(model: str, asr_dir: str | None) -> None:
    global tts, asr
    import sherpa_onnx
    d = model
    tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
        supertonic=sherpa_onnx.OfflineTtsSupertonicModelConfig(
            duration_predictor=f'{d}/duration_predictor.onnx', text_encoder=f'{d}/text_encoder.onnx',
            vector_estimator=f'{d}/vector_estimator.onnx', vocoder=f'{d}/vocoder.onnx', tts_json=f'{d}/tts.json',
            unicode_indexer=f'{d}/unicode_indexer.bin', voice_style=f'{d}/voice.bin'),
        num_threads=1)))
    if asr_dir:
        from faster_whisper import WhisperModel
        asr = WhisperModel(asr_dir, device='cpu', compute_type='int8', cpu_threads=1)


def synth(text: str, lang: str, speed: float, steps: int, sid: int | None = None) -> tuple[np.ndarray, int]:
    import sherpa_onnx
    g = sherpa_onnx.GenerationConfig()
    g.sid, g.num_steps, g.speed, g.extra = VOICES[lang] if sid is None else sid, steps, speed, {'lang': lang}
    a = tts.generate(text, g)
    return np.asarray(a.samples, dtype=np.float32), a.sample_rate


def polish(x: np.ndarray, sr: int) -> np.ndarray:
    """przycina ciszę na brzegach, wyrównuje głośność i wygładza początek/koniec"""
    peak = float(np.max(np.abs(x))) if x.size else 0.0
    if peak <= 0:
        return x
    frame = int(sr * 0.01)
    env = np.array([np.sqrt(np.mean(x[i:i + frame] ** 2)) for i in range(0, len(x), frame)])
    loud = np.nonzero(env > max(0.006, peak * 0.02))[0]
    if loud.size:
        a = max(0, loud[0] * frame - int(sr * 0.05))
        b = min(len(x), (loud[-1] + 1) * frame + int(sr * 0.12))
        x = x[a:b]
    active = env[loud] if loud.size else env
    rms = float(np.sqrt(np.mean(active ** 2))) if active.size else 0.0
    gain = min(10 ** (-19 / 20) / max(rms, 1e-6), 10 ** (-1.5 / 20) / float(np.max(np.abs(x))))
    x = x * gain
    fade = min(int(sr * 0.008), len(x) // 4)
    if fade:
        x[:fade] *= np.linspace(0, 1, fade)
        x[-fade:] *= np.linspace(1, 0, fade)
    return x.astype(np.float32)


def fold(s: str) -> str:
    s = unicodedata.normalize('NFD', s.lower().replace('ł', 'l'))
    return ''.join(c for c in s if not unicodedata.combining(c))


def phonetic_es(w: str) -> str:
    """zapis wg wymowy: v=b, z/ce/ci=s, h nieme (poza ch), ll=y, qu/c=k"""
    w = w.replace('ch', 'C')
    w = w.replace('h', '').replace('v', 'b').replace('z', 's').replace('ll', 'y')
    w = re.sub(r'c(?=[ei])', 's', w)
    w = w.replace('qu', 'k').replace('c', 'k')
    return re.sub(r'g(?=[ei])', 'j', w)


def normalise(s: str, lang: str) -> str:
    words = re.findall(r'[a-z0-9]+', fold(s))
    names = [fold(n) for n in NUMBERS[lang]]
    words = [str(names.index(w)) if w in names else w for w in words]
    if lang == 'es':
        words = [phonetic_es(w) for w in words]
    else:
        words = [HOMOPHONES.get(lang, {}).get(w, w) for w in words]
    return ' '.join(words)


def score(x: np.ndarray, sr: int, text: str, lang: str) -> tuple[float, str, float]:
    """(zgodność 0–1, co usłyszano, pewność rozpoznania – do wyboru wyraźniejszej wersji)"""
    import soxr
    y = soxr.resample(x, sr, 16000).astype(np.float32)
    y = np.concatenate([np.zeros(3200, np.float32), y, np.zeros(3200, np.float32)])
    segs, _ = asr.transcribe(y, language=lang, beam_size=5, condition_on_previous_text=False)
    segs = list(segs)
    heard = ' '.join(s.text.strip() for s in segs)
    sure = float(np.mean([s.avg_logprob for s in segs])) if segs else -9.0
    a, b = normalise(text, lang), normalise(heard, lang)
    if a == b or a.replace(' ', '') == b.replace(' ', ''):
        return 1.0, heard, sure
    return difflib.SequenceMatcher(None, a, b).ratio(), heard, sure


def encode(x: np.ndarray, sr: int, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix('.tmp.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', 'pipe:0',
                    '-ar', '24000', '-b:a', '40k', '-map_metadata', '-1', str(tmp)], input=x.tobytes(), check=True)
    os.replace(tmp, path)


def make(job: dict) -> dict:
    lang, text, say, speed, path = job['lang'], job['text'], job['say'], job['speed'], Path(job['path'])
    base = VOICES[lang]
    tries = [(10, 1.0, base), (12, 0.97, base), (10, 1.03, base), (14, 1.0, base), (12, 0.93, base)]
    if job.get('repair'):
        tries = [(s, m, base) for s in (10, 12, 16) for m in (1.0, 0.95, 1.05, 0.9)]
        tries += [(12, m, sid) for sid in SPARE[lang] for m in (1.0, 0.95, 1.05)]
    best = None
    for i, (steps, mul, sid) in enumerate(tries):
        x, sr = synth(say, lang, speed * mul, steps, sid)
        x = polish(x, sr)
        if asr is None:
            best = ((1.0, 0.0), '', x, sr, 1, sid)
            break
        r, heard, sure = score(x, sr, text, lang)
        rank = (r if sid == base else r - 0.05, sure)  # głos podstawowy przy równym wyniku
        if best is None or rank > best[0]:
            best = (rank, heard, x, sr, i + 1, sid)
        if job.get('repair'):
            if r >= 0.99 and sure > -0.45:
                break
        elif r >= 0.9 or (i >= 2 and best[0][0] >= 0.75):
            break
    rank, heard, x, sr, tried, sid = best
    r = rank[0] + (0.05 if sid != base else 0.0)
    if job.get('repair') and r <= job['old'] and path.exists():
        # nic lepszego nie wyszło – zostaje poprzednie nagranie
        return {'path': str(path), 'lang': lang, 'text': text, 'heard': job['heard'], 'score': job['old'], 'kept': True, 'try': tried}
    encode(x, sr, path)
    return {'path': str(path), 'lang': lang, 'text': text, 'heard': heard, 'score': round(r, 3), 'sid': sid,
            'seconds': round(len(x) / sr, 2), 'try': tried}


def slow_down(entries: list[dict]) -> int:
    """wolne nagranie krótsze niż 1,2× zwykłego → rozciągnięte zwykłe (ta sama wymowa, wyższy komfort słuchania)"""
    import soundfile as sf
    n = 0
    for e in entries:
        normal = OUT / e['lang'] / f"{e['file']}.mp3"
        slow = OUT / e['lang'] / 'slow' / f"{e['file']}.mp3"
        if not (e['slow'] and normal.exists() and slow.exists()):
            continue
        if sf.info(slow).duration >= SLOW_MIN * sf.info(normal).duration:
            continue
        tmp = slow.with_suffix('.tmp.mp3')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(normal), '-af', f'atempo={SLOW_STRETCH}',
                        '-ar', '24000', '-b:a', '40k', '-map_metadata', '-1', str(tmp)], check=True)
        os.replace(tmp, slow)
        n += 1
    return n


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('phrases')
    ap.add_argument('--model', required=True)
    ap.add_argument('--asr')
    ap.add_argument('--jobs', type=int, default=4)
    ap.add_argument('--only', help='np. es albo pl')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--repair', help='raport z poprzedniego przebiegu: nagraj od nowa słabe pliki')
    ap.add_argument('--min-score', type=float, default=0.85)
    ap.add_argument('--report', default=str(Path(tempfile.gettempdir()) / 'tts-report.jsonl'))
    args = ap.parse_args()
    entries = json.loads(Path(args.phrases).read_text(encoding='utf-8'))
    weak_paths = None
    if args.repair:
        last = {}
        for line in Path(args.repair).read_text(encoding='utf-8').splitlines():
            r = json.loads(line)
            last[r['path']] = r
        weak_paths = {p: r for p, r in last.items() if r['score'] < args.min_score}
    jobs = []
    for e in entries:
        if args.only and e['lang'] != args.only:
            continue
        variants = [('', e['speed'])] + ([('slow/', SLOW)] if e['slow'] else [])
        for sub, speed in variants:
            path = OUT / e['lang'] / f"{sub}{e['file']}.mp3"
            if weak_paths is not None:
                if str(path) in weak_paths:
                    old = weak_paths[str(path)]
                    jobs.append({**e, 'speed': speed, 'path': str(path), 'repair': True, 'old': old['score'], 'heard': old['heard']})
            elif args.force or not path.exists():
                jobs.append({**e, 'speed': speed, 'path': str(path)})
    print(f'{len(jobs)} nagrań do wygenerowania', flush=True)
    done = weak = 0
    if jobs:
        with Pool(args.jobs, initializer=init, initargs=(args.model, args.asr)) as pool, open(args.report, 'a', encoding='utf-8') as rep:
            for r in pool.imap_unordered(make, jobs, chunksize=1):
                done += 1
                if r['score'] < 0.75:
                    weak += 1
                rep.write(json.dumps(r, ensure_ascii=False) + '\n')
                rep.flush()
                if done % 100 == 0 or done == len(jobs):
                    print(f'{done}/{len(jobs)} (słabo rozpoznane: {weak})', flush=True)
    # tylko świeżo nagrane – wcześniej sprawdzonych plików nie ruszamy
    fresh = {j['path'] for j in jobs}
    made = [e for e in entries if str(OUT / e['lang'] / 'slow' / f"{e['file']}.mp3") in fresh]
    print(f'wolne nagrania rozciągnięte ze zwykłych: {slow_down(made)}', flush=True)


if __name__ == '__main__':
    sys.exit(main())
