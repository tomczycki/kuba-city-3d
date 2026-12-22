import { Color4, Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';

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

  private skidSrc: Mesh;
  private skids: { m: InstancedMesh; life: number }[] = [];
  private skidIdx = 0;
  private dust: ParticleSystem;
  private dustPos = new Vector3();
  /** 0..1 – ilość cząsteczek zależnie od poziomu grafiki */
  quality = 1;

  constructor(scene: Scene) {
    // ślady opon: cienkie ciemne płaty na asfalcie (instancje jednej siatki)
    const sm = new StandardMaterial('skidm', scene);
    sm.disableLighting = true;
    sm.emissiveColor = new Color3(0.05, 0.05, 0.06);
    sm.alpha = 0.55;
    sm.zOffset = -2;
    this.skidSrc = MeshBuilder.CreateGround('skid_src', { width: 0.26, height: 0.8 }, scene);
    this.skidSrc.material = sm;
    this.skidSrc.isPickable = false;
    this.skidSrc.setEnabled(false);
    for (let i = 0; i < 160; i++) {
      const m = this.skidSrc.createInstance('skid' + i);
      m.isPickable = false;
      m.setEnabled(false);
      this.skids.push({ m, life: 0 });
    }
    // kurz spod kół
    const tex = new DynamicTexture('dusttex', { width: 64, height: 64 }, scene, true);
    const c = tex.getContext() as unknown as CanvasRenderingContext2D;
    const gr = c.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,255,0.8)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 64, 64);
    tex.hasAlpha = true;
    tex.update();
    const ps = new ParticleSystem('dust', 80, scene);
    ps.particleTexture = tex;
    ps.emitter = this.dustPos;
    ps.minEmitBox = new Vector3(-0.2, 0, -0.2);
    ps.maxEmitBox = new Vector3(0.2, 0, 0.2);
    ps.direction1 = new Vector3(-0.6, 0.8, -0.6);
    ps.direction2 = new Vector3(0.6, 1.4, 0.6);
    ps.minLifeTime = 0.5;
    ps.maxLifeTime = 1.0;
    ps.minSize = 0.4;
    ps.maxSize = 0.9;
    ps.minEmitPower = 0.3;
    ps.maxEmitPower = 0.9;
    ps.color1 = new Color4(0.82, 0.8, 0.76, 0.5);
    ps.color2 = new Color4(0.7, 0.68, 0.64, 0.4);
    ps.colorDead = new Color4(0.8, 0.8, 0.8, 0);
    ps.addSizeGradient(0, 0.5);
    ps.addSizeGradient(1, 1.8);
    ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    ps.emitRate = 0;
    ps.isLocal = false;
    ps.start();
    this.dust = ps;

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

  /** ślad opony i obłoczek kurzu (przy poślizgu) */
  skid(x: number, z: number, yaw: number, dust = true): void {
    const s = this.skids[this.skidIdx++ % this.skids.length];
    s.life = 14;
    s.m.position.set(x, 0.135, z);
    s.m.rotation.y = yaw;
    s.m.scaling.setAll(1);
    s.m.setEnabled(true);
    if (dust) {
      this.dustPos.set(x, 0.2, z);
      this.dust.manualEmitCount = this.quality < 0.5 ? 1 : 2;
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
    for (const s of this.skids) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life < 4) s.m.scaling.x = Math.max(0.02, s.life / 4);
      if (s.life <= 0) s.m.setEnabled(false);
    }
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
