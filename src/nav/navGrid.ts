/**
 * Siatka przejezdności miasta dla GPS (bez zależności od silnika 3D).
 * Powstaje raz z koliderów świata; służy do odcinków poza jezdnią (wyjazd z garażu, dojście do drzwi,
 * trasy piesze) – dzięki niej linia nigdy nie prowadzi przez budynki, drzewa ani latarnie.
 */
import { WORLD } from '../config/world';
import type { Obstacle } from '../physics/physics';
import type { Pt } from './roadGraph';

export type NavMode = 'foot' | 'car';

const HALF = 250;
const GROUND = 0,
  ROAD = 1,
  SIDEWALK = 2,
  CROSSWALK = 3,
  OUTER = 4;
const FOOT_BIT = 1,
  CAR_BIT = 2;
/** koszt przejścia 1 m po danym rodzaju terenu */
const COST: Record<NavMode, number[]> = {
  foot: [1.15, 4, 1, 1.1, 4],
  car: [1.7, 1, 2.4, 1, Infinity],
};
/**
 * Powiększenie przeszkód. Co najmniej pół komórki (0,625 m) – dzięki temu żaden punkt wolnej komórki
 * nie leży wewnątrz przeszkody; dla auta dodatkowo połowa jego szerokości.
 */
const INFLATE = { foot: 0.75, car: 1.3 };

const C = WORLD.roadCenters;
const EDGE = 208;
const ASPHALT_END = 205;

/** rodzaj nawierzchni w punkcie (zgodny z geometrią z world/roads.ts) */
export function surfaceKind(x: number, z: number): number {
  let road = false,
    walk = false;
  for (const c of C) {
    const dx = Math.abs(x - c),
      dz = Math.abs(z - c);
    if (dx < 5 && Math.abs(z) <= ASPHALT_END) {
      // przejścia dla pieszych na ramionach skrzyżowań (5,4–7,6 m od środka)
      for (const cz of C) {
        const a = z - cz;
        if (Math.abs(a) >= 5 && Math.abs(a) <= 8 && (a > 0 ? cz < 200 : cz > -200)) return CROSSWALK;
      }
      road = true;
    }
    if (dz < 5 && Math.abs(x) <= ASPHALT_END) {
      for (const cx of C) {
        const a = x - cx;
        if (Math.abs(a) >= 5 && Math.abs(a) <= 8 && (a > 0 ? cx < 200 : cx > -200)) return CROSSWALK;
      }
      road = true;
    }
    if (dx >= 5 && dx <= 8 && Math.abs(z) <= EDGE) walk = true;
    if (dz >= 5 && dz <= 8 && Math.abs(x) <= EDGE) walk = true;
  }
  if (road) return ROAD;
  if (walk) return SIDEWALK;
  if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) return OUTER;
  return GROUND;
}

/** czy punkt leży na asfalcie (jezdnia albo przejście) */
export function isAsphalt(x: number, z: number): boolean {
  const k = surfaceKind(x, z);
  return k === ROAD || k === CROSSWALK;
}

export class NavGrid {
  readonly cell: number;
  readonly n: number;
  private kind: Uint8Array;
  private block: Uint8Array;
  private g: Float32Array;
  private seen: Uint32Array;
  private done: Uint32Array;
  private parent: Int32Array;
  private gen = 0;

  constructor(obstacles: Obstacle[], cell = 1.25) {
    this.cell = cell;
    this.n = Math.ceil((HALF * 2) / cell);
    const len = this.n * this.n;
    this.kind = new Uint8Array(len);
    this.block = new Uint8Array(len);
    this.g = new Float32Array(len);
    this.seen = new Uint32Array(len);
    this.done = new Uint32Array(len);
    this.parent = new Int32Array(len);
    for (let iz = 0; iz < this.n; iz++)
      for (let ix = 0; ix < this.n; ix++) this.kind[iz * this.n + ix] = surfaceKind(this.coord(ix), this.coord(iz));
    for (const o of obstacles) {
      if (o.h <= 0.3) continue; // progi do przekroczenia
      this.raster(o, INFLATE.foot, FOOT_BIT);
      this.raster(o, INFLATE.car, CAR_BIT);
    }
  }

  private coord(i: number): number {
    return -HALF + (i + 0.5) * this.cell;
  }

  private cellOf(v: number): number {
    return Math.max(0, Math.min(this.n - 1, Math.floor((v + HALF) / this.cell)));
  }

  private raster(o: Obstacle, infl: number, bit: number): void {
    const ex = (o.r ?? Math.abs(o.c) * o.hx + Math.abs(o.s) * o.hz) + infl;
    const ez = (o.r ?? Math.abs(o.s) * o.hx + Math.abs(o.c) * o.hz) + infl;
    const x0 = this.cellOf(o.cx - ex),
      x1 = this.cellOf(o.cx + ex),
      z0 = this.cellOf(o.cz - ez),
      z1 = this.cellOf(o.cz + ez);
    for (let iz = z0; iz <= z1; iz++) {
      const dz = this.coord(iz) - o.cz;
      for (let ix = x0; ix <= x1; ix++) {
        const dx = this.coord(ix) - o.cx;
        let hit: boolean;
        if (o.r !== undefined) hit = dx * dx + dz * dz <= (o.r + infl) ** 2;
        else {
          // układ lokalny przeszkody (obrót wokół Y jak w Physics)
          const lx = o.c * dx - o.s * dz,
            lz = o.s * dx + o.c * dz;
          hit = Math.abs(lx) <= o.hx + infl && Math.abs(lz) <= o.hz + infl;
        }
        if (hit) this.block[iz * this.n + ix] |= bit;
      }
    }
  }

  private cellCost(i: number, mode: NavMode): number {
    if (this.block[i] & (mode === 'foot' ? FOOT_BIT : CAR_BIT)) return Infinity;
    return COST[mode][this.kind[i]];
  }

  blockedAt(x: number, z: number, mode: NavMode): boolean {
    return this.cellCost(this.cellOf(z) * this.n + this.cellOf(x), mode) === Infinity;
  }

  /** najbliższa wolna komórka w promieniu maxR (m) albo -1 */
  private nearestFree(p: Pt, mode: NavMode, maxR = 8): number {
    const cx = this.cellOf(p.x),
      cz = this.cellOf(p.z);
    const R = Math.ceil(maxR / this.cell);
    let best = -1,
      bd = Infinity;
    for (let r = 0; r <= R && best < 0; r++)
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const ix = cx + dx,
            iz = cz + dz;
          if (ix < 0 || iz < 0 || ix >= this.n || iz >= this.n) continue;
          const i = iz * this.n + ix;
          if (this.cellCost(i, mode) === Infinity) continue;
          const d = (this.coord(ix) - p.x) ** 2 + (this.coord(iz) - p.z) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
    return best;
  }

  /** koszt odcinka po prostej (nieskończoność, gdy przecina przeszkodę) */
  private lineCost(ax: number, az: number, bx: number, bz: number, mode: NavMode): number {
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(len / (this.cell * 0.5)));
    let sum = 0;
    for (let k = 0; k <= steps; k++) {
      const x = ax + ((bx - ax) * k) / steps,
        z = az + ((bz - az) * k) / steps;
      const c = this.cellCost(this.cellOf(z) * this.n + this.cellOf(x), mode);
      if (c === Infinity) return Infinity;
      sum += c * (k === 0 || k === steps ? 0.5 : 1);
    }
    return (sum * len) / steps;
  }

  /**
   * Najtańsza droga a → b (A*, 8 sąsiadów, bez ścinania rogów), potem wygładzona.
   * Zwraca punkty z dokładnym początkiem i końcem albo null, gdy nie ma przejścia.
   * `margin` ogranicza przeszukiwanie do prostokąta wokół a–b.
   */
  findPath(a: Pt, b: Pt, mode: NavMode, margin = 90): Pt[] | null {
    const s = this.nearestFree(a, mode),
      t = this.nearestFree(b, mode, 10);
    if (s < 0 || t < 0) return null;
    const res = this.astar(s, t, mode, margin, a, b) ?? (margin < 500 ? this.astar(s, t, mode, 600, a, b) : null);
    return res;
  }

  private astar(s: number, t: number, mode: NavMode, margin: number, a: Pt, b: Pt): Pt[] | null {
    const n = this.n;
    const minX = this.cellOf(Math.min(a.x, b.x) - margin),
      maxX = this.cellOf(Math.max(a.x, b.x) + margin),
      minZ = this.cellOf(Math.min(a.z, b.z) - margin),
      maxZ = this.cellOf(Math.max(a.z, b.z) + margin);
    const gen = ++this.gen;
    const tx = t % n,
      tz = (t / n) | 0;
    const h = (i: number) => {
      const dx = Math.abs((i % n) - tx),
        dz = Math.abs(((i / n) | 0) - tz);
      return (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz)) * this.cell;
    };
    const heapF: number[] = [],
      heapI: number[] = [];
    const push = (f: number, i: number) => {
      let k = heapF.length;
      heapF.push(f);
      heapI.push(i);
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heapF[p] <= f) break;
        heapF[k] = heapF[p];
        heapI[k] = heapI[p];
        k = p;
      }
      heapF[k] = f;
      heapI[k] = i;
    };
    const pop = (): number => {
      const top = heapI[0];
      const f = heapF.pop()!,
        i = heapI.pop()!;
      const len = heapF.length;
      if (len) {
        let k = 0;
        for (;;) {
          let c = 2 * k + 1;
          if (c >= len) break;
          if (c + 1 < len && heapF[c + 1] < heapF[c]) c++;
          if (heapF[c] >= f) break;
          heapF[k] = heapF[c];
          heapI[k] = heapI[c];
          k = c;
        }
        heapF[k] = f;
        heapI[k] = i;
      }
      return top;
    };

    this.g[s] = 0;
    this.seen[s] = gen;
    this.parent[s] = -1;
    push(h(s), s);
    let found = false;
    while (heapF.length) {
      const cur = pop();
      if (this.done[cur] === gen) continue;
      this.done[cur] = gen;
      if (cur === t) {
        found = true;
        break;
      }
      const cx = cur % n,
        cz = (cur / n) | 0;
      const cc = this.cellCost(cur, mode);
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const ix = cx + dx,
            iz = cz + dz;
          if (ix < minX || ix > maxX || iz < minZ || iz > maxZ) continue;
          const i = iz * n + ix;
          if (this.done[i] === gen) continue;
          const c = this.cellCost(i, mode);
          if (c === Infinity) continue;
          if (dx && dz && (this.cellCost(cz * n + ix, mode) === Infinity || this.cellCost(iz * n + cx, mode) === Infinity)) continue;
          const step = (dx && dz ? 1.4142 : 1) * this.cell * (c + cc) * 0.5;
          const ng = this.g[cur] + step;
          if (this.seen[i] !== gen || ng < this.g[i]) {
            this.seen[i] = gen;
            this.g[i] = ng;
            this.parent[i] = cur;
            push(ng + h(i), i);
          }
        }
    }
    if (!found) return null;
    const cells: number[] = [];
    for (let i = t; i >= 0; i = this.parent[i]) cells.push(i);
    cells.reverse();
    return this.smooth(cells, mode, a, b);
  }

  /** „naciąganie sznurka”: usuwa zygzaki siatki, o ile skrót nie jest droższy */
  private smooth(cells: number[], mode: NavMode, a: Pt, b: Pt): Pt[] {
    const n = this.n;
    const pts = cells.map((i) => ({ x: this.coord(i % n), z: this.coord((i / n) | 0) }));
    const cost = cells.map((i) => this.g[i]);
    if (!this.blockedAt(a.x, a.z, mode)) pts[0] = { x: a.x, z: a.z };
    if (!this.blockedAt(b.x, b.z, mode)) pts[pts.length - 1] = { x: b.x, z: b.z };
    const ok = (i: number, j: number) => this.lineCost(pts[i].x, pts[i].z, pts[j].x, pts[j].z, mode) <= cost[j] - cost[i] + this.cell * 0.75;
    const out: Pt[] = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let good = i + 1,
        step = 2;
      while (i + step < pts.length && step <= 64 && ok(i, i + step)) {
        good = i + step;
        step *= 2;
      }
      let lo = good,
        hi = Math.min(pts.length - 1, i + step);
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (ok(i, mid)) lo = mid;
        else hi = mid;
      }
      if (hi > lo && ok(i, hi)) lo = hi;
      out.push(pts[lo]);
      i = lo;
    }
    // prawdziwy start/cel, także gdy leżą w strefie przeszkody (np. tuż przy ścianie)
    if (this.blockedAt(a.x, a.z, mode)) out.unshift({ x: a.x, z: a.z });
    if (this.blockedAt(b.x, b.z, mode)) out.push({ x: b.x, z: b.z });
    return out;
  }
}
