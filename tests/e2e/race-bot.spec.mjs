// Wyścigi bez teleportacji: bot jeździ Mini (najwolniejsze auto) po torze, naciskając klawisze co klatkę.
// Mierzy czas gry (race.t), nie czas zegarowy – headless na emulowanym GPU ma tylko kilka FPS.
// Uruchomienie samego bota: `node tests/e2e/run.mjs race-bot`; wybór toru: E2E_RACE=r1|r2|r3, auto: E2E_CAR=mini|cruiser|racer.
import { T, begin, launch, until } from './lib.mjs';

export const name = 'wyścigi: pełny przejazd bota (bez teleportacji w trakcie)';
export const slow = true;

export async function run() {
  const t = new T(name);
  const only = process.env.E2E_RACE;
  const carId = process.env.E2E_CAR || 'mini';
  // każdy tor w świeżej przeglądarce i z czystym zapisem – wyniki nie zależą od poprzedniego toru
  const allErrs = [];
  for (const r of [{ id: 'r1', name: 'Mała pętla' }, { id: 'r2', name: 'Wielka pętla' }, { id: 'r3', name: 'Miejski zygzak' }]) {
    if (only && only !== r.id) continue;
    const { browser, page, errs } = await launch({ w: 320, h: 200 });
    await begin(page);
    const res = await page.evaluate(
      ([id, carId]) =>
        new Promise((resolve) => {
          const g = window.__game.game;
          const ci = g.cars.findIndex((c) => c.def.id === carId);
          g.debug.enter(ci);
          const rf = g.race;
          const R = g.debug.races.find((x) => x.id === id);
          rf.begin(R);
          const pts = [...R.pts, R.pts[0]];
          const cum = [0];
          for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
          const car = g.inCar;
          const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
          let seg = 0, maxOff = 0, frames = 0, stuck = 0, lastS = 0, lastCheck = 0;
          const keys = ['w', 's', 'a', 'd', 'space'];
          const log = { crashes: 0 };
          const onFrame = () => {
            frames++;
            const d = g.input.down;
            for (const k of keys) d.delete(k);
            if (!rf.active) {
              g.engine.onBeginFrameObservable.remove(obs);
              const best = g.save.data.races[id];
              return resolve({ done: true, time: best && best.best, frames, maxOff, medal: best && best.medal });
            }
            if (rf.locked) return;
            // postęp po łamanej
            let bi = seg, bd = 1e9;
            for (let i = Math.max(0, seg - 1); i < Math.min(pts.length - 1, seg + 2); i++) {
              const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
              const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
              const u = Math.max(0, Math.min(1, ((car.x - ax) * dx + (car.z - az) * dz) / l2));
              const dist = Math.hypot(car.x - (ax + dx * u), car.z - (az + dz * u));
              if (dist < bd) { bd = dist; bi = i; }
            }
            seg = bi;
            maxOff = Math.max(maxOff, bd);
            const [ax, az] = pts[seg], [bx, bz] = pts[seg + 1];
            const L = Math.hypot(bx - ax, bz - az);
            const ux = (bx - ax) / L, uz = (bz - az) / L;
            const along = (car.x - ax) * ux + (car.z - az) * uz;
            const look = Math.max(10, car.speed * 0.7);
            // punkt celowania: z wyprzedzeniem wzdłuż łamanej (przeskakuje na następny odcinek)
            let rem = along + look, k = seg;
            let tx, tz;
            for (;;) {
              const [px, pz] = pts[k], [qx, qz] = pts[k + 1];
              const ll = Math.hypot(qx - px, qz - pz);
              if (rem <= ll || k + 2 >= pts.length) { const u = Math.min(1, rem / ll); tx = px + (qx - px) * u; tz = pz + (qz - pz) * u; break; }
              rem -= ll; k++;
            }
            const want = Math.atan2(tx - car.x, tz - car.z);
            const err = wrap(want - car.yaw);
            const steer = Math.max(-1, Math.min(1, err * 2.2));
            // prędkość: hamuj przed zakrętem
            const toCorner = L - along;
            let nextAng = 0;
            if (seg + 2 < pts.length) {
              const [cx, cz] = pts[seg + 2];
              nextAng = Math.abs(wrap(Math.atan2(cx - bx, cz - bz) - Math.atan2(bx - ax, bz - az)));
            }
            const vmax = car.def.maxSpeed;
            const vCorner = nextAng > 0.5 ? 9 : vmax;
            const vTarget = Math.min(vmax, Math.sqrt(vCorner * vCorner + 2 * 14 * Math.max(0, toCorner - 8)));
            if (steer > 0.15) d.add('d'); else if (steer < -0.15) d.add('a');
            if (car.speed < vTarget - 0.5) d.add('w'); else if (car.speed > vTarget + 2) d.add('s');
            // zaklinowanie – jeśli przez dłuższy czas brak postępu
            const s = cum[seg] + along;
            if (frames - lastCheck > 120) { if (s - lastS < 1) stuck++; lastS = s; lastCheck = frames; }
            if (stuck > 3) { g.engine.onBeginFrameObservable.remove(obs); resolve({ done: false, reason: 'zaklinowany', at: [car.x, car.z], s }); }
            if (frames > 40000) { g.engine.onBeginFrameObservable.remove(obs); resolve({ done: false, reason: 'limit klatek', at: [car.x, car.z], s }); }
          };
          const obs = g.engine.onBeginFrameObservable.add(onFrame);
        }),
      [r.id, carId],
    ).catch((e) => ({ done: false, reason: String(e) }));
    t.ok(res.done, `${r.name} (${carId}): bot ukończył tor`, res);
    if (res.done) console.log(`    CZAS_GRY ${r.id} ${carId} ${res.time.toFixed(2)} s, medal ${res.medal}`);
    allErrs.push(...errs);
    await browser.close();
  }
  t.ok(allErrs.length === 0, 'brak błędów konsoli', allErrs.slice(0, 3));
  return t;
}
