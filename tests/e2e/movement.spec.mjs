// Krawężniki, schody, skok na ławkę / auto, kolizja bramy warsztatu.
import { T, begin, launch, until, SHOTS } from './lib.mjs';

export const name = 'ruch postaci: krawężniki, schody, skok, brama';
export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch();
  await begin(page);
  const G = (f, a) => page.evaluate(f, a);

  // --- krawężnik: z jezdni (0,05) na chodnik (0,20) i dalej na płytę kwartału (0,12)
  await G(() => {
    const g = window.__game.game;
    g.debug.tp(3.2, -50, Math.PI / 2);
  });
  const y0 = await G(() => window.__game.game.player.feetY);
  await page.keyboard.down('w');
  const sawCurb = await until(page, () => window.__game.game.player.feetY > 0.19, null, { timeout: 20000, step: 150 });
  const yCurb = await G(() => window.__game.game.player.feetY);
  const vis = await G(() => window.__game.game.player.visY);
  await page.keyboard.up('w');
  t.ok(y0 < 0.06, 'start na jezdni (0,05 m)', y0);
  t.ok(sawCurb && Math.abs(yCurb - 0.2) < 0.02, 'wejście na krawężnik (0,20 m)', yCurb);
  t.ok(vis <= yCurb + 1e-6, 'rysowana wysokość nie przeskakuje (wygładzona)', { vis, yCurb });

  // --- schody przed budynkiem: wysokość stóp rośnie schodek po schodku do 0,68 m
  const info = await G(() => {
    const g = window.__game.game;
    const p = g.city.anchor('museum');
    return { x: p.x, z: p.z, rot: p.rot, d: p.def.d, door: p.door };
  });
  await G((i) => {
    const g = window.__game.game;
    g.debug.tp(i.door.x, i.door.z, i.rot + Math.PI);
    window.__stairs = [];
    const orig = g.player.render.bind(g.player);
    g.player.render = (a, d, r) => {
      window.__stairs.push(+g.player.feetY.toFixed(2));
      orig(a, d, r);
    };
  }, info);
  await page.keyboard.down('w');
  await page.waitForTimeout(8000);
  await page.keyboard.up('w');
  const stairs = await G(() => [...new Set(window.__stairs)]);
  const top = Math.max(...stairs);
  t.ok(stairs.filter((v) => v > 0.2 && v < 0.7).length >= 2, 'schody pokonywane stopniowo (kilka różnych wysokości)', stairs);
  t.ok(top > 0.5, 'wejście na górny stopień (>0,5 m)', top);

  // --- skok na ławkę
  const bench = await G(() => {
    const g = window.__game.game;
    const f = g.phys.surfaces.find((s) => s.r === undefined && Math.abs(s.top - 0.67) < 0.01 && Math.abs(s.hx - 0.9) < 0.01);
    return f ? { x: f.cx, z: f.cz, c: f.c, s: f.s } : null;
  });
  t.ok(!!bench, 'w świecie są ławki jako powierzchnie do stania');
  if (bench) {
    // stań 1,4 m od dłuższego boku ławki, twarzą do niej (oś z ławki w świecie = (s, c))
    const nx = bench.s,
      nz = bench.c;
    const sx = bench.x - nx * 1.4,
      sz = bench.z - nz * 1.4;
    await G(([sx, sz, dx, dz]) => window.__game.game.debug.tp(sx, sz, Math.atan2(dx, dz)), [sx, sz, nx, nz]);
    // czas w grze płynie wolniej niż rzeczywisty (emulowany GPU), więc „klawisze” podajemy z pętli renderowania
    await G((b) => {
      const g = window.__game.game;
      const inp = g.input;
      let phase = 0,
        frames = 0;
      const obs = g.engine.onBeginFrameObservable.add(() => {
        const gap = Math.abs((g.player.x - b.x) * b.s + (g.player.z - b.z) * b.c);
        if (phase === 0) {
          inp.down.add('w');
          if (gap < 0.75) {
            inp.pressed.add('space');
            phase = 1;
          }
        } else if (phase === 1 && ++frames > 2) {
          inp.down.delete('w');
          phase = 2;
          g.engine.onBeginFrameObservable.remove(obs);
        }
      });
    }, bench);
    const up = await until(page, () => window.__game.game.player.grounded && window.__game.game.player.feetY > 0.6, null, { timeout: 15000, step: 100 });
    const y = await G(() => window.__game.game.player.feetY);
    t.ok(up && Math.abs(y - 0.67) < 0.02, 'wskoczenie na ławkę i stanie na niej (0,67 m)', y);
  }

  // --- skok na samochód: stoimy obok auta i wskakujemy na jego dach
  const carY = await G(() => {
    const g = window.__game.game;
    const c = g.cars[0];
    const side = c.local(2.4, 0);
    g.debug.tp(side.x, side.z, c.yaw - Math.PI / 2);
    return 0;
  });
  void carY;
  await page.waitForTimeout(500);
  await page.keyboard.down('w');
  await page.waitForTimeout(250);
  await page.keyboard.press('Space');
  const onCar = await until(page, () => window.__game.game.player.grounded && window.__game.game.player.feetY > 1.1, null, { timeout: 15000, step: 100 });
  await page.keyboard.up('w');
  t.ok(onCar, 'wskoczenie na dach samochodu i stanie na nim (1,15 m)', await G(() => window.__game.game.player.feetY));
  await page.screenshot({ path: `${SHOTS}/on_car.png` });

  // --- brama warsztatu: zamknięta blokuje, otwarta przepuszcza
  const gate = await G(() => {
    const g = window.__game.game;
    const s = g.ws.site;
    g.debug.tp(s.door.x + 60, s.door.z - 60, 0);
    return { door: s.door };
  });
  await page.waitForTimeout(1500);
  t.ok(await G(() => window.__game.game.ws.site.gateClosed), 'brama zamknięta, gdy nikogo nie ma w pobliżu');
  await G((d) => window.__game.game.debug.tp(d.door.x, d.door.z + 14, 0), gate);
  const opened = await until(page, () => !window.__game.game.ws.site.gateClosed, null, { timeout: 20000, step: 300 });
  t.ok(opened, 'brama otwiera się i traci kolizję po zbliżeniu się');

  t.ok(errs.length === 0, 'brak błędów w konsoli', errs.slice(0, 3));
  await browser.close();
  return t;
}
