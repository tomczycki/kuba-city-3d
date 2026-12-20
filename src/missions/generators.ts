import { PHRASES, VOCAB, type Word } from '../config/vocab';
import { pick, randInt, shuffle, type RNG } from '../core/rng';

export interface Question {
  /** duży element: emoji lub wyrażenie */
  big: string;
  bigIsText?: boolean;
  prompt: string;
  options: string[];
  answer: number;
  hint?: string;
  speak?: { text: string; lang: string };
  /** opcje są emoji (większa czcionka) */
  emojiOptions?: boolean;
}

export type Generator = (rng: RNG, level: number, index: number) => Question;

function finish(rng: RNG, correct: string, wrong: string[], base: Omit<Question, 'options' | 'answer'>): Question {
  const opts = shuffle(rng, [correct, ...wrong.slice(0, 3)]);
  return { ...base, options: opts, answer: opts.indexOf(correct) };
}

// ------------------------------------------------------------ MATEMATYKA
function numOptions(rng: RNG, correct: number, lo: number, hi: number): string[] {
  const set = new Set<number>();
  let guard = 0;
  while (set.size < 3 && guard++ < 50) {
    const d = pick(rng, [-3, -2, -1, 1, 2, 3, 10, -10]);
    const v = correct + d;
    if (v !== correct && v >= lo && v <= hi) set.add(v);
  }
  let k = 0;
  while (set.size < 3) {
    const v = randInt(rng, lo, hi);
    if (v !== correct) set.add(v);
    if (++k > 100) break;
  }
  return [...set].map(String);
}

export const mathGen: Generator = (rng, level, index) => {
  const lim = level <= 0 ? 10 : 20;
  const kinds = level <= 0 ? ['add', 'sub', 'count', 'add', 'sub', 'cmp'] : level === 1 ? ['add', 'sub', 'missing', 'cmp', 'add', 'sub', 'tenfriend'] : ['add', 'sub', 'missing', 'missing', 'tenfriend', 'cmp'];
  const kind = kinds[index % kinds.length];
  const fin = (ans: number, base: Omit<Question, 'options' | 'answer'>) => finish(rng, String(ans), numOptions(rng, ans, 0, lim), base);
  switch (kind) {
    case 'add': {
      const a = randInt(rng, 1, lim - 1);
      const b = randInt(rng, 1, lim - a);
      return fin(a + b, { big: `${a} + ${b} = ?`, bigIsText: true, prompt: 'Ile to jest?', hint: `Policz na palcach: zacznij od ${a} i dodaj ${b}.` });
    }
    case 'sub': {
      const a = randInt(rng, 3, lim);
      const b = randInt(rng, 1, a - 1);
      return fin(a - b, { big: `${a} − ${b} = ?`, bigIsText: true, prompt: 'Ile zostało?', hint: `Zacznij od ${a} i odlicz ${b} w tył.` });
    }
    case 'missing': {
      const a = randInt(rng, 1, lim - 2);
      const c = randInt(rng, a + 1, lim);
      return fin(c - a, { big: `${a} + ? = ${c}`, bigIsText: true, prompt: 'Jaka liczba pasuje?', hint: `Ile brakuje od ${a} do ${c}?` });
    }
    case 'tenfriend': {
      const a = randInt(rng, 11, 19);
      return fin(20 - a, { big: `${a} + ? = 20`, bigIsText: true, prompt: 'Ile brakuje do 20?', hint: `Od ${a} do 20 policz po kolei.` });
    }
    case 'count': {
      const n = randInt(rng, 3, 10);
      const e = pick(rng, ['🍎', '⭐', '🐟', '🚗', '🌸', '🎈']);
      return fin(n, { big: e.repeat(n), prompt: 'Ile jest obrazków?', hint: 'Policz je po kolei, dotykając każdego.' });
    }
    default: {
      const a = randInt(rng, 0, lim);
      let b = randInt(rng, 0, lim);
      if (b === a) b = (a + 3) % (lim + 1);
      const big = Math.max(a, b);
      const w = [String(a), String(b)];
      return { big: `${a}  ⚖️  ${b}`, bigIsText: true, prompt: 'Która liczba jest WIĘKSZA?', options: w, answer: w.indexOf(String(big)), hint: `${Math.max(a, b)} jest dalej na osi liczb.` };
    }
  }
};

// ------------------------------------------------------------ SŁÓWKA
function vocabGen(lang: 'en' | 'es', locale: string, langName: string): Generator {
  return (rng, level, index) => {
    const w: Word = pick(rng, VOCAB);
    const others = shuffle(
      rng,
      VOCAB.filter((x) => x[lang] !== w[lang]),
    );
    const kind = ['pic2word', 'listen', 'pl2word', 'pic2word', 'listen', level > 0 ? 'phrase' : 'pl2word'][index % 6];
    if (kind === 'phrase') {
      const ph = pick(rng, PHRASES);
      const wrong = lang === 'en' ? ph.wrongEn : ph.wrongEs;
      return finish(rng, ph[lang], wrong, { big: '💬', prompt: `Jak powiedzieć „${ph.pl}” po ${lang === 'en' ? 'angielsku' : 'hiszpańsku'}?`, speak: { text: ph[lang], lang: locale }, hint: `Podpowiedź: ${ph[lang]}` });
    }
    if (kind === 'listen') {
      const wrong = others.slice(0, 3).map((o) => o.emoji);
      return finish(rng, w.emoji, wrong, { big: '🔊', prompt: `Posłuchaj i wybierz obrazek (${langName})`, speak: { text: w[lang], lang: locale }, emojiOptions: true, hint: `Słowo to: „${w[lang]}” (${w.pl}).` });
    }
    if (kind === 'pl2word') {
      return finish(rng, w[lang], others.slice(0, 3).map((o) => o[lang]), { big: w.pl, bigIsText: true, prompt: `Jak to będzie po ${lang === 'en' ? 'angielsku' : 'hiszpańsku'}?`, speak: { text: w[lang], lang: locale }, hint: `Podpowiedź: zaczyna się na „${w[lang][0]}”.` });
    }
    return finish(rng, w[lang], others.slice(0, 3).map((o) => o[lang]), { big: w.emoji, prompt: `Co to jest po ${lang === 'en' ? 'angielsku' : 'hiszpańsku'}?`, speak: { text: w[lang], lang: locale }, hint: `Podpowiedź: zaczyna się na „${w[lang][0]}”.` });
  };
}

/** rejestr generatorów – klucz = pole `generator` w config/missions.ts */
export const GENERATORS: Record<string, Generator> = {
  math: mathGen,
  vocab_en: vocabGen('en', 'en-US', 'po angielsku'),
  vocab_es: vocabGen('es', 'es-ES', 'po hiszpańsku'),
};
