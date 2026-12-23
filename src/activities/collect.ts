/** Zbieranie słówek w parku: polecenie po angielsku albo hiszpańsku → znajdź właściwą rzecz. */
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { shuffle } from '../core/rng';
import { learnReward, starsForMistakes, type Activity, type ActivityContext, type Status, type Target } from './base';
import { collectSet, itemName, itemTask, type Item, type Task } from './logic';
import { itemMesh } from './props';

interface Placed {
  x: number;
  z: number;
  item: Item;
  taken: boolean;
  mesh: Mesh | null;
}

const ITEMS = 12;
const ASK = 5;
/** staw i wiatrak w parku południowym */
const BLOCKED = [
  { x: 130, z: -170, r: 13 },
  { x: 126.5, z: -125, r: 5 },
];

export class CollectActivity implements Activity {
  private items: Placed[] = [];
  private order: number[] = [];
  private step = 0;
  private mistakes = 0;
  /** rzeczy znalezione bez pomyłki */
  private clean = 0;
  /** nietrafione próby przy bieżącym poleceniu */
  private misses = 0;
  /** zielone kółko pod szukaną rzeczą (po drugiej nietrafionej próbie) */
  private hint: Mesh | null = null;
  private task: Task | null = null;
  private touching = -1;
  /** różowe kółka pod rzeczami (jedna siatka, kopie) – odróżniają je od krzaków i monet */
  private halo: Mesh;

  constructor(private c: ActivityContext, data?: Record<string, unknown>) {
    const h = c.h;
    const okItem = (p: Placed) => !!p?.item?.thing && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.z));
    const okStep = (i: number) => Number.isInteger(i) && i >= 0 && i < ITEMS;
    if (data && Array.isArray(data.items) && data.items.length === ITEMS && (data.items as Placed[]).every(okItem) && Array.isArray(data.order) && (data.order as number[]).every(okStep)) {
      this.items = (data.items as Placed[]).map((p) => ({ x: Number(p.x), z: Number(p.z), item: p.item, taken: !!p.taken, mesh: null }));
      this.order = data.order as number[];
      this.step = Number(data.step) || 0;
      this.mistakes = Number(data.mistakes) || 0;
      // zadanie zaczęte w starszej wersji: dotychczasowe rzeczy liczymy jako znalezione od razu
      this.clean = data.clean === undefined ? this.step : Number(data.clean) || 0;
    } else {
      const set = collectSet(c.rng, ITEMS, ASK);
      const spots = this.spots(h.npcPos('collect') ?? h.pos());
      this.items = set.items.map((item, i) => ({ ...spots[i], item, taken: false, mesh: null }));
      this.order = set.order;
    }
    for (const p of this.items) {
      if (p.taken) continue;
      p.mesh = itemMesh(h.scene, h.mats, p.item);
      // większe niż naprawdę, żeby było je widać z daleka i nie myliły się z monetami
      p.mesh.scaling.setAll(1.6);
      p.mesh.position.set(p.x, h.phys.groundAt(p.x, p.z, 1.2) + 0.85, p.z);
    }
    this.halo = MeshBuilder.CreateTorus('item_halo', { diameter: 1.6, thickness: 0.1, tessellation: 24 }, h.scene);
    const mat = new StandardMaterial('item_halo_m', h.scene);
    mat.disableLighting = true;
    mat.emissiveColor = Color3.FromHexString('#ff70a6');
    this.halo.material = mat;
    this.halo.isPickable = false;
    this.halo.alwaysSelectAsActiveMesh = true;
    const buf = new Float32Array(this.items.length * 16);
    this.items.forEach((p, i) => this.haloMatrix(p).copyToArray(buf, i * 16));
    this.halo.thinInstanceSetBuffer('matrix', buf, 16, false);
    this.nextTask();
  }

  private haloMatrix(p: Placed): Matrix {
    if (p.taken) return Matrix.Scaling(0, 0, 0);
    return Matrix.Translation(p.x, this.c.h.phys.groundAt(p.x, p.z, 1.2) + 0.08, p.z);
  }

  /** wolne miejsca w parku wokół pani Zosi */
  private spots(at: { x: number; z: number }): { x: number; z: number }[] {
    const h = this.c.h,
      rng = this.c.rng;
    const all: { x: number; z: number }[] = [];
    for (let x = 118; x <= 184; x += 6)
      for (let z = -184; z <= -116; z += 6) {
        if (Math.hypot(x - at.x, z - at.z) < 6 || BLOCKED.some((b) => Math.hypot(x - b.x, z - b.z) < b.r)) continue;
        const jx = x + (rng() - 0.5) * 3,
          jz = z + (rng() - 0.5) * 3;
        if (h.phys.groundAt(jx, jz, 1.5) < 0.3 && h.phys.isFree(jx, jz, 0.9)) all.push({ x: jx, z: jz });
      }
    const near = all.filter((p) => Math.hypot(p.x - at.x, p.z - at.z) < 40);
    const chosen: { x: number; z: number }[] = [];
    for (const p of shuffle(rng, near.length >= ITEMS * 2 ? near : all)) {
      if (chosen.length >= ITEMS) break;
      if (chosen.every((q) => Math.hypot(p.x - q.x, p.z - q.z) > 4.5)) chosen.push(p);
    }
    while (chosen.length < ITEMS) chosen.push(all[chosen.length % all.length] ?? { x: at.x + chosen.length, z: at.z + 3 });
    return chosen;
  }

  private showHint(p: Placed): void {
    this.hideHint();
    const h = this.c.h;
    const ring = MeshBuilder.CreateTorus('item_hint', { diameter: 2.2, thickness: 0.22, tessellation: 32 }, h.scene);
    const mat = new StandardMaterial('item_hint_m', h.scene);
    mat.disableLighting = true;
    mat.emissiveColor = Color3.FromHexString('#2bd66f');
    ring.material = mat;
    ring.isPickable = false;
    ring.position.set(p.x, h.phys.groundAt(p.x, p.z, 1.2) + 0.14, p.z);
    this.hint = ring;
  }

  private hideHint(): void {
    this.hint?.dispose(false, true);
    this.hint = null;
  }

  private lang(): 'en' | 'es' {
    return this.step % 2 === 0 ? 'en' : 'es';
  }

  private nextTask(): void {
    const p = this.items[this.order[this.step]];
    const lang = this.lang();
    this.task = p ? itemTask(this.c.rng, p.item, lang, this.c.h.level(lang === 'en' ? 'english' : 'spanish')) : null;
  }

  status(): Status {
    if (!this.task) return { html: '🧺 Koszyk pełny!' };
    const lang = this.lang();
    const car = this.c.h.car();
    // tłumaczenie (czyli odpowiedź) dopiero po drugiej nietrafionej próbie
    const tip = car ? 'Wysiądź i szukaj pieszo' : this.misses >= 2 ? this.task.pl : 'Posłuchaj (🔊) i znajdź';
    return { html: `🧺 ${this.step + 1}/${this.order.length}: <b>${this.task.text}</b><small>${lang === 'en' ? '🇬🇧' : '🇪🇸'} ${tip}</small>`, say: { text: this.task.text, lang } };
  }

  target(): Target | null {
    // znacznik parku, póki jesteśmy daleko
    const at = this.c.h.npcPos('collect');
    return at && Math.hypot(at.x - this.c.h.pos().x, at.z - this.c.h.pos().z) > 60 ? { ...at, icon: '🧺', label: 'Park' } : null;
  }

  gps(): Target | null {
    return this.target();
  }

  update(dt: number, t: number): void {
    const h = this.c.h;
    this.hint?.scaling.setAll(1 + Math.sin(t * 6) * 0.08);
    for (let i = 0; i < this.items.length; i++) {
      const m = this.items[i].mesh;
      if (!m) continue;
      m.rotation.y = t * 1.2 + i;
      m.position.y = h.phys.groundAt(this.items[i].x, this.items[i].z, 1.2) + 0.85 + Math.sin(t * 2.5 + i) * 0.08;
    }
    void dt;
    if (h.car() || !this.task) return;
    const pos = h.pos();
    let near = -1;
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.taken && Math.hypot(p.x - pos.x, p.z - pos.z) < 1.3) near = i;
    }
    if (near < 0) {
      this.touching = -1;
      return;
    }
    if (near === this.touching) return;
    this.touching = near;
    const p = this.items[near];
    const lang = this.lang();
    if (near === this.order[this.step]) {
      p.taken = true;
      p.mesh?.dispose();
      p.mesh = null;
      this.halo.thinInstanceSetMatrixAt(near, this.haloMatrix(p), true);
      h.audio.coin(true);
      h.fx.pop(p.x, 1.2, p.z, true);
      void h.speech.speak(itemName(p.item, lang), lang);
      h.hud.toast(`✔ ${itemName(p.item, lang)} = ${itemName(p.item, 'pl')}`, 'good');
      if (!this.misses) this.clean++;
      this.misses = 0;
      this.hideHint();
      this.step++;
      if (this.step >= this.order.length) {
        const stars = starsForMistakes(this.mistakes, 2);
        h.unlock('collector');
        this.c.done({ stars, text: 'Wszystkie rzeczy są w koszyku!', ...learnReward(35, h.level('english'), stars), know: { firstTry: this.clean, total: this.order.length } });
        return;
      }
      this.nextTask();
    } else {
      this.mistakes++;
      this.misses++;
      h.audio.wrong();
      void h.speech.speak(itemName(p.item, lang), lang);
      if (this.misses === 1) {
        // słówka z polecenia, które sprawiły kłopot, częściej wrócą w lekcjach
        const want = this.items[this.order[this.step]].item;
        const words: string[] = [];
        if (want.thing.shape !== p.item.thing.shape) words.push(want.thing[lang]);
        if (want.color && want.color.id !== p.item.color?.id) words.push(lang === 'es' ? want.color.es.m : want.color.en);
        h.learnMiss(lang, words);
      }
      if (this.misses < 2) {
        h.hud.toast(`To: ${itemName(p.item, lang)} (${itemName(p.item, 'pl')}). Szukaj dalej, dasz radę! 💪`, 'info');
        return;
      }
      // druga nietrafiona próba: pokazujemy właściwą rzecz i czytamy jej nazwę
      const target = this.items[this.order[this.step]];
      this.showHint(target);
      h.hud.toast(`Nic nie szkodzi! Szukamy: ${itemName(target.item, lang)} (${itemName(target.item, 'pl')}) – zielone kółko 🟢`, 'info');
      void h.speech.speak(itemName(target.item, lang), lang, { queue: true });
    }
  }

  save(): Record<string, unknown> {
    return { items: this.items.map(({ x, z, item, taken }) => ({ x, z, item, taken })), order: this.order, step: this.step, mistakes: this.mistakes, clean: this.clean };
  }

  dispose(): void {
    this.hideHint();
    for (const p of this.items) p.mesh?.dispose();
    this.halo.dispose(false, true);
    this.items = [];
  }
}
