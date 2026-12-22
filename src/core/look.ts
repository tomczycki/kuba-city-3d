/** Strój postaci (zapisywany osobno w każdym profilu). Pusta czapka = bez czapki. */
export interface PlayerLook {
  shirt: string;
  pants: string;
  shoes: string;
  cap: string;
}

export const DEFAULT_LOOK: PlayerLook = { shirt: '#ff7b00', pants: '#2b59c3', shoes: '#ffffff', cap: '#e63946' };

export interface LookPart {
  key: keyof PlayerLook;
  name: string;
  colors: { color: string; name: string }[];
}

const c = (color: string, name: string) => ({ color, name });

export const LOOK_PARTS: LookPart[] = [
  {
    key: 'shirt',
    name: 'Koszulka',
    colors: [c('#ff7b00', 'pomarańczowa'), c('#e63946', 'czerwona'), c('#ffca3a', 'żółta'), c('#2a9d8f', 'morska'), c('#1c7ed6', 'niebieska'), c('#7b2cbf', 'fioletowa'), c('#ff70a6', 'różowa'), c('#f1faee', 'biała'), c('#343a40', 'czarna')],
  },
  {
    key: 'pants',
    name: 'Spodnie',
    colors: [c('#2b59c3', 'niebieskie'), c('#1d3557', 'granatowe'), c('#343a40', 'czarne'), c('#868e96', 'szare'), c('#8d6e63', 'brązowe'), c('#2f9e44', 'zielone'), c('#c92a2a', 'czerwone')],
  },
  {
    key: 'shoes',
    name: 'Buty',
    colors: [c('#ffffff', 'białe'), c('#212529', 'czarne'), c('#e63946', 'czerwone'), c('#1c7ed6', 'niebieskie'), c('#2f9e44', 'zielone'), c('#f59f00', 'żółte'), c('#ff70a6', 'różowe')],
  },
  {
    key: 'cap',
    name: 'Czapka',
    colors: [c('#e63946', 'czerwona'), c('#1c7ed6', 'niebieska'), c('#2a9d8f', 'morska'), c('#ffca3a', 'żółta'), c('#7b2cbf', 'fioletowa'), c('#212529', 'czarna'), c('#f1faee', 'biała'), c('', 'bez czapki')],
  },
];

/** kolory z zapisu (np. z importowanego pliku) – przyjmujemy tylko #rrggbb, czapka może być pusta */
export function cleanLook(v: unknown): PlayerLook {
  const src = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const pick = (k: keyof PlayerLook): string => {
    const x = src[k];
    if (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)) return x;
    return k === 'cap' && x === '' ? '' : DEFAULT_LOOK[k];
  };
  return { shirt: pick('shirt'), pants: pick('pants'), shoes: pick('shoes'), cap: pick('cap') };
}
