# Nagrania lektora (MP3)

Gra ma nagrania wszystkich wypowiedzi: słówek, zdań, dialogów, poprawnych odpowiedzi (także po polsku, czytanych
po drugim błędzie), poleceń zadań w mieście i komunikatów GPS (angielski, hiszpański, polski; angielskie i
hiszpańskie teksty z lekcji także w wolniejszej wersji). Dzięki temu lektora słychać również na urządzeniu bez
głosów systemowych. Nie trzeba kluczy ani płatnych usług.

```
public/audio/
  manifest.json        – lista nagrań (klucz „język/tekst” → plik)
  en/ es/ pl/          – nagrania w zwykłym tempie
  en/slow/ es/slow/ …  – wolniejsze (przycisk 🐢)
```

## Skąd pochodzą

Zsyntetyzowane modelem **Supertonic 3** (Supertone Inc., model na licencji OpenRAIL-M, przykładowy kod MIT)
przez [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). Głosy: angielski nr 9 (męski), hiszpański nr 1 (żeński),
polski nr 0 (żeński). Kilka bardzo krótkich słów czyta inny głos tej samej płci, bo wyraźniej. To głosy
syntetyczne, nie nagrania prawdziwych lektorów. Nagrania sprawdzono rozpoznawaniem mowy (Whisper), ale nie
zastępuje to odsłuchu. Przed użyciem komercyjnym przeczytaj warunki licencji modelu.

## Po zmianie tekstów w grze

Nowa wypowiedź musi trafić do `src/config/speechCatalog.ts` (test `npm run test:speech` pilnuje kompletności).

```bash
python3 -m venv .tts
```

```bash
.tts/bin/pip install sherpa-onnx numpy soundfile soxr faster-whisper
```

```bash
.tts/bin/python -I tools/tts/fetch_model.py .tts/model
```

```bash
npm run -s audio:phrases > .tts/frazy.json
```

```bash
.tts/bin/python -I tools/tts/generate.py .tts/frazy.json --model .tts/model
```

```bash
npm run audio:manifest
```

Generator nagrywa tylko brakujące pliki (`--force` – wszystkie). Weryfikacja rozpoznawaniem mowy jest opcjonalna:
`--asr KATALOG` z modelem Whisper „small” w formacie CTranslate2. Potrzebny `ffmpeg`.

Wolne wersje to synteza w tempie 0,75. Krótkie słowa model prawie wtedy nie zwalnia, więc gdy wolne nagranie
jest krótsze niż 1,2× zwykłego, generator zastępuje je zwykłym rozciągniętym bez zmiany wysokości głosu
(`atempo`). Przy kilku słowach, które po rozciągnięciu brzmiały niewyraźnie, została wersja z syntezy.

Własne nagrania (np. prawdziwego lektora) można podmienić plik w plik – nazwy są w `manifest.json`.
Nie zapisuj w nagraniach danych osobowych.
