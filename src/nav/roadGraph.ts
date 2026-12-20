import { WORLD } from '../config/world';

/**
 * Graf ulic miasta + wyszukiwanie trasy (A*).
 * Ulice tworzą regularną siatkę (config/world.ts → roadCenters), więc węzłami są skrzyżowania,
 * a krawędziami odcinki ulic między nimi. Start i cel są dopinięte do najbliższej ulicy
 * (tymczasowe węzły na krawędzi). Dzięki temu trasa prowadzi wyłącznie jezdniami.
 */
export interface Pt {
  x: number;
  z: number;
}

const C = WORLD.roadCenters;
const N = C.length;
const LO = C[0];
const HI = C[N - 1];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface RoadSnap {
  p: Pt;
  axis: 'v' | 'h'; // v = ulica biegnąca N–S (stałe x), h = E–W (stałe z)
  line: number; // indeks ulicy
  along: number; // współrzędna wzdłuż ulicy
  dist: number; // odległość punktu od ulicy
}

/** najbliższy punkt na osi którejkolwiek ulicy */
export function snapToRoad(x: number, z: number): RoadSnap {
  let best: RoadSnap | null = null;
  for (let i = 0; i < N; i++) {
    const az = clamp(z, LO, HI);
    const d = Math.hypot(x - C[i], z - az);
    if (!best || d < best.dist) best = { p: { x: C[i], z: az }, axis: 'v', line: i, along: az, dist: d };
    const ax = clamp(x, LO, HI);
    const d2 = Math.hypot(x - ax, z - C[i]);
    if (d2 < best.dist) best = { p: { x: ax, z: C[i] }, axis: 'h', line: i, along: ax, dist: d2 };
  }
  return best!;
}

const nodeId = (i: number, j: number) => j * N + i; // i: indeks x, j: indeks z
const nodePos = (id: number): Pt => ({ x: C[id % N], z: C[Math.floor(id / N)] });
const START = N * N;
const END = N * N + 1;

interface Seg {
  a: number;
  b: number;
  t: number; // 0..1 położenie punktu na odcinku a-b
  alias: number | null; // jeśli punkt leży na skrzyżowaniu
}

function segmentOf(s: RoadSnap): Seg {
  let j = 0;
  while (j < N - 2 && s.along > C[j + 1]) j++;
  const lo = C[j],
    hi = C[j + 1];
  const t = (s.along - lo) / (hi - lo);
  const mk = (jj: number) => (s.axis === 'v' ? nodeId(s.line, jj) : nodeId(jj, s.line));
  const a = mk(j),
    b = mk(j + 1);
  let alias: number | null = null;
  if (t < 0.003) alias = a;
  else if (t > 0.997) alias = b;
  return { a, b, t, alias };
}

export class Route {
  cum: number[] = [0];
  total = 0;
  turns: { idx: number; s: number; dir: 'left' | 'right' | 'uturn'; ang: number }[] = [];

  constructor(public pts: Pt[]) {
    for (let i = 1; i < pts.length; i++) {
      this.total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      this.cum.push(this.total);
    }
    for (let i = 1; i < pts.length - 1; i++) {
      const ax = pts[i].x - pts[i - 1].x,
        az = pts[i].z - pts[i - 1].z;
      const bx = pts[i + 1].x - pts[i].x,
        bz = pts[i + 1].z - pts[i].z;
      const ang = Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
      if (Math.abs(ang) > 0.5) this.turns.push({ idx: i, s: this.cum[i], dir: Math.abs(ang) > 2.6 ? 'uturn' : ang > 0 ? 'left' : 'right', ang });
    }
  }

  /** rzut punktu na trasę: postęp s (m od początku) i odległość od trasy */
  project(x: number, z: number): { s: number; dist: number; seg: number } {
    let bd = Infinity,
      bs = 0,
      bi = 0;
    for (let i = 0; i < this.pts.length - 1; i++) {
      const a = this.pts[i],
        b = this.pts[i + 1];
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1e-6;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l2, 0, 1);
      const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
      if (d < bd) {
        bd = d;
        bs = this.cum[i] + Math.sqrt(l2) * t;
        bi = i;
      }
    }
    return { s: bs, dist: bd, seg: bi };
  }

  /** punkt i kierunek jazdy w odległości s od początku trasy */
  at(s: number): { x: number; z: number; dx: number; dz: number } {
    s = clamp(s, 0, this.total);
    let i = 0;
    while (i < this.pts.length - 2 && this.cum[i + 1] < s) i++;
    const a = this.pts[i],
      b = this.pts[i + 1];
    const l = this.cum[i + 1] - this.cum[i] || 1e-6;
    const t = (s - this.cum[i]) / l;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l };
  }

  /** następny skręt za punktem s */
  nextTurn(s: number): { dist: number; dir: 'left' | 'right' | 'uturn' } | null {
    for (const t of this.turns) if (t.s > s + 1.5) return { dist: t.s - s, dir: t.dir };
    return null;
  }

  /** część trasy od punktu (x,z) do końca – do rysowania na mapie */
  remaining(x: number, z: number): Pt[] {
    const pr = this.project(x, z);
    const out: Pt[] = [{ x, z }];
    for (let i = pr.seg + 1; i < this.pts.length; i++) out.push(this.pts[i]);
    return out;
  }
}

/**
 * Planuje trasę ulicami. `heading` (opcjonalnie, rad) – kierunek jazdy; ruszanie „do tyłu” jest karane,
 * żeby GPS nie kazał zawracać bez potrzeby.
 */
export function planRoute(from: Pt, to: Pt, heading?: number): Route {
  const S = snapToRoad(from.x, from.z);
  const E = snapToRoad(to.x, to.z);
  const adj = new Map<number, [number, number][]>();
  const add = (a: number, b: number, w: number) => {
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a)!.push([b, w]);
  };
  const pos = (id: number): Pt => (id === START ? S.p : id === END ? E.p : nodePos(id));
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      if (i < N - 1) {
        add(nodeId(i, j), nodeId(i + 1, j), C[i + 1] - C[i]);
        add(nodeId(i + 1, j), nodeId(i, j), C[i + 1] - C[i]);
      }
      if (j < N - 1) {
        add(nodeId(i, j), nodeId(i, j + 1), C[j + 1] - C[j]);
        add(nodeId(i, j + 1), nodeId(i, j), C[j + 1] - C[j]);
      }
    }
  const sSeg = segmentOf(S),
    eSeg = segmentOf(E);
  const sId = sSeg.alias ?? START;
  const eId = eSeg.alias ?? END;
  const behind = (id: number) => {
    if (heading === undefined) return 0;
    const p = pos(id);
    return (p.x - S.p.x) * Math.sin(heading) + (p.z - S.p.z) * Math.cos(heading) < 0 ? 70 : 0;
  };
  if (sSeg.alias === null) {
    for (const n of [sSeg.a, sSeg.b]) {
      const d = Math.hypot(pos(n).x - S.p.x, pos(n).z - S.p.z);
      add(START, n, d + behind(n));
      add(n, START, d);
    }
  }
  if (eSeg.alias === null) {
    for (const n of [eSeg.a, eSeg.b]) {
      const d = Math.hypot(pos(n).x - E.p.x, pos(n).z - E.p.z);
      add(END, n, d);
      add(n, END, d);
    }
  }
  if (sSeg.alias === null && eSeg.alias === null && sSeg.a === eSeg.a && sSeg.b === eSeg.b) {
    const d = Math.hypot(S.p.x - E.p.x, S.p.z - E.p.z);
    add(START, END, d + behind(END));
    add(END, START, d);
  }

  // A*
  const goal = pos(eId);
  const h = (id: number) => Math.hypot(pos(id).x - goal.x, pos(id).z - goal.z);
  const g = new Map<number, number>([[sId, 0]]);
  const prev = new Map<number, number>();
  const open = new Set<number>([sId]);
  const closed = new Set<number>();
  while (open.size) {
    let cur = -1,
      cf = Infinity;
    for (const o of open) {
      const f = (g.get(o) ?? Infinity) + h(o);
      if (f < cf) {
        cf = f;
        cur = o;
      }
    }
    if (cur === eId) break;
    open.delete(cur);
    closed.add(cur);
    for (const [nb, w] of adj.get(cur) ?? []) {
      if (closed.has(nb)) continue;
      const ng = (g.get(cur) ?? 0) + w;
      if (ng < (g.get(nb) ?? Infinity)) {
        g.set(nb, ng);
        prev.set(nb, cur);
        open.add(nb);
      }
    }
  }
  const ids: number[] = [eId];
  while (ids[0] !== sId && prev.has(ids[0])) ids.unshift(prev.get(ids[0])!);
  const pts: Pt[] = [{ ...from }, { ...S.p }];
  for (const id of ids) pts.push({ ...pos(id) });
  pts.push({ ...E.p }, { ...to });
  // usuń zdublowane punkty
  const clean: Pt[] = [];
  for (const p of pts) {
    const l = clean[clean.length - 1];
    if (!l || Math.hypot(l.x - p.x, l.z - p.z) > 0.4) clean.push(p);
  }
  if (clean.length < 2) clean.push({ x: to.x + 0.5, z: to.z });
  return new Route(clean);
}
