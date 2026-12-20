// Regresja podstawowych funkcji: zapis / odczyt (także starego zapisu), GPS, wsiadanie, wyścig (start / przerwanie), powrót do garażu (R).
import { T, begin, launch, until, URL_BASE } from './lib.mjs';

export const name = 'regresja: zapis, GPS, auto, wyścig, powrót do garażu';

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch();
  await begin(page);
  const G = (f, a) => page.evaluate(f, a);

  // --- zapis: zmiana pieniędzy → localStorage → odtworzenie po przeładowaniu
  await G(() => { const g = window.__game.game; g.save.data.money = 777; g.save.data.settings.showFps = true; g.save.save(); });
  const raw = await G(() => JSON.parse(localStorage.getItem('kubacity3d.save.v1')));
  t.ok(raw.v === 1 && raw.money === 777, 'zapis w localStorage (v1)', { v: raw.v, money: raw.money });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  t.ok(await G(() => window.__game.game.save.data.money === 777 && window.__game.game.save.data.settings.showFps === true), 'odczyt zapisu po przeładowaniu');

  // --- stary zapis bez nowych pól dostaje wartości domyślne (zgodność wsteczna)
  await G(() => { const d = JSON.parse(localStorage.getItem('kubacity3d.save.v1')); delete d.settings.showFps; delete d.races; delete d.settings.graphics; d.money = 55; localStorage.setItem('kubacity3d.save.v1', JSON.stringify(d)); });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  const old = await G(() => { const s = window.__game.game.save.data; return { money: s.money, fps: s.settings.showFps, gfx: s.settings.graphics, races: typeof s.races }; });
  t.ok(old.money === 55 && old.fps === false && old.gfx === 'high' && old.races === 'object', 'stary zapis: brakujące pola uzupełnione domyślnymi', old);

  await begin(page);
  // --- wsiadanie do auta + GPS
  await G(() => window.__game.game.debug.enter(0));
  t.ok(await G(() => window.__game.game.inCar?.def.id === 'mini'), 'wsiadanie do Kuby Mini');
  await G(() => {
    const g = window.__game.game;
    g.debug.tp(0, -50, 0);
    g.nav.setTarget({ x: 100, z: 100, label: 'Test', icon: '📍', kind: 'custom' }, { x: g.inCar.x, z: g.inCar.z }, g.inCar.yaw);
  });
  const nav = await G(() => { const n = window.__game.game.nav; return { active: n.active, len: n.route?.total }; });
  t.ok(nav.active && nav.len > 100, 'GPS: trasa wyznaczona ulicami', nav);
  await G(() => window.__game.game.nav.cancel());
  t.ok(await G(() => !window.__game.game.nav.active), 'GPS: anulowanie trasy');

  // --- wyścig: start (odliczanie), przerwanie
  await G(() => { const g = window.__game.game; g.debug.tp(0, 0, 0); g.race.begin(g.debug.races[0]); });
  t.ok(await G(() => window.__game.game.race.active && window.__game.game.race.locked), 'wyścig: start z odliczaniem (sterowanie zablokowane)');
  const unlocked = await until(page, () => !window.__game.game.race.locked, null, { timeout: 40000, step: 300 });
  t.ok(unlocked, 'wyścig: po odliczaniu sterowanie odblokowane');
  await G(() => window.__game.game.race.cancel());
  t.ok(await G(() => !window.__game.game.race.active), 'wyścig: przerwanie przyciskiem Stop');

  // --- R: powrót do garażu bez opłat
  const money0 = await G(() => window.__game.game.save.data.money);
  await G(() => { const g = window.__game.game; g.debug.tp(150, 150, 0); window.__game.game.input.pressed.add('r'); });
  await page.waitForTimeout(800);
  const back = await G(() => { const g = window.__game.game; const a = g.city.anchor('garage'); return { d: Math.hypot(g.inCar.x - a.x, g.inCar.z - a.z), money: g.save.data.money }; });
  t.ok(back.d < 60 && back.money === money0, 'R: auto wraca do garażu, bez kosztów', back);

  await browser.close();
  t.ok(errs.length === 0, 'brak błędów konsoli', errs.slice(0, 3));
  return t;
}
