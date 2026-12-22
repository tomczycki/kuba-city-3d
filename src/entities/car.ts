import type { RigidBody } from '@dimforge/rapier3d-compat';
import { Color4, DynamicTexture, Mesh, MeshBuilder, ParticleSystem, Scene, Vector3 } from '@babylonjs/core';
import type { CarDef } from '../config/cars';
import { UPGRADES, paintColor } from '../config/tuning';
import type { CarSave } from '../core/save';
import { ContactTracker, damageTierOf, perfFor, type ImpactResult } from './carDamage';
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
  /** stan techniczny 0–100 i tuning (zapisywane osobno dla każdego auta) */
  state: CarSave;
  /** ostatnie naliczone uszkodzenie (odbiera je Game: dźwięk, napis) */
  hit: ImpactResult | null = null;
  private tracker = new ContactTracker();
  private lastSetL = 0;
  private lastVx = 0;
  private lastVz = 0;
  private smoke: ParticleSystem | null = null;
  private lastTier = -1;
  /** wywoływane przy zmianie stanu auta (zapis) */
  onChange: (() => void) | null = null;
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
  private groundY = 0.05;
  private groundAtX = Infinity;
  private groundAtZ = Infinity;
  private mats: Mats;
  /** zgłasza nowe nadwozie (rejestracja cienia) */
  onBody: ((m: Mesh) => void) | null = null;

  constructor(public def: CarDef, private scene: Scene, mats: Mats, private phys: Physics, x: number, z: number, yaw: number, state: CarSave) {
    this.state = state;
    this.mats = mats;
    this.body = phys.createCarBody(x, z, yaw, def.width / 2, def.length / 2);
    this.model = buildCarModel(scene, mats, { ...def, body: paintColor(state.mods.paint) }, def.id, state.mods.plate);
    this.model.onRebuild = (body) => this.onBody?.(body);
    this.refreshLook();
    this.setupSmoke();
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

  get hp(): number {
    return this.state.hp;
  }

  /** parametry jazdy: bazowe × tuning × stan techniczny */
  stats() {
    const m = this.state.mods;
    const perf = perfFor(this.state.hp);
    const up = (k: 'engine' | 'brakes' | 'grip') => 1 + m[k] * (UPGRADES.find((u) => u.kind === k)?.perLevel ?? 0);
    let maxSpeed = this.def.maxSpeed * up('engine') * perf.speed;
    if (perf.cap !== null) maxSpeed = Math.min(maxSpeed, perf.cap);
    return {
      maxSpeed,
      accel: this.def.accel * (1 + m.engine * 0.1) * perf.accel,
      brake: this.def.brake * up('brakes'),
      grip: this.def.grip * up('grip'),
      perf,
    };
  }

  /** przebuduj wygląd (tuning/uszkodzenia) i dym */
  refreshLook(): void {
    this.model.apply({ mods: this.state.mods, hp: this.state.hp });
    const tier = damageTierOf(this.state.hp);
    this.lastTier = tier;
    this.updateSmoke();
  }

  setHp(hp: number): void {
    const before = damageTierOf(this.state.hp);
    this.state.hp = Math.max(0, Math.min(100, Math.round(hp)));
    if (damageTierOf(this.state.hp) !== before || this.state.hp <= 45) this.refreshLook();
    else this.updateSmoke();
    this.onChange?.();
  }

  repair(): void {
    this.state.hp = 100;
    this.refreshLook();
    this.onChange?.();
  }

  private setupSmoke(): void {
    const tex = new DynamicTexture('smoke_' + this.def.id, { width: 64, height: 64 }, this.scene, true);
    const c = tex.getContext() as unknown as CanvasRenderingContext2D;
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    tex.hasAlpha = true;
    tex.update();
    const ps = new ParticleSystem('smokeps_' + this.def.id, 70, this.scene);
    ps.particleTexture = tex;
    ps.emitter = this.model.smokeAnchor;
    ps.minEmitBox = new Vector3(-0.25, 0, -0.2);
    ps.maxEmitBox = new Vector3(0.25, 0, 0.2);
    ps.direction1 = new Vector3(-0.25, 1, -0.25);
    ps.direction2 = new Vector3(0.25, 1.7, 0.25);
    ps.gravity = new Vector3(0, 0.6, 0);
    ps.minLifeTime = 0.6;
    ps.maxLifeTime = 1.4;
    ps.minSize = 0.2;
    ps.maxSize = 0.45;
    ps.minEmitPower = 0.5;
    ps.maxEmitPower = 1.2;
    ps.color1 = new Color4(0.85, 0.85, 0.88, 0.55);
    ps.color2 = new Color4(0.55, 0.55, 0.6, 0.45);
    ps.colorDead = new Color4(0.7, 0.7, 0.75, 0);
    ps.addSizeGradient(0, 0.4);
    ps.addSizeGradient(1, 1.3);
    ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    ps.emitRate = 0;
    ps.updateSpeed = 0.02;
    ps.isLocal = false;
    this.smoke = ps;
    this.updateSmoke();
  }

  /** delikatna para spod maski przy dużych uszkodzeniach (bez ognia i wybuchów) */
  private updateSmoke(): void {
    const ps = this.smoke;
    if (!ps) return;
    const hp = this.state.hp;
    if (hp <= 30) {
      ps.emitRate = 6 + ((30 - hp) / 30) * 12;
      if (hp === 0) {
        ps.color1 = new Color4(0.45, 0.45, 0.5, 0.6);
        ps.color2 = new Color4(0.3, 0.3, 0.35, 0.5);
      } else {
        ps.color1 = new Color4(0.9, 0.9, 0.92, 0.5);
        ps.color2 = new Color4(0.6, 0.6, 0.65, 0.4);
      }
      if (!ps.isStarted()) ps.start();
    } else if (ps.isStarted()) ps.stop();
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

  private applyHit(r: ImpactResult): void {
    if (r.points > 0) this.setHp(this.state.hp - r.points);
    this.hit = r;
  }

  /** przed krokiem fizyki */
  preStep(inp: DriveInput | null, dt: number): void {
    const def = this.def;
    const st = this.stats();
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
      // uszkodzenia: spadek prędkości wzdłuż i w poprzek auta (miejsce uderzenia)
      // impuls zderzenia = różnica między prędkością ustawioną w poprzednim kroku a obecną (niezależnie od obrotu auta)
      const jx = lv.x - this.lastVx,
        jz = lv.z - this.lastVz;
      const jf = jx * fx + jz * fz; // wzdłuż auta
      const jl = jx * rx + jz * rz; // w poprzek (prawo +)
      const dv = Math.hypot(jx, jz);
      const zone = Math.abs(jf) >= Math.abs(jl) ? (jf < 0 ? 'front' : 'rear') : jl > 0 ? 'left' : 'right';
      const res = this.tracker.update(dt, dv, zone);
      if (res) this.applyHit(res);
    }

    if (!this.occupied || !inp) {
      this.speed = f;
      this.latSpeed = l;
      this.lastSetF = f;
      this.lastSetL = l;
      this.lastVx = lv.x;
      this.lastVz = lv.z;
      this.drifting = false;
      return;
    }
    const maxRev = st.maxSpeed * 0.3;
    if (inp.throttle > 0) {
      if (f < -0.5) f += st.brake * dt;
      else f += st.accel * Math.max(0.12, 1 - Math.max(0, f) / st.maxSpeed) * dt;
    } else if (inp.throttle < 0) {
      if (f > 0.6) f -= st.brake * dt;
      else f -= st.accel * 0.6 * Math.max(0.1, 1 - -f / maxRev) * dt;
    } else {
      const drag = (1.6 + 0.012 * f * f) * dt;
      f -= Math.sign(f) * Math.min(Math.abs(f), drag);
    }
    if (inp.handbrake) f -= Math.sign(f) * Math.min(Math.abs(f), 9 * dt);
    f = Math.max(-maxRev, Math.min(st.maxSpeed, f));

    const gk = inp.handbrake ? 1.4 : st.grip;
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
    this.lastVx = fx * f + rx * l;
    this.lastVz = fz * f + rz * l;
    this.speed = f;
    this.latSpeed = l;
    this.lastSetF = f;
    this.lastSetL = l;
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
    // cień i snop świateł leżą na nawierzchni pod autem
    if (Math.abs(x - this.groundAtX) + Math.abs(z - this.groundAtZ) > 0.4) {
      this.groundAtX = x;
      this.groundAtZ = z;
      this.groundY = this.phys.groundAt(x, z, 0.3, true);
    }
    this.model.blob.position.y = this.groundY - 0.1 + 0.012;
    this.model.beam.position.y = this.groundY - 0.1 + 0.035;
    const beamOn = this.occupied && this.mats.night > 0.05;
    if (this.model.beam.isEnabled() !== beamOn) this.model.beam.setEnabled(beamOn);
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
