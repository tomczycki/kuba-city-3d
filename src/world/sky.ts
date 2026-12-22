import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { makeRng, range } from '../core/rng';
import { Geo } from '../gfx/geo';
import { FIXED_DAY } from '../config/time';
import { createLook, dayLook, type DayLook } from './daynight';

/** Niebo, chmury, gwiazdy, słońce/księżyc i światła – wygląd zależy od pory dnia. */
export class Sky {
  sun: DirectionalLight;
  hemi: HemisphericLight;
  shadows: ShadowGenerator;
  look: DayLook = createLook();
  private clouds: Mesh | null = null;
  private cloudMat: StandardMaterial;
  private dome: Mesh;
  private domeT: number[] = [];
  private domeCols: Float32Array;
  private domeKey = '';
  private sunDisc: Mesh;
  private moonDisc: Mesh;
  private sunMat: StandardMaterial;
  private stars: Mesh | null = null;
  private starMat: StandardMaterial;
  private sunDir = new Vector3(-0.5, -0.8, -0.35).normalize();

  constructor(private scene: Scene, shadowsOn: boolean) {
    scene.fogMode = Scene.FOGMODE_EXP2;
    this.hemi = new HemisphericLight('hemi', new Vector3(0.2, 1, 0.1), scene);
    this.hemi.specular = new Color3(0, 0, 0);

    this.sun = new DirectionalLight('sun', this.sunDir, scene);
    this.sun.specular = new Color3(0.8, 0.8, 0.8);
    this.sun.autoUpdateExtends = false;
    this.sun.orthoLeft = -90;
    this.sun.orthoRight = 90;
    this.sun.orthoTop = 90;
    this.sun.orthoBottom = -90;
    this.sun.shadowMinZ = 1;
    this.sun.shadowMaxZ = 300;

    this.shadows = new ShadowGenerator(shadowsOn ? 2048 : 256, this.sun);
    this.shadows.usePercentageCloserFiltering = true;
    this.shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    this.shadows.bias = 0.0006;
    this.shadows.normalBias = 0.02;

    // kopuła nieba (kolory na wierzchołkach, bez oświetlenia)
    this.dome = MeshBuilder.CreateSphere('sky', { diameter: 2000, segments: 20, sideOrientation: Mesh.BACKSIDE, updatable: true }, scene);
    const pos = this.dome.getVerticesData(VertexBuffer.PositionKind)!;
    for (let i = 0; i < pos.length; i += 3) this.domeT.push(Math.pow(Math.max(0, Math.min(1, pos[i + 1] / 700)), 0.65));
    this.domeCols = new Float32Array(this.domeT.length * 4).fill(1);
    this.dome.setVerticesData(VertexBuffer.ColorKind, this.domeCols, true);
    const dm = this.unlit('skymat');
    dm.emissiveColor = new Color3(1, 1, 1);
    dm.backFaceCulling = false;
    this.dome.material = dm;
    this.dome.infiniteDistance = true;
    this.dome.isPickable = false;
    this.dome.applyFog = false;

    // słońce i księżyc
    this.sunMat = this.unlit('sunmat');
    this.sunDisc = this.disc('sundisc', 48, this.sunMat);
    const mm = this.unlit('moonmat');
    mm.emissiveColor = Color3.FromHexString('#eef2ff');
    this.moonDisc = this.disc('moondisc', 30, mm);
    this.moonDisc.setEnabled(false);

    this.starMat = this.unlit('starmat');
    this.starMat.emissiveColor = new Color3(1, 1, 0.95);
    this.buildStars();

    this.cloudMat = this.unlit('cloudmat');
    this.cloudMat.emissiveColor = new Color3(1, 1, 1);
    this.buildClouds();

    this.apply(dayLook(FIXED_DAY, this.look));
  }

  private unlit(name: string): StandardMaterial {
    const m = new StandardMaterial(name, this.scene);
    m.disableLighting = true;
    m.diffuseColor = new Color3(0, 0, 0);
    m.specularColor = new Color3(0, 0, 0);
    m.fogEnabled = false;
    return m;
  }

  private disc(name: string, radius: number, mat: StandardMaterial): Mesh {
    const d = MeshBuilder.CreateDisc(name, { radius, tessellation: 24 }, this.scene);
    d.material = mat;
    d.billboardMode = Mesh.BILLBOARDMODE_ALL;
    d.infiniteDistance = true;
    d.applyFog = false;
    d.isPickable = false;
    return d;
  }

  private buildStars(): void {
    const rng = makeRng(311);
    const g = new Geo();
    for (let i = 0; i < 260; i++) {
      const a = rng() * Math.PI * 2,
        e = range(rng, 0.18, 1.45);
      const R = 900;
      const x = Math.cos(a) * Math.cos(e) * R,
        y = Math.sin(e) * R,
        z = Math.sin(a) * Math.cos(e) * R;
      const s = range(rng, 0.9, 2.4);
      // mały romb zwrócony w stronę środka
      const up: [number, number, number] = [0, s, 0];
      const side: [number, number, number] = [-Math.sin(a) * s, 0, Math.cos(a) * s];
      g.poly(
        [
          [x + up[0], y + up[1], z + up[2]],
          [x + side[0], y, z + side[2]],
          [x - up[0], y - up[1], z - up[2]],
          [x - side[0], y, z - side[2]],
        ],
        [1, 1, 1],
        [x * 1.1, y * 1.1, z * 1.1],
      );
    }
    const m = g.toMesh('stars', this.scene, this.starMat, { receive: false });
    if (m) {
      m.unfreezeWorldMatrix();
      m.infiniteDistance = true;
      m.applyFog = false;
      m.setEnabled(false);
      this.stars = m;
    }
  }

  private buildClouds(): void {
    const rng = makeRng(99);
    const g = new Geo();
    for (let i = 0; i < 26; i++) {
      const cx = range(rng, -520, 520),
        cz = range(rng, -520, 520),
        cy = range(rng, 95, 150);
      const n = 3 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) {
        const w = range(rng, 11, 19),
          h = range(rng, 6, 9);
        const x = cx + k * 13 - n * 6,
          y = cy + range(rng, -3, 3),
          z = cz + range(rng, -6, 6);
        // góra biała, spód lekko błękitnoszary – chmury wyglądają na puszyste
        g.blob(x, y, z, w, h, range(rng, 9, 13), '#ffffff', rng, { sides: 7, rings: 4, jitter: 0.02 });
        g.blob(x, y - h * 0.45, z, w * 0.85, h * 0.45, w * 0.55, '#dfe8f4', rng, { sides: 7, rings: 2, jitter: 0.01 });
      }
    }
    const m = g.toMesh('clouds', this.scene, this.cloudMat, { receive: false });
    if (m) {
      m.unfreezeWorldMatrix();
      m.applyFog = true;
      this.clouds = m;
    }
    this.cloudMat.fogEnabled = true;
  }

  /** ustawia kolory i światła dla danej pory */
  apply(look: DayLook): void {
    this.look = look;
    const s = this.scene;
    const t = look.toSun;
    // cienie nie powinny być nienaturalnie długie
    const y = Math.max(t.y, 0.3);
    const l = Math.hypot(t.x, y, t.z);
    this.sunDir.set(-t.x / l, -y / l, -t.z / l);
    this.sun.direction = this.sunDir;
    this.sun.diffuse.copyFrom(look.sunColor);
    this.sun.intensity = look.sunI;
    this.sun.specular.copyFrom(look.sunColor).scaleInPlace(look.moon ? 0.35 : 0.8);
    this.hemi.intensity = look.hemiI;
    this.hemi.diffuse.copyFrom(look.hemiSky);
    this.hemi.groundColor.copyFrom(look.hemiGround);
    this.shadows.darkness = look.shadowDarkness;
    s.fogDensity = look.fog;
    s.fogColor.copyFrom(look.skyHorizon);
    s.clearColor.set(look.skyHorizon.r, look.skyHorizon.g, look.skyHorizon.b, 1);

    const key = `${look.skyTop.toHexString()}${look.skyHorizon.toHexString()}`;
    if (key !== this.domeKey) {
      this.domeKey = key;
      const hor = look.skyHorizon,
        top = look.skyTop,
        c = this.domeCols;
      for (let i = 0; i < this.domeT.length; i++) {
        const k = this.domeT[i];
        c[i * 4] = hor.r + (top.r - hor.r) * k;
        c[i * 4 + 1] = hor.g + (top.g - hor.g) * k;
        c[i * 4 + 2] = hor.b + (top.b - hor.b) * k;
      }
      this.dome.updateVerticesData(VertexBuffer.ColorKind, c);
    }
    // tarcza słońca: nisko – pomarańczowa, wysoko – jasnożółta
    const low = Math.max(0, Math.min(1, (t.y - 0.05) / 0.5));
    this.sunMat.emissiveColor.set(1, 0.62 + 0.35 * low, 0.35 + 0.42 * low);
    this.sunDisc.position.set(t.x * 850, t.y * 850, t.z * 850);
    this.sunDisc.setEnabled(!look.moon);
    this.moonDisc.position.set(t.x * 850, t.y * 850, t.z * 850);
    this.moonDisc.setEnabled(look.moon);
    const starsOn = look.night > 0.45;
    if (this.stars) {
      this.stars.setEnabled(starsOn);
      this.stars.visibility = Math.max(0, Math.min(1, (look.night - 0.45) / 0.4));
    }
    this.cloudMat.emissiveColor.copyFrom(look.cloud);
  }

  /** światło podąża za graczem (cień w okolicy kamery) */
  follow(x: number, z: number, t: number): void {
    const snap = 2.0;
    const sx = Math.round(x / snap) * snap,
      sz = Math.round(z / snap) * snap;
    const d = this.sunDir;
    this.sun.position.set(sx - d.x * 140, -d.y * 140, sz - d.z * 140);
    if (this.clouds) this.clouds.position.x = ((t * 1.6) % 1040) - 520;
  }
}
