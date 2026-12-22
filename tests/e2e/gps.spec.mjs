// GPS: wybór misji na mapie (automatyczny start, zamknięcie mapy), panel, linia na jezdni,
// jazda po trasie bez teleportacji (autopilot klawiszami), zły skręt → przeliczenie, dojście pieszo.
import { T, begin, launch, until } from './lib.mjs';

export const name = 'GPS: mapa → prowadzenie → przeliczanie → dojście do szkoły';

/** steruje autem po trasie GPS tak jak gracz: tylko klawisze w/s/a/d */
const AUTOPILOT = () => {
  const g = window.__game.game;
  window.__drive = { on: true, forceStraight: null };
  const down = g.input.down;
  const set = (k, v) => (v ? down.add(k) : down.delete(k));
  window.__drive.timer = setInterval(() => {
    const d = window.__drive;
    const car = g.inCar;
    if (!d.on || !car || !g.nav.route) {
      ['w', 'a', 'd', 's', 'space'].forEach((k) => set(k, false));
      return;
    }
    const r = g.nav.route;
    if (g.nav.phase === 'park') {
      set('w', false);
      set('s', car.speed > 0.6);
      return;
    }
    let aim = r.at(g.nav.s + 7);
    if (d.forceStraight) {
      // dalej prosto tym samym pasem
      const f = d.forceStraight;
      const along = (car.x - f.x) * Math.sin(f.yaw) + (car.z - f.z) * Math.cos(f.yaw) + 7;
      aim = { x: f.x + Math.sin(f.yaw) * along, z: f.z + Math.cos(f.yaw) * along };
    }
    const want = Math.atan2(aim.x - car.x, aim.z - car.z);
    let diff = want - car.yaw;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    set('a', diff < -0.08);
    set('d', diff > 0.08);
    let target = Math.abs(diff) > 0.5 ? 4 : 9;
    // jak rozsądny kierowca: przed autem z ruchu na wprost zwalniamy i czekamy
    const sn = Math.sin(car.yaw), cs = Math.cos(car.yaw);
    for (const a of g.traffic?.sim.cars ?? []) {
      const dx = a.x - car.x, dz = a.z - car.z;
      const fwd = dx * sn + dz * cs, side = dx * cs - dz * sn;
      if (fwd > 0 && fwd < 11 && Math.abs(side) < 2.2) target = Math.min(target, fwd < 7 ? 0 : 3);
    }
    set('w', car.speed < target);
    set('s', car.speed > target + 3 || (target === 0 && car.speed > 0.5));
  }, 30);
};

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({ w: 480, h: 300 });
  await begin(page);
  const G = (f, a) => page.evaluate(f, a);

  await G(() => { const g = window.__game.game; g.debug.enter(0); g.toggleMap(true); });
  await page.click('.m-item[data-m="spanish"]');
  const after = await G(() => ({ map: document.getElementById('mapOverlay').classList.contains('hidden'), gps: window.__game.game.nav.active, id: window.__game.game.nav.target?.id }));
  t.ok(after.map && after.gps && after.id === 'mission:spanish', 'wybór misji: GPS startuje, mapa się zamyka', after);
  await page.waitForTimeout(600);
  const ui = await G(() => ({ panel: !document.getElementById('gps').classList.contains('hidden'), turn: document.getElementById('gpsTurn').textContent, name: document.getElementById('gpsName').textContent, ribbons: window.__game.game.scene.meshes.filter((m) => m.name === 'gps_ribbon' && m.isEnabled()).length, walk: window.__game.game.nav.route.walkS < window.__game.game.nav.route.total }));
  t.ok(ui.panel && /hiszpańskiego/.test(ui.name) && ui.ribbons >= 2, 'panel i linia na jezdni widoczne', ui);
  t.ok(ui.walk, 'trasa kończy się dojściem pieszo');

  // jazda po trasie klawiszami
  await G(AUTOPILOT);
  const turnedOff = await until(page, () => window.__game.game.nav.s > 60, null, { timeout: 240000, step: 500 });
  t.ok(turnedOff, 'przejazd pierwszych 60 m po trasie (bez teleportacji)', await G(() => ({ s: window.__game.game.nav.s, re: window.__game.game.nav.rerouteCount })));

  // celowo jedź prosto zamiast skręcić (na najbliższym skrzyżowaniu ze skrętem)
  const missed = await G(() => {
    const g = window.__game.game;
    const turn = g.nav.route.turns.find((tt) => tt.s > g.nav.s + 12);
    if (!turn) return null;
    const lane = g.nav.route.at(turn.s - 15); // punkt na pasie tuż przed skrętem
    window.__drive.forceStraight = { x: lane.x, z: lane.z, yaw: turn.inYaw };
    return { dir: turn.dir, at: turn.s, re: g.nav.rerouteCount };
  });
  t.ok(!!missed, 'wybrany skręt do pominięcia', missed);
  const rerouted = await until(page, (n) => window.__game.game.nav.rerouteCount > n, missed?.re ?? 0, { timeout: 240000, step: 500 });
  t.ok(rerouted, 'po złym skręcie trasa przeliczona', await G(() => window.__game.game.nav.rerouteCount));
  await G(() => (window.__drive.forceStraight = null));

  const parked = await until(page, () => window.__game.game.nav.phase === 'park' && Math.abs(window.__game.game.inCar.speed) < 0.8, null, { timeout: 600000, step: 1000 });
  t.ok(parked, 'dojazd w okolicę celu i komunikat „Zaparkuj”', await G(() => document.getElementById('gpsTurn').textContent));
  await G(() => { window.__drive.on = false; });
  await G(() => window.__game.game.input.pressed.add('e'));
  const out = await until(page, () => !window.__game.game.inCar, null, { timeout: 60000 });
  t.ok(out && (await G(() => window.__game.game.nav.route?.mode === 'foot' || !window.__game.game.nav.active)), 'po wysiadce trasa piesza');
  await G(() => clearInterval(window.__drive.timer));

  await browser.close();
  t.ok(errs.length === 0, 'brak błędów konsoli', errs.slice(0, 3));
  return t;
}
