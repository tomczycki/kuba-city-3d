/**
 * Katalog budynków. Aby dodać nowy typ: dopisz wpis (kind 'standard' wystarczy w większości przypadków)
 * i użyj jego id w config/districts.ts.
 * Układ lokalny budynku: środek podstawy = (0,0), front (drzwi) = +Z.
 */
export interface WinSpec {
  style: 'grid' | 'band' | 'glass' | 'none';
  color: string;
  frame: string;
  spacing: number;
  w: number;
  h: number;
  shutter?: string;
}

export interface RoofSpec {
  type: 'flat' | 'gable' | 'hip' | 'sawtooth' | 'arch' | 'dome' | 'none';
  color: string;
  h?: number;
  ridge?: 'x' | 'z';
}

export interface FeatureSpec {
  t: string;
  [k: string]: unknown;
}

export interface BuildingDef {
  id: string;
  name: string;
  kind?: 'standard' | 'garage' | 'workshop' | 'station' | 'round' | 'stepped' | 'gas';
  w: number;
  d: number;
  floors: [number, number];
  fh: number; // wysokość kondygnacji
  groundH?: number; // wysokość parteru
  walls: string[];
  trim: string;
  plinth?: string;
  windows: WinSpec;
  ground?: 'shop' | 'door' | 'arcade' | 'garagedoors' | 'none';
  groundColor?: string;
  roof: RoofSpec;
  features?: FeatureSpec[];
  tiers?: { scale: number; floors: number }[];
  /** kolorowy pionowy podział ścian (zabawkowy sklep) */
  rainbow?: string[];
  mapColor?: string;
}

const PASTEL = ['#f7d6a5', '#ffb4a2', '#a8dadc', '#ffe66d', '#cdb4db', '#b5e48c', '#f4a261', '#90caf9', '#f8bbd0', '#ffd6a5'];
const GLASS = '#6fc3ee';
const DARKWIN = '#33597a';

const win = (o: Partial<WinSpec> = {}): WinSpec => ({ style: 'grid', color: '#8fd3f4', frame: '#ffffff', spacing: 3.4, w: 1.4, h: 1.6, ...o });

export const BUILDINGS: Record<string, BuildingDef> = {
  // ===== MIESZKALNE =====
  house_small: {
    id: 'house_small', name: 'Domek', w: 12, d: 11, floors: [1, 2], fh: 3, walls: PASTEL, trim: '#ffffff',
    windows: win({ shutter: '#2a9d8f' }), ground: 'door', roof: { type: 'gable', color: '#c1440e', h: 3.4, ridge: 'z' },
    features: [{ t: 'chimney' }, { t: 'porch' }], mapColor: '#f4a261',
  },
  house_modern: {
    id: 'house_modern', name: 'Nowoczesny dom', w: 14, d: 11, floors: [2, 2], fh: 3.1, walls: ['#f1f1f1', '#dcdcdc', '#e8d8c4'], trim: '#3d3d3d',
    windows: win({ w: 2.6, h: 1.9, spacing: 4.4, color: '#6ec6e6', frame: '#2b2d42' }), ground: 'door',
    roof: { type: 'flat', color: '#3d3d3d' }, features: [{ t: 'stripe', color: '#b08968', y: 3.1, h: 0.9 }, { t: 'garagedoor', n: 1 }, { t: 'solar' }], mapColor: '#cfd8dc',
  },
  villa: {
    id: 'villa', name: 'Willa', w: 18, d: 14, floors: [2, 2], fh: 3.3, walls: ['#fff1d0', '#ffe3e3', '#e3f6e8'], trim: '#ffffff',
    windows: win({ shutter: '#9c6644', w: 1.5, h: 2 }), ground: 'door', roof: { type: 'hip', color: '#8c3b2e', h: 4 },
    features: [{ t: 'columns', n: 4 }, { t: 'balcony' }, { t: 'chimney' }], mapColor: '#f8bbd0',
  },
  townhouse: {
    id: 'townhouse', name: 'Kamieniczka', w: 8, d: 12, floors: [3, 4], fh: 3, walls: ['#ff9f9f', '#9fd8ff', '#ffe08a', '#b8f0c0', '#d6b8ff', '#ffc7a0'], trim: '#ffffff',
    windows: win({ spacing: 3, w: 1.3, h: 1.7 }), ground: 'door', roof: { type: 'gable', color: '#5c4b51', h: 3, ridge: 'z' }, features: [{ t: 'balcony' }], mapColor: '#ffc7a0',
  },
  apartment: {
    id: 'apartment', name: 'Blok mieszkalny', w: 26, d: 14, floors: [5, 6], fh: 3, walls: ['#f4e1c1', '#dbe7f0', '#f3d1dc', '#d8ecd3'], trim: '#ffffff',
    windows: win({ spacing: 3.2, w: 1.5, h: 1.7 }), ground: 'door', roof: { type: 'flat', color: '#6c757d' },
    features: [{ t: 'balconies', color: '#e76f51' }, { t: 'watertank' }, { t: 'stripe', color: '#e76f51', y: 3, h: 0.5 }], mapColor: '#bcb8b1',
  },
  apartment_tall: {
    id: 'apartment_tall', name: 'Wieżowiec mieszkalny', w: 18, d: 18, floors: [8, 10], fh: 3, walls: ['#e9d8a6', '#bde0fe', '#ffc8dd'], trim: '#ffffff',
    windows: win({ style: 'band', color: '#4f86b8', spacing: 3, w: 2.4, h: 1.3 }), ground: 'door', roof: { type: 'flat', color: '#495057' },
    features: [{ t: 'antenna' }, { t: 'watertank' }], mapColor: '#adb5bd',
  },
  // ===== ŚRÓDMIEŚCIE =====
  skyscraper_glass: {
    id: 'skyscraper_glass', name: 'Szklany wieżowiec', w: 20, d: 20, floors: [16, 22], fh: 3.4, walls: ['#7fc8f8', '#8bd3c7', '#9ad0ec'], trim: '#dfe7ef',
    windows: win({ style: 'glass', color: GLASS, frame: '#e8f4ff' }), ground: 'arcade', roof: { type: 'flat', color: '#9aa5b1' }, features: [{ t: 'antenna', h: 14 }, { t: 'ac' }], mapColor: '#74c0fc',
  },
  skyscraper_stepped: {
    id: 'skyscraper_stepped', name: 'Wieżowiec Art Deco', kind: 'stepped', w: 22, d: 22, floors: [1, 1], fh: 3.6, walls: ['#d9c9a3', '#c9d6df'], trim: '#c9a227',
    windows: win({ style: 'band', color: DARKWIN, spacing: 3, w: 2, h: 1.7 }), ground: 'arcade', roof: { type: 'none', color: '#c9a227' },
    tiers: [{ scale: 1, floors: 9 }, { scale: 0.75, floors: 5 }, { scale: 0.5, floors: 4 }], features: [{ t: 'spire' }], mapColor: '#ffd166',
  },
  office_block: {
    id: 'office_block', name: 'Biurowiec', w: 30, d: 18, floors: [7, 9], fh: 3.4, walls: ['#e0d2c3', '#cfd6dd', '#d8c3a5'], trim: '#6c757d',
    windows: win({ spacing: 3.0, w: 1.9, h: 1.9, color: '#5aa9d6', frame: '#495057' }), ground: 'arcade', roof: { type: 'flat', color: '#6c757d' },
    features: [{ t: 'ac' }, { t: 'antenna', h: 6 }], mapColor: '#ced4da',
  },
  hotel: {
    id: 'hotel', name: 'Hotel', w: 28, d: 16, floors: [9, 11], fh: 3.1, walls: ['#ffd6a5', '#f6bd60', '#f7ede2'], trim: '#ffffff',
    windows: win({ spacing: 3.1, w: 1.4, h: 1.7 }), ground: 'door', roof: { type: 'flat', color: '#7f5539' },
    features: [{ t: 'canopy', color: '#c1121f' }, { t: 'sign', text: 'HOTEL', bg: '#c1121f', fg: '#ffffff', w: 9, h: 2.4, onRoof: true }, { t: 'balconies', color: '#ffffff' }], mapColor: '#f6bd60',
  },
  bank: {
    id: 'bank', name: 'Bank', w: 24, d: 18, floors: [2, 2], fh: 4.2, walls: ['#efe6d2'], trim: '#c9a227',
    windows: win({ w: 1.6, h: 2.6, spacing: 4.4, color: '#6aa9c8', frame: '#c9a227' }), ground: 'door', roof: { type: 'flat', color: '#b8a77a' },
    features: [{ t: 'columns', n: 6, h: 8.4 }, { t: 'pediment' }, { t: 'sign', text: 'BANK', bg: '#1b4332', fg: '#ffd166', w: 6, h: 1.6, y: 9.4 }], mapColor: '#ffe8a3',
  },
  tower_round: {
    id: 'tower_round', name: 'Okrągła wieża', kind: 'round', w: 20, d: 20, floors: [14, 18], fh: 3.3, walls: ['#e9ecef', '#dee2e6'], trim: '#adb5bd',
    windows: win({ style: 'band', color: '#4dabf7', spacing: 3, w: 2, h: 1.6 }), ground: 'arcade', roof: { type: 'none', color: '#ced4da' }, features: [{ t: 'antenna', h: 10 }], mapColor: '#a5d8ff',
  },
  // ===== HANDEL I USŁUGI =====
  supermarket: {
    id: 'supermarket', name: 'Supermarket', w: 34, d: 22, floors: [1, 1], fh: 5.5, walls: ['#ffffff', '#f1faee'], trim: '#e63946',
    windows: win({ style: 'none' }), ground: 'shop', roof: { type: 'flat', color: '#adb5bd' },
    features: [{ t: 'stripe', color: '#e63946', y: 4.2, h: 1.2 }, { t: 'sign', text: 'SUPERMARKET', bg: '#2a9d8f', fg: '#ffffff', w: 15, h: 2.6, y: 4.4 }, { t: 'awning', colors: ['#2a9d8f', '#ffffff'] }], mapColor: '#ffadad',
  },
  bakery: {
    id: 'bakery', name: 'Piekarnia', w: 12, d: 12, floors: [2, 2], fh: 3.2, walls: ['#ffd6a5'], trim: '#ffffff',
    windows: win({ shutter: '#8d5524' }), ground: 'shop', roof: { type: 'gable', color: '#9c4f2a', h: 3.4, ridge: 'x' },
    features: [{ t: 'awning', colors: ['#e63946', '#ffffff'] }, { t: 'sign', text: 'PIEKARNIA', bg: '#8d5524', fg: '#ffe8b0', w: 7, h: 1.4, y: 3.4 }, { t: 'chimney' }], mapColor: '#ffc078',
  },
  toyshop: {
    id: 'toyshop', name: 'Sklep z zabawkami', w: 14, d: 12, floors: [2, 2], fh: 3.4, walls: ['#ffffff'], trim: '#ffffff', rainbow: ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93'],
    windows: win({ w: 1.6, h: 1.8, spacing: 4.2, color: '#c7f0ff' }), ground: 'shop', roof: { type: 'flat', color: '#6a4c93' },
    features: [{ t: 'awning', colors: ['#6a4c93', '#ffca3a'] }, { t: 'sign', text: 'ZABAWKI', bg: '#ff595e', fg: '#ffffff', w: 7.5, h: 1.6, y: 3.3 }, { t: 'balloons' }], mapColor: '#ff8fab',
  },
  icecream: {
    id: 'icecream', name: 'Lodziarnia', w: 10, d: 10, floors: [1, 1], fh: 4.4, walls: ['#ffc8dd'], trim: '#ffffff',
    windows: win({ style: 'none' }), ground: 'shop', roof: { type: 'hip', color: '#ff8fab', h: 2.6 },
    features: [{ t: 'awning', colors: ['#ff4d6d', '#ffffff'] }, { t: 'icecone' }, { t: 'sign', text: 'LODY', bg: '#a2d2ff', fg: '#ffffff', w: 4.6, h: 1.3, y: 3.1 }], mapColor: '#ffafcc',
  },
  cafe: {
    id: 'cafe', name: 'Café Luna', w: 14, d: 12, floors: [1, 2], fh: 3.4, walls: ['#e9c46a', '#f4a261'], trim: '#ffffff',
    windows: win({ shutter: '#264653' }), ground: 'shop', roof: { type: 'gable', color: '#264653', h: 3, ridge: 'x' },
    features: [{ t: 'awning', colors: ['#2a9d8f', '#ffffff'] }, { t: 'sign', text: 'CAFÉ LUNA', bg: '#264653', fg: '#ffe8a0', w: 7.5, h: 1.5, y: 3.5 }, { t: 'tables' }], mapColor: '#f4a261',
  },
  cinema: {
    id: 'cinema', name: 'Kino', w: 26, d: 20, floors: [1, 1], fh: 10, walls: ['#6a4c93'], trim: '#ffca3a',
    windows: win({ style: 'none' }), ground: 'door', roof: { type: 'flat', color: '#3c096c' },
    features: [{ t: 'canopy', color: '#ffca3a', w: 14 }, { t: 'sign', text: 'KINO', bg: '#ffca3a', fg: '#3c096c', w: 10, h: 3.2, y: 6.2 }, { t: 'stripe', color: '#ffca3a', y: 9, h: 0.6 }], mapColor: '#b197fc',
  },
  gas_station: {
    id: 'gas_station', name: 'Stacja paliw', kind: 'gas', w: 26, d: 18, floors: [1, 1], fh: 3.6, walls: ['#f8f9fa'], trim: '#e63946',
    windows: win({ style: 'none' }), ground: 'shop', roof: { type: 'flat', color: '#e63946' }, features: [], mapColor: '#ffd8a8',
  },
  // ===== BUDYNKI PUBLICZNE =====
  school: {
    id: 'school', name: 'Szkoła', w: 40, d: 18, floors: [3, 3], fh: 3.5, walls: ['#ffcc99'], trim: '#ffffff', plinth: '#c1440e',
    windows: win({ spacing: 3.3, w: 1.8, h: 1.9 }), ground: 'door', roof: { type: 'hip', color: '#c1440e', h: 3.2 },
    features: [{ t: 'clocktower', h: 7 }, { t: 'flag' }, { t: 'sign', text: 'SZKOŁA PODSTAWOWA', bg: '#2a6f97', fg: '#ffffff', w: 14, h: 1.5, y: 4 }], mapColor: '#ffb703',
  },
  hospital: {
    id: 'hospital', name: 'Szpital', w: 36, d: 20, floors: [6, 6], fh: 3.4, walls: ['#ffffff', '#f1f7fb'], trim: '#d0e1ee',
    windows: win({ spacing: 3.2, w: 1.7, h: 1.8, color: '#7cc6e8', frame: '#e3eef6' }), ground: 'door', roof: { type: 'flat', color: '#adb5bd' },
    features: [{ t: 'redcross' }, { t: 'helipad' }, { t: 'canopy', color: '#e63946', w: 8 }, { t: 'sign', text: 'SZPITAL', bg: '#e63946', fg: '#ffffff', w: 8, h: 1.6, y: 4.6 }], mapColor: '#ff6b6b',
  },
  library: {
    id: 'library', name: 'Biblioteka', w: 28, d: 18, floors: [2, 2], fh: 4.4, walls: ['#d9c3a5'], trim: '#ffffff',
    windows: win({ w: 1.6, h: 2.6, spacing: 4.6, color: '#8ecae6', frame: '#ffffff' }), ground: 'door', roof: { type: 'flat', color: '#8d6e63' },
    features: [{ t: 'columns', n: 6, h: 8.8 }, { t: 'pediment' }, { t: 'dome' }, { t: 'sign', text: 'BIBLIOTEKA', bg: '#5e3023', fg: '#ffe8d6', w: 8.5, h: 1.5, y: 10 }], mapColor: '#d4a373',
  },
  town_hall: {
    id: 'town_hall', name: 'Ratusz', w: 30, d: 20, floors: [3, 3], fh: 4, walls: ['#f0e6d2'], trim: '#ffffff', plinth: '#bfa77a',
    windows: win({ w: 1.7, h: 2.3, spacing: 3.8, color: '#7fb8d6', frame: '#ffffff' }), ground: 'door', roof: { type: 'hip', color: '#3d7ea6', h: 3.5 },
    features: [{ t: 'clocktower', h: 9 }, { t: 'columns', n: 4, h: 5 }, { t: 'flag' }, { t: 'steps' }], mapColor: '#ffd166',
  },
  fire_station: {
    id: 'fire_station', name: 'Straż pożarna', w: 24, d: 16, floors: [2, 2], fh: 4.2, walls: ['#d62828'], trim: '#ffffff',
    windows: win({ w: 1.6, h: 1.8, spacing: 4, color: '#ffe8a0' }), ground: 'garagedoors', groundColor: '#f8f9fa', roof: { type: 'flat', color: '#6c757d' },
    features: [{ t: 'clocktower', h: 6, plain: true }, { t: 'sign', text: 'STRAŻ POŻARNA', bg: '#ffffff', fg: '#d62828', w: 11, h: 1.5, y: 5.4 }], mapColor: '#ff5d5d',
  },
  post_office: {
    id: 'post_office', name: 'Poczta', w: 18, d: 14, floors: [2, 2], fh: 3.4, walls: ['#ffd60a'], trim: '#ffffff',
    windows: win({ w: 1.4, h: 1.7, color: '#a8dadc', frame: '#003566' }), ground: 'shop', roof: { type: 'gable', color: '#003566', h: 3.4, ridge: 'x' },
    features: [{ t: 'sign', text: 'POCZTA', bg: '#003566', fg: '#ffd60a', w: 8, h: 1.6, y: 3.4 }, { t: 'mailbox' }], mapColor: '#ffd60a',
  },
  museum: {
    id: 'museum', name: 'Muzeum', w: 34, d: 22, floors: [2, 2], fh: 5, walls: ['#e8dcc8'], trim: '#ffffff', plinth: '#b8a88a',
    windows: win({ w: 1.5, h: 3, spacing: 5, color: '#7ab8d8', frame: '#ffffff' }), ground: 'door', roof: { type: 'flat', color: '#9e8f74' },
    features: [{ t: 'columns', n: 6, h: 10 }, { t: 'pediment' }, { t: 'dome' }, { t: 'steps' }, { t: 'sign', text: 'MUZEUM', bg: '#6d597a', fg: '#ffffff', w: 7.5, h: 1.5, y: 11 }], mapColor: '#e5989b',
  },
  train_station: {
    id: 'train_station', name: 'Dworzec kolejowy', kind: 'station', w: 40, d: 18, floors: [1, 1], fh: 9, walls: ['#e9ecef'], trim: '#6c757d',
    windows: win({ style: 'none' }), ground: 'none', roof: { type: 'arch', color: '#4cc9f0' }, features: [], mapColor: '#74c0fc',
  },
  // ===== PRZEMYSŁ / SPORT =====
  garage: {
    id: 'garage', name: 'Garaż Kuby', kind: 'garage', w: 36, d: 22, floors: [1, 1], fh: 6, walls: ['#f1faee'], trim: '#ffb703',
    windows: win({ style: 'none' }), ground: 'none', roof: { type: 'flat', color: '#457b9d' }, features: [], mapColor: '#ffb703',
  },
  workshop: {
    id: 'workshop', name: 'KUBA GARAGE – warsztat', kind: 'workshop', w: 30, d: 24, floors: [1, 1], fh: 6, walls: ['#ffffff'], trim: '#ff7b00',
    windows: win({ style: 'none' }), ground: 'none', roof: { type: 'flat', color: '#1d78c1' }, features: [], mapColor: '#ff7b00',
  },
  factory: {
    id: 'factory', name: 'Fabryka zabawek', w: 36, d: 24, floors: [1, 1], fh: 8, walls: ['#b56576', '#a4506b'], trim: '#6d6875',
    windows: win({ style: 'band', color: '#cde7f0', spacing: 4, w: 2.6, h: 1.6 }), ground: 'garagedoors', groundColor: '#6d6875', roof: { type: 'sawtooth', color: '#6d6875' },
    features: [{ t: 'smokestack', n: 2 }], mapColor: '#b56576',
  },
  warehouse: {
    id: 'warehouse', name: 'Magazyn', w: 36, d: 20, floors: [1, 1], fh: 8, walls: ['#ced4da', '#adb5bd'], trim: '#1d3557',
    windows: win({ style: 'none' }), ground: 'garagedoors', groundColor: '#1d3557', roof: { type: 'gable', color: '#457b9d', h: 2.6, ridge: 'x' },
    features: [{ t: 'stripe', color: '#1d3557', y: 6.4, h: 1 }], mapColor: '#adb5bd',
  },
  sports_hall: {
    id: 'sports_hall', name: 'Hala sportowa', w: 40, d: 26, floors: [1, 1], fh: 8, walls: ['#f8f9fa'], trim: '#2a9d8f',
    windows: win({ style: 'band', color: '#8ecae6', spacing: 4, w: 3, h: 1.4 }), ground: 'door', roof: { type: 'arch', color: '#2a9d8f' },
    features: [{ t: 'sign', text: 'HALA SPORTOWA', bg: '#2a9d8f', fg: '#ffffff', w: 14, h: 1.8, y: 5.2 }], mapColor: '#80ed99',
  },
};
