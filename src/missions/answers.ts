/** Sprawdzanie odpowiedzi układanych i wpisywanych – czysta logika (test: tests/rules.test.ts). */
import type { Question } from './generators';

/** ułożone słowa albo litery: dowolna z dozwolonych kolejności, bez względu na wielkość liter */
export function buildOk(build: NonNullable<Question['build']>, placed: readonly string[]): boolean {
  return [build.target, ...(build.alts ?? [])].some((o) => o.length === placed.length && o.every((w, i) => w.toLocaleLowerCase('pl') === placed[i].toLocaleLowerCase('pl')));
}

/** „23”, „23 kg”, „4,50 zł” → liczba (pierwsza w tekście) */
export const numberOf = (s: string): number => Number.parseFloat(s.trim().replace(',', '.'));

/** liczba wpisana na klawiaturze liczbowej */
export function inputOk(q: Question, typed: string): boolean {
  const v = numberOf(typed);
  return Number.isFinite(v) && Math.abs(v - numberOf(q.options[q.answer])) < 1e-6;
}
