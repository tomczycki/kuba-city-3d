import { WORLD } from '../config/world';

/**
 * Graf ulic miasta + wyszukiwanie trasy (A*) i geometria prawego pasa.
 * Ulice tworzą regularną siatkę (config/world.ts → roadCenters), więc węzłami są skrzyżowania,
 * a krawędziami odcinki ulic między nimi. Start i cel są dopinane do najbliższej ulicy.
 * Czysta logika – bez zależności od silnika 3D (testowana w tests/nav.test.ts).
 */
export interface Pt {
  x: number;
  z: number;
}

export type TurnDir = 'left' | 'right' | 'uturn';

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

/**
 * Trasa po osiach ulic: rzut startu, kolejne skrzyżowania, rzut celu.
 * `heading` (rad) – kierunek jazdy; ruszanie „do tyłu” jest karane, żeby GPS nie kazał zawracać bez potrzeby.
 */
export function roadPath(from: Pt, to: Pt, heading?: number): Pt[] {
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
    return (p.x - S.p.x) * Math.sin(heading) + (p.z - S.p.z) * Math.cos(heading) < -0.5 ? 70 : 0;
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
  // start na skrzyżowaniu: kara za ruszenie do tyłu także dla krawędzi z tego węzła
  if (sSeg.alias !== null && heading !== undefined) {
    adj.set(sId, (adj.get(sId) ?? []).map(([nb, w]) => [nb, w + behind(nb)] as [number, number]));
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
  const pts: Pt[] = [{ ...S.p }];
  for (const id of ids) pts.push({ ...pos(id) });
  pts.push({ ...E.p });
  return dedupe(pts, 0.6);
}

export function dedupe(pts: Pt[], eps = 0.4): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const l = out[out.length - 1];
    if (!l || Math.hypot(l.x - p.x, l.z - p.z) > eps) out.push(p);
  }
  return out;
}

export interface Corner {
  x: number;
  z: number;
  dir: TurnDir;
}

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, z: a.z - b.z });
const add2 = (a: Pt, b: Pt, k = 1): Pt => ({ x: a.x + b.x * k, z: a.z + b.z * k });
const unit = (v: Pt): Pt => {
  const l = Math.hypot(v.x, v.z) || 1;
  return { x: v.x / l, z: v.z / l };
};
/** wektor w prawo od kierunku jazdy (x = wschód, z = północ) */
export const rightOf = (d: Pt): Pt => ({ x: d.z, z: -d.x });
/** > 0 – skręt w lewo */
const cross = (a: Pt, b: Pt) => a.x * b.z - a.z * b.x;

/**
 * Przesuwa trasę z osi ulicy na prawy pas (ruch prawostronny) i zaokrągla skręty.
 * Zwraca też rogi (miejsca manewrów) z kierunkiem skrętu.
 */
export function lanePath(center: Pt[], lane: number): { pts: Pt[]; corners: Corner[] } {
  const c = dedupe(center, 0.6);
  if (c.length < 2) return { pts: c.map((p) => ({ ...p })), corners: [] };
  const dirs = c.slice(1).map((p, i) => unit(sub(p, c[i])));
  const corners: Corner[] = [];
  const pts: Pt[] = [add2(c[0], rightOf(dirs[0]), lane)];
  for (let k = 1; k < c.length - 1; k++) {
    const d1 = dirs[k - 1],
      d2 = dirs[k];
    const dot = d1.x * d2.x + d1.z * d2.z;
    if (dot > 0.9) continue; // prosto
    const r1 = rightOf(d1),
      r2 = rightOf(d2);
    if (dot < -0.9) {
      // zawracanie: łagodny łuk na drugi pas
      const p = add2(c[k], r1, lane),
        q = add2(c[k], r2, lane);
      for (let i = 0; i <= 10; i++) {
        const t = i / 10,
          u = 1 - t;
        const c1 = add2(p, d1, lane * 1.6),
          c2 = add2(q, d1, lane * 1.6);
        pts.push({
          x: u * u * u * p.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * q.x,
          z: u * u * u * p.z + 3 * u * u * t * c1.z + 3 * u * t * t * c2.z + t * t * t * q.z,
        });
      }
      corners.push({ ...add2(c[k], d1, lane), dir: 'uturn' });
      continue;
    }
    const I = add2(add2(c[k], r1, lane), r2, lane);
    const left = cross(d1, d2) > 0;
    const prev = pts[pts.length - 1];
    const lenIn = (I.x - prev.x) * d1.x + (I.z - prev.z) * d1.z;
    const next = c[k + 1];
    const lenOut = (next.x - I.x) * d2.x + (next.z - I.z) * d2.z;
    let R = left ? 6 : 3.6;
    if (pts.length === 1 && lenIn < R) pts.pop(); // start tuż przed skrzyżowaniem
    else R = Math.min(R, Math.max(0.5, lenIn * 0.9));
    R = Math.min(R, Math.max(0.5, lenOut * 0.9));
    const A = add2(I, d1, -R),
      B = add2(I, d2, R);
    for (let i = 0; i <= 8; i++) {
      const t = i / 8,
        u = 1 - t;
      pts.push({ x: u * u * A.x + 2 * u * t * I.x + t * t * B.x, z: u * u * A.z + 2 * u * t * I.z + t * t * B.z });
    }
    corners.push({ x: 0.25 * A.x + 0.5 * I.x + 0.25 * B.x, z: 0.25 * A.z + 0.5 * I.z + 0.25 * B.z, dir: left ? 'left' : 'right' });
  }
  const last = dirs[dirs.length - 1];
  const end = add2(c[c.length - 1], rightOf(last), lane);
  const tail = pts[pts.length - 1];
  if ((end.x - tail.x) * last.x + (end.z - tail.z) * last.z > 0 || pts.length < 2) pts.push(end);
  return { pts: dedupe(pts, 0.3), corners };
}

/** długość trasy ulicami (do panelu informacyjnego mapy) */
export function roadDistance(from: Pt, to: Pt): number {
  const pts = [from, ...roadPath(from, to), to];
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return d;
}
