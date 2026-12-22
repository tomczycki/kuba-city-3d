// Regresja podstawowych funkcji: zapis / odczyt (także starego zapisu), GPS, wsiadanie, wyścig (start / przerwanie), powrót do garażu (R).
import { T, begin, launch, until } from './lib.mjs';

export const name = 'regresja: zapis, GPS, auto, wyścig, powrót do garażu';

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch();
  await begin(page);
  const G = (f, a) => page.evaluate(f, a);

  // --- zapis: zmiana pieniędzy → localStorage → odtworzenie po przeładowaniu
  const KEY = 'kubacity3d.profile.kuba.v2';
  const ready = () => page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  await G(() => { const g = window.__game.game; g.save.data.money = 777; g.save.data.settings.showFps = true; g.save.save(); });
  const raw = await G((k) => JSON.parse(localStorage.getItem(k)), KEY);
  t.ok(raw.v === 2 && raw.money === 777, 'zapis w localStorage (profil Kuby)', { v: raw.v, money: raw.money });
  await page.reload({ waitUntil: 'load' });
  await ready();
  t.ok(await G(() => window.__game.game.save.data.money === 777 && window.__game.game.save.data.settings.showFps === true), 'odczyt zapisu po przeładowaniu');

  // --- stary zapis (v1) bez nowych pól: migracja z wartościami domyślnymi (zgodność wsteczna)
  await G((k) => { const d = JSON.parse(localStorage.getItem(k)); d.v = 1; delete d.settings.showFps; delete d.races; delete d.settings.graphics; d.money = 55; localStorage.setItem('kubacity3d.save.v1', JSON.stringify(d)); localStorage.removeItem(k); }, KEY);
  await page.reload({ waitUntil: 'load' });
  await ready();
  const old = await G(() => { const s = window.__game.game.save.data; return { money: s.money, fps: s.settings.showFps, gfx: s.settings.graphics, races: typeof s.races, legacy: !!localStorage.getItem('kubacity3d.save.v1') }; });
  t.ok(old.money === 55 && old.fps === false && old.gfx === 'auto' && old.races === 'object' && old.legacy, 'stary zapis: zmigrowany, brakujące pola domyślne, oryginał zostaje', old);

  await begin(page);
  // --- wsiadanie do auta + GPS
  await G(() => window.__game.game.debug.enter(0));
  t.ok(await G(() => window.__game.game.inCar?.def.id === 'mini'), 'wsiadanie do Kuby Mini');
  await G(() => {
    const g = window.__game.game;
    g.debug.tp(0, -50, 0);
    g.startNav({ x: 100, z: 100, label: 'Test', icon: '📍', kind: 'custom' });
  });
  const nav = await G(() => { const n = window.__game.game.nav; return { active: n.active, len: n.route?.total }; });
  t.ok(nav.active && nav.len > 100, 'GPS: trasa wyznaczona ulicami', nav);
  await page.click('#gpsCancel');
  t.ok(await G(() => !window.__game.game.nav.active && document.getElementById('gps').classList.contains('hidden')), 'GPS: anulowanie przyciskiem');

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
