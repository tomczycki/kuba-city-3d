/** Taksówkarz: dwóch pasażerów mówi po angielsku/hiszpańsku, dokąd chce jechać – trzeba zrozumieć i dowieźć. */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { TAXI_THANKS, taxiLines } from '../config/activityPhrases';
import { PLACES, placeById, toPlace } from '../config/places';
import { pick, shuffle } from '../core/rng';
import { buildStander } from '../entities/character';
import { meters, rewardFor, type Activity, type ActivityContext, type Status, type Target } from './base';
import { dist, taxiQuestion } from './logic';

const RIDES = 2;
const LOOKS = [
  { shirt: '#7b2cbf', pants: '#212529', skin: '#f2c19b', hair: '#e9ecef' },
  { shirt: '#2a9d8f', pants: '#264653', skin: '#c68863', hair: '#1b1b1b' },
  { shirt: '#f4a261', pants: '#1d3557', skin: '#f6d3b3', hair: '#a0522d' },
  { shirt: '#4cc9f0', pants: '#343a40', skin: '#eab38a', hair: '#6b3f1d' },
];

interface Ride {
  from: string;
  to: string;
  lang: 'en' | 'es';
  look: number;
}

export class TaxiActivity implements Activity {
  private rides: Ride[] = [];
  private index = 0;
  private phase: 'pickup' | 'ask' | 'drive' = 'pickup';
  /** komfort pasażera 0..100 (stłuczki i pędzenie go obniżają) */
  private comfort = 100;
  private comforts: number[] = [];
  private mistakes = 0;
  /** adresy wybrane dobrze za pierwszym razem */
  private firstTry = 0;
  private person: { root: TransformNode; armR: TransformNode; dispose(): void } | null = null;
  private fast = 0;
  private carWarned = false;
  /** pytanie zamknięte bez odpowiedzi – nie otwieramy go od nowa, dopóki auto stoi obok */
  private askedAway = false;

  constructor(private c: ActivityContext, data?: Record<string, unknown>) {
    const valid = (r: Ride) => !!placeById(r.from) && !!placeById(r.to) && !!c.h.city.anchor(r.from) && !!c.h.city.anchor(r.to);
    if (data && Array.isArray(data.rides) && data.rides.length === RIDES && (data.rides as Ride[]).every(valid)) {
      this.rides = data.rides as Ride[];
      this.index = Number(data.index) || 0;
      this.comforts = (data.comforts as number[] | undefined) ?? [];
      this.mistakes = Number(data.mistakes) || 0;
      // zadanie zaczęte w starszej wersji: ukończone kursy liczymy jako dobre od razu
      this.firstTry = data.firstTry === undefined ? this.index : Number(data.firstTry) || 0;
      // wczytane w trakcie kursu: pasażer czeka znów przy drzwiach
    } else this.rides = this.makeRides();
    this.showPassenger();
  }

  private makeRides(): Ride[] {
    const h = this.c.h,
      rng = this.c.rng;
    const stand = h.npcPos('taxi') ?? h.pos();
    const usable = PLACES.filter((p) => h.city.anchor(p.id));
    const rides: Ride[] = [];
    let at = stand;
    const firstLang = pick(rng, ['en', 'es'] as const);
    for (let i = 0; i < RIDES; i++) {
      // pasażer czeka niedaleko (ale nie przy tym samym miejscu), cel – co najmniej 120 m dalej
      const from = shuffle(rng, usable).find((p) => {
        const d = dist(h.city.anchor(p.id)!.door, at);
        return d > 30 && d < 170;
      }) ?? pick(rng, usable);
      const fromDoor = h.city.anchor(from.id)!.door;
      const to =
        shuffle(rng, usable).find((p) => p.id !== from.id && !rides.some((r) => r.to === p.id) && dist(h.city.anchor(p.id)!.door, fromDoor) > 120) ??
        pick(rng, usable.filter((p) => p.id !== from.id));
      rides.push({ from: from.id, to: to.id, lang: i % 2 === 0 ? firstLang : firstLang === 'en' ? 'es' : 'en', look: Math.floor(rng() * LOOKS.length) });
      at = h.city.anchor(to.id)!.door;
    }
    return rides;
  }

  private ride(): Ride {
    return this.rides[Math.min(this.index, this.rides.length - 1)];
  }

  private door(id: string): { x: number; z: number } {
    return this.c.h.city.anchor(id)!.door;
  }

  private showPassenger(at?: { x: number; z: number }): void {
    this.person?.dispose();
    const r = this.ride(),
      h = this.c.h;
    const m = buildStander(h.scene, h.mats, { ...LOOKS[r.look], shoes: '#222' }, 'taxi_pax');
    const p = at ?? this.door(r.from);
    m.root.position.set(p.x, 0.12, p.z);
    const rot = h.city.anchor(r.from)?.rot ?? 0;
    m.root.rotation.y = rot;
    this.person = { root: m.root, armR: m.armR, dispose: () => m.root.dispose(false, false) };
  }

  private hidePassenger(): void {
    this.person?.dispose();
    this.person = null;
  }

  status(): Status {
    const h = this.c.h,
      r = this.ride(),
      car = h.car();
    const head = `🚕 Kurs ${this.index + 1}/${RIDES}`;
    if (!car) return { html: `${head}: <b>wsiądź do auta</b><small>Pasażer czeka obok ${placeById(r.from)!.gen}</small>` };
    if (this.phase === 'drive') {
      const to = placeById(r.to)!;
      const d = dist(h.pos(), this.door(r.to));
      return { html: `${head}: zawieź <b>${toPlace(to)}</b><small>${meters(d)} · komfort ${this.comfort > 70 ? '😊' : this.comfort > 40 ? '😐' : '😟'} ${Math.round(this.comfort)}%</small>`, say: { text: taxiLines(to, r.lang)[0], lang: r.lang } };
    }
    const d = dist(h.pos(), this.door(r.from));
    const tip = this.askedAway ? 'odjedź kawałek i podjedź jeszcze raz' : `${meters(d)} · stań tuż obok`;
    return { html: `${head}: podjedź po pasażera<small>${tip}</small>` };
  }

  target(): Target | null {
    const r = this.ride();
    const id = this.phase === 'drive' ? r.to : r.from;
    return { ...this.door(id), icon: this.phase === 'drive' ? '🏁' : '🙋', label: this.phase === 'drive' ? placeById(r.to)!.pl : 'Pasażer' };
  }

  gps(): Target | null {
    return this.c.h.car() ? this.target() : null;
  }

  update(dt: number, t: number): void {
    const h = this.c.h,
      car = h.car(),
      r = this.ride();
    if (this.person) this.person.armR.rotation.x = -2.4 + Math.sin(t * 6) * 0.4;
    if (!car) {
      if (!this.carWarned && this.phase === 'drive') {
        this.carWarned = true;
        h.hud.toast('Pasażer czeka w aucie – wsiądź z powrotem 🚕', 'info');
      }
      return;
    }
    this.carWarned = false;
    const speed = Math.abs(car.speed);
    if (this.phase === 'pickup') {
      const d = dist(h.pos(), this.door(r.from));
      if (d > 14) this.askedAway = false;
      if (d < 10 && speed < 1 && !this.askedAway) this.askDestination();
      return;
    }
    if (this.phase !== 'drive') return;
    // pędzenie obniża komfort
    if (speed > 15) {
      this.fast += dt;
      if (this.fast > 1) this.comfort = Math.max(0, this.comfort - dt * 5);
    } else this.fast = 0;
    if (dist(h.pos(), this.door(r.to)) < 12 && speed < 1) this.arrive();
  }

  private askDestination(): void {
    this.phase = 'ask';
    this.hidePassenger();
    const h = this.c.h,
      r = this.ride();
    const lv = h.level(r.lang === 'en' ? 'english' : 'spanish');
    h.dialog.ask(
      '🚕 Dokąd jedziemy?',
      taxiQuestion(this.c.rng, placeById(r.to)!, r.lang, lv),
      (wrongs) => {
        this.mistakes += wrongs;
        if (!wrongs) this.firstTry++;
        this.phase = 'drive';
        this.comfort = 100;
        h.hud.toast(`Jedziemy ${toPlace(placeById(r.to)!)}! ${placeById(r.to)!.icon}`, 'good');
      },
      () => {
        // zamknięte okno: pasażer dalej czeka
        this.phase = 'pickup';
        this.askedAway = true;
        this.showPassenger();
      },
    );
  }

  private arrive(): void {
    const h = this.c.h,
      r = this.ride();
    this.comforts.push(this.comfort);
    h.audio.arrive();
    h.fx.pop(this.door(r.to).x, 1.3, this.door(r.to).z, true);
    const thanks = TAXI_THANKS[r.lang];
    void h.speech.speak(thanks, r.lang);
    h.hud.toast(`Pasażer: „${thanks}” 🙂`, 'good');
    this.index++;
    this.phase = 'pickup';
    if (this.index >= this.rides.length) {
      const avg = this.comforts.reduce((a, b) => a + b, 0) / this.comforts.length;
      const stars = avg >= 85 && this.mistakes === 0 ? 3 : avg >= 60 ? 2 : 1;
      h.unlock('taxi');
      this.c.done({ stars, text: `Obaj pasażerowie dojechali. Komfort jazdy: ${Math.round(avg)}%`, ...rewardFor(50, h.level('english'), stars), know: { firstTry: this.firstTry, total: this.rides.length } });
      return;
    }
    this.showPassenger();
  }

  onCarHit(power: number): void {
    if (this.phase !== 'drive' || power < 0.12) return;
    this.comfort = Math.max(0, this.comfort - (10 + power * 30));
    this.c.h.hud.toast('Pasażer: „Ostrożnie!” 😮', 'bad');
  }

  save(): Record<string, unknown> {
    return { rides: this.rides, index: this.index, comforts: this.comforts, mistakes: this.mistakes, firstTry: this.firstTry };
  }

  dispose(): void {
    this.hidePassenger();
  }
}
