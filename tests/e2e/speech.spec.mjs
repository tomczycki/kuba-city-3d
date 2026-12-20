// Wymowa EN/ES/PL: wybór głosu, brak czytania obcych słów po polsku, asynchroniczne ładowanie głosów,
// anulowanie poprzedniej wypowiedzi, tempo wolne/normalne, wyciszanie muzyki.
// UWAGA: to test logiki na ZAMOCKOWANYM speechSynthesis. Prawdziwego dźwięku i jakości głosów nie da się tu sprawdzić.
import { T, launch, until } from './lib.mjs';

export const name = 'wymowa: EN / ES / PL (zamockowany syntezator)';

const MOCK = () => {
  const VOICES = [
    { name: 'eSpeak English', lang: 'en-GB', voiceURI: 'espeak-en', localService: true, default: false },
    { name: 'Google US English', lang: 'en-US', voiceURI: 'g-en-us', localService: false, default: false },
    { name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'g-en-gb', localService: false, default: false },
    { name: 'Monica', lang: 'es-ES', voiceURI: 'monica', localService: true, default: false },
    { name: 'Paulina', lang: 'es_MX', voiceURI: 'paulina', localService: true, default: false },
    { name: 'Zosia', lang: 'pl-PL', voiceURI: 'zosia', localService: true, default: false },
    { name: 'Estonian Voice', lang: 'et-EE', voiceURI: 'et', localService: true, default: false },
  ];
  const listeners = {};
  const log = [];
  window.__speechLog = log;
  window.__voicesReady = false;
  class U {
    constructor(text) { this.text = text; }
  }
  window.SpeechSynthesisUtterance = U;
  let cur = null;
  const synth = {
    getVoices: () => (window.__voicesReady ? VOICES : []),
    addEventListener: (n, f) => ((listeners[n] ||= []).push(f)),
    removeEventListener() {},
    get speaking() { return !!cur; },
    cancel() { if (cur) { log.push({ ev: 'cancel', text: cur.text }); cur = null; } },
    speak(u) {
      if (cur) log.push({ ev: 'OVERLAP', text: u.text });
      cur = u;
      log.push({ ev: 'speak', text: u.text, voice: u.voice && u.voice.name, lang: u.lang, rate: u.rate, vol: u.volume });
      setTimeout(() => { if (cur === u) { cur = null; u.onend && u.onend(); } }, 300);
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.__fireVoices = () => { window.__voicesReady = true; (listeners.voiceschanged || []).forEach((f) => f()); };
};

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({ init: MOCK });
  const G = (f, a) => page.evaluate(f, a);
  // 1) głosy jeszcze się nie załadowały → brak wymowy i komunikat, bez wyjątku i bez polskiego głosu
  const early = await G(() => { const s = window.__game.game.speech; return { n: s.voices.length, en: s.speak('dog', 'en', { force: true }), toast: document.body.textContent.includes('nie ma głosu') }; });
  t.ok(early.n === 0 && early.en === false, 'przed załadowaniem głosów: brak wymowy (bez błędu)', early);
  t.ok(early.toast, 'pokazany komunikat o braku głosu (raz na 20 s)');
  // 2) zdarzenie voiceschanged ładuje głosy
  await G(() => window.__fireVoices());
  const loaded = await until(page, () => window.__game.game.speech.voices.length === 7, null, { timeout: 5000, step: 100 });
  t.ok(loaded, 'voiceschanged → głosy załadowane (7)');
  const pick = await G(() => {
    const s = window.__game.game.speech;
    return { en: s.voiceFor('en')?.name, es: s.voiceFor('es')?.name, pl: s.voiceFor('pl')?.name, enList: s.voicesFor('en').map((v) => v.name), esList: s.voicesFor('es').map((v) => v.name) };
  });
  t.ok(pick.en === 'Google UK English Female', 'EN: wybrany Google en-GB (nie eSpeak, nie en-US)', pick.en);
  t.ok(pick.enList[pick.enList.length - 1] === 'eSpeak English', 'EN: eSpeak na końcu listy', pick.enList);
  t.ok(pick.es === 'Monica', 'ES: wybrany es-ES (Monica) przed es_MX', pick.es);
  t.ok(pick.esList.includes('Paulina') && pick.esList.length === 2, 'ES: es_MX (podkreślnik) rozpoznany, et-EE odrzucony', pick.esList);
  t.ok(pick.pl === 'Zosia', 'PL: wybrana Zosia', pick.pl);
  // 3) wypowiedzi
  const sp = await G(async () => {
    const s = window.__game.game.speech;
    s.speak('dog', 'en', { force: true });
    s.speak('perro', 'es', { force: true });
    s.speak('pies', 'pl', { force: true, slow: true });
    await new Promise((r) => setTimeout(r, 500));
    return window.__speechLog.slice();
  });
  const sps = sp.filter((e) => e.ev === 'speak');
  t.ok(sps.length === 3, '3 wypowiedzi zlecone', sps.length);
  t.ok(sps[0].voice === 'Google UK English Female' && sps[0].lang === 'en-GB', 'EN → głos angielski', sps[0]);
  t.ok(sps[1].voice === 'Monica' && sps[1].lang === 'es-ES', 'ES → głos hiszpański', sps[1]);
  t.ok(sps[2].voice === 'Zosia' && sps[2].lang === 'pl-PL', 'PL → głos polski', sps[2]);
  t.ok(!sp.some((e) => e.ev === 'OVERLAP'), 'brak nakładania się wypowiedzi (poprzednia anulowana)', sp.filter((e) => e.ev === 'cancel').length);
  t.ok(sps[2].rate < sps[0].rate, 'tempo wolne < normalne', { normal: sps[0].rate, slow: sps[2].rate });
  // 4) wymuszony tylko-polski zestaw: słówko EN nie może pójść polskim głosem
  const nov = await G(async () => {
    const s = window.__game.game.speech;
    const all = s.voices;
    s.voices = all.filter((v) => v.lang.startsWith('pl'));
    window.__speechLog.length = 0;
    const r = s.speak('apple', 'en', { force: true });
    const log = window.__speechLog.slice();
    s.voices = all;
    return { r, log };
  });
  t.ok(nov.r === false && !nov.log.some((e) => e.ev === 'speak'), 'brak głosu angielskiego → słówko nie jest czytane polskim głosem', nov);
  // 5) ręczny wybór głosu
  const manual = await G(() => {
    const s = window.__game.game.speech;
    s.cfg.voiceEn = 'g-en-us';
    const a = s.voiceFor('en')?.name;
    s.cfg.voiceEn = 'nieistniejący';
    const b = s.voiceFor('en')?.name;
    s.cfg.voiceEn = '';
    return { a, b };
  });
  t.ok(manual.a === 'Google US English' && manual.b === 'Google UK English Female', 'ręczny wybór głosu + powrót do auto, gdy brak głosu', manual);
  // 6) wyciszanie muzyki (duck) i dźwięk wyłączony
  const duck = await G(async () => {
    const g = window.__game.game;
    const s = g.speech;
    s.speak('cat', 'en', { force: true });
    const during = s.speaking;
    await new Promise((r) => setTimeout(r, 600));
    return { during, after: s.speaking };
  });
  t.ok(duck.during && !duck.after, 'flaga speaking: włączona w trakcie, wyłączona po końcu (muzyka wraca)', duck);
  const muted = await G(() => { const g = window.__game.game; g.audio.sound = false; const r = g.speech.speak('cat', 'en'); g.audio.sound = true; return r; });
  t.ok(muted === false, 'dźwięk wyłączony: bez force nic nie mówi', muted);
  // 7) przycisk „powtórz”
  const rep = await G(async () => { const s = window.__game.game.speech; s.speak('house', 'en', { force: true, slow: true }); window.__speechLog.length = 0; s.repeat(); return window.__speechLog.filter((e) => e.ev === 'speak'); });
  t.ok(rep.length === 1 && rep[0].text === 'house', 'powtórz: ta sama fraza', rep);
  await browser.close();
  t.ok(errs.length === 0, 'brak błędów konsoli', errs.slice(0, 3));
  return t;
}
