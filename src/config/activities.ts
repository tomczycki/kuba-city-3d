/**
 * Zadania w mieście (nie quizy u nauczycieli – te są w config/missions.ts). Każde ma osobę zlecającą
 * przy budynku `building` (przesunięcie `side` m od drzwi) albo w podanym punkcie `spot`.
 * Przebieg każdego zadania: src/activities/*.ts.
 */
export type ActivityId = 'delivery' | 'taxi' | 'treasure' | 'parking' | 'driving' | 'collect';

export interface ActivityDef {
  id: ActivityId;
  icon: string;
  title: string;
  /** nazwa na mapie i liście zadań */
  place: string;
  desc: string;
  color: string;
  /** wymaga auta */
  car: boolean;
  npc: {
    name: string;
    emoji: string;
    building?: string;
    side?: number;
    spot?: { x: number; z: number; rot: number };
    look: { shirt: string; pants: string; skin: string; hair: string; cap?: string };
  };
  intro: string;
}

export const ACTIVITIES: ActivityDef[] = [
  {
    id: 'delivery', icon: '📦', title: 'Kurier', place: 'Poczta – paczki', desc: 'Rozwieź paczki pod właściwe drzwi.', color: '#ffd60a', car: false,
    npc: { name: 'Pani Poczta', emoji: '👩‍✈️', building: 'post_office', side: -5, look: { shirt: '#ffd60a', pants: '#343a40', skin: '#f2c19b', hair: '#8d5524', cap: '#e63946' } },
    intro: 'Cześć! Mam dla Ciebie paczki. Możesz je zanieść pieszo albo zawieźć autem. Najpierw policz, ile ważą!',
  },
  {
    id: 'taxi', icon: '🚕', title: 'Taksówkarz', place: 'Postój taksówek', desc: 'Zawieź pasażerów tam, dokąd chcą (po angielsku lub hiszpańsku).', color: '#ffbe0b', car: true,
    npc: { name: 'Pan Staszek', emoji: '🧔', building: 'train_station', side: 9, look: { shirt: '#ffbe0b', pants: '#212529', skin: '#eab38a', hair: '#495057', cap: '#212529' } },
    intro: 'Dzień dobry! Pasażerowie czekają. Posłuchaj, dokąd chcą jechać, i zawieź ich spokojnie, bez stłuczek.',
  },
  {
    id: 'treasure', icon: '🗺️', title: 'Poszukiwacz skarbów', place: 'Park – mapa skarbów', desc: 'Znajdź ukryte skrzynie według wskazówek „ciepło–zimno”.', color: '#8ac926', car: false,
    npc: { name: 'Kapitan Nemo', emoji: '🏴‍☠️', spot: { x: 138, z: 162, rot: 2.4 }, look: { shirt: '#6a4c93', pants: '#1d3557', skin: '#c68863', hair: '#e9ecef', cap: '#212529' } },
    intro: 'Ahoj! Zgubiłem trzy skrzynie ze skarbami. Czytaj wskazówki i patrz na termometr: ciepło czy zimno?',
  },
  {
    id: 'parking', icon: '🅿️', title: 'Mistrz parkowania', place: 'Parking – ćwiczenia', desc: 'Zaparkuj przodem, tyłem i w ciasnym miejscu.', color: '#3a86ff', car: true,
    npc: { name: 'Parkingowy Franek', emoji: '🦺', spot: { x: -78, z: -141, rot: 0 }, look: { shirt: '#ff7b00', pants: '#343a40', skin: '#f6d3b3', hair: '#6b3f1d', cap: '#ffca3a' } },
    intro: 'Witaj na parkingu! Wjedź w świecące miejsce, ustaw auto prosto i się zatrzymaj. Powoli i ostrożnie!',
  },
  {
    id: 'driving', icon: '🚦', title: 'Szkoła jazdy', place: 'Szkoła jazdy', desc: 'Światła, przejścia, prędkość i polecenia – zdobądź prawo jazdy!', color: '#e63946', car: true,
    npc: { name: 'Instruktor Bartek', emoji: '👨‍✈️', building: 'fire_station', side: -8, look: { shirt: '#e63946', pants: '#1d3557', skin: '#f2c19b', hair: '#1b1b1b' } },
    intro: 'Cześć kierowco! Słuchaj poleceń i jedź przepisowo: czerwone światło – stój, a w strefie zwolnij.',
  },
  {
    id: 'collect', icon: '🧺', title: 'Zbieranie słówek', place: 'Park – koszyk pani Zosi', desc: 'Znajdź rzeczy według poleceń po angielsku lub hiszpańsku.', color: '#ff70a6', car: false,
    npc: { name: 'Pani Zosia', emoji: '🧑‍🌾', spot: { x: 138, z: -138, rot: -0.6 }, look: { shirt: '#ff70a6', pants: '#386641', skin: '#f2c19b', hair: '#a0522d', cap: '#ffffff' } },
    intro: 'Cześć! Rozsypały mi się rzeczy z koszyka. Posłuchaj po angielsku albo hiszpańsku, czego szukam, i znajdź to.',
  },
];
