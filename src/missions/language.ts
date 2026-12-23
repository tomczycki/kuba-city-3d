/**
 * Lekcje angielskiego i hiszpańskiego – jedna wspólna logika: te same typy zadań na każdym poziomie,
 * ta sama pula słówek i te same zasady lektora:
 *  - `speak`  – co wolno usłyszeć PRZED odpowiedzią (tylko to, co i tak jest w pytaniu),
 *  - `after`  – poprawna wymowa po odpowiedzi (także po drugim błędzie) – nigdy wcześniej,
 *  - `sayPl`  – poprawna odpowiedź po polsku, czytana po drugim błędzie,
 *  - `item`   – czego uczy pytanie (do powtórek, missions/learning.ts).
 */
import {
  BUILD_EN,
  BUILD_ES,
  CLOZE_EN,
  CLOZE_ES,
  COMMANDS,
  DIALOGS_EN,
  DIALOGS_ES,
  PHRASES,
  SENTENCES,
  SITUATIONS_EN,
  SITUATIONS_ES,
  STORIES_EN,
  STORIES_ES,
  type Cloze,
  type Dialog,
  type Phrase,
  type Sentence,
  type Story,
} from '../config/lessons';
import { sentenceFor, VOCAB, vocabFor, type Word } from '../config/vocab';
import { pick, randInt, shuffle, type RNG } from '../core/rng';
import { dialogSpeech } from '../core/speechText';
import { finish } from './finish';
import type { Generator, Question } from './generators';
import { learningPick, type LearnStats } from './learning';

export type Lang2 = 'en' | 'es';
export type ItemType = 'word' | 'phrase' | 'command' | 'sentence' | 'cloze' | 'build' | 'situation' | 'dialog' | 'story';

/** jedna rzecz do nauki (słówko, zwrot, zdanie…) */
export interface LearnItem {
  id: string;
  type: ItemType;
  /** od którego poziomu (0–3) dziecko może ją spotkać */
  level: number;
  emoji: string;
  pl: string;
  /** w nauczanym języku */
  text: string;
  sentence?: string;
}

type Item = LearnItem & { ask: (rng: RNG, level: number) => Question };
type WordKind = 'pic2word' | 'listen' | 'pl2word' | 'word2pl';
type Kind = WordKind | 'command' | 'phrase' | 'sentence' | 'listenSentence' | 'build' | 'cloze' | 'dialog' | 'story' | 'situation';

/** typy zadań na poziomach 0–3 (powtórzony typ = częściej); wspólne dla obu języków */
export const KINDS: readonly (readonly Kind[])[] = [
  ['pic2word', 'listen', 'pl2word', 'pic2word', 'listen'],
  ['pic2word', 'word2pl', 'command', 'listen', 'sentence', 'phrase', 'pl2word'],
  ['build', 'listenSentence', 'cloze', 'sentence', 'build', 'cloze'],
  ['dialog', 'story', 'situation', 'listenSentence', 'cloze', 'story', 'dialog'],
];

const BUILD = { en: BUILD_EN, es: BUILD_ES };
const CLOZE = { en: CLOZE_EN, es: CLOZE_ES };
const DIALOGS = { en: DIALOGS_EN, es: DIALOGS_ES };
const STORIES = { en: STORIES_EN, es: STORIES_ES };
type Situation = { pl: string; text: string; wrong: string[] };
const SITUATIONS: Record<Lang2, Situation[]> = {
  en: SITUATIONS_EN.map((s) => ({ pl: s.pl, text: s.en, wrong: s.wrong })),
  es: SITUATIONS_ES.map((s) => ({ pl: s.pl, text: s.es, wrong: s.wrong })),
};

const NAME: Record<Lang2, string> = { en: 'angielsku', es: 'hiszpańsku' };
const withArticle = (w: Word, l: Lang2) => (l === 'es' && w.g ? `${w.g === 'f' ? 'la' : 'el'} ${w.es}` : w[l]);
const filled = (c: Cloze) => c.text.replace('___', c.answer);

function wordQuestion(rng: RNG, lang: Lang2, level: number, kind: WordKind, w: Word): Question {
  const name = NAME[lang];
  const others = shuffle(rng, vocabFor(level).filter((x) => x[lang] !== w[lang])).slice(0, 3);
  const text = w[lang];
  const stimulus = { text, lang, sentence: sentenceFor(w, lang), auto: true };
  const after = { text, lang, sentence: stimulus.sentence, pl: w.pl };
  const item = `${lang}:w:${text}`;
  const first = `Podpowiedź: zaczyna się na „${text[0].toUpperCase()}”.`;
  switch (kind) {
    case 'listen':
      return finish(rng, w.emoji, others.map((o) => o.emoji), { big: '🔊', prompt: `Posłuchaj i wybierz obrazek (po ${name})`, speak: stimulus, after, sayPl: w.pl, item, emojiOptions: true, textAlt: { prompt: `Przeczytaj i wybierz obrazek (po ${name})`, hint: 'Przeczytaj słowo jeszcze raz, literka po literce.' }, hint: 'Posłuchaj jeszcze raz – kliknij 🐢, jeśli mówię za szybko.', explain: `Słowo „${text}” znaczy po polsku „${w.pl}”.`, key: `listen:${text}` });
    case 'word2pl':
      return finish(rng, w.pl, others.map((o) => o.pl), { big: text, bigIsText: true, prompt: 'Co to znaczy po polsku?', speak: stimulus, after, sayPl: w.pl, item, hint: `Spójrz na obrazek podpowiedzi: ${w.emoji}`, explain: `„${text}” znaczy po polsku „${w.pl}” ${w.emoji}.`, key: `word2pl:${text}` });
    case 'pl2word':
      return finish(rng, text, others.map((o) => o[lang]), { big: w.pl, bigIsText: true, prompt: `Jak to będzie po ${name}?`, after, item, hint: first, explain: `„${w.pl}” po ${name} to „${withArticle(w, lang)}”.`, key: `pl2word:${text}` });
    default:
      return finish(rng, text, others.map((o) => o[lang]), { big: w.emoji, prompt: `Co to jest po ${name}?`, after, item, hint: first, explain: `${w.emoji} to po polsku „${w.pl}”, a po ${name}: „${withArticle(w, lang)}”.`, key: `pic:${text}` });
  }
}

function phraseQuestion(rng: RNG, lang: Lang2, ph: Phrase): Question {
  const text = ph[lang];
  const words = text.split(' ');
  // przy zwrocie z jednego słowa sama pierwsza litera – całe słowo byłoby odpowiedzią
  const hint = words.length > 1 ? `Zwrot zaczyna się od: ${words[0]}` : `Zwrot zaczyna się na „${text.replace(/^[¡¿]+/, '')[0]}”.`;
  return finish(rng, text, lang === 'en' ? ph.wrongEn : ph.wrongEs, { big: '💬', prompt: `Jak powiedzieć „${ph.pl}” po ${NAME[lang]}?`, after: { text, lang, pl: ph.pl }, item: `${lang}:phr:${ph.pl}`, hint, explain: `Po ${NAME[lang]} „${ph.pl}” to „${text}”.`, key: `phr:${ph.pl}` });
}

function commandQuestion(rng: RNG, lang: Lang2, c: (typeof COMMANDS)[number]): Question {
  const text = c[lang];
  const wrong = shuffle(rng, COMMANDS.filter((x) => x !== c)).slice(0, 3).map((x) => x.pl);
  return finish(rng, c.pl, wrong, { big: text, bigIsText: true, prompt: 'Co to znaczy? (polecenie)', speak: { text, lang, auto: true }, after: { text, lang, pl: c.pl }, sayPl: c.pl, item: `${lang}:cmd:${c.en}`, hint: 'Przeczytaj powoli każde słowo.', explain: `„${text}” to polecenie: ${c.pl}`, key: `cmd:${c.en}` });
}

function sentenceQuestion(rng: RNG, lang: Lang2, kind: 'sentence' | 'listenSentence', s: Sentence): Question {
  const text = s[lang];
  const base = { speak: { text, lang, auto: true }, after: { text, lang, pl: s.pl }, sayPl: s.pl, item: `${lang}:sent:${s.en}` };
  if (kind === 'sentence') return finish(rng, s.pl, s.wrongPl, { ...base, big: text, bigIsText: true, prompt: 'Co to znaczy po polsku?', hint: 'Znajdź w zdaniu słowa, które już znasz.', explain: `„${text}” znaczy: ${s.pl}`, key: `sent:${s.en}` });
  return finish(rng, s.pl, s.wrongPl, { ...base, big: '🎧', prompt: 'Posłuchaj zdania. Co ono znaczy?', textAlt: { prompt: 'Przeczytaj zdanie. Co ono znaczy?', hint: 'Znajdź w zdaniu słowa, które już znasz.' }, hint: 'Posłuchaj jeszcze raz, wolniej – kliknij 🐢.', explain: `To zdanie: „${text}” – znaczy: ${s.pl}`, key: `ls:${s.en}` });
}

function buildQuestion(rng: RNG, lang: Lang2, b: (typeof BUILD_EN)[number]): Question {
  const text = b.words.join(' ');
  let words = shuffle(rng, b.words);
  // ułożone od razu w dobrej kolejności zdradzałyby odpowiedź
  if (words.join(' ') === text) words = [...words.slice(1), words[0]];
  return { big: b.pl, bigIsText: true, prompt: `Ułóż zdanie po ${NAME[lang]}. Dotykaj słów po kolei.`, options: [], answer: 0, build: { words, target: b.words }, after: { text, lang, pl: b.pl }, item: `${lang}:build:${text}`, hint: 'Zdanie zaczyna się od pierwszego słowa z dużej litery.', explain: `Poprawne zdanie: „${text}”.`, key: `build:${b.pl}` };
}

function clozeQuestion(rng: RNG, lang: Lang2, c: Cloze): Question {
  const text = filled(c);
  return finish(rng, c.answer, c.wrong, { big: c.text, bigIsText: true, prompt: 'Uzupełnij brakujące słowo', hint: `Zdanie znaczy: ${c.pl}`, explain: `Poprawnie: „${text}” (${c.pl})`, after: { text, lang, pl: c.pl }, item: `${lang}:cloze:${c.text}`, key: `cloze:${c.text}` });
}

function dialogQuestion(rng: RNG, lang: Lang2, d: Dialog): Question {
  return finish(rng, d.answer, d.wrong, { big: '💬', context: d.lines.join('\n'), prompt: d.question, hint: `Dialog: ${d.pl} Wybierz odpowiedź, która pasuje do pytania.`, explain: `Dobra odpowiedź to: „${d.answer}”.`, speak: { text: dialogSpeech(d.lines), lang }, after: { text: d.answer, lang }, item: `${lang}:dlg:${d.question}`, key: `dlg:${d.question}` });
}

function storyQuestion(rng: RNG, lang: Lang2, s: Story): Question {
  return finish(rng, s.answer, s.wrong, { big: '📖', context: s.text, prompt: s.question, hint: `O czym jest tekst? ${s.pl}`, explain: `W tekście: ${s.pl} Odpowiedź: „${s.answer}”.`, speak: { text: s.text, lang }, after: { text: s.answer, lang }, item: `${lang}:story:${s.question}`, key: `story:${s.question}` });
}

function situationQuestion(rng: RNG, lang: Lang2, s: Situation): Question {
  return finish(rng, s.text, s.wrong, { big: '🗣️', prompt: s.pl + ' Co powiesz?', after: { text: s.text, lang }, item: `${lang}:sit:${s.pl}`, hint: 'Pomyśl, co mówi się wtedy po polsku.', explain: `W tej sytuacji mówimy: „${s.text}”.`, key: `sit:${s.pl}` });
}

export function vocabGen(lang: Lang2): Generator {
  return (rng, level, index) => {
    const kinds = KINDS[level];
    const kind = kinds[(index + randInt(rng, 0, kinds.length - 1)) % kinds.length];
    switch (kind) {
      case 'command':
        return commandQuestion(rng, lang, pick(rng, COMMANDS));
      case 'phrase':
        return phraseQuestion(rng, lang, pick(rng, PHRASES));
      case 'sentence':
      case 'listenSentence':
        return sentenceQuestion(rng, lang, kind, pick(rng, SENTENCES));
      case 'build':
        return buildQuestion(rng, lang, pick(rng, BUILD[lang]));
      case 'cloze':
        return clozeQuestion(rng, lang, pick(rng, CLOZE[lang]));
      case 'dialog':
        return dialogQuestion(rng, lang, pick(rng, DIALOGS[lang]));
      case 'story':
        return storyQuestion(rng, lang, pick(rng, STORIES[lang]));
      case 'situation':
        return situationQuestion(rng, lang, pick(rng, SITUATIONS[lang]));
      default:
        return wordQuestion(rng, lang, level, kind, pick(rng, vocabFor(level)));
    }
  };
}

const cache: Partial<Record<Lang2, Item[]>> = {};

/** wszystko, czego można się uczyć w danym języku */
export function itemsFor(lang: Lang2): Item[] {
  return (cache[lang] ??= [
    ...VOCAB.map((w): Item => ({ id: `${lang}:w:${w[lang]}`, type: 'word', level: w.tier, emoji: w.emoji, pl: w.pl, text: w[lang], sentence: sentenceFor(w, lang), ask: (rng, level) => wordQuestion(rng, lang, level, pick(rng, level === 0 ? ['pic2word', 'listen', 'pl2word'] : ['pic2word', 'listen', 'pl2word', 'word2pl']), w) })),
    ...PHRASES.map((ph): Item => ({ id: `${lang}:phr:${ph.pl}`, type: 'phrase', level: 1, emoji: '💬', pl: ph.pl, text: ph[lang], ask: (rng) => phraseQuestion(rng, lang, ph) })),
    ...COMMANDS.map((c): Item => ({ id: `${lang}:cmd:${c.en}`, type: 'command', level: 1, emoji: '👉', pl: c.pl, text: c[lang], ask: (rng) => commandQuestion(rng, lang, c) })),
    ...SENTENCES.map((s): Item => ({ id: `${lang}:sent:${s.en}`, type: 'sentence', level: 1, emoji: '🗨️', pl: s.pl, text: s[lang], ask: (rng) => sentenceQuestion(rng, lang, pick(rng, ['sentence', 'listenSentence'] as const), s) })),
    ...CLOZE[lang].map((c): Item => ({ id: `${lang}:cloze:${c.text}`, type: 'cloze', level: 2, emoji: '✏️', pl: c.pl, text: filled(c), ask: (rng) => clozeQuestion(rng, lang, c) })),
    ...BUILD[lang].map((b): Item => ({ id: `${lang}:build:${b.words.join(' ')}`, type: 'build', level: 2, emoji: '🧩', pl: b.pl, text: b.words.join(' '), ask: (rng) => buildQuestion(rng, lang, b) })),
    ...SITUATIONS[lang].map((s): Item => ({ id: `${lang}:sit:${s.pl}`, type: 'situation', level: 3, emoji: '🗣️', pl: s.pl, text: s.text, ask: (rng) => situationQuestion(rng, lang, s) })),
    ...DIALOGS[lang].map((d): Item => ({ id: `${lang}:dlg:${d.question}`, type: 'dialog', level: 3, emoji: '💬', pl: d.pl, text: d.answer, ask: (rng) => dialogQuestion(rng, lang, d) })),
    ...STORIES[lang].map((s): Item => ({ id: `${lang}:story:${s.question}`, type: 'story', level: 3, emoji: '📖', pl: s.pl, text: s.answer, ask: (rng) => storyQuestion(rng, lang, s) })),
  ]);
}

export const itemById = (lang: Lang2, id: string): LearnItem | undefined => itemsFor(lang).find((x) => x.id === id);

/** słówko o takim zapisie (np. z zadania w parku) */
export const wordId = (lang: Lang2, text: string): string | undefined => itemsFor(lang).find((x) => x.type === 'word' && x.text === text)?.id;

/** identyfikatory rzeczy, które mogą paść na danym poziomie */
export const itemIds = (lang: Lang2, level: number): string[] => itemsFor(lang).filter((x) => x.level <= level).map((x) => x.id);

/** pytanie o konkretną rzecz (powtórka albo sprawdzian po nauce) */
export function reviewQuestion(rng: RNG, lang: Lang2, level: number, id: string): Question | null {
  const item = itemsFor(lang).find((x) => x.id === id);
  return item ? item.ask(rng, level) : null;
}

/** porcja trybu nauki na poziomach 0–3: z których rodzajów i po ile */
const LEARN_MIX: readonly (readonly [readonly ItemType[], number])[][] = [
  [[['word'], 6]],
  [[['word'], 4], [['phrase', 'command'], 2]],
  [[['word'], 3], [['sentence'], 3]],
  [[['word'], 2], [['sentence'], 2], [['situation'], 2]],
];

export function learningCards(rng: RNG, stats: LearnStats, lang: Lang2, level: number): LearnItem[] {
  const all = itemsFor(lang);
  return LEARN_MIX[level].flatMap(([types, n]) => {
    const ids = all.filter((x) => types.includes(x.type) && x.level <= level).map((x) => x.id);
    return learningPick(rng, stats, ids, n).map((id) => all.find((x) => x.id === id)!);
  });
}
