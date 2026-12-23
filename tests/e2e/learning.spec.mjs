// Nauka i sprawdzian w grze (EN i ES), z prawdziwymi nagraniami: karty z lektorem, sprawdzian z poznanych
// słówek, błędy bez kar, powtórki w następnej lekcji i osobne postępy Kuby, Taty i Gościa.
import { join } from 'node:path';
import { T, begin, launch, SHOTS, until } from './lib.mjs';

export const name = 'nauka słówek, sprawdzian i powtórki (profile osobno)';

const spy = () => {
  const el = window.__game.game.speech.element;
  const log = (window.__audio = []);
  for (const ev of ['playing', 'ended', 'error'])
    el.addEventListener(ev, () => log.push({ ev, src: decodeURIComponent(el.src.replace(location.origin + '/', '')), rate: el.playbackRate, dur: el.duration }));
};

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({ w: 640, h: 400 });
  const G = (f, a) => page.evaluate(f, a);
  const ready = () => page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  const events = () => G(() => window.__audio.splice(0));
  const finished = async () => {
    await page.waitForTimeout(150);
    await until(page, () => !window.__game.game.speech.speaking, null, { timeout: 25000, step: 100 });
    return events();
  };
  const urls = (lang, text, slow = false) => G(([l, x, sl]) => window.__game.game.speech.recording(l, x, sl)?.map((c) => c.url) ?? [], [lang, text, slow]);
  const same = (ev, list) => {
    const e = ev.filter((x) => x.ev === 'ended');
    return list.length > 0 && e.length === list.length && e.every((x, i) => x.src === list[i] && x.dur > 0.2);
  };
  const click = (sel) => page.click(sel, { force: true });
  const open = (id) => G((id) => window.__game.game.dialog.openIntro(window.__game.game.npcs.list.find((n) => n.key === `mission:${id}`).def), id);
  /** zamyka okno i ewentualny ekran awansu, jak zrobiłoby to dziecko */
  const close = async () => {
    await G(() => window.__game.game.dialog.close());
    await page.waitForTimeout(400);
    if (await G(() => !document.getElementById('levelUp').classList.contains('hidden'))) await page.click('#luOk');
  };
  const intro = () => G(() => ({ learn: document.getElementById('dgLearn')?.textContent, quiz: document.getElementById('dgStart')?.textContent, sum: document.querySelector('#dialogCard .learn-sum')?.textContent ?? '' }));
  const current = () => G(() => (window.__game.game.dialog.open && window.__game.game.dialog.quiz ? window.__game.game.dialog.currentQ : null));
  const good = async (q) => {
    if (q.build) {
      const used = new Set();
      for (const w of q.build.target) {
        const i = q.build.words.findIndex((x, k) => x === w && !used.has(k));
        used.add(i);
        await click(`#bdWords .chip[data-i="${i}"]`);
      }
    } else await click(`#dialogCard .opt[data-i="${q.answer}"]`);
    await click('#dgNext');
    await events(); // wymowa poprzedniej odpowiedzi nie liczy się przy następnym pytaniu
  };
  const bad = async (q, n) => {
    if (q.build) for (let i = 0; i < q.build.words.length; i++) await click(`#bdWords .chip[data-i="${i}"]`);
    else await click(`#dialogCard .opt[data-i="${[0, 1, 2, 3].filter((i) => i !== q.answer)[n]}"]`);
    await page.waitForTimeout(q.build ? 1100 : 300);
  };
  /** przechodzi cały sprawdzian; `errorsAt` – w którym pytaniu dwa razy źle */
  const quiz = async (lang, errorsAt = -1) => {
    const out = { items: [], leaks: [], wrong: null, feedback: '' };
    for (let n = 0; n < 10; n++) {
      await page.waitForTimeout(450);
      const q = await current();
      if (!q) break;
      const heard = await finished();
      const answer = await urls(lang, q.after.text);
      if (!q.speak && heard.some((e) => e.ev === 'playing' && answer.includes(e.src))) out.leaks.push(q.key);
      out.items.push(q.item);
      if (n === errorsAt) {
        out.wrong = q;
        await bad(q, 0);
        await bad(q, 1);
        await page.waitForTimeout(500);
        out.feedback = await G(() => document.getElementById('dgFb').textContent);
        await page.screenshot({ path: join(SHOTS, `learning_${lang}_blad.png`) });
        await finished();
      }
      await good(q);
    }
    return out;
  };

  await begin(page);
  await G(spy);
  await until(page, () => window.__game.game.speech.recording('es', 'rojo') !== null, null, { timeout: 15000 });

  for (const [id, lang] of [['spanish', 'es'], ['english', 'en']]) {
    // --- okno: dwa osobne tryby
    await open(id);
    const i0 = await intro();
    t.ok(/Poznaj słówka/.test(i0.learn) && /Sprawdź się/.test(i0.quiz) && !i0.sum, `${lang}: do wyboru „Poznaj słówka” i „Sprawdź się”`, i0);
    await page.screenshot({ path: join(SHOTS, `learning_${lang}_okno.png`) });

    // --- tryb nauki: karty czytane od razu
    await finished(); // ostatnie słowo poprzedniej lekcji może jeszcze brzmieć – nie liczy się do pierwszej karty
    await click('#dgLearn');
    const cards = await G(() => window.__game.game.dialog.learn.cards.map((c) => ({ id: c.id, text: c.text, pl: c.pl, sentence: c.sentence })));
    const problems = [];
    for (let i = 0; i < cards.length; i++) {
      await page.waitForTimeout(450);
      const auto = await finished();
      const c = cards[i];
      const ui = await G(() => ({ word: document.querySelector('.learn-word')?.textContent, pl: document.querySelector('.learn-pl')?.textContent, q: !!window.__game.game.dialog.currentQ }));
      if (ui.word !== c.text || ui.pl !== c.pl || ui.q || !same(auto, await urls(lang, c.text))) problems.push(`karta ${i + 1}: ${c.text} ${JSON.stringify(ui)} ${JSON.stringify(auto.map((e) => `${e.ev} ${e.src}`))}`);
      if (i === 0) {
        await click('#dgSlow');
        const slow = await finished();
        if (!same(slow, await urls(lang, c.text, true)) || !slow.some((e) => e.src.includes('/slow/') || e.rate < 0.9)) problems.push('wolniej');
        await click('#dgSpeak');
        if (!same(await finished(), await urls(lang, c.text))) problems.push('posłuchaj');
        await click('#dgAgain');
        if (!same(await finished(), await urls(lang, c.text))) problems.push('powtórz');
        if (c.sentence) {
          await click('#dgSent');
          if (!same(await finished(), await urls(lang, c.sentence))) problems.push('w zdaniu');
        }
        await page.screenshot({ path: join(SHOTS, `learning_${lang}_karta.png`) });
      }
      await click('#dgNext');
    }
    const end = await G(() => ({ list: document.querySelectorAll('#dialogCard .learn-list span').length, more: !!document.getElementById('dgMore'), quiz: !!document.getElementById('dgStart') }));
    t.ok(cards.length === 6 && !problems.length && end.list === 6 && end.more && end.quiz, `${lang}: 6 kart z wymową (🔊 🐢 🔁 💬), potem sprawdzian albo kolejne słówka`, problems.length ? problems : cards.map((c) => c.text));

    // --- sprawdzian z poznanych kart, w jednym pytaniu dwa błędy
    await click('#dgStart');
    await events();
    const r1 = await quiz(lang, 1);
    await page.waitForTimeout(400);
    const result = await G(() => document.getElementById('dialogCard').textContent);
    await page.screenshot({ path: join(SHOTS, `learning_${lang}_wynik.png`) });
    const fromCards = r1.items.filter((x) => cards.some((c) => c.id === x)).length;
    t.ok(r1.items.length === 6 && fromCards === 6, `${lang}: sprawdzian pyta o rzeczy z kart`, { fromCards, n: r1.items.length });
    t.ok(!r1.leaks.length, `${lang}: przed odpowiedzią lektor nie zdradza odpowiedzi`, r1.leaks);
    t.ok(/Nic nie szkodzi/.test(r1.feedback), `${lang}: po dwóch błędach spokojny komunikat i poprawna odpowiedź`, r1.feedback.slice(0, 120));
    t.ok(/Od razu dobrze: 5 \/ 6/.test(result) && /przećwiczymy/.test(result) && /\+50\s+monet/.test(result), `${lang}: wynik pozytywny, pełna nagroda mimo błędów (+50), podpowiedź co przećwiczyć`, result.replace(/\s+/g, ' ').slice(0, 220));
    await close();

    // --- następna lekcja: trudne słówko wraca
    await open(id);
    const i1 = await intro();
    t.ok(/Poznane/.test(i1.sum) && /Do powtórki: 1/.test(i1.sum), `${lang}: okno pokazuje postęp i powtórkę`, i1.sum);
    await click('#dgStart');
    const r2 = await quiz(lang);
    t.ok(r2.items.includes(r1.wrong.item), `${lang}: słówko z błędem wraca w następnej lekcji`, { wrong: r1.wrong.item, again: r2.items });
    await close();
  }

  // --- postępy osobno dla Kuby, Taty i Gościa
  const learned = () => G(() => window.__game.game.save.data.learn);
  await G(() => window.__game.game.save.save());
  const kuba = await learned();
  const switchTo = async (id) => {
    await G(() => window.__game.game.save.save());
    await page.reload();
    await ready();
    await Promise.all([page.waitForEvent('load', { timeout: 60000 }), click(`[data-prof="${id}"]`)]);
    await ready();
    await begin(page);
    await G(spy);
  };
  await switchTo('tata');
  await open('spanish');
  const tataIntro = await intro();
  t.ok(!tataIntro.sum && !Object.keys(await learned()).length, 'Tata: własne, puste postępy', tataIntro.sum);
  await click('#dgLearn');
  await page.waitForTimeout(500);
  await click('#dgQuit');
  t.ok(await G(() => !window.__game.game.dialog.open), 'kartę nauki można zamknąć przyciskiem ✖');
  const tata = await learned();
  t.ok(Object.keys(tata).length === 1, 'Tata: jedna obejrzana karta zapisana u Taty', Object.keys(tata));
  await switchTo('gosc');
  t.ok(!Object.keys(await learned()).length, 'Gość: własne, puste postępy');
  await switchTo('kuba');
  t.ok(JSON.stringify(await learned()) === JSON.stringify(kuba) && Object.keys(kuba).length >= 12, 'Kuba: postępy bez zmian po innych profilach', Object.keys(kuba).length);
  await open('spanish');
  t.ok(/Poznane/.test((await intro()).sum), 'Kuba: po odświeżeniu okno nadal pokazuje poznane słówka');
  await close();

  await browser.close();
  t.ok(!errs.length, 'bez błędów strony', errs.slice(0, 3));
  return t;
}
