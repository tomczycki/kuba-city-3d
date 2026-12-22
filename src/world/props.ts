import { pick, range, type RNG } from '../core/rng';
import { shade } from '../gfx/geo';
import { addParkedCar } from '../gfx/carModel';
import type { SignKind } from '../gfx/roadSigns';
import { TREE_KINDS, type TreeKind } from './propProtos';
import type { Ctx } from './ctx';
import { Y_WALK } from './ctx';

const CITY_TREES: TreeKind[] = ['round', 'round', 'linden', 'linden', 'pine', 'poplar', 'blossom', 'birch'];

/** promień i wysokości korony (dla kamery) przy skali 1 */
const CANOPY: Record<TreeKind, [number, number, number]> = {
  round: [2.2, 1.9, 5.2],
  linden: [2.0, 2.1, 5.7],
  pine: [1.6, 1.1, 5.8],
  poplar: [1.2, 1.6, 7.0],
  blossom: [2.2, 1.9, 5.0],
  birch: [1.5, 2.4, 5.5],
};

export function tree(c: Ctx, x: number, z: number, kind?: string, y = Y_WALK): void {
  const { rng } = c;
  const k = (kind && (TREE_KINDS as string[]).includes(kind) ? kind : pick(rng, CITY_TREES)) as TreeKind;
  const s = range(rng, 0.85, 1.18);
  // lekko różne odcienie, żeby drzewa nie wyglądały jak kopie
  const tint: [number, number, number] = [range(rng, 0.9, 1.08), range(rng, 0.92, 1.08), range(rng, 0.9, 1.04)];
  c.props.add('tree_' + k, x, y, z, rng() * Math.PI * 2, s, tint);
  c.phys.staticCyl(x, z, 0.42, 3);
  // korona dla kolizji kamery (nie dla gracza)
  const [r, y0, y1] = CANOPY[k];
  c.phys.addCanopy(x, z, r * s, y + y0 * s, y + y1 * s);
}

export function bush(c: Ctx, x: number, z: number, y = Y_WALK, color?: string): void {
  const col = color ?? pick(c.rng, ['#3f9b4f', '#55b562', '#2f8f4e']);
  c.g.blob(x, y + 0.45, z, 0.9, 0.7, 0.9, col, c.rng, { sides: 6, rings: 3 });
  c.g.blob(x + 0.45, y + 0.3, z - 0.25, 0.55, 0.45, 0.55, shade(col, 1.12), c.rng, { sides: 5, rings: 3 });
}

/** klomb: kamienne obrzeże, ziemia, liście i kwiaty */
export function flowers(c: Ctx, x: number, z: number, y = Y_WALK): void {
  const { g, rng } = c;
  const col = pick(rng, ['#ff595e', '#ffca3a', '#ff8fab', '#ffffff', '#b388ff', '#ff9f1c']);
  g.box(x, y, z, 2.4, 0.16, 1.4, '#cfc8ba', { top: '#ded8cc' });
  g.box(x, y + 0.1, z, 2.1, 0.09, 1.1, '#6e4a2c');
  for (let i = 0; i < 5; i++) g.blob(x + range(rng, -0.8, 0.8), y + 0.24, z + range(rng, -0.35, 0.35), 0.24, 0.14, 0.24, '#3f9b4f', rng, { sides: 5, rings: 2 });
  for (let i = 0; i < 11; i++) {
    const fx = x + range(rng, -0.92, 0.92),
      fz = z + range(rng, -0.45, 0.45);
    const h = y + range(rng, 0.3, 0.42);
    g.blob(fx, h, fz, 0.11, 0.08, 0.11, col, rng, { sides: 5, rings: 2 });
    g.box(fx, h + 0.06, fz, 0.045, 0.03, 0.045, '#ffe66d');
  }
}

/** latarnia: słupek i klosz jako instancje (można ją przewrócić), po zmroku świeci */
export function lamp(c: Ctx, x: number, z: number, rot = 0, y = Y_WALK): void {
  const pole = c.props.add('lamp', x, y, z, rot);
  const bulb = c.props.add('lampBulb', x, y, z, rot);
  const pool = c.props.add('lampPool', x, Math.max(y, 0.2) + 0.03, z, rot);
  const collider = c.phys.staticCyl(x, z, 0.28, 5);
  c.breakables.push({ kind: 'lamp', x, y, z, parts: [pole, bulb], collider, pool });
}

export function bench(c: Ctx, x: number, z: number, rot = 0, y = Y_WALK): void {
  c.props.add('bench', x, y, z, rot);
  c.phys.staticBox(x, z, 1.8, 0.6, 0.67, rot);
}

export function hydrant(c: Ctx, x: number, z: number, y = Y_WALK): void {
  c.props.add('hydrant', x, y, z, c.rng() * Math.PI);
  c.phys.staticCyl(x, z, 0.2, 0.75);
}

export function bin(c: Ctx, x: number, z: number, y = Y_WALK): void {
  const part = c.props.add('bin', x, y, z, c.rng() * Math.PI);
  const collider = c.phys.staticCyl(x, z, 0.32, 0.8);
  c.breakables.push({ kind: 'bin', x, y, z, parts: [part], collider });
}

/** znak drogowy na słupku; (faceX, faceZ) – kierunek, w który patrzy tarcza */
export function roadSign(c: Ctx, kind: SignKind, x: number, z: number, faceX: number, faceZ: number, y = Y_WALK): void {
  const rot = Math.atan2(faceX, faceZ);
  const parts = [c.props.add('signPost', x, y, z, rot), c.props.add('sign_' + kind, x, y, z, rot), c.props.add('signback_' + kind, x, y, z, rot)];
  const collider = c.phys.staticCyl(x, z, 0.14, 2.9);
  c.breakables.push({ kind: 'sign', x, y, z, parts, collider });
}

export function busStop(c: Ctx, x: number, z: number, rot: number, y = Y_WALK): void {
  const { g, glass } = c;
  g.pushT(x, y, z, rot);
  glass.pushT(x, y, z, rot);
  g.box(0, 2.6, 0, 3.6, 0.12, 1.55, '#118ab2');
  g.box(0, 2.72, 0, 3.3, 0.08, 1.25, '#0e7490');
  g.box(-1.7, 0, -0.65, 0.1, 2.6, 0.1, '#3d405b');
  g.box(1.7, 0, -0.65, 0.1, 2.6, 0.1, '#3d405b');
  // oszklone plecy wiaty
  glass.box(0, 0.6, -0.68, 3.3, 1.85, 0.03, '#d7f0ff');
  g.box(0, 2.45, -0.66, 3.4, 0.08, 0.08, '#3d405b');
  g.box(0, 0.55, -0.66, 3.4, 0.08, 0.08, '#3d405b');
  // rozkład jazdy
  g.box(1.15, 1.2, -0.62, 0.6, 0.85, 0.04, '#ffffff');
  g.box(1.15, 1.9, -0.6, 0.6, 0.15, 0.02, '#ffca3a');
  for (let i = 0; i < 4; i++) g.box(1.15, 1.32 + i * 0.13, -0.595, 0.44, 0.035, 0.01, '#7b8794');
  // ławeczka
  g.box(-0.35, 0.45, -0.38, 2.2, 0.09, 0.42, '#c8893b');
  for (const sx of [-1.3, 0.6]) g.box(sx, 0, -0.38, 0.08, 0.45, 0.35, '#3d405b');
  glass.popT();
  g.popT();
  // środek bryły cofnięty ku plecom wiaty (lokalne −Z), żeby nie wystawała na jezdnię
  c.phys.staticBox(x - 0.3 * Math.sin(rot), z - 0.3 * Math.cos(rot), 3.6, 1.2, 2.6, rot);
  // tabliczka przystanku (znak D-15) przy wiacie, patrzy wzdłuż ulicy
  const cs = Math.cos(rot),
    sn = Math.sin(rot);
  roadSign(c, 'busstop', x + cs * 2.45, z - sn * 2.45, cs, -sn, y);
}

export function stall(c: Ctx, x: number, z: number, rot: number, color: string): void {
  const { g, rng } = c;
  g.pushT(x, Y_WALK, z, rot);
  g.box(0, 0, 0, 3.4, 0.9, 1.4, '#c8893b');
  g.box(0, 0.9, 0, 3.55, 0.08, 1.55, '#a8702c');
  for (const sx of [-1.6, 1.6]) for (const sz of [-0.6, 0.6]) g.box(sx, 0, sz, 0.1, 2.5, 0.1, '#6c757d');
  for (let i = 0; i < 6; i++) {
    const x0 = -1.8 + i * 0.6;
    g.hexa(
      [[x0, 2.5, -0.9], [x0, 2.5, 0.9], [x0 + 0.6, 2.5, 0.9], [x0 + 0.6, 2.5, -0.9], [x0, 2.8, -0.9], [x0, 2.8, 0.9], [x0 + 0.6, 2.8, 0.9], [x0 + 0.6, 2.8, -0.9]],
      i % 2 ? '#ffffff' : color,
    );
  }
  for (let i = 0; i < 5; i++) g.blob(-1.2 + i * 0.6, 1.14, 0.1 + range(rng, -0.2, 0.2), 0.22, 0.22, 0.22, pick(rng, ['#ff595e', '#ffca3a', '#8ac926', '#ff9f1c']), rng, { sides: 5, rings: 3 });
  g.popT();
  c.phys.staticBox(x, z, 3.4, 1.4, 1.5, rot);
}

export function fountain(c: Ctx, x: number, z: number, r: number): void {
  const { g, glow } = c;
  g.cyl(x, Y_WALK, z, r, r, 0.7, 24, '#b9c0c9', { top: '#dfe5ea' });
  g.cyl(x, Y_WALK + 0.55, z, r - 0.6, r - 0.6, 0.2, 24, '#58c4ee');
  g.cyl(x, Y_WALK, z, 0.9, 0.7, 2.4, 10, '#b9c0c9');
  g.cyl(x, Y_WALK + 2.0, z, 2.4, 2.0, 0.4, 16, '#b9c0c9');
  g.cyl(x, Y_WALK + 2.35, z, 2.0, 2.0, 0.15, 16, '#58c4ee');
  g.cyl(x, Y_WALK + 2.4, z, 0.35, 0.05, 2.0, 6, '#a5e3ff');
  glow.cyl(x, Y_WALK + 2.4, z, 0.2, 0.02, 1.9, 6, '#d9f4ff');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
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
  // drabinka
  for (let i = 0; i < 6; i++) g.box(0, 0.35 + i * 0.34, -0.72 - i * 0.02, 0.7, 0.06, 0.08, '#ffffff');
  g.popT();
  c.phys.staticBox(x, z, 1.6, 1.6, 2.4, rot);
  // rynna zjeżdżalni
  c.phys.staticBox(x + Math.sin(rot) * 1.85, z + Math.cos(rot) * 1.85, 0.8, 2.3, 0.55, rot);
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
  // wiaderko i łopatka
  c.g.cyl(x + 0.8, Y_WALK + 0.32, z + 0.6, 0.16, 0.2, 0.3, 8, '#ff595e');
  c.g.box(x - 0.6, Y_WALK + 0.33, z - 0.4, 0.5, 0.04, 0.12, '#1982c4', { rot: 0.6 });
}

export function parkedCar(c: Ctx, x: number, z: number, rot: number): void {
  const style = pick(c.rng, ['hatch', 'sedan', 'sport'] as const);
  const L = style === 'hatch' ? 3.6 : 4.4;
  // światła zaparkowanych aut nie świecą (są w zwykłej geometrii), szyby odbijają niebo
  addParkedCar(c.g, c.g, { style, length: L, width: 1.85, body: pick(c.rng, ['#ef476f', '#06d6a0', '#118ab2', '#ffd166', '#f8f9fa', '#9b5de5', '#f77f00', '#8ecae6']), accent: '#ffffff' }, x, z, rot, 0.12, c.glass);
  c.props.add('carBlob', x, 0.155, z, rot);
  c.phys.staticBox(x, z, 1.9, L, 1.15, rot);
}

export function goalPost(c: Ctx, x: number, z: number, rot: number): void {
  const { g } = c;
  g.pushT(x, Y_WALK, z, rot);
  g.box(-1.8, 0, 0, 0.12, 2.2, 0.12, '#ffffff');
  g.box(1.8, 0, 0, 0.12, 2.2, 0.12, '#ffffff');
  g.box(0, 2.1, 0, 3.72, 0.12, 0.12, '#ffffff');
  g.popT();
  // słupki bramki też zatrzymują auto
  for (const sx of [-1.8, 1.8]) c.phys.staticCyl(x + Math.cos(rot) * sx, z - Math.sin(rot) * sx, 0.1, 2.2);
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
