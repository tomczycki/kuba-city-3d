/**
 * Poziomy trudności (osobno dla każdego przedmiotu).
 * Aby dodać poziom: dopisz wpis tutaj i obsłuż go w generatorach (missions/generators.ts).
 */
export type Subject = 'math' | 'english' | 'spanish' | 'road';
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
  { id: 'easy', index: 0, name: 'Łatwy', icon: '🟢', color: '#2bb673', base: 50, short: 'liczby do 20, słówka z obrazkami' },
  { id: 'medium', index: 1, name: 'Średni', icon: '🔵', color: '#3a86ff', base: 100, short: 'liczby do 100, zdania i słuchanie' },
  { id: 'hard', index: 2, name: 'Trudny', icon: '🟠', color: '#ff8c1a', base: 200, short: 'tabliczka mnożenia, układanie słów i zdań' },
  { id: 'master', index: 3, name: 'Mistrz', icon: '🔴', color: '#e63946', base: 350, short: 'liczby do 1000, samodzielne tłumaczenie' },
];

/** co naprawdę czeka na danym poziomie (klucz = generator misji); `short` wyżej to opis ogólny */
export const LEVEL_SHORT: Record<string, [string, string, string, string]> = {
  math: ['dodawanie i odejmowanie do 20', 'liczby do 100, mnożenie, zegar', 'tabliczka mnożenia, dzielenie, zadania', 'liczby do 1000, kolejność działań, zagadki'],
  vocab_en: ['słówka, liczby, kolory i zwierzęta z obrazkami', 'proste zdania, zwroty i słuchanie', 'uzupełnianie słów, układanie zdań, krótkie rozmowy', 'tłumaczenie, pisanie słów, dłuższe dialogi'],
  vocab_es: ['słówka, liczby, kolory i zwierzęta z obrazkami', 'proste zdania, zwroty i słuchanie', 'uzupełnianie słów, układanie zdań, krótkie rozmowy', 'tłumaczenie, pisanie słów, dłuższe dialogi'],
  shop: ['reszta i proste rachunki w złotówkach', 'kilka rzeczy naraz i mnożenie cen', 'ile można kupić i co jest tańsze', 'grosze, promocje i pół ceny'],
  signs: ['najważniejsze znaki i zasady pieszego', 'więcej znaków, zasady w aucie i na rowerze', 'co robić przy znakach i kto jedzie pierwszy', 'trudniejsze przepisy i hamowanie'],
};

export const SUBJECTS: { id: Subject; name: string; icon: string }[] = [
  { id: 'math', name: 'Matematyka', icon: '➕' },
  { id: 'english', name: 'Angielski', icon: '🇬🇧' },
  { id: 'spanish', name: 'Hiszpański', icon: '🇪🇸' },
  { id: 'road', name: 'Znaki i przepisy', icon: '🚸' },
];

export const getLevel = (id: string | undefined): LevelDef => LEVELS.find((l) => l.id === id) ?? LEVELS[0];
