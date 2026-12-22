/**
 * Planowanie trasy GPS: samochodem po prawym pasie (+ wyjazd z garażu i dojazd do bramy przez siatkę),
 * pieszo po siatce przejezdności; cel poza jezdnią = dojazd autem na „parking” i odcinek pieszy.
 * Czysta logika – bez zależności od silnika 3D (testowana w tests/nav.test.ts).
 */
import { WORLD } from '../config/world';
import { isAsphalt, type NavGrid, type NavMode } from './navGrid';
import { dedupe, lanePath, roadPath, snapToRoad, type Corner, type Pt, type TurnDir } from './roadGraph';

export const LANE = 2.5;

export interface Turn {
  s: number;
  dir: TurnDir;
  x: number;
  z: number;
  /** kierunek dojazdu do skrętu (rad) */
  inYaw: number;
}

export interface Projection {
  s: number;
  dist: number;
}

export interface RouteOptions {
  /** od tej odległości trasa jest piesza */
  walkS?: number;
  /** rogi trasy drogowej (z lanePath) */
  corners?: Corner[];
  /** przedziały [od, do] (m), w których skręty wynikają z kształtu linii */
  detect?: [number, number][];
}

export class Route {
  cum: number[] = [0];
  total = 0;
  turns: Turn[] = [];
  /** od tej odległości trasa jest piesza (Infinity – cała samochodem) */
  walkS = Infinity;

  constructor(
    public pts: Pt[],
    public mode: NavMode,
    opts: RouteOptions = {},
  ) {
    if (pts.length < 2) pts.push({ x: pts[0].x + 0.5, z: pts[0].z });
    for (let i = 1; i < pts.length; i++) {
      this.total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      this.cum.push(this.total);
    }
    if (opts.walkS !== undefined) this.walkS = Math.max(0, Math.min(opts.walkS, this.total));
    // skręty z rogów trasy drogowej (rzut na gotową linię, kolejno)
    let hint = 0;
    for (const c of opts.corners ?? []) {
      const at = this.passS(c.x, c.z, hint, 4);
      if (at === null) continue;
      hint = at;
      this.turns.push(this.turnAt(at, c.dir));
    }
    for (const [a, b] of opts.detect ?? []) this.detectTurns(a, b);
    this.turns.sort((a, b) => a.s - b.s);
  }

  /** pierwsze (od `from` metrów) przejście trasy obok punktu; null, gdy trasa go nie mija w odległości `max` */
  private passS(x: number, z: number, from: number, max: number): number | null {
    let best: { s: number; d: number } | null = null;
    for (let i = 0; i < this.pts.length - 1; i++) {
      if (this.cum[i + 1] <= from) continue;
      const a = this.pts[i],
        dx = this.pts[i + 1].x - a.x,
        dz = this.pts[i + 1].z - a.z;
      const len = this.cum[i + 1] - this.cum[i] || 1e-6;
      const t = Math.max(0, (from - this.cum[i]) / len, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (len * len)));
      const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
      if (d <= max) {
        if (!best || d < best.d) best = { s: this.cum[i] + len * t, d };
      } else if (best) break;
    }
    return best?.s ?? null;
  }

  private turnAt(s: number, dir: TurnDir): Turn {
    const p = this.at(s);
    const before = this.at(Math.max(0, s - 7));
    const yaw = Math.atan2(before.dx, before.dz);
    return { s, dir, x: p.x, z: p.z, inYaw: yaw };
  }

  private detectTurns(from: number, to: number): void {
    const ev: { s: number; ang: number }[] = [];
    for (let i = 1; i < this.pts.length - 1; i++) {
      if (this.cum[i] <= from + 0.5 || this.cum[i] >= to) continue;
      const ax = this.pts[i].x - this.pts[i - 1].x,
        az = this.pts[i].z - this.pts[i - 1].z;
      const bx = this.pts[i + 1].x - this.pts[i].x,
        bz = this.pts[i + 1].z - this.pts[i].z;
      const ang = Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
      if (Math.abs(ang) < 0.12) continue;
      const last = ev[ev.length - 1];
      if (last && this.cum[i] - last.s < 5) last.ang += ang;
      else ev.push({ s: this.cum[i], ang });
    }
    for (const e of ev) {
      if (Math.abs(e.ang) <= 0.75 || e.s >= this.total - 3 || this.turns.some((t) => Math.abs(t.s - e.s) < 8)) continue;
      this.turns.push(this.turnAt(e.s, Math.abs(e.ang) > 2.5 ? 'uturn' : e.ang > 0 ? 'left' : 'right'));
    }
  }

  /**
   * Rzut punktu na trasę: postęp s (m od początku) i odległość od trasy.
   * Z `hint` szuka w okolicy ostatniego postępu (żeby nie przeskakiwać na inny fragment trasy obok).
   * `maxS` ogranicza rzut do początkowej części trasy – auto nie może „jechać” po odcinku pieszym.
   */
  project(x: number, z: number, hint?: number, maxS = Infinity): Projection {
    let best = { s: 0, dist: Infinity };
    let win = { s: 0, dist: Infinity };
    for (let i = 0; i < this.pts.length - 1; i++) {
      const a = this.pts[i],
        b = this.pts[i + 1];
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1e-6;
      if (this.cum[i] > maxS) break;
      const tMax = Math.min(1, (maxS - this.cum[i]) / Math.sqrt(l2));
      const t = Math.max(0, Math.min(tMax, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
      const s = this.cum[i] + Math.sqrt(l2) * t;
      if (d < best.dist) best = { s, dist: d };
      if (hint !== undefined && s >= hint - 14 && s <= hint + 45 && d < win.dist) win = { s, dist: d };
    }
    if (hint === undefined || win.dist === Infinity) return best;
    return win.dist > best.dist + 6 && best.dist < 3 ? best : win;
  }

  /** punkt i kierunek jazdy w odległości s od początku trasy */
  at(s: number): { x: number; z: number; dx: number; dz: number } {
    s = Math.max(0, Math.min(this.total, s));
    let i = 0;
    while (i < this.pts.length - 2 && this.cum[i + 1] <= s) i++;
    const a = this.pts[i],
      b = this.pts[i + 1];
    const l = this.cum[i + 1] - this.cum[i] || 1e-6;
    const t = (s - this.cum[i]) / l;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l };
  }

  /** następny skręt za punktem s */
  nextTurn(s: number): (Turn & { dist: number; index: number }) | null {
    for (let i = 0; i < this.turns.length; i++) {
      const t = this.turns[i];
      if (t.s > s + 1) return { ...t, dist: t.s - s, index: i };
    }
    return null;
  }

  /** część trasy od punktu (x,z) do końca – do rysowania na mapie */
  remaining(x: number, z: number, s = this.project(x, z).s): Pt[] {
    const out: Pt[] = [{ x, z }];
    for (let i = 1; i < this.pts.length; i++) if (this.cum[i] > s + 0.5) out.push(this.pts[i]);
    return out;
  }
}

export interface PlanTarget {
  x: number;
  z: number;
  kind?: string;
}

const DRIVE_IN = new Set(['workshop', 'garage', 'race']);
const len = (pts: Pt[]) => pts.reduce((d, p, i) => (i ? d + Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) : 0), 0);

/** punkt w odległości s po łamanej i indeks pierwszego wierzchołka za nim */
function along(pts: Pt[], s: number): { p: Pt; next: number } {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    if (acc + l >= s) {
      const t = (s - acc) / (l || 1);
      return { p: { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, z: pts[i - 1].z + (pts[i].z - pts[i - 1].z) * t }, next: i };
    }
    acc += l;
  }
  return { p: pts[pts.length - 1], next: pts.length };
}

const unit = (x: number, z: number): Pt => {
  const l = Math.hypot(x, z) || 1;
  return { x: x / l, z: z / l };
};
const clampRoad = (v: number) => Math.max(WORLD.roadCenters[0], Math.min(WORLD.roadCenters[WORLD.roadCenters.length - 1], v));

/** punkty na osiach pobliskich ulic – kandydaci na wyjazd z placu lub garażu */
function nearbyRoadPoints(p: Pt): Pt[] {
  const all: { p: Pt; d: number }[] = [];
  for (const c of WORLD.roadCenters) {
    all.push({ p: { x: c, z: clampRoad(p.z) }, d: Math.abs(p.x - c) });
    all.push({ p: { x: clampRoad(p.x), z: c }, d: Math.abs(p.z - c) });
  }
  const min = Math.min(...all.map((q) => q.d));
  return all.filter((q) => q.d <= Math.max(min + 20, 45)).map((q) => q.p);
}

/** ścieżka z siatki obcięta tam, gdzie pierwszy raz wjeżdża na asfalt */
function cutAtAsphalt(path: Pt[]): Pt[] {
  const out: Pt[] = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    for (let d = 0.5; d < l + 0.5; d += 0.5) {
      const t = Math.min(1, d / l);
      const q = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      if (isAsphalt(q.x, q.z)) {
        out.push(q);
        return dedupe(out, 0.3);
      }
    }
    out.push(b);
  }
  return out;
}

interface Exit {
  pts: Pt[];
  corners: Corner[];
  /** długość odcinka, na którym skręty trzeba wykryć z kształtu linii */
  detectTo: number;
}

/** łączy wyjazd z placu z pasem ruchu: łuk, gdy wjeżdżamy w poprzek ulicy, ukośne włączenie, gdy wzdłuż */
function joinLane(exit: Pt[], lane: { pts: Pt[]; corners: Corner[] }): Exit {
  const l = lane.pts;
  const X = exit[exit.length - 1];
  const prev = exit.length > 1 ? exit[exit.length - 2] : X;
  if (l.length < 2) return { pts: exit.concat(l), corners: lane.corners, detectTo: len(exit) };
  const dIn = unit(X.x - prev.x, X.z - prev.z);
  const d = unit(l[1].x - l[0].x, l[1].z - l[0].z);
  const cr = dIn.x * d.z - dIn.z * d.x;
  if (Math.abs(cr) > 0.7) {
    // przecięcie kierunku wyjazdu z linią pasa
    const t = ((l[0].x - X.x) * d.z - (l[0].z - X.z) * d.x) / cr;
    const T = { x: X.x + dIn.x * t, z: X.z + dIn.z * t };
    const u = (T.x - l[0].x) * d.x + (T.z - l[0].z) * d.z;
    if (t > -1.5 && t < 14 && u > -1.5) {
      const R = 4.5;
      const head = exit.filter((p) => (p.x - T.x) * dIn.x + (p.z - T.z) * dIn.z < -R - 0.3);
      if (!head.length) head.push(exit[0]);
      const A = { x: T.x - dIn.x * R, z: T.z - dIn.z * R },
        B = { x: T.x + d.x * R, z: T.z + d.z * R };
      const arc: Pt[] = [];
      for (let i = 0; i <= 8; i++) {
        const k = i / 8,
          m = 1 - k;
        arc.push({ x: m * m * A.x + 2 * m * k * T.x + k * k * B.x, z: m * m * A.z + 2 * m * k * T.z + k * k * B.z });
      }
      const next = along(l, Math.max(0, u) + R).next;
      const corner: Corner = { x: 0.25 * A.x + 0.5 * T.x + 0.25 * B.x, z: 0.25 * A.z + 0.5 * T.z + 0.25 * B.z, dir: cr > 0 ? 'left' : 'right' };
      return { pts: [...head, ...arc, ...l.slice(next)], corners: [corner, ...lane.corners], detectTo: len([...head, A]) };
    }
  }
  const q = along(l, Math.min(6, len(l) * 0.5));
  return { pts: [...exit, q.p, ...l.slice(q.next)], corners: lane.corners, detectTo: len([...exit, q.p]) + 3 };
}

/** start poza jezdnią: najlepszy wyjazd na ulicę (omijając ściany i przeszkody) */
function offRoadStart(grid: NavGrid, start: Pt, yaw: number, goal: Pt): Exit | null {
  let best: Exit | null = null;
  let bestCost = Infinity;
  for (const c of nearbyRoadPoints(start)) {
    const path = grid.findPath(start, c, 'car', 40);
    if (!path) continue;
    const exit = cutAtAsphalt(path);
    if (exit.length < 2) continue;
    const X = exit[exit.length - 1],
      p = exit[exit.length - 2];
    const lane = lanePath(roadPath(X, goal, Math.atan2(X.x - p.x, X.z - p.z)), LANE);
    const joined = joinLane(exit, lane);
    const first = unit(exit[1].x - exit[0].x, exit[1].z - exit[0].z);
    // ruszanie „do tyłu” jest dla dziecka kłopotliwe
    const cost = len(joined.pts) + (first.x * Math.sin(yaw) + first.z * Math.cos(yaw) < -0.5 ? 12 : 0);
    if (cost < bestCost) {
      bestCost = cost;
      best = joined;
    }
  }
  return best;
}

export function planRoute(grid: NavGrid | null, from: { x: number; z: number; yaw: number }, to: PlanTarget, mode: NavMode): Route {
  const start = { x: from.x, z: from.z };
  const goal = { x: to.x, z: to.z };
  if (mode === 'foot') {
    const p = grid?.findPath(start, goal, 'foot') ?? [start, goal];
    return new Route(dedupe(p), 'foot', { walkS: 0, detect: [[0, Infinity]] });
  }
  const S = snapToRoad(from.x, from.z);
  const E = snapToRoad(to.x, to.z);
  const driveIn = DRIVE_IN.has(to.kind ?? '');
  /** cel poza jezdnią (np. przed drzwiami szkoły) – ostatni kawałek trzeba przejść */
  const offRoadGoal = E.dist > (driveIn ? 6.5 : 5.2);
  // bardzo blisko – prosto przez siatkę, bez objeżdżania pasami
  if (grid && Math.hypot(to.x - from.x, to.z - from.z) < 30) {
    if (offRoadGoal && !driveIn) {
      const w = grid.findPath(start, goal, 'foot', 30);
      if (w && len(w) < 45) return new Route(dedupe(w), 'car', { walkS: 0, detect: [[0, Infinity]] });
    } else {
      const p = grid.findPath(start, goal, 'car', 30);
      if (p && len(p) < 45) return new Route(dedupe(p), 'car', { detect: [[0, Infinity]] });
    }
  }
  const detect: [number, number][] = [];
  let corners: Corner[] = [];
  let pts: Pt[] = [];
  const exit = S.dist >= 7.5 && grid ? offRoadStart(grid, start, from.yaw, goal) : null;
  if (exit) {
    pts = exit.pts;
    corners = exit.corners;
    detect.push([0, exit.detectTo]);
  } else {
    const lane = lanePath(roadPath(start, goal, from.yaw), LANE);
    corners = lane.corners;
    // płynne wejście na pas z bieżącej pozycji
    const q = along(lane.pts, Math.min(9, len(lane.pts) * 0.6));
    pts = [start, q.p, ...lane.pts.slice(q.next)];
  }
  pts = dedupe(pts);
  let walkS: number | undefined;
  const last = pts[pts.length - 1];
  if (offRoadGoal) {
    const drive = driveIn ? grid?.findPath(last, goal, 'car', 40) : null;
    if (drive) pts = pts.concat(drive.slice(1));
    else {
      const walk = grid?.findPath(last, goal, 'foot', 40) ?? [last, goal];
      walkS = len(pts);
      pts = pts.concat(walk.slice(1));
      detect.push([walkS + 1, Infinity]);
    }
  } else if (Math.hypot(last.x - goal.x, last.z - goal.z) > 3) pts.push(goal);
  return new Route(dedupe(pts, 0.2), 'car', { walkS, corners, detect });
}
