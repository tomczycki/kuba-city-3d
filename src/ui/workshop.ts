import { PRICES } from '../config/tuning';
import type { AudioManager } from '../core/audio';
import type { Car } from '../entities/car';

export type WsTab = 'repair' | 'paint' | 'rims' | 'engine' | 'spoiler' | 'lights' | 'view';

export const WS_TABS: { id: WsTab; icon: string; name: string }[] = [
  { id: 'repair', icon: '🔧', name: 'Naprawa' },
  { id: 'paint', icon: '🎨', name: 'Kolor' },
  { id: 'rims', icon: '🛞', name: 'Felgi' },
  { id: 'engine', icon: '⚡', name: 'Silnik' },
  { id: 'spoiler', icon: '🏎️', name: 'Spoiler' },
  { id: 'lights', icon: '💡', name: 'Światła' },
  { id: 'view', icon: '🚗', name: 'Widok' },
];

export interface WsHooks {
  car(): Car | null;
  money(): number;
  /** pełna naprawa (płatna) lub częściowa za tyle, na ile stać gracza */
  repair(mode: 'full' | 'part'): void;
  /** zadanie edukacyjne za darmową naprawę */
  task(): void;
  close(): void;
  rotate(dir: number): void;
  /** rysuje zawartość zakładek tuningu (etap 5); zwraca HTML i podpina zdarzenia */
  tuning?(tab: WsTab, host: HTMLElement): void;
  /** przed pełnym przerysowaniem (zmiana zakładki): porzuć niekupiony podgląd */
  beforeRender?(): void;
  exitCar(): void;
}

/** Panel warsztatu KUBA GARAGE (DOM, po prawej stronie – auto widać obok). */
export class WorkshopUI {
  private root = document.getElementById('workshop')!;
  private card = document.getElementById('wsCard')!;
  open = false;
  tab: WsTab = 'repair';
  busy = false;
  private hooks!: WsHooks;

  constructor(private audio: AudioManager) {}

  bind(h: WsHooks): void {
    this.hooks = h;
  }

  show(tab: WsTab = 'repair'): void {
    this.open = true;
    this.tab = tab;
    this.root.classList.remove('hidden');
    this.render();
  }

  hide(): void {
    this.open = false;
    this.root.classList.add('hidden');
  }

  setBusy(v: boolean, extra = ''): void {
    this.busy = v;
    this.render(extra);
  }

  render(extra = ''): void {
    if (!this.open) return;
    this.hooks.beforeRender?.();
    const car = this.hooks.car();
    const tabs = WS_TABS.map((t) => `<button class="ws-tab ${t.id === this.tab ? 'on' : ''}" data-t="${t.id}"><span>${t.icon}</span><b>${t.name}</b></button>`).join('');
    this.card.innerHTML = `
      <div class="ws-head"><div><div class="ws-title">KUBA GARAGE</div><div class="ws-sub">Mechanik Max: „Co dziś robimy?”</div></div><div class="ws-money">🪙 <b id="wsMoney">${this.hooks.money()}</b></div></div>
      <div class="ws-car">${car ? `${car.def.name} · ${car.hp}% sprawności` : 'Brak auta'}</div>
      <div class="ws-tabs">${tabs}</div>
      <div class="ws-body" id="wsBody"></div>
      ${extra}
      <div class="ws-foot"><button class="btn small" id="wsRot1">⟲</button><button class="btn small" id="wsRot2">⟳</button><button class="btn blue small" id="wsExit">🚪 Wysiądź</button><button class="btn green" id="wsClose">Gotowe</button></div>`;
    this.card.querySelectorAll<HTMLButtonElement>('.ws-tab').forEach((b) => {
      b.onclick = () => {
        if (this.busy) return;
        this.audio.click();
        this.tab = b.dataset.t as WsTab;
        this.render();
      };
    });
    document.getElementById('wsClose')!.onclick = () => !this.busy && this.hooks.close();
    document.getElementById('wsExit')!.onclick = () => !this.busy && this.hooks.exitCar();
    document.getElementById('wsRot1')!.onclick = () => this.hooks.rotate(-1);
    document.getElementById('wsRot2')!.onclick = () => this.hooks.rotate(1);
    const body = document.getElementById('wsBody')!;
    if (!car) body.innerHTML = '<p>Wjedź autem do warsztatu albo podejdź do auta zaparkowanego w hali.</p>';
    else if (this.tab === 'repair') this.renderRepair(body, car);
    else if (this.tab === 'view') body.innerHTML = '<p>🚗 Obracaj auto strzałkami ⟲ ⟳ albo przeciągnij myszką po ekranie. Tak wygląda Twoje auto!</p>';
    else this.hooks.tuning?.(this.tab, body);
  }

  private renderRepair(body: HTMLElement, car: Car): void {
    const missing = 100 - car.hp;
    const money = this.hooks.money();
    const cost = missing * PRICES.repairPerPoint;
    const st = car.stats().perf;
    if (missing <= 0) {
      body.innerHTML = '<div class="ws-big">✅</div><p>Auto jest <b>jak nowe</b>! Nic nie trzeba naprawiać.</p>';
      return;
    }
    const can = money >= cost;
    const canPart = money >= PRICES.repairPerPoint;
    const partHp = Math.min(missing, Math.floor(money / PRICES.repairPerPoint));
    body.innerHTML = `
      <div class="ws-hp"><div class="ws-hpbar"><i style="width:${car.hp}%;background:${st.color}"></i></div><b>${car.hp}%</b> · ${st.label}</div>
      <p>Brakuje <b>${missing}</b> pkt sprawności.<br>Koszt pełnej naprawy: <b>${cost} 🪙</b> (${PRICES.repairPerPoint} 🪙 za punkt)</p>
      <div class="ws-actions">
        ${can ? `<button class="btn green" id="wsFull">🔧 Napraw wszystko (${cost} 🪙)</button>` : ''}
        ${!can && canPart ? `<button class="btn orange" id="wsPart">🔧 Napraw część: +${partHp} pkt (${partHp * PRICES.repairPerPoint} 🪙)</button>` : ''}
        <button class="btn yellow" id="wsTask">🧮 Zadanie od mechanika → ${can ? 'naprawa 50% taniej' : 'naprawa za darmo!'}</button>
      </div>
      <p class="ws-hint">${!can ? 'Nie masz dość monet? Nic nie szkodzi! Rozwiąż zadanie, a mechanik naprawi auto za darmo. 😊 ' : ''}Liczy się zadanie z co najmniej 2 z 3 odpowiedzi dobrze za pierwszym razem.</p>`;
    document.getElementById('wsFull')?.addEventListener('click', () => !this.busy && this.hooks.repair('full'));
    document.getElementById('wsPart')?.addEventListener('click', () => !this.busy && this.hooks.repair('part'));
    document.getElementById('wsTask')!.onclick = () => !this.busy && this.hooks.task();
  }

  /** pasek postępu naprawy */
  /** odśwież licznik monet bez przerysowywania panelu */
  refreshMoney(): void {
    const el = document.getElementById('wsMoney');
    if (el) el.textContent = String(this.hooks.money());
  }

  progress(p: number): void {
    const el = document.getElementById('wsProg');
    if (el) el.style.width = `${Math.round(p * 100)}%`;
  }
}
