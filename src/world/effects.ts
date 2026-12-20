import { Mesh, MeshBuilder, Scene, StandardMaterial, Color3 } from '@babylonjs/core';

interface Pop {
  mesh: Mesh;
  t: number;
  life: number;
  size: number;
}

/** Małe efekty: rozbłysk po zebraniu monety / skok pierścienia. */
export class Effects {
  private pool: Pop[] = [];
  private mat: StandardMaterial;
  private matBlue: StandardMaterial;

  constructor(scene: Scene) {
    this.mat = new StandardMaterial('pop', scene);
    this.mat.disableLighting = true;
    this.mat.emissiveColor = Color3.FromHexString('#ffe27a');
    this.mat.backFaceCulling = false;
    this.matBlue = this.mat.clone('popb');
    this.matBlue.emissiveColor = Color3.FromHexString('#8ee3ff');
    for (let i = 0; i < 24; i++) {
      const m = MeshBuilder.CreateTorus('popm' + i, { diameter: 1, thickness: 0.12, tessellation: 14 }, scene);
      m.material = this.mat;
      m.billboardMode = Mesh.BILLBOARDMODE_ALL;
      m.isPickable = false;
      m.setEnabled(false);
      this.pool.push({ mesh: m, t: 0, life: 0, size: 1 });
    }
  }

  pop(x: number, y: number, z: number, big = false, blue = false): void {
    const p = this.pool.find((q) => q.life <= 0);
    if (!p) return;
    p.t = 0;
    p.life = big ? 0.7 : 0.45;
    p.size = big ? 3.6 : 2.2;
    p.mesh.material = blue ? this.matBlue : this.mat;
    p.mesh.position.set(x, y, z);
    p.mesh.setEnabled(true);
  }

  update(dt: number): void {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) {
        p.life = 0;
        p.mesh.setEnabled(false);
        continue;
      }
      p.mesh.scaling.setAll(0.3 + k * p.size);
      p.mesh.visibility = 1 - k;
      p.mesh.position.y += dt * 1.6;
    }
  }
}
