import type { SaveSystem } from './save';

/**
 * Wymowa: Web Speech API (bez płatnych usług) + opcjonalne gotowe nagrania MP3.
 *
 * Zasady:
 *  - słówka angielskie/hiszpańskie NIGDY nie są czytane polskim głosem (brak głosu → komunikat),
 *  - głosy ładują się asynchronicznie (zdarzenie `voiceschanged` + ponawianie),
 *  - automatyczny wybór najlepszego głosu (preferowane en-GB/en-US, es-ES/es-MX, pl-PL),
 *  - jeżeli w public/audio/manifest.json jest nagranie MP3 danej frazy – ma pierwszeństwo.
 */
export type SpeechLang = 'en' | 'es' | 'pl';

const PREFERRED: Record<SpeechLang, string[]> = {
  en: ['en-gb', 'en-us'],
  es: ['es-es', 'es-mx'],
  pl: ['pl-pl'],
};

export const LANG_NAMES: Record<SpeechLang, string> = { en: 'angielski', es: 'hiszpański', pl: 'polski' };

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

export const clipSlug = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

interface Hooks {
  duck: (on: boolean) => void;
  toast: (text: string, kind?: 'info' | 'good' | 'bad') => void;
  soundOn: () => boolean;
}

export class Speech {
  voices: SpeechSynthesisVoice[] = [];
  private synth: SpeechSynthesis | null = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  private clips: Record<string, string> = {};
  private audioEl: HTMLAudioElement | null = null;
  private last: { text: string; lang: SpeechLang; slow: boolean } | null = null;
  private token = 0;
  private warned: Record<string, number> = {};
  private listeners: (() => void)[] = [];
  speaking = false;

  constructor(private save: SaveSystem, private hooks: Hooks) {
    this.loadVoices();
    this.synth?.addEventListener?.('voiceschanged', () => this.loadVoices());
    // niektóre przeglądarki ładują głosy z opóźnieniem bez zdarzenia
    let tries = 0;
    const poll = window.setInterval(() => {
      if (this.voices.length || ++tries > 20) window.clearInterval(poll);
      else this.loadVoices();
    }, 400);
    void this.loadManifest();
  }

  get cfg() {
    return this.save.data.settings.speech;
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

  /** tryb MP3: manifest w public/audio/manifest.json → { "clips": { "en/dog": "audio/en/dog.mp3" } } */
  private async loadManifest(): Promise<void> {
    try {
      const r = await fetch('audio/manifest.json', { cache: 'no-cache' });
      if (!r.ok) return;
      const j = (await r.json()) as { clips?: Record<string, string> };
      this.clips = j.clips ?? {};
    } catch {
      /* brak nagrań – używamy syntezatora */
    }
  }

  clipFor(lang: SpeechLang, text: string): string | null {
    if (!this.cfg.mp3) return null;
    return this.clips[`${lang}/${clipSlug(text)}`] ?? null;
  }

  voicesFor(lang: SpeechLang): SpeechSynthesisVoice[] {
    return this.voices
      .map((v) => ({ v, s: scoreVoice(v, lang) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.v);
  }

  /** wybrany ręcznie lub najlepszy automatycznie głos dla języka */
  voiceFor(lang: SpeechLang): SpeechSynthesisVoice | null {
    const want = lang === 'en' ? this.cfg.voiceEn : lang === 'es' ? this.cfg.voiceEs : this.cfg.voicePl;
    const list = this.voicesFor(lang);
    if (want) {
      const m = list.find((v) => v.voiceURI === want || v.name === want);
      if (m) return m;
    }
    return list[0] ?? null;
  }

  hasVoice(lang: SpeechLang): boolean {
    return !!this.voiceFor(lang);
  }

  get normalRate(): number {
    return this.cfg.rate;
  }
  get slowRate(): number {
    return Math.max(0.4, Math.min(0.65, this.cfg.rate - 0.2));
  }

  stop(): void {
    this.token++;
    this.synth?.cancel();
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl = null;
    }
    this.setSpeaking(false);
  }

  private setSpeaking(v: boolean): void {
    if (this.speaking === v) return;
    this.speaking = v;
    this.hooks.duck(v); // wyciszamy muzykę na czas wymowy
  }

  private warnMissing(lang: SpeechLang): void {
    const now = Date.now();
    if (now - (this.warned[lang] ?? 0) < 20000) return;
    this.warned[lang] = now;
    if (lang === 'pl') return;
    this.hooks.toast(`Na tym urządzeniu nie ma głosu: ${LANG_NAMES[lang]}. Zainstaluj głos w ustawieniach systemu (lub użyj Chrome/Edge). Żeby nie czytać po polsku, wyłączyłem wymowę.`, 'bad');
  }

  /**
   * Odtwarza tekst w danym języku. `force` – wciśnięty przycisk (działa nawet przy wyciszonym dźwięku gry).
   * Zwraca false, gdy nie ma odpowiedniego głosu.
   */
  speak(text: string, lang: SpeechLang, opts: { slow?: boolean; force?: boolean } = {}): boolean {
    if (!opts.force && !this.hooks.soundOn()) return false;
    const slow = !!opts.slow;
    this.last = { text, lang, slow };
    this.stop();
    const my = ++this.token;
    const rate = slow ? this.slowRate : this.normalRate;
    const clip = this.clipFor(lang, text);
    if (clip) {
      const a = new Audio(clip);
      a.volume = this.cfg.volume;
      a.playbackRate = slow ? 0.75 : 1;
      (a as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
      this.audioEl = a;
      this.setSpeaking(true);
      a.onended = () => my === this.token && this.setSpeaking(false);
      a.onerror = () => {
        this.audioEl = null;
        if (my === this.token) this.speakSynth(text, lang, rate, my);
      };
      a.play().catch(() => this.speakSynth(text, lang, rate, my));
      return true;
    }
    return this.speakSynth(text, lang, rate, my);
  }

  private speakSynth(text: string, lang: SpeechLang, rate: number, my: number): boolean {
    if (!this.synth) {
      this.warnMissing(lang);
      this.setSpeaking(false);
      return false;
    }
    const voice = this.voiceFor(lang);
    if (!voice) {
      this.setSpeaking(false);
      this.warnMissing(lang);
      return false;
    }
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = rate;
      u.volume = this.cfg.volume;
      u.pitch = 1.05;
      u.onstart = () => my === this.token && this.setSpeaking(true);
      u.onend = u.onerror = () => my === this.token && this.setSpeaking(false);
      this.setSpeaking(true);
      this.synth.speak(u);
      // zabezpieczenie: przeglądarka nie zawsze zgłasza koniec
      window.setTimeout(() => my === this.token && !this.synth!.speaking && this.setSpeaking(false), 1500 + text.length * 120);
      return true;
    } catch {
      this.setSpeaking(false);
      return false;
    }
  }

  /** 🔁 Powtórz – ostatnia wypowiedź w ostatnim tempie */
  repeat(): boolean {
    return this.last ? this.speak(this.last.text, this.last.lang, { slow: this.last.slow, force: true }) : false;
  }

  /** próbka głosu w ustawieniach */
  sample(lang: SpeechLang): boolean {
    const text = lang === 'en' ? 'Hello! My name is Kuba. I like apples.' : lang === 'es' ? '¡Hola! Me llamo Kuba. Me gustan las manzanas.' : 'Cześć! Mam na imię Kuba. Lubię jabłka.';
    return this.speak(text, lang, { force: true });
  }
}
