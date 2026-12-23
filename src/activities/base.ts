/** Wspólne typy zadań w mieście i to, czego zadania potrzebują od gry. */
import type { Scene } from '@babylonjs/core/scene';
import type { ActivityDef, ActivityId } from '../config/activities';
import { getLevel, type Subject } from '../config/difficulty';
import type { AudioManager } from '../core/audio';
import type { DailyKind } from '../core/daily';
import type { RNG } from '../core/rng';
import type { Speech } from '../core/speech';
import type { Car } from '../entities/car';
import type { Player } from '../entities/player';
import type { Mats } from '../gfx/materials';
import type { Physics } from '../physics/physics';
import type { DialogUI } from '../ui/dialog';
import type { Hud } from '../ui/hud';
import type { City } from '../world/city';
import type { Effects } from '../world/effects';

export interface ActivityHost {
  scene: Scene;
  mats: Mats;
  phys: Physics;
  city: City;
  fx: Effects;
  audio: AudioManager;
  hud: Hud;
  dialog: DialogUI;
  speech: Speech;
  player(): Player;
  car(): Car | null;
  /** pozycja gracza lub auta */
  pos(): { x: number; z: number; yaw: number };
  level(s: Subject): number;
  /** czy jakaś misja/okno zasłania grę (zadanie wtedy czeka) */
  money(coins: number): void;
  xp(n: number): void;
  track(kind: DailyKind, n?: number): void;
  unlock(id: string): void;
  /** słówka, z którymi był kłopot w zadaniu w mieście – wrócą w lekcjach (powtórki) */
  learnMiss(lang: 'en' | 'es', words: string[]): void;
  /** postać zlecająca (np. żeby zniknęła jako „pasażer”) */
  npcPos(id: ActivityId): { x: number; z: number } | null;
}

export interface Target {
  x: number;
  z: number;
  icon: string;
  label: string;
  /** nazwa do przeczytania przez GPS po polsku (gdy etykieta jest w innym języku) */
  say?: string;
}

export interface Say {
  text: string;
  lang: 'pl' | 'en' | 'es';
}

export interface Status {
  /** HTML w panelu zadania */
  html: string;
  /** do odsłuchania przyciskiem 🔊 (i raz przy zmianie) */
  say?: Say;
}

export interface Result {
  /** 0 = nieudane (bez nagrody monetami) */
  stars: number;
  text: string;
  coins: number;
  xp: number;
  /** odpowiedzi dobre za pierwszym razem – od nich zależy część monet */
  know?: { firstTry: number; total: number };
}

export interface Activity {
  status(): Status;
  /** znacznik na minimapie i mapie */
  target(): Target | null;
  /** dokąd prowadzić GPS (null = bez nawigacji, np. skarby) */
  gps(): Target | null;
  update(dt: number, t: number): void;
  /** stłuczka auta gracza (siła 0..1) */
  onCarHit?(power: number): void;
  /** postęp do zapisu */
  save(): Record<string, unknown>;
  dispose(): void;
}

export interface ActivityContext {
  h: ActivityHost;
  def: ActivityDef;
  rng: RNG;
  /** kończy zadanie (wynik, nagroda) */
  done(r: Result): void;
  /** przerywa bez nagrody (np. zamknięte pytanie na starcie) */
  abort(): void;
}

/** nagroda: baza zależna od zadania × poziom × liczba gwiazdek */
export function rewardFor(base: number, level: number, stars: number): { coins: number; xp: number } {
  if (stars <= 0) return { coins: 0, xp: 5 };
  return { coins: Math.round(base * (1 + 0.35 * level) * (0.7 + 0.15 * stars)), xp: 15 + 10 * stars };
}

export const starsForMistakes = (mistakes: number, two = 1): number => (mistakes <= 0 ? 3 : mistakes <= two ? 2 : 1);

/** zadania edukacyjne (słówka, rachunki): błędy nie zmniejszają monet – bezbłędne dają premię */
export const learnReward = (base: number, level: number, stars: number) => rewardFor(base, level, Math.max(stars, 2));

export const levelName = (h: ActivityHost, s: Subject): string => {
  const l = getLevel((['easy', 'medium', 'hard', 'master'] as const)[h.level(s)] ?? 'easy');
  return `${l.icon} ${l.name}`;
};

export const meters = (d: number): string => `${Math.max(1, Math.round(d / (d > 30 ? 5 : 1)) * (d > 30 ? 5 : 1))} m`;
