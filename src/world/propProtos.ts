/**
 * Wzorce powtarzalnych obiektów: drzewa (sześć gatunków z uproszczoną wersją w oddali),
 * latarnie, kosze, hydranty, ławki, znaki drogowe i cienie kontaktowe.
 */
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Material } from '@babylonjs/core/Materials/material';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { makeRng, range, type RNG } from '../core/rng';
import { Geo, hex, shade, type V3 } from '../gfx/geo';
import type { Mats } from '../gfx/materials';
import { drawRoadSign, type SignKind } from '../gfx/roadSigns';
import { canvasTexture } from '../gfx/textures';
import type { PropKind } from './propField';

export type TreeKind = 'round' | 'linden' | 'pine' | 'poplar' | 'blossom' | 'birch';
export const TREE_KINDS: TreeKind[] = ['round', 'linden', 'pine', 'poplar', 'blossom', 'birch'];

/** graniastosłup o czworokątnym przekroju między dwoma punktami (gałąź, ramię) */
export function limb(g: Geo, a: V3, b: V3, ra: number, rb: number, color: string): void {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(d[0], d[1], d[2]) || 1;
  const n = [d[0] / len, d[1] / len, d[2] / len];
  // dwa wektory prostopadłe do osi
  const up = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = [n[1] * up[2] - n[2] * up[1], n[2] * up[0] - n[0] * up[2], n[0] * up[1] - n[1] * up[0]];
  const ul = Math.hypot(u[0], u[1], u[2]) || 1;
  u[0] /= ul;
  u[1] /= ul;
  u[2] /= ul;
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const ring = (p: V3, r: number): V3[] =>
    [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ].map(([cu, cv]) => [p[0] + (u[0] * cu + v[0] * cv) * r, p[1] + (u[1] * cu + v[1] * cv) * r, p[2] + (u[2] * cu + v[2] * cv) * r] as V3);
  g.hexa([...ring(a, ra), ...ring(b, rb)], color);
}

/** nieregularna bryła liści: wierzchołki lekko wysunięte, każda ściana w trochę innym odcieniu */
function leaves(g: Geo, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: string, rng: RNG, sides: number, rings: number): void {
  const base = hex(color);
  const ref: V3 = [cx, cy, cz];
  const verts: V3[][] = [];
  for (let k = 0; k <= rings; k++) {
    const phi = -Math.PI / 2 + (k / rings) * Math.PI;
    const row: V3[] = [];
    const jitter = (): number => 1 + (k === 0 || k === rings ? 0 : (rng() - 0.5) * 0.34);
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + (k % 2) * (Math.PI / sides);
      const j = jitter();
      row.push([cx + Math.cos(a) * Math.cos(phi) * rx * j, cy + Math.sin(phi) * ry * j, cz + Math.sin(a) * Math.cos(phi) * rz * j]);
      if (k === 0 || k === rings) break;
    }
    verts.push(row);
  }
  const col = (k: number): [number, number, number] => {
    // jaśniej u góry, ciemniej od spodu
    const f = 0.82 + 0.34 * (k / rings) + (rng() - 0.5) * 0.14;
    return [Math.min(1, base[0] * f), Math.min(1, base[1] * f), Math.min(1, base[2] * f)];
  };
  for (let k = 0; k < rings; k++) {
    const lo = verts[k],
      hi = verts[k + 1];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      if (lo.length === 1) g.poly([lo[0], hi[i], hi[j]], col(k), ref);
      else if (hi.length === 1) g.poly([lo[i], lo[j], hi[0]], col(k), ref);
      else {
        g.poly([lo[i], lo[j], hi[i]], col(k), ref);
        g.poly([lo[j], hi[j], hi[i]], col(k), ref);
      }
    }
  }
}

/** piętro świerku o poszarpanym brzegu */
function pineTier(g: Geo, y: number, r: number, h: number, color: string, sides: number): void {
  const ring: V3[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const rr = r * (i % 2 ? 0.7 : 1);
    ring.push([Math.cos(a) * rr, y + (i % 2 ? 0.14 : 0), Math.sin(a) * rr]);
  }
  const top = hex(color),
    side = hex(shade(color, 0.92)),
    under = hex(shade(color, 0.6));
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    g.poly([ring[i], ring[j], [0, y + h, 0]], i % 2 ? top : side, [0, y + h * 0.3, 0]);
    g.poly([[0, y + 0.1, 0], ring[i], ring[j]], under, [0, y + h, 0]);
  }
}

const trunk = (g: Geo, h: number, r: number, color = '#8a5a33', sides = 6): void => {
  g.cyl(0, 0, 0, r * 1.35, r, 0.28, sides, shade(color, 0.85));
  g.cyl(0, 0.24, 0, r, r * 0.72, h - 0.24, sides, color, { capBottom: false });
};

function tree(kind: TreeKind, far: boolean): (g: Geo) => void {
  return (g: Geo) => {
    const rng = makeRng(17 + TREE_KINDS.indexOf(kind) * 31);
    const s = far ? 5 : 7,
      r = far ? 3 : 4;
    const lv = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, col: string) => leaves(g, cx, cy, cz, rx, ry, rz, col, rng, s, r);
    const from = () => g.vertexCount;
    switch (kind) {
      case 'round': {
        trunk(g, 2.3, 0.26, '#8a5a33', far ? 4 : 6);
        if (!far) {
          limb(g, [0, 1.7, 0], [-0.8, 2.7, 0.3], 0.12, 0.06, '#8a5a33');
          limb(g, [0, 1.9, 0], [0.75, 2.8, -0.25], 0.11, 0.05, '#8a5a33');
        }
        const n = from();
        if (far) {
          lv(0, 3.35, 0, 2.05, 1.75, 2.05, '#4aa944');
          lv(0.1, 4.45, 0, 1.2, 0.95, 1.2, '#5cbf4e');
        } else {
          lv(0, 3.25, 0, 1.7, 1.45, 1.7, '#4aa944');
          lv(-1.0, 2.95, 0.35, 1.1, 0.95, 1.1, '#43993f');
          lv(1.0, 3.05, -0.25, 1.15, 1.0, 1.15, '#4fb146');
          lv(0.15, 4.3, 0.1, 1.2, 0.95, 1.2, '#63c553');
          lv(0.15, 2.9, 1.0, 0.95, 0.85, 0.95, '#48a642');
        }
        g.gradeHeight(n, 2.0, 5.2, 0.74);
        break;
      }
      case 'linden': {
        trunk(g, 2.5, 0.24, '#7d5a3c', far ? 4 : 6);
        const n = from();
        if (far) lv(0, 3.8, 0, 1.75, 2.0, 1.75, '#7ab83f');
        else {
          limb(g, [0, 2.0, 0], [0.55, 3.0, 0.4], 0.1, 0.05, '#7d5a3c');
          lv(0, 3.45, 0, 1.6, 1.25, 1.6, '#72ad39');
          lv(-0.6, 4.25, -0.2, 1.15, 1.0, 1.15, '#85c544');
          lv(0.55, 4.35, 0.35, 1.1, 0.95, 1.1, '#7dbb40');
          lv(0, 5.05, 0, 0.8, 0.7, 0.8, '#96d24c');
          lv(0.8, 3.1, -0.6, 0.8, 0.65, 0.8, '#69a236');
        }
        g.gradeHeight(n, 2.2, 5.6, 0.74);
        break;
      }
      case 'pine': {
        trunk(g, 1.5, 0.24, '#6d4b33', far ? 4 : 6);
        const n = from();
        const col = '#2f7d4a';
        if (far) {
          pineTier(g, 1.1, 1.85, 3.0, col, 6);
          pineTier(g, 2.8, 1.25, 3.0, shade(col, 1.15), 6);
        } else {
          pineTier(g, 1.05, 1.9, 2.0, col, 12);
          pineTier(g, 2.05, 1.6, 1.9, shade(col, 1.07), 12);
          pineTier(g, 3.0, 1.28, 1.8, shade(col, 1.14), 10);
          pineTier(g, 3.95, 0.92, 1.85, shade(col, 1.22), 10);
        }
        g.gradeHeight(n, 1.0, 5.8, 0.72);
        break;
      }
      case 'poplar': {
        trunk(g, 2.2, 0.2, '#8a6a4a', far ? 4 : 5);
        const n = from();
        if (far) lv(0, 4.3, 0, 0.95, 2.8, 0.95, '#56a95c');
        else {
          lv(0, 3.3, 0, 1.05, 1.7, 1.05, '#4f9e55');
          lv(0.1, 4.7, -0.05, 0.9, 1.6, 0.9, '#5cb261');
          lv(-0.05, 5.95, 0.05, 0.6, 1.1, 0.6, '#6cc36c');
          lv(-0.45, 2.7, 0.3, 0.6, 0.8, 0.6, '#47904d');
        }
        g.gradeHeight(n, 1.8, 7.0, 0.72);
        break;
      }
      case 'blossom': {
        trunk(g, 2.2, 0.22, '#7a5140', far ? 4 : 6);
        const n = from();
        if (far) lv(0, 3.45, 0, 2.0, 1.55, 2.0, '#ffb3d1');
        else {
          limb(g, [0, 1.6, 0], [-0.75, 2.55, -0.3], 0.1, 0.05, '#7a5140');
          limb(g, [0, 1.8, 0], [0.7, 2.6, 0.35], 0.1, 0.05, '#7a5140');
          lv(0, 3.3, 0, 1.55, 1.2, 1.55, '#ffabcc');
          lv(-0.95, 3.0, -0.3, 1.0, 0.85, 1.0, '#ffc2da');
          lv(0.95, 3.05, 0.35, 1.05, 0.9, 1.05, '#ff9ec4');
          lv(0.1, 4.15, -0.1, 1.05, 0.85, 1.05, '#ffd3e4');
        }
        g.gradeHeight(n, 2.0, 5.0, 0.8);
        if (!far) for (let i = 0; i < 9; i++) g.blob(range(rng, -1.6, 1.6), 0.03, range(rng, -1.6, 1.6), 0.09, 0.02, 0.09, '#ffc2da', undefined, { sides: 4, rings: 2 });
        break;
      }
      case 'birch': {
        trunk(g, 3.0, 0.17, '#e9e6dc', far ? 4 : 6);
        if (!far) {
          for (let i = 0; i < 7; i++) g.box(range(rng, -0.06, 0.06), 0.5 + i * 0.34, 0.14 - i * 0.006, 0.13, 0.05, 0.03, '#3b3a36', { rot: range(rng, -1.2, 1.2) });
          limb(g, [0, 2.4, 0], [0.6, 3.3, 0.2], 0.07, 0.03, '#d8d4c8');
        }
        const n = from();
        if (far) lv(0, 4.0, 0, 1.45, 1.65, 1.45, '#9cc94a');
        else {
          lv(0, 3.75, 0, 1.15, 1.1, 1.15, '#8fbf42');
          lv(-0.6, 3.25, 0.25, 0.75, 0.7, 0.75, '#a5d151');
          lv(0.65, 3.55, 0.15, 0.8, 0.75, 0.8, '#9ac84a');
          lv(0.05, 4.8, -0.1, 0.75, 0.75, 0.75, '#b3dc5c');
        }
        g.gradeHeight(n, 2.6, 5.4, 0.8);
        break;
      }
    }
  };
}

const lampPole = (g: Geo): void => {
  const c = '#3f4560';
  g.cyl(0, 0, 0, 0.2, 0.16, 0.35, 8, '#343a52');
  g.cyl(0, 0.3, 0, 0.11, 0.075, 4.95, 6, c, { capBottom: false });
  limb(g, [0, 5.1, 0], [0, 5.36, 0.55], 0.075, 0.06, c);
  limb(g, [0, 5.36, 0.55], [0, 5.34, 0.95], 0.06, 0.06, c);
  g.frustum(0, 5.16, 1.08, 0.56, 0.5, 0.3, 0.3, 0.22, '#2f3450');
};

const lampBulb = (g: Geo): void => {
  g.box(0, 5.11, 1.08, 0.42, 0.06, 0.36, '#ffffff');
};

/** płaski kwadrat z pełnymi UV (plama światła, cień) */
const decal =
  (w: number, d: number, y = 0, cz = 0) =>
  (g: Geo): void => {
    g.decal(w, d, y, cz);
  };

const bin = (g: Geo): void => {
  g.cyl(0, 0, 0, 0.26, 0.31, 0.78, 8, '#2a9d8f');
  g.cyl(0, 0.62, 0, 0.318, 0.318, 0.06, 8, '#f1faee');
  g.cyl(0, 0.78, 0, 0.34, 0.34, 0.07, 8, '#1d6f66');
  g.cyl(0, 0.85, 0, 0.28, 0.1, 0.14, 8, '#227d73');
};

const hydrant = (g: Geo): void => {
  g.cyl(0, 0, 0, 0.22, 0.22, 0.08, 8, '#a4161a');
  g.cyl(0, 0.08, 0, 0.17, 0.15, 0.55, 8, '#e63946');
  g.cyl(0, 0.63, 0, 0.19, 0.19, 0.07, 8, '#a4161a');
  g.dome(0, 0.7, 0, 0.16, '#e63946', { sides: 8, rings: 3 });
  g.cylX(0, 0.45, 0, 0.09, 0.46, 8, '#c1121f');
  g.box(0, 0.86, 0, 0.07, 0.07, 0.07, '#ffd23f');
};

const bench = (g: Geo): void => {
  // wierzch siedziska na wysokości bryły kolizji – można wskoczyć i stanąć na desce
  for (let i = 0; i < 3; i++) g.box(0, 0.48, -0.17 + i * 0.18, 1.8, 0.07, 0.15, i % 2 ? '#d29446' : '#c8893b');
  for (let i = 0; i < 2; i++) g.box(0, 0.69 + i * 0.2, -0.26 - i * 0.02, 1.8, 0.14, 0.06, i % 2 ? '#c2823a' : '#b07230');
  for (const sx of [-0.78, 0.78]) {
    g.box(sx, 0, 0.17, 0.09, 0.49, 0.09, '#3d405b');
    g.box(sx, 0, -0.24, 0.09, 1.05, 0.09, '#3d405b');
    g.box(sx, 0.63, -0.02, 0.07, 0.06, 0.5, '#3d405b');
  }
};

const signPost = (g: Geo): void => {
  g.cyl(0, 0, 0, 0.09, 0.09, 0.14, 8, '#5b626b');
  g.cyl(0, 0.12, 0, 0.055, 0.055, 2.55, 6, '#8a929c', { capBottom: false });
};

const SIGN_SIZE = 0.78;
const SIGN_Y = 2.55;
const signFace = (g: Geo): void => {
  const h = SIGN_SIZE / 2;
  g.poly(
    [
      [-h, SIGN_Y - h, 0.07],
      [h, SIGN_Y - h, 0.07],
      [h, SIGN_Y + h, 0.07],
      [-h, SIGN_Y + h, 0.07],
    ],
    [1, 1, 1],
    [0, SIGN_Y, -1],
    [1, 0, 0, 0, 0, 1, 1, 1],
  );
};
/** tył znaku – ten sam kształt, jednolicie szary */
const signBack = (g: Geo): void => {
  const h = SIGN_SIZE / 2;
  g.poly(
    [
      [-h, SIGN_Y - h, 0.055],
      [h, SIGN_Y - h, 0.055],
      [h, SIGN_Y + h, 0.055],
      [-h, SIGN_Y + h, 0.055],
    ],
    [1, 1, 1],
    [0, SIGN_Y, 1],
    [1, 0, 0, 0, 0, 1, 1, 1],
  );
};

export const SIGN_KINDS: SignKind[] = ['speed30', 'crosswalk', 'parking', 'stop', 'yield', 'children', 'busstop'];

/** pełna tabela wzorców; materiały znaków powstają przy pierwszym użyciu */
export function propKinds(scene: Scene, mats: Mats): Record<string, PropKind> {
  const kinds: Record<string, PropKind> = {};
  const flat = (): Material => mats.flat;
  for (const k of TREE_KINDS) kinds['tree_' + k] = { build: tree(k, false), far: tree(k, true), material: flat, region: 125, cast: true };
  kinds.lamp = { build: lampPole, material: flat, cast: true };
  kinds.lampBulb = { build: lampBulb, material: () => mats.lampBulb, plain: true };
  kinds.lampPool = { build: decal(8.5, 8.5, 0, 1.08), material: () => mats.lampPool, plain: true, region: 250, alphaIndex: 1 };
  kinds.bin = { build: bin, material: flat, cast: true };
  kinds.hydrant = { build: hydrant, material: flat };
  kinds.bench = { build: bench, material: flat, cast: true };
  kinds.carBlob = { build: decal(2.7, 5.3, 0), material: () => mats.blobCar, plain: true, alphaIndex: 0 };
  kinds.signPost = { build: signPost, material: flat, cast: true };

  const signMats = new Map<SignKind, { face: StandardMaterial; back: StandardMaterial }>();
  const signMat = (s: SignKind) => {
    let m = signMats.get(s);
    if (!m) {
      const tex = canvasTexture(scene, 'sign_tex_' + s, 128, 128, (c) => drawRoadSign(c, s, 128), { alpha: true });
      const face = new StandardMaterial('signface_' + s, scene);
      face.diffuseTexture = tex;
      // stały dodatek światła (mnożony przez teksturę): znak czytelny w nocy, ale nie świeci
      face.emissiveColor = new Color3(0.25, 0.25, 0.25);
      face.specularColor = new Color3(0, 0, 0);
      face.transparencyMode = Material.MATERIAL_ALPHATEST;
      face.useAlphaFromDiffuseTexture = true;
      const back = new StandardMaterial('signback_' + s, scene);
      back.opacityTexture = tex;
      back.diffuseColor = new Color3(0.55, 0.58, 0.62);
      back.specularColor = new Color3(0, 0, 0);
      back.transparencyMode = Material.MATERIAL_ALPHATEST;
      signMats.set(s, (m = { face, back }));
    }
    return m;
  };
  for (const s of SIGN_KINDS) {
    kinds['sign_' + s] = { build: signFace, material: () => signMat(s).face, plain: true };
    kinds['signback_' + s] = { build: signBack, material: () => signMat(s).back, plain: true };
  }
  return kinds;
}
