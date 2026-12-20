import type { RigidBody } from '@dimforge/rapier3d-compat';
import { Mesh, MeshBuilder, Scene } from '@babylonjs/core';
import type { CarDef } from '../config/cars';
import { buildCarModel, WHEEL_R, type CarModel } from '../gfx/carModel';
import type { Mats } from '../gfx/materials';
import { signMaterial } from '../gfx/signs';
import { yawOf, type Physics } from '../physics/physics';

export interface DriveInput {
  throttle: number; // -1..1
  steer: number; // -1..1
  handbrake: boolean;
}

/** Samochód: model 3D + arcade'owa fizyka na bryle Rapier. */
export class Car {
  body: RigidBody;
  model: CarModel;
  yaw = 0;
  speed = 0; // prędkość do przodu (m/s, ze znakiem)
  latSpeed = 0;
  steerAngle = 0;
  occupied = false;
  locked = false;
  x = 0;
  z = 0;
  /** pojawia się przy gwałtownym uderzeniu */
  lastImpact = 0;
  drifting = false;
  private lastSetF = 0;
  private tiltPitch = 0;
  private tiltRoll = 0;
  private lastF = 0;
  private px = 0;
  private pz = 0;
  private py = 0;
  private cx = 0;
  private cz = 0;
  private cy = 0;
  private lockTag: Mesh | null = null;

  constructor(public def: CarDef, scene: Scene, mats: Mats, private phys: Physics, x: number, z: number, yaw: number) {
    this.body = phys.createCarBody(x, z, yaw, def.width / 2, def.length / 2);
    this.model = buildCarModel(scene, mats, def, def.id);
    this.yaw = yaw;
    this.x = this.px = this.cx = x;
    this.z = this.pz = this.cz = z;
    this.py = this.cy = yaw;
    this.body.setLinearDamping(3);
    this.makeLockTag(scene);
  }

  private makeLockTag(scene: Scene): void {
    const tag = MeshBuilder.CreatePlane(this.def.id + '_tag', { width: 3.4, height: 0.9 }, scene);
    tag.material = signMaterial(scene, `🔒 ${this.def.price} 🪙`, '#1d3557', '#ffd166', 3.8);
    tag.billboardMode = Mesh.BILLBOARDMODE_Y;
    tag.parent = this.model.root;
    tag.position.set(0, 2.6, 0);
    tag.isPickable = false;
    this.lockTag = tag;
  }

  setLocked(v: boolean): void {
    this.locked = v;
    this.lockTag?.setEnabled(v);
  }

  teleport(x: number, z: number, yaw: number): void {
    this.body.setTranslation({ x, y: 0.62, z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.yaw = yaw;
    this.speed = 0;
    this.x = this.px = this.cx = x;
    this.z = this.pz = this.cz = z;
    this.py = this.cy = yaw;
  }

  setOccupied(v: boolean): void {
    this.occupied = v;
    this.body.setLinearDamping(v ? 0.2 : 3);
    if (!v) this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  /** przed krokiem fizyki */
  preStep(inp: DriveInput | null, dt: number): void {
    const def = this.def;
    const lv = this.body.linvel();
    const fx = Math.sin(this.yaw),
      fz = Math.cos(this.yaw);
    const rx = Math.cos(this.yaw),
      rz = -Math.sin(this.yaw);
    let f = lv.x * fx + lv.z * fz;
    let l = lv.x * rx + lv.z * rz;

    // wykrywanie uderzeń (spadek prędkości względem tego, co ustawiliśmy)
    if (this.occupied) {
      const drop = this.lastSetF - f;
      if (drop > 5) this.lastImpact = drop;
    }

    if (!this.occupied || !inp) {
      this.speed = f;
      this.latSpeed = l;
      this.lastSetF = f;
      this.drifting = false;
      return;
    }
    const maxRev = def.maxSpeed * 0.3;
    if (inp.throttle > 0) {
      if (f < -0.5) f += def.brake * dt;
      else f += def.accel * Math.max(0.12, 1 - Math.max(0, f) / def.maxSpeed) * dt;
    } else if (inp.throttle < 0) {
      if (f > 0.6) f -= def.brake * dt;
      else f -= def.accel * 0.6 * Math.max(0.1, 1 - -f / maxRev) * dt;
    } else {
      const drag = (1.6 + 0.012 * f * f) * dt;
      f -= Math.sign(f) * Math.min(Math.abs(f), drag);
    }
    if (inp.handbrake) f -= Math.sign(f) * Math.min(Math.abs(f), 9 * dt);
    f = Math.max(-maxRev, Math.min(def.maxSpeed, f));

    const gk = inp.handbrake ? 1.4 : def.grip;
    l *= Math.exp(-gk * dt);
    this.drifting = Math.abs(l) > 3.2 && Math.abs(f) > 6;

    const sf = 1 / (1 + Math.pow(Math.abs(f) / 14, 2));
    const maxSteer = def.steer * (0.3 + 0.7 * sf);
    const target = inp.steer * maxSteer;
    this.steerAngle += (target - this.steerAngle) * Math.min(1, dt * 9);
    const wheelbase = def.length * 0.62;
    let yawRate = (f / wheelbase) * Math.tan(this.steerAngle);
    if (inp.handbrake) yawRate *= 1.55;
    yawRate = Math.max(-2.7, Math.min(2.7, yawRate));

    this.body.setAngvel({ x: 0, y: yawRate, z: 0 }, true);
    this.body.setLinvel({ x: fx * f + rx * l, y: 0, z: fz * f + rz * l }, true);
    this.speed = f;
    this.latSpeed = l;
    this.lastSetF = f;
    // przechyły
    const accel = (f - this.lastF) / Math.max(dt, 1e-4);
    this.lastF = f;
    const tp = Math.max(-0.07, Math.min(0.07, -accel * 0.004));
    const tr = Math.max(-0.1, Math.min(0.1, this.steerAngle * f * 0.012));
    this.tiltPitch += (tp - this.tiltPitch) * Math.min(1, dt * 6);
    this.tiltRoll += (tr - this.tiltRoll) * Math.min(1, dt * 6);
  }

  postStep(): void {
    this.px = this.cx;
    this.pz = this.cz;
    this.py = this.cy;
    const t = this.body.translation();
    this.yaw = yawOf(this.body.rotation());
    this.cx = t.x;
    this.cz = t.z;
    this.cy = this.yaw;
    this.x = t.x;
    this.z = t.z;
  }

  render(alpha: number, dt: number): void {
    const x = this.px + (this.cx - this.px) * alpha;
    const z = this.pz + (this.cz - this.pz) * alpha;
    let dy = this.cy - this.py;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const yaw = this.py + dy * alpha;
    const r = this.model.root;
    r.position.set(x, 0.1, z);
    r.rotation.y = yaw;
    this.model.tilt.rotation.x = this.tiltPitch;
    this.model.tilt.rotation.z = this.tiltRoll;
    const spin = (this.speed * dt) / WHEEL_R;
    for (const w of this.model.wheels) {
      w.spin.rotation.x += spin;
      if (w.front) w.pivot.rotation.y = this.steerAngle;
    }
  }

  /** punkt w układzie auta -> świat */
  local(lx: number, lz: number): { x: number; z: number } {
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw);
    return { x: this.x + c * lx + s * lz, z: this.z - s * lx + c * lz };
  }
}
