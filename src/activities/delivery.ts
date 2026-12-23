/** Kurier: najpierw policz wagę paczek, potem zanieś je pod trzy adresy (od poziomu średniego po EN/ES). */
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { deliverySay } from '../config/activityPhrases';
import { PLACES, type PlaceDef, placeById } from '../config/places';
import { shuffle } from '../core/rng';
import { learnReward, meters, starsForMistakes, type Activity, type ActivityContext, type Status, type Target } from './base';
import { dist, parcelQuestion } from './logic';
import { parcelMesh } from './props';

interface Stop {
  place: string;
  /** język adresu: 'pl' na łatwym, potem na zmianę angielski i hiszpański */
  lang: 'pl' | 'en' | 'es';
}

export class DeliveryActivity implements Activity {
  private stops: Stop[] = [];
  private done = 0;
  private mistakes = 0;
  private asked = false;
  private carried: Mesh | null = null;
  private hintShown = false;

  constructor(private c: ActivityContext, data?: Record<string, unknown>) {
    const h = c.h;
    if (data && Array.isArray(data.stops) && data.stops.length === 3 && data.stops.every((s) => placeById((s as Stop).place) && h.city.anchor((s as Stop).place))) {
      this.stops = data.stops as Stop[];
      this.done = Number(data.done) || 0;
      this.mistakes = Number(data.mistakes) || 0;
      this.asked = data.asked === true;
    } else this.stops = this.pickStops();
    if (!this.asked) this.ask();
  }

  /** trzy adresy daleko od siebie i od poczty */
  private pickStops(): Stop[] {
    const h = this.c.h,
      level = h.level('english');
    const start = h.npcPos('delivery') ?? h.pos();
    const all = shuffle(this.c.rng, PLACES.filter((p) => p.id !== 'post_office' && h.city.anchor(p.id)));
    const chosen: PlaceDef[] = [];
    for (const minDist of [70, 45, 0])
      for (const p of all) {
        if (chosen.length >= 3 || chosen.includes(p)) continue;
        const d = h.city.anchor(p.id)!.door;
        if (dist(d, start) < minDist || chosen.some((q) => dist(d, h.city.anchor(q.id)!.door) < minDist)) continue;
        chosen.push(p);
      }
    return chosen.map((p, i) => ({ place: p.id, lang: level === 0 ? 'pl' : i % 2 ? 'es' : 'en' }));
  }

  private ask(): void {
    const q = parcelQuestion(this.c.rng, this.c.h.level('math'), this.stops.length);
    this.c.h.dialog.ask(
      '📦 Paczki do wysłania',
      q,
      (wrongs) => {
        this.mistakes += wrongs;
        this.asked = true;
        this.c.h.audio.coin(false);
      },
      () => this.c.abort(),
    );
  }

  private stop(): Stop {
    return this.stops[Math.min(this.done, this.stops.length - 1)];
  }

  private door(): { x: number; z: number } {
    return this.c.h.city.anchor(this.stop().place)!.door;
  }

  /** nazwa adresu w języku przystanku */
  private address(s: Stop): { name: string; say: string } {
    const p = placeById(s.place)!;
    return { name: s.lang === 'en' ? p.en : s.lang === 'es' ? p.es : p.pl, say: deliverySay(p, s.lang) };
  }

  status(): Status {
    if (!this.asked) return { html: '📦 Policz paczki…' };
    const h = this.c.h,
      s = this.stop(),
      a = this.address(s),
      d = dist(h.pos(), this.door());
    const car = h.car();
    const tip = car && d < 16 ? '<small>Wysiądź i zanieś paczkę pod drzwi 🚶</small>' : `<small>${meters(d)} – ${car ? 'dojedź i wysiądź' : 'podejdź pod drzwi'}</small>`;
    return { html: `📦 Paczka ${this.done + 1}/${this.stops.length}: <b>${a.name}</b>${tip}`, say: { text: a.say, lang: s.lang } };
  }

  target(): Target | null {
    if (!this.asked) return null;
    const s = this.stop(),
      a = this.address(s);
    // po angielsku/hiszpańsku GPS nie zdradza adresu (i nie czyta go polskim głosem)
    return { ...this.door(), icon: '📦', label: `Paczka: ${a.name}`, say: s.lang === 'pl' ? `paczka: ${a.name}` : 'paczka' };
  }

  gps(): Target | null {
    return this.target();
  }

  update(): void {
    if (!this.asked) return;
    const h = this.c.h,
      player = h.player();
    const onFoot = !h.car();
    // paczka w rękach postaci
    // zmiana stroju przebudowuje postać i usuwa paczkę razem z nią
    if (!this.carried || this.carried.isDisposed()) this.carried = parcelMesh(h.scene, h.mats);
    const root = player.model.body;
    if (this.carried.parent !== root) {
      this.carried.parent = root;
      this.carried.position.set(0, 0.8, 0.4);
    }
    this.carried.setEnabled(onFoot);
    if (!onFoot) return;
    const d = dist(h.pos(), this.door());
    if (d > 2.8) {
      if (d < 8 && !this.hintShown) {
        this.hintShown = true;
        h.hud.toast('Podejdź pod same drzwi 🚪', 'info');
      }
      return;
    }
    const s = this.stop(),
      p = placeById(s.place)!;
    h.audio.arrive();
    h.fx.pop(this.door().x, 1.3, this.door().z, true);
    h.hud.toast(s.lang === 'pl' ? `📦 Dostarczone: ${p.pl}!` : `📦 Dostarczone! ${s.lang === 'en' ? p.en : p.es} = ${p.pl}`, 'good');
    this.done++;
    this.hintShown = false;
    if (this.done >= this.stops.length) {
      const stars = starsForMistakes(this.mistakes);
      h.unlock('courier');
      this.c.done({ stars, text: 'Wszystkie paczki są na miejscu!', ...learnReward(40, h.level('math'), stars), know: { firstTry: this.mistakes ? 0 : 1, total: 1 } });
    }
  }

  save(): Record<string, unknown> {
    return { stops: this.stops, done: this.done, mistakes: this.mistakes, asked: this.asked };
  }

  dispose(): void {
    this.carried?.dispose();
    this.carried = null;
  }
}
