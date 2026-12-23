// Zadania w mieście, sklep i przymierzalnia: kupowanie, paczki od początku do końca, zapis trwającego
// zadania, przerywanie, błędy w szkole jazdy oraz misje „Zakupy” i „Znaki drogowe”.
import { join } from 'node:path';
import { T, begin, launch, SHOTS, until, answerRight } from './lib.mjs';

export const name = 'zadania w mieście, sklep i nowe misje';

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({ w: 640, h: 400 });
  await begin(page);
  const G = (f, a) => page.evaluate(f, a);
  const data = () => G(() => window.__game.game.save.data);
  const shown = (id) => G((i) => !document.getElementById(i).classList.contains('hidden'), id);
  /** awans może przykryć ekran – zamykamy go, jak zrobiłoby to dziecko */
  const levelUp = async () => {
    await page.waitForTimeout(400);
    if (await shown('levelUp')) await page.click('#luOk');
  };
  /** staje przy postaci (pieszo) */
  const stand = async (key) => {
    await G((k) => {
      const g = window.__game.game;
      if (g.inCar) {
        g.inCar.speed = 0;
        g.exitCar();
      }
      const n = g.npcs.list.find((q) => q.key === k);
      window.__game.tp(n.x + Math.sin(n.yaw) * 1.8, n.z + Math.cos(n.yaw) * 1.8, n.yaw + Math.PI);
    }, key);
    await page.waitForTimeout(900);
  };
  const answer = async () => {
    await until(page, () => !document.getElementById('dialog').classList.contains('hidden') && !!document.querySelector('#dialogCard .opt:not(.wrong), #dialogCard .chip, #dialogCard .key'), null, { timeout: 15000 });
    await answerRight(page, await G(() => window.__game.game.dialog.currentQ));
    await page.waitForTimeout(1500);
  };

  // --- sklep: auto kupujemy dopiero po drugim dotknięciu
  await G(() => {
    window.__game.game.save.data.money = 400;
  });
  await page.click('#bShop');
  await page.click('#shop [data-tab="cars"]');
  await page.click('#shopBody button[data-act="buy"][data-id="cruiser"]');
  t.ok((await data()).money === 400 && !(await data()).unlockedCars.includes('cruiser'), 'sklep: pierwsze dotknięcie tylko pyta');
  await page.click('#shopBody button[data-act="buy"][data-id="cruiser"]');
  t.ok((await data()).money === 280 && (await data()).unlockedCars.includes('cruiser'), 'sklep: drugie dotknięcie kupuje auto', (await data()).money);

  // --- przymierzalnia: dodatek za monety i rysunek w oknie
  await page.click('#shop [data-tab="style"]');
  await page.click('#shopBody button[data-act="look"]');
  await page.click('#lookRows button[data-slot="head"][data-item="glasses"]');
  t.ok(await shown('lookBuy'), 'przymierzalnia: pasek zakupu przy przymierzaniu');
  await page.click('#lookBuy button[data-act="buy"]');
  const d1 = await data();
  t.ok(d1.owned.includes('head:glasses') && d1.look.head === 'glasses' && d1.money === 240, 'przymierzalnia: okulary kupione i założone', { money: d1.money, head: d1.look.head });
  t.ok(await G(() => document.body.classList.contains('look-on') && getComputedStyle(document.getElementById('minimapWrap')).visibility === 'hidden'), 'przymierzalnia: minimapa nie zasłania postaci');
  await page.screenshot({ path: join(SHOTS, 'activities_look.png') });
  await page.click('#lookDone');
  t.ok(await G(() => !document.body.classList.contains('look-on')), 'po zamknięciu przymierzalni wraca HUD');
  await levelUp();

  // --- paczki: od pytania przy postaci do nagrody
  await stand('activity:delivery');
  await page.keyboard.press('e');
  await page.waitForTimeout(600);
  await page.click('#dgPrimary', { force: true });
  await answer();
  const panel = () => G(() => document.getElementById('taskText').textContent);
  t.ok((await G(() => window.__game.game.tasks.id)) === 'delivery' && /Paczka 1\/3/.test(await panel()), 'kurier: zadanie ruszyło po pytaniu', await panel());
  const before = (await data()).money;
  for (let i = 0; i < 3; i++) {
    const tg = await G(() => window.__game.game.tasks.target());
    await G(([x, z]) => window.__game.tp(x, z, 0), [tg.x, tg.z]);
    await page.waitForTimeout(1100);
  }
  t.ok(await until(page, () => !document.getElementById('dialog').classList.contains('hidden'), null, { timeout: 8000 }), 'kurier: po trzech paczkach okno z nagrodą');
  const d2 = await data();
  t.ok(d2.money > before && !(await G(() => window.__game.game.tasks.id)), 'kurier: monety dostane, zadanie zakończone', { z: before, na: d2.money });
  await page.click('#dgPrimary', { force: true });
  await levelUp();

  // --- trwające zadanie wraca po odświeżeniu strony
  await G(() => window.__game.activity('treasure'));
  await page.waitForTimeout(800);
  const chests = () => G(() => JSON.stringify(window.__game.game.tasks.serialize()?.data.chests));
  const saved = await chests();
  await G(() => window.__game.game.setPaused(true));
  await page.click('#pSave');
  await page.reload();
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  await begin(page);
  await page.waitForTimeout(800);
  t.ok((await G(() => window.__game.game.tasks.id)) === 'treasure' && (await chests()) === saved, 'po odświeżeniu to samo zadanie i te same skrzynie');
  t.ok(await G(() => document.body.classList.contains('task-on')), 'panel zadania widoczny po odświeżeniu');

  // --- przerwanie wymaga dwóch dotknięć
  await levelUp();
  await page.click('#taskCancel', { force: true });
  t.ok((await G(() => window.__game.game.tasks.id)) === 'treasure', 'przerwanie: pierwsze dotknięcie tylko pyta');
  await page.click('#taskCancel', { force: true });
  t.ok(!(await G(() => window.__game.game.tasks.id)), 'przerwanie: drugie dotknięcie kończy zadanie');

  // --- szkoła jazdy wyłapuje błędy (ruch uliczny wyłączamy, żeby nie przeszkadzał)
  await G(() => {
    const g = window.__game.game;
    if (g.inCar) g.exitCar();
    g.save.data.settings.traffic = 'off';
    g.applyTraffic(true);
    window.__game.enter(0);
  });
  const drive = async (index) => {
    await G((i) => window.__game.game.tasks.start('driving', { index: i }), index);
    await page.waitForTimeout(500);
  };
  const faults = () => G(() => window.__game.game.tasks.serialize()?.data.mistakes ?? []);
  /** rozpędza auto na północ (prędkość auta liczy się z bryły fizycznej, nie z pola) */
  const north = (v) => G((s) => window.__game.game.inCar.body.setLinvel({ x: 0, y: 0, z: s }, true), v);
  await drive(5);
  await G(() => window.__game.tp(-102.5, 75, Math.PI));
  await page.waitForTimeout(500);
  await G(() => window.__game.tp(-102.5, 35, Math.PI));
  await page.waitForTimeout(700);
  t.ok((await faults()).includes('stop'), 'szkoła jazdy: przejazd przez STOP bez zatrzymania to błąd', await faults());
  await drive(3);
  await G(() => window.__game.tp(2.5, 20, 0));
  for (let i = 0; i < 40 && !(await faults()).includes('zone'); i++) {
    await G(() => window.__game.game.inCar.z > 80 && window.__game.tp(2.5, 20, 0));
    await north(12);
    await page.waitForTimeout(150);
  }
  t.ok((await faults()).includes('zone'), 'szkoła jazdy: za szybko w strefie 30 to błąd', await faults());
  await drive(1);
  await G(() => window.__game.tp(2.5, -12, 0));
  await until(page, () => window.__game.game.t % 20 >= 10.3 && window.__game.game.t % 20 < 17, null, { timeout: 60000, step: 200 });
  // w jednym kroku: inaczej klatka „na postoju” zaliczyłaby wjazd bez błędu
  await G(() => {
    window.__game.tp(2.5, 0, 0);
    window.__game.game.inCar.body.setLinvel({ x: 0, y: 0, z: 5 }, true);
  });
  await page.waitForTimeout(500);
  t.ok((await faults()).some((f) => f.startsWith('red:')), 'szkoła jazdy: wjazd na czerwonym to błąd', await faults());
  await G(() => {
    window.__game.game.tasks.cancel();
    const c = window.__game.game.inCar;
    c.speed = 0;
    window.__game.game.exitCar();
  });
  await levelUp();

  // --- misje „Zakupy” i „Znaki drogowe”: komplet dobrych odpowiedzi daje nagrodę
  for (const [id, label] of [['shop', 'zakupy'], ['signs', 'znaki drogowe']]) {
    const money = (await data()).money;
    await stand('mission:' + id);
    await page.keyboard.press('e');
    await page.waitForTimeout(600);
    await page.click('#dgStart', { force: true });
    let asked = 0;
    for (; asked < 12; asked++) {
      await page.waitForTimeout(300);
      if (!(await G(() => !document.getElementById('dialog').classList.contains('hidden') && !!document.querySelector('#dialogCard .opt, #dialogCard .chip, #dialogCard .key')))) break;
      if (asked === 0) await page.screenshot({ path: join(SHOTS, `activities_${id}.png`) });
      await answer();
    }
    t.ok(asked === 10 && (await data()).money > money && (await data()).missions[id]?.bestStars === 3, `misja ${label}: ${asked} pytań, 3 gwiazdki i monety`, { asked, stars: (await data()).missions[id]?.bestStars });
    await G(() => window.__game.game.dialog.close());
    await levelUp();
  }

  t.ok(!errs.length, 'bez błędów strony', errs.slice(0, 3));
  await browser.close();
  return t;
}
