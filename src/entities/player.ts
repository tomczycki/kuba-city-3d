import type { RigidBody } from '@dimforge/rapier3d-compat';
import { Scene } from '@babylonjs/core/scene';
import { CAR_STAND_TOP } from '../physics/physics';
import type { Input } from '../core/input';
import type { Mats } from '../gfx/materials';
import type { Physics } from '../physics/physics';
import type { PlayerLook } from '../core/look';
import { applyPose, buildCharacter, emptyPose, mixPose, walkPose, type CharModel, type Pose } from './character';

const WALK = 3.8;
const RUN = 8.0;
const TURN = 2.7;
const STICK_TURN = 11; // rad/s – obrót w stronę wychylonej gałki
const STEP = 0.32; // największy próg pokonywany bez skoku (krawężnik 15 cm, schodek 14 cm)
const JUMP_V = 6.9; // skok ≈ 1,4 m
const GRAV = 17;
const BASE_Y = 0.12;

/** Gracz pieszo: sterowanie WASD (A/D obraca postać), Shift = bieg. */
export class Player {
  body: RigidBody;
  model: CharModel;
  yaw = 0;
  speed = 0;
  private phase = 0;
  active = true;
  /** animacja wsiadania/wysiadania: ruch między punktem, drzwiami i fotelem auta */
  private anim: { t: number; dur: number; fx: number; fz: number; dx: number; dz: number; sx: number; sz: number; yaw: number; kind: 'in' | 'out'; step: ((k: number) => void) | null; done: (() => void) | null } | null = null;
  /** wysokość stóp (fizyczna) i jej wygładzona wartość do rysowania */
  feetY = BASE_Y;
  visY = BASE_Y;
  private vy = 0;
  grounded = true;
  private jumpQ = false;
  private groupsKey = -1;
  /** powierzchnie samochodów, na które można wskoczyć */
  carSurfaces: (() => { x: number; z: number; yaw: number; w: number; l: number }[]) | null = null;
  private idleT = 0;
  // płynne przejścia animacji: waga skoku, lądowanie, „rozglądanie się”
  private airW = 0;
  private landT = 0;
  private fallSpeed = 0;
  private lookAt = 0;
  private lookT = 0;
  private waveT = 0;
  /** miękkie lądowanie po upadku (prędkość) – Game: stuk i kurz */
  landed = 0;
  private mats: Mats;
  private scene: Scene;
  /** nowe siatki po zmianie stroju (cienie) */
  onRebuild: ((root: CharModel['root']) => void) | null = null;
  // interpolacja
  private px = 0;
  private pz = 0;
  private cx = 0;
  private cz = 0;
  private pyaw = 0;
  private cyaw = 0;
  x = 0;
  z = 0;

  constructor(scene: Scene, mats: Mats, private phys: Physics, x: number, z: number, yaw: number, look: PlayerLook) {
    this.scene = scene;
    this.mats = mats;
    this.body = phys.createPlayerBody(x, z);
    this.model = this.build(look);
    this.yaw = yaw;
    this.x = this.px = this.cx = x;
    this.z = this.pz = this.cz = z;
    this.pyaw = this.cyaw = yaw;
    this.feetY = this.visY = phys.groundAt(x, z, 3);
    this.body.setTranslation({ x, y: this.feetY + 0.85, z }, true);
  }

  private build(look: PlayerLook): CharModel {
    return buildCharacter(this.scene, this.mats, { ...look, skin: '#f2c19b', hair: '#4a2c17' }, 'kuba', true);
  }

  /** zmiana stroju: siatki budowane na nowo, położenie i widoczność zostają */
  setLook(look: PlayerLook): void {
    const old = this.model.root;
    const next = this.build(look);
    next.root.position.copyFrom(old.position);
    next.root.rotation.y = old.rotation.y;
    next.root.setEnabled(old.isEnabled());
    old.dispose();
    this.model = next;
    this.onRebuild?.(next.root);
  }

  /** zatrzymuje w miejscu (np. gdy otwieramy okno wyglądu) */
  halt(): void {
    this.speed = 0;
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  /** obrót w miejscu (bez kroku fizyki) */
  face(yaw: number): void {
    this.yaw = this.pyaw = this.cyaw = yaw;
  }

  setActive(on: boolean): void {
    this.active = on;
    this.body.setEnabled(on);
    this.model.root.setEnabled(on);
    if (!on) this.speed = 0;
  }

  teleport(x: number, z: number, yaw: number): void {
    this.feetY = this.visY = this.phys.groundAt(x, z, 3);
    this.vy = 0;
    this.grounded = true;
    this.body.setTranslation({ x, y: this.feetY + 0.85, z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.yaw = yaw;
    this.x = this.px = this.cx = x;
    this.z = this.pz = this.cz = z;
    this.pyaw = this.cyaw = yaw;
  }

  /** wołane przed krokiem fizyki; camYaw – kierunek kamery (dla gałki dotykowej) */
  preStep(input: Input, dt: number, locked: boolean, camYaw = this.yaw): void {
    if (!this.active) return;
    const st = input.stick;
    const mag = locked || !st.active ? 0 : Math.min(1, Math.hypot(st.x, st.y));
    let target: number;
    if (mag > 0.18) {
      // gałka: kierunek względem kamery – postać obraca się w tę stronę i idzie
      const want = camYaw + Math.atan2(st.x, st.y);
      const diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.yaw += Math.max(-STICK_TURN * dt, Math.min(STICK_TURN * dt, diff));
      const k = Math.max(0.35, Math.min(1, (mag - 0.18) / 0.55));
      target = (input.isDown('shift') ? RUN : WALK) * k * (Math.abs(diff) > 1.8 ? 0.3 : 1);
    } else {
      const turn = locked ? 0 : input.axis(['a', 'arrowleft'], ['d', 'arrowright']);
      const fwd = locked ? 0 : input.axis(['s', 'arrowdown'], ['w', 'arrowup']);
      const run = input.isDown('shift') && fwd > 0;
      this.yaw += turn * TURN * dt * (run ? 0.85 : 1);
      target = fwd > 0 ? (run ? RUN : WALK) : fwd < 0 ? -2.0 : 0;
    }
    target *= this.grounded ? 1 : 0.75;
    this.speed += (target - this.speed) * Math.min(1, dt * 10);
    const v = { x: Math.sin(this.yaw) * this.speed, y: 0, z: Math.cos(this.yaw) * this.speed };
    this.body.setLinvel(v, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.vertical(dt);
  }

  get animating(): boolean {
    return !!this.anim;
  }

  /**
   * Wsiadanie („in”): (fx,fz) → drzwi (dx,dz) → fotel (sx,sz). Wysiadanie („out”): fotel → drzwi → (fx,fz).
   * `step(k)` dostaje postęp 0..1 (drzwi auta); po zakończeniu woła done.
   */
  playSeat(kind: 'in' | 'out', f: { x: number; z: number }, door: { x: number; z: number }, seat: { x: number; z: number }, yaw: number, step?: (k: number) => void, done?: () => void): void {
    this.anim = { t: 0, dur: 0.75, fx: f.x, fz: f.z, dx: door.x, dz: door.z, sx: seat.x, sz: seat.z, yaw, kind, step: step ?? null, done: done ?? null };
  }

  /** prośba o skok (wykonywana w kroku fizyki) */
  jump(): boolean {
    if (!this.active || !this.grounded) return false;
    this.jumpQ = true;
    return true;
  }

  get airborne(): boolean {
    return !this.grounded;
  }

  /** wysokość podłoża pod punktem: powierzchnie świata + dachy samochodów */
  private groundUnder(x: number, z: number, maxTop: number): number {
    let best = this.phys.groundAt(x, z, maxTop);
    if (this.carSurfaces && CAR_STAND_TOP <= maxTop && CAR_STAND_TOP > best) {
      for (const c of this.carSurfaces()) {
        const dx = x - c.x,
          dz = z - c.z;
        const cs = Math.cos(c.yaw),
          sn = Math.sin(c.yaw);
        const lx = cs * dx - sn * dz,
          lz = sn * dx + cs * dz;
        if (Math.abs(lx) <= c.w / 2 && Math.abs(lz) <= c.l / 2) best = CAR_STAND_TOP;
      }
    }
    return best;
  }

  /** pionowy ruch gracza (krok stały): chodzenie po krawężnikach i schodach, skok, spadanie */
  private vertical(dt: number): void {
    const t = this.body.translation();
    const prev = this.feetY;
    if (this.jumpQ && this.grounded) {
      this.vy = JUMP_V;
      this.grounded = false;
    }
    this.jumpQ = false;
    if (this.grounded) {
      const gh = this.groundUnder(t.x, t.z, this.feetY + STEP);
      if (gh >= this.feetY - 0.0001 || this.feetY - gh <= STEP) this.feetY = gh;
      else this.grounded = false; // zeszliśmy z krawędzi – spadamy
    }
    if (!this.grounded) {
      this.vy -= GRAV * dt;
      this.feetY += this.vy * dt;
      this.fallSpeed = Math.max(0, -this.vy);
      if (this.vy <= 0) {
        const gh = this.groundUnder(t.x, t.z, prev + 0.02);
        if (this.feetY <= gh) {
          this.feetY = gh;
          this.vy = 0;
          this.grounded = true;
          if (this.fallSpeed > 3.5) {
            this.landT = 0.3;
            this.landed = this.fallSpeed;
          }
        }
      }
    }
    this.body.setTranslation({ x: t.x, y: this.feetY + 0.85, z: t.z }, true);
    const key = Math.round(this.feetY * 50);
    if (key !== this.groupsKey) {
      this.groupsKey = key;
      this.body.collider(0).setCollisionGroups(this.phys.playerGroups(this.feetY));
    }
  }

  /** po kroku fizyki */
  postStep(): void {
    if (!this.active) return;
    this.px = this.cx;
    this.pz = this.cz;
    this.pyaw = this.cyaw;
    const t = this.body.translation();
    this.cx = t.x;
    this.cz = t.z;
    this.cyaw = this.yaw;
    this.x = t.x;
    this.z = t.z;
  }

  /** realna prędkość po kolizjach */
  realSpeed(): number {
    const v = this.body.linvel();
    return Math.hypot(v.x, v.z);
  }

  render(alpha: number, dt: number, running: boolean): void {
    if (!this.active) return;
    const x = this.px + (this.cx - this.px) * alpha;
    const z = this.pz + (this.cz - this.pz) * alpha;
    let dy = this.cyaw - this.pyaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const yaw = this.pyaw + dy * alpha;
    const m = this.model.root;
    if (this.anim) return this.renderSeat(dt);
    // wygładzenie wysokości: płynne wejście na krawężnik/schodek, swobodny lot w powietrzu
    const dyv = this.feetY - this.visY;
    this.visY += this.grounded ? dyv * Math.min(1, dt * 16) : dyv;
    const rise = this.grounded ? Math.max(0, Math.min(1, dyv / 0.12)) : 0;
    const drop = this.grounded ? Math.max(0, Math.min(1, -dyv / 0.12)) : 0;
    m.position.set(x, this.visY, z);
    m.rotation.y = yaw;
    const sp = this.realSpeed();
    this.phase += sp * dt * (running ? 1.9 : 2.4);
    let pose = walkPose(this.phase, Math.min(1, sp / 3), running);
    if (rise > 0.05) {
      // wchodzenie na krawężnik / schody: wysoko unoszone kolana, tułów lekko do przodu
      pose.legL -= 0.9 * rise;
      pose.kneeL += 1.3 * rise;
      pose.legR -= 0.35 * rise;
      pose.kneeR += 0.5 * rise;
      pose.bodyX += 0.16 * rise;
      pose.armLX += 0.4 * rise;
    } else if (drop > 0.05) {
      // schodzenie: wyprostowane nogi, tułów lekko do tyłu
      pose.legL += 0.3 * drop;
      pose.bodyX -= 0.1 * drop;
      pose.bodyY -= 0.03 * drop;
    }
    // bezruch: oddech, kołysanie rąk, rozglądanie się, czasem machnięcie
    if (this.grounded && sp < 0.2) {
      this.idleT += dt;
      pose = this.idlePose(dt);
    } else {
      this.idleT = 0;
      this.waveT = 0;
      this.lookAt = 0;
    }
    // w powietrzu: przy wznoszeniu ręce w górę i podkulone nogi, przy spadaniu ręce na boki
    this.airW += ((this.grounded ? 0 : 1) - this.airW) * Math.min(1, dt * (this.grounded ? 14 : 12));
    if (this.airW > 0.01) pose = mixPose(pose, this.airPose(), this.airW);
    // lądowanie: przysiad i powrót
    if (this.landT > 0) {
      this.landT = Math.max(0, this.landT - dt);
      const k = Math.sin((this.landT / 0.3) * Math.PI);
      pose = mixPose(pose, this.landPose(), k);
    }
    applyPose(this.model, pose);
  }

  private idlePose(dt: number): Pose {
    const p = emptyPose();
    const t = this.idleT;
    p.armLX = Math.sin(t * 1.7) * 0.06;
    p.armRX = -p.armLX;
    p.armLZ = -0.04;
    p.armRZ = 0.04;
    p.bodyY = Math.sin(t * 2.2) * 0.012;
    // co kilka sekund zerka w bok
    if (t > 2.5) {
      this.lookT -= dt;
      if (this.lookT <= 0) {
        this.lookT = 1.5 + Math.random() * 2.5;
        this.lookAt = Math.random() < 0.35 ? 0 : (Math.random() - 0.5) * 1.5;
      }
    }
    this.model.head.rotation.y += (this.lookAt - this.model.head.rotation.y) * Math.min(1, dt * 5);
    p.headY = this.model.head.rotation.y;
    // po dłuższym postoju macha ręką
    if (t > 9) {
      this.waveT += dt;
      const w = Math.sin(Math.min(1, this.waveT / 0.35) * (Math.PI / 2)) * (this.waveT > 1.8 ? Math.max(0, 1 - (this.waveT - 1.8) * 3) : 1);
      p.armRX = -0.3 * w + p.armRX * (1 - w);
      p.armRZ = (2.4 + Math.sin(this.waveT * 11) * 0.3) * w;
      p.elbowR = -0.6 * w - 0.12 * (1 - w);
      if (this.waveT > 2.2) {
        this.idleT = 0.01;
        this.waveT = 0;
      }
    }
    return p;
  }

  private airPose(): Pose {
    const p = emptyPose();
    const up = Math.max(0, Math.min(1, 0.5 + this.vy / 7));
    p.armLX = -2.7 * up - 0.9 * (1 - up);
    p.armRX = p.armLX;
    p.armLZ = -0.2 * up - 0.9 * (1 - up);
    p.armRZ = -p.armLZ;
    p.elbowL = p.elbowR = -0.35;
    p.legL = -0.75 * up - 0.3 * (1 - up);
    p.kneeL = 1.35 * up + 0.55 * (1 - up);
    p.legR = -0.25 * up + 0.12 * (1 - up);
    p.kneeR = 0.95 * up + 0.3 * (1 - up);
    p.bodyX = 0.08;
    return p;
  }

  private landPose(): Pose {
    const p = emptyPose();
    p.bodyY = -0.13;
    p.bodyX = 0.22;
    p.legL = p.legR = -0.7;
    p.kneeL = p.kneeR = 1.4;
    p.armLX = p.armRX = -0.5;
    p.armLZ = -0.35;
    p.armRZ = 0.35;
    p.elbowL = p.elbowR = -0.5;
    return p;
  }

  /** animacja wsiadania/wysiadania (0,75 s): podejście do drzwi, usadowienie się i odwrotnie */
  private renderSeat(dt: number): void {
    const an = this.anim!;
    an.t += dt;
    const raw = Math.min(1, an.t / an.dur);
    // „out” to „in” odtworzone od końca
    const k = an.kind === 'in' ? raw : 1 - raw;
    const WALK_END = 0.45;
    const m = this.model.root;
    const ease = (v: number) => v * v * (3 - 2 * v);
    let pose: Pose;
    if (k < WALK_END) {
      const u = ease(k / WALK_END);
      m.position.set(an.fx + (an.dx - an.fx) * u, this.visY, an.fz + (an.dz - an.fz) * u);
      const ang = an.kind === 'in' ? Math.atan2(an.dx - an.fx, an.dz - an.fz) : Math.atan2(an.fx - an.dx, an.fz - an.dz);
      m.rotation.y = ang;
      pose = walkPose(k * 18, 0.9, false);
      m.scaling.setAll(0.88);
    } else {
      // przy drzwiach: obrót przodem do kierunku jazdy, przysiad i wsunięcie na fotel
      const u = ease((k - WALK_END) / (1 - WALK_END));
      m.position.set(an.dx + (an.sx - an.dx) * u, this.visY + 0.12 * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.5), an.dz + (an.sz - an.dz) * u);
      const from = Math.atan2(an.dx - an.fx, an.dz - an.fz);
      const diff = Math.atan2(Math.sin(an.yaw - from), Math.cos(an.yaw - from));
      m.rotation.y = from + diff * Math.min(1, u * 1.6);
      const sit = emptyPose();
      sit.legL = sit.legR = -1.35;
      sit.kneeL = sit.kneeR = 1.45;
      sit.bodyY = -0.2;
      sit.bodyX = -0.05;
      sit.armLX = sit.armRX = -0.85;
      sit.elbowL = sit.elbowR = -0.5;
      pose = mixPose(walkPose(WALK_END * 18, 0.25, false), sit, Math.min(1, u * 1.3));
      const sc = 0.88 * (1 - 0.3 * u);
      m.scaling.setAll(sc);
    }
    applyPose(this.model, pose);
    an.step?.(raw);
    if (raw >= 1) {
      this.anim = null;
      m.scaling.setAll(0.88);
      an.done?.();
    }
  }
}
