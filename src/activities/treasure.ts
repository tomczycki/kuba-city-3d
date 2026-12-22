/** Poszukiwacz skarbów: trzy skrzynie w mieście – wskazówka „blisko czego” i termometr ciepło–zimno. */
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { PLACES } from '../config/places';
import { WORLD } from '../config/world';
import { pick, randInt, shuffle } from '../core/rng';
import { rewardFor, type Activity, type ActivityContext, type Status, type Target } from './base';
import { dist, heatOf } from './logic';
import { chestMesh } from './props';

interface Chest {
  x: number;
  z: number;
  found: boolean;
}

const TOTAL = 3;
/** skarb musi leżeć naprawdę blisko tego, co mówi wskazówka */
const NEAR = 55;

interface Landmark {
  /** budynek z miasta albo stały punkt */
  id?: string;
  at?: { x: number; z: number };
  gen: string;
  en: string;
  es: string;
}

/** miejsca z taksówki i paczek + kilka punktów z południa miasta */
const LANDMARKS: Landmark[] = [
  ...PLACES,
  { id: 'garage', gen: 'garażu', en: 'the garage', es: 'el garaje' },
  { id: 'workshop', gen: 'warsztatu', en: 'the car workshop', es: 'el taller' },
  { id: 'gas_station', gen: 'stacji benzynowej', en: 'the petrol station', es: 'la gasolinera' },
  { id: 'sports_hall', gen: 'hali sportowej', en: 'the sports hall', es: 'el polideportivo' },
  { at: { x: 126.5, z: -125 }, gen: 'wiatraka', en: 'the windmill', es: 'el molino' },
];
const PONDS = [
  { x: 130, z: -170, r: 13 },
  { x: 170, z: 170, r: 13 },
];

export class TreasureActivity implements Activity {
  private chests: Chest[] = [];
  private mesh: Mesh | null = null;
  private time = 0;
  private lastHeat = -1;

  constructor(private c: ActivityContext, data?: Record<string, unknown>) {
    if (data && Array.isArray(data.chests) && data.chests.length === TOTAL && (data.chests as Chest[]).every((c) => !!c && Number.isFinite(Number(c.x)) && Number.isFinite(Number(c.z)))) {
      this.chests = (data.chests as Chest[]).map((c) => ({ x: Number(c.x), z: Number(c.z), found: !!c.found }));
      this.time = Number(data.time) || 0;
    } else this.chests = this.hide();
    this.showNext();
  }

  /** wolne miejsce na trawie lub placu: nie w budynku, nie w stawie, z dojściem z każdej strony */
  private freeSpot(x: number, z: number): boolean {
    const h = this.c.h;
    if (PONDS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r)) return false;
    for (const b of h.city.map.buildings) {
      const c = Math.cos(b.rot),
        s = Math.sin(b.rot);
      const lx = c * (x - b.x) - s * (z - b.z),
        lz = s * (x - b.x) + c * (z - b.z);
      if (Math.abs(lx) < b.w / 2 + 2 && Math.abs(lz) < b.d / 2 + 2) return false;
    }
    if (h.phys.groundAt(x, z, 1.5) > 0.3) return false;
    for (const [dx, dz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (!h.phys.isFree(x + dx, z + dz, 0.8)) return false;
    return true;
  }

  private where(l: Landmark): { x: number; z: number } | null {
    return l.at ?? this.c.h.city.anchor(l.id!)?.door ?? null;
  }

  private nearest(c: { x: number; z: number }): { mark: Landmark; d: number } {
    let best = LANDMARKS[0],
      bd = Infinity;
    for (const l of LANDMARKS) {
      const p = this.where(l);
      if (!p) continue;
      const d = dist(p, c);
      if (d < bd) {
        bd = d;
        best = l;
      }
    }
    return { mark: best, d: bd };
  }

  private hide(): Chest[] {
    const rng = this.c.rng,
      start = this.c.h.npcPos('treasure') ?? this.c.h.pos();
    const out: Chest[] = [];
    // garaż i warsztat (1,0) są w środku puste – tam skrzyń nie chowamy
    const blocks = shuffle(rng, WORLD.blockCenters.flatMap((x, i) => WORLD.blockCenters.map((z, j) => ({ x, z, i, j })))).filter((b) => !(b.i === 1 && b.j === 0));
    for (const minD of [70, 40, 0])
      for (const b of blocks) {
        if (out.length >= TOTAL) return out;
        if (out.some((c) => Math.hypot(c.x - b.x, c.z - b.z) < 80) || Math.hypot(start.x - b.x, start.z - b.z) < minD) continue;
        for (let t = 0; t < 60; t++) {
          const x = b.x + randInt(rng, -36, 36),
            z = b.z + randInt(rng, -36, 36);
          if (this.nearest({ x, z }).d < NEAR && this.freeSpot(x, z)) {
            out.push({ x, z, found: false });
            break;
          }
        }
      }
    // awaryjnie (gdyby losowanie zawiodło): parki
    while (out.length < TOTAL) out.push({ x: 150 + (out.length - 1) * 12, z: 150, found: false });
    return out;
  }

  private current(): Chest | null {
    return this.chests.find((c) => !c.found) ?? null;
  }

  private showNext(): void {
    const c = this.current(),
      h = this.c.h;
    this.mesh?.dispose();
    this.mesh = null;
    if (!c) return;
    this.mesh = chestMesh(h.scene, h.mats);
    this.mesh.scaling.setAll(1.25);
    this.mesh.position.set(c.x, h.phys.groundAt(c.x, c.z, 1.5) + 0.02, c.z);
    this.mesh.rotation.y = pick(this.c.rng, [0, Math.PI / 2, Math.PI, -Math.PI / 2]);
    this.mesh.setEnabled(false);
  }

  status(): Status {
    const c = this.current(),
      h = this.c.h;
    const found = this.chests.filter((x) => x.found).length;
    if (!c) return { html: '🗺️ Wszystkie skrzynie znalezione!' };
    const p = this.nearest(c).mark;
    const lv = h.level('spanish');
    const lang: 'pl' | 'en' | 'es' = h.level('english') === 0 && lv === 0 ? 'pl' : found % 2 === 0 ? 'en' : 'es';
    const text = lang === 'en' ? `The treasure is near ${p.en}.` : lang === 'es' ? `El tesoro está cerca de ${p.es}.`.replace(' de el ', ' del ') : `Skarb jest blisko ${p.gen}.`;
    const heat = heatOf(dist(h.pos(), c));
    const tip = h.car() && heat.level >= 4 ? 'Wysiądź i szukaj pieszo!' : heat.label;
    return { html: `🗺️ Skrzynia ${found + 1}/${TOTAL}: <b>${text}</b><small>${heat.icon} ${tip}</small>`, say: { text, lang } };
  }

  target(): Target | null {
    return null;
  }

  gps(): Target | null {
    return null;
  }

  update(dt: number, t: number): void {
    this.time += dt;
    const c = this.current(),
      h = this.c.h;
    if (!c || !this.mesh) return;
    const d = dist(h.pos(), c);
    const heat = heatOf(d).level;
    if (heat > this.lastHeat && this.lastHeat >= 0 && heat >= 3) h.audio.click();
    this.lastHeat = heat;
    this.mesh.setEnabled(d < 25);
    this.mesh.scaling.setAll(1.25 + Math.sin(t * 3) * 0.05);
    if (h.car() || d > 2.2) return;
    c.found = true;
    h.audio.fanfare();
    h.fx.pop(c.x, 1.4, c.z, true);
    const n = this.chests.filter((x) => x.found).length;
    h.hud.toast(`💰 Skrzynia ${n}/${TOTAL}! Świetne poszukiwanie!`, 'good');
    this.lastHeat = -1;
    if (n >= TOTAL) {
      const stars = this.time < 240 ? 3 : this.time < 420 ? 2 : 1;
      h.unlock('treasure');
      this.c.done({ stars, text: `Wszystkie skrzynie znalezione w ${Math.floor(this.time / 60)} min ${Math.floor(this.time % 60)} s!`, ...rewardFor(45, h.level('english'), stars) });
      return;
    }
    this.showNext();
  }

  save(): Record<string, unknown> {
    return { chests: this.chests, time: Math.round(this.time) };
  }

  dispose(): void {
    this.mesh?.dispose();
    this.mesh = null;
  }
}
