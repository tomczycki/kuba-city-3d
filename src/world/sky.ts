import { Color3, Color4, DirectionalLight, HemisphericLight, Mesh, MeshBuilder, Scene, ShadowGenerator, StandardMaterial, VertexBuffer, Vector3 } from '@babylonjs/core';
import { makeRng, range } from '../core/rng';
import { Geo, hex } from '../gfx/geo';
import type { Mats } from '../gfx/materials';

export const SKY_HORIZON = '#cfe9ff';

export class Sky {
  sun: DirectionalLight;
  hemi: HemisphericLight;
  shadows: ShadowGenerator;
  private clouds: Mesh | null = null;
  private dome: Mesh;
  private sunDir = new Vector3(-0.5, -0.8, -0.35).normalize();

  constructor(private scene: Scene, mats: Mats, shadowsOn: boolean) {
    scene.clearColor = Color4.FromHexString(SKY_HORIZON + 'ff');
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.0017;
    scene.fogColor = Color3.FromHexString(SKY_HORIZON);

    this.hemi = new HemisphericLight('hemi', new Vector3(0.2, 1, 0.1), scene);
    this.hemi.intensity = 0.5;
    this.hemi.diffuse = Color3.FromHexString('#ffffff');
    this.hemi.groundColor = Color3.FromHexString('#9ab1a0');
    this.hemi.specular = new Color3(0, 0, 0);

    this.sun = new DirectionalLight('sun', this.sunDir, scene);
    this.sun.intensity = 0.8;
    this.sun.diffuse = Color3.FromHexString('#fff3d6');
    this.sun.specular = new Color3(0.8, 0.8, 0.8);
    this.sun.autoUpdateExtends = false;
    this.sun.orthoLeft = -90;
    this.sun.orthoRight = 90;
    this.sun.orthoTop = 90;
    this.sun.orthoBottom = -90;
    this.sun.shadowMinZ = 1;
    this.sun.shadowMaxZ = 260;

    this.shadows = new ShadowGenerator(shadowsOn ? 2048 : 256, this.sun);
    this.shadows.usePercentageCloserFiltering = true;
    this.shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    this.shadows.bias = 0.0006;
    this.shadows.normalBias = 0.02;
    this.shadows.darkness = 0.3;

    // kopuła nieba (kolory na wierzchołkach, bez oświetlenia)
    this.dome = MeshBuilder.CreateSphere('sky', { diameter: 2000, segments: 16, sideOrientation: Mesh.BACKSIDE }, scene);
    const pos = this.dome.getVerticesData(VertexBuffer.PositionKind)!;
    const cols: number[] = [];
    const top = hex('#4a9be8'),
      hor = hex(SKY_HORIZON);
    for (let i = 0; i < pos.length; i += 3) {
      const t = Math.max(0, Math.min(1, pos[i + 1] / 700));
      const k = Math.pow(t, 0.7);
      cols.push(hor[0] + (top[0] - hor[0]) * k, hor[1] + (top[1] - hor[1]) * k, hor[2] + (top[2] - hor[2]) * k, 1);
    }
    this.dome.setVerticesData(VertexBuffer.ColorKind, cols);
    const dm = new StandardMaterial('skymat', scene);
    dm.disableLighting = true;
    dm.emissiveColor = new Color3(1, 1, 1);
    dm.diffuseColor = new Color3(0, 0, 0);
    dm.specularColor = new Color3(0, 0, 0);
    dm.fogEnabled = false;
    dm.backFaceCulling = false;
    this.dome.material = dm;
    this.dome.infiniteDistance = true;
    this.dome.isPickable = false;
    this.dome.applyFog = false;
    this.dome.renderingGroupId = 0;

    // słońce
    const sunDisc = MeshBuilder.CreateDisc('sundisc', { radius: 55, tessellation: 24 }, scene);
    const sm = new StandardMaterial('sunmat', scene);
    sm.disableLighting = true;
    sm.emissiveColor = Color3.FromHexString('#fff6c0');
    sm.fogEnabled = false;
    sunDisc.material = sm;
    sunDisc.position = this.sunDir.scale(-850);
    sunDisc.billboardMode = Mesh.BILLBOARDMODE_ALL;
    sunDisc.infiniteDistance = true;
    sunDisc.applyFog = false;
    sunDisc.isPickable = false;

    this.buildClouds(mats);
  }

  private buildClouds(mats: Mats): void {
    const rng = makeRng(99);
    const g = new Geo();
    for (let i = 0; i < 26; i++) {
      const cx = range(rng, -520, 520),
        cz = range(rng, -520, 520),
        cy = range(rng, 95, 150);
      const n = 3 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) g.blob(cx + k * 13 - n * 6, cy + range(rng, -3, 3), cz + range(rng, -6, 6), range(rng, 11, 18), range(rng, 6, 9), range(rng, 9, 13), '#ffffff', rng, { sides: 6, rings: 3, jitter: 0.02 });
    }
    const m = g.toMesh('clouds', this.scene, mats.glow, { receive: false });
    if (m) {
      m.unfreezeWorldMatrix();
      m.applyFog = true;
      this.clouds = m;
    }
  }

  /** światło słoneczne podąża za graczem (cień w okolicy kamery) */
  follow(x: number, z: number, dt: number, t: number): void {
    const snap = 2.0;
    const sx = Math.round(x / snap) * snap,
      sz = Math.round(z / snap) * snap;
    this.sun.position.set(sx - this.sunDir.x * 130, -this.sunDir.y * 130, sz - this.sunDir.z * 130);
    if (this.clouds) {
      this.clouds.position.x = ((t * 1.6) % 1040) - 520;
      void dt;
    }
  }
}
