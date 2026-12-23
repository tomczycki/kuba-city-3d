// Logika lektora: wybór źródła (nagranie / głos urządzenia), głosy EN/ES/PL i ich asynchroniczne ładowanie,
// zapasowe nagranie, gdy głos nie startuje, priorytety (lekcja > GPS), muzyka, wyciszenie, tempo.
// („🔁 Powtórz” w oknie lekcji sprawdza speech-lessons.spec.mjs.)
// UWAGA: speechSynthesis jest tu ZAMOCKOWANY – to test logiki, nie potwierdza, że słychać dźwięk.
import { T, launch, until } from './lib.mjs';

export const name = 'wymowa: logika lektora (zamockowany syntezator)';

const MOCK = () => {
  const VOICES = [
    { name: 'eSpeak English', lang: 'en-GB', voiceURI: 'espeak-en', localService: true },
    { name: 'Google US English', lang: 'en-US', voiceURI: 'g-en-us', localService: false },
    { name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'g-en-gb', localService: false },
    { name: 'Monica', lang: 'es-ES', voiceURI: 'monica', localService: true },
    { name: 'Paulina', lang: 'es_MX', voiceURI: 'paulina', localService: true },
    { name: 'Zosia', lang: 'pl-PL', voiceURI: 'zosia', localService: true },
    { name: 'Estonian Voice', lang: 'et-EE', voiceURI: 'et', localService: true },
  ];
  const listeners = {};
  const log = [];
  window.__speechLog = log;
  window.__voicesReady = false;
  window.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };
  let cur = null;
  const synth = {
    getVoices: () => (window.__voicesReady ? [...VOICES] : []),
    addEventListener: (n, f) => (listeners[n] ||= []).push(f),
    removeEventListener() {},
    paused: false,
    resume() {},
    get speaking() {
      return !!cur;
    },
    cancel() {
      if (cur) log.push({ ev: 'cancel', text: cur.text });
      cur = null;
    },
    speak(u) {
      if (u.text === ' ') return; // ciche odblokowanie pierwszym dotknięciem
      if (cur) log.push({ ev: 'OVERLAP', text: u.text });
      log.push({ ev: 'speak', text: u.text, voice: u.voice?.name, lang: u.lang, rate: u.rate, vol: u.volume });
      if (/Broken/.test(u.voice?.name ?? '')) return; // głos, który nigdy nie startuje
      cur = u;
      setTimeout(() => cur === u && u.onstart?.(), 20);
      setTimeout(() => {
        if (cur === u) {
          cur = null;
          u.onend?.();
        }
      }, 250);
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.__fireVoices = (extra) => {
    if (extra) VOICES.push(extra);
    window.__voicesReady = true;
    (listeners.voiceschanged || []).forEach((f) => f());
  };
};

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({ init: MOCK });
  const G = (f, a) => page.evaluate(f, a);
  await until(page, () => window.__game.game.speech.recording('en', 'dog') !== null, null, { timeout: 15000 });

  // 1) zanim przeglądarka poda głosy, gra mówi z nagrania – bez czekania i bez polskiego głosu
  const early = await G(async () => {
    const s = window.__game.game.speech;
    const r = await s.speak('dog', 'en', { force: true });
    return { n: s.voices.length, r, synth: window.__speechLog.length };
  });
  t.ok(early.n === 0 && early.r.ok && early.r.source === 'recording' && early.synth === 0, 'przed załadowaniem głosów: słówko z nagrania', early);

  // 2) voiceschanged ładuje głosy
  await G(() => window.__fireVoices());
  t.ok(await until(page, () => window.__game.game.speech.voices.length === 7, null, { timeout: 5000, step: 100 }), 'voiceschanged → 7 głosów');
  const pick = await G(() => {
    const s = window.__game.game.speech;
    return { en: s.voiceFor('en')?.name, es: s.voiceFor('es')?.name, pl: s.voiceFor('pl')?.name, enList: s.voicesFor('en').map((v) => v.name), esList: s.voicesFor('es').map((v) => v.name) };
  });
  t.ok(pick.en === 'Google UK English Female', 'EN: wybrany Google en-GB (nie eSpeak, nie en-US)', pick.en);
  t.ok(pick.enList.at(-1) === 'eSpeak English', 'EN: eSpeak na końcu listy', pick.enList);
  t.ok(pick.es === 'Monica' && pick.esList.includes('Paulina') && pick.esList.length === 2, 'ES: es-ES przed es_MX, et-EE odrzucony', pick.esList);
  t.ok(pick.pl === 'Zosia', 'PL: Zosia', pick.pl);

  // 3) automatycznie: zwykły głos urządzenia ustępuje nagraniu; „głos urządzenia” mówi właściwym językiem
  const src = await G(async () => {
    const s = window.__game.game.speech;
    const auto = await s.speak('dog', 'en', { force: true });
    s.cfg.source = 'device';
    window.__speechLog.length = 0;
    const en = await s.speak('dog', 'en', { force: true });
    const es = await s.speak('perro', 'es', { force: true });
    const pl = await s.speak('pies', 'pl', { force: true, slow: true });
    s.cfg.source = 'auto';
    return { auto, en, es, pl, log: window.__speechLog.filter((e) => e.ev === 'speak') };
  });
  t.ok(src.auto.source === 'recording', 'auto: bez naturalnego głosu gra nagranie', src.auto);
  t.ok(src.log.length === 3 && src.log[0].lang === 'en-GB' && src.log[1].voice === 'Monica' && src.log[2].voice === 'Zosia', 'głos urządzenia: EN, ES, PL właściwym głosem', src.log);
  t.ok(src.log[2].rate < src.log[0].rate, 'tempo wolne < normalne', { normal: src.log[0].rate, slow: src.log[2].rate });

  // 4) ręczny wybór głosu ma pierwszeństwo przed nagraniem; nieistniejący = automatycznie
  const manual = await G(async () => {
    const s = window.__game.game.speech;
    s.cfg.voiceEn = 'g-en-us';
    window.__speechLog.length = 0;
    const r = await s.speak('cat', 'en', { force: true });
    s.cfg.voiceEn = 'nieistniejący';
    const b = s.voiceFor('en')?.name;
    s.cfg.voiceEn = '';
    return { r, voice: window.__speechLog[0]?.voice, b };
  });
  t.ok(manual.r.source === 'device' && manual.voice === 'Google US English' && manual.b === 'Google UK English Female', 'wybrany głos czyta; po zniknięciu głosu – automatycznie', manual);

  // 5) naturalny głos ma w trybie auto pierwszeństwo przed nagraniem
  await G(() => window.__fireVoices({ name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', voiceURI: 'aria', localService: false }));
  const nat = await G(async () => {
    const s = window.__game.game.speech;
    window.__speechLog.length = 0;
    const r = await s.speak('house', 'en', { force: true });
    return { r, voice: window.__speechLog[0]?.voice };
  });
  t.ok(nat.r.source === 'device' && /Aria/.test(nat.voice), 'auto: naturalny głos przed nagraniem', nat);

  // 6) głos, który nie startuje → nagranie, a potem od razu nagranie
  await G(() => window.__fireVoices({ name: 'Broken Natural Voice', lang: 'es-ES', voiceURI: 'broken', localService: false }));
  const broken = await G(async () => {
    const s = window.__game.game.speech;
    window.__speechLog.length = 0;
    const t0 = performance.now();
    const a = await s.speak('rojo', 'es', { force: true });
    const first = performance.now() - t0;
    const tried = window.__speechLog.filter((e) => e.ev === 'speak').map((e) => e.voice);
    window.__speechLog.length = 0;
    const b = await s.speak('azul', 'es', { force: true });
    return { a, b, tried, again: window.__speechLog.length, first: Math.round(first) };
  });
  t.ok(broken.a.ok && broken.a.source === 'recording' && /Broken/.test(broken.tried[0]), 'głos nie startuje → po chwili nagranie', broken);
  t.ok(broken.b.source === 'recording' && broken.again === 0 && broken.first < 8000, 'następne słowo od razu z nagrania', { ms: broken.first });

  // 7) brak nagrania i brak głosu hiszpańskiego → nic po polsku, czytelny powód i komunikat
  const none = await G(async () => {
    const s = window.__game.game.speech;
    const all = s.voices;
    s.voices = all.filter((v) => v.lang.startsWith('pl'));
    window.__speechLog.length = 0;
    const r = await s.speak('zzz qqq', 'es', { force: true });
    const log = window.__speechLog.slice();
    s.voices = all;
    await new Promise((res) => setTimeout(res, 300));
    return { r, log, toast: document.getElementById('toasts').textContent };
  });
  t.ok(!none.r.ok && none.r.reason === 'no-source' && !none.log.length, 'bez nagrania i głosu: nic nie czyta polskim głosem', none.r);
  t.ok(/Nie udało się odtworzyć lektora \(hiszpański\)/.test(none.toast), 'poza lekcją pokazuje komunikat', none.toast);

  // 8) priorytety: GPS czeka na lektora; lekcja przerywa GPS; muzyka cichnie i wraca
  const prio = await G(async () => {
    const g = window.__game.game;
    const s = g.speech;
    const order = [];
    const a = s.speak('dog', 'en', { force: true, owner: 'dialog' }).then((r) => order.push(['lekcja', r.ok]));
    const b = s.speak('Zawróć.', 'pl', { priority: 'gps' }).then((r) => order.push(['gps', r.ok]));
    const during = { speaking: s.speaking, duck: g.audio.ducked };
    await Promise.all([a, b]);
    const c = s.speak('Zawróć.', 'pl', { priority: 'gps' });
    await new Promise((r) => setTimeout(r, 100));
    const d = s.speak('cat', 'en', { force: true });
    const [cr, dr] = [await c, await d];
    return { order, during, cr, dr, after: { speaking: s.speaking, duck: g.audio.ducked } };
  });
  t.ok(JSON.stringify(prio.order) === '[["lekcja",true],["gps",true]]', 'GPS poczekał, aż lektor lekcji skończy', prio.order);
  t.ok(prio.cr.reason === 'cancelled' && prio.dr.ok, 'przycisk lekcji przerywa GPS', [prio.cr, prio.dr]);
  t.ok(prio.during.speaking && prio.during.duck && !prio.after.speaking && !prio.after.duck, 'muzyka przyciszona tylko na czas mówienia', prio);

  // 9) wyciszenie, głośność zero, wolne nagranie, szybkie klikanie
  const misc = await G(async () => {
    const g = window.__game.game;
    const s = g.speech;
    g.audio.sound = false;
    const muted = await s.speak('cat', 'en');
    const forced = await s.speak('cat', 'en', { force: true });
    g.audio.sound = true;
    s.cfg.volume = 0;
    const zero = await s.speak('cat', 'en', { force: true });
    s.cfg.volume = 1;
    s.cfg.source = 'recorded'; // wcześniej wybraliśmy naturalny głos urządzenia – tu sprawdzamy nagrania
    const slow = await s.speak('red', 'en', { force: true, slow: true });
    const slowSrc = decodeURIComponent(s.element.src);
    const many = await Promise.all(['one', 'two', 'three', 'four', 'five'].map((w) => s.speak(w, 'en', { force: true })));
    s.cfg.source = 'auto';
    return { muted, forced, zero, slow, slowSrc, many: many.map((r) => (r.ok ? 'ok' : r.reason)), last: decodeURIComponent(s.element.src) };
  });
  t.ok(misc.muted.reason === 'muted' && misc.forced.ok, 'dźwięk gry wyłączony: sam nie mówi, przycisk mówi', misc.muted);
  t.ok(misc.zero.reason === 'volume', 'głośność 0: powód „volume”', misc.zero);
  t.ok(misc.slow.ok && /\/en\/slow\/red-/.test(misc.slowSrc), '🐢: wolne nagranie', misc.slowSrc);
  t.ok(misc.many.join() === 'cancelled,cancelled,cancelled,cancelled,ok' && /\/en\/five-/.test(misc.last), '5 szybkich wywołań: gra tylko ostatnie', misc.many);

  await browser.close();
  t.ok(errs.length === 0, 'brak błędów konsoli', errs.slice(0, 3));
  return t;
}
