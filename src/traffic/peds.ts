/**
 * Spacerujący mieszkańcy – czysta logika (testy: tests/traffic.test.ts).
 * Chodzą chodnikiem wokół kwartałów, czasem przechodzą po pasach na sąsiedni (gdy auta mają
 * czerwone), omijają przeszkody na chodniku i odskakują przed samochodami. Nigdy nie znajdują się
 * w obrysie auta – nie można im zrobić krzywdy.
 */
import { WORLD } from '../config/world';
import { pushOut, threat, type Vehicle } from './avoid';
import { LIGHT_CYCLE, signal } from './lanes';

/** odległość linii spaceru od osi ulicy (między drzewami a latarniami) */
const WALK_LINE = 6.6;
/** połowa boku pętli wokół kwartału */
export const H = 50 - WALK_LINE;
export const EDGE = 2 * H;
/** długość przejścia przez jezdnię: z rogu na róg sąsiedniego kwartału */
const CROSS = 100 - 2 * H;
const R = 0.34;

export interface Obstacle {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  c: number;
  s: number;
  r?: number;
}

export interface Ped {
  id: number;
  variant: number;
  scale: number;
  bi: number;
  bj: number;
  /** krawędź pętli 0..3 (róg e → róg e+1) */
  edge: number;
  /** położenie na krawędzi od rogu e (m) */
  t: number;
  sign: 1 | -1;
  pace: number;
  /** postęp przez jezdnię (m) albo -1 */
  cross: number;
  /** czeka przy przejściu (s) albo -1 */
  wait: number;
  x: number;
  z: number;
  yaw: number;
  /** odskok od auta */
  ox: number;
  oz: number;
  /** faza kroku (animacja) i prędkość widoczna (m/s) */
  phase: number;
  v: number;
  hopping: boolean;
}

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
/** normalna „do środka kwartału” dla krawędzi */
const INWARD = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
];

export function edgePoint(bi: number, bj: number, edge: number, t: number, off = 0): { x: number; z: number } {
  const bx = WORLD.blockCenters[bi],
    bz = WORLD.blockCenters[bj];
  const a = CORNERS[edge],
    b = CORNERS[(edge + 1) % 4],
    n = INWARD[edge];
  const k = t / EDGE;
  return { x: bx + (a[0] + (b[0] - a[0]) * k) * H + n[0] * off, z: bz + (a[1] + (b[1] - a[1]) * k) * H + n[1] * off };
}

const moveDir = (edge: number, sign: number) => {
  const a = CORNERS[edge],
    b = CORNERS[(edge + 1) % 4];
  return { x: ((b[0] - a[0]) / 2) * sign, z: ((b[1] - a[1]) / 2) * sign };
};

function hits(o: Obstacle, x: number, z: number, r: number): boolean {
  const dx = x - o.cx,
    dz = z - o.cz;
  if (o.r !== undefined) return dx * dx + dz * dz < (o.r + r) ** 2;
  const lx = o.c * dx - o.s * dz,
    lz = o.s * dx + o.c * dz;
  const ex = Math.max(0, Math.abs(lx) - o.hx),
    ez = Math.max(0, Math.abs(lz) - o.hz);
  return ex * ex + ez * ez < r * r;
}

export class PedSim {
  peds: Ped[] = [];
  private offsets = new Map<number, Float32Array>();
  private nextId = 1;

  constructor(private obstacles: Obstacle[], private rand: () => number = Math.random, public variants = 5) {}

  /** boczne przesunięcia wzdłuż krawędzi, omijające ławki, przystanki itp. (liczone raz) */
  private edgeOffsets(bi: number, bj: number, edge: number): Float32Array {
    const k = (bj * 4 + bi) * 4 + edge;
    let out = this.offsets.get(k);
    if (out) return out;
    const a = edgePoint(bi, bj, edge, 0),
      b = edgePoint(bi, bj, edge, EDGE);
    const x0 = Math.min(a.x, b.x) - 3,
      x1 = Math.max(a.x, b.x) + 3,
      z0 = Math.min(a.z, b.z) - 3,
      z1 = Math.max(a.z, b.z) + 3;
    const near = this.obstacles.filter((o) => {
      const ext = o.r ?? Math.hypot(o.hx, o.hz);
      return o.cx + ext > x0 && o.cx - ext < x1 && o.cz + ext > z0 && o.cz - ext < z1;
    });
    const n = Math.ceil(EDGE) + 1;
    out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = Math.min(EDGE, i);
      for (const off of [0, 0.45, -0.45, 0.9, -0.9, 1.35]) {
        const p = edgePoint(bi, bj, edge, t, off);
        if (!near.some((o) => hits(o, p.x, p.z, R))) {
          out[i] = off;
          break;
        }
      }
    }
    this.offsets.set(k, out);
    return out;
  }

  /** położenie na trasie (bez odskoków) */
  target(p: Ped): { x: number; z: number } {
    if (p.cross >= 0) {
      const d = moveDir(p.edge, p.sign);
      const from = edgePoint(p.bi, p.bj, p.edge, p.sign > 0 ? EDGE : 0);
      return { x: from.x + d.x * p.cross, z: from.z + d.z * p.cross };
    }
    const offs = this.edgeOffsets(p.bi, p.bj, p.edge);
    const i = Math.floor(p.t),
      f = p.t - i;
    const off = offs[i] + ((offs[Math.min(offs.length - 1, i + 1)] ?? offs[i]) - offs[i]) * f;
    return edgePoint(p.bi, p.bj, p.edge, p.t, off);
  }

  private neighborBlock(p: Ped): { bi: number; bj: number } | null {
    const d = moveDir(p.edge, p.sign);
    const bi = p.bi + d.x,
      bj = p.bj + d.z;
    return bi >= 0 && bi < 4 && bj >= 0 && bj < 4 ? { bi, bj } : null;
  }

  /** czy można wejść na jezdnię: auta mają czerwone i nikt nie nadjeżdża */
  private canCross(p: Ped, t: number, vehicles: Vehicle[]): boolean {
    const d = moveDir(p.edge, p.sign);
    // idąc wzdłuż X przecinamy ulicę północ–południe (kierunki aut parzyste)
    const carDir = d.x !== 0 ? 0 : 1;
    if (signal(t, carDir) !== 'red') return false;
    const phase = ((t % LIGHT_CYCLE) + LIGHT_CYCLE) % LIGHT_CYCLE;
    const since = carDir === 0 ? phase - 10 : phase;
    if (since > 3.5) return false;
    const mid = { x: p.x + d.x * (CROSS / 2), z: p.z + d.z * (CROSS / 2) };
    return !vehicles.some((v) => Math.abs(v.speed) > 1 && Math.hypot(v.x - mid.x, v.z - mid.z) < 22 && (Math.sin(v.yaw) * (mid.x - v.x) + Math.cos(v.yaw) * (mid.z - v.z)) * Math.sign(v.speed) > 0);
  }

  private place(p: Ped, focus: { x: number; z: number }, initial: boolean): boolean {
    for (let k = 0; k < 40; k++) {
      p.bi = Math.floor(this.rand() * 4);
      p.bj = Math.floor(this.rand() * 4);
      p.edge = Math.floor(this.rand() * 4);
      p.t = 4 + this.rand() * (EDGE - 8);
      p.sign = this.rand() < 0.5 ? 1 : -1;
      p.cross = -1;
      p.wait = -1;
      const q = this.target(p);
      const d = Math.hypot(q.x - focus.x, q.z - focus.z);
      if (initial ? d < 10 || d > 140 : d < 70 || d > 150) continue;
      if (this.peds.some((o) => o !== p && Math.hypot(o.x - q.x, o.z - q.z) < 4)) continue;
      p.x = q.x;
      p.z = q.z;
      p.ox = p.oz = 0;
      p.yaw = Math.atan2(moveDir(p.edge, p.sign).x, moveDir(p.edge, p.sign).z);
      return true;
    }
    return false;
  }

  setCount(n: number, focus: { x: number; z: number }): void {
    const far = (p: Ped) => (p.x - focus.x) ** 2 + (p.z - focus.z) ** 2;
    while (this.peds.length > n) {
      let k = 0;
      for (let i = 1; i < this.peds.length; i++) if (far(this.peds[i]) > far(this.peds[k])) k = i;
      this.peds.splice(k, 1);
    }
    while (this.peds.length < n) {
      const p: Ped = {
        id: this.nextId++,
        variant: this.peds.length % this.variants,
        // co trzecia osoba to dorosły
        scale: this.peds.length % 3 === 2 ? 1.08 : 0.86 + this.rand() * 0.08,
        bi: 0,
        bj: 0,
        edge: 0,
        t: 0,
        sign: 1,
        pace: 1.1 + this.rand() * 0.5,
        cross: -1,
        wait: -1,
        x: 0,
        z: 0,
        yaw: 0,
        ox: 0,
        oz: 0,
        phase: this.rand() * 6,
        v: 0,
        hopping: false,
      };
      if (!this.place(p, focus, true)) break;
      this.peds.push(p);
    }
  }

  private turnCorner(p: Ped): void {
    p.edge = (p.edge + (p.sign > 0 ? 1 : 3)) % 4;
    p.t = p.sign > 0 ? 0 : EDGE;
    p.wait = -1;
  }

  private walk(p: Ped, dt: number, t: number, vehicles: Vehicle[]): void {
    if (p.wait >= 0) {
      p.wait += dt;
      if (this.canCross(p, t, vehicles)) {
        p.cross = 0;
        p.wait = -1;
      } else if (p.wait > 22) this.turnCorner(p);
      return;
    }
    if (p.cross >= 0) {
      p.cross += p.pace * 1.25 * dt;
      if (p.cross >= CROSS) {
        const nb = this.neighborBlock(p)!;
        p.bi = nb.bi;
        p.bj = nb.bj;
        p.t = p.sign > 0 ? 0 : EDGE;
        p.cross = -1;
      }
      return;
    }
    p.t += p.pace * dt * p.sign;
    if (p.t >= EDGE || p.t <= 0) {
      p.t = Math.max(0, Math.min(EDGE, p.t));
      // na rogu: skręt albo przejście prosto przez jezdnię
      if (this.neighborBlock(p) && this.rand() < 0.35) p.wait = 0;
      else this.turnCorner(p);
    }
  }

  step(dt: number, t: number, focus: { x: number; z: number }, vehicles: (Vehicle & { ai?: boolean })[]): void {
    for (const p of this.peds) {
      let fleeX = 0,
        fleeZ = 0;
      for (const v of vehicles) {
        // auta z ruchu i tak hamują przed ludźmi – odskok tylko, gdy są naprawdę blisko
        const f = threat(p.x, p.z, v, v.ai ? 0.35 : 1.1);
        if (f) {
          fleeX += f.x;
          fleeZ += f.z;
        }
      }
      const fl = Math.hypot(fleeX, fleeZ);
      p.hopping = fl > 0;
      if (fl > 0) {
        p.ox += (fleeX / fl) * 4.5 * dt;
        p.oz += (fleeZ / fl) * 4.5 * dt;
        const o = Math.hypot(p.ox, p.oz);
        if (o > 2.6) {
          p.ox *= 2.6 / o;
          p.oz *= 2.6 / o;
        }
      } else {
        const o = Math.hypot(p.ox, p.oz);
        const k = o > 0 ? Math.max(0, o - 0.9 * dt) / o : 0;
        p.ox *= k;
        p.oz *= k;
        this.walk(p, dt, t, vehicles);
      }
      const q = this.target(p);
      let nx = q.x + p.ox,
        nz = q.z + p.oz;
      // płynny ruch do celu (rogi, omijanie)
      const k = Math.min(1, dt * 9);
      nx = p.x + (nx - p.x) * k;
      nz = p.z + (nz - p.z) * k;
      // twarda gwarancja: nigdy w obrysie auta
      for (const v of vehicles) {
        const out = pushOut(nx, nz, v);
        if (out) {
          nx = out.x;
          nz = out.z;
          p.ox = nx - q.x;
          p.oz = nz - q.z;
          p.hopping = true;
        }
      }
      const dx = nx - p.x,
        dz = nz - p.z;
      const moved = Math.hypot(dx, dz);
      p.v = dt > 0 ? moved / dt : 0;
      if (p.v > 0.25 && p.wait < 0) {
        const want = Math.atan2(dx, dz);
        p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * 8);
      } else if (p.wait >= 0) {
        const d = moveDir(p.edge, p.sign);
        const want = Math.atan2(d.x, d.z);
        p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * 8);
      }
      p.phase += moved * 4.2;
      p.x = nx;
      p.z = nz;
      // daleko od gracza – przenosimy w pobliże (poza widokiem)
      if (Math.hypot(p.x - focus.x, p.z - focus.z) > 190) this.place(p, focus, false);
    }
  }
}
