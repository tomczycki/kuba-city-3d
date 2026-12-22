/**
 * Geometria ruchu ulicznego i sygnalizacja – czysta logika (bez 3D), testowana w tests/traffic.test.ts.
 * Kierunki: 0 = +z (północ), 1 = +x (wschód), 2 = −z, 3 = −x. Ruch prawostronny.
 */
import { WORLD } from '../config/world';

export type Dir = 0 | 1 | 2 | 3;
export const DIRS: readonly { x: number; z: number }[] = [
  { x: 0, z: 1 },
  { x: 1, z: 0 },
  { x: 0, z: -1 },
  { x: -1, z: 0 },
];

const C = WORLD.roadCenters;
const N = C.length;

/** odsunięcie pasa od osi drogi */
export const LANE = 2.5;
/** tu kończy się prosty odcinek i zaczyna skrzyżowanie */
export const TURN_R = 6;
/** linia zatrzymania (odległość od środka skrzyżowania) */
export const STOP_AT = 8.4;

export interface Node {
  i: number;
  j: number;
}

export interface Pt {
  x: number;
  z: number;
}

export const nodePos = (n: Node): Pt => ({ x: C[n.i], z: C[n.j] });

export function neighbor(n: Node, d: Dir): Node | null {
  const i = n.i + DIRS[d].x,
    j = n.j + DIRS[d].z;
  return i >= 0 && i < N && j >= 0 && j < N ? { i, j } : null;
}

export const rightOf = (d: Dir): Dir => ((d + 1) % 4) as Dir;
export const leftOf = (d: Dir): Dir => ((d + 3) % 4) as Dir;
export const opposite = (d: Dir): Dir => ((d + 2) % 4) as Dir;

/** punkt na prawym pasie jadącego w kierunku `d`, `s` metrów za środkiem skrzyżowania `n` (ujemne = przed) */
export function lanePoint(n: Node, d: Dir, s: number): Pt {
  const p = nodePos(n),
    f = DIRS[d],
    r = DIRS[rightOf(d)];
  return { x: p.x + f.x * s + r.x * LANE, z: p.z + f.z * s + r.z * LANE };
}

/** punkt sterujący łuku skrętu (przecięcie linii pasów); przy jeździe prosto – środek */
export function turnControl(n: Node, from: Dir, to: Dir): Pt {
  const p = nodePos(n),
    ra = DIRS[rightOf(from)],
    rb = DIRS[rightOf(to)];
  if (from === to) return { x: p.x + ra.x * LANE, z: p.z + ra.z * LANE };
  return { x: p.x + (ra.x + rb.x) * LANE, z: p.z + (ra.z + rb.z) * LANE };
}

/** możliwe wyjazdy ze skrzyżowania po przyjechaniu w kierunku `d` (bez zawracania) */
export function exits(n: Node, d: Dir): Dir[] {
  return ([d, rightOf(d), leftOf(d)] as Dir[]).filter((x) => neighbor(n, x));
}

export type Light = 'green' | 'yellow' | 'red';
export const LIGHT_CYCLE = 20;

/** światło dla jadących w kierunku `d` w chwili `t` (s): północ–południe i wschód–zachód na zmianę */
export function signal(t: number, d: Dir): Light {
  const p = ((t % LIGHT_CYCLE) + LIGHT_CYCLE) % LIGHT_CYCLE;
  if (d % 2 === 0) return p < 8 ? 'green' : p < 10 ? 'yellow' : 'red';
  return p < 10 ? 'red' : p < 18 ? 'green' : 'yellow';
}

/** punkt i kierunek na łuku kwadratowym a → (c) → b, u w 0..1 */
export function bezier(a: Pt, c: Pt, b: Pt, u: number): { x: number; z: number; yaw: number } {
  const v = 1 - u;
  const x = v * v * a.x + 2 * v * u * c.x + u * u * b.x;
  const z = v * v * a.z + 2 * v * u * c.z + u * u * b.z;
  const dx = 2 * v * (c.x - a.x) + 2 * u * (b.x - c.x);
  const dz = 2 * v * (c.z - a.z) + 2 * u * (b.z - c.z);
  return { x, z, yaw: Math.atan2(dx, dz) };
}

export function bezierLength(a: Pt, c: Pt, b: Pt, steps = 10): number {
  let len = 0;
  let px = a.x,
    pz = a.z;
  for (let i = 1; i <= steps; i++) {
    const p = bezier(a, c, b, i / steps);
    len += Math.hypot(p.x - px, p.z - pz);
    px = p.x;
    pz = p.z;
  }
  return len;
}

export const dirYaw = (d: Dir): number => (d * Math.PI) / 2;
