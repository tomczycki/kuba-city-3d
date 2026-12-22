/**
 * Szkoła jazdy: trasa z poleceniami. Liczą się: czerwone światło, strefa 30, znak STOP, za szybka jazda
 * i stłuczki. Najwyżej dwa błędy = zdane (prawo jazdy).
 */
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { signal, type Dir } from '../traffic/lanes';
import { rewardFor, type Activity, type ActivityContext, type Status, type Target, type Say } from './base';
import { crossingAt, dist, headingDir } from './logic';
import { ringMesh, signPost } from './props';

type Turn = 'straight' | 'left' | 'right';

interface Point {
  x: number;
  z: number;
  /** polecenie wypowiadane, gdy zbliżamy się do skrzyżowania przed tym punktem */
  turn?: Turn;
}

/** trasa: start na wschód od szkoły jazdy, pętla przez 4 skrzyżowania, meta po drugiej stronie drogi */
export const ROUTE: Point[] = [
  { x: 135, z: 2.5 },
  { x: 86, z: 2.5, turn: 'straight' },
  { x: 2.5, z: 14, turn: 'right' },
  { x: -14, z: 102.5, turn: 'left' },
  { x: -102.5, z: 86, turn: 'left' },
  { x: -86, z: -2.5, turn: 'left' },
  { x: 14, z: -2.5, turn: 'straight' },
  { x: 114, z: -2.5, turn: 'straight' },
  { x: 140, z: -2.5 },
];

/** strefa 30: odcinek na północ od skrzyżowania (0,0) */
const ZONE = { x: 2.5, z0: 14, z1: 92 };
/** znak STOP na odcinku na południe: trzeba się zatrzymać między zFrom a zLine */
const STOP = { x: -102.5, zFrom: 62, zLine: 46 };

const TURNS: Record<Turn, { pl: string; en: string; icon: string }> = {
  straight: { pl: 'jedź prosto', en: 'Go straight.', icon: '⬆️' },
  left: { pl: 'skręć w lewo', en: 'Turn left.', icon: '⬅️' },
  right: { pl: 'skręć w prawo', en: 'Turn right.', icon: '➡️' },
};

export class DrivingActivity implements Activity {
  private index = 0;
  private mistakes: string[] = [];
  private ring: Mesh;
  private signs: Mesh[] = [];
  private inside: string | null = null;
  private fast = 0;
  private slow = 0;
  private stopped = false;
  private stopDone = false;
  private zoneDone = false;
  /** podpowiedź o zgubionej trasie już padła */
  private lost = false;

  constructor(private c: ActivityContext, data?: Record<string, unknown>) {
    const h = c.h;
    this.index = Math.max(0, Math.min(ROUTE.length - 1, Number(data?.index) || 0));
    this.mistakes = Array.isArray(data?.mistakes) ? (data.mistakes as string[]) : [];
    this.stopDone = data?.stopDone === true;
    this.zoneDone = data?.zoneDone === true;
    this.ring = ringMesh(h.scene, 'drive_ring', '#ffd23f', 5);
    const at = (kind: 'speed30' | 'stop', x: number, z: number) => {
      const s = signPost(h.scene, h.mats, kind);
      s.position.set(x, h.phys.groundAt(x, z, 0.8), z);
      this.signs.push(s);
    };
    at('speed30', ZONE.x + 4, ZONE.z0 + 2);
    at('stop', STOP.x - 4, STOP.zLine - 1.5);
    this.placeRing();
  }

  private placeRing(): void {
    const p = ROUTE[this.index];
    this.ring.position.set(p.x, 0.3, p.z);
  }

  private level(): number {
    return this.c.h.level('road');
  }

  private command(turn: Turn): { html: string; say: Say } {
    const t = TURNS[turn];
    const en = this.level() >= 1;
    return en
      ? { html: `${t.icon} <b>${t.en}</b>${this.level() < 3 ? ` <small>(${t.pl})</small>` : ''}`, say: { text: t.en, lang: 'en' } }
      : { html: `${t.icon} Na skrzyżowaniu <b>${t.pl}</b>`, say: { text: `Na skrzyżowaniu ${t.pl}.`, lang: 'pl' } };
  }

  status(): Status {
    const h = this.c.h,
      car = h.car();
    const p = ROUTE[this.index];
    const faults = this.mistakes.length ? ` · błędy: ${this.mistakes.length}/2` : '';
    const head = `🚦 Szkoła jazdy ${this.index + 1}/${ROUTE.length}`;
    if (!car) return { html: `${head}<small>Wsiądź do auta</small>` };
    const d = Math.round(dist(h.pos(), p));
    if (this.index === 0) return { html: `${head}: <b>jedź na start</b><small>Żółte koło · ${d} m · jedź na zachód</small>`, say: { text: 'Jedź na start. Żółte koło wskaże drogę.', lang: 'pl' } };
    if (!p.turn) return { html: `${head}: <b>meta przed Tobą</b><small>${d} m${faults}</small>`, say: { text: 'Meta przed tobą. Zatrzymaj się w żółtym kole.', lang: 'pl' } };
    const cmd = this.command(p.turn);
    const speed = Math.round(Math.abs(car.speed) * 3.6);
    const zone = this.inZone(car.x, car.z) ? ` · <b class="limit">strefa 30: ${speed} km/h</b>` : '';
    return { html: `${head}: ${cmd.html}<small>${d} m${zone}${faults}</small>`, say: cmd.say };
  }

  target(): Target | null {
    const p = ROUTE[this.index];
    return { x: p.x, z: p.z, icon: '🚦', label: 'Szkoła jazdy' };
  }

  gps(): Target | null {
    // tylko dojazd na start; potem liczą się polecenia instruktora
    return this.index === 0 && this.c.h.car() ? this.target() : null;
  }

  private inZone(x: number, z: number): boolean {
    return Math.abs(x - ZONE.x) < 6 && z > ZONE.z0 && z < ZONE.z1;
  }

  private fault(what: string, msg: string): void {
    // ten sam błąd (np. stłuczka na tym samym odcinku) liczy się raz
    if (this.mistakes.includes(what)) return;
    this.mistakes.push(what);
    this.c.h.hud.toast(msg, 'bad');
    this.c.h.audio.bump(3);
    this.c.h.speech.speak(msg.replace(/^\S+\s/, ''), 'pl');
  }

  update(dt: number, t: number): void {
    const h = this.c.h,
      car = h.car();
    this.ring.rotation.y = t * 1.5;
    this.ring.scaling.setAll(1 + Math.sin(t * 4) * 0.08);
    if (!car) return;
    const speed = Math.abs(car.speed);
    // przed startem przepisy jeszcze nie liczą się
    if (this.index > 0) {
      // czerwone światło: liczy się moment wjazdu na skrzyżowanie
      const node = crossingAt(car.x, car.z);
      const key = node ? `${node.i},${node.j}` : null;
      if (key && this.inside !== key && speed > 1.5) {
        const dir = headingDir(car.speed >= 0 ? car.yaw : car.yaw + Math.PI) as Dir;
        if (signal(t, dir) === 'red') this.fault(`red:${key}:${Math.floor(t)}`, '🔴 Czerwone światło! Trzeba stanąć.');
      }
      this.inside = key;
      if (!this.zoneDone && this.inZone(car.x, car.z) && speed > 9) {
        this.slow += dt;
        if (this.slow > 1.2) {
          this.zoneDone = true;
          this.fault('zone', '🐢 W strefie 30 jedź wolniej!');
        }
      } else this.slow = 0;
      if (speed > 16) {
        this.fast += dt;
        if (this.fast > 1.5) {
          this.fault(`fast:${this.index}`, '🚨 Za szybko! Zwolnij.');
          this.fast = 0;
        }
      } else this.fast = 0;
      if (!this.stopDone && Math.abs(car.x - STOP.x) < 6) {
        if (car.z < STOP.zFrom && car.z > STOP.zLine - 2 && speed < 0.4) this.stopped = true;
        // punkt 4 (na odcinku na południe) już minięty, więc jedziemy przez STOP w stronę punktu 5
        if (car.z < STOP.zLine - 3 && car.z > STOP.zLine - 20 && this.index === 5) {
          this.stopDone = true;
          if (!this.stopped) this.fault('stop', '🛑 Przed znakiem STOP trzeba się zatrzymać!');
          else h.hud.toast('🛑 Świetnie, pełne zatrzymanie!', 'good');
        }
      }
    }
    const p = ROUTE[this.index];
    const last = this.index === ROUTE.length - 1;
    if (dist(car, p) < 6 && (!last || speed < 1.5)) {
      h.audio.coin(false);
      if (this.index === 0) h.hud.toast('🚦 Start! Słuchaj poleceń instruktora.', 'good');
      if (last) return this.finish();
      this.index++;
      this.lost = false;
      this.placeRing();
    } else if (this.index > 0 && dist(car, p) > 140) {
      // zgubiona trasa: wracamy do ostatniego punktu
      if (!this.lost) {
        this.lost = true;
        h.hud.toast('↩️ To nie ta droga – zawróć do żółtego koła.', 'info');
      }
    }
  }

  private finish(): void {
    const h = this.c.h,
      n = this.mistakes.length;
    if (n > 2) {
      this.c.done({ stars: 0, text: `${n < 5 ? 'Były' : 'Było'} ${n} ${n < 5 ? 'błędy' : 'błędów'}. Poćwicz: stawaj na czerwonym i na STOP, w strefie 30 jedź wolno. Spróbuj jeszcze raz!`, coins: 0, xp: 5 });
      return;
    }
    const stars = 3 - n;
    h.unlock('license');
    this.c.done({ stars, text: n ? `Zdane! Błędy: ${n}. Masz prawo jazdy KUBA CITY 🪪` : 'Zdane bezbłędnie! Masz prawo jazdy KUBA CITY 🪪', ...rewardFor(60, this.level(), stars) });
  }

  onCarHit(power: number): void {
    if (this.index > 0 && power > 0.15) this.fault(`hit:${this.index}`, '💥 Ostrożnie! Stłuczka.');
  }

  save(): Record<string, unknown> {
    return { index: this.index, mistakes: this.mistakes, stopDone: this.stopDone, zoneDone: this.zoneDone };
  }

  dispose(): void {
    this.ring.dispose(false, true);
    for (const s of this.signs) s.dispose();
    this.signs = [];
  }
}
