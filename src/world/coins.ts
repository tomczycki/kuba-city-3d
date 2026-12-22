import { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { Geo } from '../gfx/geo';
import type { Mats } from '../gfx/materials';
import type { Physics } from '../physics/physics';
import type { Coin } from './city';

export interface CoinState extends Coin {
  id: number;
  taken: boolean;
  inst: InstancedMesh;
  phase: number;
}

/** Monety: jedna siatka bazowa + instancje. Zebrane monety odnawiają się następnego dnia. */
export class Coins {
  list: CoinState[] = [];
  private proto: Mesh;
  private protoBig: Mesh;
  private t = 0;

  constructor(scene: Scene, mats: Mats, coins: Coin[], taken: Set<number>, phys: Physics) {
    const mk = (r: number, col: string, rim: string) => {
      const g = new Geo();
      g.cylX(0, 0, 0, r, 0.12, 14, rim);
      g.cylX(0, 0, 0, r * 0.78, 0.16, 14, col);
      g.box(0, -0.12 * r, 0, 0.1, r * 0.9, 0.18, rim);
      const m = g.toMesh('coin', scene, mats.glow, { receive: false })!;
      m.unfreezeWorldMatrix();
      m.doNotSyncBoundingInfo = false;
      m.isVisible = false;
      return m;
    };
    this.proto = mk(0.55, '#ffd23f', '#ffa600');
    this.protoBig = mk(0.9, '#ff9ecb', '#ff4d94');
    void MeshBuilder;
    phys.world.step();
    let id = 0;
    for (const c of coins) {
      const myId = id++;
      if (!phys.isFree(c.x, c.z, 0.6)) continue;
      const inst = (c.v >= 5 ? this.protoBig : this.proto).createInstance('c' + myId);
      inst.position.set(c.x, 1.0, c.z);
      inst.isPickable = false;
      const st: CoinState = { ...c, id: myId, taken: taken.has(myId), inst, phase: Math.random() * 6 };
      inst.setEnabled(!st.taken);
      this.list.push(st);
    }
  }

  update(dt: number, px: number, pz: number): void {
    this.t += dt;
    for (const c of this.list) {
      if (c.taken) continue;
      const dx = c.x - px,
        dz = c.z - pz;
      if (dx * dx + dz * dz > 140 * 140) continue;
      c.inst.rotation.y = this.t * 2.6 + c.phase;
      c.inst.position.y = 1.05 + Math.sin(this.t * 2.2 + c.phase) * 0.12 + (c.v >= 5 ? 0.3 : 0);
    }
  }

  /** zwraca zebrane monety w promieniu r */
  collect(x: number, z: number, r: number): CoinState[] {
    const out: CoinState[] = [];
    const r2 = r * r;
    for (const c of this.list) {
      if (c.taken) continue;
      const dx = c.x - x,
        dz = c.z - z;
      if (dx * dx + dz * dz < r2) {
        c.taken = true;
        c.inst.setEnabled(false);
        out.push(c);
      }
    }
    return out;
  }

  get remaining(): number {
    return this.list.filter((c) => !c.taken).length;
  }
}
