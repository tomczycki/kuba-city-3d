import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { WORKSHOP_TASK } from '../config/missions';
import { PRICES } from '../config/tuning';
import type { Car } from '../entities/car';
import { TuningPanel } from '../ui/tuningPanel';
import type { WorkshopUI } from '../ui/workshop';
import type { WorkshopSite } from '../world/workshop';
import type { Game } from './game';

interface Job {
  car: Car;
  t: number;
  dur: number;
  hpAdd: number;
  cost: number;
  tick: number;
  free: boolean;
}

interface Tow {
  car: Car;
  t: number;
  moved: boolean;
  startCam: Vector3;
}

const ease = (x: number) => x * x * (3 - 2 * x);
const $ = (id: string) => document.getElementById(id)!;

/** Przebieg wizyty w warsztacie: wjazd + kamera, naprawa z animacją, zadanie za naprawę, holownik. */
export class WorkshopFlow {
  car: Car | null = null;
  private ang = 0;
  private camT = 1;
  private camFrom = new Vector3();
  private job: Job | null = null;
  private tow: Tow | null = null;
  private taskDone = false;
  private dragging = false;
  lastDialogClose = -9;
  private tuning: TuningPanel;

  constructor(private g: Game, readonly site: WorkshopSite, readonly ui: WorkshopUI, private truck: TransformNode) {
    this.tuning = new TuningPanel({
      onBuy: () => {
        g.progress.addXp(8);
        g.progress.unlock('tuner');
      },
      audio: g.audio,
      money: () => g.save.data.money,
      spend: (n) => {
        g.save.data.money -= n;
        g.events.emit('money', { total: g.save.data.money, delta: -n });
      },
      toast: (t, k) => g.hud.toast(t, k),
      save: () => g.save.save(),
      markDirty: () => g.save.markDirty(),
      refreshMoney: () => ui.refreshMoney(),
    });
    ui.bind({
      tuning: (tab, host) => this.tuning.render(tab, host),
      beforeRender: () => this.tuning.revert(),
      car: () => this.car,
      money: () => g.save.data.money,
      repair: (m) => this.startRepair(m),
      task: () => this.startTask(),
      close: () => this.close(),
      rotate: (d) => (this.ang += d * 0.7),
      exitCar: () => {
        this.close();
        if (g.inCar) g.exitCar();
      },
    });
    const canvas = $('game') as HTMLCanvasElement;
    canvas.addEventListener('pointerdown', () => (this.dragging = true));
    window.addEventListener('pointerup', () => (this.dragging = false));
    canvas.addEventListener('pointermove', (e) => {
      if (this.ui.open && this.dragging) this.ang -= e.movementX * 0.01;
    });
    // zniżka albo darmowa naprawa dopiero, gdy większość zadań dobrze za pierwszym razem (nie na chybił trafił)
    g.dialog.onFinished = (def, r) => {
      if (def.workshop && r.firstTry * 3 >= r.total * 2) this.taskDone = true;
    };
  }

  /** gracz blokuje sterowanie, gdy trwa wizyta lub holowanie */
  get active(): boolean {
    return this.ui.open || !!this.tow;
  }

  /** auto, którym można się zająć: prowadzone albo najbliższe stojące przy warsztacie */
  private pickCar(): Car | null {
    const g = this.g;
    if (g.inCar) return g.inCar;
    let best: Car | null = null;
    let bd = 45;
    for (const c of g.cars) {
      if (c.locked) continue;
      const d = Math.hypot(c.x - this.site.door.x, c.z - this.site.door.z);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  /** czy w tym miejscu E otwiera warsztat (auto w hali lub rozmowa z mechanikiem) */
  canEnter(x: number, z: number, inCar: boolean): boolean {
    if (!this.site.ok || this.active) return false;
    if (inCar) return this.site.inside(x, z, 1);
    const m = this.site.mechanic;
    return !!m && Math.hypot(m.x - x, m.z - z) < 5;
  }

  enter(): void {
    const g = this.g;
    const car = this.pickCar();
    if (!car) {
      g.hud.toast('Wjedź autem do warsztatu KUBA GARAGE 🔧', 'info');
      return;
    }
    const bay = this.site.bay;
    car.teleport(bay.x, bay.z, bay.rot);
    this.car = car;
    this.tuning.begin(car);
    this.ang = bay.rot + 0.9;
    this.camT = 0;
    this.camFrom.copyFrom(g.rig.camera.position);
    g.audio.door();
    g.input.clear();
    this.ui.show('repair');
    g.hud.show(false);
  }

  close(): void {
    const g = this.g;
    if (this.job) return;
    this.tuning.revert();
    this.car = null;
    this.ui.hide();
    g.freeCam = null;
    g.hud.show(true);
    const c = g.inCar;
    g.rig.snap(c ? c.x : g.player.x, c ? c.z : g.player.z, c ? c.yaw : g.player.yaw);
    g.audio.click();
    ($('game') as HTMLCanvasElement).focus();
  }

  // ------------------------------------------------------------ naprawa
  private startRepair(mode: 'full' | 'part' | 'task'): void {
    const car = this.car;
    if (!car || this.job) return;
    const g = this.g;
    const missing = 100 - car.hp;
    if (missing <= 0) return;
    const money = g.save.data.money;
    const per = PRICES.repairPerPoint;
    const fullCost = missing * per;
    let hpAdd = missing;
    let cost = fullCost;
    let free = false;
    if (mode === 'part') {
      hpAdd = Math.min(missing, Math.floor(money / per));
      cost = hpAdd * per;
      if (hpAdd <= 0) return;
    } else if (mode === 'task') {
      cost = money >= fullCost ? Math.ceil(fullCost / 2) : 0;
      free = cost === 0;
    } else if (money < fullCost) return;
    this.job = { car, t: 0, dur: 2.6, hpAdd, cost, tick: 0, free };
    this.site.setWorking(true);
    this.ui.setBusy(true, '<div class="ws-prog"><i id="wsProg"></i></div><p>🔧 Mechanik Max pracuje…</p>');
  }

  private finishRepair(): void {
    const j = this.job!;
    const g = this.g;
    this.job = null;
    this.site.setWorking(false);
    if (j.cost > 0) {
      g.save.data.money -= j.cost;
      g.events.emit('money', { total: g.save.data.money, delta: -j.cost });
    }
    j.car.setHp(j.car.hp + j.hpAdd);
    g.audio.repair();
    g.fx.pop(j.car.x, 1.2, j.car.z, true);
    g.hud.toast(j.car.hp >= 100 ? 'Auto jak nowe! ✨' : `Naprawiono część usterek: ${j.car.hp}% 🔧`, 'good');
    g.save.save();
    this.ui.setBusy(false);
  }

  private startTask(): void {
    if (!this.car) return;
    const g = this.g;
    this.taskDone = false;
    g.input.clear();
    g.dialog.openIntro(WORKSHOP_TASK);
  }

  /** wywoływane po zamknięciu okna zadania */
  onDialogClosed(t: number): void {
    this.lastDialogClose = t;
    if (this.taskDone && this.ui.open) {
      this.taskDone = false;
      this.startRepair('task');
    }
  }

  // ------------------------------------------------------------ holownik
  startTow(): void {
    const g = this.g;
    if (this.tow || this.ui.open || !this.site.ok) return;
    let car: Car | null = g.inCar && g.inCar.hp < 100 ? g.inCar : null;
    if (!car) {
      let worst = 100;
      for (const c of g.cars) {
        if (!c.locked && c.hp < worst) {
          worst = c.hp;
          car = c;
        }
      }
    }
    if (!car) {
      g.hud.toast('Żadne auto nie potrzebuje holowania 👍', 'info');
      return;
    }
    this.tow = { car, t: 0, moved: false, startCam: g.rig.camera.position.clone() };
    this.truck.setEnabled(true);
    g.audio.arrive();
    g.hud.toast('🚚 Holownik już jedzie! Za darmo.', 'good');
  }

  private towPlace(car: Car, lz: number, lx = 0): { x: number; z: number } {
    return car.local(lx, lz);
  }

  private updateTow(dt: number): void {
    const tw = this.tow!;
    const g = this.g;
    const car = tw.car;
    tw.t += dt;
    const t = tw.t;
    const fade = $('fade');
    const truck = this.truck;
    if (!tw.moved) {
      const yaw = car.yaw;
      let tz: number;
      let lift = 0;
      if (t < 1.8) tz = -40 + (-5.2 + 40) * ease(t / 1.8);
      else if (t < 2.8) {
        tz = -5.2 + (1.2 + 5.2) * ease((t - 1.8) / 1.0);
        lift = ease(Math.max(0, (t - 2.2) / 0.6)) * 0.78;
      } else {
        tz = 1.2 + (t - 2.8) * 9;
        lift = 0.78;
      }
      const p = this.towPlace(car, tz);
      truck.position.set(p.x, 0.12, p.z);
      truck.rotation.y = yaw;
      if (lift > 0) {
        const r = car.model.root;
        const cp = this.towPlace(car, tz - 1.2);
        r.position.set(cp.x, 0.1 + lift, cp.z);
      }
      const cam = car.local(9, 6);
      g.freeCam = { p: new Vector3(cam.x, 4.5, cam.z), t: new Vector3(car.x, 0.9, car.z) };
      if (t > 3.1) fade.classList.add('on');
      if (t > 3.7) {
        // dostawa: auto trafia na stanowisko, laweta stoi przed bramą
        tw.moved = true;
        const bay = this.site.bay;
        car.teleport(bay.x, bay.z, bay.rot);
        const c = Math.cos(bay.rot),
          s = Math.sin(bay.rot);
        const out = { x: this.site.x + s * (this.site.d / 2 + 9), z: this.site.z + c * (this.site.d / 2 + 9) };
        truck.position.set(out.x, 0.12, out.z);
        truck.rotation.y = bay.rot;
        tw.t = 3.7;
        this.camT = 0;
        this.camFrom.set(out.x + s * 6 + c * 6, 4, out.z + c * 6 - s * 6);
        this.ang = bay.rot + 0.8;
        g.audio.door();
      }
    } else {
      this.orbit(dt, car, true);
      if (t > 3.9) fade.classList.remove('on');
      // laweta odjeżdża
      const bay = this.site.bay;
      const away = Math.max(0, t - 4.4);
      truck.position.x += Math.sin(bay.rot) * away * dt * 14;
      truck.position.z += Math.cos(bay.rot) * away * dt * 14;
      if (t > 6.4) {
        truck.setEnabled(false);
        this.tow = null;
        this.car = car;
        this.tuning.begin(car);
        this.camT = 1;
        this.ui.show('repair');
        g.hud.show(false);
        g.hud.toast('Auto czeka w warsztacie. Mechanik Max się nim zajmie 🔧', 'good');
      }
    }
  }

  // ------------------------------------------------------------ kamera po orbicie
  private orbit(dt: number, car: Car, slow = false): void {
    const g = this.g;
    if (!this.dragging) this.ang += dt * (slow ? 0.12 : 0.18);
    this.camT = Math.min(1, this.camT + dt / 1.0);
    const k = ease(this.camT);
    const R = 6.6;
    const cx = car.x,
      cz = car.z;
    const tp = new Vector3(cx + Math.sin(this.ang) * R, 2.5, cz + Math.cos(this.ang) * R);
    const p = Vector3.Lerp(this.camFrom, tp, k);
    g.freeCam = { p, t: new Vector3(cx, 0.8, cz) };
  }

  update(dt: number, t: number): void {
    const g = this.g;
    const near = g.inCar ? g.inCar : null;
    this.site.update(dt, t, near ? near.x : g.player.x, near ? near.z : g.player.z);
    if (this.tow) this.updateTow(dt);
    else if (this.ui.open && this.car) {
      this.orbit(dt, this.car);
      const j = this.job;
      if (j) {
        j.t += dt;
        const p = Math.min(1, j.t / j.dur);
        this.ui.progress(p);
        const car = j.car;
        const lift = ease(Math.min(1, p / 0.25)) * (1 - ease(Math.max(0, (p - 0.85) / 0.15))) * 0.8;
        car.model.root.position.y = 0.1 + lift;
        car.model.tilt.rotation.z = Math.sin(j.t * 40) * 0.006 * (p < 0.9 ? 1 : 0);
        j.tick -= dt;
        if (j.tick <= 0) {
          j.tick = 0.28;
          const q = car.local((Math.random() - 0.5) * 1.4, car.def.length / 2);
          g.fx.crash(q.x, 0.8, q.z, 0.18);
          g.audio.click();
        }
        if (j.t >= j.dur) this.finishRepair();
      }
    }
  }
}
