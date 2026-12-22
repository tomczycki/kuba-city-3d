/**
 * Przewracane latarnie, znaki i kosze na śmieci. Lekkie uderzenie – obiekt tylko się chwieje (auto
 * zatrzymuje fizyka), mocne – przewraca się w kierunku jazdy, przestaje blokować, a latarnia gaśnie.
 * Przewrócone rzeczy są w zapisie profilu; „Napraw miasto” stawia wszystko z powrotem.
 */
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Car } from '../entities/car';
import type { ImpactZone } from '../entities/carDamage';
import type { Physics, Surface } from '../physics/physics';
import type { Breakable } from './ctx';
import type { PropField } from './propField';

interface KindCfg {
  /** promień słupka */
  r: number;
  /** od tej prędkości (m/s, w stronę obiektu) się przewraca */
  fall: number;
  /** kąt leżącego obiektu */
  angle: number;
  /** uniesienie leżącego (połowa grubości), żeby nie zapadał się w ziemię */
  lift: number;
  /** ile prędkości zabiera autu */
  slow: number;
  /** siła „uszkodzenia” auta = prędkość × ten współczynnik */
  dmg: number;
}

export const BREAK_CFG: Record<Breakable['kind'], KindCfg> = {
  lamp: { r: 0.28, fall: 7, angle: 1.52, lift: 0.1, slow: 0.35, dmg: 0.35 },
  sign: { r: 0.14, fall: 4.5, angle: 1.52, lift: 0.05, slow: 0.12, dmg: 0.22 },
  bin: { r: 0.32, fall: 2.5, angle: 1.55, lift: 0.3, slow: 0.08, dmg: 0.12 },
};

type State = 'ok' | 'wobble' | 'falling' | 'down';

interface Item {
  b: Breakable;
  state: State;
  /** kierunek upadku */
  dx: number;
  dz: number;
  angle: number;
  vel: number;
  t: number;
  /** przesunięcie kosza po uderzeniu */
  ox: number;
  oz: number;
  slide: number;
  surface?: Surface;
}

const CELL = 8;
const key = (x: number, z: number) => (Math.floor(x / CELL) + 100) * 1000 + (Math.floor(z / CELL) + 100);
const ZERO = Matrix.Scaling(0, 0, 0);
const UP = new Vector3(0, 1, 0);

export class Destructibles {
  private items: Item[] = [];
  private grid = new Map<number, Item[]>();
  private active = new Set<Item>();
  /** obiekt się przewrócił (dźwięk, iskry) */
  onBreak: ((x: number, z: number, kind: Breakable['kind']) => void) | null = null;

  constructor(
    breakables: Breakable[],
    private props: PropField,
    phys: Physics,
  ) {
    for (const b of breakables) {
      const it: Item = { b, state: 'ok', dx: 0, dz: 1, angle: 0, vel: 0, t: 0, ox: 0, oz: 0, slide: 0, surface: phys.surfaces.find((f) => f.object && f.cx === b.x && f.cz === b.z) };
      this.items.push(it);
      const k = key(b.x, b.z);
      const cell = this.grid.get(k);
      if (cell) cell.push(it);
      else this.grid.set(k, [it]);
    }
  }

  /** kładzie obiekty zapamiętane w zapisie; dopasowanie do najbliższego tego rodzaju (≤ 2,5 m) */
  load(fallen: Record<string, number>): void {
    for (const [k, yaw] of Object.entries(fallen)) {
      const m = /^(lamp|sign|bin):(-?[\d.]+),(-?[\d.]+)$/.exec(k);
      if (!m || !Number.isFinite(yaw)) continue;
      const x = Number(m[2]),
        z = Number(m[3]);
      let best: Item | null = null,
        bd = 2.5;
      for (const it of this.near(x, z)) {
        const d = Math.hypot(it.b.x - x, it.b.z - z);
        if (it.b.kind === m[1] && it.state === 'ok' && d < bd) {
          best = it;
          bd = d;
        }
      }
      if (!best) continue;
      const cfg = BREAK_CFG[best.b.kind];
      this.knockOut(best, Math.sin(yaw), Math.cos(yaw));
      best.state = 'down';
      best.angle = cfg.angle;
      this.apply(best, cfg.angle, cfg.lift * Math.sin(cfg.angle));
    }
  }

  /** stan przewróconych rzeczy do zapisu */
  snapshot(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const it of this.items)
      if (it.state === 'falling' || it.state === 'down') out[`${it.b.kind}:${+it.b.x.toFixed(2)},${+it.b.z.toFixed(2)}`] = +Math.atan2(it.dx, it.dz).toFixed(3);
    return out;
  }

  /** ile obiektów jest teraz przewróconych */
  get broken(): number {
    return this.items.filter((i) => i.state === 'falling' || i.state === 'down').length;
  }

  private near(x: number, z: number): Item[] {
    const out: Item[] = [];
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const c = this.grid.get(key(x + i * CELL, z + j * CELL));
        if (c) out.push(...c);
      }
    return out;
  }

  /** przewrócone rzeczy jako podłużne przeszkody (auta z ruchu hamują przed nimi i je omijają) */
  fallen(): { x: number; z: number; yaw: number; speed: number; halfL: number; halfW: number }[] {
    const out = [];
    for (const it of this.items) {
      if (it.state !== 'falling' && it.state !== 'down') continue;
      const [halfL, halfW] = it.b.kind === 'lamp' ? [2.5, 0.25] : it.b.kind === 'sign' ? [1.45, 0.35] : [0.45, 0.35];
      out.push({ x: it.b.x + it.ox + it.dx * halfL, z: it.b.z + it.oz + it.dz * halfL, yaw: Math.atan2(it.dx, it.dz), speed: 0, halfL, halfW });
    }
    return out;
  }

  /** przed krokiem fizyki: czy któreś jadące auto zaraz w coś uderzy */
  check(cars: Car[], dt: number): void {
    for (const car of cars) {
      const v = car.body.linvel();
      const speed = Math.hypot(v.x, v.z);
      if (speed < 1.2) continue;
      const hw = car.def.width / 2,
        hl = car.def.length / 2;
      const c = Math.cos(car.yaw),
        s = Math.sin(car.yaw);
      for (const it of this.near(car.x, car.z)) {
        if (it.state === 'falling' || it.state === 'down') continue;
        const cfg = BREAK_CFG[it.b.kind];
        const rx = it.b.x - car.x,
          rz = it.b.z - car.z;
        const lx = c * rx - s * rz,
          lz = s * rx + c * rz;
        const qx = Math.max(-hw, Math.min(hw, lx)),
          qz = Math.max(-hl, Math.min(hl, lz));
        let nlx = lx - qx,
          nlz = lz - qz;
        const gap = Math.hypot(nlx, nlz) - cfg.r;
        if (gap > speed * dt + 0.06) continue;
        if (Math.hypot(nlx, nlz) < 1e-3) {
          nlx = lx;
          nlz = lz;
        }
        const nl = Math.hypot(nlx, nlz) || 1;
        nlx /= nl;
        nlz /= nl;
        const nx = c * nlx + s * nlz,
          nz = -s * nlx + c * nlz;
        const vn = v.x * nx + v.z * nz;
        if (vn < 0.8) continue;
        if (vn >= cfg.fall) {
          this.topple(it, v.x / speed, v.z / speed, speed);
          const zone: ImpactZone = Math.abs(nlz) >= Math.abs(nlx) ? (nlz > 0 ? 'front' : 'rear') : nlx > 0 ? 'right' : 'left';
          car.knock(cfg.slow, vn * cfg.dmg, zone);
        } else if (it.state === 'ok' || it.t > 0.4) {
          this.wobble(it, nx, nz, vn);
        }
      }
    }
  }

  private topple(it: Item, dx: number, dz: number, speed: number): void {
    it.state = 'falling';
    it.angle = it.angle > 0 ? it.angle : 0.05;
    it.vel = Math.min(3.5, 0.6 + speed * 0.18);
    it.slide = it.b.kind === 'bin' ? Math.min(4, speed * 0.35) : 0;
    this.knockOut(it, dx, dz);
    this.active.add(it);
    this.onBreak?.(it.b.x, it.b.z, it.b.kind);
  }

  /** przewrócony obiekt przestaje blokować, a latarnia gaśnie */
  private knockOut(it: Item, dx: number, dz: number): void {
    it.dx = dx;
    it.dz = dz;
    it.b.collider.setEnabled(false);
    if (it.surface) it.surface.off = true;
    if (it.b.kind === 'lamp') {
      this.props.setMatrix(it.b.parts[1], ZERO);
      if (it.b.pool) this.props.setMatrix(it.b.pool, ZERO);
    }
  }

  private wobble(it: Item, dx: number, dz: number, speed: number): void {
    it.state = 'wobble';
    it.dx = dx;
    it.dz = dz;
    it.t = 0;
    it.angle = Math.min(0.14, 0.015 * speed);
    this.active.add(it);
  }

  /** ustawia instancje obiektu: obrót o `angle` w stronę (dx, dz) wokół podstawy */
  private apply(it: Item, angle: number, lift: number): void {
    const axis = new Vector3(it.dz, 0, -it.dx).normalize();
    let fall = Matrix.RotationAxis(axis, angle);
    const top = Vector3.TransformNormal(UP, fall);
    if ((top.x * it.dx + top.z * it.dz) * angle < 0) fall = Matrix.RotationAxis(axis, -angle);
    const parts = it.b.kind === 'lamp' && (it.state === 'falling' || it.state === 'down') ? it.b.parts.slice(0, 1) : it.b.parts;
    for (const part of parts) {
      const r = this.props.rest(part);
      const q = Quaternion.RotationYawPitchRoll(r.rot, 0, 0);
      const m = Matrix.Compose(new Vector3(r.s, r.s, r.s), q, Vector3.Zero())
        .multiply(fall)
        .multiply(Matrix.Translation(r.x + it.ox, r.y + lift, r.z + it.oz));
      this.props.setMatrix(part, m);
    }
  }

  /** animacje przewracania i chwiania (raz na klatkę) */
  update(dt: number): void {
    for (const it of this.active) {
      const cfg = BREAK_CFG[it.b.kind];
      if (it.state === 'wobble') {
        it.t += dt;
        const a = it.angle * Math.sin(it.t * 17) * Math.exp(-it.t * 4.5);
        this.apply(it, a, 0);
        if (it.t > 1.1) {
          it.state = 'ok';
          it.angle = 0;
          this.reset(it);
          this.active.delete(it);
        }
        continue;
      }
      it.vel += (1.5 + 7 * Math.sin(Math.max(0, it.angle))) * dt;
      it.angle += it.vel * dt;
      if (it.slide > 0.01) {
        it.ox += it.dx * it.slide * dt;
        it.oz += it.dz * it.slide * dt;
        it.slide *= Math.exp(-3.5 * dt);
      }
      let done = false;
      if (it.angle >= cfg.angle) {
        it.angle = cfg.angle;
        if (it.vel > 1.4) it.vel = -it.vel * 0.22;
        else done = it.slide < 0.05;
        if (done) it.vel = 0;
      }
      this.apply(it, it.angle, cfg.lift * Math.sin(it.angle));
      if (done) {
        it.state = 'down';
        this.active.delete(it);
      }
    }
  }

  private reset(it: Item): void {
    for (const p of it.b.parts) this.props.setMatrix(p, this.props.rest(p).matrix);
    if (it.b.pool) this.props.setMatrix(it.b.pool, this.props.rest(it.b.pool).matrix);
  }

  /** „Napraw miasto”: stawia przewrócone obiekty (pomija te, przy których stoi auto); zwraca liczbę */
  restore(cars: { x: number; z: number }[] = []): number {
    let n = 0;
    for (const it of this.items) {
      if (it.state === 'ok') continue;
      if (cars.some((c) => Math.hypot(c.x - it.b.x, c.z - it.b.z) < 3)) continue;
      it.state = 'ok';
      it.angle = it.vel = it.ox = it.oz = it.slide = it.t = 0;
      it.b.collider.setEnabled(true);
      if (it.surface) it.surface.off = false;
      this.reset(it);
      this.active.delete(it);
      n++;
    }
    return n;
  }
}
