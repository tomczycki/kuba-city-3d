// 0.4.3 w grze: monety zależą od dobrych odpowiedzi od razu, poziomy otwierają się po kolei (także nie da się
// tego obejść w ustawieniach), szybkie klikanie nic nie daje, monety z ulic mają limit dzienny,
// a na ekranie dotykowym działają klawiatura liczbowa i układanie z liter.
import { join } from 'node:path';
import { T, answerRight, answerWrong, begin, launch, SHOTS, until } from './lib.mjs';

export const name = '0.4.3: nagrody, blokady poziomów, klikanie na chybił trafił, dotyk';

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({ w: 900, h: 600 });
  const G = (f, a) => page.evaluate(f, a);
  const data = () => G(() => window.__game.game.save.data);
  await begin(page);
  // wyzwania dnia mają własne nagrody – tu liczymy tylko monety z lekcji i z ulic
  await G(() => {
    const g = window.__game.game;
    g.daily('answers', 0);
    g.save.data.daily.items.forEach((it) => (it.have = 999));
    g.save.data.daily.bonus = true;
  });
  const open = (id) => G((id) => window.__game.game.dialog.openIntro(window.__game.game.npcs.list.find((n) => n.key === `mission:${id}`).def), id);
  const current = () => G(() => (window.__game.game.dialog.open && window.__game.game.dialog.quiz ? window.__game.game.dialog.currentQ : null));
  const close = async () => {
    await G(() => window.__game.game.dialog.close());
    await page.waitForTimeout(400);
    if (await G(() => !document.getElementById('levelUp').classList.contains('hidden'))) await page.click('#luOk');
  };
  const chips = () => G(() => [...document.querySelectorAll('#dialogCard .lvl')].map((b) => ({ l: b.dataset.l, locked: b.classList.contains('locked'), on: b.classList.contains('on') })));
  /** przechodzi lekcję; `first`: 'good' – od razu dobrze, 'bad' – najpierw błąd (szybkie klikanie) */
  const lesson = async (first) => {
    let n = 0;
    for (; n < 12; n++) {
      await page.waitForTimeout(250);
      const q = await current();
      if (!q) break;
      if (first === 'bad') await answerWrong(page, q, 0);
      await answerRight(page, q);
      // lektor czyta odpowiedź – dziecko może od razu nacisnąć „Dalej”
      await page.click('#dgNext', { force: true, timeout: 4000 }).catch(() => {});
    }
    await page.waitForTimeout(300);
    return n;
  };

  // --- świeża gra: otwarty tylko Łatwy, zamkniętego nie włączysz ani w oknie, ani w ustawieniach
  await open('english');
  const fresh = await chips();
  t.ok(fresh.filter((c) => c.locked).length === 3 && fresh[0].on, 'nowy gracz: otwarty tylko poziom Łatwy', fresh);
  await page.click('#dialogCard .lvl[data-l="master"]', { force: true });
  const hint = await G(() => document.getElementById('lvlLock').textContent);
  t.ok((await chips())[0].on && /najpierw otwórz/.test(hint) && (await data()).levels.english === 'easy', 'dotknięcie zamkniętego Mistrza tylko wyjaśnia, jak go otworzyć', hint);
  await page.screenshot({ path: join(SHOTS, 'rewards_blokady.png') });
  await close();
  await G(() => window.__game.game.settings.toggle(true));
  const settings = await G(() => [...document.querySelectorAll('#settings [data-subj="english"]')].map((b) => b.disabled));
  await page.click('#settings [data-subj="english"][data-lv="hard"]', { force: true, timeout: 2000 }).catch(() => {});
  t.ok(JSON.stringify(settings) === '[false,true,true,true]' && (await data()).levels.english === 'easy', 'ustawienia: zamknięte poziomy wyłączone', settings);
  await G(() => window.__game.game.settings.toggle(false));
  // nawet ręcznie zmieniony zapis nie otworzy poziomu
  await G(() => (window.__game.game.save.data.levels.english = 'master'));
  await open('english');
  t.ok((await chips())[0].on, 'zmieniony ręcznie zapis: gra i tak daje Łatwy', await chips());
  await close();
  await G(() => (window.__game.game.save.data.levels.english = 'easy'));

  // --- gracz klikający na chybił trafił: każda pierwsza odpowiedź zła
  const before = await data();
  await open('english');
  const table = await G(() => document.querySelector('#dialogCard .lvl-table').textContent);
  await page.click('#dgStart', { force: true });
  // w czasie przerwy po błędzie kolejne kliknięcia nic nie robią
  await page.waitForTimeout(300);
  const q0 = await current();
  const wrongAt = [0, 1, 2, 3].filter((i) => i !== q0.answer);
  // dwa kliknięcia jedno po drugim w samej stronie (emulowana grafika opóźniałaby drugie o ponad sekundę)
  const locked = await G(([w, a]) => {
    for (const i of [w, a, a, a]) document.querySelector(`#dialogCard .opt[data-i="${i}"]`).click();
    return !window.__game.game.dialog.solved;
  }, [wrongAt[0], q0.answer]);
  t.ok(locked, 'zaraz po błędzie dalsze klikanie nic nie daje (chwila na przeczytanie)');
  await page.waitForFunction(() => !window.__game.game.dialog.busy, null, { timeout: 10000 });
  await answerRight(page, q0);
  await page.click('#dgNext', { force: true, timeout: 4000 }).catch(() => {});
  await lesson('bad');
  const random = await G(() => document.getElementById('dialogCard').textContent);
  await page.screenshot({ path: join(SHOTS, 'rewards_losowy.png') });
  const afterRandom = await data();
  t.ok(afterRandom.money === before.money && /Od razu dobrze: 0 \/ 10/.test(random) && /co najmniej połowę/.test(random), 'same zgadywanie: 0 monet i życzliwe wyjaśnienie', { table, money: afterRandom.money });
  await close();

  // --- gracz, który umie: pełna nagroda z premią, po dwóch zaliczeniach otwiera się Średni
  await open('english');
  await page.click('#dgStart', { force: true });
  await lesson('good');
  const perfect = await G(() => document.getElementById('dialogCard').textContent);
  t.ok(/10 \/ 10/.test(perfect) && /\+60\s+monet/.test(perfect) && /Jeszcze jedna/.test(perfect), 'komplet od razu: 60 monet i „jeszcze jedna lekcja”', perfect.replace(/\s+/g, ' ').slice(0, 200));
  await close();
  await open('english');
  await page.click('#dgStart', { force: true });
  await lesson('good');
  const second = await G(() => document.getElementById('dialogCard').textContent);
  await page.screenshot({ path: join(SHOTS, 'rewards_komplet.png') });
  t.ok(/Nowy poziom/.test(second) && (await data()).money === before.money + 120, 'druga zaliczona lekcja: otwiera się Średni', (await data()).money - before.money);
  await close();
  await open('english');
  const after = await chips();
  await close();
  await open('spanish');
  const other = await chips();
  t.ok(!after[1].locked && after[2].locked && other.filter((c) => c.locked).length === 3, 'otwarty tylko Średni i tylko w angielskim', { english: after, spanish: other });
  await close();

  // --- powtarzanie opanowanego materiału: połowa monet (nowe i trudne płacą w całości)
  await open('english');
  await page.click('#dgStart', { force: true });
  await page.waitForTimeout(250);
  // udajemy, że słówka tej lekcji były już dwa razy z rzędu od razu dobrze
  await G(() => {
    const g = window.__game.game;
    for (const q of g.dialog.missions.session.questions) g.save.data.mastery[`0:${q.item}`] = 2;
  });
  const beforeKnown = (await data()).money;
  await lesson('good');
  const known = await G(() => document.getElementById('dialogCard').textContent);
  await page.screenshot({ path: join(SHOTS, 'rewards_polowa.png') });
  t.ok(/\+30\s+monet/.test(known) && /10 z 10\), dają połowę monet/.test(known) && (await data()).money === beforeKnown + 30, 'opanowany materiał: 30 zamiast 60 monet, z wyjaśnieniem', known.replace(/\s+/g, ' ').slice(0, 260));
  await close();
  await open('english');
  const introKnown = await G(() => document.getElementById('dialogCard').textContent);
  await page.screenshot({ path: join(SHOTS, 'rewards_polowa_wstep.png') });
  t.ok(/za to, co już dobrze umiesz, jest połowa monet/i.test(introKnown), 'przed lekcją widać, że za opanowane jest połowa');
  await close();

  // --- monety z ulic: najwyżej 100 dziennie (dalej można zbierać dla zabawy)
  const street = await G(async () => {
    const g = window.__game.game;
    const coins = g.coins.list.filter((c) => !c.taken);
    const before = g.save.data.money;
    let value = 0,
      note = '';
    for (const c of coins) {
      if (value >= 140) break;
      value += c.v;
      window.__game.tp(c.x, c.z);
      await new Promise((r) => setTimeout(r, 120));
      note ||= document.getElementById('toasts').innerText.split('\n').find((x) => x.includes('komplet z ulic')) ?? '';
    }
    return { value, got: g.save.data.money - before, counted: g.save.data.tasksDay.count.street, note };
  });
  t.ok(street.value >= 120 && street.got === 100 && street.counted === 100 && !!street.note, 'z ulicy tylko 100 monet dziennie (z życzliwym komunikatem)', street);

  // --- zadania w mieście: powtarzanie tego samego daje coraz mniej, niewiedza zmniejsza nagrodę
  const tasks = await G(() => {
    const g = window.__game.game;
    const r = { stars: 3, coins: 40, xp: 20, know: { firstTry: 1, total: 1 }, text: '' };
    const full = [0, 1, 2, 3].map(() => g.activityPrize('delivery', r).coins);
    const guess = g.activityPrize('taxi', { ...r, know: { firstTry: 0, total: 1 } }).coins;
    return { full, guess };
  });
  t.ok(JSON.stringify(tasks.full) === '[40,20,0,0]' && tasks.guess === 16, 'to samo zadanie: 100%, 50%, potem tylko zabawa; zgadywanie 40%', tasks);

  await browser.close();
  t.ok(!errs.length, 'bez błędów strony', errs.slice(0, 3));

  // --- telefon (dotyk, poziomo): klawiatura liczbowa, układanie z liter, dalej na palec
  const m = await launch({ w: 844, h: 390, touch: true });
  const P = m.page;
  const H = (f, a) => P.evaluate(f, a);
  await begin(P);
  await H(() => {
    const d = window.__game.game.save.data;
    for (const s of ['math', 'english', 'spanish', 'road']) for (let l = 0; l < 3; l++) d.passes[`${s}:${l}`] = 2;
  });
  const ask = (q) => H((q) => ((window.__done = null), window.__game.game.dialog.ask('Test', q, (w) => (window.__done = w))), q);
  const find = (gen, level, kind) =>
    H(({ gen, level, kind }) => {
      for (let seed = 1; seed < 4000; seed++) {
        const q = window.__game.question(gen, level, seed % 10, seed);
        if (kind === 'input' ? q.input === 'number' : kind === 'money' ? q.input === 'money' : q.build && !!q.build.letters) return q;
      }
      return null;
    }, { gen, level, kind });
  const visible = () => H(() => [...document.querySelectorAll('#dialogCard .key, #bdWords .chip')].every((b) => {
    const r = b.getBoundingClientRect();
    return r.width >= 36 && r.height >= 36 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && r.top >= 0;
  }));
  const tapRight = async (q) => {
    if (q.input) {
      for (const ch of q.options[q.answer].split(' ')[0]) await P.tap(`#dialogCard .key[data-k="${ch}"]`);
      await P.tap('#dialogCard .key[data-k="ok"]');
    } else {
      const used = new Set();
      for (const w of q.build.target) {
        const i = q.build.words.findIndex((x, k) => x.toLowerCase() === w.toLowerCase() && !used.has(k));
        used.add(i);
        await P.tap(`#bdWords .chip[data-i="${i}"]`);
      }
    }
  };
  const results = [];
  for (const [gen, level, kind] of [['math', 3, 'input'], ['shop', 3, 'money'], ['vocab_en', 3, 'letters'], ['vocab_es', 2, 'letters']]) {
    const q = await find(gen, level, kind);
    if (!q) {
      results.push(`${gen}/${kind}: brak`);
      continue;
    }
    await ask(q);
    await P.waitForTimeout(600);
    const fits = await visible();
    await P.screenshot({ path: join(SHOTS, `rewards_dotyk_${gen}_${kind}.png`) });
    await tapRight(q);
    const solved = await until(P, () => window.__game.game.dialog.solved, null, { timeout: 5000, step: 100 });
    if (!solved || !fits) results.push(`${gen}/${kind}: solved=${solved} fits=${fits}`);
    await H(() => window.__game.game.dialog.close());
    await P.waitForTimeout(200);
  }
  t.ok(!results.length, 'dotyk: klawiatura liczbowa (liczby i złotówki) i litery mieszczą się na ekranie i działają', results);

  // nauka na telefonie: zdanie z tłumaczeniem i przyciski w zasięgu
  await H(() => window.__game.game.dialog.openIntro(window.__game.game.npcs.list.find((n) => n.key === 'mission:spanish').def));
  await P.tap('#dialogCard .lvl[data-l="medium"]');
  await P.tap('#dgLearn');
  let shown = null;
  for (let i = 0; i < 6 && !shown; i++) {
    await P.waitForTimeout(300);
    shown = await H(() => {
      const c = window.__game.game.dialog.learn.cards[window.__game.game.dialog.learn.i];
      const tr = document.querySelector('#dialogCard .learn-sent-pl');
      if (!c.sentence) return null;
      const r = document.getElementById('dgNext').getBoundingClientRect();
      return { sentence: c.sentence, pl: c.sentencePl, shown: tr?.textContent ?? '', next: r.bottom <= innerHeight + 1, sent: !!document.getElementById('dgSent') };
    });
    if (!shown) await P.tap('#dgNext');
  }
  await P.screenshot({ path: join(SHOTS, 'rewards_dotyk_nauka.png') });
  t.ok(shown && shown.shown === shown.pl && shown.sent, 'nauka: pod zdaniem jest polskie tłumaczenie, przycisk „W zdaniu” zostaje', shown);

  await m.browser.close();
  t.ok(!m.errs.length, 'telefon: bez błędów strony', m.errs.slice(0, 3));
  return t;
}
