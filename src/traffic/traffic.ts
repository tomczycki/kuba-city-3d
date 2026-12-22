/**
 * Ruch w mieście: łączy symulację (auta, piesi) z kolizjami Rapiera i rysowaniem.
 * Natężenie z ustawień, ograniczone jakością grafiki (słabsze telefony – mniej obiektów).
 */
import type { RigidBody } from '@dimforge/rapier3d-compat';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Quality } from '../core/quality';
import type { Mats } from '../gfx/materials';
import type { Physics } from '../physics/physics';
import type { Vehicle } from './avoid';
import { PedSim } from './peds';
import { TrafficSim, type Person } from './sim';
import { CAR_STYLES, TrafficView, type CarPose } from './view';

export type TrafficLevel = 'off' | 'low' | 'medium' | 'high';
export const TRAFFIC_LEVELS: TrafficLevel[] = ['off', 'low', 'medium', 'high'];

const CARS: Record<TrafficLevel, number> = { off: 0, low: 6, medium: 12, high: 18 };
const PEDS: Record<TrafficLevel, number> = { off: 0, low: 8, medium: 16, high: 26 };
/** limity dla jakości grafiki: liczba obiektów i liczba różnych wyglądów (każdy wygląd to osobne rysowanie) */
const CAP: Record<Quality, { cars: number; peds: number; carStyles: number; pedStyles: number }> = {
  low: { cars: 8, peds: 10, carStyles: 4, pedStyles: 3 },
  medium: { cars: 12, peds: 18, carStyles: 6, pedStyles: 4 },
  high: { cars: 18, peds: 26, carStyles: 8, pedStyles: 5 },
};

export interface TrafficCounts {
  cars: number;
  peds: number;
  carStyles: number;
  pedStyles: number;
}

export function trafficCounts(level: TrafficLevel, q: Quality): TrafficCounts {
  return { ...CAP[q], cars: Math.min(CARS[level] ?? 0, CAP[q].cars), peds: Math.min(PEDS[level] ?? 0, CAP[q].peds) };
}

interface Prev {
  x: number;
  z: number;
  yaw: number;
}

export class Traffic {
  readonly sim = new TrafficSim(Math.random, CAR_STYLES.length);
  readonly peds: PedSim;
  readonly view: TrafficView;
  private bodies: { body: RigidBody; variant: number }[] = [];
  private prev = new Map<number, Prev>();
  private poses: CarPose[] = [];
  private everyone: Vehicle[] = [];
  /** ktoś zatrąbił (miejsce) – dźwięk i podpowiedź dla gracza */
  onHonk: ((x: number, z: number) => void) | null = null;

  constructor(scene: Scene, mats: Mats, private phys: Physics) {
    this.peds = new PedSim(phys.obstacles, Math.random, 5);
    this.view = new TrafficView(scene, mats);
  }

  /** cień rzucają tylko bryły aut i tułowia (koła i nogi i tak leżą na plamach cienia) */
  casters(): Mesh[] {
    return this.view.casters();
  }

  get carCount(): number {
    return this.sim.cars.length;
  }

  get pedCount(): number {
    return this.peds.peds.length;
  }

  /**
   * Ustawia liczby aut i ludzi. `near` – nowe auta mogą pojawić się blisko (start gry, zmiana
   * ustawienia w menu); w trakcie jazdy tylko daleko od gracza.
   */
  setCounts(n: TrafficCounts, focus: { x: number; z: number }, others: Vehicle[], near: boolean): void {
    this.sim.variants = n.carStyles;
    this.peds.variants = n.pedStyles;
    for (const c of this.sim.cars) c.variant %= n.carStyles;
    for (const p of this.peds.peds) p.variant %= n.pedStyles;
    this.sim.setCount(n.cars, focus, others, near);
    this.peds.setCount(n.peds, focus);
    this.prev.clear();
    this.syncBodies();
  }

  /** dachy stojących aut – da się na nie wskoczyć */
  carTops(): { x: number; z: number; yaw: number; w: number; l: number }[] {
    return this.sim.cars.filter((c) => c.speed < 0.3).map((c) => ({ x: c.x, z: c.z, yaw: c.yaw, w: c.halfW * 2, l: c.halfL * 2 }));
  }

  /** auta z ruchu jako przeszkody (np. dla nauczycieli uskakujących z drogi) */
  vehicles(): Vehicle[] {
    return this.sim.cars;
  }

  private syncBodies(): void {
    const cars = this.sim.cars;
    cars.forEach((c, i) => {
      const s = CAR_STYLES[c.variant];
      c.halfL = s.length / 2;
      c.halfW = s.width / 2;
      let b = this.bodies[i];
      if (!b || b.variant !== c.variant) {
        if (b) this.phys.world.removeRigidBody(b.body);
        b = this.bodies[i] = { body: this.phys.createTrafficBody(s.width / 2, s.length / 2), variant: c.variant };
      }
      this.place(b.body, c.x, c.z, c.yaw, true);
    });
    while (this.bodies.length > cars.length) this.phys.world.removeRigidBody(this.bodies.pop()!.body);
  }

  private place(body: RigidBody, x: number, z: number, yaw: number, jump: boolean): void {
    const q = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
    if (jump) {
      body.setTranslation({ x, y: 0.62, z }, true);
      body.setRotation(q, true);
    } else {
      body.setNextKinematicTranslation({ x, y: 0.62, z });
      body.setNextKinematicRotation(q);
    }
  }

  /**
   * Krok symulacji – przed krokiem fizyki. `others` – auta gracza (także zaparkowane),
   * `walker` – gracz pieszo (z wysokością stóp).
   */
  step(dt: number, t: number, focus: { x: number; z: number }, others: Vehicle[], walker: Person | null, debris: Vehicle[] = []): void {
    const cars = this.sim.cars;
    this.sim.debris = debris;
    for (const c of cars) {
      let p = this.prev.get(c.id);
      if (!p) this.prev.set(c.id, (p = { x: c.x, z: c.z, yaw: c.yaw }));
      p.x = c.x;
      p.z = c.z;
      p.yaw = c.yaw;
      // czy gracz stoi na dachu (wtedy auto czeka)
      c.rider = false;
      if (walker && (walker.y ?? 0) > 0.9) {
        const dx = walker.x - c.x,
          dz = walker.z - c.z;
        const cs = Math.cos(c.yaw),
          sn = Math.sin(c.yaw);
        c.rider = Math.abs(cs * dx - sn * dz) <= c.halfW && Math.abs(sn * dx + cs * dz) <= c.halfL;
      }
    }
    const persons: Person[] = walker ? [walker, ...this.peds.peds] : this.peds.peds;
    this.sim.step(dt, t, focus, others, persons);
    for (const h of this.sim.honks) this.onHonk?.(h.x, h.z);
    this.sim.honks.length = 0;
    this.everyone.length = 0;
    this.everyone.push(...others, ...cars);
    this.peds.step(dt, t, focus, this.everyone);
    cars.forEach((c, i) => {
      const b = this.bodies[i];
      if (!b) return;
      const p = this.prev.get(c.id)!;
      const jump = Math.hypot(c.x - p.x, c.z - p.z) > 2;
      if (jump) {
        p.x = c.x;
        p.z = c.z;
        p.yaw = c.yaw;
      }
      this.place(b.body, c.x, c.z, c.yaw, jump);
    });
  }

  /** rysowanie z interpolacją między krokami fizyki */
  render(alpha: number, night: boolean, camX: number, camZ: number): void {
    const cars = this.sim.cars;
    this.poses.length = cars.length;
    cars.forEach((c, i) => {
      const p = this.prev.get(c.id) ?? c;
      let dy = c.yaw - p.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const turn = c.crossing && c.turn !== c.dir ? (c.turn === (c.dir + 1) % 4 ? 0.35 : -0.3) : 0;
      this.poses[i] = { x: p.x + (c.x - p.x) * alpha, z: p.z + (c.z - p.z) * alpha, yaw: p.yaw + dy * alpha, variant: c.variant, odo: c.odo, steer: turn, braking: c.braking };
    });
    this.view.draw(this.poses, this.peds.peds, night, camX, camZ, (x, z) => this.phys.groundAt(x, z, 0.4, true));
  }
}
