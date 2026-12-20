/**
 * Poziomy trudności (osobno dla każdego przedmiotu).
 * Aby dodać poziom: dopisz wpis tutaj i obsłuż go w generatorach (missions/generators.ts).
 */
export type Subject = 'math' | 'english' | 'spanish';
export type LevelId = 'easy' | 'medium' | 'hard' | 'master';

export interface LevelDef {
  id: LevelId;
  index: number;
  name: string;
  icon: string;
  color: string;
  /** nagroda bazowa za ukończenie misji (monety) */
  base: number;
  short: string;
}

export const LEVELS: LevelDef[] = [
  { id: 'easy', index: 0, name: 'Łatwy', icon: '🟢', color: '#2bb673', base: 50, short: 'liczby do 20, proste słówka' },
  { id: 'medium', index: 1, name: 'Średni', icon: '🔵', color: '#3a86ff', base: 100, short: 'liczby do 100, mnożenie, zdania' },
  { id: 'hard', index: 2, name: 'Trudny', icon: '🟠', color: '#ff8c1a', base: 200, short: 'tabliczka mnożenia, dzielenie, zadania' },
  { id: 'master', index: 3, name: 'Mistrz', icon: '🔴', color: '#e63946', base: 350, short: 'liczby do 1000, zagadki, dialogi' },
];

export const SUBJECTS: { id: Subject; name: string; icon: string }[] = [
  { id: 'math', name: 'Matematyka', icon: '➕' },
  { id: 'english', name: 'Angielski', icon: '🇬🇧' },
  { id: 'spanish', name: 'Hiszpański', icon: '🇪🇸' },
];

export const getLevel = (id: string | undefined): LevelDef => LEVELS.find((l) => l.id === id) ?? LEVELS[0];
