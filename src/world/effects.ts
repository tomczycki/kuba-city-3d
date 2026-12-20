import { Mesh, MeshBuilder, Scene, StandardMaterial, Color3 } from '@babylonjs/core';

interface Spark {
  mesh: Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface Pop {
  mesh: Mesh;
  t: number;
  life: number;
  size: number;
}

/** Małe efekty: rozbłysk po zebraniu monety / skok pierścienia. */
export class Effects {
  private pool: Pop[] = [];
  private sparks: Spark[] = [];
  private sparkMat: StandardMaterial;
  private mat: StandardMaterial;
  private matBlue: StandardMaterial;

  constructor(scene: Scene) {
    this.mat = new StandardMaterial('pop', scene);
    this.mat.disableLighting = true;
    this.mat.emissiveColor = Color3.FromHexString('#ffe27a');
    this.mat.backFaceCulling = false;
    this.matBlue = this.mat.clone('popb');
    this.matBlue.emissiveColor = Color3.FromHexString('#8ee3ff');
    this.sparkMat = new StandardMaterial('sparkm', scene);
    this.sparkMat.disableLighting = true;
    this.sparkMat.emissiveColor = Color3.FromHexString('#ffe9a0');
    for (let i = 0; i < 20; i++) {
      const m = MeshBuilder.CreatePolyhedron('spark' + i, { type: 1, size: 0.09 }, scene);
      m.material = this.sparkMat;
      m.isPickable = false;
      m.setEnabled(false);
      this.sparks.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0 });
    }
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

  /** wesołe gwiazdki przy zderzeniu (bez ognia i wybuchów) */
  crash(x: number, y: number, z: number, power: number): void {
    const n = Math.min(12, 3 + Math.round(power * 9));
    let k = 0;
    for (const sp of this.sparks) {
      if (sp.life > 0) continue;
      sp.life = 0.5 + Math.random() * 0.4;
      sp.vx = (Math.random() - 0.5) * (3 + power * 6);
      sp.vz = (Math.random() - 0.5) * (3 + power * 6);
      sp.vy = 2 + Math.random() * (2 + power * 4);
      sp.mesh.position.set(x, y, z);
      sp.mesh.scaling.setAll(0.7 + Math.random() * 0.8);
      sp.mesh.setEnabled(true);
      if (++k >= n) break;
    }
  }

  update(dt: number): void {
    for (const sp of this.sparks) {
      if (sp.life <= 0) continue;
      sp.life -= dt;
      sp.vy -= 12 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y = Math.max(0.1, sp.mesh.position.y + sp.vy * dt);
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.rotation.x += dt * 9;
      sp.mesh.rotation.y += dt * 7;
      if (sp.life <= 0) sp.mesh.setEnabled(false);
    }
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
