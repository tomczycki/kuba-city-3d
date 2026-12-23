/**
 * Nawigacja GPS – logika prowadzenia: postęp po trasie, przeliczanie po złym skręcie, „Zawróć”,
 * parkowanie i dojście pieszo, komunikaty głosowe po polsku. Rysowanie trasy w 3D: routeView.ts.
 * Bez zależności od silnika (testowana w tests/nav.test.ts).
 */
import type { NavGrid, NavMode } from './navGrid';
import { planRoute, type Route } from './planner';
import type { Pt, TurnDir } from './roadGraph';
import { roadDistance } from './roadGraph';

export interface NavTarget {
  x: number;
  z: number;
  label: string;
  icon: string;
  kind: 'mission' | 'activity' | 'garage' | 'workshop' | 'custom' | 'car' | 'race';
  id?: string;
  /** nazwa wypowiadana przez głos nawigacji */
  say?: string;
}

export interface NavPos {
  x: number;
  z: number;
  yaw: number;
  /** prędkość ze znakiem (ujemna – cofanie) */
  speed: number;
  inCar: boolean;
}

export type NavPhase = 'drive' | 'park' | 'walk';

export interface NavInfo {
  /** metry do celu po trasie */
  remaining: number;
  turn: { dist: number; dir: TurnDir } | null;
  wrongWay: boolean;
  phase: NavPhase;
  arrived: boolean;
}

/** to, co potrzebuje warstwa rysująca trasę */
export interface NavView {
  setRoute(route: Route | null, target: NavTarget | null): void;
  update(dt: number, state: { s: number; dist: number; wrongWay: boolean }): void;
}

const TURN_TXT: Record<TurnDir, string> = { left: 'skręć w lewo', right: 'skręć w prawo', uturn: 'zawróć' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** stałe komunikaty głosowe GPS (także lista nagrań lektora) */
export const GPS_SAY = {
  arrived: 'Jesteś na miejscu!',
  park: 'Jesteś blisko! Zaparkuj i dojdź pieszo.',
  nearStart: 'Jesteś blisko – zaparkuj i dojdź pieszo.',
  reroute: 'Przeliczam trasę.',
  uturn: 'Zawróć.',
};
export const gpsIntro = (label: string): string => `Prowadzę do celu: ${label}.`;

export function turnPhrase(dir: TurnDir, dist: number, now: boolean): string {
  if (now) return cap(TURN_TXT[dir]) + '.';
  return `Za ${Math.max(10, Math.round(dist / 10) * 10)} metrów ${TURN_TXT[dir]}.`;
}

/** progi komunikatów o skręcie: [od, do] metrów, ostatni = „teraz” */
const STAGES: Record<NavMode, [number, number][]> = {
  car: [
    [70, 115],
    [24, 62],
    [0, 18],
  ],
  foot: [
    [14, 34],
    [0, 8],
  ],
};

export class Navigation {
  target: NavTarget | null = null;
  route: Route | null = null;
  voiceOn = true;
  onSay: ((text: string) => void) | null = null;
  onArrive: ((t: NavTarget) => void) | null = null;
  onChange: (() => void) | null = null;
  /** np. false, gdy trwa quiz – żeby nie przerywać wymowy słówek */
  canSpeak: () => boolean = () => true;
  rerouteCount = 0;
  phase: NavPhase = 'drive';
  wrongWay = false;
  /** postęp po trasie (m) */
  s = 0;
  private mode: NavMode = 'car';
  private t = 0;
  private offTime = 0;
  private wrongTime = 0;
  private cool = 0;
  private quietUntil = 0;
  private spoken = new Set<string>();
  private lastSaid = '';
  private lastSaidAt = -99;
  private last: NavPos = { x: 0, z: 0, yaw: 0, speed: 0, inCar: false };

  constructor(
    public grid: NavGrid | null,
    private view: NavView | null = null,
  ) {}

  get active(): boolean {
    return !!this.target;
  }

  setTarget(target: NavTarget, pos: NavPos): void {
    this.target = target;
    this.wrongWay = false;
    this.plan(pos);
    let text = gpsIntro(target.say ?? target.label);
    // pierwszy skręt tuż za startem – od razu go zapowiadamy (żeby nie przepadł w powitaniu)
    const first = this.route!.nextTurn(0);
    if (this.phase === 'park') text += ' ' + GPS_SAY.nearStart;
    else if (first && first.dist < STAGES[this.mode][0][1] && first.s <= this.route!.walkS) {
      text += ' ' + turnPhrase(first.dir, first.dist, false);
      for (let j = 0; j < STAGES[this.mode].length - 1; j++) this.spoken.add(`${first.index}:${j}`);
    }
    this.quietUntil = this.t + 1.8;
    this.say(text, true);
    this.onChange?.();
  }

  cancel(): void {
    if (!this.target) return;
    this.target = null;
    this.route = null;
    this.wrongWay = false;
    this.view?.setRoute(null, null);
    this.onChange?.();
  }

  private plan(pos: NavPos): void {
    if (!this.target) return;
    this.mode = pos.inCar ? 'car' : 'foot';
    this.route = planRoute(this.grid, pos, this.target, this.mode);
    this.s = 0;
    this.offTime = 0;
    this.wrongTime = 0;
    this.phase = !pos.inCar ? 'walk' : this.route.walkS < 1 ? 'park' : 'drive';
    this.spoken.clear();
    this.view?.setRoute(this.route, this.target);
  }

  /** długość trasy ulicami do dowolnego punktu (do panelu informacyjnego mapy) */
  static distance(from: Pt, to: Pt): number {
    return roadDistance(from, to);
  }

  private say(text: string, force = false): void {
    if (!this.voiceOn || !this.onSay || !this.canSpeak()) return;
    if (!force && text === this.lastSaid && this.t - this.lastSaidAt < 6) return;
    this.lastSaid = text;
    this.lastSaidAt = this.t;
    this.onSay(text);
  }

  private arrive(): NavInfo {
    const t = this.target!;
    this.say(GPS_SAY.arrived, true);
    this.cancel();
    this.onArrive?.(t);
    return { remaining: 0, turn: null, wrongWay: false, phase: this.phase, arrived: true };
  }

  update(dt: number, pos: NavPos): NavInfo | null {
    this.t += dt;
    this.cool -= dt;
    if (!this.target || !this.route) return null;
    this.last = pos;
    // wsiadanie / wysiadanie zmienia sposób prowadzenia
    if ((pos.inCar ? 'car' : 'foot') !== this.mode) this.plan(pos);
    const tg = this.target;
    let rt = this.route;
    const dTarget = Math.hypot(tg.x - pos.x, tg.z - pos.z);
    // autem „dojeżdżamy” tylko wtedy, gdy trasa nie kończy się dojściem pieszo
    if (pos.inCar ? rt.walkS === Infinity && dTarget < 6 : dTarget < 4.2) return this.arrive();
    // autem poruszamy się tylko po części „drogowej” trasy
    const drivable = () => (pos.inCar ? this.route!.walkS : Infinity);
    let pr = rt.project(pos.x, pos.z, this.s, drivable());
    this.s = pr.s;
    if (pos.inCar && rt.walkS === Infinity && pr.s > rt.total - 5 && dTarget < 10) return this.arrive();

    // dojazd na „parking” przy celu pieszym
    if (pos.inCar && this.phase === 'drive' && rt.walkS < Infinity) {
      const park = rt.at(rt.walkS);
      if ((pr.s >= rt.walkS - 6 && pr.dist < 7) || Math.hypot(park.x - pos.x, park.z - pos.z) < 8) {
        this.phase = 'park';
        this.say(GPS_SAY.park, true);
      }
    }

    // zjechanie z trasy → przeliczenie (z opóźnieniem, żeby nie liczyć co klatkę)
    const limit = !pos.inCar ? 8 : this.phase === 'park' ? 22 : 10;
    if (pr.dist > limit) {
      this.offTime += dt;
      if (this.offTime > 0.7 && this.cool <= 0) {
        this.cool = 1.5;
        this.rerouteCount++;
        this.plan(pos);
        rt = this.route;
        pr = rt.project(pos.x, pos.z, 0, drivable());
        this.quietUntil = this.t + 2;
        this.say(GPS_SAY.reroute, true);
      }
    } else this.offTime = 0;

    // jazda (marsz) w złą stronę
    if (this.phase !== 'park') {
      const ahead = rt.at(pr.s + 2);
      const moveYaw = pos.yaw + (pos.speed < -0.5 ? Math.PI : 0);
      const dot = Math.sin(moveYaw) * ahead.dx + Math.cos(moveYaw) * ahead.dz;
      if (Math.abs(pos.speed) > 1.2 && dot < -0.35) this.wrongTime += dt;
      else if (dot > 0.25) this.wrongTime = 0;
      const wrong = this.wrongTime > 1.0;
      if (wrong && !this.wrongWay) this.say(GPS_SAY.uturn, true);
      this.wrongWay = wrong;
      if (this.wrongTime > 8 && this.cool <= 0) {
        // uparcie w przeciwną stronę – licz trasę na nowo (może objazd w przód będzie lepszy)
        this.cool = 3;
        this.rerouteCount++;
        this.plan(pos);
        rt = this.route;
        pr = rt.project(pos.x, pos.z, 0, drivable());
        this.say(GPS_SAY.reroute, true);
      }
    } else this.wrongWay = false;

    let turn = rt.nextTurn(pr.s);
    if (turn && pos.inCar && turn.s > rt.walkS) turn = null;
    if (turn) this.speakTurn(turn.index, turn.dir, turn.dist);
    const remaining = Math.max(dTarget, rt.total - pr.s);
    this.view?.update(dt, { s: pr.s, dist: dTarget, wrongWay: this.wrongWay });
    return { remaining, turn: turn ? { dist: turn.dist, dir: turn.dir } : null, wrongWay: this.wrongWay, phase: this.phase, arrived: false };
  }

  private speakTurn(index: number, dir: TurnDir, dist: number): void {
    if (this.wrongWay || this.t < this.quietUntil || this.phase === 'park') return;
    const stages = STAGES[this.mode];
    for (let i = stages.length - 1; i >= 0; i--) {
      const [lo, hi] = stages[i];
      if (dist > hi || dist <= lo) continue;
      const key = `${index}:${i}`;
      if (this.spoken.has(key)) return;
      for (let j = 0; j <= i; j++) this.spoken.add(`${index}:${j}`);
      this.say(turnPhrase(dir, dist, i === stages.length - 1), true);
      return;
    }
  }

  /** trasa do narysowania na mapach (od bieżącej pozycji do celu) */
  remainingPath(): Pt[] | null {
    if (!this.route) return null;
    return this.route.remaining(this.last.x, this.last.z, this.s);
  }
}
