/** Modele rzeczy używanych w zadaniach: paczka, skrzynia, pachołek, zabawki, znaczniki, znaki. */
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Geo, shade } from '../gfx/geo';
import type { Mats } from '../gfx/materials';
import { drawRoadSign, type SignKind } from '../gfx/roadSigns';
import type { Item } from './logic';

function mesh(scene: Scene, mats: Mats, name: string, build: (g: Geo, glow: Geo) => void): Mesh {
  const g = new Geo(),
    glow = new Geo();
  build(g, glow);
  const m = g.toMesh(name, scene, mats.flat)!;
  m.unfreezeWorldMatrix();
  m.doNotSyncBoundingInfo = false;
  const gm = glow.toMesh(name + '_glow', scene, mats.glow, { receive: false });
  if (gm) {
    gm.unfreezeWorldMatrix();
    gm.doNotSyncBoundingInfo = false;
    gm.parent = m;
  }
  return m;
}

/** karton z taśmą i naklejką */
export function parcelMesh(scene: Scene, mats: Mats): Mesh {
  return mesh(scene, mats, 'parcel', (g) => {
    g.box(0, -0.17, 0, 0.46, 0.34, 0.36, '#c98d4b', { top: '#d9a064' });
    g.box(0, -0.171, 0, 0.1, 0.342, 0.362, '#e9d8a6');
    g.box(0.12, -0.02, 0.183, 0.14, 0.09, 0.006, '#ffffff');
  });
}

/** skrzynia skarbów ze złotymi okuciami */
export function chestMesh(scene: Scene, mats: Mats): Mesh {
  return mesh(scene, mats, 'chest', (g, glow) => {
    g.box(0, 0, 0, 1.0, 0.45, 0.62, '#8d5524');
    // półokrągłe wieko (dolna połowa walca chowa się w skrzyni) i złote okucia
    g.cylX(0, 0.45, 0, 0.3, 1.0, 14, '#a0622d');
    for (const x of [-0.38, 0.38]) {
      g.box(x, -0.001, 0, 0.09, 0.47, 0.66, '#ffc300');
      g.cylX(x, 0.45, 0, 0.325, 0.09, 14, '#ffc300');
    }
    g.box(0, 0.3, 0.32, 0.18, 0.2, 0.03, '#ffc300');
    glow.box(0, 0.36, 0.34, 0.06, 0.08, 0.012, '#fff3bf');
  });
}

/** pomarańczowy pachołek */
export function coneMesh(scene: Scene, mats: Mats): Mesh {
  return mesh(scene, mats, 'cone', (g) => {
    g.box(0, 0, 0, 0.46, 0.05, 0.46, '#343a40');
    g.cyl(0, 0.05, 0, 0.17, 0.035, 0.58, 10, '#ff7b00');
    g.cyl(0, 0.24, 0, 0.128, 0.1, 0.13, 10, '#ffffff');
  });
}

const BODY: Record<string, string> = { apple: '#e63946', banana: '#ffd23f', orange: '#ff9f1c', pear: '#a7c957' };

/** zabawka lub owoc do zbierania (środek w y = 0) */
export function itemMesh(scene: Scene, mats: Mats, it: Item): Mesh {
  const col = it.color?.hex ?? BODY[it.thing.shape] ?? '#e63946';
  return mesh(scene, mats, 'item_' + it.thing.shape, (g, glow) => {
    switch (it.thing.shape) {
      case 'ball':
        g.blob(0, 0, 0, 0.32, 0.32, 0.32, col, undefined, { sides: 10, rings: 8, jitter: 0 });
        g.blob(0, 0, 0, 0.325, 0.07, 0.325, '#ffffff', undefined, { sides: 10, rings: 4, jitter: 0 });
        break;
      case 'box':
        g.box(0, -0.25, 0, 0.5, 0.46, 0.5, col, { top: shade(col, 1.15) });
        g.box(0, -0.251, 0, 0.11, 0.464, 0.51, '#ffffff');
        g.box(0, -0.251, 0, 0.51, 0.464, 0.11, '#ffffff');
        break;
      case 'star': {
        const c = Number.parseInt(col.slice(1), 16);
        const rgb: [number, number, number] = [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
        const pts: [number, number][] = [];
        for (let i = 0; i < 10; i++) {
          const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
          const r = i % 2 ? 0.19 : 0.46;
          pts.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        for (const z of [-0.09, 0.09])
          for (let i = 0; i < 10; i++) {
            const p = pts[i],
              q = pts[(i + 1) % 10];
            g.poly([[0, 0, z * 1.8], [p[0], p[1], z], [q[0], q[1], z]], rgb, [0, 0, 0]);
          }
        for (let i = 0; i < 10; i++) {
          const p = pts[i],
            q = pts[(i + 1) % 10];
          g.poly([[p[0], p[1], -0.09], [q[0], q[1], -0.09], [q[0], q[1], 0.09], [p[0], p[1], 0.09]], rgb, [0, 0, 0]);
        }
        break;
      }
      case 'balloon':
        g.blob(0, 0.3, 0, 0.3, 0.37, 0.3, col, undefined, { sides: 10, rings: 8, jitter: 0 });
        g.frustum(0, -0.12, 0, 0.12, 0.12, 0.02, 0.02, 0.07, col);
        g.box(0, -0.45, 0, 0.014, 0.34, 0.014, '#495057');
        glow.blob(-0.11, 0.42, 0.25, 0.05, 0.08, 0.02, '#ffffff', undefined, { sides: 6, rings: 3, jitter: 0 });
        break;
      case 'apple':
        g.blob(0, 0, 0, 0.3, 0.27, 0.3, col, undefined, { sides: 10, rings: 7, jitter: 0 });
        g.box(0, 0.23, 0, 0.04, 0.14, 0.04, '#6b3f1d');
        g.box(0.08, 0.3, 0, 0.14, 0.03, 0.08, '#2f9e44');
        break;
      case 'banana':
        for (let i = -3; i <= 3; i++) {
          const k = i / 3;
          g.blob(k * 0.34, k * k * 0.16 - 0.04, 0, 0.11, 0.09 - Math.abs(k) * 0.02, 0.09, col, undefined, { sides: 6, rings: 4, jitter: 0 });
        }
        g.box(0.38, 0.11, 0, 0.05, 0.07, 0.04, '#6b3f1d');
        break;
      case 'orange':
        g.blob(0, 0, 0, 0.29, 0.29, 0.29, col, undefined, { sides: 10, rings: 8, jitter: 0 });
        g.box(0, 0.27, 0, 0.05, 0.05, 0.05, '#386641');
        g.box(0.08, 0.3, 0, 0.13, 0.025, 0.08, '#2f9e44');
        break;
      case 'pear':
        g.blob(0, -0.05, 0, 0.27, 0.24, 0.27, col, undefined, { sides: 10, rings: 7, jitter: 0 });
        g.blob(0, 0.2, 0, 0.16, 0.18, 0.16, col, undefined, { sides: 10, rings: 6, jitter: 0 });
        g.box(0, 0.36, 0, 0.035, 0.12, 0.035, '#6b3f1d');
        break;
    }
  });
}

function emissive(scene: Scene, name: string, hex: string, alpha = 1): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.disableLighting = true;
  m.emissiveColor = Color3.FromHexString(hex);
  m.alpha = alpha;
  m.backFaceCulling = false;
  m.fogEnabled = false;
  return m;
}

/** pierścień na ziemi – punkt kontrolny albo miejsce, do którego trzeba dojechać */
export function ringMesh(scene: Scene, name: string, color: string, diameter: number): Mesh {
  const r = MeshBuilder.CreateTorus(name, { diameter, thickness: 0.3, tessellation: 32 }, scene);
  r.material = emissive(scene, name + '_m', color);
  r.isPickable = false;
  r.position.y = 0.3;
  return r;
}

export interface BayMarker {
  root: Mesh;
  setGood(good: boolean): void;
  dispose(): void;
}

/** świecący prostokąt miejsca parkingowego: żółty, a po dobrym ustawieniu zielony */
export function bayMarker(scene: Scene, w: number, l: number): BayMarker {
  const fill = MeshBuilder.CreateGround('bay_fill', { width: w - 0.3, height: l - 0.3 }, scene);
  const yellow = emissive(scene, 'bay_y', '#ffd23f', 0.32),
    green = emissive(scene, 'bay_g', '#2bd66a', 0.45);
  fill.material = yellow;
  fill.isPickable = false;
  const g = new Geo();
  for (const sx of [-1, 1]) g.box((sx * w) / 2, 0, 0, 0.14, 0.05, l, '#ffd23f');
  for (const sz of [-1, 1]) g.box(0, 0, (sz * l) / 2, w, 0.05, 0.14, '#ffd23f');
  // strzałka: w którą stronę jest alejka
  g.box(0, 0, l / 2 + 0.55, 0.18, 0.05, 0.55, '#ffffff');
  for (const sx of [-1, 1]) g.box(sx * 0.17, 0, l / 2 + 0.95, 0.18, 0.05, 0.42, '#ffffff', { rot: -sx * 0.7 });
  const edge = g.toMesh('bay_edge', scene, emissive(scene, 'bay_e', '#ffffff'), { receive: false })!;
  edge.useVertexColors = true;
  edge.parent = fill;
  edge.unfreezeWorldMatrix();
  edge.doNotSyncBoundingInfo = false;
  fill.position.y = 0.19;
  return {
    root: fill,
    setGood(good: boolean) {
      fill.material = good ? green : yellow;
    },
    dispose() {
      edge.dispose();
      fill.dispose(false, true);
      green.dispose();
      yellow.dispose();
    },
  };
}

/** znak drogowy na słupku – stoi tylko w czasie zadania (obrazek jak w mieście) */
export function signPost(scene: Scene, mats: Mats, kind: SignKind): Mesh {
  const post = mesh(scene, mats, 'task_sign', (g) => g.box(0, 0, 0, 0.14, 2.4, 0.14, '#8d99ae'));
  const tex = new DynamicTexture('task_sign_' + kind, { width: 128, height: 128 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 128, 128);
  drawRoadSign(ctx, kind, 128);
  tex.hasAlpha = true;
  tex.update();
  const m = new StandardMaterial('task_sign_m_' + kind, scene);
  m.diffuseTexture = tex;
  m.emissiveTexture = tex;
  m.opacityTexture = tex;
  m.disableLighting = true;
  m.backFaceCulling = false;
  const face = MeshBuilder.CreatePlane('task_sign_face', { size: 1.5 }, scene);
  face.material = m;
  face.billboardMode = Mesh.BILLBOARDMODE_Y;
  face.parent = post;
  face.position.y = 2.9;
  face.isPickable = false;
  post.onDisposeObservable.addOnce(() => {
    m.dispose(true, true);
  });
  return post;
}
