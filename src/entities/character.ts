import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Geo, hex, shade } from '../gfx/geo';
import type { Mats } from '../gfx/materials';

export interface CharStyle {
  shirt: string;
  pants: string;
  skin: string;
  hair: string;
  /** brak czapki, gdy puste */
  cap?: string;
  shoes?: string;
  /** dodatki ze sklepu (config/shop.ts) */
  pattern?: string;
  head?: string;
  back?: string;
}

export interface CharModel {
  root: TransformNode;
  body: TransformNode;
  head: TransformNode;
  armL: TransformNode;
  armR: TransformNode;
  legL: TransformNode;
  legR: TransformNode;
  /** łokcie i kolana (u postaci bez stawów to puste węzły – obracanie nic nie zmienia) */
  elbowL: TransformNode;
  elbowR: TransformNode;
  kneeL: TransformNode;
  kneeR: TransformNode;
}

/** Siatka przypięta do nowego węzła (ruchoma część). */
function part(scene: Scene, mats: Mats, name: string, build: ((g: Geo) => void) | null, parent: TransformNode, x: number, y: number, z = 0): TransformNode {
  const node = new TransformNode(name, scene);
  node.parent = parent;
  node.position.set(x, y, z);
  if (build) {
    const g = new Geo();
    build(g);
    const mesh = g.toMesh(name + '_m', scene, mats.flat)!;
    mesh.unfreezeWorldMatrix();
    mesh.doNotSyncBoundingInfo = false;
    mesh.parent = node;
  }
  return node;
}

function headGeo(g: Geo, st: CharStyle): void {
  g.box(0, 0, 0, 0.42, 0.4, 0.4, st.skin);
  // uszy
  for (const sx of [-0.23, 0.23]) g.box(sx, 0.13, 0, 0.05, 0.1, 0.08, shade(st.skin, 0.93));
  // oczy z błyskiem, brwi, nos, uśmiech
  for (const sx of [-0.1, 0.1]) {
    g.box(sx, 0.17, 0.2, 0.09, 0.09, 0.02, '#ffffff');
    g.box(sx, 0.17, 0.213, 0.05, 0.065, 0.01, '#1b1b1b');
    g.box(sx + 0.012, 0.205, 0.22, 0.015, 0.015, 0.005, '#ffffff');
    g.box(sx, 0.275, 0.205, 0.1, 0.028, 0.015, shade(st.hair, 0.9));
  }
  g.box(0, 0.11, 0.212, 0.055, 0.05, 0.03, shade(st.skin, 0.9));
  g.box(0, 0.045, 0.205, 0.11, 0.028, 0.012, '#c1121f');
  for (const sx of [-0.065, 0.065]) g.box(sx, 0.06, 0.205, 0.025, 0.025, 0.012, '#c1121f');
  // włosy: góra, tył i boki
  g.box(0, 0.33, -0.02, 0.45, 0.11, 0.43, st.hair);
  g.box(0, 0.17, -0.205, 0.44, 0.2, 0.05, st.hair);
  for (const sx of [-0.212, 0.212]) g.box(sx, 0.22, -0.08, 0.03, 0.14, 0.24, st.hair);
  accessoryGeo(g, st);
  if (st.cap && st.head !== 'helmet') {
    g.box(0, 0.35, 0, 0.47, 0.13, 0.47, st.cap);
    g.box(0, 0.48, -0.02, 0.3, 0.04, 0.3, st.cap);
    g.box(0, 0.35, 0.3, 0.4, 0.035, 0.24, shade(st.cap, 0.85));
    g.box(0, 0.39, 0.237, 0.1, 0.07, 0.01, '#ffffff');
  } else if (st.head !== 'helmet') {
    // grzywka
    g.box(0.05, 0.36, 0.17, 0.3, 0.09, 0.1, st.hair);
    g.box(-0.12, 0.44, 0.02, 0.18, 0.06, 0.2, st.hair);
  }
}

/** dodatki na głowie (okulary, słuchawki, kask…) */
function accessoryGeo(g: Geo, st: CharStyle): void {
  const top = st.cap ? 0.52 : 0.44;
  switch (st.head) {
    case 'glasses':
      for (const sx of [-0.1, 0.1]) {
        g.box(sx, 0.245, 0.232, 0.14, 0.022, 0.014, '#1d3557');
        g.box(sx, 0.135, 0.232, 0.14, 0.022, 0.014, '#1d3557');
        for (const dx of [-0.07, 0.07]) g.box(sx + dx, 0.135, 0.232, 0.022, 0.132, 0.014, '#1d3557');
      }
      g.box(0, 0.19, 0.232, 0.07, 0.022, 0.014, '#1d3557');
      for (const sx of [-0.225, 0.225]) g.box(sx, 0.2, 0.08, 0.016, 0.025, 0.31, '#1d3557');
      break;
    case 'sunglasses':
      for (const sx of [-0.105, 0.105]) {
        g.box(sx, 0.14, 0.232, 0.15, 0.11, 0.018, '#14161f');
        g.box(sx - 0.03, 0.21, 0.243, 0.04, 0.018, 0.004, '#9ad7f2');
      }
      g.box(0, 0.225, 0.232, 0.07, 0.022, 0.016, '#14161f');
      for (const sx of [-0.225, 0.225]) g.box(sx, 0.2, 0.08, 0.018, 0.03, 0.31, '#14161f');
      break;
    case 'headphones':
      for (const sx of [-0.265, 0.265]) {
        g.box(sx, 0.06, 0, 0.08, 0.2, 0.18, '#e63946');
        g.box(sx + Math.sign(sx) * 0.045, 0.1, 0, 0.02, 0.12, 0.11, '#22232b');
        g.box(sx, 0.26, 0, 0.05, top - 0.24, 0.07, '#22232b');
      }
      g.box(0, top + 0.01, 0, 0.56, 0.05, 0.08, '#22232b');
      break;
    case 'helmet':
      g.box(0, 0.3, -0.01, 0.51, 0.15, 0.51, '#ffbe0b');
      g.box(0, 0.45, -0.01, 0.43, 0.08, 0.43, '#ffbe0b');
      g.box(0, 0.53, -0.01, 0.27, 0.035, 0.3, '#ffbe0b');
      g.box(0, 0.452, -0.01, 0.09, 0.122, 0.44, '#e63946');
      g.box(0, 0.3, 0.265, 0.45, 0.04, 0.07, '#d99a00');
      break;
    case 'crown': {
      g.box(0, top - 0.02, 0, 0.36, 0.08, 0.36, '#ffc300');
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const x = Math.sin(a) * 0.16,
          z = Math.cos(a) * 0.16;
        g.frustum(x, top + 0.06, z, 0.07, 0.07, 0.01, 0.01, i % 2 ? 0.08 : 0.13, '#ffd60a');
      }
      g.box(0, top, 0.182, 0.07, 0.05, 0.012, '#e63946');
      for (const x of [-0.11, 0.11]) g.box(x, top, 0.182, 0.035, 0.035, 0.012, '#4cc9f0');
      break;
    }
    case 'bow':
      for (const sx of [-1, 1]) g.frustum(0.12 + sx * 0.09, top - 0.02, 0.1, 0.06, 0.09, 0.11, 0.09, 0.12, '#ff70a6', { tox: sx * 0.015 });
      g.box(0.12, top - 0.01, 0.1, 0.06, 0.09, 0.1, '#e5446d');
      break;
  }
}

/** wzór na koszulce (z przodu, a paski także z tyłu) */
function patternGeo(g: Geo, st: CharStyle): void {
  const zf = 0.147;
  switch (st.pattern) {
    case 'stripes':
      ['#e63946', '#ffd23f', '#06d6a0', '#4361ee'].forEach((c, i) => {
        for (const z of [zf, -zf]) g.box(0, 0.72 + i * 0.085, z, 0.49, 0.055, 0.006, c);
      });
      break;
    case 'star': {
      const pts: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
        const r = i % 2 ? 0.052 : 0.13;
        pts.push([Math.cos(a) * r, 0.94 + Math.sin(a) * r]);
      }
      const c = hex('#ffd60a');
      for (let i = 0; i < 10; i++) {
        const p = pts[i],
          q = pts[(i + 1) % 10];
        g.poly([[0, 0.94, zf + 0.002], [p[0], p[1], zf + 0.002], [q[0], q[1], zf + 0.002]], c, [0, 0.94, 0]);
      }
      break;
    }
    case 'heart':
      for (const sx of [-0.045, 0.045]) g.box(sx, 0.93, zf, 0.09, 0.08, 0.006, '#e5383b');
      g.poly([[-0.09, 0.93, zf], [0.09, 0.93, zf], [0, 0.82, zf]], hex('#e5383b'), [0, 0.9, 0]);
      break;
    case 'ten':
      g.box(-0.09, 0.85, zf, 0.045, 0.2, 0.006, '#ffffff');
      g.box(-0.11, 1.015, zf, 0.04, 0.035, 0.006, '#ffffff');
      for (const x of [0.02, 0.11]) g.box(x, 0.85, zf, 0.04, 0.2, 0.006, '#ffffff');
      for (const y of [0.85, 1.015]) g.box(0.065, y, zf, 0.13, 0.035, 0.006, '#ffffff');
      break;
    case 'dino': {
      const c = '#70e000';
      g.box(-0.02, 0.84, zf, 0.16, 0.1, 0.006, c); // tułów
      g.box(0.07, 0.9, zf + 0.001, 0.07, 0.1, 0.006, c); // szyja
      g.box(0.1, 0.97, zf + 0.002, 0.11, 0.06, 0.006, c); // głowa
      g.box(0.12, 0.995, zf + 0.006, 0.016, 0.016, 0.004, '#1b1b1b');
      for (const x of [-0.06, 0.04]) g.box(x, 0.79, zf, 0.035, 0.06, 0.006, c); // nogi
      g.poly([[-0.1, 0.93, zf], [-0.1, 0.84, zf], [-0.2, 0.83, zf]], hex(c), [-0.1, 0.86, 0]); // ogon
      for (const x of [-0.07, -0.02, 0.03]) g.poly([[x - 0.022, 0.94, zf], [x + 0.022, 0.94, zf], [x, 0.975, zf]], hex('#ff9f1c'), [x, 0.95, 0]);
      break;
    }
  }
}

/** dodatki na plecach (plecak, peleryna, skrzydełka) */
function backGeo(g: Geo, st: CharStyle): void {
  switch (st.back) {
    case 'backpack':
      g.box(0, 0.66, -0.235, 0.4, 0.42, 0.18, '#e63946');
      g.box(0, 0.7, -0.335, 0.28, 0.18, 0.04, '#c1121f');
      g.box(0, 1.08, -0.21, 0.3, 0.04, 0.14, '#c1121f');
      for (const sx of [-0.15, 0.15]) {
        g.box(sx, 0.8, 0.146, 0.055, 0.34, 0.012, '#c1121f');
        g.box(sx, 1.132, 0, 0.055, 0.015, 0.3, '#c1121f');
      }
      break;
    case 'cape': {
      const top = 1.12,
        bot = 0.36;
      g.hexa(
        [
          [-0.31, bot, -0.34], [0.31, bot, -0.34], [0.31, bot, -0.31], [-0.31, bot, -0.31],
          [-0.24, top, -0.17], [0.24, top, -0.17], [0.24, top, -0.145], [-0.24, top, -0.145],
        ],
        '#d00000',
      );
      g.box(0, 1.08, 0, 0.53, 0.045, 0.3, '#ffba08');
      break;
    }
    case 'wings':
      for (const sx of [-1, 1]) {
        const c = hex('#ff70a6'),
          c2 = hex('#70d6ff');
        g.poly([[sx * 0.04, 0.95, -0.15], [sx * 0.36, 1.3, -0.3], [sx * 0.46, 1.02, -0.3]], c, [0, 1, 1]);
        g.poly([[sx * 0.04, 0.95, -0.151], [sx * 0.36, 1.3, -0.301], [sx * 0.46, 1.02, -0.301]], c, [0, 1, -1]);
        g.poly([[sx * 0.04, 0.9, -0.15], [sx * 0.4, 0.86, -0.3], [sx * 0.26, 0.64, -0.26]], c2, [0, 0.8, 1]);
        g.poly([[sx * 0.04, 0.9, -0.151], [sx * 0.4, 0.86, -0.301], [sx * 0.26, 0.64, -0.261]], c2, [0, 0.8, -1]);
      }
      break;
  }
}

function torsoGeo(g: Geo, st: CharStyle): void {
  g.box(0, 0.62, 0, 0.5, 0.52, 0.28, st.shirt);
  // pasek na koszulce i kołnierzyk
  g.box(0, 0.86, 0.005, 0.512, 0.07, 0.285, shade(st.shirt, 1.18));
  g.box(0, 1.11, 0.02, 0.24, 0.045, 0.24, shade(st.shirt, 0.82));
  // spodenki z paskiem
  g.box(0, 0.56, 0, 0.52, 0.13, 0.3, st.pants);
  g.box(0, 0.68, 0, 0.525, 0.035, 0.305, shade(st.pants, 0.7));
  g.box(0, 1.12, 0, 0.2, 0.08, 0.2, st.skin);
  patternGeo(g, st);
  backGeo(g, st);
}

/** pełna ręka (postać bez stawów) */
const armFull = (st: CharStyle) => (g: Geo) => {
  g.box(0, -0.5, 0, 0.14, 0.5, 0.16, st.shirt);
  g.box(0, -0.62, 0, 0.14, 0.14, 0.16, st.skin);
};
const upperArm = (st: CharStyle) => (g: Geo) => {
  g.box(0, -0.27, 0, 0.145, 0.31, 0.165, st.shirt);
  g.box(0, -0.27, 0, 0.155, 0.04, 0.175, shade(st.shirt, 0.82));
};
const forearm = (st: CharStyle) => (g: Geo) => {
  g.box(0, -0.25, 0, 0.12, 0.27, 0.135, st.skin);
  g.box(0, -0.36, 0, 0.135, 0.12, 0.15, shade(st.skin, 0.96));
};
const legFull = (st: CharStyle, shoes: string) => (g: Geo) => {
  g.box(0, -0.58, 0, 0.2, 0.46, 0.22, st.pants);
  g.box(0, -0.58, 0.04, 0.22, 0.12, 0.32, shoes);
};
const thigh = (st: CharStyle) => (g: Geo) => {
  g.box(0, -0.31, 0, 0.2, 0.31, 0.22, st.pants);
};
const shin = (st: CharStyle, shoes: string) => (g: Geo) => {
  g.box(0, -0.2, 0, 0.19, 0.21, 0.21, st.pants);
  g.box(0, -0.215, 0, 0.2, 0.03, 0.22, shade(st.pants, 0.8));
  g.box(0, -0.25, 0, 0.17, 0.06, 0.19, st.skin);
  g.box(0, -0.27, 0.045, 0.22, 0.11, 0.33, shoes);
  g.box(0, -0.275, 0.045, 0.23, 0.035, 0.345, '#3a3a46');
  g.box(0, -0.17, 0.1, 0.12, 0.012, 0.14, shade(shoes, 1.25));
};

/**
 * Części przechodnia do rysowania instancjami: tułów z głową, ręka i noga (bez stawów).
 * Ręka obraca się w barku (±0,33; 1,05), noga w biodrze (±0,13; 0,58).
 */
export function pedestrianGeo(st: CharStyle): { body: Geo; arm: Geo; leg: Geo } {
  const body = new Geo();
  torsoGeo(body, st);
  body.pushT(0, 1.18, 0);
  headGeo(body, st);
  body.popT();
  const arm = new Geo();
  armFull(st)(arm);
  const leg = new Geo();
  legFull(st, st.shoes ?? '#ffffff')(leg);
  return { body, arm, leg };
}

/**
 * Stojąca postać (nauczyciele, zleceniodawcy zadań): tułów, głowa i nogi w jednej siatce,
 * ruszają się tylko ręce – trzy rysowania zamiast sześciu.
 */
export function buildStander(scene: Scene, mats: Mats, st: CharStyle, name: string): { root: TransformNode; body: TransformNode; armL: TransformNode; armR: TransformNode } {
  const root = new TransformNode(name, scene);
  const body = new TransformNode(name + '_body', scene);
  body.parent = root;
  const g = new Geo();
  torsoGeo(g, st);
  g.pushT(0, 1.18, 0);
  headGeo(g, st);
  g.popT();
  for (const x of [-0.13, 0.13]) {
    g.pushT(x, 0.58, 0);
    legFull(st, st.shoes ?? '#ffffff')(g);
    g.popT();
  }
  const m = g.toMesh(name + '_mesh', scene, mats.flat)!;
  m.unfreezeWorldMatrix();
  m.doNotSyncBoundingInfo = false;
  m.parent = body;
  const armL = part(scene, mats, name + '_aL', armFull(st), body, -0.33, 1.05);
  const armR = part(scene, mats, name + '_aR', armFull(st), body, 0.33, 1.05);
  root.scaling.setAll(0.88);
  return { root, body, armL, armR };
}

/**
 * Postać low-poly (dziecko): ruchome ręce, nogi i głowa. Wysokość ≈ 1.45 m, początek w stopach.
 * `joints` – dodatkowo łokcie i kolana (gracz; NPC bez nich, żeby nie mnożyć rysowań).
 */
export function buildCharacter(scene: Scene, mats: Mats, st: CharStyle, name = 'kid', joints = false): CharModel {
  const root = new TransformNode(name, scene);
  const body = new TransformNode(name + '_body', scene);
  body.parent = root;
  const shoes = st.shoes ?? '#ffffff';
  const torso = new Geo();
  torsoGeo(torso, st);
  const tm: Mesh = torso.toMesh(name + '_torso', scene, mats.flat)!;
  tm.unfreezeWorldMatrix();
  tm.doNotSyncBoundingInfo = false;
  tm.parent = body;
  const head = part(scene, mats, name + '_head', (g) => headGeo(g, st), body, 0, 1.18);

  const limbs = (side: 'L' | 'R', x: number) => {
    const arm = part(scene, mats, `${name}_a${side}`, joints ? upperArm(st) : armFull(st), body, x * 0.33, 1.05);
    const elbow = part(scene, mats, `${name}_e${side}`, joints ? forearm(st) : null, arm, 0, -0.27);
    const leg = part(scene, mats, `${name}_l${side}`, joints ? thigh(st) : legFull(st, shoes), body, x * 0.13, 0.58);
    const knee = part(scene, mats, `${name}_k${side}`, joints ? shin(st, shoes) : null, leg, 0, -0.305);
    return { arm, elbow, leg, knee };
  };
  const l = limbs('L', -1),
    r = limbs('R', 1);
  root.scaling.setAll(0.88);
  return { root, body, head, armL: l.arm, armR: r.arm, legL: l.leg, legR: r.leg, elbowL: l.elbow, elbowR: r.elbow, kneeL: l.knee, kneeR: r.knee };
}

/** ułożenie ciała – kąty w radianach (ujemne = do przodu dla rąk i nóg) */
export interface Pose {
  bodyY: number;
  bodyX: number;
  headX: number;
  headY: number;
  armLX: number;
  armRX: number;
  armLZ: number;
  armRZ: number;
  elbowL: number;
  elbowR: number;
  legL: number;
  legR: number;
  kneeL: number;
  kneeR: number;
}

export const emptyPose = (): Pose => ({ bodyY: 0, bodyX: 0, headX: 0, headY: 0, armLX: 0, armRX: 0, armLZ: 0, armRZ: 0, elbowL: -0.12, elbowR: -0.12, legL: 0, legR: 0, kneeL: 0, kneeR: 0 });

/** chód i bieg: kolano zgina się, gdy noga idzie do przodu; phase rośnie z odległością, amount 0..1 */
export function walkPose(phase: number, amount: number, run: boolean): Pose {
  const p = emptyPose();
  const s = Math.sin(phase),
    c = Math.cos(phase);
  const a = (run ? 0.85 : 0.55) * amount;
  const k = (run ? 1.5 : 0.85) * amount;
  p.legL = s * a;
  p.legR = -s * a;
  p.kneeL = Math.max(0, -c) * k;
  p.kneeR = Math.max(0, c) * k;
  p.armLX = -s * a * 0.95;
  p.armRX = s * a * 0.95;
  const bend = run ? -1.35 * amount - 0.1 : -0.12 - 0.25 * amount;
  p.elbowL = bend - Math.max(0, -p.armLX) * 0.3;
  p.elbowR = bend - Math.max(0, -p.armRX) * 0.3;
  p.bodyY = Math.abs(c) * 0.05 * amount;
  p.bodyX = (run ? 0.14 : 0.03) * amount;
  return p;
}

/** płynne przejście między ułożeniami (t = 0 → a, 1 → b) */
export function mixPose(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  const out = { ...a };
  for (const k of Object.keys(out) as (keyof Pose)[]) out[k] = a[k] + (b[k] - a[k]) * Math.min(1, t);
  return out;
}

export function applyPose(m: CharModel, p: Pose): void {
  m.body.position.y = p.bodyY;
  m.body.rotation.x = p.bodyX;
  m.head.rotation.x = p.headX;
  m.head.rotation.y = p.headY;
  m.armL.rotation.x = p.armLX;
  m.armR.rotation.x = p.armRX;
  m.armL.rotation.z = p.armLZ;
  m.armR.rotation.z = p.armRZ;
  m.elbowL.rotation.x = p.elbowL;
  m.elbowR.rotation.x = p.elbowR;
  m.legL.rotation.x = p.legL;
  m.legR.rotation.x = p.legR;
  m.kneeL.rotation.x = p.kneeL;
  m.kneeR.rotation.x = p.kneeR;
}
