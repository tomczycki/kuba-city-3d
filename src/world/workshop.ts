import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { buildCharacter, type CharModel } from '../entities/character';
import { Geo } from '../gfx/geo';
import type { Mats } from '../gfx/materials';
import type { City } from './city';
import type { Physics } from '../physics/physics';
import type { Collider } from '@dimforge/rapier3d-compat';

/** Warsztat KUBA GARAGE: ruchoma brama, mechanik, stanowisko obsługi, strefa wjazdu. Sam budynek buduje buildingBuilder. */
export class WorkshopSite {
  readonly ok: boolean;
  x = 0;
  z = 0;
  rot = 0;
  w = 30;
  d = 24;
  /** środek stanowiska (świat) */
  bay = { x: 0, z: 0, rot: 0 };
  /** punkt przed bramą (cel GPS) */
  door = { x: 0, z: 0 };
  mechanic: { x: number; z: number; model: CharModel } | null = null;
  private gate: TransformNode | null = null;
  private gateOpen = 0;
  private work = 0;
  private gateCol: Collider | null = null;
  private gateSolid = true;

  constructor(private scene: Scene, mats: Mats, city: City, phys: Physics) {
    const p = city.anchor('workshop');
    this.ok = !!p;
    if (!p) return;
    this.x = p.x;
    this.z = p.z;
    this.rot = p.rot;
    this.w = p.def.w;
    this.d = p.def.d;
    this.bay = { x: p.slots[0].x, z: p.slots[0].z, rot: p.rot };
    this.door = p.door;
    const c = Math.cos(p.rot),
      s = Math.sin(p.rot);
    const wp = (lx: number, lz: number) => ({ x: p.x + c * lx + s * lz, z: p.z - s * lx + c * lz });

    // brama: roleta z pasami, rozsuwana w górę
    const g = new Geo();
    for (let i = 0; i < 7; i++) g.box(0, i * 0.62, 0, 9.8, 0.58, 0.22, i % 2 ? '#fff3e0' : '#ffb703');
    const gm = g.toMesh('ws_gate', scene, mats.flat)!;
    gm.unfreezeWorldMatrix();
    gm.doNotSyncBoundingInfo = false;
    this.gate = new TransformNode('ws_gate_node', scene);
    const gp = wp(0, p.def.d / 2 - 0.35);
    this.gate.position.set(gp.x, 0.12, gp.z);
    this.gate.rotation.y = p.rot;
    gm.parent = this.gate;
    // kolizja zamkniętej bramy (wyłączana, gdy brama jest otwarta)
    this.gateCol = phys.staticBox(gp.x, gp.z, 10, 0.5, 4.4, p.rot, false, false);

    // mechanik
    const m = buildCharacter(scene, mats, { shirt: '#1d78c1', pants: '#1d78c1', skin: '#f2c19b', hair: '#3b2a1a', cap: '#ff7b00', shoes: '#222' }, 'mechanic');
    const mp = wp(6.2, -4.5);
    m.root.position.set(mp.x, 0.12, mp.z);
    m.root.rotation.y = p.rot + Math.PI * 0.55;
    this.mechanic = { x: mp.x, z: mp.z, model: m };
  }

  /** czy punkt jest w hali (strefa obsługi) */
  inside(x: number, z: number, margin = 0): boolean {
    if (!this.ok) return false;
    const c = Math.cos(this.rot),
      s = Math.sin(this.rot);
    const dx = x - this.x,
      dz = z - this.z;
    const lx = c * dx - s * dz,
      lz = s * dx + c * dz;
    return Math.abs(lx) < this.w / 2 - 1 + margin && lz > -this.d / 2 && lz < this.d / 2 - 0.5 + margin;
  }

  /** zaczyna/kończy animację naprawy (mechanik macha kluczem) */
  /** czy brama jest teraz zamknięta (ma kolizję) */
  get gateClosed(): boolean {
    return this.gateSolid;
  }

  setWorking(v: boolean): void {
    this.work = v ? 1 : 0;
  }

  update(dt: number, t: number, nearX: number, nearZ: number): void {
    if (!this.ok) return;
    // brama otwiera się, gdy ktoś jest w pobliżu
    const near = Math.hypot(nearX - this.door.x, nearZ - this.door.z) < 24 || this.inside(nearX, nearZ, 3);
    this.gateOpen += ((near ? 1 : 0) - this.gateOpen) * Math.min(1, dt * 2.6);
    if (this.gate) this.gate.position.y = 0.12 + this.gateOpen * 4.3;
    // histereza: brama staje się przejezdna, gdy uniesie się o ~1,4 m; zamyka kolizję dopiero gdy prawie opadnie
    if (this.gateCol) {
      const solid = this.gateSolid ? this.gateOpen < 0.35 : this.gateOpen < 0.15;
      if (solid !== this.gateSolid) {
        this.gateSolid = solid;
        this.gateCol.setEnabled(solid);
      }
    }
    if (this.mechanic) {
      const m = this.mechanic.model;
      const w = this.work;
      m.armR.rotation.x = -1.6 + Math.sin(t * (w ? 14 : 2)) * (w ? 0.5 : 0.1);
      m.armL.rotation.x = w ? -1.2 + Math.sin(t * 11) * 0.3 : Math.sin(t * 1.6) * 0.08;
      m.body.position.y = Math.abs(Math.sin(t * 2.2)) * 0.02;
      m.body.rotation.x = w ? 0.25 : 0;
    }
  }
}

/** Laweta: kabina + platforma, żółto-pomarańczowa. Początek: środek, przód = +Z. */
export function buildTowTruck(scene: Scene, mats: Mats): TransformNode {
  const root = new TransformNode('tow', scene);
  const g = new Geo();
  g.box(0, 0.45, 1.9, 2.2, 1.3, 1.7, '#ff7b00');
  g.box(0, 1.75, 1.7, 2.1, 0.9, 1.3, '#ffb703');
  g.box(0, 1.8, 2.36, 1.9, 0.7, 0.05, '#bde0fe');
  g.box(0, 2.65, 1.7, 1.0, 0.18, 0.3, '#ffd23f');
  g.box(0, 0.45, -1.2, 2.3, 0.35, 4.2, '#495057');
  g.box(0, 0.8, -1.2, 2.1, 0.12, 4.0, '#adb5bd');
  g.box(0, 0.45, 2.78, 2.0, 0.4, 0.2, '#22232b');
  g.box(-0.7, 0.75, 2.8, 0.4, 0.22, 0.08, '#fff3b0');
  g.box(0.7, 0.75, 2.8, 0.4, 0.22, 0.08, '#fff3b0');
  for (const z of [-2.4, -0.6, 1.9]) for (const sx of [-1.1, 1.1]) g.cylX(sx, 0.42, z, 0.42, 0.34, 10, '#22232b');
  const m = g.toMesh('tow_body', scene, mats.flat, { receive: false })!;
  m.unfreezeWorldMatrix();
  m.doNotSyncBoundingInfo = false;
  m.parent = root;
  root.setEnabled(false);
  return root;
}

export type { Mesh };
