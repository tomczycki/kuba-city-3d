/** Wspólne dla generatorów: miesza odpowiedzi i zaznacza poprawną (bez duplikatów). */
import { shuffle, type RNG } from '../core/rng';
import type { Question } from './generators';

export function finish(rng: RNG, correct: string, wrong: string[], base: Omit<Question, 'options' | 'answer'>): Question {
  const uniq = [...new Set(wrong.filter((w) => w !== correct))].slice(0, 3);
  const opts = shuffle(rng, [correct, ...uniq]);
  return { ...base, options: opts, answer: opts.indexOf(correct) };
}

/** trudny i mistrz: odpowiedź liczbową (także w zł albo kg) wpisuje się na klawiaturze na ekranie, zamiast ją wybierać */
export function typedAnswer(q: Question, level: number): Question {
  if (level < 2 || q.build || !q.options.length) return q;
  const units = q.options.map((o) => /^\d+(?:,\d+)?( zł| kg)?$/.exec(o)?.[1]?.trim() ?? (/^\d+(?:,\d+)?$/.test(o) ? '' : null));
  if (units.some((u) => u === null) || new Set(units).size !== 1) return q;
  const unit = units[0]!;
  return { ...q, input: unit === 'zł' ? 'money' : 'number', ...(unit ? { unit } : {}) };
}
