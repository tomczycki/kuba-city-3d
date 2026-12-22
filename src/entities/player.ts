import type { RigidBody } from '@dimforge/rapier3d-compat';
import { Scene } from '@babylonjs/core';
import { CAR_STAND_TOP } from '../physics/physics';
import type { Input } from '../core/input';
import type { Mats } from '../gfx/materials';
import type { Physics } from '../physics/physics';
import { animateWalk, buildCharacter, type CharModel } from './character';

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
  /** animacja wsiadania/wysiadania: ruch między punktem a drzwiami auta */
  private anim: { t: number; dur: number; fx: number; fz: number; tx: number; tz: number; yaw: number; kind: 'in' | 'out'; done: (() => void) | null } | null = null;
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
    this.feetY = this.visY = phys.groundAt(x, z, 3);
    this.body.setTranslation({ x, y: this.feetY + 0.85, z }, true);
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

  /** płynne podejście do drzwi (in) lub wyjście z auta (out); po zakończeniu woła done */
  playSeat(kind: 'in' | 'out', fx: number, fz: number, tx: number, tz: number, yaw: number, done?: () => void): void {
    this.anim = { t: 0, dur: 0.5, fx, fz, tx, tz, yaw, kind, done: done ?? null };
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
      if (this.vy <= 0) {
        const gh = this.groundUnder(t.x, t.z, prev + 0.02);
        if (this.feetY <= gh) {
          this.feetY = gh;
          this.vy = 0;
          this.grounded = true;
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
    const an = this.anim;
    if (an) {
      an.t += dt;
      const k = Math.min(1, an.t / an.dur);
      const e = k * k * (3 - 2 * k);
      m.position.set(an.fx + (an.tx - an.fx) * e, this.visY + Math.sin(k * Math.PI) * 0.18, an.fz + (an.tz - an.fz) * e);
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
    // wygładzenie wysokości: płynne wejście na krawężnik/schodek, swobodny lot w powietrzu
    const dyv = this.feetY - this.visY;
    this.visY += this.grounded ? dyv * Math.min(1, dt * 16) : dyv;
    const rise = this.grounded ? Math.max(0, Math.min(1, dyv / 0.12)) : 0;
    const drop = this.grounded ? Math.max(0, Math.min(1, -dyv / 0.12)) : 0;
    m.position.set(x, this.visY, z);
    m.rotation.y = yaw;
    const sp = this.realSpeed();
    this.phase += sp * dt * (running ? 1.9 : 2.4);
    animateWalk(this.model, this.phase, Math.min(1, sp / 3), running);
    if (rise > 0.05) {
      // wchodzenie na krawężnik / schody: wysoko unoszone kolana, tułów lekko do przodu
      this.model.legL.rotation.x -= 0.9 * rise;
      this.model.legR.rotation.x -= 0.55 * rise;
      this.model.body.rotation.x += 0.16 * rise;
      this.model.armL.rotation.x += 0.4 * rise;
    } else if (drop > 0.05) {
      // schodzenie: wyprostowane nogi, tułów lekko do tyłu
      this.model.legL.rotation.x += 0.35 * drop;
      this.model.body.rotation.x -= 0.1 * drop;
      this.model.body.position.y -= 0.03 * drop;
    }
    if (!this.grounded) {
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
