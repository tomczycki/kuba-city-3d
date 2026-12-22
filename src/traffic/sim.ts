/**
 * Ruch samochodów AI na pasach ulic – czysta logika (testy: tests/traffic.test.ts).
 * Auta jadą prawym pasem, zwalniają przed zakrętem, stają na czerwonym i przed przeszkodą,
 * przed wjazdem na skrzyżowanie „rezerwują” je (nie blokują się nawzajem), a stojące na pasie
 * auto omijają lewą stroną, gdy nic nie jedzie z naprzeciwka.
 */
import { DIRS, STOP_AT, TURN_R, bezier, bezierLength, dirYaw, exits, lanePoint, leftOf, neighbor, opposite, rightOf, signal, turnControl, type Dir, type Node, type Pt } from './lanes';
import type { Vehicle } from './avoid';

/** długość dojazdu od wyjazdu z poprzedniego skrzyżowania do początku następnego (m) */
const SEG = 100 - TURN_R;
const BRAKE = 3.5;
const TURN_V = 4.2;
const LOOK = 17;
const MIN_GAP = 1.4;
/** po tylu sekundach czekania za autem gracza cofamy, żeby go przepuścić */
const PATIENCE = 6;
const BACK_V = 1.6;
/** przesunięcie w lewo przy omijaniu */
const PASS = 4.9;

export interface Hold {
  node: number;
  from: Dir;
  to: Dir;
}

export interface AiCar extends Vehicle {
  id: number;
  variant: number;
  /** następne (albo właśnie przecinane) skrzyżowanie */
  node: Node;
  dir: Dir;
  turn: Dir;
  crossing: boolean;
  /** na dojeździe: położenie względem środka skrzyżowania (ujemne) */
  s: number;
  /** na skrzyżowaniu: postęp 0..1 */
  u: number;
  /** odsunięcie w lewo (omijanie), m */
  lat: number;
  /** klucz omijanego odcinka albo -1 */
  passing: number;
  returning: boolean;
  cruise: number;
  holding: Hold | null;
  braking: boolean;
  stopped: number;
  blockedBy: AiCar | null;
  /** stojące auto spoza ruchu (albo coś przewróconego), które blokuje pas */
  blockedStill: boolean;
  ignoreAi: number;
  /** po długim czekaniu przejeżdżamy przez przewrócony słupek zamiast stać wiecznie */
  blockedDebris: boolean;
  ignoreDebris: number;
  /** stoimy przez auto gracza; `waited` – jak długo, `backing` – ile metrów jeszcze cofnąć */
  blockedPlayer: boolean;
  waited: number;
  backing: number;
  /** przejechane metry (obrót kół) */
  odo: number;
  /** czy gracz stoi na dachu (czekamy) */
  rider: boolean;
  readonly ai: true;
}

export interface Person {
  x: number;
  z: number;
  /** wysokość stóp – ktoś stojący na dachu auta nie blokuje drogi */
  y?: number;
}

interface Circle {
  x: number;
  z: number;
  r: number;
  owner: AiCar | null;
  still: boolean;
  debris?: boolean;
  /** auto gracza (nie pieszy, nie auto z ruchu) */
  player?: boolean;
}

const key = (n: Node) => n.j * 5 + n.i;
const edgeKey = (a: Node, b: Node) => Math.min(key(a), key(b)) * 100 + Math.max(key(a), key(b));
const isLeft = (from: Dir, to: Dir) => to === leftOf(from);
const isRight = (from: Dir, to: Dir) => to === rightOf(from);

export function compatible(a: { from: Dir; to: Dir }, b: { from: Dir; to: Dir }): boolean {
  if (a.from === b.from) return true;
  if (a.from === opposite(b.from)) return !isLeft(a.from, a.to) && !isLeft(b.from, b.to);
  return isRight(a.from, a.to) && isRight(b.from, b.to);
}

interface Curve {
  a: Pt;
  c: Pt;
  b: Pt;
  len: number;
}
const curves = new Map<number, Curve>();
export function curve(n: Node, from: Dir, to: Dir): Curve {
  const k = key(n) * 16 + from * 4 + to;
  let v = curves.get(k);
  if (!v) {
    const a = lanePoint(n, from, -TURN_R),
      c = turnControl(n, from, to),
      b = lanePoint(n, to, TURN_R);
    v = { a, c, b, len: bezierLength(a, c, b, 16) };
    curves.set(k, v);
  }
  return v;
}

const shifted = (n: Node, d: Dir, s: number, lat: number): Pt => {
  const p = lanePoint(n, d, s);
  if (!lat) return p;
  const l = DIRS[leftOf(d)];
  return { x: p.x + l.x * lat, z: p.z + l.z * lat };
};

export class TrafficSim {
  cars: AiCar[] = [];
  private holders = new Map<number, AiCar[]>();
  private passing = new Map<number, AiCar>();
  private nextId = 1;
  private circles: Circle[] = [];
  /** przewrócone latarnie, znaki i kosze na jezdni – przeszkody tylko dla omijania i hamowania */
  debris: Vehicle[] = [];
  /** miejsca, w których ktoś właśnie zatrąbił (czyści odbiorca) */
  honks: Pt[] = [];

  constructor(private rand: () => number = Math.random, public variants = 8) {}

  /** punkt `d` metrów przed autem wzdłuż jego drogi (z przesunięciem `lat`) */
  pointAhead(c: AiCar, d: number, lat = c.lat): Pt {
    if (!c.crossing) {
      const left = -TURN_R - c.s;
      if (d <= left) return shifted(c.node, c.dir, c.s + d, lat);
      const cv = curve(c.node, c.dir, c.turn);
      const d2 = d - left;
      if (d2 <= cv.len) return bezier(cv.a, cv.c, cv.b, d2 / cv.len);
      return lanePoint(neighbor(c.node, c.turn)!, c.turn, -SEG + (d2 - cv.len));
    }
    const cv = curve(c.node, c.dir, c.turn);
    const left = (1 - c.u) * cv.len;
    if (d <= left) return bezier(cv.a, cv.c, cv.b, c.u + d / cv.len);
    return lanePoint(neighbor(c.node, c.turn)!, c.turn, -SEG + (d - left));
  }

  private pose(c: AiCar): void {
    if (c.crossing) {
      const cv = curve(c.node, c.dir, c.turn);
      const p = bezier(cv.a, cv.c, cv.b, Math.min(1, c.u));
      c.x = p.x;
      c.z = p.z;
      c.yaw = p.yaw;
    } else {
      const p = shifted(c.node, c.dir, c.s, c.lat);
      c.x = p.x;
      c.z = p.z;
      // przy zjeżdżaniu na drugi pas auto lekko skręca
      const slide = c.passing >= 0 ? ((c.returning ? 0 : PASS) - c.lat) * 0.09 : 0;
      c.yaw = dirYaw(c.dir) - Math.max(-0.35, Math.min(0.35, slide));
    }
  }

  private pickExit(n: Node, d: Dir): Dir {
    const opts = exits(n, d);
    const w = opts.map((o) => (o === d ? 0.55 : o === rightOf(d) ? 0.28 : 0.17));
    let r = this.rand() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < opts.length; i++) if ((r -= w[i]) <= 0) return opts[i];
    return opts[opts.length - 1];
  }

  private release(c: AiCar): void {
    if (!c.holding) return;
    const list = this.holders.get(c.holding.node);
    if (list) {
      const i = list.indexOf(c);
      if (i >= 0) list.splice(i, 1);
    }
    c.holding = null;
  }

  private acquire(c: AiCar): void {
    const h = { node: key(c.node), from: c.dir, to: c.turn };
    c.holding = h;
    let list = this.holders.get(h.node);
    if (!list) this.holders.set(h.node, (list = []));
    list.push(c);
  }

  private endPass(c: AiCar): void {
    if (c.passing >= 0 && this.passing.get(c.passing) === c) this.passing.delete(c.passing);
    c.passing = -1;
    c.returning = false;
    c.lat = 0;
  }

  private mayEnter(c: AiCar, others: Vehicle[]): boolean {
    const n = key(c.node);
    for (const o of this.holders.get(n) ?? []) if (o !== c && o.holding && !compatible({ from: c.dir, to: c.turn }, o.holding)) return false;
    const next = neighbor(c.node, c.turn)!;
    // nie wjeżdżamy, jeśli nie ma gdzie zjechać (nie blokujemy skrzyżowania)
    for (const o of this.cars) if (o !== c && !o.crossing && o.dir === c.turn && key(o.node) === key(next) && o.s < -SEG + 10 && o.speed < 1) return false;
    const out = lanePoint(c.node, c.turn, TURN_R + 3);
    for (const v of others) if (Math.abs(v.speed) < 1 && Math.hypot(v.x - out.x, v.z - out.z) < 4) return false;
    const p = this.passing.get(edgeKey(c.node, next));
    if (p && p !== c && p.dir === opposite(c.turn)) return false;
    return true;
  }

  private spawn(c: AiCar, focus: Person, others: Vehicle[], initial: boolean): boolean {
    for (let k = 0; k < 60; k++) {
      const node = { i: Math.floor(this.rand() * 5), j: Math.floor(this.rand() * 5) };
      const dir = Math.floor(this.rand() * 4) as Dir;
      if (!neighbor(node, opposite(dir))) continue;
      const s = -(STOP_AT + 4 + this.rand() * (100 - STOP_AT - TURN_R - 10));
      const p = lanePoint(node, dir, s);
      const d = Math.hypot(p.x - focus.x, p.z - focus.z);
      // po starcie nowe auta pojawiają się daleko, żeby nie „wyskakiwały” przed graczem
      if (initial ? d < 28 || d > 190 : d < 100 || d > 210) continue;
      if (this.cars.some((o) => o !== c && Math.hypot(o.x - p.x, o.z - p.z) < 14)) continue;
      if (others.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 14)) continue;
      this.release(c);
      this.endPass(c);
      c.node = node;
      c.dir = dir;
      c.turn = this.pickExit(node, dir);
      c.crossing = false;
      c.s = s;
      c.u = 0;
      c.stopped = 0;
      c.blockedBy = null;
      c.blockedStill = false;
      c.ignoreAi = 0;
      c.speed = c.cruise * 0.6;
      this.pose(c);
      return true;
    }
    return false;
  }

  setCount(n: number, focus: Person, others: Vehicle[], initial = true): void {
    const far = (c: AiCar) => (c.x - focus.x) ** 2 + (c.z - focus.z) ** 2;
    while (this.cars.length > n) {
      // znikają najpierw te najdalsze, żeby gracz tego nie widział
      let k = 0;
      for (let i = 1; i < this.cars.length; i++) if (far(this.cars[i]) > far(this.cars[k])) k = i;
      const [c] = this.cars.splice(k, 1);
      this.release(c);
      this.endPass(c);
    }
    while (this.cars.length < n) {
      const c: AiCar = {
        id: this.nextId++,
        variant: (this.cars.length * 3 + Math.floor(this.rand() * 2)) % this.variants,
        node: { i: 0, j: 0 },
        dir: 0,
        turn: 0,
        crossing: false,
        s: -50,
        u: 0,
        lat: 0,
        passing: -1,
        returning: false,
        cruise: 6.6 + this.rand() * 1.8,
        holding: null,
        braking: false,
        stopped: 0,
        blockedBy: null,
        blockedStill: false,
        ignoreAi: 0,
        blockedDebris: false,
        ignoreDebris: 0,
        blockedPlayer: false,
        waited: 0,
        backing: 0,
        odo: 0,
        rider: false,
        ai: true,
        x: 0,
        z: 0,
        yaw: 0,
        speed: 0,
        halfL: 2,
        halfW: 0.95,
      };
      if (!this.spawn(c, focus, others, initial)) break;
      this.cars.push(c);
    }
  }

  private buildCircles(others: Vehicle[], persons: Person[]): void {
    const out = this.circles;
    out.length = 0;
    const add = (v: Vehicle, owner: AiCar | null, debris = false) => {
      const fx = Math.sin(v.yaw),
        fz = Math.cos(v.yaw);
      const e = Math.max(0, v.halfL - v.halfW);
      const still = !owner && Math.abs(v.speed) < 0.4;
      // długie, wąskie rzeczy (słup latarni) potrzebują więcej kółek, żeby nic nie prześlizgnęło się między nimi
      const n = Math.max(2, Math.ceil((2 * e) / 1.2));
      for (let i = 0; i <= n; i++) {
        const k = -e + (2 * e * i) / n;
        out.push({ x: v.x + fx * k, z: v.z + fz * k, r: v.halfW, owner, still, debris, player: !owner && !debris });
      }
    };
    for (const c of this.cars) add(c, c);
    for (const v of others) add(v, null);
    for (const v of this.debris) add(v, null, true);
    for (const p of persons) if ((p.y ?? 0) < 0.8) out.push({ x: p.x, z: p.z, r: 0.4, owner: null, still: false });
  }

  /** wolne miejsce przed zderzakiem (m) i to, co je zajmuje; null = droga wolna */
  private gap(c: AiCar, lat: number): { d: number; who: Circle } | null {
    const near: Circle[] = [];
    const reach = LOOK + c.halfL + 3;
    for (const o of this.circles) {
      if (o.owner === c) continue;
      if (o.owner && c.ignoreAi > 0) continue;
      // na skrzyżowaniu nie stajemy przed przewróconym słupkiem – inni by nie przejechali
      if (o.debris && (c.crossing || c.ignoreDebris > 0)) continue;
      if (Math.abs(o.x - c.x) < reach && Math.abs(o.z - c.z) < reach) near.push(o);
    }
    if (!near.length) return null;
    for (let d = c.halfL; d <= c.halfL + LOOK; d += 0.7) {
      const p = this.pointAhead(c, d, lat);
      for (const o of near) {
        const rr = c.halfW + o.r - 0.1;
        const dx = p.x - o.x,
          dz = p.z - o.z;
        if (dx * dx + dz * dz < rr * rr) return { d: d - c.halfL, who: o };
      }
    }
    return null;
  }

  /** czy lewy pas przed autem jest wolny i nikt nie jedzie z naprzeciwka */
  private canPass(c: AiCar): boolean {
    const prev = neighbor(c.node, opposite(c.dir));
    if (!prev) return false;
    const ek = edgeKey(prev, c.node);
    if (this.passing.has(ek)) return false;
    const back = opposite(c.dir);
    for (const o of this.cars) {
      if (o === c) continue;
      // auta jadące w przeciwną stronę tym odcinkiem albo właśnie na niego wjeżdżające
      if (!o.crossing && o.dir === back && key(o.node) === key(prev)) return false;
      if (o.holding && o.holding.node === key(c.node) && o.holding.to === back) return false;
    }
    for (let d = 0; d <= 22; d += 1.5) {
      const p = shifted(c.node, c.dir, c.s + d, PASS);
      for (const o of this.circles) {
        if (o.owner === c) continue;
        const rr = c.halfW + o.r;
        if ((p.x - o.x) ** 2 + (p.z - o.z) ** 2 < rr * rr) return false;
      }
    }
    return true;
  }

  private drive(c: AiCar, dt: number, t: number, others: Vehicle[]): void {
    c.ignoreAi = Math.max(0, c.ignoreAi - dt);
    c.ignoreDebris = Math.max(0, c.ignoreDebris - dt);
    let target = c.cruise;
    let stop = Infinity;
    if (c.turn !== c.dir) target = c.crossing ? Math.min(target, TURN_V) : Math.min(target, Math.sqrt(TURN_V * TURN_V + 2 * 2.5 * Math.max(0, -TURN_R - c.s)));

    // przeszkoda przed maską
    const passLat = c.passing >= 0 && !c.returning ? PASS : 0;
    const g = this.gap(c, c.passing >= 0 ? passLat : c.lat);
    c.blockedBy = g?.who.owner ?? null;
    c.blockedStill = !!g && g.who.still;
    c.blockedDebris = !!g && !!g.who.debris;
    c.blockedPlayer = !!g && !!g.who.player;
    if (g) stop = Math.min(stop, g.d - MIN_GAP);
    // zjeżdżając na lewy pas, przez chwilę jedziemy wolno
    if (c.passing >= 0 && Math.abs(c.lat - passLat) > 2.2) target = Math.min(target, 1.6);

    // linia zatrzymania i skrzyżowanie
    if (!c.crossing && !c.holding) {
      const stopD = -(STOP_AT + c.halfL) - c.s;
      if (stopD > -1.2 && stopD < 35) {
        const light = signal(t, c.dir);
        let go = light === 'green' || (light === 'yellow' && stopD < (c.speed * c.speed) / 12);
        if (go && stopD < Math.max(0.8, c.speed * 0.45)) {
          if (this.mayEnter(c, others) && (!g || g.d > stopD + 3)) this.acquire(c);
          else go = false;
        }
        if (!go) stop = Math.min(stop, stopD);
      }
    }
    if (c.holding && !c.crossing && key(c.node) === c.holding.node && c.speed < 0.1 && -(STOP_AT + c.halfL) - c.s > 0.5) this.release(c);

    // czekamy, aż gracz zejdzie z dachu
    if (c.rider) stop = 0;

    // cierpliwość: stoimy za autem gracza zbyt długo – trąbimy i cofamy, żeby mógł przejechać
    if (c.backing > 0) return this.back(c, dt);
    c.waited = c.blockedPlayer && c.speed < 0.3 && !c.rider ? c.waited + dt : 0;
    if (c.waited > PATIENCE && (c.crossing || c.s > -(STOP_AT + c.halfL + 6)) && c.passing < 0) {
      c.waited = 0;
      c.backing = 5;
      this.honks.push({ x: c.x, z: c.z });
      return this.back(c, dt);
    }

    if (stop !== Infinity) target = Math.min(target, Math.sqrt(2 * BRAKE * Math.max(0, stop)));
    if (g && g.d < 0.6) target = 0;
    const prevV = c.speed;
    c.speed = target > c.speed ? Math.min(target, c.speed + 2.4 * dt) : Math.max(target, c.speed - (g && g.d < 2.5 ? 16 : 8) * dt);
    if (stop <= 0.15 && c.speed < 0.6) c.speed = 0;
    c.braking = c.speed < prevV - 0.5 * dt || (c.speed === 0 && stop !== Infinity);
    c.stopped = c.speed < 0.3 ? c.stopped + dt : 0;

    // ruch
    const ds = c.speed * dt;
    c.odo += ds;
    if (!c.crossing) {
      c.s += ds;
      if (c.s >= -TURN_R) {
        if (!c.holding) this.acquire(c);
        this.endPass(c);
        c.crossing = true;
        c.u = (c.s + TURN_R) / curve(c.node, c.dir, c.turn).len;
      }
    } else {
      const cv = curve(c.node, c.dir, c.turn);
      c.u += ds / cv.len;
      if (c.u >= 1) {
        const over = (c.u - 1) * cv.len;
        c.node = neighbor(c.node, c.turn)!;
        c.dir = c.turn;
        c.s = -SEG + over;
        c.u = 0;
        c.crossing = false;
        c.turn = this.pickExit(c.node, c.dir);
      }
    }
    if (c.holding && !c.crossing && key(c.node) !== c.holding.node && c.s > -SEG + c.halfL + 1) this.release(c);

    // omijanie stojącego auta
    if (c.passing < 0) {
      if (c.blockedStill && !c.crossing && c.stopped > 2.5 && c.s > -SEG + 2 && c.s < -(STOP_AT + c.halfL + 18) && this.canPass(c)) {
        const prev = neighbor(c.node, opposite(c.dir))!;
        c.passing = edgeKey(prev, c.node);
        c.returning = false;
        this.passing.set(c.passing, c);
      }
    } else {
      const want = c.returning ? 0 : PASS;
      const step = Math.min(Math.abs(want - c.lat), 2.6 * dt * Math.min(1, c.speed / 1.4));
      c.lat += Math.sign(want - c.lat) * step;
      if (!c.returning) {
        // wracamy, gdy na własnym pasie (od tylnego zderzaka w przód) jest już wolno
        let clear = c.lat > PASS * 0.8;
        for (let d = -c.halfL - 1.5; clear && d <= 6; d += 1) {
          const p = lanePoint(c.node, c.dir, c.s + d);
          for (const o of this.circles) if (o.owner !== c && (p.x - o.x) ** 2 + (p.z - o.z) ** 2 < (c.halfW + o.r) ** 2) clear = false;
        }
        if (clear || c.s > -(STOP_AT + c.halfL + 8)) c.returning = true;
      } else if (c.lat <= 0.01) this.endPass(c);
    }

    // zakleszczenia (dwa auta czekające na siebie)
    if (c.blockedBy && c.blockedBy.blockedBy === c && c.id < c.blockedBy.id && c.speed < 0.3) c.ignoreAi = 1.5;
    if (c.blockedBy && c.stopped > 12) c.ignoreAi = 2.5;
    if (c.blockedDebris && c.stopped > 20) c.ignoreDebris = 6;
    this.pose(c);
  }

  /** cofanie po własnej drodze (bez wjeżdżania w cokolwiek za sobą) */
  private back(c: AiCar, dt: number): void {
    const behind = this.pointAhead(c, -c.halfL - 0.6, c.lat);
    const clear = !this.circles.some((o) => o.owner !== c && (o.x - behind.x) ** 2 + (o.z - behind.z) ** 2 < (c.halfW + o.r) ** 2);
    if (!clear || (!c.crossing && c.s <= -SEG + 3)) {
      c.backing = 0;
      c.speed = 0;
      return;
    }
    const ds = BACK_V * dt;
    c.backing -= ds;
    c.speed = 0;
    c.braking = true;
    c.stopped += dt;
    c.odo -= ds;
    if (c.crossing) {
      c.u -= ds / curve(c.node, c.dir, c.turn).len;
      if (c.u <= 0) {
        // z powrotem przed skrzyżowanie: zwalniamy rezerwację
        this.release(c);
        c.crossing = false;
        c.s = -TURN_R + c.u * curve(c.node, c.dir, c.turn).len - 0.01;
        c.u = 0;
      }
    } else {
      c.s -= ds;
      this.release(c);
    }
    this.pose(c);
  }

  step(dt: number, t: number, focus: Person, others: Vehicle[], persons: Person[]): void {
    this.buildCircles(others, persons);
    for (const c of this.cars) {
      this.drive(c, dt, t, others);
      const d = Math.hypot(c.x - focus.x, c.z - focus.z);
      // daleko poza widokiem, długo stojące albo nałożone na auto gracza (teleport) – przestawiamy
      const onPlayer = others.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 2.1);
      if (d > 235 || (c.stopped > 22 && d > 60) || onPlayer) this.spawn(c, focus, others, false);
    }
  }
}
