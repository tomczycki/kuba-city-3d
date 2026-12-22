/** Testy ruchu ulicznego i pieszych: pasy, światła, brak zderzeń, omijanie, bezpieczeństwo ludzi. */
import { WORLD } from '../src/config/world';
import { makeRng } from '../src/core/rng';
import { pushOut, threat, type Vehicle } from '../src/traffic/avoid';
import { lanePoint, signal, type Dir } from '../src/traffic/lanes';
import { EDGE, H, PedSim, edgePoint } from '../src/traffic/peds';
import { TrafficSim, compatible, type AiCar, type Person } from '../src/traffic/sim';

let fails = 0;
const ok = (c: boolean, m: string) => {
  if (!c) {
    fails++;
    console.log('FAIL', m);
  }
};
const STEP = 1 / 60;
const roadDist = (v: number) => Math.min(...WORLD.roadCenters.map((c) => Math.abs(v - c)));

// --- pasy i światła
{
  const n = { i: 2, j: 2 };
  ok(lanePoint(n, 0, -10).x === 2.5, 'na północ: wschodni pas');
  ok(lanePoint(n, 1, -10).z === -2.5, 'na wschód: południowy pas');
  ok(lanePoint(n, 2, -10).x === -2.5, 'na południe: zachodni pas');
  ok(lanePoint(n, 3, -10).z === 2.5, 'na zachód: północny pas');
  for (let t = 0; t < 40; t += 0.25) ok(signal(t, 0) === 'red' || signal(t, 1) === 'red', 'nigdy zielone naraz w obu kierunkach t=' + t);
}
{
  const c = (from: Dir, to: Dir) => ({ from, to });
  ok(compatible(c(0, 0), c(2, 2)), 'prosto naprzeciwko – można razem');
  ok(!compatible(c(0, 0), c(1, 1)), 'prosto poprzecznie – nie razem');
  ok(!compatible(c(0, 3), c(2, 2)), 'w lewo przed jadącym z naprzeciwka – nie');
  ok(compatible(c(0, 1), c(1, 2)), 'dwa skręty w prawo – można');
}

/** odległość między autami (tak jak je widzi gracz – środki) */
const minPair = (cars: AiCar[]) => {
  let m = 99;
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) m = Math.min(m, Math.hypot(cars[i].x - cars[j].x, cars[i].z - cars[j].z));
  return m;
};

// --- 10 minut ruchu: auta zostają na drogach, nie nakładają się, nie wjeżdżają na czerwonym, nie stoją w nieskończoność
for (const seed of [1, 7, 23]) {
  const sim = new TrafficSim(makeRng(seed));
  const focus = { x: 0, z: 0 };
  sim.setCount(18, focus, []);
  ok(sim.cars.length === 18, 'postawione 18 aut');
  let overlap = 99,
    offRoad = 0,
    redRun = 0,
    maxStop = 0,
    dist = 0;
  const prev = new Map<number, boolean>();
  const T = 600;
  for (let i = 0, t = 0; i < T / STEP; i++, t += STEP) {
    sim.step(STEP, t, focus, [], []);
    for (const c of sim.cars) {
      const was = prev.get(c.id);
      if (was === false && c.crossing && signal(t, c.dir) === 'red' && signal(t - 3, c.dir) === 'red') redRun++;
      prev.set(c.id, c.crossing);
      maxStop = Math.max(maxStop, c.stopped);
      dist += c.speed * STEP;
    }
    if (i % 4 === 0) {
      overlap = Math.min(overlap, minPair(sim.cars));
      for (const c of sim.cars) if (Math.min(roadDist(c.x), roadDist(c.z)) > 5.2) offRoad++;
    }
  }
  const avg = dist / (18 * T);
  ok(overlap > 1.9, `seed ${seed}: auta się nie nakładają (min ${overlap.toFixed(2)} m)`);
  ok(offRoad === 0, `seed ${seed}: auta nie zjeżdżają z jezdni (${offRoad})`);
  ok(redRun === 0, `seed ${seed}: nikt nie wjeżdża na czerwonym (${redRun})`);
  ok(maxStop < 40, `seed ${seed}: nikt nie stoi w nieskończoność (${maxStop.toFixed(1)} s)`);
  ok(avg > 2.5, `seed ${seed}: ruch płynie (średnio ${avg.toFixed(2)} m/s)`);
}

/** jedno auto na wybranym miejscu */
function single(node: { i: number; j: number }, dir: Dir, s: number): { sim: TrafficSim; car: AiCar } {
  const sim = new TrafficSim(makeRng(5));
  sim.setCount(1, { x: 0, z: 0 }, []);
  const car = sim.cars[0];
  Object.assign(car, { node, dir, turn: dir, crossing: false, s, speed: 6 });
  return { sim, car };
}

// --- stojące auto gracza na pasie: omijamy lewą stroną bez dotknięcia
{
  const { sim, car } = single({ i: 2, j: 3 }, 0, -80); // z węzła (2,2) na północ, x = 2.5
  const parked: Vehicle = { x: 2.5, z: 100 - 45, yaw: 0, speed: 0, halfL: 2.2, halfW: 1 };
  let min = 99,
    passed = false;
  for (let i = 0, t = 0; i < 60 / STEP; i++, t += STEP) {
    sim.step(STEP, t, { x: 0, z: 0 }, [parked], []);
    if (car.node.j === 3 && car.node.i === 2 && !car.crossing) min = Math.min(min, Math.hypot(car.x - parked.x, car.z - parked.z));
    if (car.z > parked.z + 8 && Math.abs(car.x - 2.5) < 1) passed = true;
    if (passed) break;
  }
  ok(passed, `ominięcie zaparkowanego auta (min odległość ${min.toFixed(2)})`);
  ok(min > 1.9, `bez dotykania (${min.toFixed(2)} m)`);
}

// --- auto na obu pasach: ruch staje przed nim i czeka
{
  const { sim, car } = single({ i: 2, j: 3 }, 0, -80);
  const block: Vehicle[] = [
    { x: 2.5, z: 55, yaw: 0, speed: 0, halfL: 2.2, halfW: 1 },
    { x: -2.5, z: 55, yaw: 0, speed: 0, halfL: 2.2, halfW: 1 },
  ];
  let close = 99;
  for (let i = 0, t = 0; i < 20 / STEP; i++, t += STEP) {
    sim.step(STEP, t, { x: 0, z: 0 }, block, []);
    close = Math.min(close, 55 - car.z);
  }
  ok(close > 4.3 && car.speed === 0, `zatrzymanie przed przeszkodą (${close.toFixed(2)} m, v=${car.speed.toFixed(2)})`);
}

// --- przewrócona latarnia na pasie: auto hamuje przed nią i omija ją lewym pasem
{
  const { sim, car } = single({ i: 2, j: 3 }, 0, -80);
  // słup leży w poprzek prawego pasa (od chodnika do środka jezdni)
  sim.debris = [{ x: 3.2, z: 55, yaw: Math.PI / 2, speed: 0, halfL: 2.5, halfW: 0.25 }];
  let close = 99,
    passed = false;
  for (let i = 0, t = 0; i < 60 / STEP; i++, t += STEP) {
    sim.step(STEP, t, { x: 0, z: 0 }, [], []);
    if (!passed) close = Math.min(close, Math.hypot(car.x - 2.5, car.z - 55));
    if (car.z > 63 && Math.abs(car.x - 2.5) < 1) {
      passed = true;
      break;
    }
  }
  ok(passed && close > 1.9, `ominięcie przewróconej latarni (${close.toFixed(2)} m)`);
}

// --- auto gracza zatrzymane przed maską na skrzyżowaniu: auto z ruchu trąbi i cofa, nie zakleszcza się
{
  const { sim, car } = single({ i: 2, j: 3 }, 0, -14);
  car.turn = 0;
  car.speed = 4;
  // gracz stoi w poprzek tuż za środkiem skrzyżowania (2,3) → z = 100
  const block: Vehicle = { x: 2.5, z: 100 + 2, yaw: Math.PI / 2, speed: 0, halfL: 2.2, halfW: 1 };
  let back = 0,
    last = car.z,
    min = 99;
  for (let i = 0, t = 4; i < 40 / STEP; i++, t += STEP) {
    sim.step(STEP, t, { x: 0, z: 0 }, [block], []);
    if (car.z < last - 1e-4) back += last - car.z;
    last = car.z;
    min = Math.min(min, Math.hypot(car.x - block.x, car.z - block.z));
  }
  ok(back > 3 && sim.honks.length >= 1, `cofnięcie i trąbienie (cofnięte ${back.toFixed(1)} m, trąbnięć ${sim.honks.length})`);
  ok(min > 1.9, `bez dotknięcia auta gracza (${min.toFixed(2)} m)`);
}

// --- człowiek na pasach: auto czeka
{
  const { sim, car } = single({ i: 2, j: 3 }, 0, -40);
  const person: Person = { x: 2.5, z: 100 - 6.6 };
  for (let i = 0, t = 0; i < 25 / STEP; i++, t += STEP) sim.step(STEP, t, { x: 0, z: 0 }, [], [person]);
  ok(car.z < person.z - 2.3 && car.speed === 0, `auto staje przed pieszym (${(person.z - car.z).toFixed(2)} m)`);
  // ktoś stojący na dachu innego auta (wysoko) nie blokuje
  const high = single({ i: 2, j: 3 }, 0, -40);
  for (let i = 0, t = 0; i < 25 / STEP; i++, t += STEP) high.sim.step(STEP, t, { x: 0, z: 0 }, [], [{ ...person, y: 1.15 }]);
  ok(high.car.z > person.z + 5, 'osoba wysoko nie blokuje drogi');
}

// --- piesi: chodnik bez przeszkód, pętle wokół kwartałów, przejścia, nigdy w obrysie auta
{
  const bench = { cx: edgePoint(1, 1, 0, 20).x, cz: edgePoint(1, 1, 0, 20).z, hx: 1, hz: 0.3, c: 1, s: 0 };
  const peds = new PedSim([bench], makeRng(3));
  const sim = new TrafficSim(makeRng(11));
  const focus = { x: 0, z: 0 };
  sim.setCount(12, focus, []);
  peds.setCount(26, focus);
  ok(peds.peds.length === 26, 'postawionych 26 pieszych');
  let inCar = 0,
    offPavement = 0,
    crossed = 0;
  const wasCrossing = new Set<number>();
  for (let i = 0, t = 0; i < 300 / STEP; i++, t += STEP) {
    sim.step(STEP, t, focus, [], peds.peds);
    peds.step(STEP, t, focus, sim.cars.map((c) => ({ x: c.x, z: c.z, yaw: c.yaw, speed: c.speed, halfL: c.halfL, halfW: c.halfW, ai: true })));
    if (i % 3) continue;
    for (const p of peds.peds) {
      for (const c of sim.cars) if (pushOut(p.x, p.z, c, 0.05)) inCar++;
      if (p.cross >= 0) wasCrossing.add(p.id);
      else if (!p.hopping && Math.hypot(p.ox, p.oz) < 0.05 && p.wait < 0) {
        if (wasCrossing.delete(p.id)) crossed++;
        const d = Math.min(roadDist(p.x), roadDist(p.z));
        if (d < 5) offPavement++;
      }
    }
  }
  ok(inCar === 0, `piesi nigdy w aucie (${inCar})`);
  ok(offPavement === 0, `bez odskoku piesi chodzą po chodniku (${offPavement})`);
  ok(crossed > 0, `piesi czasem przechodzą przez jezdnię (${crossed})`);
  // ławka na trasie jest omijana
  const off = (peds as unknown as { edgeOffsets(a: number, b: number, c: number): Float32Array }).edgeOffsets(1, 1, 0);
  ok(Math.abs(off[20]) >= 0.45 && off[0] === 0, 'linia spaceru omija ławkę');
  ok(H === 43.4 && EDGE === 86.8, 'pętla po chodniku');
}

// --- odskok przed rozpędzonym autem gracza
{
  const car: Vehicle = { x: 0, z: 0, yaw: 0, speed: 14, halfL: 2.2, halfW: 1 };
  ok(!!threat(0.3, 10, car), 'zagrożenie przed maską');
  ok(!threat(0.3, -10, car), 'za autem bezpiecznie');
  ok(!threat(5, 8, car), 'z boku bezpiecznie');
  const out = pushOut(0.5, 1, car);
  ok(!!out && !pushOut(out.x, out.z, car), 'wypchnięcie poza obrys');
  const peds = new PedSim([], makeRng(9));
  peds.setCount(1, { x: 40, z: 40 });
  const p = peds.peds[0];
  Object.assign(p, { bi: 2, bj: 2, edge: 0, t: 40, sign: 1, cross: -1, wait: -1 });
  const q = peds.target(p);
  Object.assign(p, { x: q.x, z: q.z, ox: 0, oz: 0 });
  // auto jedzie chodnikiem prosto na pieszego
  const v: Vehicle = { x: q.x - 20, z: q.z, yaw: Math.PI / 2, speed: 15, halfL: 2.2, halfW: 1 };
  let touched = false;
  for (let i = 0; i < 3 / STEP; i++) {
    v.x += v.speed * STEP;
    peds.step(STEP, i * STEP, { x: 40, z: 40 }, [v]);
    if (pushOut(p.x, p.z, v, 0.05)) touched = true;
  }
  ok(!touched, 'pieszy zawsze schodzi z drogi');
}

if (fails) {
  console.log('ruch:', fails, 'błędów');
  process.exit(1);
}
console.log('ruch: OK');
