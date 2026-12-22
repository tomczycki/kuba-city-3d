// Fizyka aut: przewracane latarnie, światła STOP i cofania, koła na krawężniku, „Napraw miasto”.
import { T, begin, launch, until, SHOTS } from './lib.mjs';

export const name = 'fizyka aut: latarnie, światła stop/cofania, krawężnik';
export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch();
  await begin(page);
  const G = (f, a) => page.evaluate(f, a);

  // latarnia z wolnym dojazdem od południa (14 m prostej bez przeszkód)
  const lamp = await G(() => {
    const g = window.__game.game;
    const free = (x, z) => [-1, 0, 1].every((dx) => g.phys.isFree(x + dx, z, 0.45, g.cars[0].body));
    const b = g.city.breakables.find((k) => k.kind === 'lamp' && [2.5, 4, 6, 8, 10, 12, 14].every((d) => free(k.x, k.z - d)));
    return b ? { x: b.x, z: b.z } : null;
  });
  t.ok(!!lamp, 'w mieście jest latarnia z wolnym dojazdem', lamp);
  if (!lamp) {
    await browser.close();
    return t;
  }

  await G(() => window.__game.enter(0));
  const near = (d) => G(([l, dd]) => {
    const g = window.__game.game;
    g.debug.tp(l.x, l.z - dd, 0);
    g.cars[0].body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }, [lamp, d]);

  // --- lekkie puknięcie: latarnia się tylko chwieje i auto się zatrzymuje
  await near(4.5);
  await G(() => window.__game.game.cars[0].body.setLinvel({ x: 0, y: 0, z: 4.5 }, true));
  await page.waitForTimeout(3000);
  const soft = await G(() => ({ broken: window.__game.game.destruct.broken, z: window.__game.game.cars[0].z }));
  t.ok(soft.broken === 0, 'lekkie uderzenie nie przewraca latarni', soft);
  t.ok(soft.z < lamp.z - 1.5, 'auto zatrzymuje się na latarni (nie przenika)', { carZ: soft.z, lampZ: lamp.z });

  // --- mocne uderzenie: latarnia leży, gaśnie, auto jedzie dalej
  await near(13);
  await page.keyboard.down('w');
  const fell = await until(page, () => window.__game.game.destruct.broken > 0, null, { timeout: 40000, step: 150 });
  await page.waitForTimeout(1200);
  await page.keyboard.up('w');
  t.ok(fell, 'mocne uderzenie przewraca latarnię');
  const after = await G((l) => {
    const g = window.__game.game;
    const it = g.destruct.items.find((i) => i.b.kind === 'lamp' && i.b.x === l.x && i.b.z === l.z);
    return { state: it.state, collider: it.b.collider.isEnabled(), z: g.cars[0].z, hp: g.cars[0].hp, dz: it.dz };
  }, lamp);
  t.ok(after.collider === false, 'przewrócona latarnia nie blokuje', after);
  t.ok(after.dz > 0.8, 'upada w kierunku uderzenia', after.dz);
  t.ok(after.hp < 100 && after.hp > 80, 'auto ma tylko lekkie zarysowanie', after.hp);
  await page.screenshot({ path: `${SHOTS}/physics-lamp-down.png` });

  // --- „Napraw miasto” z menu pauzy
  await G(([l]) => window.__game.game.debug.tp(l.x, l.z - 12, 0), [lamp]);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.click('#pCity');
  await page.waitForTimeout(400);
  const fixed = await G((l) => {
    const g = window.__game.game;
    const it = g.destruct.items.find((i) => i.b.kind === 'lamp' && i.b.x === l.x && i.b.z === l.z);
    return { broken: g.destruct.broken, state: it.state, collider: it.b.collider.isEnabled() };
  }, lamp);
  t.ok(fixed.broken === 0 && fixed.state === 'ok' && fixed.collider, 'latarnia wraca na miejsce', fixed);

  // --- światła STOP i cofania
  await G(() => {
    const g = window.__game.game;
    g.debug.tp(2.5, -50, 0);
  });
  await page.keyboard.down('w');
  await until(page, () => window.__game.game.cars[0].speed > 8, null, { timeout: 30000, step: 100 });
  await page.keyboard.up('w');
  await page.keyboard.down('s');
  await until(page, () => window.__game.game.cars[0].braking, null, { timeout: 8000, step: 50 });
  const br = await G(() => {
    const c = window.__game.game.cars[0];
    const m = window.__game.game.scene.getMeshByName('mini_brake_glow');
    return { braking: c.braking, lamp: m?.isEnabled(), speed: +c.speed.toFixed(1) };
  });
  t.ok(br.braking && br.lamp, 'hamowanie zapala światła STOP', br);
  const rev = await until(page, () => window.__game.game.cars[0].reversing && window.__game.game.scene.getMeshByName('mini_rev_glow').isEnabled(), null, { timeout: 30000, step: 100 });
  t.ok(rev, 'cofanie zapala białe światła cofania');
  await page.keyboard.up('s');

  // --- krawężnik: koła wjeżdżają na chodnik (0,2 m), nadwozie się unosi
  await G(() => window.__game.game.debug.tp(3.2, -50, Math.PI / 2));
  await page.waitForTimeout(500);
  const base = await G(() => window.__game.game.cars[0].wheelY.map((v) => +v.toFixed(3)));
  await page.keyboard.down('w');
  const up = await until(page, () => Math.max(...window.__game.game.cars[0].wheelY) > 0.17, null, { timeout: 30000, step: 100 });
  await page.keyboard.up('w');
  t.ok(base.every((v) => v < 0.07), 'na jezdni koła leżą na asfalcie', base);
  t.ok(up, 'koła wjeżdżają na krawężnik');

  t.ok(!errs.length, 'brak błędów w konsoli', errs.slice(0, 3));
  await browser.close();
  return t;
}
