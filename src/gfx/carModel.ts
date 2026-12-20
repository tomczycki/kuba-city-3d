import { Mesh, Scene, TransformNode } from '@babylonjs/core';
import { Geo, shade } from './geo';
import type { Mats } from './materials';

export interface CarSpec {
  style: 'hatch' | 'sedan' | 'sport';
  length: number;
  width: number;
  body: string;
  accent: string;
}

export const WHEEL_R = 0.34;
const GLASS = '#9ad7f2';

export function wheelPositions(s: CarSpec): { x: number; z: number }[] {
  const x = s.width / 2 - 0.1;
  const z = s.length * 0.3;
  return [
    { x: -x, z },
    { x, z },
    { x: -x, z: -z },
    { x, z: -z },
  ];
}

/** Nadwozie (bez kół). Początek układu: środek auta na poziomie podłoża, przód = +Z. */
export function carBodyGeo(g: Geo, glow: Geo, s: CarSpec): void {
  const L = s.length,
    W = s.width;
  const dark = '#2b2d42';
  if (s.style === 'hatch') {
    g.box(0, 0.3, 0, W, 0.55, L, s.body, { top: s.body });
    g.frustum(0, 0.85, -0.15, 1.62, 2.2, 1.42, 1.65, 0.6, GLASS, { toz: -0.1 });
    g.box(0, 1.43, -0.22, 1.46, 0.08, 1.7, s.accent);
    for (const sx of [-0.78, 0.78]) {
      g.box(sx, 0.85, 0.82, 0.07, 0.58, 0.1, s.body);
      g.box(sx, 0.85, -1.08, 0.07, 0.58, 0.14, s.body);
    }
    g.box(0, 0.86, L * 0.3, 0.5, 0.02, L * 0.38, s.accent);
  } else if (s.style === 'sedan') {
    g.box(0, 0.3, 0, W, 0.58, L, s.body);
    g.frustum(0, 0.88, -0.2, 1.7, 2.35, 1.5, 1.75, 0.56, GLASS, { toz: -0.12 });
    g.box(0, 1.42, -0.3, 1.52, 0.08, 1.8, s.accent);
    for (const sx of [-0.83, 0.83]) {
      g.box(sx, 0.88, 0.88, 0.07, 0.54, 0.1, s.body);
      g.box(sx, 0.88, -1.35, 0.07, 0.54, 0.16, s.body);
    }
    g.box(0, 0.89, L * 0.34, 0.7, 0.02, L * 0.28, s.accent);
    g.box(0, 0.89, -L * 0.36, 0.9, 0.02, L * 0.2, s.accent);
  } else {
    g.box(0, 0.28, 0, W, 0.5, L, s.body);
    g.frustum(0, 0.78, -0.25, 1.7, 2.1, 1.25, 1.05, 0.46, GLASS, { toz: -0.35 });
    g.box(0, 1.24, -0.6, 1.2, 0.07, 1.0, s.accent);
    // przód klinem
    g.frustum(0, 0.78, L * 0.32, W, L * 0.36, W * 0.9, L * 0.34, 0.06, s.body, { toz: 0.02 });
    // spoiler
    for (const sx of [-0.7, 0.7]) g.box(sx, 0.78, -L / 2 + 0.25, 0.08, 0.34, 0.1, dark);
    g.box(0, 1.1, -L / 2 + 0.22, W * 0.95, 0.07, 0.42, s.accent);
    // pasy
    g.box(0, 0.79, L * 0.1, 0.38, 0.02, L * 0.6, s.accent);
    for (const sx of [-W / 2 - 0.005, W / 2 + 0.005]) g.box(sx, 0.42, 0, 0.02, 0.1, L * 0.7, s.accent);
  }
  // zderzaki + światła
  g.box(0, 0.26, L / 2 - 0.02, W + 0.06, 0.24, 0.16, dark);
  g.box(0, 0.26, -L / 2 + 0.02, W + 0.06, 0.24, 0.16, dark);
  g.box(0, 0.12, 0, W - 0.1, 0.12, L - 0.3, dark);
  for (const sx of [-1, 1]) {
    glow.box(sx * (W / 2 - 0.34), 0.56, L / 2 + 0.01, 0.34, 0.15, 0.04, '#fff6b0');
    glow.box(sx * (W / 2 - 0.3), 0.56, -L / 2 - 0.01, 0.34, 0.14, 0.04, '#ff3030');
  }
  g.box(0, 0.45, L / 2 + 0.005, 0.55, 0.12, 0.03, shade(dark, 1.4));
}

/** Koło o osi X, środek w (0,0,0) */
export function wheelGeo(g: Geo): void {
  g.cylX(0, 0, 0, WHEEL_R, 0.26, 10, '#22232b');
  g.cylX(0, 0, 0, WHEEL_R * 0.55, 0.3, 8, '#d7dae0');
}

/** Pełny, statyczny samochód (zaparkowany) wkomponowany w Geo bloku. */
export function addParkedCar(g: Geo, glow: Geo, s: CarSpec, x: number, z: number, rot: number, y = 0.12): void {
  g.pushT(x, y, z, rot);
  glow.pushT(x, y, z, rot);
  carBodyGeo(g, glow, s);
  for (const wp of wheelPositions(s)) {
    g.pushT(wp.x, WHEEL_R, wp.z, 0);
    wheelGeo(g);
    g.popT();
  }
  glow.popT();
  g.popT();
}

export interface CarModel {
  root: TransformNode;
  tilt: TransformNode; // nadwozie – przechył
  wheels: { pivot: TransformNode; spin: TransformNode; front: boolean }[];
}

/** Model jezdnego auta: osobna siatka nadwozia + 4 koła. */
export function buildCarModel(scene: Scene, mats: Mats, s: CarSpec, name: string): CarModel {
  const root = new TransformNode(name, scene);
  const tilt = new TransformNode(name + '_tilt', scene);
  tilt.parent = root;
  const g = new Geo(),
    gl = new Geo();
  carBodyGeo(g, gl, s);
  const m = g.toMesh(name + '_body', scene, mats.flat, { receive: true });
  const mg = gl.toMesh(name + '_glow', scene, mats.glow, { receive: false });
  for (const mm of [m, mg]) {
    if (!mm) continue;
    mm.unfreezeWorldMatrix();
    mm.parent = tilt;
    mm.doNotSyncBoundingInfo = false;
  }
  const wheels: CarModel['wheels'] = [];
  const wg = new Geo();
  wheelGeo(wg);
  const proto = wg.toMesh(name + '_wheel', scene, mats.flat)!;
  proto.unfreezeWorldMatrix();
  proto.doNotSyncBoundingInfo = false;
  wheelPositions(s).forEach((wp, i) => {
    const pivot = new TransformNode(`${name}_wp${i}`, scene);
    pivot.parent = root;
    pivot.position.set(wp.x, WHEEL_R, wp.z);
    const spin = new TransformNode(`${name}_ws${i}`, scene);
    spin.parent = pivot;
    const mesh: Mesh = i === 0 ? proto : proto.clone(`${name}_wheel${i}`);
    mesh.parent = spin;
    wheels.push({ pivot, spin, front: i < 2 });
  });
  return { root, tilt, wheels };
}
