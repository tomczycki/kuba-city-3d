/**
 * Katalog tuningu i personalizacji aut (ceny, kolory, felgi, spoilery, neony, ulepszenia).
 * Aby dodać kolor/felgi/spoiler – dopisz wpis; warsztat i model 3D pobiorą dane automatycznie.
 */
import type { CarMods } from '../core/save';

export interface PaintDef {
  id: string;
  name: string;
  color: string;
  finish: 'gloss' | 'metal' | 'matte';
}

export const PAINTS: PaintDef[] = [
  { id: 'sun', name: 'Słoneczny żółty', color: '#ffd23f', finish: 'gloss' },
  { id: 'red', name: 'Czerwony', color: '#ef476f', finish: 'gloss' },
  { id: 'blue', name: 'Niebieski', color: '#118ab2', finish: 'gloss' },
  { id: 'green', name: 'Limonkowy', color: '#80d438', finish: 'gloss' },
  { id: 'orange', name: 'Pomarańczowy', color: '#ff8c1a', finish: 'gloss' },
  { id: 'purple', name: 'Fioletowy', color: '#9b5de5', finish: 'gloss' },
  { id: 'pink', name: 'Różowy', color: '#ff7eb6', finish: 'gloss' },
  { id: 'teal', name: 'Turkusowy', color: '#1fc8b4', finish: 'gloss' },
  { id: 'white', name: 'Biały', color: '#f4f4f0', finish: 'gloss' },
  { id: 'black', name: 'Czarny', color: '#2a2d3a', finish: 'gloss' },
  { id: 'msilver', name: 'Srebrny metalik', color: '#b9c2cf', finish: 'metal' },
  { id: 'mblue', name: 'Granatowy metalik', color: '#2f5fd0', finish: 'metal' },
  { id: 'mred', name: 'Wiśniowy metalik', color: '#b3263f', finish: 'metal' },
  { id: 'mgold', name: 'Złoty metalik', color: '#e0b030', finish: 'metal' },
  { id: 'mgreen', name: 'Szmaragdowy metalik', color: '#1f9d6b', finish: 'metal' },
  { id: 'xmint', name: 'Miętowy mat', color: '#8fe3c0', finish: 'matte' },
  { id: 'xgrey', name: 'Grafitowy mat', color: '#5a6070', finish: 'matte' },
  { id: 'xsand', name: 'Piaskowy mat', color: '#d9c08a', finish: 'matte' },
  { id: 'coral', name: 'Koralowy', color: '#ff6f61', finish: 'gloss' },
  { id: 'sky', name: 'Błękit nieba', color: '#6ec6ff', finish: 'gloss' },
  { id: 'mindigo', name: 'Indygo metalik', color: '#4b3f9e', finish: 'metal' },
  { id: 'mcopper', name: 'Miedziany metalik', color: '#c8743a', finish: 'metal' },
];

/** wartość lakieru: id z katalogu lub (domyślnie) bezpośrednio kolor #hex */
export function paintColor(p: string): string {
  return PAINTS.find((x) => x.id === p)?.color ?? p;
}

export interface RimDef {
  name: string;
  price: number;
}
export const RIMS: RimDef[] = [
  { name: 'Klasyczne srebrne', price: 0 },
  { name: 'Sportowe 5-ramienne', price: 250 },
  { name: 'Złote 6-ramienne', price: 250 },
  { name: 'Czerwone wyścigowe', price: 250 },
  { name: 'Gwiazdy turkusowe', price: 250 },
  { name: 'Tęczowe', price: 300 },
  { name: 'Czarne sportowe', price: 300 },
];

export interface SpoilerDef {
  name: string;
  price: number;
}
export const SPOILERS: SpoilerDef[] = [
  { name: 'Bez spoilera', price: 0 },
  { name: 'Mały spoiler', price: 400 },
  { name: 'Skrzydło', price: 400 },
  { name: 'Duże skrzydło wyścigowe', price: 450 },
];

export const STRIPES = [
  { id: null as string | null, name: 'Bez pasów', color: '' },
  { id: 'white', name: 'Białe pasy', color: '#ffffff' },
  { id: 'black', name: 'Czarne pasy', color: '#1d1f2b' },
  { id: 'red', name: 'Czerwone pasy', color: '#e63946' },
  { id: 'blue', name: 'Niebieskie pasy', color: '#2a7fff' },
  { id: 'yellow', name: 'Żółte pasy', color: '#ffd23f' },
];

export const NEONS = [
  { id: null as string | null, name: 'Bez neonów', color: '' },
  { id: 'cyan', name: 'Turkusowe neony', color: '#25f4ee' },
  { id: 'pink', name: 'Różowe neony', color: '#ff4fd8' },
  { id: 'lime', name: 'Limonkowe neony', color: '#a6ff2e' },
  { id: 'purple', name: 'Fioletowe neony', color: '#9d4dff' },
  { id: 'orange', name: 'Pomarańczowe neony', color: '#ff9a1f' },
];

export const HEADLIGHTS = [
  { id: '#fff6b0', name: 'Ciepłe białe', price: 0 },
  { id: '#e8f6ff', name: 'Zimne białe', price: 150 },
  { id: '#7ad7ff', name: 'Niebieskie', price: 150 },
  { id: '#ffd23f', name: 'Żółte', price: 150 },
  { id: '#b57bff', name: 'Fioletowe', price: 150 },
  { id: '#7dffb0', name: 'Zielone', price: 150 },
];

/** ulepszenia: 3 poziomy każdego (cena poziomu 1/2/3) i mnożniki parametrów jazdy */
export type UpgradeKind = 'engine' | 'brakes' | 'grip';
export interface UpgradeDef {
  kind: UpgradeKind;
  name: string;
  icon: string;
  prices: [number, number, number];
  /** efekt na poziom (addytywny mnożnik: 1 + level*perLevel) */
  perLevel: number;
  desc: string;
}
export const UPGRADES: UpgradeDef[] = [
  { kind: 'engine', name: 'Silnik', icon: '⚡', prices: [750, 1500, 3000], perLevel: 0.07, desc: 'Większa prędkość maksymalna i mocniejsze przyspieszenie.' },
  { kind: 'brakes', name: 'Hamulce', icon: '🛑', prices: [500, 1000, 2000], perLevel: 0.1, desc: 'Krótsza droga hamowania.' },
  { kind: 'grip', name: 'Przyczepność', icon: '🛞', prices: [500, 1000, 2000], perLevel: 0.09, desc: 'Auto lepiej trzyma się drogi na zakrętach.' },
];

export const PRICES = {
  paint: 100,
  stripes: 120,
  neon: 500,
  plate: 60,
  repairPerPoint: 2,
};

export function defaultMods(paint: string, plate: string): CarMods {
  return { paint, finish: 'gloss', rims: 0, spoiler: 0, stripes: null, neon: null, headlights: '#fff6b0', plate, engine: 0, brakes: 0, grip: 0 };
}

/** poprawna tablica: do 8 znaków A–Z, 0–9, spacja i myślnik */
export function cleanPlate(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9 \-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 8);
}
