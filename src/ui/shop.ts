/** Ekran „Wyzwania i sklep”: trzy cele na dziś, auta za monety i wejście do przymierzalni / warsztatu. */
import { CARS, type CarDef } from '../config/cars';
import { DAILY_BONUS, dailyDef, dailyDone, type DailyState } from '../core/daily';

const $ = (id: string) => document.getElementById(id)!;

export type ShopTab = 'daily' | 'cars' | 'style';

export interface ShopDeps {
  daily(): DailyState;
  money(): number;
  /** poziom gracza (doświadczenie) – najlepsze auta go wymagają */
  level(): number;
  owned(id: string): boolean;
  buyCar(id: string): boolean;
  guideToCar(id: string): void;
  openLook(): void;
  guideToWorkshop(): void;
}

export class ShopUI {
  open = false;
  onClose: (() => void) | null = null;
  private tab: ShopTab = 'daily';
  /** kupno auta wymaga potwierdzenia */
  private confirming: string | null = null;

  constructor(private d: ShopDeps) {
    $('shopClose').onclick = () => this.toggle(false);
    $('shop').querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
      b.onclick = () => {
        this.tab = b.dataset.tab as ShopTab;
        this.confirming = null;
        this.render();
      };
    });
    $('shopBody').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
      if (b) this.act(b.dataset.act!, b.dataset.id ?? '');
    });
  }

  toggle(on: boolean, tab?: ShopTab): void {
    this.open = on;
    if (tab) this.tab = tab;
    this.confirming = null;
    $('shop').classList.toggle('hidden', !on);
    if (on) this.render();
    else this.onClose?.();
  }

  private act(act: string, id: string): void {
    if (act === 'buy') {
      if (this.confirming !== id) this.confirming = id;
      else {
        this.confirming = null;
        this.d.buyCar(id);
      }
      this.render();
    } else if (act === 'go') {
      this.toggle(false);
      this.d.guideToCar(id);
    } else if (act === 'look') {
      this.toggle(false);
      this.d.openLook();
    } else if (act === 'workshop') {
      this.toggle(false);
      this.d.guideToWorkshop();
    }
  }

  render(): void {
    $('shopMoney').innerHTML = `<span class="coin-ico"></span> <b>${this.d.money()}</b>`;
    $('shop').querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
      b.classList.toggle('on', b.dataset.tab === this.tab);
      b.setAttribute('aria-selected', String(b.dataset.tab === this.tab));
    });
    $('shopBody').innerHTML = this.tab === 'daily' ? this.dailyHtml() : this.tab === 'cars' ? this.carsHtml() : this.styleHtml();
  }

  private dailyHtml(): string {
    const s = this.d.daily();
    const rows = s.items
      .map((it, i) => {
        const def = dailyDef(i, it),
          done = dailyDone(i, it);
        const pct = Math.round((Math.min(it.have, def.goal) / def.goal) * 100);
        const count = def.goal > 100 ? `${Math.round(it.have)} / ${def.goal} m` : `${Math.round(it.have)} / ${def.goal}`;
        return `<div class="daily ${done ? 'done' : ''}"><span class="ic">${def.icon}</span><div class="d-txt"><b>${def.text}</b><div class="d-bar"><i style="width:${pct}%"></i></div><small>${done ? '✅ Zrobione!' : count} · nagroda ${def.coins} 🪙</small></div></div>`;
      })
      .join('');
    const all = s.bonus ? `<p class="daily-bonus got">🏅 Komplet! Dodatkowe ${DAILY_BONUS} 🪙 już w kieszeni.</p>` : `<p class="daily-bonus">🏅 Zrób wszystkie trzy, a dostaniesz jeszcze ${DAILY_BONUS} 🪙.</p>`;
    return `${rows}${all}<p class="small">Jutro pojawią się nowe wyzwania. Jeśli dziś nie grasz – nic nie przepada.</p>`;
  }

  private carsHtml(): string {
    const bar = (v: number) => `<span class="stat"><i style="width:${Math.round(Math.max(0.1, Math.min(1, v)) * 100)}%"></i></span>`;
    const money = this.d.money();
    return CARS.map((c: CarDef) => {
      const have = this.d.owned(c.id);
      let btn: string;
      const need = c.level ?? 1;
      if (have) btn = `<button class="btn blue small" data-act="go" data-id="${c.id}">📍 Prowadź do auta</button>`;
      else if (this.d.level() < need) btn = `<button class="btn small" disabled>⭐ Od poziomu ${need} · ${c.price} 🪙</button>`;
      else if (money < c.price) btn = `<button class="btn small" disabled>${c.price} 🪙 · brakuje ${c.price - money}</button>`;
      else btn = `<button class="btn ${this.confirming === c.id ? 'orange' : 'green'} small" data-act="buy" data-id="${c.id}">${this.confirming === c.id ? `Na pewno? (${c.price} 🪙)` : `Kup za ${c.price} 🪙`}</button>`;
      return `<div class="car-row ${have ? 'own' : ''}" data-car="${c.id}"><span class="car-dot" style="--c:${c.body};--a:${c.accent}">${c.style === 'van' ? '🍦' : c.style === 'suv' ? '🚙' : c.style === 'sport' ? '🏎️' : '🚗'}</span><div class="car-txt"><b>${c.name}</b>${have ? ' <em>masz ✔</em>' : ''}<small>${c.desc}${!have && c.level ? ` · Potrzebny ⭐ poziom ${c.level} (masz ${this.d.level()})` : ''}</small><div class="stats"><span>Prędkość</span>${bar(c.maxSpeed / 42)}<span>Przyspieszenie</span>${bar(c.accel / 14)}<span>Przyczepność</span>${bar(c.grip / 10)}</div></div>${btn}</div>`;
    }).join('');
  }

  private styleHtml(): string {
    return `<div class="style-row"><span class="ic">👕</span><div><b>Przymierzalnia</b><small>Kolory ubrań i dodatki: okulary, kask, korona, plecak, peleryna…</small></div><button class="btn teal small" data-act="look">Otwórz</button></div>
      <div class="style-row"><span class="ic">🎨</span><div><b>Lakiery, felgi i spoilery</b><small>Malowanie auta, nowe felgi i ulepszenia – w warsztacie KUBA GARAGE.</small></div><button class="btn orange small" data-act="workshop">📍 Prowadź</button></div>
      <p class="small">Wszystko kupujesz za monety zdobyte w grze. Nie ma prawdziwych płatności ani reklam.</p>`;
  }
}
