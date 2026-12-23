import type { SaveSystem } from './save';
import { clipKeys, LANG_NAMES, SPEECH_SAMPLES, type SpeechLang } from './speechText';

/**
 * Lektor: nagrania z gry (public/audio, działają bez głosów systemowych) i Web Speech API.
 *
 * Zasady:
 *  - tryb automatyczny: naturalny głos urządzenia (Natural/Neural/Premium…), inaczej nagranie, w końcu inny głos;
 *  - gdy głos urządzenia nie zadziała (brak startu, błąd) – od razu nagranie, i tak już do końca sesji;
 *  - słówka angielskie/hiszpańskie NIGDY nie są czytane polskim głosem;
 *  - naraz mówi tylko jeden głos: przycisk > lekcja i polecenia > GPS (GPS czeka w kolejce lub znika);
 *  - jeden element audio, odblokowany pierwszym dotknięciem (iOS nie pozwala inaczej na autoodtwarzanie).
 */
export { LANG_NAMES, type SpeechLang };

export type SpeechSource = 'auto' | 'recorded' | 'device';
export type SpeechPriority = 'user' | 'lesson' | 'task' | 'gps';
export type SpeechFailure = 'muted' | 'volume' | 'no-source' | 'blocked' | 'error' | 'cancelled';

export interface SpeechResult {
  ok: boolean;
  source?: 'recording' | 'device';
  voice?: string;
  reason?: SpeechFailure;
}

export interface SpeakOptions {
  slow?: boolean;
  /** przycisk „posłuchaj”: działa także przy wyłączonym dźwięku gry */
  force?: boolean;
  priority?: SpeechPriority;
  /** poczekaj, aż skończy się bieżąca wypowiedź (zamiast ją przerywać) */
  queue?: boolean;
  /** kto zlecił – stop(owner) przerywa tylko jego wypowiedzi */
  owner?: string;
}

const PRIORITY: Record<SpeechPriority, number> = { user: 3, lesson: 2, task: 2, gps: 1 };
/** jak długo wypowiedź może czekać w kolejce, zanim straci sens */
const EXPIRES: Record<number, number> = { 1: 4000, 2: 9000, 3: 9000 };
/** krótka cisza (WAV) – pierwsze odtworzenie w geście dziecka odblokowuje dźwięk na telefonach */
const SILENCE = 'data:audio/wav;base64,UklGRuwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YcgAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';

const PREFERRED: Record<SpeechLang, string[]> = {
  en: ['en-gb', 'en-us'],
  es: ['es-es', 'es-mx'],
  pl: ['pl-pl'],
};

const BAD = /espeak|compact|novelty|bad news|good news|whisper|bells|boing|bubbles|cellos|deranged|hysterical|jester|organ|trinoids|zarvox|albert|fred|junior|kathy|ralph|superstar|wobble/i;
const GOOD_NAME = /natural|neural|online|premium|enhanced|wavenet|studio/i;
const KNOWN = /samantha|daniel|karen|moira|serena|alex|monica|paulina|jorge|diego|zosia|ewa|marek|google|microsoft|aria|jenny|libby|sonia|ryan|elvira|alvaro|paloma|zofia/i;

export function scoreVoice(v: { name: string; lang: string; localService?: boolean }, lang: SpeechLang): number {
  const l = v.lang.toLowerCase().replace('_', '-');
  if (l !== lang && !l.startsWith(lang + '-')) return -1;
  if (BAD.test(v.name)) return 1;
  let s = 20;
  const idx = PREFERRED[lang].indexOf(l);
  s += idx >= 0 ? (PREFERRED[lang].length - idx) * 30 : 0;
  if (GOOD_NAME.test(v.name)) s += 60;
  if (/google/i.test(v.name)) s += 25;
  if (KNOWN.test(v.name)) s += 15;
  if (v.localService) s += 3;
  return s;
}

/** głos tak dobry, że w trybie automatycznym ma pierwszeństwo przed nagraniem z gry */
export function isNaturalVoice(v: { name: string; voiceURI?: string }): boolean {
  const id = `${v.name} ${v.voiceURI ?? ''}`;
  return /natural|neural|premium|enhanced|wavenet|siri/i.test(id) && !/compact|espeak/i.test(id);
}

interface Hooks {
  duck: (on: boolean) => void;
  toast: (text: string, kind?: 'info' | 'good' | 'bad') => void;
  soundOn: () => boolean;
}

interface Request {
  text: string;
  lang: SpeechLang;
  slow: boolean;
  force: boolean;
  prio: number;
  owner: string;
  made: number;
  cancelled: boolean;
  /** przerywa bieżące odtwarzanie (ustawiane przez aktualny sposób) */
  abort: (() => void) | null;
  done: (r: SpeechResult) => void;
}

type Outcome = 'ok' | 'blocked' | 'error' | 'cancelled';

export class Speech {
  voices: SpeechSynthesisVoice[] = [];
  private ranked = new Map<SpeechLang, { src: SpeechSynthesisVoice[]; list: SpeechSynthesisVoice[] }>();
  private synth: SpeechSynthesis | null = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  private clips: Record<string, string> = {};
  private slowClips: Record<string, string> = {};
  private manifest: Promise<void>;
  private manifestDone = false;
  readonly element: HTMLAudioElement = new Audio();
  private utterance: SpeechSynthesisUtterance | null = null;
  private current: Request | null = null;
  private pending: Request | null = null;
  /** języki, w których głos urządzenia zawiódł w tej sesji */
  private brokenDevice = new Set<SpeechLang>();
  private primedAudio = false;
  private primedSynth = false;
  private warnedAt = 0;
  private listeners: (() => void)[] = [];

  constructor(private save: SaveSystem, private hooks: Hooks) {
    this.element.preload = 'auto';
    this.loadVoices();
    this.synth?.addEventListener?.('voiceschanged', () => this.loadVoices());
    // niektóre przeglądarki (Android) ładują głosy z opóźnieniem i bez zdarzenia
    let tries = 0;
    const poll = window.setInterval(() => {
      if (this.voices.length || ++tries > 60) window.clearInterval(poll);
      else this.loadVoices();
    }, 500);
    this.manifest = this.loadManifest();
    for (const ev of ['pointerup', 'touchend', 'click', 'keydown'] as const) window.addEventListener(ev, this.unlock, { capture: true, passive: true });
    // po powrocie do karty syntezator bywa „zawieszony”
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && this.synth?.paused && this.synth.resume());
  }

  get cfg() {
    return this.save.data.settings.speech;
  }

  /** skąd ma mówić lektor (dawne wyłączenie MP3 = głos urządzenia) */
  get source(): SpeechSource {
    const s = this.cfg.source ?? 'auto';
    return s === 'auto' && this.cfg.mp3 === false ? 'device' : s;
  }

  get speaking(): boolean {
    return !!this.current;
  }

  onVoices(fn: () => void): void {
    this.listeners.push(fn);
  }

  private loadVoices(): void {
    if (!this.synth) return;
    const v = this.synth.getVoices();
    if (v.length && v.length !== this.voices.length) {
      this.voices = v;
      this.listeners.forEach((f) => f());
    }
  }

  /** public/audio/manifest.json → { "clips": { "es/caballo": "es/caballo-1a2b3c" }, "slow": { … } } */
  private async loadManifest(): Promise<void> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch('audio/manifest.json', { cache: 'no-cache' });
        if (r.ok) {
          const j = (await r.json()) as { clips?: Record<string, string>; slow?: Record<string, string> };
          this.clips = j.clips ?? {};
          this.slowClips = j.slow ?? {};
          break;
        }
        if (r.status === 404) break;
      } catch {
        /* chwilowy brak sieci – spróbujemy jeszcze raz */
      }
      await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
    }
    this.manifestDone = true;
  }

  /** nagranie (lub nagrania kolejnych zdań) dla tekstu, z tempem odtwarzania */
  recording(lang: SpeechLang, text: string, slow = false): { url: string; rate: number }[] | null {
    const keys = clipKeys(lang, text, (k) => !!this.clips[k]);
    return keys?.map((k) => {
      const slowPath = slow ? this.slowClips[k] : undefined;
      const path = slowPath ?? this.clips[k];
      const url = path.endsWith('.mp3') ? path : `audio/${path}.mp3`;
      return { url, rate: slow && !slowPath ? 0.75 : 1 }; // bez wolnego nagrania – zwalniamy zwykłe
    }) ?? null;
  }

  /** głosy języka od najlepszego (zapamiętane – Linux z eSpeak potrafi podać tysiące) */
  voicesFor(lang: SpeechLang): SpeechSynthesisVoice[] {
    const c = this.ranked.get(lang);
    if (c && c.src === this.voices) return c.list;
    const list = this.voices
      .map((v) => ({ v, s: scoreVoice(v, lang) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.v);
    this.ranked.set(lang, { src: this.voices, list });
    return list;
  }

  /** wybrany ręcznie lub najlepszy automatycznie głos dla języka */
  voiceFor(lang: SpeechLang): SpeechSynthesisVoice | null {
    if (!this.voices.length) this.loadVoices();
    const want = lang === 'en' ? this.cfg.voiceEn : lang === 'es' ? this.cfg.voiceEs : this.cfg.voicePl;
    const list = this.voicesFor(lang);
    if (want) {
      const m = list.find((v) => v.voiceURI === want || v.name === want);
      if (m) return m;
    }
    return list[0] ?? null;
  }

  /** czy w ogóle da się to powiedzieć (nagranie albo głos) */
  canSpeak(lang: SpeechLang, text: string): boolean {
    return !this.manifestDone || !!this.recording(lang, text) || !!this.voiceFor(lang);
  }

  /** głos urządzenia przed nagraniem: wybrany źródłem, wybrany ręcznie albo naturalny (i dotąd sprawny) */
  private preferDevice(lang: SpeechLang, voice: SpeechSynthesisVoice | null): boolean {
    if (this.source !== 'auto') return this.source === 'device';
    if (!voice || this.brokenDevice.has(lang)) return false;
    const want = lang === 'en' ? this.cfg.voiceEn : lang === 'es' ? this.cfg.voiceEs : this.cfg.voicePl;
    return (!!want && (voice.voiceURI === want || voice.name === want)) || isNaturalVoice(voice);
  }

  /** opis tego, czym lektor czyta w danym języku (ustawienia) */
  describe(lang: SpeechLang): string {
    const v = this.voiceFor(lang);
    const rec = !!this.recording(lang, SPEECH_SAMPLES[lang]);
    if (v && (this.preferDevice(lang, v) || !rec)) return `głos urządzenia: ${v.name}`;
    return rec ? 'nagrania z gry' : 'brak głosu i nagrań';
  }

  /** po zmianie ustawień: głos urządzenia dostaje nową szansę */
  resetFailures(): void {
    this.brokenDevice.clear();
  }

  get slowRate(): number {
    return Math.max(0.45, Math.min(0.65, this.cfg.rate - 0.2));
  }

  /**
   * Mówi tekst w danym języku. Obietnica kończy się po odtworzeniu (ok) albo z powodem niepowodzenia.
   */
  speak(text: string, lang: SpeechLang, opts: SpeakOptions = {}): Promise<SpeechResult> {
    if (!opts.force && !this.hooks.soundOn()) return Promise.resolve({ ok: false, reason: 'muted' });
    if (this.cfg.volume <= 0) return Promise.resolve({ ok: false, reason: 'volume' });
    let done!: (r: SpeechResult) => void;
    const result = new Promise<SpeechResult>((res) => (done = res));
    const req: Request = {
      text,
      lang,
      slow: !!opts.slow,
      force: !!opts.force,
      prio: PRIORITY[opts.priority ?? (opts.force ? 'user' : 'task')],
      owner: opts.owner ?? '',
      made: Date.now(),
      cancelled: false,
      abort: null,
      done,
    };
    const cur = this.current;
    if (cur && (req.prio < cur.prio || (opts.queue && req.prio <= cur.prio))) {
      // czeka na swoją kolej (nowsza o tym samym lub wyższym priorytecie zastępuje starszą)
      if (this.pending && this.pending.prio > req.prio) this.finish(req, { ok: false, reason: 'cancelled' });
      else {
        if (this.pending) this.finish(this.pending, { ok: false, reason: 'cancelled' });
        this.pending = req;
      }
      return result;
    }
    if (cur) this.cancel(cur);
    void this.run(req);
    return result;
  }

  private finish(req: Request, r: SpeechResult): void {
    req.done(r);
  }

  private cancel(req: Request): void {
    req.cancelled = true;
    req.abort?.();
    if (this.current === req) this.current = null;
    this.finish(req, { ok: false, reason: 'cancelled' });
  }

  private async run(req: Request): Promise<void> {
    this.current = req;
    this.hooks.duck(true); // muzyka cichnie na czas mówienia
    const result = await this.deliver(req);
    if (req.cancelled || this.current !== req) return;
    this.current = null;
    this.finish(req, result);
    if (!result.ok) this.report(req, result);
    this.next();
  }

  private next(): void {
    const p = this.pending;
    this.pending = null;
    if (p && Date.now() - p.made < EXPIRES[p.prio]) {
      void this.run(p);
      return;
    }
    if (p) this.finish(p, { ok: false, reason: 'cancelled' });
    if (!this.current) this.hooks.duck(false);
  }

  /** komunikat o kłopocie (w lekcji okno pokazuje własny, więc tu tylko polecenia i GPS) */
  private report(req: Request, r: SpeechResult): void {
    if (req.owner === 'dialog' || req.owner === 'settings' || r.reason === 'blocked' || r.reason === 'cancelled' || Date.now() - this.warnedAt < 60000) return;
    this.warnedAt = Date.now();
    this.hooks.toast(`🔇 Nie udało się odtworzyć lektora (${LANG_NAMES[req.lang]}). Sprawdź dźwięk: Ustawienia → Lektor → test.`, 'bad');
  }

  private async deliver(req: Request): Promise<SpeechResult> {
    if (!this.manifestDone) await Promise.race([this.manifest, new Promise((res) => setTimeout(res, 3000))]);
    if (req.cancelled) return { ok: false, reason: 'cancelled' };
    const clips = this.recording(req.lang, req.text, req.slow);
    const voice = this.voiceFor(req.lang);
    const deviceFirst = this.preferDevice(req.lang, voice);
    let reason: SpeechFailure = 'no-source';
    for (const way of deviceFirst ? ['device', 'recording'] : ['recording', 'device']) {
      let out: Outcome;
      if (way === 'recording') {
        if (!clips) continue;
        out = await this.playClips(clips, req);
      } else {
        if (!voice || !this.synth) continue;
        out = await this.speakDevice(voice, req);
        if (out === 'error') this.brokenDevice.add(req.lang);
      }
      if (req.cancelled || out === 'cancelled') return { ok: false, reason: 'cancelled' };
      if (out === 'ok') return { ok: true, source: way as 'recording' | 'device', voice: way === 'device' ? voice!.name : undefined };
      reason = out;
      if (out === 'blocked') break; // bez gestu nic nie zagra – przycisk „Posłuchaj” pomoże
    }
    return { ok: false, reason };
  }

  private async playClips(clips: { url: string; rate: number }[], req: Request): Promise<Outcome> {
    // tempo z ustawień: 0,85 (domyślne) = nagranie bez zmian
    const user = Math.max(0.8, Math.min(1.2, this.cfg.rate / 0.85));
    for (const c of clips) {
      const out = await this.playOne(c.url, c.rate * user, req);
      if (out !== 'ok') return out;
    }
    return 'ok';
  }

  private playOne(url: string, rate: number, req: Request): Promise<Outcome> {
    const el = this.element;
    return new Promise((resolve) => {
      let settled = false;
      let timer = 0;
      const end = (o: Outcome) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        el.onended = el.onerror = el.onplaying = null;
        req.abort = null;
        resolve(o);
      };
      req.abort = () => {
        el.pause();
        end('cancelled');
      };
      timer = window.setTimeout(() => end('error'), 8000); // nie zaczęło grać
      el.onplaying = () => {
        window.clearTimeout(timer);
        const len = Number.isFinite(el.duration) ? el.duration / rate : 20;
        timer = window.setTimeout(() => end('ok'), len * 1000 + 3000);
      };
      el.onended = () => end('ok');
      el.onerror = () => end('error');
      el.src = url;
      el.volume = this.cfg.volume; // iOS ignoruje – tam głośność ustawia się przyciskami telefonu
      el.defaultPlaybackRate = el.playbackRate = rate;
      el.play().then(
        () => (this.primedAudio = true),
        (e: unknown) => end((e as { name?: string })?.name === 'NotAllowedError' ? 'blocked' : 'error'),
      );
    });
  }

  private speakDevice(voice: SpeechSynthesisVoice, req: Request): Promise<Outcome> {
    const synth = this.synth!;
    return new Promise((resolve) => {
      let settled = false;
      let started = false;
      let guard = 0;
      const t0 = Date.now();
      const end = (o: Outcome) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(guard);
        req.abort = null;
        resolve(o);
      };
      try {
        const u = new SpeechSynthesisUtterance(req.text);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = req.slow ? this.slowRate : this.cfg.rate;
        u.volume = this.cfg.volume;
        u.onstart = () => {
          started = true;
          window.clearTimeout(guard);
          // nie każda przeglądarka zgłasza koniec
          guard = window.setTimeout(() => end('ok'), 4000 + req.text.length * 150);
        };
        u.onend = () => end(started || Date.now() - t0 > 400 ? 'ok' : 'error');
        u.onerror = (e) => end(e.error === 'canceled' || e.error === 'interrupted' ? 'cancelled' : e.error === 'not-allowed' ? 'blocked' : 'error');
        this.utterance = u; // Chrome potrafi „zgubić” wypowiedź bez tej referencji
        req.abort = () => {
          synth.cancel();
          end('cancelled');
        };
        const go = () => {
          if (settled) return;
          if (synth.paused) synth.resume();
          synth.speak(u);
          // głos nie wystartował (np. niezainstalowany) → nagranie
          guard = window.setTimeout(() => {
            if (started) return;
            if (synth.speaking) {
              // mówi, choć nie zgłosił startu – czekamy na koniec, ale nie w nieskończoność
              guard = window.setTimeout(() => end('ok'), 4000 + req.text.length * 150);
              return;
            }
            end('error'); // przed cancel(), bo cancel zgłasza „interrupted”
            synth.cancel();
          }, voice.localService ? 2500 : 4500);
        };
        // Chrome/Safari gubią wypowiedź zleconą tuż po cancel()
        if (synth.speaking || synth.pending) {
          synth.cancel();
          window.setTimeout(go, 80);
        } else go();
      } catch {
        end('error');
      }
    });
  }

  /** przerywa mówienie (wszystko albo tylko wypowiedzi danego zleceniodawcy) */
  stop(owner?: string): void {
    if (this.pending && (!owner || this.pending.owner === owner)) {
      this.finish(this.pending, { ok: false, reason: 'cancelled' });
      this.pending = null;
    }
    if (this.current && (!owner || this.current.owner === owner)) {
      this.cancel(this.current);
      this.next();
    }
  }

  /** wyrzuca z kolejki to, co jeszcze nie zabrzmiało (bieżącą wypowiedź zastąpi następne speak()) */
  drop(owner: string): void {
    if (this.pending?.owner !== owner) return;
    this.finish(this.pending, { ok: false, reason: 'cancelled' });
    this.pending = null;
  }

  /** test dźwięku w ustawieniach */
  sample(lang: SpeechLang, slow = false): Promise<SpeechResult> {
    return this.speak(SPEECH_SAMPLES[lang], lang, { slow, force: true, owner: 'settings' });
  }

  /** pierwsze dotknięcie: cichy dźwięk odblokowuje odtwarzanie i syntezator (iOS, Android) */
  private unlock = (): void => {
    if (this.current) return;
    if (!this.primedAudio) {
      this.element.src = SILENCE;
      this.element.play().then(
        () => (this.primedAudio = true),
        () => {},
      );
    }
    if (!this.primedSynth && this.synth) {
      this.primedSynth = true;
      try {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        this.synth.speak(u);
      } catch {
        this.primedSynth = false;
      }
    }
  };
}
