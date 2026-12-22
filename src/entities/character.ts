import { Mesh, Scene, TransformNode } from '@babylonjs/core';
import { Geo, shade } from '../gfx/geo';
import type { Mats } from '../gfx/materials';

export interface CharStyle {
  shirt: string;
  pants: string;
  skin: string;
  hair: string;
  /** brak czapki, gdy puste */
  cap?: string;
  shoes?: string;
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
  if (st.cap) {
    g.box(0, 0.35, 0, 0.47, 0.13, 0.47, st.cap);
    g.box(0, 0.48, -0.02, 0.3, 0.04, 0.3, st.cap);
    g.box(0, 0.35, 0.3, 0.4, 0.035, 0.24, shade(st.cap, 0.85));
    g.box(0, 0.39, 0.237, 0.1, 0.07, 0.01, '#ffffff');
  } else {
    // grzywka
    g.box(0.05, 0.36, 0.17, 0.3, 0.09, 0.1, st.hair);
    g.box(-0.12, 0.44, 0.02, 0.18, 0.06, 0.2, st.hair);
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
