/**
 * Wygląd ruchu: auta AI i przechodnie jako instancje kilku wzorców (stała, mała liczba rysowań
 * niezależnie od liczby aut i ludzi). Zapisujemy tylko macierze widocznych w tej klatce.
 */
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Scene } from '@babylonjs/core/scene';
import { carBodyGeo, wheelGeo, wheelPositions, WHEEL_R, type CarSpec } from '../gfx/carModel';
import { Geo } from '../gfx/geo';
import type { Mats } from '../gfx/materials';
import { pedestrianGeo, type CharStyle } from '../entities/character';
import type { Ped } from './peds';

export const CAR_STYLES: (CarSpec & { taxi?: boolean })[] = [
  { style: 'hatch', length: 3.9, width: 1.85, body: '#e63946', accent: '#f1faee' },
  { style: 'sedan', length: 4.4, width: 1.95, body: '#457b9d', accent: '#1d3557' },
  { style: 'hatch', length: 3.9, width: 1.85, body: '#2a9d8f', accent: '#e9f5db' },
  { style: 'sedan', length: 4.4, width: 1.95, body: '#eef1f4', accent: '#adb5bd' },
  { style: 'sedan', length: 4.4, width: 1.95, body: '#ffbe0b', accent: '#212529', taxi: true },
  { style: 'sport', length: 4.3, width: 1.95, body: '#7b2cbf', accent: '#ffd166' },
  { style: 'sedan', length: 4.4, width: 1.95, body: '#495057', accent: '#ced4da' },
  { style: 'hatch', length: 3.9, width: 1.85, body: '#ff70a6', accent: '#ffffff' },
];

const PED_STYLES: CharStyle[] = [
  { shirt: '#457b9d', pants: '#343a40', skin: '#f2c19b', hair: '#3b2a1a', shoes: '#212529' },
  { shirt: '#ffca3a', pants: '#1d3557', skin: '#c68863', hair: '#1b1b1b', shoes: '#ffffff', cap: '#2a9d8f' },
  { shirt: '#ff70a6', pants: '#8d6e63', skin: '#f6d0b1', hair: '#a0522d', shoes: '#e63946' },
  { shirt: '#2a9d8f', pants: '#2b59c3', skin: '#8d5524', hair: '#111111', shoes: '#f1faee' },
  { shirt: '#f1faee', pants: '#c92a2a', skin: '#eab38a', hair: '#e0b15a', shoes: '#343a40', cap: '#7b2cbf' },
];

/** wymiary, dla których powstały wspólne siatki świateł i cieni (inne auta – przez skalę) */
const W0 = 1.9;
const L0 = 4.2;

interface Pool {
  mesh: Mesh;
  buf: Float32Array;
  n: number;
}

export interface CarPose {
  x: number;
  z: number;
  yaw: number;
  variant: number;
  odo: number;
  steer: number;
  braking: boolean;
}

const TMP = new Matrix();
const Q = new Quaternion();
const S = new Vector3();
const P = new Vector3();

function put(pool: Pool, x: number, y: number, z: number, yaw: number, pitch = 0, sx = 1, sy = 1, sz = 1): void {
  if (pool.n * 16 >= pool.buf.length) return;
  Quaternion.RotationYawPitchRollToRef(yaw, pitch, 0, Q);
  Matrix.ComposeToRef(S.set(sx, sy, sz), Q, P.set(x, y, z), TMP);
  TMP.copyToArray(pool.buf, pool.n * 16);
  pool.n++;
}

export class TrafficView {
  private bodies: Pool[];
  private wheels: Pool;
  private lights: Pool;
  private brakes: Pool;
  private beams: Pool;
  private carBlobs: Pool;
  private torsos: Pool[];
  private arms: Pool[];
  private legs: Pool[];
  private pedBlobs: Pool;
  private all: Pool[] = [];

  constructor(private scene: Scene, mats: Mats) {
    const pool = (name: string, geo: Geo, mat: Material, cap: number, receive = false): Pool => {
      const mesh = geo.toMesh(name, this.scene, mat, { receive })!;
      // instancje są rozrzucone po całym mieście – nie odcinamy ich jednym prostopadłościanem
      mesh.alwaysSelectAsActiveMesh = true;
      const buf = new Float32Array(cap * 16);
      mesh.thinInstanceSetBuffer('matrix', buf, 16, false);
      mesh.thinInstanceCount = 0;
      mesh.setEnabled(false);
      const p = { mesh, buf, n: 0 };
      this.all.push(p);
      return p;
    };
    this.bodies = CAR_STYLES.map((s, i) => {
      const g = new Geo(),
        glow = new Geo(),
        glass = new Geo();
      carBodyGeo(g, glow, s, {}, glass);
      g.append(glass, [0.24, 0.3, 0.4]);
      if (s.taxi) {
        g.box(0, 1.5, -0.3, 0.6, 0.2, 0.3, '#ffffff');
        g.box(0, 1.56, -0.3, 0.62, 0.08, 0.31, '#212529');
      }
      return pool(`ai_car_${i}`, g, mats.carGloss, 24, true);
    });
    const wg = new Geo();
    wheelGeo(wg, 0);
    this.wheels = pool('ai_wheels', wg, mats.flat, 24 * 4);
    const lg = new Geo(),
      br = new Geo();
    for (const sx of [-1, 1]) {
      lg.box(sx * (W0 / 2 - 0.34), 0.56, L0 / 2 + 0.02, 0.34, 0.15, 0.04, '#fff6b0');
      lg.box(sx * (W0 / 2 - 0.3), 0.56, -L0 / 2 - 0.02, 0.34, 0.14, 0.04, '#b81f26');
      br.box(sx * (W0 / 2 - 0.3), 0.54, -L0 / 2 - 0.035, 0.4, 0.19, 0.03, '#ff4a3d');
    }
    this.lights = pool('ai_lights_glow', lg, mats.glow, 24);
    this.brakes = pool('ai_brake_glow', br, mats.glow, 24);
    this.beams = pool('ai_beam', new Geo().decal(5.2, 10, 0, L0 / 2 + 4.9), mats.headBeam, 24);
    this.beams.mesh.alphaIndex = 1;
    this.carBlobs = pool('ai_blob', new Geo().decal(W0 + 0.75, L0 + 0.75), mats.blobCar, 24);
    this.carBlobs.mesh.alphaIndex = 0;

    const parts = PED_STYLES.map((s) => pedestrianGeo(s));
    this.torsos = parts.map((p, i) => pool(`ped_body_${i}`, p.body, mats.flat, 40));
    this.arms = parts.map((p, i) => pool(`ped_arm_${i}`, p.arm, mats.flat, 80));
    this.legs = parts.map((p, i) => pool(`ped_leg_${i}`, p.leg, mats.flat, 80));
    this.pedBlobs = pool('ped_blob', new Geo().decal(0.85, 0.85), mats.blobRound, 40);
  }

  get pedStyleCount(): number {
    return PED_STYLES.length;
  }

  /** siatki, które mają rzucać cień */
  casters(): Mesh[] {
    return [...this.bodies, ...this.torsos].map((p) => p.mesh);
  }

  meshCount(): number {
    return this.all.filter((p) => p.mesh.isEnabled()).length;
  }

  draw(cars: CarPose[], peds: Ped[], night: boolean, camX: number, camZ: number, ground: (x: number, z: number) => number): void {
    for (const p of this.all) p.n = 0;
    const far = 230 * 230;
    for (const c of cars) {
      if ((c.x - camX) ** 2 + (c.z - camZ) ** 2 > far) continue;
      const s = CAR_STYLES[c.variant];
      const sx = s.width / W0,
        sz = s.length / L0;
      put(this.bodies[c.variant], c.x, 0.1, c.z, c.yaw);
      put(this.lights, c.x, 0.1, c.z, c.yaw, 0, sx, 1, sz);
      if (c.braking) put(this.brakes, c.x, 0.1, c.z, c.yaw, 0, sx, 1, sz);
      if (night) put(this.beams, c.x, 0.085, c.z, c.yaw, 0, sx, 1, sz);
      put(this.carBlobs, c.x, 0.062, c.z, c.yaw, 0, sx, 1, sz);
      const cs = Math.cos(c.yaw),
        sn = Math.sin(c.yaw);
      const spin = c.odo / WHEEL_R;
      wheelPositions(s).forEach((w, i) => put(this.wheels, c.x + cs * w.x + sn * w.z, 0.05 + WHEEL_R, c.z - sn * w.x + cs * w.z, c.yaw + (i < 2 ? c.steer : 0), spin));
    }
    for (const p of peds) {
      if ((p.x - camX) ** 2 + (p.z - camZ) ** 2 > 130 * 130) continue;
      const v = p.variant % PED_STYLES.length;
      const k = p.scale;
      const amp = Math.min(1, p.v / 1.2);
      const swing = Math.sin(p.phase) * 0.55 * amp;
      const y = ground(p.x, p.z);
      const bob = Math.abs(Math.cos(p.phase)) * 0.045 * amp;
      const cs = Math.cos(p.yaw),
        sn = Math.sin(p.yaw);
      put(this.torsos[v], p.x, y + bob, p.z, p.yaw, 0, k, k, k);
      for (const side of [-1, 1]) {
        const ax = side * 0.33 * k,
          lx = side * 0.13 * k;
        put(this.arms[v], p.x + cs * ax, y + 1.05 * k + bob, p.z - sn * ax, p.yaw, -side * swing, k, k, k);
        put(this.legs[v], p.x + cs * lx, y + 0.58 * k + bob, p.z - sn * lx, p.yaw, side * swing, k, k, k);
      }
      put(this.pedBlobs, p.x, y + 0.016, p.z, 0, 0, k, 1, k);
    }
    for (const p of this.all) {
      const on = p.n > 0;
      if (p.mesh.isEnabled() !== on) p.mesh.setEnabled(on);
      p.mesh.thinInstanceCount = p.n;
      if (on) p.mesh.thinInstanceBufferUpdated('matrix');
    }
  }
}
