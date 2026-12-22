/**
 * Dodatki do stroju kupowane za monety z gry (bez prawdziwych płatności).
 * Aby dodać nowy: dopisz wpis tutaj i obsłuż jego `id` w entities/character.ts.
 */
export type ItemSlot = 'pattern' | 'head' | 'back';

export interface LookItem {
  id: string;
  slot: ItemSlot;
  icon: string;
  name: string;
  price: number;
}

export const SLOT_NAMES: Record<ItemSlot, string> = { pattern: 'Wzór na koszulce', head: 'Na głowie', back: 'Na plecach' };

export const LOOK_ITEMS: LookItem[] = [
  { id: 'stripes', slot: 'pattern', icon: '🌈', name: 'Tęczowe paski', price: 60 },
  { id: 'star', slot: 'pattern', icon: '⭐', name: 'Gwiazda', price: 60 },
  { id: 'heart', slot: 'pattern', icon: '❤️', name: 'Serce', price: 60 },
  { id: 'ten', slot: 'pattern', icon: '🔟', name: 'Numer 10', price: 80 },
  { id: 'dino', slot: 'pattern', icon: '🦖', name: 'Dinozaur', price: 150 },
  { id: 'glasses', slot: 'head', icon: '👓', name: 'Okulary', price: 40 },
  { id: 'bow', slot: 'head', icon: '🎀', name: 'Kokarda', price: 40 },
  { id: 'sunglasses', slot: 'head', icon: '🕶️', name: 'Ciemne okulary', price: 60 },
  { id: 'headphones', slot: 'head', icon: '🎧', name: 'Słuchawki', price: 90 },
  { id: 'helmet', slot: 'head', icon: '⛑️', name: 'Kask', price: 120 },
  { id: 'crown', slot: 'head', icon: '👑', name: 'Korona', price: 300 },
  { id: 'backpack', slot: 'back', icon: '🎒', name: 'Plecak', price: 80 },
  { id: 'cape', slot: 'back', icon: '🦸', name: 'Peleryna bohatera', price: 200 },
  { id: 'wings', slot: 'back', icon: '🦋', name: 'Skrzydełka', price: 250 },
];

export const itemKey = (i: LookItem): string => `${i.slot}:${i.id}`;
export const findItem = (slot: ItemSlot, id: string): LookItem | undefined => LOOK_ITEMS.find((i) => i.slot === slot && i.id === id);
