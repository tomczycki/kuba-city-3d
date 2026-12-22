/** Wspólne dla generatorów: miesza odpowiedzi i zaznacza poprawną (bez duplikatów). */
import { shuffle, type RNG } from '../core/rng';
import type { Question } from './generators';

export function finish(rng: RNG, correct: string, wrong: string[], base: Omit<Question, 'options' | 'answer'>): Question {
  const uniq = [...new Set(wrong.filter((w) => w !== correct))].slice(0, 3);
  const opts = shuffle(rng, [correct, ...uniq]);
  return { ...base, options: opts, answer: opts.indexOf(correct) };
}
