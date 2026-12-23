import type { RigidBody } from '@dimforge/rapier3d-compat';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { CarDef } from '../config/cars';
import { UPGRADES, paintColor } from '../config/tuning';
import type { CarSave } from '../core/save';
import { ContactTracker, damageTierOf, impactPoints, perfFor, type ImpactResult, type ImpactZone } from './carDamage';
import { buildCarModel, wheelPositions, WHEEL_R, type CarModel } from '../gfx/carModel';
import type { Mats } from '../gfx/materials';
import { signMaterial } from '../gfx/signs';
import { yawOf, type Physics } from '../physics/physics';

export interface DriveInput {
  throttle: number; // -1..1
  steer: number; // -1..1
  handbrake: boolean;
}

/** wysokość, na której rysowane jest auto (koła dopasowują się do nawierzchni) */
const ROOT_Y = 0.1;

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
  /** płynnie „wciskany” pedał gazu i hamulca */
  private thr = 0;
  private gripS = 0;
  /** hamuje (światła STOP) / jedzie do tyłu (światła cofania) */
  braking = false;
  reversing = false;
  private handbrake = false;
  /** wjechanie kołem na krawężnik (prędkość) – odbiera je Game: stuk i drgnięcie kamery */
  curbHit = 0;
  private curbKick = false;
  // zawieszenie: wysokość nawierzchni pod każdym kołem i sprężyna nadwozia
  private readonly wheelXZ: { x: number; z: number }[];
  private wheelH = [0.05, 0.05, 0.05, 0.05];
  private wheelY = [0.05, 0.05, 0.05, 0.05];
  private suspAt = { x: Infinity, z: Infinity, yaw: 0 };
  private susp = -0.05;
  private suspV = 0;
  private terrPitch = 0;
  private terrRoll = 0;
  private groundY = 0.05;
  private groundAtX = Infinity;
  private groundAtZ = Infinity;
  private mats: Mats;
  /** zgłasza nowe nadwozie (rejestracja cienia) */
  onBody: ((m: Mesh) => void) | null = null;

  constructor(public def: CarDef, private scene: Scene, mats: Mats, private phys: Physics, x: number, z: number, yaw: number, state: CarSave) {
    this.state = state;
    this.mats = mats;
    this.wheelXZ = wheelPositions(def);
    this.gripS = def.grip;
    // wysokich aut (terenówka, lodowóz) nie da się przeskoczyć
    this.body = phys.createCarBody(x, z, yaw, def.width / 2, def.length / 2, def.tall);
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
    tag.material = signMaterial(scene, `🔒 ${this.def.level ? `⭐${this.def.level} ` : ''}${this.def.price} 🪙`, '#1d3557', '#ffd166', 3.8);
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
    this.suspAt.x = Infinity;
    this.suspV = 0;
  }

  setOccupied(v: boolean): void {
    this.occupied = v;
    this.thr = 0;
    this.braking = this.reversing = this.handbrake = false;
    this.body.setLinearDamping(v ? 0.2 : 3);
    if (!v) this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  /**
   * Uderzenie w przewracany obiekt (latarnia, znak, kosz): bez fizycznej kolizji – tylko lekka utrata
   * prędkości i ewentualne zarysowanie. `dmg` to „siła” w m/s.
   */
  knock(slow: number, dmg: number, zone: ImpactZone): void {
    const v = this.body.linvel();
    const k = 1 - slow;
    this.body.setLinvel({ x: v.x * k, y: 0, z: v.z * k }, true);
    this.lastVx = v.x * k;
    this.lastVz = v.z * k;
    this.lastSetF *= k;
    this.lastSetL *= k;
    if (!this.occupied) return;
    this.lastImpact = Math.max(this.lastImpact, dmg);
    const res = impactPoints(dmg, zone);
    if (res) this.applyHit(res);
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
      this.thr = 0;
      this.braking = this.reversing = this.handbrake = false;
      return;
    }
    const maxRev = st.maxSpeed * 0.3;
    // pedał „wchodzi” płynnie (ok. 0,2 s), a puszcza od razu – łatwiej wyczuć auto
    const want = inp.throttle;
    if (want === 0 || (Math.sign(want) === Math.sign(this.thr) && Math.abs(want) < Math.abs(this.thr))) this.thr = want;
    else this.thr += (want - this.thr) * Math.min(1, dt * 9);
    const thr = this.thr;
    if (thr > 0) {
      if (f < -0.5) f += st.brake * thr * dt;
      else f += st.accel * thr * Math.max(0.12, 1 - Math.max(0, f) / st.maxSpeed) * dt;
    } else if (thr < 0) {
      if (f > 0.6) f += st.brake * thr * dt;
      else f += st.accel * 0.6 * thr * Math.max(0.1, 1 - -f / maxRev) * dt;
    } else {
      const drag = (1.6 + 0.012 * f * f) * dt;
      f -= Math.sign(f) * Math.min(Math.abs(f), drag);
    }
    if (inp.handbrake) f -= Math.sign(f) * Math.min(Math.abs(f), 9 * dt);
    // krawężnik lekko przyhamowuje
    if (this.curbKick) {
      this.curbKick = false;
      f *= 0.95;
    }
    f = Math.max(-maxRev, Math.min(st.maxSpeed, f));

    // ręczny: przyczepność spada od razu, a po puszczeniu wraca płynnie (bez szarpnięcia)
    const grip = inp.handbrake ? def.drift * (st.grip / def.grip) : st.grip;
    this.gripS = inp.handbrake ? grip : this.gripS + (grip - this.gripS) * Math.min(1, dt * 3.5);
    l *= Math.exp(-this.gripS * dt);
    // poślizg pod kontrolą: auto nie obróci się całkiem bokiem
    if (inp.handbrake) {
      const maxL = Math.abs(f) * 0.6 + 1.5;
      l = Math.max(-maxL, Math.min(maxL, l));
    }
    this.drifting = Math.abs(l) > 2.4 && Math.abs(f) > 6;
    this.handbrake = inp.handbrake;
    this.braking = inp.handbrake || (inp.throttle < 0 && f > 0.6) || (inp.throttle > 0 && f < -0.5);
    this.reversing = f < -0.4;

    const sf = 1 / (1 + Math.pow(Math.abs(f) / 14, 2));
    const maxSteer = def.steer * (0.3 + 0.7 * sf);
    const target = inp.steer * maxSteer;
    this.steerAngle += (target - this.steerAngle) * Math.min(1, dt * def.response);
    const wheelbase = def.length * 0.62;
    let yawRate = (f / wheelbase) * Math.tan(this.steerAngle);
    if (inp.handbrake) yawRate *= 1.5;
    const maxYaw = inp.handbrake ? 2.3 : 2.7;
    yawRate = Math.max(-maxYaw, Math.min(maxYaw, yawRate));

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
    const tp = Math.max(-0.07, Math.min(0.07, -accel * 0.004 * def.roll));
    const tr = Math.max(-0.1, Math.min(0.1, this.steerAngle * f * 0.012 * def.roll));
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
    r.position.set(x, ROOT_Y, z);
    r.rotation.y = yaw;
    this.updateSuspension(x, z, yaw, Math.min(dt, 0.05));
    // cień i snop świateł leżą na nawierzchni pod autem
    if (Math.abs(x - this.groundAtX) + Math.abs(z - this.groundAtZ) > 0.4) {
      this.groundAtX = x;
      this.groundAtZ = z;
      this.groundY = this.phys.groundAt(x, z, 0.3, true);
    }
    this.model.blob.position.y = this.groundY - ROOT_Y + 0.012;
    this.model.beam.position.y = this.groundY - ROOT_Y + 0.035;
    const beamOn = this.occupied && this.mats.night > 0.05;
    if (this.model.beam.isEnabled() !== beamOn) this.model.beam.setEnabled(beamOn);
    this.model.tilt.position.y = this.susp;
    this.model.tilt.rotation.x = this.tiltPitch + this.terrPitch;
    this.model.tilt.rotation.z = this.tiltRoll + this.terrRoll;
    this.model.setLamps(this.occupied && this.braking, this.occupied && this.reversing);
    const spin = (this.speed * dt) / WHEEL_R;
    this.model.wheels.forEach((w, i) => {
      // zablokowane ręcznym tylne koła się nie kręcą
      if (w.front || !this.handbrake) w.spin.rotation.x += spin;
      if (w.front) w.pivot.rotation.y = this.steerAngle;
      w.pivot.position.y = WHEEL_R + this.wheelY[i] - ROOT_Y;
    });
  }

  /** koła leżą na nawierzchni (krawężniki), a nadwozie kołysze się na sprężynie */
  private updateSuspension(x: number, z: number, yaw: number, dt: number): void {
    const at = this.suspAt;
    if (Math.abs(x - at.x) + Math.abs(z - at.z) > 0.12 || Math.abs(yaw - at.yaw) > 0.04) {
      const first = at.x === Infinity;
      at.x = x;
      at.z = z;
      at.yaw = yaw;
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      this.wheelXZ.forEach((w, i) => {
        const h = this.phys.groundAt(x + c * w.x + s * w.z, z - s * w.x + c * w.z, 0.32, true);
        if (!first && h - this.wheelH[i] > 0.05 && Math.abs(this.speed) > 3) {
          this.curbHit = Math.max(this.curbHit, Math.abs(this.speed));
          this.curbKick = true;
        }
        this.wheelH[i] = h;
        if (first) this.wheelY[i] = h;
      });
      if (first) this.susp = (this.wheelH.reduce((a, b) => a + b, 0) / 4 - ROOT_Y) * 1;
    }
    const k = Math.min(1, dt * 25);
    for (let i = 0; i < 4; i++) this.wheelY[i] += (this.wheelH[i] - this.wheelY[i]) * k;
    const [fl, fr, rl, rr] = this.wheelH;
    const target = (fl + fr + rl + rr) / 4 - ROOT_Y;
    const stiff = this.def.spring;
    this.suspV += (-(this.susp - target) * stiff - this.suspV * 0.7 * Math.sqrt(stiff)) * dt;
    this.susp += this.suspV * dt;
    const s2 = Math.min(1, dt * 10);
    this.terrPitch += (Math.atan2((rl + rr - fl - fr) / 2, this.def.length * 0.6) - this.terrPitch) * s2;
    this.terrRoll += (Math.atan2((fr + rr - fl - rl) / 2, this.def.width) - this.terrRoll) * s2;
  }

  /** punkt w układzie auta -> świat */
  local(lx: number, lz: number): { x: number; z: number } {
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw);
    return { x: this.x + c * lx + s * lz, z: this.z - s * lx + c * lz };
  }
}
