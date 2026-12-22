/**
 * Czysta logika zadań w mieście (bez silnika – testy: tests/activities.test.ts):
 * ocena parkowania, termometr skarbów, przepisy w szkole jazdy, nazwy rzeczy i pytania.
 */
import { PLACES, type PlaceDef } from '../config/places';
import { pick, randInt, shuffle, type RNG } from '../core/rng';
import type { Question } from '../missions/generators';
import { nodePos, type Dir } from '../traffic/lanes';

export interface Spot {
  x: number;
  z: number;
}

export const dist = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** różnica kątów w przedziale -π..π */
export function angleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

// ------------------------------------------------------------ parkowanie
export interface Bay {
  x: number;
  z: number;
  /** kierunek z miejsca w stronę alejki (tak patrzy auto zaparkowane tyłem) */
  yaw: number;
}

export type ParkFace = 'any' | 'front' | 'back';
export type ParkProblem = 'pos' | 'angle' | 'dir' | null;

/**
 * Czy auto stoi dobrze: środek w miejscu (±0,7 m w bok, ±1,2 m wzdłuż), prosto (±18°), a przy
 * „front”/„back” – odpowiednim końcem w stronę alejki (front = wjechał przodem, tył do alejki).
 */
export function parkedOk(car: { x: number; z: number; yaw: number }, bay: Bay, face: ParkFace): ParkProblem {
  const fx = Math.sin(bay.yaw),
    fz = Math.cos(bay.yaw);
  const dx = car.x - bay.x,
    dz = car.z - bay.z;
  const along = dx * fx + dz * fz,
    side = dx * fz - dz * fx;
  if (Math.abs(side) > 0.7 || Math.abs(along) > 1.2) return 'pos';
  const a = Math.abs(angleDiff(car.yaw, bay.yaw));
  if (Math.min(a, Math.PI - a) > (18 * Math.PI) / 180) return 'angle';
  if (face === 'front' && a < Math.PI / 2) return 'dir';
  if (face === 'back' && a > Math.PI / 2) return 'dir';
  return null;
}

// ------------------------------------------------------------ skarby
export interface Heat {
  icon: string;
  label: string;
  /** 0 = bardzo zimno … 4 = bardzo gorąco */
  level: number;
}

export function heatOf(d: number): Heat {
  if (d > 110) return { icon: '🥶', label: 'Bardzo zimno', level: 0 };
  if (d > 60) return { icon: '❄️', label: 'Zimno', level: 1 };
  if (d > 30) return { icon: '🌤️', label: 'Ciepło', level: 2 };
  if (d > 13) return { icon: '🔥', label: 'Gorąco!', level: 3 };
  return { icon: '🌋', label: 'Parzy! Jesteś bardzo blisko!', level: 4 };
}

// ------------------------------------------------------------ szkoła jazdy
/** skrzyżowanie, na którym (w kwadracie jezdni) stoi punkt */
export function crossingAt(x: number, z: number): { i: number; j: number } | null {
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++) {
      const p = nodePos({ i, j });
      if (Math.abs(x - p.x) < 4.8 && Math.abs(z - p.z) < 4.8) return { i, j };
    }
  return null;
}

/** kierunek jazdy (0 = +z, 1 = +x, 2 = -z, 3 = -x) z wektora prędkości albo kąta auta */
export function headingDir(yaw: number): Dir {
  const q = Math.round((Math.atan2(Math.sin(yaw), Math.cos(yaw)) / (Math.PI / 2) + 4)) % 4;
  return q as Dir;
}

// ------------------------------------------------------------ zbieranie słówek
export interface ColorWord {
  id: string;
  hex: string;
  en: string;
  es: { m: string; f: string };
  pl: { m: string; f: string; n: string };
}

export const COLORS: ColorWord[] = [
  { id: 'red', hex: '#e63946', en: 'red', es: { m: 'rojo', f: 'roja' }, pl: { m: 'czerwony', f: 'czerwona', n: 'czerwone' } },
  { id: 'blue', hex: '#1c7ed6', en: 'blue', es: { m: 'azul', f: 'azul' }, pl: { m: 'niebieski', f: 'niebieska', n: 'niebieskie' } },
  { id: 'green', hex: '#2f9e44', en: 'green', es: { m: 'verde', f: 'verde' }, pl: { m: 'zielony', f: 'zielona', n: 'zielone' } },
  { id: 'yellow', hex: '#ffca3a', en: 'yellow', es: { m: 'amarillo', f: 'amarilla' }, pl: { m: 'żółty', f: 'żółta', n: 'żółte' } },
];

export type Shape = 'ball' | 'box' | 'star' | 'balloon' | 'apple' | 'banana' | 'orange' | 'pear';

export interface ThingWord {
  shape: Shape;
  icon: string;
  en: string;
  es: string;
  esG: 'm' | 'f';
  pl: string;
  plG: 'm' | 'f' | 'n';
  /** stały kolor (owoce) */
  color?: string;
  fruit?: boolean;
}

export const THINGS: ThingWord[] = [
  { shape: 'ball', icon: '⚽', en: 'ball', es: 'pelota', esG: 'f', pl: 'piłka', plG: 'f' },
  { shape: 'box', icon: '📦', en: 'box', es: 'caja', esG: 'f', pl: 'pudełko', plG: 'n' },
  { shape: 'star', icon: '⭐', en: 'star', es: 'estrella', esG: 'f', pl: 'gwiazdka', plG: 'f' },
  { shape: 'balloon', icon: '🎈', en: 'balloon', es: 'globo', esG: 'm', pl: 'balon', plG: 'm' },
  { shape: 'apple', icon: '🍎', en: 'apple', es: 'manzana', esG: 'f', pl: 'jabłko', plG: 'n', color: 'red', fruit: true },
  { shape: 'banana', icon: '🍌', en: 'banana', es: 'plátano', esG: 'm', pl: 'banan', plG: 'm', color: 'yellow', fruit: true },
  { shape: 'orange', icon: '🍊', en: 'orange', es: 'naranja', esG: 'f', pl: 'pomarańcza', plG: 'f', color: 'orange', fruit: true },
  { shape: 'pear', icon: '🍐', en: 'pear', es: 'pera', esG: 'f', pl: 'gruszka', plG: 'f', color: 'green', fruit: true },
];

export interface Item {
  thing: ThingWord;
  /** kolor zabawki (owoce mają swój) */
  color?: ColorWord;
}

/** nazwa po angielsku, np. „red ball”, „banana” */
export function itemName(it: Item, lang: 'en' | 'es' | 'pl'): string {
  const t = it.thing,
    c = t.fruit ? undefined : it.color;
  if (lang === 'en') return c ? `${c.en} ${t.en}` : t.en;
  if (lang === 'es') return `${t.esG === 'f' ? 'la' : 'el'} ${t.es}${c ? ' ' + c.es[t.esG] : ''}`;
  return c ? `${c.pl[t.plG]} ${t.pl}` : t.pl;
}

export interface Task {
  /** polecenie w obcym języku */
  text: string;
  /** tłumaczenie (po pomyłce i jako podpowiedź) */
  pl: string;
  item: Item;
}

/** polecenie dla rzeczy; od poziomu 2 owoce opisujemy zagadką („żółty owoc”) */
export function itemTask(rng: RNG, it: Item, lang: 'en' | 'es', level: number): Task {
  const name = itemName(it, lang);
  const fruitColor = it.thing.color ? COLORS.find((c) => c.id === it.thing.color) : undefined;
  if (level >= 2 && it.thing.fruit && fruitColor && rng() < 0.6) {
    return lang === 'en'
      ? { text: `Find a fruit that is ${fruitColor.en}.`, pl: `Znajdź owoc, który jest ${fruitColor.pl.m}.`, item: it }
      : { text: `Busca una fruta ${fruitColor.es.f}.`, pl: `Poszukaj owocu – jest ${fruitColor.pl.m}.`, item: it };
  }
  const pl = `Szukamy: ${itemName(it, 'pl')}.`;
  if (lang === 'en') {
    const frames = level >= 1 ? [`Can you find the ${name}?`, `I need the ${name}, please.`, `Where is the ${name}?`] : [`Find the ${name}!`];
    return { text: pick(rng, frames), pl, item: it };
  }
  const frames = level >= 1 ? [`¿Puedes encontrar ${name}?`, `Necesito ${name}, por favor.`, `¿Dónde está ${name}?`] : [`¡Busca ${name}!`];
  return { text: pick(rng, frames), pl, item: it };
}

/** zestaw rzeczy na trawie (bez powtórek) i kolejność poleceń */
export function collectSet(rng: RNG, total = 12, ask = 5): { items: Item[]; order: number[] } {
  const all: Item[] = [];
  for (const thing of THINGS) {
    if (thing.fruit) all.push({ thing });
    else for (const color of COLORS) all.push({ thing, color });
  }
  const fruits = shuffle(rng, all.filter((i) => i.thing.fruit)).slice(0, 4);
  const toys = shuffle(rng, all.filter((i) => !i.thing.fruit)).slice(0, total - fruits.length);
  const items = shuffle(rng, [...fruits, ...toys]);
  const order = shuffle(rng, items.map((_, i) => i)).slice(0, ask);
  return { items, order };
}

// ------------------------------------------------------------ taksówka
export const TAXI_PLACES = PLACES.map((p) => p.id);

/** pytanie „dokąd chce jechać pasażer?” – od poziomu 2 opisane potrzebą, nie nazwą */
export function taxiQuestion(rng: RNG, dest: PlaceDef, lang: 'en' | 'es', level: number): Question {
  const hinted = level >= 2;
  const text = hinted
    ? dest.need[lang]
    : lang === 'en'
      ? pick(rng, [`To ${dest.en}, please.`, `Please take me to ${dest.en}.`, `Can you drive me to ${dest.en}?`])
      : pick(rng, [`A ${dest.es}, por favor.`, `Lléveme a ${dest.es}, por favor.`, `¿Puede llevarme a ${dest.es}?`]).replace('A el ', 'Al ').replace(' a el ', ' al ');
  const wrong = shuffle(rng, PLACES.filter((p) => p.id !== dest.id)).slice(0, 3);
  const opts = shuffle(rng, [dest, ...wrong]);
  return {
    big: '🚕',
    context: `Pasażer: „${text}”`,
    prompt: 'Dokąd chce jechać?',
    options: opts.map((p) => `${p.icon} ${p.pl}`),
    answer: opts.indexOf(dest),
    hint: hinted ? `Po polsku: „${dest.need.pl}”` : `Posłuchaj jeszcze raz – to słowo oznacza miejsce.`,
    explain: hinted ? `„${text}” – ${dest.need.pl} Czyli: ${dest.pl}.` : `„${lang === 'en' ? dest.en : dest.es}” to po polsku: ${dest.pl}.`,
    speak: { text, lang, auto: true },
    key: `taxi:${dest.id}`,
  };
}

// ------------------------------------------------------------ paczki
/** zadanie przed wyjazdem: ile ważą paczki (poziom → większe liczby) */
export function parcelQuestion(rng: RNG, level: number, n: number): Question {
  const max = [6, 15, 40, 95][level] ?? 6;
  const kg = Array.from({ length: n }, () => randInt(rng, 1, max));
  const sum = kg.reduce((a, b) => a + b, 0);
  const wrong = new Set<number>();
  for (const d of shuffle(rng, [-2, -1, 1, 2, -10, 10, 3])) {
    if (wrong.size >= 3) break;
    if (sum + d > 0) wrong.add(sum + d);
  }
  const opts = shuffle(rng, [sum, ...wrong]).map((v) => `${v} kg`);
  return {
    big: kg.map((k) => `📦 ${k} kg`).join(' + '),
    bigIsText: true,
    prompt: 'Ile ważą razem wszystkie paczki?',
    options: opts,
    answer: opts.indexOf(`${sum} kg`),
    hint: `Dodawaj po kolei: najpierw ${kg[0]} + ${kg[1]}.`,
    explain: `${kg.join(' + ')} = ${sum} kg.`,
    key: `parcel:${kg.join(',')}`,
  };
}
