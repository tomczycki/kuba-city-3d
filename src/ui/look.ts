/** Okno „Wygląd postaci”: kolory ubrań i dodatki kupowane za monety z gry (z przymierzaniem). */
import { LOOK_ITEMS, SLOT_NAMES, findItem, itemKey, type ItemSlot, type LookItem } from '../config/shop';
import { LOOK_PARTS, type ColorKey, type PlayerLook } from '../core/look';

const $ = (id: string) => document.getElementById(id)!;

export interface LookDeps {
  look(): PlayerLook;
  /** kupione dodatki, np. „head:crown” */
  owned(): readonly string[];
  money(): number;
  /** pobiera monety i zapisuje zakup; false = za mało monet */
  buy(item: LookItem): boolean;
  /** zapisuje wybrany strój */
  apply(l: PlayerLook): void;
  /** pokazuje strój bez zapisywania (przymierzanie); `back` = obróć postać tyłem */
  preview(l: PlayerLook, back: boolean): void;
}

const INK = '#1d3557';

/** elementy rysunku dodatków (ten sam układ współrzędnych co postać poniżej) */
function headArt(id: string, cap: boolean): string {
  const top = cap ? 6 : 11;
  switch (id) {
    case 'glasses':
      return `<g fill="none" stroke="${INK}" stroke-width="2.4"><rect x="36" y="25" width="14" height="12" rx="4"/><rect x="50" y="25" width="14" height="12" rx="4"/></g>`;
    case 'sunglasses':
      return `<rect x="35" y="26" width="14" height="10" rx="4" fill="#14161f"/><rect x="51" y="26" width="14" height="10" rx="4" fill="#14161f"/><path d="M49 29h2M31 29h4M65 29h4" stroke="#14161f" stroke-width="2.4"/>`;
    case 'headphones':
      return `<path d="M29 30C29 ${top - 8} 71 ${top - 8} 71 30" fill="none" stroke="#22232b" stroke-width="5"/><rect x="24" y="24" width="10" height="16" rx="5" fill="#e63946" stroke="${INK}" stroke-width="2"/><rect x="66" y="24" width="10" height="16" rx="5" fill="#e63946" stroke="${INK}" stroke-width="2"/>`;
    case 'helmet':
      return `<path d="M29 25C29 -1 71 -1 71 25z" fill="#ffbe0b" stroke="${INK}" stroke-width="2"/><path d="M46 6h8v19h-8z" fill="#e63946"/><rect x="27" y="23" width="46" height="5" rx="2" fill="#d99a00"/>`;
    case 'crown':
      return `<path d="M36 ${top + 5}V${top - 7}l7 6 7-10 7 10 7-6v12z" fill="#ffc300" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><circle cx="50" cy="${top + 1}" r="2.4" fill="#e63946"/>`;
    case 'bow':
      return `<path d="M62 ${top + 3}l-11-7v14zM62 ${top + 3}l11-7v14z" fill="#ff70a6" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><circle cx="62" cy="${top + 3}" r="3.4" fill="#e5446d"/>`;
    default:
      return '';
  }
}

function patternArt(id: string): string {
  switch (id) {
    case 'stripes':
      return ['#e63946', '#ffd23f', '#06d6a0', '#4361ee'].map((c, i) => `<rect x="34" y="${58 + i * 7}" width="32" height="4" fill="${c}"/>`).join('');
    case 'star':
      return `<path d="M50 57l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#ffd60a" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>`;
    case 'heart':
      return '<path d="M50 82c-9-6-13-11-13-16 0-8 10-9 13-2 3-7 13-6 13 2 0 5-4 10-13 16z" fill="#e5383b"/>';
    case 'ten':
      return `<text x="50" y="79" text-anchor="middle" font-size="22" font-weight="900" fill="#fff" stroke="${INK}" stroke-width=".8" font-family="sans-serif">10</text>`;
    case 'dino':
      return `<path d="M38 74l8-9h9l2-7h10v7h-6l-1 14h-4v6h-4v-6h-6v6h-4v-7z" fill="#70e000" stroke="${INK}" stroke-width="1.2"/><circle cx="62" cy="61" r="1.4" fill="#1b1b1b"/>`;
    default:
      return '';
  }
}

/** dodatek na plecach rysujemy za postacią, więc wystaje po bokach */
function backArt(id: string): string {
  switch (id) {
    case 'backpack':
      return `<rect x="24" y="50" width="52" height="38" rx="10" fill="#e63946" stroke="${INK}" stroke-width="2"/>`;
    case 'cape':
      return `<path d="M34 50h32l18 74q-34 12-68 0z" fill="#d00000" stroke="${INK}" stroke-width="2"/>`;
    case 'wings':
      return `<g stroke="${INK}" stroke-width="2"><path d="M40 60C8 26 0 52 6 66c5 10 22 6 34-6z" fill="#ff70a6"/><path d="M60 60c32-34 40-8 34 6-5 10-22 6-34-6z" fill="#ff70a6"/><path d="M40 68C14 72 8 100 22 98c10-2 16-18 18-30z" fill="#70d6ff"/><path d="M60 68c26 4 32 32 18 30-10-2-16-18-18-30z" fill="#70d6ff"/></g>`;
    default:
      return '';
  }
}

/** mały rysunek postaci z wybranymi kolorami (widoczny także, gdy siedzimy w aucie) */
function preview(l: PlayerLook): string {
  const hat =
    l.head === 'helmet'
      ? ''
      : l.cap
        ? `<path d="M31 24c0-12 8-18 19-18s19 6 19 18z" fill="${l.cap}" stroke="${INK}" stroke-width="2"/><rect x="58" y="20" width="22" height="6" rx="3" fill="${l.cap}" stroke="${INK}" stroke-width="2"/>`
        : `<path d="M31 26c0-13 8-18 19-18s19 5 19 18c-6-6-13-8-19-7-7 1-13 3-19 7z" fill="#4a2c17"/>`;
  return `<svg viewBox="0 -6 100 156" width="100%" height="100%" role="img" aria-label="Podgląd postaci">
    ${backArt(l.back)}
    <circle cx="50" cy="30" r="19" fill="#f2c19b" stroke="${INK}" stroke-width="2"/>
    ${hat}
    <circle cx="43" cy="31" r="2.6" fill="#1b1b1b"/><circle cx="57" cy="31" r="2.6" fill="#1b1b1b"/>
    <path d="M43 39q7 5 14 0" fill="none" stroke="#c1121f" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="33" y="50" width="34" height="42" rx="6" fill="${l.shirt}" stroke="${INK}" stroke-width="2"/>
    <rect x="33" y="68" width="34" height="6" fill="#ffffff" opacity=".35"/>
    ${patternArt(l.pattern)}
    <rect x="19" y="52" width="12" height="20" rx="5" fill="${l.shirt}" stroke="${INK}" stroke-width="2"/>
    <rect x="69" y="52" width="12" height="20" rx="5" fill="${l.shirt}" stroke="${INK}" stroke-width="2"/>
    <rect x="20" y="72" width="10" height="20" rx="5" fill="#f2c19b" stroke="${INK}" stroke-width="2"/>
    <rect x="70" y="72" width="10" height="20" rx="5" fill="#f2c19b" stroke="${INK}" stroke-width="2"/>
    <path d="M33 92h34v18H53l-3-10-3 10H33z" fill="${l.pants}" stroke="${INK}" stroke-width="2"/>
    <rect x="35" y="110" width="11" height="26" fill="${l.pants}" stroke="${INK}" stroke-width="2"/>
    <rect x="54" y="110" width="11" height="26" fill="${l.pants}" stroke="${INK}" stroke-width="2"/>
    <rect x="30" y="134" width="18" height="11" rx="4" fill="${l.shoes}" stroke="${INK}" stroke-width="2"/>
    <rect x="52" y="134" width="18" height="11" rx="4" fill="${l.shoes}" stroke="${INK}" stroke-width="2"/>
    ${headArt(l.head, !!l.cap)}
  </svg>`;
}

export class LookUI {
  open = false;
  onClose: (() => void) | null = null;
  /** przymierzany, jeszcze niekupiony dodatek */
  private trying: LookItem | null = null;

  constructor(private d: LookDeps) {
    $('lookDone').onclick = () => this.toggle(false);
    $('lookRows').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-part],button[data-slot]');
      if (!b) return;
      if (b.dataset.part) {
        const part = b.dataset.part as ColorKey;
        this.d.apply({ ...this.d.look(), [part]: b.dataset.color ?? '' });
        this.show();
        return;
      }
      this.pickItem(b.dataset.slot as ItemSlot, b.dataset.item ?? '');
    });
    $('lookBuy').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
      if (!b) return;
      if (b.dataset.act === 'buy') this.buy();
      else {
        this.trying = null;
        this.show();
      }
    });
  }

  /** `inCar` – postaci nie widać w świecie, więc zawsze pokazujemy rysunek */
  toggle(on: boolean, inCar = false): void {
    this.open = on;
    this.trying = null;
    if (on) $('look').classList.toggle('in-car', inCar);
    $('look').classList.toggle('hidden', !on);
    // na czas przymierzania chowamy z ekranu to, co zasłaniałoby postać
    document.body.classList.toggle('look-on', on);
    if (on) this.show();
    else {
      // zdejmij to, co tylko przymierzane
      this.d.preview(this.d.look(), false);
      this.onClose?.();
    }
  }

  private pickItem(slot: ItemSlot, id: string): void {
    const item = id ? findItem(slot, id) : undefined;
    if (item && !this.d.owned().includes(itemKey(item))) {
      this.trying = this.trying === item ? null : item;
    } else {
      this.trying = null;
      this.d.apply({ ...this.d.look(), [slot]: id });
    }
    this.show();
  }

  private buy(): void {
    const item = this.trying;
    if (!item) return;
    if (!this.d.buy(item)) return this.show();
    this.trying = null;
    this.d.apply({ ...this.d.look(), [item.slot]: item.id });
    this.show();
  }

  /** strój widoczny na ekranie: zapisany + ewentualnie przymierzany dodatek */
  private visible(): PlayerLook {
    const l = this.d.look();
    return this.trying ? { ...l, [this.trying.slot]: this.trying.id } : l;
  }

  private show(): void {
    const l = this.visible();
    this.render(l);
    this.d.preview(l, this.trying?.slot === 'back');
  }

  private render(l: PlayerLook): void {
    $('lookPreview').innerHTML = preview(l);
    const colors = LOOK_PARTS.map(
      (p) => `<div class="look-row"><b>${p.name}</b><div class="swatches">${p.colors
        .map((c) => `<button class="swatch${l[p.key] === c.color ? ' on' : ''}${c.color ? '' : ' none'}" data-part="${p.key}" data-color="${c.color}" style="background:${c.color || '#fffdf6'}" title="${c.name}" aria-label="${p.name}: ${c.name}" aria-pressed="${l[p.key] === c.color}">${c.color ? '' : '✕'}</button>`)
        .join('')}</div></div>`,
    ).join('');
    const owned = this.d.owned();
    const items = (Object.keys(SLOT_NAMES) as ItemSlot[])
      .map((slot) => {
        const none = `<button class="item-btn${l[slot] ? '' : ' on'}" data-slot="${slot}" data-item="" title="Nic" aria-label="${SLOT_NAMES[slot]}: nic">✕</button>`;
        const list = LOOK_ITEMS.filter((i) => i.slot === slot)
          .map((i) => {
            const have = owned.includes(itemKey(i));
            const tag = have ? '' : `<small>${i.price}🪙</small>`;
            return `<button class="item-btn${l[slot] === i.id ? ' on' : ''}${have ? '' : ' locked'}" data-slot="${slot}" data-item="${i.id}" title="${i.name}" aria-label="${i.name}${have ? '' : `, ${i.price} monet`}" aria-pressed="${l[slot] === i.id}">${i.icon}${tag}</button>`;
          })
          .join('');
        return `<div class="look-row"><b>${SLOT_NAMES[slot]}</b><div class="swatches">${none}${list}</div></div>`;
      })
      .join('');
    $('lookRows').innerHTML = colors + items;

    const bar = $('lookBuy');
    const t = this.trying;
    bar.classList.toggle('hidden', !t);
    if (t) {
      const need = t.price - this.d.money();
      bar.innerHTML = `<span>👀 Przymierzasz: <b>${t.name}</b></span>${
        need > 0
          ? `<span class="short">Brakuje ${need} 🪙 – rozwiązuj zadania!</span><button class="btn small" data-act="no">Zdejmij</button>`
          : `<button class="btn green small" data-act="buy">Kup (${t.price} 🪙)</button><button class="btn small" data-act="no">Zdejmij</button>`
      }`;
    }
  }
}
