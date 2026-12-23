// Wymowa w zadaniach z PRAWDZIWYMI nagraniami z gry, w przeglądarce bez głosów systemowych:
// wszystkie typy zadań językowych (EN, ES – takie same) i pytań po polsku; lektor nie zdradza odpowiedzi,
// po odpowiedzi czyta poprawną wymowę (po drugim błędzie też po polsku); przyciski Posłuchaj / Wolniej /
// Powtórz, wielokrotne odtwarzanie, zmiana języka, zadania w mieście, GPS a lektor, awaria dźwięku i test w ustawieniach.
// Sprawdzamy, że element <audio> naprawdę odtwarza plik (start, upływ czasu, koniec).
// UWAGA: headless Chromium nie ma głośników – to nie potwierdza, że dźwięk słychać na konkretnym urządzeniu.
import { T, begin, launch, until } from './lib.mjs';

export const name = 'wymowa: nagrania w zadaniach (bez głosów systemowych)';

const TYPES = ['pic', 'listen', 'pl2word', 'word2pl', 'cmd', 'sent', 'phr', 'build', 'ls', 'cloze', 'dlg', 'story', 'sit'];
const KINDS = { vocab_en: TYPES, vocab_es: TYPES };

/** dziennik tego, co naprawdę zagrał element <audio> */
const spy = () => {
  const el = window.__game.game.speech.element;
  const log = (window.__audio = []);
  for (const ev of ['playing', 'ended', 'pause', 'error'])
    el.addEventListener(ev, () => log.push({ ev, src: decodeURIComponent(el.src.replace(location.origin + '/', '')), rate: el.playbackRate, dur: el.duration, at: el.currentTime }));
};

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({});
  const G = (f, a) => page.evaluate(f, a);
  await begin(page);
  await G(spy);
  const voices = await G(() => window.speechSynthesis?.getVoices().length ?? 0);
  t.ok(true, `głosy systemowe w przeglądarce testowej: ${voices} (lektor ma działać z nagrań)`);
  const manifest = await until(page, () => window.__game.game.speech.recording('es', 'rojo') !== null, null, { timeout: 15000 });
  t.ok(manifest, 'manifest nagrań wczytany');

  const events = () => G(() => window.__audio.splice(0));
  /** czeka, aż skończy się ostatnie odtwarzanie; zwraca zdarzenia */
  const finished = async (timeout = 25000) => {
    await page.waitForTimeout(150);
    await until(page, () => !window.__game.game.speech.speaking, null, { timeout, step: 100 });
    return events();
  };
  const played = (ev, dir) => {
    const ends = ev.filter((e) => e.ev === 'ended');
    return ends.length > 0 && ends.every((e) => e.src.startsWith(dir)) && ends.every((e) => e.dur > 0.2);
  };

  // --- wszystkie typy zadań językowych
  /** adresy nagrań dla tekstu (to samo, co odtwarza gra) */
  const urls = (lang, text, slow = false) => G(([l, x, sl]) => window.__game.game.speech.recording(l, x, sl)?.map((c) => c.url) ?? [], [lang, text, slow]);
  const ends = (ev) => ev.filter((e) => e.ev === 'ended');
  /** zagrały dokładnie te nagrania, po kolei i do końca */
  const same = (ev, list) => {
    const e = ends(ev);
    return list.length > 0 && e.length === list.length && e.every((x, i) => x.src === list[i] && x.dur > 0.2);
  };
  const ask = (q) => G((q) => ((window.__done = null), window.__game.game.dialog.ask('Test', q, (w) => (window.__done = w))), q);
  /** dobra odpowiedź; `hold`: nie przeskakuj dalej (jak dziecko, które słucha jeszcze raz) */
  const answer = async (q, hold = true) => {
    if (q.build) {
      const used = new Set();
      for (const w of q.build.target) {
        const i = q.build.words.findIndex((x, k) => x === w && !used.has(k));
        used.add(i);
        await page.click(`#bdWords .chip[data-i="${i}"]`, { force: true });
      }
    } else await page.click(`#dialogCard .opt[data-i="${q.answer}"]`, { force: true });
    if (hold) await G(() => (window.__game.game.dialog.held = true));
  };
  const state = () => G(() => ({ speak: !!document.getElementById('dgSpeak'), locked: !!document.querySelector('#dialogCard .speak.locked'), fb: document.getElementById('dgFb')?.textContent ?? '', note: document.getElementById('dgAudio')?.textContent ?? '' }));
  const bad = [];
  const leaks = [];
  let count = 0;
  for (const [gen, kinds] of Object.entries(KINDS)) {
    const lang = gen.slice(-2);
    const found = await G(({ gen, kinds }) => {
      const out = {};
      for (let seed = 1; seed < 3000 && Object.keys(out).length < kinds.length; seed++) {
        const level = seed % 4;
        const q = window.__game.question(gen, level, seed % 8, seed);
        const kind = q.key.split(':')[0];
        if (!out[kind]) out[kind] = q;
      }
      return out;
    }, { gen, kinds });
    const missing = kinds.filter((k) => !found[k]);
    t.ok(!missing.length, `${gen}: wylosowane wszystkie typy zadań`, missing.length ? missing : kinds.length);
    for (const [kind, q] of Object.entries(found)) {
      count++;
      const fail = (m, ev) => bad.push(`${gen}/${kind}: ${m} ${JSON.stringify(ev?.slice(-3))}`);
      await ask(q);
      await page.waitForTimeout(450); // autoodtwarzanie rusza po 300 ms
      const auto = await finished();
      const before = await state();
      if (q.speak) {
        // to, co i tak jest w pytaniu: można słuchać przed odpowiedzią
        const want = await urls(lang, q.speak.text);
        if ((q.speak.auto || (!q.context && !q.build)) && !same(auto, want)) fail('brak autoodtwarzania', auto);
        await page.click('#dgSpeak');
        const normal = await finished();
        if (!same(normal, want)) fail('Posłuchaj', normal);
        await page.click('#dgSlow');
        const slow = await finished();
        if (!same(slow, await urls(lang, q.speak.text, true)) || !slow.some((e) => e.src.includes('/slow/') || e.rate < 0.9)) fail('Wolniej', slow);
        await page.click('#dgAgain');
        const again = await finished();
        if (!same(again, await urls(lang, q.speak.text, true))) fail('Powtórz (ostatnie, wolne)', again);
        if (q.speak.sentence) {
          await page.click('#dgSent');
          const sent = await finished();
          if (!same(sent, await urls(lang, q.speak.sentence))) fail('Zdanie', sent);
        }
      } else if (auto.some((e) => e.ev === 'playing' || e.ev === 'ended') || before.speak || !before.locked) leaks.push(`${gen}/${kind}: ${auto.length} ${before.speak} ${before.locked}`);
      // dobra odpowiedź → poprawna wymowa, przyciski działają do woli
      await answer(q);
      const said = await finished();
      if (!same(said, await urls(lang, q.after.text))) fail('po odpowiedzi brak poprawnej wymowy', said);
      const after = await state();
      if (!after.speak || !after.fb.includes(q.after.text)) fail('po odpowiedzi brak przycisków lub zapisu słowa', [after.fb]);
      await page.click('#dgSlow');
      const slow2 = await finished();
      if (!same(slow2, await urls(lang, q.after.text, true))) fail('po odpowiedzi: Wolniej', slow2);
      await page.click('#dgAgain');
      if (!same(await finished(), await urls(lang, q.after.text, true))) fail('po odpowiedzi: Powtórz');
      await page.click('#dgSpeak');
      if (!same(await finished(), await urls(lang, q.after.text))) fail('po odpowiedzi: Posłuchaj');
      if (after.note) fail('komunikat o błędzie', [after.note]);
      await page.click('#dgNext', { force: true });
      if (!(await until(page, () => window.__done === 0, null, { timeout: 5000, step: 100 }))) fail('„Dalej” nie zalicza zadania');
      await G(() => window.__game.game.dialog.close());
      await events();
    }
  }
  t.ok(!leaks.length, `przed odpowiedzią lektor nie czyta odpowiedzi (słówka z polskiego, zwroty, luki, sytuacje, układanki)`, leaks.slice(0, 5));
  t.ok(!bad.length, `zadania językowe: 🔊 🐢 🔁 i „zdanie” grają właściwe nagrania, po odpowiedzi poprawna wymowa (${count} typów)`, bad.slice(0, 5));

  // --- dwa błędy: pozytywne komunikaty, potem odpowiedź na ekranie i w lektorze
  const errorsBad = [];
  for (const lang of ['en', 'es'])
    for (const kind of ['word2pl', 'pl2word', 'cmd', 'build']) {
      const q = await G(({ gen, kind }) => {
        for (let seed = 1; seed < 3000; seed++) {
          const q = window.__game.question(gen, 1 + (seed % 2), seed % 8, seed);
          if (q.key.split(':')[0] === kind) return q;
        }
      }, { gen: `vocab_${lang}`, kind });
      const fail = (m, x) => errorsBad.push(`${lang}/${kind}: ${m} ${JSON.stringify(x)}`);
      await ask(q);
      await page.waitForTimeout(450);
      await finished();
      /** celowo źle: dwie różne błędne odpowiedzi albo zła kolejność słów */
      const wrong = async (n) => {
        if (q.build) {
          // kolejność z ekranu jest zawsze pomieszana (inaczej zdradzałaby odpowiedź)
          for (let i = 0; i < q.build.words.length; i++) await page.click(`#bdWords .chip[data-i="${i}"]`, { force: true });
        } else await page.click(`#dialogCard .opt[data-i="${[0, 1, 2, 3].filter((i) => i !== q.answer)[n]}"]`, { force: true });
      };
      await wrong(0);
      await page.waitForTimeout(400);
      const first = await events();
      const s1 = await state();
      if (first.some((e) => e.ev === 'playing') || !/Spróbuj jeszcze raz/.test(s1.fb)) fail('po 1. błędzie', [s1.fb, first.length]);
      if (!q.speak && s1.speak) fail('po 1. błędzie lektor już odblokowany');
      await page.waitForTimeout(q.build ? 900 : 100);
      await wrong(1);
      await page.waitForTimeout(400);
      let second = await finished();
      await page.waitForTimeout(300);
      second = second.concat(await finished());
      const s2 = await state();
      const want = [...(await urls(lang, q.after.text)), ...(q.sayPl ? await urls('pl', q.sayPl) : [])];
      const answerText = q.build ? q.build.target.join(' ') : q.options[q.answer];
      if (!/Nic nie szkodzi/.test(s2.fb) || !s2.fb.includes(answerText)) fail('po 2. błędzie brak pokazanej odpowiedzi', [s2.fb]);
      if (!same(second, want)) fail('po 2. błędzie brak przeczytanej odpowiedzi', [ends(second).map((e) => e.src), want]);
      if (!q.build) {
        await answer(q, false);
        if (!(await until(page, () => window.__done === 2, null, { timeout: 15000, step: 200 }))) fail('nie przeszło dalej po dobrej odpowiedzi');
      }
      await G(() => window.__game.game.dialog.close());
      await finished();
    }
  t.ok(!errorsBad.length, 'po błędzie druga próba (bez lektora), po drugim: odpowiedź na ekranie i przeczytana (EN/ES, także po polsku)', errorsBad.slice(0, 4));

  // --- bez dotykania: po dobrej odpowiedzi i wymowie okno samo idzie dalej
  const auto = await G(() => window.__game.question('vocab_es', 0, 1, 3));
  await ask(auto);
  await page.waitForTimeout(450);
  await finished();
  const t0 = Date.now();
  await answer(auto, false);
  const went = await until(page, () => window.__done === 0, null, { timeout: 15000, step: 100 });
  const spoke = ends(await events()).map((e) => e.src);
  t.ok(went && spoke.includes((await urls('es', auto.after.text))[0]), 'po dobrej odpowiedzi: wymowa i samo przejście dalej', { ms: Date.now() - t0 });
  await G(() => window.__game.game.dialog.close());

  // --- pytania po polsku (znaki i przepisy)
  const pl = await G(() => {
    const out = [];
    const seen = new Set();
    for (let seed = 1; seed < 400 && out.length < 4; seed++) {
      const q = window.__game.question('signs', seed % 4, seed % 8, seed);
      const kind = q.key?.split(':')[0];
      if (q.speak && !seen.has(kind)) (seen.add(kind), out.push(q));
    }
    return out;
  });
  const plBad = [];
  for (const q of pl) {
    await G((q) => window.__game.game.dialog.ask('Znaki', q, () => {}), q);
    await finished();
    await page.click('#dgSpeak');
    if (!played(await finished(), 'audio/pl/')) plBad.push(q.speak.text);
    await page.click('#dgSlow');
    const slow = await finished();
    if (!played(slow, 'audio/pl/') || !slow.some((e) => e.ev === 'ended' && e.rate < 0.9)) plBad.push('wolno: ' + q.speak.text);
    await G(() => window.__game.game.dialog.close());
  }
  t.ok(pl.length >= 2 && !plBad.length, `pytania po polsku (znaki, przepisy): ${pl.length} typów czytanych po polsku, 🐢 wolniej`, plBad);

  // --- wielokrotne klikanie: nic się nie nakłada, ostatnie odtworzenie kończy się normalnie
  const q = await G(() => {
    for (let seed = 1; seed < 500; seed++) {
      const x = window.__game.question('vocab_es', 0, seed % 8, seed);
      if (x.speak) return x;
    }
  });
  await G((q) => window.__game.game.dialog.ask('Test', q, () => {}), q);
  await finished();
  for (let i = 0; i < 8; i++) await page.click(i % 3 === 0 ? '#dgSlow' : i % 3 === 1 ? '#dgSpeak' : '#dgAgain');
  const rapid = await finished();
  t.ok(rapid.filter((e) => e.ev === 'ended').length === 1 && !rapid.some((e) => e.ev === 'error'), '8 szybkich kliknięć: jedno pełne odtworzenie (ostatnie), bez błędów', rapid.map((e) => e.ev));

  // --- muzyka cichnie na czas lektora, GPS nie przerywa lekcji
  const duck = await G(async () => {
    const g = window.__game.game;
    const done = g.speech.speak('rojo', 'es', { force: true, owner: 'dialog' });
    await new Promise((r) => setTimeout(r, 150));
    const during = { duck: g.audio.ducked, src: g.speech.element.src };
    g.nav.onSay('Zawróć.'); // komunikat GPS w trakcie lektora
    const stillLesson = g.speech.element.src === during.src;
    await done;
    await new Promise((r) => setTimeout(r, 200));
    const gps = g.speech.element.src;
    await new Promise((r) => setTimeout(r, 2500));
    return { during: during.duck, stillLesson, gps: decodeURIComponent(gps), after: g.audio.ducked };
  });
  t.ok(duck.during && !duck.after, 'muzyka przyciszona podczas lektora i przywrócona po nim', duck);
  t.ok(duck.stillLesson && duck.gps.includes('/audio/pl/zawroc-'), 'GPS czeka, aż lektor skończy, i dopiero wtedy mówi', duck.gps);
  await G(() => window.__game.game.dialog.close());
  await events();

  // --- kolejny komunikat GPS czeka na koniec poprzedniego (nie urywa go w pół słowa)
  await G(async () => {
    const g = window.__game.game;
    g.nav.onSay('Prowadzę do celu: szkoła hiszpańskiego.');
    await new Promise((r) => setTimeout(r, 700));
    g.nav.onSay('Skręć w prawo.');
  });
  const two = (await finished()).filter((e) => e.ev === 'ended');
  t.ok(two.length === 2 && two[0].src.includes('prowadze_do_celu_szkola_hiszpanskiego') && two[0].at >= two[0].dur - 0.1 && two[1].src.includes('skrec_w_prawo'), 'kolejny komunikat GPS nie urywa poprzedniego', two.map((e) => `${e.src.split('/').pop()} ${e.at.toFixed(1)}/${e.dur.toFixed(1)}`));

  // --- zadania w mieście: polecenie czytane samo i na przycisk
  const tasks = [];
  /** okno z pytaniem w zadaniu (kurier, taxi): odpowiadamy poprawnie */
  const answerDialog = async () => {
    for (let n = 0; n < 3 && (await G(() => window.__game.game.dialog.open)); n++) {
      await page.waitForTimeout(450);
      await finished();
      const a = await G(() => {
        const d = window.__game.game.dialog;
        return d.open && !d.solved ? d.currentQ?.answer : undefined;
      });
      if (a !== undefined) await page.click(`#dialogCard .opt[data-i="${a}"]`, { force: true });
      // po dobrej odpowiedzi: wymowa, potem okno samo się zamyka
      await until(page, () => !window.__game.game.dialog.open || !window.__game.game.dialog.solved, null, { timeout: 15000, step: 100 });
    }
  };
  const check = async (id) => {
    await page.waitForTimeout(400);
    await finished();
    const say = await G(() => window.__game.game.tasks.current?.status().say);
    if (!say) return tasks.push({ id, say: null });
    await page.click('#taskSay', { force: true });
    const ev = await finished();
    // po poleceniu może jeszcze odezwać się GPS (po polsku) – liczy się to, co zagrało od razu po kliknięciu
    const ok = played(ev.filter((e) => e.ev === 'ended').slice(0, 1), `audio/${say.lang}/`);
    await page.click('#taskSlow', { force: true });
    const slow = (await finished()).filter((e) => e.ev === 'ended').slice(0, 1);
    const slowOk = slow.length === 1 && slow[0].src.startsWith(`audio/${say.lang}/`) && (slow[0].src.includes('/slow/') || slow[0].rate < 0.9);
    tasks.push({ id, lang: say.lang, ok: ok && slowOk, ...(ok && slowOk ? {} : { ev: [...ev, ...slow].map((e) => `${e.ev} ${e.src} ${e.rate}`) }) });
  };
  const stop = async () => {
    await G(() => window.__game.game.tasks.cancel());
    await events();
  };
  for (const id of ['collect', 'treasure', 'delivery']) {
    await G((id) => window.__game.activity(id), id);
    await page.waitForTimeout(600);
    await answerDialog();
    await check(id);
    await stop();
  }
  // taxi i szkoła jazdy: z autem (pasażer: podjeżdżamy i odpowiadamy, instruktor: start i pierwszy skręt)
  await G(() => window.__game.enter(0));
  await until(page, () => !!window.__game.game.inCar, null, { timeout: 8000 });
  await G(() => window.__game.activity('taxi'));
  await G(() => {
    const a = window.__game.game.tasks.current;
    const d = a.door(a.ride().from);
    window.__game.tp(d.x, d.z);
  });
  await until(page, () => window.__game.game.dialog.open, null, { timeout: 15000 });
  await answerDialog();
  await check('taxi');
  await stop();
  await G(() => window.__game.activity('driving'));
  await check('driving: start');
  await G(() => (window.__game.game.tasks.current.index = 1));
  await check('driving: skręt');
  await stop();
  await G(() => window.__game.game.exitCar());
  t.ok(tasks.length === 6 && tasks.every((x) => x.ok), 'zadania w mieście (zbieranie, skarby, kurier, taxi, szkoła jazdy): polecenie z nagrania, 🔊 i wolniej 🐢', tasks);

  // --- GPS do każdego znacznika: powitanie ma nagranie
  const gps = await G(() => {
    const g = window.__game.game;
    const labels = [];
    for (const m of g.npcs.list) {
      const def = m.def;
      const say = (def.place ?? def.title ?? '').toLocaleLowerCase('pl');
      if (say) labels.push(say);
    }
    return labels.filter((l) => !g.speech.recording('pl', `Prowadzę do celu: ${l}.`));
  });
  t.ok(!gps.length, 'GPS: powitanie dla wszystkich osób na mapie ma nagranie', gps);

  // --- zmiana języka w trakcie: hiszpański → angielski → polski
  const switched = [];
  for (const [text, lang] of [['rojo', 'es'], ['red', 'en'], ['Zawróć.', 'pl'], ['perro', 'es']]) {
    await G(({ text, lang }) => window.__game.game.speech.speak(text, lang, { force: true }), { text, lang });
    switched.push(...(await events()).filter((e) => e.ev === 'ended').map((e) => e.src.split('/')[1] === lang));
  }
  t.ok(switched.length === 4 && switched.every(Boolean), 'zmiana języka: każda wypowiedź z nagrania swojego języka', switched);

  // --- przycisk „Pokaż tekst” i awaria dźwięku (pliki niedostępne, brak głosów)
  const listen = await G(() => {
    for (let seed = 1; seed < 500; seed++) {
      const q = window.__game.question('vocab_es', 0, seed % 8, seed);
      if (q.textAlt) return q;
    }
  });
  await G((q) => window.__game.game.dialog.ask('Test', q, () => {}), listen);
  await finished();
  await page.click('#dgRead');
  const read = await G(() => ({ big: document.querySelector('#dialogCard .q-big').textContent, prompt: document.querySelector('#dialogCard .q-prompt').textContent }));
  t.ok(read.big === listen.speak.text && read.prompt.startsWith('Przeczytaj'), '„Pokaż tekst”: słowo na ekranie zamiast słuchania', read);
  await G(() => window.__game.game.dialog.close());

  await page.route('**/audio/**/*.mp3', (r) => r.abort());
  const answers = await G(() => {
    const g = window.__game.game;
    const orig = g.dialog.onAnswer;
    window.__answers = [];
    g.dialog.onAnswer = (ok, w) => (window.__answers.push({ ok, w }), orig?.(ok, w));
    return true;
  });
  const listen2 = await G(() => {
    for (let seed = 500; seed < 900; seed++) {
      const q = window.__game.question('vocab_es', 1, seed % 8, seed);
      if (q.textAlt) return q;
    }
  });
  await G((q) => (window.__done = null, window.__game.game.dialog.ask('Test', q, (w) => (window.__done = w))), listen2);
  const fallback = await until(page, () => document.querySelector('#dialogCard .q-big')?.classList.contains('txt') && /Nie udało się/.test(document.getElementById('dgAudio')?.textContent ?? ''), null, { timeout: 15000, step: 200 });
  const note = await G(() => document.getElementById('dgAudio')?.textContent);
  t.ok(answers && fallback, 'awaria dźwięku: tekst pojawia się sam i jest czytelny komunikat', note);
  await page.click(`#dialogCard .opt[data-i="${listen2.answer}"]`, { force: true });
  await page.waitForTimeout(1800);
  if (await G(() => window.__game.game.dialog.open)) await page.click('#dgNext, #dgPrimary', { timeout: 3000 }).catch(() => {});
  await until(page, () => window.__done !== null, null, { timeout: 8000 });
  const res = await G(() => ({ done: window.__done, a: window.__answers }));
  t.ok(res.done === 0 && res.a.some((x) => x.ok), 'odpowiedź po awarii zaliczona jak zwykle (bez błędów, punkty bez zmian)', res);
  await G(() => window.__game.game.dialog.close());
  // kolejne zadanie ze słuchu w tym języku od razu z tekstem
  await G((q) => window.__game.game.dialog.ask('Test', q, () => {}), listen);
  await page.waitForTimeout(300);
  t.ok(await G(() => document.querySelector('#dialogCard .q-big').classList.contains('txt')), 'następne zadanie ze słuchu w tym języku od razu z tekstem');
  await G(() => window.__game.game.dialog.close());

  // --- ustawienia: test dźwięku dla każdego języka
  await G(() => window.__game.game.settings.toggle(true));
  const failures = [];
  for (const lang of ['en', 'es', 'pl']) {
    await page.click(`#settings [data-sample="${lang}"]:not([data-slow])`);
    const ok = await until(page, (l) => document.querySelector(`#settings [data-result="${l}"]`).textContent.startsWith('❌'), lang, { timeout: 15000, step: 200 });
    if (!ok) failures.push(await G((l) => document.querySelector(`#settings [data-result="${l}"]`).textContent, lang));
  }
  t.ok(!failures.length, 'test w ustawieniach przy awarii: czytelne ❌ dla EN, ES, PL', failures);
  await page.unroute('**/audio/**/*.mp3');
  const results = [];
  for (const lang of ['en', 'es', 'pl'])
    for (const slow of [false, true]) {
      await page.click(`#settings [data-sample="${lang}"]${slow ? '[data-slow]' : ':not([data-slow])'}`);
      await page.waitForTimeout(200);
      await finished();
      const text = await G((l) => document.querySelector(`#settings [data-result="${l}"]`).textContent, lang);
      const ev = await events();
      results.push({ lang, slow, ok: text.startsWith('✔') && text.includes('nagranie'), text: text.slice(0, 40) });
      void ev;
    }
  t.ok(results.every((r) => r.ok), 'test w ustawieniach: ✔ nagranie dla EN, ES, PL w obu tempach', results.filter((r) => !r.ok));

  // --- wybór źródła i dawne „bez MP3”
  await page.click('#settings [data-source="device"]');
  const src = await G(() => ({ source: window.__game.game.speech.source, cfg: window.__game.game.save.data.settings.speech.source }));
  await G(() => ((window.__game.game.save.data.settings.speech.source = 'auto'), (window.__game.game.save.data.settings.speech.mp3 = false)));
  const legacy = await G(() => window.__game.game.speech.source);
  await G(() => (window.__game.game.save.data.settings.speech.mp3 = true));
  t.ok(src.source === 'device' && src.cfg === 'device' && legacy === 'device', 'źródło lektora zapisuje się; dawne „bez MP3” = głos urządzenia', { src, legacy });
  await G(() => window.__game.game.settings.toggle(false));

  await browser.close();
  const real = errs.filter((e) => !/Failed to load resource|ERR_FAILED/.test(e)); // celowo odcięte pliki
  t.ok(real.length === 0, 'brak błędów konsoli (poza celowo odciętymi plikami)', real.slice(0, 3));
  return t;
}
