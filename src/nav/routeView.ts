/**
 * Trasa GPS w 3D: świecąca fioletowa wstęga na nawierzchni (z poświatą), płynące szewrony,
 * duże strzałki na skrętach, znak nad skrzyżowaniem i oznaczenie celu.
 */
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { NavTarget, NavView } from './navigation';
import type { Route } from './planner';
import type { TurnDir } from './roadGraph';

/** wysokość nawierzchni pod punktem (jezdnia, chodnik, plac…) */
export type HeightFn = (x: number, z: number) => number;

interface Sample {
  s: number;
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
}

const STEP = 0.75;
const MAX_CHEVRONS = 48;
const PURPLE = new Color3(0.68, 0.32, 1);

export class RouteView implements NavView {
  private route: Route | null = null;
  private samples: Sample[] = [];
  private ribbons: { mesh: Mesh; k0: number; k1: number }[] = [];
  private chevrons: Mesh;
  private chevronBuf = new Float32Array(16 * MAX_CHEVRONS);
  private chevronMat: StandardMaterial;
  private arrows: { left: Mesh; right: Mesh }[] = [];
  private sign: Mesh;
  private signTex: DynamicTexture;
  private signDir = '';
  private beam: Mesh;
  private ring: Mesh;
  private disc: Mesh;
  private pin: Mesh;
  private pinTex: DynamicTexture;
  private pinKey = '';
  private target: NavTarget | null = null;
  private targetY = 0.05;
  private t = 0;
  private mats: { halo: StandardMaterial; core: StandardMaterial; walk: StandardMaterial };
  private visibleLines = true;

  constructor(
    private scene: Scene,
    private heightAt: HeightFn,
  ) {
    this.mats = {
      halo: this.mat('gps_halo', new Color3(0.52, 0.18, 0.95), 0.34, -1),
      core: this.mat('gps_core', PURPLE, 0.92, -2),
      walk: this.mat('gps_walk', new Color3(0.82, 0.45, 1), 0.9, -2),
    };
    this.chevronMat = this.mat('gps_chev', new Color3(1, 0.95, 1), 0.95, -3);
    this.chevrons = this.flatMesh('gps_chevrons', [0, 0.55, 0.55, -0.05, 0.55, -0.45, 0, 0.15, -0.55, -0.45, -0.55, -0.05], [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5], this.chevronMat, 12);
    this.chevrons.thinInstanceSetBuffer('matrix', this.chevronBuf, 16, false);
    this.chevrons.thinInstanceCount = 0;
    this.chevrons.alwaysSelectAsActiveMesh = true;

    const rim = this.mat('gps_rim', new Color3(1, 1, 1), 0.95, -3);
    const fill = this.mat('gps_fill', new Color3(0.6, 0.2, 0.98), 0.98, -4);
    for (let i = 0; i < 2; i++) {
      const make = (mirror: number) => {
        const outer = this.turnArrow(`gps_arrow_rim_${i}_${mirror}`, 0.28, mirror, rim, 13);
        const inner = this.turnArrow(`gps_arrow_${i}_${mirror}`, 0, mirror, fill, 14);
        inner.parent = outer;
        inner.position.y = 0.012;
        outer.setEnabled(false);
        return outer;
      };
      this.arrows.push({ right: make(1), left: make(-1) });
    }

    this.sign = MeshBuilder.CreatePlane('gps_sign', { size: 2.2 }, scene);
    this.signTex = new DynamicTexture('gps_sign_tex', { width: 128, height: 128 }, scene, true);
    this.sign.material = this.billboardMat('gps_sign_m', this.signTex);
    this.sign.billboardMode = Mesh.BILLBOARDMODE_ALL;

    this.beam = MeshBuilder.CreateCylinder('gps_beam', { diameter: 3, height: 200, tessellation: 16, cap: Mesh.NO_CAP }, scene);
    this.beam.material = this.mat('gps_beam_m', PURPLE, 0.2, 0);
    this.ring = MeshBuilder.CreateTorus('gps_ring', { diameter: 6.5, thickness: 0.45, tessellation: 36 }, scene);
    this.ring.material = this.mat('gps_ring_m', new Color3(0.75, 0.4, 1), 0.95, -3);
    this.disc = MeshBuilder.CreateDisc('gps_disc', { radius: 2.6, tessellation: 36 }, scene);
    this.disc.rotation.x = Math.PI / 2;
    this.disc.material = this.mat('gps_disc_m', PURPLE, 0.35, -2);
    this.pin = MeshBuilder.CreatePlane('gps_pin', { width: 2.8, height: 3.5 }, scene);
    this.pinTex = new DynamicTexture('gps_pin_tex', { width: 256, height: 320 }, scene, true);
    this.pin.material = this.billboardMat('gps_pin_m', this.pinTex);
    this.pin.billboardMode = Mesh.BILLBOARDMODE_ALL;
    for (const m of [this.sign, this.beam, this.ring, this.disc, this.pin]) {
      m.isPickable = false;
      m.alwaysSelectAsActiveMesh = true;
      m.setEnabled(false);
    }
  }

  private mat(name: string, color: Color3, alpha: number, zOffset: number): StandardMaterial {
    const m = new StandardMaterial(name, this.scene);
    m.disableLighting = true;
    m.emissiveColor = color;
    m.diffuseColor = Color3.Black();
    m.specularColor = Color3.Black();
    m.alpha = alpha;
    m.backFaceCulling = false;
    m.fogEnabled = false;
    m.zOffset = zOffset;
    m.zOffsetUnits = zOffset * 2;
    return m;
  }

  private billboardMat(name: string, tex: DynamicTexture): StandardMaterial {
    tex.hasAlpha = true;
    const m = new StandardMaterial(name, this.scene);
    m.disableLighting = true;
    m.diffuseTexture = tex;
    m.emissiveColor = Color3.White();
    m.useAlphaFromDiffuseTexture = true;
    m.backFaceCulling = false;
    m.fogEnabled = false;
    return m;
  }

  private flatMesh(name: string, xz: number[], indices: number[], mat: StandardMaterial, alphaIndex: number): Mesh {
    const mesh = new Mesh(name, this.scene);
    const vd = new VertexData();
    const pos: number[] = [];
    const nrm: number[] = [];
    for (let i = 0; i < xz.length; i += 2) {
      pos.push(xz[i], 0, xz[i + 1]);
      nrm.push(0, 1, 0);
    }
    vd.positions = pos;
    vd.normals = nrm;
    vd.indices = indices;
    vd.applyToMesh(mesh);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.alphaIndex = alphaIndex;
    return mesh;
  }

  /** strzałka „skręć” w kształcie L; margin – powiększenie na białą obwódkę, mirror = -1 → w lewo */
  private turnArrow(name: string, m: number, mirror: number, mat: StandardMaterial, alphaIndex: number): Mesh {
    const k = mirror;
    const xz = [
      // trzon
      -0.6 - m, -4.2 - m, 0.6 + m, -4.2 - m, 0.6 + m, 0.6 + m, -0.6 - m, 0.6 + m,
      // ramię w bok
      0.6, -0.6 - m, 2.4, -0.6 - m, 2.4, 0.6 + m, 0.6, 0.6 + m,
      // grot
      2.4 - m, -1.5 - m * 1.6, 4.3 + m * 1.8, 0, 2.4 - m, 1.5 + m * 1.6,
    ].map((v, i) => (i % 2 === 0 ? v * k : v));
    return this.flatMesh(name, xz, [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10], mat, alphaIndex);
  }

  set lines(v: boolean) {
    this.visibleLines = v;
    if (!v) this.hideLines();
  }
  get lines(): boolean {
    return this.visibleLines;
  }

  private hideLines(): void {
    for (const r of this.ribbons) r.mesh.setEnabled(false);
    this.chevrons.setEnabled(false);
    for (const a of this.arrows) {
      a.left.setEnabled(false);
      a.right.setEnabled(false);
    }
    this.sign.setEnabled(false);
  }

  setRoute(route: Route | null, target: NavTarget | null): void {
    for (const r of this.ribbons) r.mesh.dispose(false, false);
    this.ribbons = [];
    this.route = route;
    this.target = target;
    if (!route || !target) {
      this.samples = [];
      this.hideLines();
      for (const m of [this.beam, this.ring, this.disc, this.pin]) m.setEnabled(false);
      return;
    }
    this.samples = this.sample(route);
    this.buildRibbons(route);
    this.targetY = this.heightAt(target.x, target.z);
    this.beam.position.set(target.x, 100, target.z);
    this.ring.position.set(target.x, this.targetY + 0.3, target.z);
    this.disc.position.set(target.x, this.targetY + 0.06, target.z);
    this.pinKey = '';
    for (const m of [this.beam, this.ring, this.disc, this.pin]) m.setEnabled(true);
  }

  /** próbki co ~0,75 m z wysokością nawierzchni (szerszy pas, żeby linia nie chowała się pod krawężnikiem) */
  private sample(route: Route): Sample[] {
    const out: Sample[] = [];
    const n = Math.max(2, Math.ceil(route.total / STEP) + 1);
    const distances = new Set<number>();
    for (let i = 0; i < n; i++) distances.add(Math.min(route.total, i * STEP));
    for (const c of route.cum) distances.add(c);
    for (const s of [...distances].sort((a, b) => a - b)) {
      // kierunek uśredniony – bez „łamania” wstęgi na wierzchołkach
      const a = route.at(s - 0.35),
        b = route.at(s + 0.35);
      const p = route.at(s);
      let dx = a.dx + b.dx,
        dz = a.dz + b.dz;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      const h = Math.max(this.heightAt(p.x, p.z), this.heightAt(p.x + dz * 0.8, p.z - dx * 0.8), this.heightAt(p.x - dz * 0.8, p.z + dx * 0.8));
      out.push({ s, x: p.x, y: h, z: p.z, dx, dz });
    }
    // poszerz stopnie wzdłuż trasy, żeby wstęga nie wcinała się w krawędź chodnika
    const raw = out.map((q) => q.y);
    for (let i = 0; i < out.length; i++) out[i].y = Math.max(raw[Math.max(0, i - 1)], raw[i], raw[Math.min(out.length - 1, i + 1)]);
    return out;
  }

  private ribbon(k0: number, k1: number, width: number, lift: number, mat: StandardMaterial, alphaIndex: number): void {
    if (k1 - k0 < 1) return;
    const pos: number[] = [];
    const nrm: number[] = [];
    const ind: number[] = [];
    for (let i = k0; i <= k1; i++) {
      const q = this.samples[i];
      const rx = (q.dz * width) / 2,
        rz = (-q.dx * width) / 2;
      pos.push(q.x - rx, q.y + lift, q.z - rz, q.x + rx, q.y + lift, q.z + rz);
      nrm.push(0, 1, 0, 0, 1, 0);
      if (i > k0) {
        const b = (i - k0) * 2;
        ind.push(b - 2, b, b + 1, b - 2, b + 1, b - 1);
      }
    }
    const mesh = new Mesh('gps_ribbon', this.scene);
    const vd = new VertexData();
    vd.positions = pos;
    vd.normals = nrm;
    vd.indices = ind;
    vd.applyToMesh(mesh);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.alphaIndex = alphaIndex;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.setEnabled(this.visibleLines);
    this.ribbons.push({ mesh, k0, k1 });
  }

  private buildRibbons(route: Route): void {
    const last = this.samples.length - 1;
    let split = this.samples.findIndex((q) => q.s >= route.walkS - 0.01);
    if (split < 0) split = last;
    if (route.mode === 'foot') split = 0;
    if (split > 0) {
      this.ribbon(0, split, 2.5, 0.06, this.mats.halo, 10);
      this.ribbon(0, split, 1.25, 0.075, this.mats.core, 11);
    }
    if (split < last) {
      this.ribbon(split, last, 1.3, 0.06, this.mats.halo, 10);
      this.ribbon(split, last, 0.6, 0.075, this.mats.walk, 11);
    }
  }

  /** indeks ostatniej próbki o s ≤ d */
  private indexAt(d: number): number {
    let lo = 0,
      hi = this.samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.samples[mid].s <= d) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  private yAt(d: number): number {
    const i = this.indexAt(d);
    const a = this.samples[i],
      b = this.samples[Math.min(this.samples.length - 1, i + 1)];
    return Math.max(a.y, b.y);
  }

  update(dt: number, state: { s: number; dist: number; wrongWay: boolean }): void {
    const route = this.route;
    const target = this.target;
    if (!route || !target) return;
    this.t += dt;
    const { s } = state;
    const pulse = Math.sin(this.t * 3.2);
    (this.beam.material as StandardMaterial).alpha = 0.18 + pulse * 0.05;
    this.ring.scaling.setAll(1 + pulse * 0.1);
    this.drawPin(target, state.dist);
    const far = Math.max(1, Math.min(2.6, state.dist / 45));
    this.pin.scaling.setAll(far);
    this.pin.position.set(target.x, this.targetY + 3.2 + 1.75 * far + Math.abs(Math.sin(this.t * 2.4)) * 0.5, target.z);
    if (!this.visibleLines) return;

    // przejechany fragment wstęgi znika (bez przebudowy siatki)
    const from = this.indexAt(Math.max(0, s - 1.5));
    for (const r of this.ribbons) {
      const skip = Math.max(0, Math.min(from, r.k1) - r.k0);
      const sm = r.mesh.subMeshes[0];
      sm.indexStart = skip * 6;
      sm.indexCount = (r.k1 - r.k0 - skip) * 6;
      r.mesh.setEnabled(sm.indexCount > 0);
    }

    // płynące szewrony przed graczem
    const spacing = route.mode === 'foot' || s > route.walkS - 1 ? 3 : 5;
    const phase = (this.t * (spacing === 3 ? 2.4 : 6)) % spacing;
    let n = 0;
    for (let d = Math.ceil((s + 1) / spacing) * spacing + phase; d < Math.min(route.total - 2.5, s + 120) && n < MAX_CHEVRONS; d += spacing) {
      const p = route.at(d);
      const yaw = Math.atan2(p.dx, p.dz);
      const walk = route.mode === 'foot' || d > route.walkS;
      const k = walk ? 0.6 : 1.05;
      const c = Math.cos(yaw) * k,
        sn = Math.sin(yaw) * k;
      const m = this.chevronBuf;
      const o = n * 16;
      m[o] = c;
      m[o + 1] = 0;
      m[o + 2] = -sn;
      m[o + 3] = 0;
      m[o + 4] = 0;
      m[o + 5] = k;
      m[o + 6] = 0;
      m[o + 7] = 0;
      m[o + 8] = sn;
      m[o + 9] = 0;
      m[o + 10] = c;
      m[o + 11] = 0;
      m[o + 12] = p.x;
      m[o + 13] = this.yAt(d) + 0.1;
      m[o + 14] = p.z;
      m[o + 15] = 1;
      n++;
    }
    this.chevrons.thinInstanceCount = n;
    this.chevrons.thinInstanceBufferUpdated('matrix');
    this.chevrons.setEnabled(n > 0);
    this.chevronMat.emissiveColor = state.wrongWay ? new Color3(1, 0.55, 0.1) : new Color3(1, 0.95, 1);

    this.placeArrows(route, s);
  }

  private placeArrows(route: Route, s: number): void {
    const upcoming = route.turns.filter((t) => t.s > s - 1.5 && t.s < s + 150 && t.dir !== 'uturn').slice(0, 2);
    this.arrows.forEach((a, i) => {
      const t = upcoming[i];
      const car = !!t && route.mode === 'car' && t.s <= route.walkS;
      for (const dir of ['left', 'right'] as const) {
        const m = a[dir];
        const on = !!t && t.dir === dir;
        m.setEnabled(on);
        if (!on) continue;
        const k = car ? 1 + Math.sin(this.t * 5) * 0.05 : 0.42;
        m.position.set(t.x, this.yAt(t.s) + 0.12, t.z);
        m.rotation.y = t.inYaw;
        m.scaling.set(k, 1, k);
      }
    });
    const next = upcoming[0] ?? route.turns.find((t) => t.s > s && t.s < s + 150);
    const show = !!next && route.mode === 'car' && next.s <= route.walkS && next.s - s > 4 && next.s - s < 110;
    this.sign.setEnabled(show);
    if (show) {
      this.drawSign(next.dir);
      this.sign.position.set(next.x, this.yAt(next.s) + 5.6 + Math.sin(this.t * 3) * 0.25, next.z);
    }
  }

  private drawSign(dir: TurnDir): void {
    if (dir === this.signDir) return;
    this.signDir = dir;
    const ctx = this.signTex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 128, 128);
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fillStyle = '#8b2ff5';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.save();
    if (dir === 'left') {
      ctx.translate(128, 0);
      ctx.scale(-1, 1);
    }
    ctx.beginPath();
    if (dir === 'uturn') {
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.moveTo(84, 100);
      ctx.lineTo(84, 52);
      ctx.arc(64, 52, 20, 0, Math.PI, true);
      ctx.lineTo(44, 66);
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(24, 62);
      ctx.lineTo(64, 62);
      ctx.lineTo(44, 92);
    } else {
      ctx.moveTo(34, 108);
      ctx.lineTo(34, 56);
      ctx.quadraticCurveTo(34, 40, 52, 40);
      ctx.lineTo(70, 40);
      ctx.lineTo(70, 20);
      ctx.lineTo(108, 50);
      ctx.lineTo(70, 80);
      ctx.lineTo(70, 62);
      ctx.lineTo(56, 62);
      ctx.lineTo(56, 108);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
    this.signTex.update();
  }

  private drawPin(target: NavTarget, dist: number): void {
    const d = dist < 10 ? Math.round(dist) : Math.round(dist / 5) * 5;
    const key = `${target.icon}|${d}`;
    if (key === this.pinKey) return;
    this.pinKey = key;
    const ctx = this.pinTex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 256, 320);
    ctx.beginPath();
    ctx.moveTo(128, 248);
    ctx.bezierCurveTo(70, 180, 34, 150, 34, 100);
    ctx.bezierCurveTo(34, 40, 76, 8, 128, 8);
    ctx.bezierCurveTo(180, 8, 222, 40, 222, 100);
    ctx.bezierCurveTo(222, 150, 186, 180, 128, 248);
    ctx.fillStyle = '#8b2ff5';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 98, 62, 0, Math.PI * 2);
    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    ctx.font = '82px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000';
    ctx.fillText(target.icon, 128, 104);
    ctx.fillStyle = '#3d126e';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    const x = 40,
      y = 252,
      w = 176,
      h = 60,
      r = 24;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.font = '800 40px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${d} m`, 128, y + h / 2 + 3);
    this.pinTex.update();
  }
}
