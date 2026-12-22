import { HEADLIGHTS, NEONS, PAINTS, PRICES, RIMS, SPOILERS, STRIPES, UPGRADES, cleanPlate } from '../config/tuning';
import type { AudioManager } from '../core/audio';
import type { CarMods } from '../core/save';
import type { Car } from '../entities/car';
import type { WsTab } from './workshop';

interface Item {
  key: string;
  label: string;
  price: number;
  sel: boolean;
  swatch?: string;
  emoji?: string;
  apply: (m: CarMods) => void;
}

interface Pending {
  key: string;
  label: string;
  price: number;
  plate?: boolean;
}

export interface TuningDeps {
  audio: AudioManager;
  money(): number;
  spend(n: number): void;
  toast(t: string, k: 'good' | 'bad' | 'info'): void;
  save(): void;
  markDirty(): void;
  refreshMoney(): void;
  onBuy?(): void;
}

/** Zakładki tuningu w warsztacie: podgląd na żywo przed zakupem, zakup raz – zakładanie za darmo. */
export class TuningPanel {
  private car: Car | null = null;
  private committed!: CarMods;
  private pending: Pending | null = null;
  private tab: WsTab = 'paint';
  private host: HTMLElement | null = null;

  constructor(private d: TuningDeps) {}

  /** nowa wizyta z danym autem */
  begin(car: Car): void {
    this.car = car;
    this.committed = { ...car.state.mods };
    this.pending = null;
    const o = (car.state.owned ??= []);
    const m = car.state.mods;
    for (const k of [`paint:${m.paint}`, `rims:${m.rims}`, `spoiler:${m.spoiler}`, `stripes:${m.stripes}`, `neon:${m.neon}`, `lights:${m.headlights}`, `plate:${m.plate}`]) if (!o.includes(k)) o.push(k);
  }

  /** porzuca niekupiony podgląd */
  revert(): void {
    const car = this.car;
    if (!car) return;
    if (this.pending || JSON.stringify(car.state.mods) !== JSON.stringify(this.committed)) {
      car.state.mods = { ...this.committed };
      car.refreshLook();
    }
    this.pending = null;
  }

  private owned(key: string, price: number): boolean {
    return price === 0 || !!this.car!.state.owned?.includes(key);
  }

  render(tab: WsTab, host: HTMLElement): void {
    this.tab = tab;
    this.host = host;
    this.draw();
  }

  private draw(): void {
    const host = this.host!;
    const car = this.car!;
    const m = car.state.mods;
    const money = this.d.money();
    let html = '';
    const grid = (title: string, items: Item[], base: number, cols = 6) => {
      const cells = items
        .map((it, i) => {
          const own = this.owned(it.key, it.price);
          const face = it.swatch ? `<i class="sw-c" style="background:${it.swatch}"></i>` : `<span class="sw-e">${it.emoji ?? '•'}</span>`;
          return `<button class="sw ${it.sel ? 'sel' : ''} ${own ? 'own' : ''}" data-i="${base + i}" title="${it.label}">${face}${own ? '' : `<small>${it.price}</small>`}</button>`;
        })
        .join('');
      return `<div class="tn-title">${title}</div><div class="sw-grid" style="--cols:${cols}">${cells}</div>`;
    };
    let items: Item[] = [];
    const sections: Item[][] = [];
    const add = (title: string, list: Item[], cols = 6) => {
      html += grid(title, list, sections.flat().length, cols);
      sections.push(list);
    };

    if (this.tab === 'paint') {
      add('🎨 Kolor lakieru', PAINTS.map((p) => ({ key: `paint:${p.id}`, label: `${p.name}${p.finish === 'metal' ? ' (metalik)' : p.finish === 'matte' ? ' (mat)' : ''}`, price: PRICES.paint, sel: m.paint === p.id, swatch: p.color, apply: (x) => { x.paint = p.id; x.finish = p.finish; } })));
      add('🏁 Sportowe pasy', STRIPES.map((s) => ({ key: `stripes:${s.id}`, label: s.name, price: s.id ? PRICES.stripes : 0, sel: m.stripes === s.id, swatch: s.color || '#ffffff', emoji: s.id ? undefined : '🚫', apply: (x) => { x.stripes = s.id; } })));
      html += `<div class="tn-title">🔤 Tablica rejestracyjna</div><div class="plate-row"><input id="plIn" maxlength="8" value="${m.plate}" placeholder="NAPIS"><button class="btn small" id="plBtn">Podgląd</button></div><small>Do 8 znaków: litery, cyfry. Zmiana: ${PRICES.plate} 🪙</small>`;
    } else if (this.tab === 'rims') {
      add('🛞 Felgi', RIMS.map((r, i) => ({ key: `rims:${i}`, label: r.name, price: r.price, sel: m.rims === i, emoji: ['⚪', '✴️', '🟡', '🔴', '🌟', '🌈', '⚫'][i] ?? '⚪', apply: (x) => { x.rims = i; } })), 5);
    } else if (this.tab === 'spoiler') {
      add('🏎️ Spoiler', SPOILERS.map((r, i) => ({ key: `spoiler:${i}`, label: r.name, price: r.price, sel: m.spoiler === i, emoji: ['🚫', '▫️', '🪽', '🏁'][i] ?? '▫️', apply: (x) => { x.spoiler = i; } })), 4);
    } else if (this.tab === 'lights') {
      add('💡 Kolor świateł', HEADLIGHTS.map((h) => ({ key: `lights:${h.id}`, label: h.name, price: h.price, sel: m.headlights === h.id, swatch: h.id, apply: (x) => { x.headlights = h.id; } })));
      add('✨ Neon pod autem', NEONS.map((n) => ({ key: `neon:${n.id}`, label: n.name, price: n.id ? PRICES.neon : 0, sel: m.neon === n.id, swatch: n.color || '#ffffff', emoji: n.id ? undefined : '🚫', apply: (x) => { x.neon = n.id; } })));
    } else if (this.tab === 'engine') {
      html += UPGRADES.map((u) => {
        const lv = m[u.kind];
        const bars = [0, 1, 2].map((i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
        const next = lv < 3 ? u.prices[lv] : 0;
        const btn = lv >= 3 ? '<b class="maxed">MAX ✅</b>' : `<button class="btn ${money >= next ? 'green' : 'blue'} small" data-up="${u.kind}">Poziom ${lv + 1}: ${next} 🪙</button>`;
        return `<div class="up-row"><div class="up-ic">${u.icon}</div><div class="up-info"><b>${u.name}</b><div class="up-bars">${bars}</div><small>${u.desc}</small></div>${btn}</div>`;
      }).join('');
    }
    items = sections.flat();

    // pasek zakupu
    const p = this.pending;
    if (p) {
      const need = p.price - money;
      html += `<div class="buy-bar"><div>👀 Podgląd: <b>${p.label}</b></div>${
        need > 0
          ? `<div class="short">Brakuje ${need} 🪙 – zbieraj monety lub rozwiązuj misje!</div><button class="btn small" id="tnCancel">Anuluj</button>`
          : `<div class="btn-row"><button class="btn green" id="tnBuy">Kup i załóż (${p.price} 🪙)</button><button class="btn small" id="tnCancel">Anuluj</button></div>`
      }</div>`;
    }
    host.innerHTML = html;

    host.querySelectorAll<HTMLButtonElement>('.sw').forEach((b) => (b.onclick = () => this.choose(items[Number(b.dataset.i)])));
    host.querySelectorAll<HTMLButtonElement>('[data-up]').forEach((b) => (b.onclick = () => this.upgrade(b.dataset.up as 'engine' | 'brakes' | 'grip')));
    document.getElementById('tnBuy')?.addEventListener('click', () => this.buy());
    document.getElementById('tnCancel')?.addEventListener('click', () => {
      this.revert();
      this.draw();
    });
    const pi = document.getElementById('plIn') as HTMLInputElement | null;
    if (pi) {
      const prev = () => {
        const v = cleanPlate(pi.value) || 'KUBA';
        this.revert();
        if (v === this.car!.state.mods.plate) return this.draw();
        this.car!.state.mods = { ...this.committed, plate: v };
        this.car!.refreshLook();
        this.pending = { key: `plate:${v}`, label: `Tablica „${v}”`, price: PRICES.plate, plate: true };
        this.draw();
      };
      document.getElementById('plBtn')!.onclick = prev;
      pi.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') prev();
      };
      pi.onkeyup = (e) => e.stopPropagation();
    }
  }

  private choose(it: Item): void {
    const car = this.car!;
    this.revert();
    const mods = { ...this.committed };
    it.apply(mods);
    car.state.mods = mods;
    car.refreshLook();
    this.d.audio.click();
    if (this.owned(it.key, it.price)) {
      this.committed = { ...mods };
      this.pending = null;
      this.d.markDirty();
    } else this.pending = { key: it.key, label: it.label, price: it.price };
    this.draw();
  }

  private buy(): void {
    const p = this.pending;
    const car = this.car!;
    if (!p || this.d.money() < p.price) return;
    this.d.spend(p.price);
    (car.state.owned ??= []).push(p.key);
    this.committed = { ...car.state.mods };
    this.pending = null;
    this.d.audio.buy();
    this.d.toast('Kupione i założone! 🎉', 'good');
    this.d.onBuy?.();
    this.d.save();
    this.d.refreshMoney();
    this.draw();
  }

  private upgrade(kind: 'engine' | 'brakes' | 'grip'): void {
    const car = this.car!;
    this.revert();
    const u = UPGRADES.find((x) => x.kind === kind)!;
    const lv = car.state.mods[kind];
    if (lv >= 3) return;
    const price = u.prices[lv];
    if (this.d.money() < price) {
      this.d.toast(`Brakuje ${price - this.d.money()} 🪙 na to ulepszenie`, 'bad');
      return;
    }
    this.d.spend(price);
    car.state.mods = { ...car.state.mods, [kind]: lv + 1 };
    this.committed = { ...car.state.mods };
    car.refreshLook();
    this.d.audio.buy();
    this.d.toast(`${u.name}: poziom ${lv + 1}! ⚡`, 'good');
    this.d.save();
    this.d.refreshMoney();
    this.draw();
  }
}
