import { pick, range, type RNG } from '../core/rng';
import { shade } from '../gfx/geo';
import { addParkedCar } from '../gfx/carModel';
import type { Ctx } from './ctx';
import { Y_WALK } from './ctx';

const GREENS = ['#4caf50', '#5cb85c', '#66bb6a', '#43a047', '#7bc96f'];

export function tree(c: Ctx, x: number, z: number, kind?: string, y = Y_WALK): void {
  const { g, rng } = c;
  const k = kind ?? pick(rng, ['round', 'round', 'pine', 'poplar', 'blossom', 'round']);
  const s = range(rng, 0.85, 1.2);
  g.cyl(x, y, z, 0.26 * s, 0.2 * s, 1.9 * s, 5, '#8d5524');
  const green = pick(rng, GREENS);
  if (k === 'pine') {
    const d = '#2e7d4f';
    g.cyl(x, y + 1.2 * s, z, 1.9 * s, 0.05, 2.6 * s, 7, d);
    g.cyl(x, y + 2.5 * s, z, 1.5 * s, 0.05, 2.4 * s, 7, shade(d, 1.1));
    g.cyl(x, y + 3.7 * s, z, 1.0 * s, 0.05, 2.2 * s, 7, shade(d, 1.2));
  } else if (k === 'poplar') {
    g.blob(x, y + 4.2 * s, z, 1.1 * s, 3.0 * s, 1.1 * s, '#58b368', rng, { sides: 6, rings: 4 });
  } else if (k === 'blossom') {
    g.blob(x, y + 3.2 * s, z, 2.1 * s, 1.7 * s, 2.1 * s, pick(rng, ['#ffb7d5', '#ff9ec7', '#ffc4de']), rng);
    g.blob(x + 0.6 * s, y + 4.2 * s, z - 0.3 * s, 1.2 * s, 1.0 * s, 1.2 * s, '#ffd1e6', rng);
  } else {
    g.blob(x, y + 3.1 * s, z, 2.1 * s, 1.8 * s, 2.1 * s, green, rng);
    g.blob(x - 0.7 * s, y + 4.1 * s, z + 0.4 * s, 1.3 * s, 1.1 * s, 1.3 * s, shade(green, 1.12), rng);
  }
  c.phys.staticCyl(x, z, 0.42, 3);
  // korona dla kolizji kamery (nie dla gracza)
  if (k === 'pine') c.phys.addCanopy(x, z, 1.5 * s, y + 1.2 * s, y + 5.8 * s);
  else if (k === 'poplar') c.phys.addCanopy(x, z, 1.2 * s, y + 1.4 * s, y + 7.0 * s);
  else c.phys.addCanopy(x, z, 2.3 * s, y + 1.4 * s, y + 5.2 * s);
}

export function bush(c: Ctx, x: number, z: number, y = Y_WALK, color?: string): void {
  c.g.blob(x, y + 0.45, z, 0.9, 0.7, 0.9, color ?? pick(c.rng, ['#3f9b4f', '#55b562', '#2f8f4e']), c.rng, { sides: 5, rings: 3 });
}

export function flowers(c: Ctx, x: number, z: number, y = Y_WALK): void {
  const col = pick(c.rng, ['#ff595e', '#ffca3a', '#ff8fab', '#ffffff', '#b388ff', '#ff9f1c']);
  c.g.box(x, y, z, 2.2, 0.18, 1.2, '#7a5230');
  for (let i = 0; i < 6; i++) c.g.blob(x + range(c.rng, -0.9, 0.9), y + 0.32, z + range(c.rng, -0.45, 0.45), 0.2, 0.2, 0.2, col, c.rng, { sides: 4, rings: 2 });
}

export function lamp(c: Ctx, x: number, z: number, rot = 0, y = Y_WALK): void {
  c.g.cyl(x, y, z, 0.13, 0.09, 5.4, 6, '#4a4e69');
  c.g.pushT(x, y, z, rot);
  c.g.box(0, 5.3, 0.55, 0.12, 0.12, 1.2, '#4a4e69');
  c.g.popT();
  c.glow.pushT(x, y, z, rot);
  c.glow.box(0, 5.12, 1.05, 0.5, 0.14, 0.4, '#fff1a8');
  c.glow.popT();
  c.phys.staticCyl(x, z, 0.28, 5);
}

export function bench(c: Ctx, x: number, z: number, rot = 0, y = Y_WALK): void {
  const { g } = c;
  g.pushT(x, y, z, rot);
  g.box(0, 0.45, 0, 1.8, 0.1, 0.55, '#c8893b');
  g.box(0, 0.62, -0.25, 1.8, 0.45, 0.08, '#b07230');
  g.box(-0.75, 0, 0, 0.1, 0.45, 0.5, '#3d405b');
  g.box(0.75, 0, 0, 0.1, 0.45, 0.5, '#3d405b');
  g.popT();
  c.phys.staticBox(x, z, 1.8, 0.6, 0.67, rot);
}

export function hydrant(c: Ctx, x: number, z: number, y = Y_WALK): void {
  c.g.cyl(x, y, z, 0.2, 0.17, 0.7, 6, '#e63946');
  c.g.cyl(x, y + 0.7, z, 0.2, 0.01, 0.2, 6, '#c1121f');
}

export function bin(c: Ctx, x: number, z: number, y = Y_WALK): void {
  c.g.cyl(x, y, z, 0.28, 0.32, 0.8, 7, '#2a9d8f');
  c.g.cyl(x, y + 0.8, z, 0.34, 0.34, 0.08, 7, '#1d6f66');
  c.phys.staticCyl(x, z, 0.32, 0.8);
}

export function busStop(c: Ctx, x: number, z: number, rot: number, y = Y_WALK): void {
  const { g } = c;
  g.pushT(x, y, z, rot);
  g.box(0, 2.6, 0, 3.6, 0.15, 1.5, '#118ab2');
  g.box(-1.7, 0, -0.65, 0.1, 2.6, 0.1, '#3d405b');
  g.box(1.7, 0, -0.65, 0.1, 2.6, 0.1, '#3d405b');
  g.box(0, 0.5, -0.65, 3.3, 2.0, 0.06, '#bfe9ff');
  g.box(0, 0.45, -0.35, 2.4, 0.1, 0.45, '#c8893b');
  g.box(2.4, 0, 0, 0.08, 2.9, 0.08, '#6c757d');
  g.box(2.4, 2.5, 0, 0.7, 0.7, 0.06, '#118ab2');
  c.glow.pushT(x, y, z, rot);
  c.glow.box(2.4, 2.72, 0.04, 0.4, 0.4, 0.03, '#ffffff');
  c.glow.popT();
  g.popT();
  c.phys.staticBox(x, z - 0.3 * Math.cos(rot), 3.6, 1.2, 2.6, rot);
}

export function stall(c: Ctx, x: number, z: number, rot: number, color: string): void {
  const { g, rng } = c;
  g.pushT(x, Y_WALK, z, rot);
  g.box(0, 0, 0, 3.4, 0.9, 1.4, '#c8893b');
  for (const sx of [-1.6, 1.6]) for (const sz of [-0.6, 0.6]) g.box(sx, 0, sz, 0.1, 2.5, 0.1, '#6c757d');
  for (let i = 0; i < 6; i++) {
    const x0 = -1.8 + i * 0.6;
    g.hexa(
      [[x0, 2.5, -0.9], [x0, 2.5, 0.9], [x0 + 0.6, 2.5, 0.9], [x0 + 0.6, 2.5, -0.9], [x0, 2.8, -0.9], [x0, 2.8, 0.9], [x0 + 0.6, 2.8, 0.9], [x0 + 0.6, 2.8, -0.9]],
      i % 2 ? '#ffffff' : color,
    );
  }
  for (let i = 0; i < 5; i++) g.blob(-1.2 + i * 0.6, 1.05, 0.1 + range(rng, -0.2, 0.2), 0.22, 0.22, 0.22, pick(rng, ['#ff595e', '#ffca3a', '#8ac926', '#ff9f1c']), rng, { sides: 5, rings: 3 });
  g.popT();
  c.phys.staticBox(x, z, 3.4, 1.4, 1.5, rot);
}

export function fountain(c: Ctx, x: number, z: number, r: number): void {
  const { g, glow } = c;
  g.cyl(x, Y_WALK, z, r, r, 0.7, 16, '#b9c0c9', { top: '#dfe5ea' });
  g.cyl(x, Y_WALK + 0.55, z, r - 0.6, r - 0.6, 0.2, 16, '#58c4ee');
  g.cyl(x, Y_WALK, z, 0.9, 0.7, 2.4, 8, '#b9c0c9');
  g.cyl(x, Y_WALK + 2.0, z, 2.4, 2.0, 0.4, 12, '#b9c0c9');
  g.cyl(x, Y_WALK + 2.35, z, 2.0, 2.0, 0.15, 12, '#58c4ee');
  g.cyl(x, Y_WALK + 2.4, z, 0.35, 0.05, 2.0, 6, '#a5e3ff');
  glow.cyl(x, Y_WALK + 2.4, z, 0.2, 0.02, 1.9, 6, '#d9f4ff');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.blob(x + Math.cos(a) * 3.6, Y_WALK + 0.8, z + Math.sin(a) * 3.6, 0.4, 0.3, 0.4, '#a5e3ff', c.rng, { sides: 4, rings: 2 });
  }
  c.phys.staticCyl(x, z, r, 0.9);
  c.map.water.push({ x, z, w: r * 2, d: r * 2, rot: 0, color: '#58c4ee' });
}

export function slide(c: Ctx, x: number, z: number, rot: number): void {
  const { g } = c;
  g.pushT(x, Y_WALK, z, rot);
  g.box(0, 0, 0, 1.4, 0.15, 1.4, '#ffca3a');
  for (const sx of [-0.6, 0.6]) for (const sz of [-0.6, 0.6]) g.box(sx, 0, sz, 0.1, 2.4, 0.1, '#e63946');
  g.box(0, 2.3, 0, 1.5, 0.1, 1.5, '#118ab2');
  g.hexa([[-0.4, 2.0, 0.7], [0.4, 2.0, 0.7], [0.4, 0.15, 3.0], [-0.4, 0.15, 3.0], [-0.4, 2.15, 0.7], [0.4, 2.15, 0.7], [0.4, 0.3, 3.0], [-0.4, 0.3, 3.0]], '#ff595e');
  g.popT();
  c.phys.staticBox(x, z, 1.6, 1.6, 2.4, rot);
}

export function swings(c: Ctx, x: number, z: number, rot: number): void {
  const { g } = c;
  g.pushT(x, Y_WALK, z, rot);
  for (const sx of [-1.8, 1.8]) {
    g.box(sx, 0, -0.7, 0.12, 2.8, 0.12, '#118ab2');
    g.box(sx, 0, 0.7, 0.12, 2.8, 0.12, '#118ab2');
  }
  g.box(0, 2.75, 0, 4.0, 0.14, 0.14, '#118ab2');
  for (const sx of [-0.8, 0.8]) {
    g.box(sx - 0.35, 0.5, 0, 0.03, 2.3, 0.03, '#6c757d');
    g.box(sx + 0.35, 0.5, 0, 0.03, 2.3, 0.03, '#6c757d');
    g.box(sx, 0.45, 0, 0.8, 0.07, 0.3, '#ff595e');
  }
  g.popT();
  c.phys.staticBox(x, z, 4.2, 0.4, 2.8, rot);
}

export function sandbox(c: Ctx, x: number, z: number): void {
  c.g.box(x, Y_WALK, z, 4, 0.3, 4, '#c8893b');
  c.g.box(x, Y_WALK + 0.2, z, 3.6, 0.12, 3.6, '#f3d9a4');
}

export function parkedCar(c: Ctx, x: number, z: number, rot: number): void {
  const style = pick(c.rng, ['hatch', 'sedan', 'sport'] as const);
  const L = style === 'hatch' ? 3.6 : 4.4;
  addParkedCar(c.g, c.glow, { style, length: L, width: 1.85, body: pick(c.rng, ['#ef476f', '#06d6a0', '#118ab2', '#ffd166', '#f8f9fa', '#9b5de5', '#f77f00', '#8ecae6']), accent: '#ffffff' }, x, z, rot);
  c.phys.staticBox(x, z, 1.9, L, 1.15, rot);
}

export function goalPost(c: Ctx, x: number, z: number, rot: number): void {
  const { g } = c;
  g.pushT(x, Y_WALK, z, rot);
  g.box(-1.8, 0, 0, 0.12, 2.2, 0.12, '#ffffff');
  g.box(1.8, 0, 0, 0.12, 2.2, 0.12, '#ffffff');
  g.box(0, 2.1, 0, 3.72, 0.12, 0.12, '#ffffff');
  g.popT();
}

export function floodlight(c: Ctx, x: number, z: number, rot: number): void {
  c.g.box(x, Y_WALK, z, 0.3, 11, 0.3, '#6c757d');
  c.g.pushT(x, Y_WALK, z, rot);
  c.g.box(0, 10.8, 0.3, 2.2, 0.9, 0.3, '#343a40');
  c.g.popT();
  c.glow.pushT(x, Y_WALK, z, rot);
  c.glow.box(0, 10.85, 0.5, 2.0, 0.7, 0.05, '#fffbe0');
  c.glow.popT();
  c.phys.staticBox(x, z, 0.5, 0.5, 11);
}

/** losowe rozstawianie roślin w prostokącie z omijaniem listy kół (x,z,r) */
export function scatterTrees(c: Ctx, x0: number, z0: number, x1: number, z1: number, n: number, avoid: { x: number; z: number; r: number }[] = [], minDist = 4.5): void {
  const placed: { x: number; z: number }[] = [];
  let tries = 0;
  while (placed.length < n && tries++ < n * 30) {
    const x = range(c.rng, x0, x1),
      z = range(c.rng, z0, z1);
    if (avoid.some((a) => Math.hypot(a.x - x, a.z - z) < a.r + 1.2)) continue;
    if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < minDist)) continue;
    placed.push({ x, z });
    tree(c, x, z);
  }
}

export function noise(rng: RNG, a: number): number {
  return (rng() - 0.5) * 2 * a;
}
