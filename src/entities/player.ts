import type { RigidBody } from '@dimforge/rapier3d-compat';
import { Scene } from '@babylonjs/core';
import type { Input } from '../core/input';
import type { Mats } from '../gfx/materials';
import type { Physics } from '../physics/physics';
import { animateWalk, buildCharacter, type CharModel } from './character';

const WALK = 3.8;
const RUN = 8.0;
const TURN = 2.7;

/** Gracz pieszo: sterowanie WASD (A/D obraca postać), Shift = bieg. */
export class Player {
  body: RigidBody;
  model: CharModel;
  yaw = 0;
  speed = 0;
  private phase = 0;
  active = true;
  /** animacja wsiadania/wysiadania: ruch między punktem a drzwiami auta */
  private anim: { t: number; dur: number; fx: number; fz: number; tx: number; tz: number; yaw: number; kind: 'in' | 'out'; done: (() => void) | null } | null = null;
  private jumpY = 0;
  private jumpV = 0;
  private idleT = 0;
  // interpolacja
  private px = 0;
  private pz = 0;
  private cx = 0;
  private cz = 0;
  private pyaw = 0;
  private cyaw = 0;
  x = 0;
  z = 0;

  constructor(scene: Scene, mats: Mats, private phys: Physics, x: number, z: number, yaw: number) {
    this.body = phys.createPlayerBody(x, z);
    this.model = buildCharacter(scene, mats, { shirt: '#ff7b00', pants: '#2b59c3', skin: '#f2c19b', hair: '#4a2c17', cap: '#e63946', shoes: '#ffffff' }, 'kuba');
    this.yaw = yaw;
    this.x = this.px = this.cx = x;
    this.z = this.pz = this.cz = z;
    this.pyaw = this.cyaw = yaw;
  }

  setActive(on: boolean): void {
    this.active = on;
    this.body.setEnabled(on);
    this.model.root.setEnabled(on);
    if (!on) this.speed = 0;
  }

  teleport(x: number, z: number, yaw: number): void {
    this.body.setTranslation({ x, y: 0.85, z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.yaw = yaw;
    this.x = this.px = this.cx = x;
    this.z = this.pz = this.cz = z;
    this.pyaw = this.cyaw = yaw;
  }

  /** wołane przed krokiem fizyki */
  preStep(input: Input, dt: number, locked: boolean): void {
    if (!this.active) return;
    const turn = locked ? 0 : input.axis(['a', 'arrowleft'], ['d', 'arrowright']);
    const fwd = locked ? 0 : input.axis(['s', 'arrowdown'], ['w', 'arrowup']);
    const run = input.isDown('shift') && fwd > 0;
    this.yaw += turn * TURN * dt * (run ? 0.85 : 1);
    const target = fwd > 0 ? (run ? RUN : WALK) : fwd < 0 ? -2.0 : 0;
    this.speed += (target - this.speed) * Math.min(1, dt * 10);
    const v = { x: Math.sin(this.yaw) * this.speed, y: 0, z: Math.cos(this.yaw) * this.speed };
    this.body.setLinvel(v, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  get animating(): boolean {
    return !!this.anim;
  }

  /** płynne podejście do drzwi (in) lub wyjście z auta (out); po zakończeniu woła done */
  playSeat(kind: 'in' | 'out', fx: number, fz: number, tx: number, tz: number, yaw: number, done?: () => void): void {
    this.anim = { t: 0, dur: 0.5, fx, fz, tx, tz, yaw, kind, done: done ?? null };
  }

  /** skok (efekt wizualny + klatka „w powietrzu”) */
  jump(): boolean {
    if (!this.active || this.jumpY > 0.001) return false;
    this.jumpV = 5.4;
    this.jumpY = 0.002;
    return true;
  }

  get airborne(): boolean {
    return this.jumpY > 0.001;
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
    const an = this.anim;
    if (an) {
      an.t += dt;
      const k = Math.min(1, an.t / an.dur);
      const e = k * k * (3 - 2 * k);
      m.position.set(an.fx + (an.tx - an.fx) * e, 0.12 + Math.sin(k * Math.PI) * 0.18, an.fz + (an.tz - an.fz) * e);
      m.rotation.y = an.kind === 'in' ? Math.atan2(an.tx - an.fx, an.tz - an.fz) : an.yaw;
      // wsiadanie: kuczek i zmniejszanie; wysiadanie: rozprostowanie
      const sc = 0.88 * (an.kind === 'in' ? 1 - 0.35 * e : 0.65 + 0.35 * e);
      m.scaling.set(sc, sc * (an.kind === 'in' ? 1 - 0.15 * e : 0.85 + 0.15 * e), sc);
      this.model.armL.rotation.x = -1.2 * Math.sin(k * Math.PI);
      this.model.armR.rotation.x = -1.2 * Math.sin(k * Math.PI);
      this.model.legL.rotation.x = Math.sin(k * 10) * 0.5;
      this.model.legR.rotation.x = -Math.sin(k * 10) * 0.5;
      if (k >= 1) {
        this.anim = null;
        m.scaling.setAll(0.88);
        an.done?.();
      }
      return;
    }
    if (this.jumpY > 0) {
      this.jumpV -= 15 * dt;
      this.jumpY = Math.max(0, this.jumpY + this.jumpV * dt);
      if (this.jumpY === 0) this.jumpV = 0;
    }
    m.position.set(x, 0.12 + this.jumpY, z);
    m.rotation.y = yaw;
    const sp = this.realSpeed();
    this.phase += sp * dt * (running ? 1.9 : 2.4);
    animateWalk(this.model, this.phase, Math.min(1, sp / 3), running);
    if (this.jumpY > 0) {
      // w powietrzu: ręce w górze, nogi lekko ugięte
      this.model.armL.rotation.x = -2.6;
      this.model.armR.rotation.x = -2.6;
      this.model.legL.rotation.x = -0.5;
      this.model.legR.rotation.x = 0.4;
    } else if (sp < 0.2) {
      // animacja bezruchu: oddychanie i kołysanie rąk
      this.idleT += dt;
      this.model.armL.rotation.x = Math.sin(this.idleT * 1.7) * 0.06;
      this.model.armR.rotation.x = -Math.sin(this.idleT * 1.7) * 0.06;
      this.model.legL.rotation.x = 0;
      this.model.legR.rotation.x = 0;
      this.model.body.position.y = Math.sin(this.idleT * 2.2) * 0.012;
    }
  }
}
