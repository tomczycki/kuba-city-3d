import { Mesh, Scene, TransformNode } from '@babylonjs/core';
import { Geo } from '../gfx/geo';
import type { Mats } from '../gfx/materials';

export interface CharStyle {
  shirt: string;
  pants: string;
  skin: string;
  hair: string;
  cap?: string;
  shoes?: string;
}

export interface CharModel {
  root: TransformNode;
  body: TransformNode;
  armL: TransformNode;
  armR: TransformNode;
  legL: TransformNode;
  legR: TransformNode;
}

function part(scene: Scene, mats: Mats, name: string, build: (g: Geo) => void, parent: TransformNode, y: number, x = 0): { node: TransformNode; mesh: Mesh } {
  const g = new Geo();
  build(g);
  const node = new TransformNode(name, scene);
  node.parent = parent;
  node.position.set(x, y, 0);
  const mesh = g.toMesh(name + '_m', scene, mats.flat)!;
  mesh.unfreezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = false;
  mesh.parent = node;
  return { node, mesh };
}

/** Postać low-poly (dziecko): ruchome ręce i nogi. Wysokość ≈ 1.45 m, początek w stopach. */
export function buildCharacter(scene: Scene, mats: Mats, st: CharStyle, name = 'kid'): CharModel {
  const root = new TransformNode(name, scene);
  const body = new TransformNode(name + '_body', scene);
  body.parent = root;
  const shoes = st.shoes ?? '#ffffff';
  // tułów + głowa (jedna siatka)
  const torso = new Geo();
  torso.box(0, 0.62, 0, 0.5, 0.52, 0.28, st.shirt);
  torso.box(0, 0.58, 0, 0.52, 0.12, 0.3, st.pants);
  torso.box(0, 1.12, 0, 0.2, 0.08, 0.2, st.skin);
  torso.box(0, 1.18, 0, 0.42, 0.4, 0.4, st.skin);
  // twarz
  torso.box(-0.1, 1.33, 0.205, 0.06, 0.08, 0.02, '#1b1b1b');
  torso.box(0.1, 1.33, 0.205, 0.06, 0.08, 0.02, '#1b1b1b');
  torso.box(0, 1.24, 0.205, 0.12, 0.03, 0.02, '#c1121f');
  // włosy / czapka
  torso.box(0, 1.48, -0.02, 0.46, 0.14, 0.44, st.hair);
  torso.box(0, 1.36, -0.2, 0.44, 0.22, 0.06, st.hair);
  if (st.cap) {
    torso.box(0, 1.52, 0, 0.46, 0.14, 0.46, st.cap);
    torso.box(0, 1.5, 0.3, 0.4, 0.04, 0.26, st.cap);
  }
  const tm = torso.toMesh(name + '_torso', scene, mats.flat)!;
  tm.unfreezeWorldMatrix();
  tm.doNotSyncBoundingInfo = false;
  tm.parent = body;

  const mk = (n: string, x: number, y: number, build: (g: Geo) => void) => part(scene, mats, name + n, build, body, y, x).node;
  const armL = mk('_aL', -0.33, 1.05, (g) => {
    g.box(0, -0.5, 0, 0.14, 0.5, 0.16, st.shirt);
    g.box(0, -0.62, 0, 0.14, 0.14, 0.16, st.skin);
  });
  const armR = mk('_aR', 0.33, 1.05, (g) => {
    g.box(0, -0.5, 0, 0.14, 0.5, 0.16, st.shirt);
    g.box(0, -0.62, 0, 0.14, 0.14, 0.16, st.skin);
  });
  const legL = mk('_lL', -0.13, 0.58, (g) => {
    g.box(0, -0.58, 0, 0.2, 0.46, 0.22, st.pants);
    g.box(0, -0.58, 0.04, 0.22, 0.12, 0.32, shoes);
  });
  const legR = mk('_lR', 0.13, 0.58, (g) => {
    g.box(0, -0.58, 0, 0.2, 0.46, 0.22, st.pants);
    g.box(0, -0.58, 0.04, 0.22, 0.12, 0.32, shoes);
  });
  root.scaling.setAll(0.88);
  return { root, body, armL, armR, legL, legR };
}

/** animacja chodu: phase rośnie z odległością, amount 0..1 */
export function animateWalk(m: CharModel, phase: number, amount: number, run: boolean): void {
  const amp = (run ? 0.95 : 0.65) * amount;
  const s = Math.sin(phase);
  m.legL.rotation.x = s * amp;
  m.legR.rotation.x = -s * amp;
  m.armL.rotation.x = -s * amp * 0.9;
  m.armR.rotation.x = s * amp * 0.9;
  m.body.position.y = Math.abs(Math.cos(phase)) * 0.05 * amount;
  m.body.rotation.x = run ? 0.12 * amount : 0;
}
