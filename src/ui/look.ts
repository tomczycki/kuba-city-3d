/** Okno „Wygląd postaci”: kolory koszulki, spodni, butów i czapki, z prostym podglądem. */
import { LOOK_PARTS, type PlayerLook } from '../core/look';

const $ = (id: string) => document.getElementById(id)!;

/** mały rysunek postaci z wybranymi kolorami (widoczny także, gdy siedzimy w aucie) */
function preview(l: PlayerLook): string {
  const cap = l.cap
    ? `<path d="M31 24c0-12 8-18 19-18s19 6 19 18z" fill="${l.cap}" stroke="#1d3557" stroke-width="2"/><rect x="58" y="20" width="22" height="6" rx="3" fill="${l.cap}" stroke="#1d3557" stroke-width="2"/>`
    : `<path d="M31 26c0-13 8-18 19-18s19 5 19 18c-6-6-13-8-19-7-7 1-13 3-19 7z" fill="#4a2c17"/>`;
  return `<svg viewBox="0 0 100 150" width="100%" height="100%" role="img" aria-label="Podgląd postaci">
    <circle cx="50" cy="30" r="19" fill="#f2c19b" stroke="#1d3557" stroke-width="2"/>
    ${cap}
    <circle cx="43" cy="31" r="2.6" fill="#1b1b1b"/><circle cx="57" cy="31" r="2.6" fill="#1b1b1b"/>
    <path d="M43 39q7 5 14 0" fill="none" stroke="#c1121f" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="33" y="50" width="34" height="42" rx="6" fill="${l.shirt}" stroke="#1d3557" stroke-width="2"/>
    <rect x="33" y="68" width="34" height="6" fill="#ffffff" opacity=".35"/>
    <rect x="19" y="52" width="12" height="20" rx="5" fill="${l.shirt}" stroke="#1d3557" stroke-width="2"/>
    <rect x="69" y="52" width="12" height="20" rx="5" fill="${l.shirt}" stroke="#1d3557" stroke-width="2"/>
    <rect x="20" y="72" width="10" height="20" rx="5" fill="#f2c19b" stroke="#1d3557" stroke-width="2"/>
    <rect x="70" y="72" width="10" height="20" rx="5" fill="#f2c19b" stroke="#1d3557" stroke-width="2"/>
    <path d="M33 92h34v18H53l-3-10-3 10H33z" fill="${l.pants}" stroke="#1d3557" stroke-width="2"/>
    <rect x="35" y="110" width="11" height="26" fill="${l.pants}" stroke="#1d3557" stroke-width="2"/>
    <rect x="54" y="110" width="11" height="26" fill="${l.pants}" stroke="#1d3557" stroke-width="2"/>
    <rect x="30" y="134" width="18" height="11" rx="4" fill="${l.shoes}" stroke="#1d3557" stroke-width="2"/>
    <rect x="52" y="134" width="18" height="11" rx="4" fill="${l.shoes}" stroke="#1d3557" stroke-width="2"/>
  </svg>`;
}

export class LookUI {
  open = false;
  onChange: ((l: PlayerLook) => void) | null = null;
  onClose: (() => void) | null = null;
  private look: () => PlayerLook;

  constructor(look: () => PlayerLook) {
    this.look = look;
    $('lookDone').onclick = () => this.toggle(false);
    $('lookRows').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-part]');
      if (!b) return;
      const part = b.dataset.part as keyof PlayerLook;
      const next = { ...this.look(), [part]: b.dataset.color ?? '' };
      this.onChange?.(next);
      this.render();
    });
  }

  /** `inCar` – postaci nie widać w świecie, więc zawsze pokazujemy rysunek */
  toggle(on: boolean, inCar = false): void {
    this.open = on;
    if (on) $('look').classList.toggle('in-car', inCar);
    $('look').classList.toggle('hidden', !on);
    if (on) this.render();
    else this.onClose?.();
  }

  private render(): void {
    const l = this.look();
    $('lookPreview').innerHTML = preview(l);
    $('lookRows').innerHTML = LOOK_PARTS.map(
      (p) => `<div class="look-row"><b>${p.name}</b><div class="swatches">${p.colors
        .map((c) => `<button class="swatch${l[p.key] === c.color ? ' on' : ''}${c.color ? '' : ' none'}" data-part="${p.key}" data-color="${c.color}" style="background:${c.color || '#fffdf6'}" title="${c.name}" aria-label="${p.name}: ${c.name}" aria-pressed="${l[p.key] === c.color}">${c.color ? '' : '✕'}</button>`)
        .join('')}</div></div>`,
    ).join('');
  }
}
