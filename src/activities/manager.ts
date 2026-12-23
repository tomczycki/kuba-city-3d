/** Jedno zadanie w mieście naraz: start, panel na ekranie, GPS, nagroda i zapis postępu. */
import { ACTIVITIES, type ActivityId } from '../config/activities';
import { makeRng } from '../core/rng';
import type { TaskPanel } from '../ui/taskPanel';
import type { Activity, ActivityHost, ActivityContext, Result, Target } from './base';
import { CollectActivity } from './collect';
import { DeliveryActivity } from './delivery';
import { DrivingActivity } from './driving';
import { ParkingActivity } from './parking';
import { TaxiActivity } from './taxi';
import { TreasureActivity } from './treasure';

const TYPES: Record<ActivityId, new (c: ActivityContext, data?: Record<string, unknown>) => Activity> = {
  delivery: DeliveryActivity,
  taxi: TaxiActivity,
  treasure: TreasureActivity,
  parking: ParkingActivity,
  driving: DrivingActivity,
  collect: CollectActivity,
};

export interface ActivityEvents {
  /** GPS do punktu zadania (null = wyłącz nawigację zadania) */
  navigate(t: Target | null): void;
  /** zadanie ukończone (nagroda, wyzwania dnia, okno wyniku) */
  finished(id: ActivityId, r: Result): void;
  /** przerwane lub ukończone – odśwież znaczniki */
  changed(): void;
}

export class ActivityManager {
  current: Activity | null = null;
  id: ActivityId | null = null;
  private gpsKey = '';
  private sayKey = '';
  private panelT = 0;

  constructor(private h: ActivityHost, private panel: TaskPanel, private ev: ActivityEvents) {
    panel.onCancel = () => {
      const def = ACTIVITIES.find((a) => a.id === this.id);
      this.cancel();
      if (def) h.hud.toast(`Zadanie „${def.title}” przerwane. Możesz zacząć od nowa, kiedy chcesz.`, 'info');
    };
    panel.onSay = (slow) => {
      const s = this.current?.status().say;
      if (s) void h.speech.speak(s.text, s.lang, { slow, force: true, owner: 'task' });
    };
  }

  get active(): boolean {
    return !!this.current;
  }

  /** `data` – postęp z zapisu (wznowienie po wczytaniu) */
  start(id: ActivityId, data?: Record<string, unknown>): void {
    if (this.current) this.cancel();
    const def = ACTIVITIES.find((a) => a.id === id);
    if (!def) return;
    this.id = id;
    const ctx: ActivityContext = {
      h: this.h,
      def,
      rng: makeRng((Date.now() ^ (id.length * 7919)) & 0xffffff),
      done: (r) => this.finish(r),
      abort: () => this.cancel(),
    };
    const a = new TYPES[id](ctx, data);
    // zadanie mogło się od razu zakończyć (np. zamknięte pytanie na starcie)
    if (this.id !== id) return a.dispose();
    this.current = a;
    this.gpsKey = '';
    this.sayKey = '';
    this.panelT = 0;
    this.ev.changed();
  }

  /** zadanie z zapisu; uszkodzone (np. ręcznie zmieniony plik z importu) porzucamy, zamiast zawieszać grę */
  restore(id: ActivityId, data: Record<string, unknown>): void {
    try {
      this.start(id, data);
      this.current?.status();
      this.current?.target();
    } catch (e) {
      console.warn('Nie udało się wczytać zadania', e);
      this.cancel();
      this.h.hud.toast('Nie udało się wczytać zadania – zacznij je od nowa.', 'info');
    }
  }

  /** po wyścigu (który wyłącza nawigację) GPS zadania włącza się z powrotem */
  refreshGps(): void {
    this.gpsKey = '';
  }

  cancel(): void {
    const a = this.current;
    this.current = null;
    this.id = null;
    a?.dispose();
    this.panel.hide();
    this.h.speech.stop('task');
    if (this.gpsKey) this.ev.navigate(null);
    this.gpsKey = '';
    this.ev.changed();
  }

  private finish(r: Result): void {
    const id = this.id;
    this.cancel();
    if (id) this.ev.finished(id, r);
  }

  update(dt: number, t: number): void {
    const a = this.current;
    if (!a) return;
    a.update(dt, t);
    if (this.current !== a) return;
    const g = a.gps();
    const key = g ? `${Math.round(g.x)},${Math.round(g.z)},${g.label}` : '';
    if (key !== this.gpsKey) {
      this.gpsKey = key;
      this.ev.navigate(g);
    }
    this.panelT -= dt;
    if (this.panelT > 0) return;
    this.panelT = 0.2;
    const s = a.status();
    this.panel.show(s.html, !!s.say);
    // nowe polecenie czytamy raz; czeka w kolejce, aż skończy się nazwa zebranej rzeczy czy podziękowanie
    const sk = s.say ? `${s.say.lang}:${s.say.text}` : '';
    if (sk && sk !== this.sayKey) {
      this.sayKey = sk;
      void this.h.speech.speak(s.say!.text, s.say!.lang, { queue: true, owner: 'task' });
    }
  }

  /** panel zadania znika pod oknami (quiz, mapa, pauza) */
  setVisible(v: boolean): void {
    this.panel.setVisible(v && !!this.current);
  }

  target(): Target | null {
    return this.current?.target() ?? null;
  }

  onCarHit(power: number): void {
    this.current?.onCarHit?.(power);
  }

  serialize(): { id: ActivityId; data: Record<string, unknown> } | null {
    return this.current && this.id ? { id: this.id, data: this.current.save() } : null;
  }
}
