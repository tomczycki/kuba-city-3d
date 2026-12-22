// Ruch uliczny i przechodnie: jeżdżą, stają przed człowiekiem, uskakują przed autem, natężenie z ustawień.
import { T, begin, launch, until, SHOTS } from './lib.mjs';

export const name = 'ruch uliczny i mieszkańcy';
export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({ w: 900, h: 560 });
  await begin(page);
  const G = (f, a) => page.evaluate(f, a);

  const start = await G(() => {
    const g = window.__game.game;
    return { cars: g.traffic.carCount, peds: g.traffic.pedCount, pos: g.traffic.sim.cars.map((c) => [c.x, c.z]) };
  });
  t.ok(start.cars > 3 && start.peds > 4, 'w mieście są auta i przechodnie', { cars: start.cars, peds: start.peds });
  await page.waitForTimeout(5000);
  const moved = await G((p0) => window.__game.game.traffic.sim.cars.filter((c, i) => p0[i] && Math.hypot(c.x - p0[i][0], c.z - p0[i][1]) > 3).length, start.pos);
  t.ok(moved >= Math.ceil(start.cars / 2), 'większość aut jedzie', moved);

  // --- gracz pieszo stoi na pasie przed autem: auto hamuje i czeka
  const found = await G(() => {
    const g = window.__game.game;
    const c = g.traffic.sim.cars.find((x) => !x.crossing && x.s < -40 && x.s > -80);
    if (!c) return null;
    const p = g.traffic.sim.pointAhead(c, 18);
    g.debug.tp(p.x, p.z, 0);
    return { id: c.id, px: p.x, pz: p.z };
  });
  t.ok(!!found, 'jest auto na prostej');
  if (found) {
    const stopped = await until(page, (f) => {
      const g = window.__game.game;
      const c = g.traffic.sim.cars.find((x) => x.id === f.id);
      return !!c && c.speed === 0 && Math.hypot(c.x - f.px, c.z - f.pz) < 9;
    }, found, { timeout: 90000, step: 250 });
    const gap = await G((f) => {
      const g = window.__game.game;
      const c = g.traffic.sim.cars.find((x) => x.id === f.id);
      return { d: +Math.hypot(c.x - g.player.x, c.z - g.player.z).toFixed(2), v: c.speed };
    }, found);
    t.ok(stopped && gap.d > 2.4, 'auto zatrzymuje się przed człowiekiem i go nie dotyka', gap);
    await G(() => window.__game.game.rig.snap(window.__game.game.player.x, window.__game.game.player.z, 0));
    await page.screenshot({ path: `${SHOTS}/traffic_stop.png` });
  }

  // --- rozpędzone auto gracza jedzie chodnikiem na przechodnia: przechodzień uskakuje
  const target = await G(() => {
    const g = window.__game.game;
    const p = g.traffic.peds.peds.find((q) => q.cross < 0 && q.wait < 0 && q.edge === 0 && q.t > 30 && q.t < 60) ?? g.traffic.peds.peds.find((q) => q.cross < 0 && q.wait < 0 && q.edge === 0);
    if (!p) return null;
    window.__game.enter(0);
    // auto na chodniku kilkanaście metrów przed przechodniem, przodem do niego
    g.debug.tp(p.x - 14, p.z, Math.PI / 2);
    g.cars[0].body.setLinvel({ x: 11, y: 0, z: 0 }, true);
    return { id: p.id };
  });
  t.ok(!!target, 'jest przechodzień na chodniku');
  if (target) {
    const touched = await G(
      (f) =>
        new Promise((res) => {
          const g = window.__game.game;
          let bad = 0,
            n = 0,
            hopped = false;
          const tick = () => {
            const p = g.traffic.peds.peds.find((q) => q.id === f.id);
            const c = g.cars[0];
            const dx = p.x - c.x,
              dz = p.z - c.z;
            const cs = Math.cos(c.yaw),
              sn = Math.sin(c.yaw);
            if (Math.abs(cs * dx - sn * dz) < c.def.width / 2 && Math.abs(sn * dx + cs * dz) < c.def.length / 2) bad++;
            hopped ||= p.hopping;
            if (++n < 120) setTimeout(tick, 30);
            else res({ bad, hopped });
          };
          tick();
        }),
      target,
    );
    t.ok(touched.bad === 0 && touched.hopped, 'przechodzień uskakuje i auto go nie dotyka', touched);
  }

  // --- ustawienie natężenia w oknie ustawień
  await G(() => window.__game.game.setPaused(true));
  await page.click('#pSettings');
  await page.click('[data-traffic="off"]');
  const off = await G(() => ({ cars: window.__game.game.traffic.carCount, peds: window.__game.game.traffic.pedCount }));
  t.ok(off.cars === 0 && off.peds === 0, 'ruch wyłączony', off);
  await page.click('[data-traffic="high"]');
  const high = await G(() => ({ cars: window.__game.game.traffic.carCount, peds: window.__game.game.traffic.pedCount, q: window.__game.game.quality }));
  t.ok(high.cars >= 8 && high.peds >= 10, 'duży ruch (z limitem jakości)', high);
  t.ok(await G(() => JSON.parse(localStorage.getItem('kubacity3d.profile.kuba.v2') || '{}').settings?.traffic === 'high' || window.__game.game.save.data.settings.traffic === 'high'), 'ustawienie zapisane');
  await G(() => document.getElementById('settingsClose').click());
  await G(() => window.__game.game.setPaused(false));

  t.ok(errs.length === 0, 'brak błędów w konsoli', errs);
  await browser.close();
  return t;
}
