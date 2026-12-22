// Kamera pod drzewami / przy budynkach oraz kolejkowanie okien (wynik wyścigu vs awans).
import { T, begin, launch, until, SHOTS } from './lib.mjs';

export const name = 'kamera i okna: drzewa, ściany, wynik wyścigu vs awans';
export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch();
  await begin(page);
  const G = (f, a) => page.evaluate(f, a);

  // --- pod koroną drzewa: kamera nie może być wewnątrz korony (zielona plama)
  const c = await G(() => {
    const g = window.__game.game;
    g.hud.root.style.display = 'none';
    const cn = g.phys.canopies.find((q) => Math.abs(q.x) < 70 && Math.abs(q.z) < 70 && q.r > 2.2) ?? g.phys.canopies[5];
    g.debug.tp(cn.x + 1.0, cn.z, Math.PI / 2); // stoimy pod koroną, kamera ma być za plecami (w koronie)
    return cn;
  });
  await page.waitForTimeout(500);
  const settled = await until(page, () => {
    const g = window.__game.game;
    const cam = g.rig.camera.position;
    const u = g.phys.canopyUnder(cam.x, cam.z);
    return u === null || cam.y < u;
  }, null, { timeout: 40000, step: 500 });
  const cam = await G(() => {
    const p = window.__game.game.rig.camera.position;
    return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), under: window.__game.game.phys.canopyUnder(p.x, p.z) };
  });
  t.ok(settled && (cam.under === null || cam.y < cam.under), 'kamera pod drzewem jest poza koroną (pod nią lub przed nią)', cam);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/camera_tree.png` });
  const hidden = await G(() => {
    const g = window.__game.game;
    const p = g.rig.camera.position;
    return g.phys.trunkBetween(g.player.x, g.player.z, p.x, p.z, 0.55);
  });
  t.ok(!hidden, 'pień drzewa nie zasłania postaci przed kamerą');
  const dist = await G(() => {
    const g = window.__game.game;
    const p = g.rig.camera.position;
    return Math.hypot(p.x - g.player.x, p.z - g.player.z);
  });
  t.ok(dist > 1.5, 'kamera nie wciska się w postać (odległość > 1,5 m)', +dist.toFixed(2));

  // --- przy ścianie budynku kamera nie wchodzi w budynek
  const wall = await G(() => {
    const g = window.__game.game;
    const p = g.city.anchor('museum');
    // stoimy tuż przy ścianie, tyłem do niej
    const fx = Math.sin(p.rot),
      fz = Math.cos(p.rot);
    g.debug.tp(p.x + fx * (p.def.d / 2 + 4.0), p.z + fz * (p.def.d / 2 + 4.0), p.rot);
    return { x: p.x, z: p.z, rot: p.rot, d: p.def.d, w: p.def.w };
  });
  await page.waitForTimeout(3000);
  const inside = await G((w) => {
    const g = window.__game.game;
    const cam = g.rig.camera.position;
    const dx = cam.x - w.x,
      dz = cam.z - w.z;
    const c = Math.cos(w.rot),
      s = Math.sin(w.rot);
    const lx = c * dx - s * dz,
      lz = s * dx + c * dz;
    return Math.abs(lx) < w.w / 2 && Math.abs(lz) < w.d / 2 && cam.y < 12;
  }, wall);
  t.ok(!inside, 'kamera przy ścianie nie jest wewnątrz budynku');

  // --- okna: wynik wyścigu ma pierwszeństwo, awans czeka w kolejce
  await G(() => {
    const g = window.__game.game;
    document.getElementById('raceRes').classList.remove('hidden');
    g.progress.addXp(1000);
  });
  await page.waitForTimeout(1500);
  t.ok(await G(() => document.getElementById('levelUp').classList.contains('hidden')), 'okno awansu NIE zasłania okna wyniku wyścigu');
  await G(() => document.getElementById('raceRes').classList.add('hidden'));
  const shown = await until(page, () => !document.getElementById('levelUp').classList.contains('hidden'), null, { timeout: 15000, step: 300 });
  t.ok(shown, 'po zamknięciu wyniku pojawia się okno awansu');
  await page.screenshot({ path: `${SHOTS}/levelup_after_race.png` });
  await G(() => document.getElementById('luOk').click());
  t.ok(await G(() => document.getElementById('levelUp').classList.contains('hidden')), 'okno awansu da się zamknąć');

  t.ok(errs.length === 0, 'brak błędów w konsoli', errs.slice(0, 3));
  await browser.close();
  return t;
}
