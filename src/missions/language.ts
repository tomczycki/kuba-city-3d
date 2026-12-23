/**
 * Lekcje angielskiego i hiszpańskiego – jedna wspólna logika. Każdy poziom ma własne treści i własne typy zadań:
 *  - łatwy: słówka, liczby, kolory, zwierzęta i obrazki (wybór odpowiedzi),
 *  - średni: proste zdania, zwroty, polecenia i słuchanie,
 *  - trudny: brakujące litery, uzupełnianie i układanie zdań, krótkie rozmowy,
 *  - mistrz: samodzielne tłumaczenie z rozsypanych słów (ze zmyłkami), pisanie słów z liter, dłuższe rozmowy.
 * Zasady lektora:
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
  LONG_DIALOGS_EN,
  LONG_DIALOGS_ES,
  LONG_SENTENCES,
  PHRASES,
  SENTENCES,
  SITUATIONS_EN,
  SITUATIONS_ES,
  STORIES_EN,
  STORIES_ES,
  type Cloze,
  type Dialog,
  type LongSentence,
  type Phrase,
  type Sentence,
  type Story,
} from '../config/lessons';
import { esArticle, sentenceFor, sentencePl, VOCAB, type Word } from '../config/vocab';
import { pick, shuffle, type RNG } from '../core/rng';
import { dialogSpeech, sentencesOf } from '../core/speechText';
import { finish } from './finish';
import type { Generator, Question } from './generators';
import { learningPick, type LearnStats } from './learning';
import { plural } from './townGenerators';

export type Lang2 = 'en' | 'es';
export type ItemType = 'word' | 'phrase' | 'command' | 'sentence' | 'cloze' | 'build' | 'situation' | 'dialog' | 'story';

/** jedna rzecz do nauki (słówko, zwrot, zdanie…) */
export interface LearnItem {
  id: string;
  type: ItemType;
  /** najniższy poziom (0–3), na którym dziecko może ją spotkać */
  level: number;
  /** wszystkie poziomy z tą rzeczą (w trudniejszej formie) */
  levels: readonly number[];
  emoji: string;
  pl: string;
  /** w nauczanym języku */
  text: string;
  sentence?: string;
  /** polskie tłumaczenie przykładowego zdania */
  sentencePl?: string;
}

type Item = LearnItem & { ask: (rng: RNG, level: number) => Question };
type WordKind = 'pic2word' | 'listen' | 'pl2word' | 'word2pl';
export type Kind = WordKind | 'spell' | 'command' | 'phrase' | 'sentence' | 'listenSentence' | 'listenBuild' | 'translate' | 'dictation' | 'build' | 'cloze' | 'chat' | 'dialog' | 'story' | 'situation';

/** zadania na lekcję (10 pytań) na poziomach 0–3; przemieszane tak, że każdy fragment jest urozmaicony */
export const KINDS: readonly (readonly Kind[])[] = [
  ['pic2word', 'listen', 'pl2word', 'pic2word', 'listen', 'pl2word', 'pic2word', 'listen', 'pic2word', 'pl2word'],
  ['listen', 'sentence', 'phrase', 'listenBuild', 'command', 'pl2word', 'listenSentence', 'phrase', 'listen', 'listenBuild'],
  ['spell', 'build', 'cloze', 'chat', 'spell', 'build', 'spell', 'chat', 'build', 'cloze'],
  ['translate', 'spell', 'dialog', 'translate', 'situation', 'dictation', 'spell', 'dialog', 'translate', 'story'],
];

const BUILD = { en: BUILD_EN, es: BUILD_ES };
const CLOZE = { en: CLOZE_EN, es: CLOZE_ES };
const DIALOGS = { en: DIALOGS_EN, es: DIALOGS_ES };
const LONG_DIALOGS = { en: LONG_DIALOGS_EN, es: LONG_DIALOGS_ES };
const STORIES = { en: STORIES_EN, es: STORIES_ES };
type Situation = { pl: string; text: string; wrong: string[] };
const SITUATIONS: Record<Lang2, Situation[]> = {
  en: SITUATIONS_EN.map((s) => ({ pl: s.pl, text: s.en, wrong: s.wrong })),
  es: SITUATIONS_ES.map((s) => ({ pl: s.pl, text: s.es, wrong: s.wrong })),
};

const NAME: Record<Lang2, string> = { en: 'angielsku', es: 'hiszpańsku' };
const withArticle = (w: Word, l: Lang2) => (l === 'es' && w.g ? `${esArticle(w)} ${w.es}` : w[l]);
const filled = (c: Cloze) => c.text.replace('___', c.answer);
/** słowo takie samo jak po polsku (hotel, zebra) – tłumaczenie albo pisanie z polskiego zdradzałoby odpowiedź */
export const cognate = (w: Word, l: Lang2): boolean => w.pl.toLocaleLowerCase('pl').split(/[^\p{L}]+/u).includes(w[l].toLocaleLowerCase('pl'));

/** poziomy, na których słówko się pojawia: łatwe tylko na łatwym, średnie na średnim, trudne wracają w trudniejszej formie */
const wordLevels = (w: Word): number[] => (w.tier === 0 ? [0] : w.tier === 1 ? [1] : w.tier === 2 ? [2, 3] : [3]);
export const wordsFor = (level: number): Word[] => VOCAB.filter((w) => wordLevels(w).includes(level));

// ------------------------------------------------------------------ układanie ze słów i liter
/** słowa zdania bez znaków przestankowych („You're” zostaje) */
export const chips = (text: string): string[] => text.replace(/[.,!?¡¿"„”:;]/g, ' ').split(/\s+/).filter(Boolean);

/** poprawne kolejności: z tekstu, z zamienionymi zdaniami, z „please” na początku i z listy `alt` */
export function orders(text: string, alt: readonly string[] = []): string[][] {
  const out = [chips(text), ...alt.map(chips)];
  const s = sentencesOf(text);
  if (s.length === 2) out.push([...chips(s[1]), ...chips(s[0])]);
  const polite = /^(.+),\s*(please|por favor)[.!?]*$/i.exec(text);
  if (polite) out.push([...chips(polite[2]), ...chips(polite[1])]);
  return out;
}

/** rozsypanka – nigdy od razu w dobrej kolejności, bo zdradzałaby odpowiedź */
function scramble(rng: RNG, words: string[], target: readonly string[]): string[] {
  const out = shuffle(rng, words);
  return target.every((w, i) => out[i] === w) ? [...out.slice(1), out[0]] : out;
}

/** słowa na zmyłkę: bez rodzajników i zaimków, bo dałyby drugie poprawne zdanie */
const DISTRACT: Record<Lang2, string[]> = {
  en: ['cat', 'dog', 'green', 'blue', 'eat', 'sleep', 'run', 'school', 'house', 'milk', 'ball', 'tree', 'under', 'big', 'small', 'sun', 'swim', 'apple', 'fish', 'happy', 'park', 'book'],
  es: ['gato', 'perro', 'verde', 'azul', 'come', 'duerme', 'corre', 'escuela', 'casa', 'leche', 'pelota', 'árbol', 'debajo', 'grande', 'pequeño', 'sol', 'nada', 'manzana', 'pez', 'feliz', 'parque', 'libro'],
};

function distractors(rng: RNG, lang: Lang2, target: readonly string[], n: number): string[] {
  const low = target.map((t) => t.toLocaleLowerCase('pl'));
  const ok = DISTRACT[lang].filter((d) => !low.some((t) => t === d || (t.length >= 3 && d.length >= 3 && (t.startsWith(d) || d.startsWith(t)))));
  return shuffle(rng, ok).slice(0, n);
}

/** ułóż zdanie (lub odpowiedź): `extra` słów na zmyłkę */
function order(rng: RNG, lang: Lang2, text: string, extra: number, alt?: string[]): NonNullable<Question['build']> {
  const [target, ...alts] = orders(text, alt);
  const words = scramble(rng, [...target, ...distractors(rng, lang, [...target, ...alts.flat()], extra)], target);
  return { words, target, alts, answer: text };
}

const base = { options: [], answer: 0 };
const LETTERS: [string, string, string] = ['literę', 'litery', 'liter'];
const ALPHA: Record<Lang2, string> = { en: 'abcdefghijklmnopqrstuvwxyz', es: 'abcdefghijklmnopqrstuvwxyzñáéíóú' };
const bare = (c: string) => c.normalize('NFD')[0].toLocaleLowerCase('pl');

/** trudny: brakujące litery; mistrz: całe słowo z rozsypanych liter (bardzo długie – z lukami) */
function spellQuestion(rng: RNG, lang: Lang2, level: number, w: Word): Question {
  const text = w[lang];
  const chars = [...text];
  const at = chars.map((c, i) => (/\p{L}/u.test(c) ? i : -1)).filter((i) => i >= 0);
  const n = at.length;
  const full = level >= 3 && n <= 10;
  const count = level >= 3 ? 4 : n <= 3 ? 1 : n <= 6 ? 2 : 3;
  const gaps = full ? at : shuffle(rng, at.slice(1)).slice(0, Math.min(count, n - 1)).sort((a, b) => a - b);
  const target = gaps.map((i) => chars[i]);
  const used = new Set(target.map(bare));
  const words = scramble(rng, [...target, ...shuffle(rng, [...ALPHA[lang]].filter((c) => !used.has(bare(c)))).slice(0, full ? 2 : 3)], target);
  const name = NAME[lang];
  return {
    ...base,
    big: `${w.emoji} ${w.pl}`,
    bigIsText: true,
    prompt: full ? `Jak to się pisze po ${name}? Dotykaj liter po kolei.` : `Uzupełnij brakujące litery – słowo po ${name}.`,
    build: { words, target, letters: true, slots: chars.map((c, i) => (gaps.includes(i) ? null : c)), answer: text },
    after: { text, lang, sentence: sentenceFor(w, lang), pl: w.pl },
    sayPl: w.pl,
    item: `${lang}:w:${text}`,
    hint: full ? `Słowo zaczyna się na „${chars[0]}” i ma ${n} ${plural(n, LETTERS)}.` : `To słowo znaczy „${w.pl}” i ma ${n} ${plural(n, LETTERS)}.`,
    explain: `„${w.pl}” po ${name} to „${withArticle(w, lang)}”.`,
    key: `spell:${level}:${text}`,
  };
}

function wordQuestion(rng: RNG, lang: Lang2, level: number, asked: WordKind, w: Word): Question {
  const name = NAME[lang];
  const kind = cognate(w, lang) && (asked === 'pl2word' || asked === 'word2pl') ? 'listen' : asked;
  // zmyłki z tego samego poziomu, najlepiej z tej samej grupy (liczby z liczbami, kolory z kolorami)
  const pool = wordsFor(level).filter((x) => x[lang] !== w[lang]);
  const same = pool.filter((x) => x.cat === w.cat);
  const others = shuffle(rng, same.length >= 3 ? same : pool).slice(0, 3);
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
  const q = { speak: { text, lang, auto: true }, after: { text, lang, pl: s.pl }, sayPl: s.pl, item: `${lang}:sent:${s.en}` };
  if (kind === 'sentence') return finish(rng, s.pl, s.wrongPl, { ...q, big: text, bigIsText: true, prompt: 'Co to znaczy po polsku?', hint: 'Znajdź w zdaniu słowa, które już znasz.', explain: `„${text}” znaczy: ${s.pl}`, key: `sent:${s.en}` });
  return finish(rng, s.pl, s.wrongPl, { ...q, big: '🎧', prompt: 'Posłuchaj zdania. Co ono znaczy?', textAlt: { prompt: 'Przeczytaj zdanie. Co ono znaczy?', hint: 'Znajdź w zdaniu słowa, które już znasz.' }, hint: 'Posłuchaj jeszcze raz, wolniej – kliknij 🐢.', explain: `To zdanie: „${text}” – znaczy: ${s.pl}`, key: `ls:${s.en}` });
}

/** zdania, które mają co układać (średni – krótkie, mistrz – od trzech słów) */
const shortSentences = (lang: Lang2): Sentence[] => SENTENCES.filter((s) => chips(s[lang]).length >= 2 && chips(s[lang]).length <= 5);
const translatable = (lang: Lang2): (Sentence | LongSentence)[] => [...SENTENCES.filter((s) => chips(s[lang]).length >= 3), ...LONG_SENTENCES];
const altFor = (s: Sentence | LongSentence, lang: Lang2): string[] | undefined => ('alt' in s ? s.alt?.[lang] : undefined);

/** mistrz: polskie zdanie → własne tłumaczenie ze słów (ze zmyłkami) */
function translateQuestion(rng: RNG, lang: Lang2, s: Sentence | LongSentence): Question {
  const text = s[lang];
  const build = order(rng, lang, text, chips(text).length > 4 ? 2 : 3, altFor(s, lang));
  return { ...base, big: s.pl, bigIsText: true, prompt: `Jak to będzie po ${NAME[lang]}? Ułóż zdanie – uwaga na słowa na zmyłkę!`, build, after: { text, lang, pl: s.pl }, item: `${lang}:sent:${s.en}`, hint: `Zdanie zaczyna się od słowa „${build.target[0]}”.`, explain: `Po ${NAME[lang]}: „${text}”.`, key: `tr:${s.en}` };
}

/** słuchanie: usłyszane zdanie ułóż ze słów (na średnim bez zmyłek) */
function dictationQuestion(rng: RNG, lang: Lang2, level: number, s: Sentence | LongSentence): Question {
  const text = s[lang];
  const build = order(rng, lang, text, level >= 3 ? 2 : 0, altFor(s, lang));
  return {
    ...base,
    big: '🎧',
    prompt: 'Posłuchaj i ułóż to zdanie ze słów.',
    build,
    speak: { text, lang, auto: true },
    textAlt: { prompt: `Nie słychać? Ułóż to zdanie po ${NAME[lang]}:`, hint: `Zdanie zaczyna się od słowa „${build.target[0]}”.`, show: s.pl },
    after: { text, lang, pl: s.pl },
    sayPl: s.pl,
    item: `${lang}:sent:${s.en}`,
    hint: 'Posłuchaj jeszcze raz, wolniej – kliknij 🐢.',
    explain: `„${text}” znaczy: ${s.pl}`,
    key: `dict:${s.en}`,
  };
}

/** trudny: ułóż zdanie (słowa z jednego zdania) */
function buildQuestion(rng: RNG, lang: Lang2, b: (typeof BUILD_EN)[number]): Question {
  const text = b.words.join(' ');
  const [, ...alts] = orders(text, b.alt);
  return { ...base, big: b.pl, bigIsText: true, prompt: `Ułóż zdanie po ${NAME[lang]}. Dotykaj słów po kolei.`, build: { words: scramble(rng, [...b.words], b.words), target: b.words, alts, answer: text }, after: { text, lang, pl: b.pl }, item: `${lang}:build:${text}`, hint: 'Zdanie zaczyna się od pierwszego słowa z dużej litery.', explain: `Poprawne zdanie: „${text}”.`, key: `build:${b.pl}` };
}

function clozeQuestion(rng: RNG, lang: Lang2, c: Cloze): Question {
  const text = filled(c);
  return finish(rng, c.answer, c.wrong, { big: c.text, bigIsText: true, prompt: 'Uzupełnij brakujące słowo', hint: `Zdanie znaczy: ${c.pl}`, explain: `Poprawnie: „${text}” (${c.pl})`, after: { text, lang, pl: c.pl }, item: `${lang}:cloze:${c.text}`, key: `cloze:${c.text}` });
}

/** rozmowa: dziecko układa odpowiedź Kuby (na mistrzu z rozbudowaną rozmową i zmyłkami) */
function chatQuestion(rng: RNG, lang: Lang2, d: Dialog, long: boolean): Question {
  const lines = [...d.lines, d.question];
  const build = order(rng, lang, d.answer, long ? 2 : 0);
  return {
    ...base,
    big: '💬',
    context: lines.join('\n'),
    prompt: `Odpowiedz jako Kuba: „${d.answerPl}” Ułóż to ze słów.`,
    build,
    speak: { text: dialogSpeech(lines), lang },
    after: { text: d.answer, lang, pl: d.answerPl },
    item: `${lang}:${long ? 'ldlg' : 'dlg'}:${d.question}`,
    hint: `${d.pl} Odpowiedź zaczyna się od słowa „${build.target[0]}”.`,
    explain: `Dobra odpowiedź: „${d.answer}” – ${d.answerPl}`,
    key: `chat:${d.question}`,
  };
}

function storyQuestion(rng: RNG, lang: Lang2, s: Story): Question {
  return finish(rng, s.answer, s.wrong, { big: '📖', context: s.text, prompt: s.question, hint: `O czym jest tekst? ${s.pl}`, explain: `W tekście: ${s.pl} Odpowiedź: „${s.answer}”.`, speak: { text: s.text, lang }, after: { text: s.answer, lang }, item: `${lang}:story:${s.question}`, key: `story:${s.question}` });
}

/** mistrz: sytuacja opisana po polsku → całe zdanie ułożone ze słów */
function situationQuestion(rng: RNG, lang: Lang2, s: Situation): Question {
  const build = order(rng, lang, s.text, 2);
  return { ...base, big: '🗣️', prompt: `${s.pl} Powiedz to po ${NAME[lang]} – ułóż zdanie.`, build, after: { text: s.text, lang }, item: `${lang}:sit:${s.pl}`, hint: `Zacznij od słowa „${build.target[0]}”.`, explain: `W tej sytuacji mówimy: „${s.text}”.`, key: `sit:${s.pl}` };
}

export function vocabGen(lang: Lang2): Generator {
  return (rng, level, index) => {
    const kind = KINDS[level][index % KINDS[level].length];
    switch (kind) {
      case 'spell':
        return spellQuestion(rng, lang, level, pick(rng, wordsFor(level).filter((w) => !cognate(w, lang))));
      case 'command':
        return commandQuestion(rng, lang, pick(rng, COMMANDS));
      case 'phrase':
        return phraseQuestion(rng, lang, pick(rng, PHRASES));
      case 'sentence':
      case 'listenSentence':
        return sentenceQuestion(rng, lang, kind, pick(rng, SENTENCES));
      case 'listenBuild':
        return dictationQuestion(rng, lang, level, pick(rng, shortSentences(lang)));
      case 'dictation':
        return dictationQuestion(rng, lang, level, pick(rng, translatable(lang)));
      case 'translate':
        return translateQuestion(rng, lang, pick(rng, translatable(lang)));
      case 'build':
        return buildQuestion(rng, lang, pick(rng, BUILD[lang]));
      case 'cloze':
        return clozeQuestion(rng, lang, pick(rng, CLOZE[lang]));
      case 'chat':
        return chatQuestion(rng, lang, pick(rng, DIALOGS[lang]), false);
      case 'dialog':
        return chatQuestion(rng, lang, pick(rng, LONG_DIALOGS[lang]), true);
      case 'story':
        return storyQuestion(rng, lang, pick(rng, STORIES[lang]));
      case 'situation':
        return situationQuestion(rng, lang, pick(rng, SITUATIONS[lang]));
      default:
        return wordQuestion(rng, lang, level, kind, pick(rng, wordsFor(level)));
    }
  };
}

const cache: Partial<Record<Lang2, Item[]>> = {};

const item = (id: string, type: ItemType, levels: number[], emoji: string, pl: string, text: string, ask: Item['ask'], extra: Partial<LearnItem> = {}): Item => ({ id, type, level: levels[0], levels, emoji, pl, text, ask, ...extra });

/** wszystko, czego można się uczyć w danym języku */
export function itemsFor(lang: Lang2): Item[] {
  return (cache[lang] ??= [
    ...VOCAB.map((w) =>
      item(`${lang}:w:${w[lang]}`, 'word', wordLevels(w), w.emoji, w.pl, w[lang], (rng, level) => (level >= 2 && !cognate(w, lang) ? spellQuestion(rng, lang, level, w) : wordQuestion(rng, lang, level, level >= 2 ? 'listen' : pick(rng, level === 0 ? (['pic2word', 'listen', 'pl2word'] as const) : (['listen', 'pl2word', 'word2pl'] as const)), w)), {
        sentence: sentenceFor(w, lang),
        sentencePl: sentencePl(w, lang),
      }),
    ),
    ...PHRASES.map((ph) => item(`${lang}:phr:${ph.pl}`, 'phrase', [1], '💬', ph.pl, ph[lang], (rng) => phraseQuestion(rng, lang, ph))),
    ...COMMANDS.map((c) => item(`${lang}:cmd:${c.en}`, 'command', [1], '👉', c.pl, c[lang], (rng) => commandQuestion(rng, lang, c))),
    ...SENTENCES.map((s) =>
      item(`${lang}:sent:${s.en}`, 'sentence', chips(s[lang]).length >= 3 ? [1, 3] : [1], '🗨️', s.pl, s[lang], (rng, level) => {
        if (level >= 3) return rng() < 0.67 ? translateQuestion(rng, lang, s) : dictationQuestion(rng, lang, level, s);
        const k = pick(rng, ['sentence', 'listenSentence', 'listenBuild'] as const);
        return k === 'listenBuild' && shortSentences(lang).includes(s) ? dictationQuestion(rng, lang, level, s) : sentenceQuestion(rng, lang, k === 'listenBuild' ? 'sentence' : k, s);
      }),
    ),
    ...LONG_SENTENCES.map((s) => item(`${lang}:sent:${s.en}`, 'sentence', [3], '🗨️', s.pl, s[lang], (rng, level) => (rng() < 0.67 ? translateQuestion(rng, lang, s) : dictationQuestion(rng, lang, level, s)))),
    ...CLOZE[lang].map((c) => item(`${lang}:cloze:${c.text}`, 'cloze', [2], '✏️', c.pl, filled(c), (rng) => clozeQuestion(rng, lang, c))),
    ...BUILD[lang].map((b) => item(`${lang}:build:${b.words.join(' ')}`, 'build', [2], '🧩', b.pl, b.words.join(' '), (rng) => buildQuestion(rng, lang, b))),
    ...DIALOGS[lang].map((d) => item(`${lang}:dlg:${d.question}`, 'dialog', [2], '💬', d.answerPl, d.answer, (rng) => chatQuestion(rng, lang, d, false))),
    ...LONG_DIALOGS[lang].map((d) => item(`${lang}:ldlg:${d.question}`, 'dialog', [3], '💬', d.answerPl, d.answer, (rng) => chatQuestion(rng, lang, d, true))),
    ...STORIES[lang].map((s) => item(`${lang}:story:${s.question}`, 'story', [3], '📖', s.pl, s.answer, (rng) => storyQuestion(rng, lang, s))),
    ...SITUATIONS[lang].map((s) => item(`${lang}:sit:${s.pl}`, 'situation', [3], '🗣️', s.pl, s.text, (rng) => situationQuestion(rng, lang, s))),
  ]);
}

export const itemById = (lang: Lang2, id: string): LearnItem | undefined => itemsFor(lang).find((x) => x.id === id);

/** słówko o takim zapisie (np. z zadania w parku) */
export const wordId = (lang: Lang2, text: string): string | undefined => itemsFor(lang).find((x) => x.type === 'word' && x.text === text)?.id;

/** identyfikatory rzeczy z danego poziomu (powtórki nie mieszają poziomów) */
export const itemIds = (lang: Lang2, level: number): string[] => itemsFor(lang).filter((x) => x.levels.includes(level)).map((x) => x.id);

/** pytanie o konkretną rzecz (powtórka albo sprawdzian po nauce) */
export function reviewQuestion(rng: RNG, lang: Lang2, level: number, id: string): Question | null {
  const found = itemsFor(lang).find((x) => x.id === id);
  return found ? found.ask(rng, level) : null;
}

/** porcja trybu nauki na poziomach 0–3: z których rodzajów i po ile – zawsze tylko treści tego poziomu */
const LEARN_MIX: readonly (readonly [readonly ItemType[], number])[][] = [
  [[['word'], 6]],
  [[['word'], 3], [['phrase', 'command'], 2], [['sentence'], 1]],
  [[['word'], 3], [['build', 'cloze'], 3]],
  [[['word'], 3], [['sentence'], 3]],
];

export function learningCards(rng: RNG, stats: LearnStats, lang: Lang2, level: number): LearnItem[] {
  const all = itemsFor(lang);
  return LEARN_MIX[level].flatMap(([types, n]) => {
    const ids = all.filter((x) => types.includes(x.type) && x.levels.includes(level)).map((x) => x.id);
    return learningPick(rng, stats, ids, n).map((id) => all.find((x) => x.id === id)!);
  });
}
