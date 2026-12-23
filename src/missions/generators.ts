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
} from '../config/lessons';
import { sentenceFor, vocabFor, type Word } from '../config/vocab';
import { pick, randInt, shuffle, type RNG } from '../core/rng';
import { dialogSpeech } from '../core/speechText';
import type { SignKind } from '../gfx/roadSigns';
import { finish } from './finish';
import { plural, shopGen, signsGen } from './townGenerators';

export type Lang = 'en' | 'es' | 'pl';

export interface Question {
  /** duży element: emoji lub wyrażenie */
  big: string;
  bigIsText?: boolean;
  prompt: string;
  options: string[];
  answer: number;
  /** podpowiedź po błędnej odpowiedzi */
  hint?: string;
  /** wyjaśnienie prostym językiem (po drugim błędzie / po poprawnej odpowiedzi z błędami) */
  explain?: string;
  /** wymowa: tekst obcojęzyczny, język, opcjonalnie zdanie z użyciem słówka */
  speak?: { text: string; lang: Lang; sentence?: string; auto?: boolean };
  /** zadanie wyłącznie ze słuchu: tak wygląda jego tekstowy odpowiednik (gdy dźwięk zawiedzie) */
  textAlt?: { prompt: string; hint: string };
  /** opcje są emoji (większa czcionka) */
  emojiOptions?: boolean;
  /** tekst pomocniczy nad pytaniem (dialog, historyjka) */
  context?: string;
  /** znak drogowy jako duży obrazek zamiast `big` */
  sign?: SignKind;
  /** odpowiedzi jako obrazki znaków (`options` trzyma ich nazwy) */
  optionSigns?: SignKind[];
  /** zadanie układania zdania ze słów */
  build?: { words: string[]; target: string[] };
  /** unikalny klucz do ograniczania powtórek */
  key?: string;
}

/** level: 0 łatwy, 1 średni, 2 trudny, 3 mistrz */
export type Generator = (rng: RNG, level: number, index: number) => Question;

// ====================================================================== MATEMATYKA
/** błędne odpowiedzi „blisko” poprawnej (typowe pomyłki dzieci) */
function numOptions(rng: RNG, correct: number, lo: number, hi: number, near = [-1, 1, -2, 2, 10, -10]): string[] {
  const set = new Set<number>();
  let guard = 0;
  while (set.size < 3 && guard++ < 80) {
    const v = correct + pick(rng, near) * (rng() < 0.3 ? 2 : 1);
    if (v !== correct && v >= lo && v <= hi) set.add(v);
  }
  let k = 0;
  while (set.size < 3 && k++ < 200) {
    const v = randInt(rng, lo, hi);
    if (v !== correct) set.add(v);
  }
  return [...set].map(String);
}

const CLOCK_FULL = ['🕛', '🕐', '🕑', '🕒', '🕓', '🕔', '🕕', '🕖', '🕗', '🕘', '🕙', '🕚'];
const CLOCK_HALF = ['🕧', '🕜', '🕝', '🕞', '🕟', '🕠', '🕡', '🕢', '🕣', '🕤', '🕥', '🕦'];
const fmtTime = (h: number, m: number) => `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}`;

/** rzeczy do zadań z treścią: [1 sztuka, 2–4, 5 i więcej] */
const ITEMS: [string, string, string][] = [
  ['jabłko', 'jabłka', 'jabłek'],
  ['cukierek', 'cukierki', 'cukierków'],
  ['naklejka', 'naklejki', 'naklejek'],
  ['samochodzik', 'samochodziki', 'samochodzików'],
  ['balon', 'balony', 'balonów'],
  ['ciastko', 'ciastka', 'ciastek'],
  ['kredka', 'kredki', 'kredek'],
  ['książka', 'książki', 'książek'],
];
const LOLLIPOPS: [string, string, string] = ['lizaka', 'lizaki', 'lizaków'];
const STICKERS: [string, string, string] = ['naklejkę', 'naklejki', 'naklejek'];
const SIDES: [string, string, string] = ['bok', 'boki', 'boków'];
const TILES: [string, string, string] = ['kafelek', 'kafelki', 'kafelków'];
/** kształty rysowane jako SVG (znaki Unicode nie wyglądają tak samo na wszystkich telefonach) */
const SHAPES: { name: string; points: string; sides: number; color: string }[] = [
  { name: 'trójkąt', points: '50,8 94,86 6,86', sides: 3, color: '#ff595e' },
  { name: 'kwadrat', points: '14,14 86,14 86,86 14,86', sides: 4, color: '#1982c4' },
  { name: 'prostokąt', points: '4,27 96,27 96,73 4,73', sides: 4, color: '#8ac926' },
  { name: 'pięciokąt', points: '50,6 94,38 77,90 23,90 6,38', sides: 5, color: '#ffca3a' },
  { name: 'sześciokąt', points: '27,10 73,10 96,50 73,90 27,90 4,50', sides: 6, color: '#6a4c93' },
];
const shapeSvg = (points: string, color: string, label = '') => `<svg class="q-shape" viewBox="${label ? '0 4 150 96' : '0 4 100 88'}" aria-hidden="true"><polygon points="${points}" fill="${color}" stroke="#1d3557" stroke-width="3" stroke-linejoin="round"/>${label}</svg>`;
const DAYS = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII', 'XXIV'];

export const mathGen: Generator = (rng, level, index) => {
  const kindsByLevel: string[][] = [
    ['add', 'sub', 'count', 'add', 'sub', 'cmp', 'missing', 'shapes'],
    ['add100', 'sub100', 'mul', 'clock', 'mul', 'money', 'add100', 'sub100', 'word1', 'double', 'days'],
    ['table', 'div', 'table', 'word2', 'money2', 'clock2', 'div', 'missingf', 'table', 'length', 'perimeter'],
    ['add1000', 'sub1000', 'order', 'puzzle', 'multi', 'mul2d', 'order', 'seq', 'multi', 'fraction', 'roman', 'area'],
  ];
  const kinds = kindsByLevel[level];
  const kind = kinds[(index + randInt(rng, 0, kinds.length - 1)) % kinds.length];
  const fin = (ans: number, lo: number, hi: number, base: Omit<Question, 'options' | 'answer'>, near?: number[]) => finish(rng, String(ans), numOptions(rng, ans, lo, hi, near), { ...base, key: `${kind}:${base.big}` });
  switch (kind) {
    // ---------------- łatwy
    case 'add': {
      const a = randInt(rng, 1, 19);
      const b = randInt(rng, 1, 20 - a);
      return fin(a + b, 0, 20, { big: `${a} + ${b} = ?`, bigIsText: true, prompt: 'Ile to jest?', hint: `Zacznij od ${a} i dodaj ${b} po kolei.`, explain: `${a} + ${b} = ${a + b}. Dodawanie to łączenie: do ${a} dokładamy jeszcze ${b}.` });
    }
    case 'sub': {
      const a = randInt(rng, 3, 20);
      const b = randInt(rng, 1, a - 1);
      return fin(a - b, 0, 20, { big: `${a} − ${b} = ?`, bigIsText: true, prompt: 'Ile zostało?', hint: `Zacznij od ${a} i odlicz ${b} w tył.`, explain: `${a} − ${b} = ${a - b}. Odejmowanie to zabieranie: z ${a} zabieramy ${b}.` });
    }
    case 'missing': {
      const a = randInt(rng, 1, 18);
      const c = randInt(rng, a + 1, 20);
      return fin(c - a, 0, 20, { big: `${a} + ? = ${c}`, bigIsText: true, prompt: 'Jaka liczba pasuje?', hint: `Ile brakuje od ${a} do ${c}?`, explain: `Brakuje ${c - a}, bo ${a} + ${c - a} = ${c}.` });
    }
    case 'count': {
      const n = randInt(rng, 3, 12);
      const e = pick(rng, ['🍎', '⭐', '🐟', '🚗', '🌸', '🎈']);
      return fin(n, 0, 14, { big: e.repeat(n), prompt: 'Ile jest obrazków?', hint: 'Policz je po kolei, dotykając każdego.', explain: `Jest ich ${n}. Liczymy po jednym: raz, dwa, trzy…` });
    }
    case 'cmp': {
      const a = randInt(rng, 0, 20);
      let b = randInt(rng, 0, 20);
      if (b === a) b = (a + 3) % 21;
      const w = [String(a), String(b)];
      return { big: `${a}  ⚖️  ${b}`, bigIsText: true, prompt: 'Która liczba jest WIĘKSZA?', options: w, answer: w.indexOf(String(Math.max(a, b))), hint: 'Większa liczba jest dalej na osi liczb.', explain: `${Math.max(a, b)} jest większe od ${Math.min(a, b)}.`, key: `cmp:${a}:${b}` };
    }
    case 'shapes': {
      const s = pick(rng, SHAPES);
      return finish(rng, String(s.sides), ['3', '4', '5', '6', '2'], { big: shapeSvg(s.points, s.color), prompt: `To jest ${s.name}. Ile ma boków?`, hint: 'Policz proste krawędzie dookoła kształtu.', explain: `${s.name[0].toUpperCase()}${s.name.slice(1)} ma ${s.sides} ${plural(s.sides, SIDES)}.`, key: `shapes:${s.name}` });
    }
    // ---------------- średni
    case 'double': {
      const n = randInt(rng, 3, 25);
      if (rng() < 0.5) return finish(rng, String(n * 2), numOptions(rng, n * 2, 1, 60), { big: `2 × ${n}`, bigIsText: true, prompt: `Ile to jest dwa razy ${n}?`, hint: `Dodaj ${n} + ${n}.`, explain: `Dwa razy ${n} to ${n} + ${n} = ${n * 2}.`, key: `double:${n}` });
      return finish(rng, String(n), numOptions(rng, n, 1, 30), { big: `½ z ${n * 2}`, bigIsText: true, prompt: `Ile to jest połowa z ${n * 2}?`, hint: `Podziel ${n * 2} na dwie równe części.`, explain: `Połowa z ${n * 2} to ${n}, bo ${n} + ${n} = ${n * 2}.`, key: `half:${n * 2}` });
    }
    case 'days': {
      const from = randInt(rng, 0, 6);
      const n = randInt(rng, 2, 6);
      const to = DAYS[(from + n) % 7];
      const wrong = shuffle(rng, DAYS.filter((d) => d !== to));
      return finish(rng, to, wrong, { big: '📅', prompt: `Dziś jest ${DAYS[from]}. Jaki dzień będzie za ${n} dni?`, hint: `Licz na palcach: jutro będzie ${DAYS[(from + 1) % 7]}.`, explain: `Od dnia „${DAYS[from]}” liczymy ${n} dni do przodu: ${to}.`, key: `days:${from}:${n}` });
    }
    case 'add100': {
      const a = randInt(rng, 11, 89);
      const b = randInt(rng, 5, 99 - a);
      return fin(a + b, 0, 100, { big: `${a} + ${b} = ?`, bigIsText: true, prompt: 'Ile to jest?', hint: `Dodaj dziesiątki, potem jedności: ${Math.floor(a / 10) * 10} + ${Math.floor(b / 10) * 10}, a potem ${a % 10} + ${b % 10}.`, explain: `${a} + ${b} = ${a + b}. Najpierw dziesiątki (${Math.floor(a / 10) * 10 + Math.floor(b / 10) * 10}), potem jedności (${(a % 10) + (b % 10)}).` });
    }
    case 'sub100': {
      const a = randInt(rng, 25, 99);
      const b = randInt(rng, 6, a - 5);
      return fin(a - b, 0, 100, { big: `${a} − ${b} = ?`, bigIsText: true, prompt: 'Ile zostało?', hint: `Odejmij dziesiątki, potem jedności.`, explain: `${a} − ${b} = ${a - b}. Sprawdź: ${a - b} + ${b} = ${a}.` });
    }
    case 'mul': {
      const m = pick(rng, [2, 5, 10]);
      const n = randInt(rng, 1, 10);
      return fin(m * n, 0, 100, { big: `${m} × ${n} = ?`, bigIsText: true, prompt: 'Ile to jest?', hint: m === 10 ? 'Mnożenie przez 10 – dopisz zero.' : m === 5 ? 'Liczymy piątkami: 5, 10, 15, 20…' : 'Liczymy parami: 2, 4, 6, 8…', explain: `${m} × ${n} to ${n} razy po ${m}, czyli ${m * n}.` }, [-m, m, -1, 1, 10, -10]);
    }
    case 'clock': {
      const h = randInt(rng, 1, 12);
      const half = rng() < 0.5;
      const ans = half ? fmtTime(h, 30) : fmtTime(h, 0);
      const wrong = [fmtTime(h + 1, half ? 30 : 0), fmtTime(h, half ? 0 : 30), fmtTime(h - 1, half ? 30 : 0), fmtTime(h + 2, 0)];
      return finish(rng, ans, wrong, { big: (half ? CLOCK_HALF : CLOCK_FULL)[h % 12], prompt: 'Która jest godzina?', hint: half ? 'Duża wskazówka na 6 oznacza „wpół”: 30 minut.' : 'Duża wskazówka na 12 – to równa godzina.', explain: `Jest ${ans}. ${half ? 'Pół godziny to 30 minut.' : 'Pełna godzina – minuty to 00.'}`, key: `clock:${ans}` });
    }
    case 'money': {
      const have = pick(rng, [10, 20, 30, 50]);
      const cost = pick(rng, [3, 4, 6, 7, 8, 12, 15, 16, 18]);
      if (cost >= have) return mathGen(rng, level, index + 1);
      return fin(have - cost, 0, 50, { big: `💰 ${have} zł − 🍦 ${cost} zł`, bigIsText: true, prompt: 'Ile reszty dostaniesz?', hint: `Reszta to ${have} − ${cost}.`, explain: `Płacisz ${have} zł za rzecz za ${cost} zł. Reszta: ${have} − ${cost} = ${have - cost} zł.` });
    }
    case 'word1': {
      const a = randInt(rng, 12, 60);
      const b = randInt(rng, 5, 35);
      const it = pick(rng, ITEMS);
      return fin(a + b, 0, 110, { big: `📦 ${a} + ${b}`, bigIsText: true, prompt: `Kuba ma ${a} ${plural(a, it)}. Dostał jeszcze ${b}. Ile ma teraz?`, hint: 'Dostał jeszcze – więc dodajemy.', explain: `${a} + ${b} = ${a + b} ${plural(a + b, it)}.` });
    }
    // ---------------- trudny
    case 'table': {
      const a = randInt(rng, 2, 10);
      const b = randInt(rng, 2, 10);
      return fin(a * b, 4, 100, { big: `${a} × ${b} = ?`, bigIsText: true, prompt: 'Tabliczka mnożenia', hint: `${a} × ${b} to ${b} razy po ${a}. Zacznij od ${a} × ${b - 1} = ${a * (b - 1)} i dodaj ${a}.`, explain: `${a} × ${b} = ${a * b}, bo ${b} razy po ${a} to ${a * b}.` }, [-a, a, -b, b, 10, -10]);
    }
    case 'div': {
      const b = randInt(rng, 2, 10);
      const q = randInt(rng, 2, 10);
      return fin(q, 1, 12, { big: `${b * q} ÷ ${b} = ?`, bigIsText: true, prompt: 'Dzielenie bez reszty', hint: `Szukamy liczby, która razy ${b} da ${b * q}.`, explain: `${b * q} ÷ ${b} = ${q}, bo ${q} × ${b} = ${b * q}.` });
    }
    case 'missingf': {
      const a = randInt(rng, 2, 9);
      const q = randInt(rng, 2, 10);
      return fin(q, 1, 12, { big: `${a} × ? = ${a * q}`, bigIsText: true, prompt: 'Jaka liczba pasuje?', hint: `Podziel ${a * q} przez ${a}.`, explain: `${a} × ${q} = ${a * q}, więc brakuje ${q}.` });
    }
    case 'word2': {
      const boxes = randInt(rng, 3, 8);
      const per = randInt(rng, 3, 9);
      const extra = randInt(rng, 2, 9);
      const it = pick(rng, ITEMS);
      return fin(boxes * per + extra, 1, 100, { big: `📦 ${boxes} × ${per} + ${extra}`, bigIsText: true, prompt: `W ${boxes} pudełkach jest po ${per} ${plural(per, it)}. Do tego jest jeszcze ${extra} luzem. Ile razem?`, hint: `Najpierw policz pudełka: ${boxes} × ${per}. Potem dodaj ${extra}.`, explain: `${boxes} × ${per} = ${boxes * per}, a ${boxes * per} + ${extra} = ${boxes * per + extra}.` });
    }
    case 'money2': {
      const price = pick(rng, [4, 6, 7, 9, 12]);
      const n = randInt(rng, 2, 6);
      const pay = Math.ceil((price * n + 1) / 10) * 10;
      return fin(pay - price * n, 0, 60, { big: `💰 ${pay} zł`, bigIsText: true, prompt: `Kupujesz ${n} ${plural(n, LOLLIPOPS)} po ${price} zł i płacisz ${pay} zł. Ile reszty?`, hint: `Najpierw ${n} × ${price}, potem odejmij od ${pay}.`, explain: `${n} × ${price} = ${n * price} zł. Reszta: ${pay} − ${n * price} = ${pay - n * price} zł.` });
    }
    case 'clock2': {
      const h = randInt(rng, 1, 10);
      const dur = pick(rng, [30, 45, 60, 90]);
      const startM = pick(rng, [0, 15, 30]);
      const total = h * 60 + startM + dur;
      const eh = Math.floor(total / 60),
        em = total % 60;
      const ans = fmtTime(eh, em);
      const wrong = [fmtTime(eh, (em + 15) % 60), fmtTime(eh + 1, em), fmtTime(eh - 1, em), fmtTime(eh, (em + 30) % 60)];
      return finish(rng, ans, wrong, { big: CLOCK_FULL[h % 12], bigIsText: false, prompt: `Lekcja zaczyna się o ${fmtTime(h, startM)} i trwa ${dur} minut. Kiedy się kończy?`, hint: 'Dodaj godziny, a potem minuty. 60 minut to 1 godzina.', explain: `${fmtTime(h, startM)} + ${dur} minut = ${ans}.`, key: `clock2:${h}:${startM}:${dur}` });
    }
    case 'length': {
      const m = randInt(rng, 1, 9);
      const cm = randInt(rng, 1, 19) * 5;
      const ans = m * 100 + cm;
      return finish(rng, String(ans), [...new Set([m * 10 + cm, ans + 100, m * 100 + cm * 10, ans - 10].filter((x) => x !== ans && x > 0))].map(String), { big: `📏 ${m} m ${cm} cm`, bigIsText: true, prompt: 'Ile to centymetrów?', hint: '1 metr to 100 centymetrów.', explain: `${m} m to ${m * 100} cm, a ${m * 100} + ${cm} = ${ans} cm.`, key: `length:${m}:${cm}` });
    }
    case 'perimeter': {
      const a = randInt(rng, 3, 20);
      let b = randInt(rng, 2, 15);
      if (b === a) b = a + 1;
      const ans = 2 * (a + b);
      return finish(rng, String(ans), [...new Set([a + b, a * b, ans + 2, ans - 2, ans + a].filter((x) => x !== ans && x > 0))].map(String), { big: shapeSvg('4,22 96,22 96,78 4,78', '#bde0fe', `<text x="50" y="96" text-anchor="middle">${a} cm</text><text x="100" y="55">${b} cm</text>`), prompt: `Prostokąt ma boki ${a} cm i ${b} cm. Jaki jest jego obwód (w cm)?`, hint: 'Obwód to droga dookoła: dodaj wszystkie cztery boki.', explain: `${a} + ${b} + ${a} + ${b} = ${ans} cm.`, key: `perimeter:${a}:${b}` });
    }
    // ---------------- mistrz
    case 'fraction': {
      const d = pick(rng, [2, 3, 4, 5]);
      const k = randInt(rng, 1, d - 1);
      const part = randInt(rng, 2, 12);
      const n = d * part;
      const ans = k * part;
      return finish(rng, String(ans), numOptions(rng, ans, 0, n, [-part, part, -1, 1, 2, -2]), { big: `${k}/${d} z ${n}`, bigIsText: true, prompt: 'Ile to jest?', hint: `Najpierw policz 1/${d}: ${n} ÷ ${d}.`, explain: `1/${d} z ${n} to ${part}, więc ${k}/${d} to ${k} × ${part} = ${ans}.`, key: `fraction:${k}:${d}:${n}` });
    }
    case 'roman': {
      const v = randInt(rng, 3, 24);
      return finish(rng, String(v), numOptions(rng, v, 1, 30, [-1, 1, -2, 2, 5, -5]), { big: ROMAN[v - 1], bigIsText: true, prompt: 'Jaka to liczba? (zapis rzymski)', hint: 'I = 1, V = 5, X = 10. Mała cyfra przed większą odejmuje.', explain: `${ROMAN[v - 1]} to ${v}.`, key: `roman:${v}` });
    }
    case 'area': {
      const a = randInt(rng, 3, 12);
      const b = randInt(rng, 2, 9);
      return finish(rng, String(a * b), [...new Set([2 * (a + b), a * b + a, a * b - b, a + b, a * b + b].filter((x) => x !== a * b && x > 0))].map(String), { big: '🟦', prompt: `Podłoga ma ${a} ${plural(a, ['rząd', 'rzędy', 'rzędów'])} po ${b} ${plural(b, TILES)}. Ile to kafelków?`, hint: `To ${a} razy po ${b}.`, explain: `${a} × ${b} = ${a * b} ${plural(a * b, TILES)}.`, key: `area:${a}:${b}` });
    }
    case 'add1000': {
      const a = randInt(rng, 120, 780);
      const b = randInt(rng, 60, 990 - a);
      return fin(a + b, 0, 1000, { big: `${a} + ${b} = ?`, bigIsText: true, prompt: 'Ile to jest?', hint: 'Dodaj setki, potem dziesiątki, potem jedności.', explain: `${a} + ${b}: setki ${Math.floor(a / 100) * 100 + Math.floor(b / 100) * 100}, reszta ${(a % 100) + (b % 100)} → razem ${a + b}.` }, [-10, 10, -100, 100, -1, 1]);
    }
    case 'sub1000': {
      const a = randInt(rng, 300, 999);
      const b = randInt(rng, 40, a - 60);
      return fin(a - b, 0, 1000, { big: `${a} − ${b} = ?`, bigIsText: true, prompt: 'Ile zostało?', hint: 'Odejmij najpierw setki, potem resztę.', explain: `${a} − ${b} = ${a - b}. Sprawdź dodawaniem: ${a - b} + ${b} = ${a}.` }, [-10, 10, -100, 100, -1, 1]);
    }
    case 'mul2d': {
      const a = randInt(rng, 11, 49);
      const b = randInt(rng, 2, 9);
      return fin(a * b, 0, 1000, { big: `${a} × ${b} = ?`, bigIsText: true, prompt: 'Ile to jest?', hint: `Rozbij: ${Math.floor(a / 10) * 10} × ${b} i ${a % 10} × ${b}.`, explain: `${Math.floor(a / 10) * 10} × ${b} = ${Math.floor(a / 10) * 10 * b}, ${a % 10} × ${b} = ${(a % 10) * b}. Razem ${a * b}.` }, [-10, 10, -b, b, -1, 1]);
    }
    case 'order': {
      const a = randInt(rng, 2, 9),
        b = randInt(rng, 2, 9),
        c = randInt(rng, 2, 9);
      if (rng() < 0.5) return fin(a + b * c, 0, 100, { big: `${a} + ${b} × ${c} = ?`, bigIsText: true, prompt: 'Kolejność działań', hint: 'Mnożenie liczymy PRZED dodawaniem.', explain: `Najpierw ${b} × ${c} = ${b * c}, potem ${a} + ${b * c} = ${a + b * c}.` });
      return fin((a + b) * c, 0, 150, { big: `(${a} + ${b}) × ${c} = ?`, bigIsText: true, prompt: 'Kolejność działań', hint: 'Nawias liczymy jako pierwszy.', explain: `Najpierw nawias: ${a} + ${b} = ${a + b}, potem ${a + b} × ${c} = ${(a + b) * c}.` });
    }
    case 'seq': {
      const start = randInt(rng, 2, 9);
      const step = randInt(rng, 2, 9);
      const geo = rng() < 0.4;
      const seq = geo ? [start, start * 2, start * 4, start * 8] : [start, start + step, start + 2 * step, start + 3 * step];
      const next = geo ? start * 16 : start + 4 * step;
      return fin(next, 0, 400, { big: `${seq.join(', ')}, ?`, bigIsText: true, prompt: 'Jaka liczba będzie następna?', hint: geo ? 'Zobacz, ile razy rośnie każda liczba.' : 'Sprawdź, o ile rośnie każda liczba.', explain: geo ? `Każda liczba jest 2 razy większa. Następna: ${seq[3]} × 2 = ${next}.` : `Każda liczba rośnie o ${step}. Następna: ${seq[3]} + ${step} = ${next}.` });
    }
    case 'puzzle': {
      const n = randInt(rng, 4, 15);
      const m = randInt(rng, 2, 5);
      return fin(n * m + 7, 0, 150, { big: '🧩', prompt: `Zagadka: myślę o liczbie ${n}. Mnożę ją przez ${m}, a potem dodaję 7. Jaki jest wynik?`, hint: `Krok 1: ${n} × ${m}. Krok 2: dodaj 7.`, explain: `${n} × ${m} = ${n * m}, a ${n * m} + 7 = ${n * m + 7}.` });
    }
    default: {
      // multi: zadanie wieloetapowe
      const price = randInt(rng, 6, 25);
      const n = randInt(rng, 3, 9);
      const pay = Math.ceil((price * n + 20) / 50) * 50;
      return fin(pay - price * n, 0, 300, { big: '🛒', prompt: `Kuba kupuje ${n} ${plural(n, STICKERS)} po ${price} zł. Płaci ${pay} zł. Ile dostanie reszty?`, hint: `Krok 1: ${n} × ${price}. Krok 2: ${pay} − wynik z kroku 1.`, explain: `${n} × ${price} = ${n * price} zł. Reszta: ${pay} − ${n * price} = ${pay - n * price} zł.` }, [-10, 10, -5, 5, -1, 1]);
    }
  }
};

// ====================================================================== JĘZYKI
const langName = (l: 'en' | 'es') => (l === 'en' ? 'angielsku' : 'hiszpańsku');
const tr = (w: Word, l: 'en' | 'es') => w[l];
const article = (w: Word, l: 'en' | 'es') => (l === 'es' && w.g ? `${w.g === 'f' ? 'la' : 'el'} ${w.es}` : w[l]);

function vocabGen(lang: 'en' | 'es'): Generator {
  const name = langName(lang);
  return (rng, level, index) => {
    // pula słówek zależna od poziomu i języka
    let pool = vocabFor(level);
    if (lang === 'es' && level === 0) pool = pool.filter((w) => w.tier === 0 && (w.cat === 'numbers' || w.cat === 'colors' || w.cat === 'animals' || w.cat === 'things'));
    if (lang === 'es' && level === 1) pool = pool.filter((w) => ['colors', 'food', 'animals', 'numbers', 'family'].includes(w.cat));
    const w: Word = pick(rng, pool);
    const others = shuffle(rng, pool.filter((x) => x[lang] !== w[lang]));
    const sp = (word: Word) => ({ text: tr(word, lang), lang, sentence: sentenceFor(word, lang) }) as Question['speak'];

    // typy zadań dla poziomu
    const kindsEn = [['pic2word', 'listen', 'pl2word', 'pic2word', 'listen'], ['pic2word', 'word2pl', 'command', 'listen', 'sentence', 'command', 'phrase'], ['build', 'listenSentence', 'cloze', 'build', 'cloze', 'listenSentence'], ['dialog', 'story', 'situation', 'story', 'dialog', 'listenSentence', 'cloze']];
    const kindsEs = [['pic2word', 'listen', 'pl2word', 'listen', 'pic2word'], ['pic2word', 'phrase', 'word2pl', 'listen', 'phrase', 'pl2word'], ['sentence', 'build', 'cloze', 'listenSentence', 'build', 'sentence'], ['situation', 'dialog', 'story', 'situation', 'listenSentence', 'dialog']];
    const kinds = (lang === 'en' ? kindsEn : kindsEs)[level];
    const kind = kinds[(index + randInt(rng, 0, kinds.length - 1)) % kinds.length];
    const hintFirst = `Podpowiedź: zaczyna się na „${w[lang][0].toUpperCase()}”.`;

    switch (kind) {
      case 'listen':
        return finish(rng, w.emoji, others.slice(0, 3).map((o) => o.emoji), { big: '🔊', prompt: `Posłuchaj i wybierz obrazek (po ${name})`, speak: { ...sp(w)!, auto: true }, emojiOptions: true, textAlt: { prompt: `Przeczytaj i wybierz obrazek (po ${name})`, hint: 'Przeczytaj słowo jeszcze raz, literka po literce.' }, hint: `Posłuchaj jeszcze raz – kliknij 🐢, jeśli mówię za szybko.`, explain: `Słowo „${w[lang]}” znaczy po polsku „${w.pl}”.`, key: `listen:${w[lang]}` });
      case 'pl2word':
        return finish(rng, w[lang], others.slice(0, 3).map((o) => o[lang]), { big: w.pl, bigIsText: true, prompt: `Jak to będzie po ${name}?`, speak: sp(w), hint: hintFirst, explain: `„${w.pl}” po ${name} to „${article(w, lang)}”.`, key: `pl2word:${w[lang]}` });
      case 'word2pl':
        return finish(rng, w.pl, others.slice(0, 3).map((o) => o.pl), { big: w[lang], bigIsText: true, prompt: 'Co to znaczy po polsku?', speak: { ...sp(w)!, auto: true }, hint: `Spójrz na obrazek podpowiedzi: ${w.emoji}`, explain: `„${w[lang]}” znaczy po polsku „${w.pl}” ${w.emoji}.`, key: `word2pl:${w[lang]}` });
      case 'command': {
        const c = pick(rng, COMMANDS);
        const wrong = shuffle(rng, COMMANDS.filter((x) => x.en !== c.en)).slice(0, 3).map((x) => x.pl);
        return finish(rng, c.pl, wrong, { big: c.en, bigIsText: true, prompt: 'Co to znaczy? (polecenie)', speak: { text: c.en, lang: 'en', auto: true }, hint: 'Przeczytaj powoli każde słowo.', explain: `„${c.en}” to polecenie: ${c.pl}`, key: `cmd:${c.en}` });
      }
      case 'sentence': {
        const s = pick(rng, SENTENCES);
        return finish(rng, s.pl, s.wrongPl, { big: s[lang], bigIsText: true, prompt: 'Co to znaczy po polsku?', speak: { text: s[lang], lang, auto: true }, hint: 'Znajdź w zdaniu słowa, które już znasz.', explain: `„${s[lang]}” znaczy: ${s.pl}`, key: `sent:${s.en}` });
      }
      case 'phrase': {
        const ph = pick(rng, PHRASES);
        const wrong = lang === 'en' ? ph.wrongEn : ph.wrongEs;
        return finish(rng, ph[lang], wrong, { big: '💬', prompt: `Jak powiedzieć „${ph.pl}” po ${name}?`, speak: { text: ph[lang], lang }, hint: `Zwrot zaczyna się od: ${ph[lang].split(' ')[0]}`, explain: `Po ${name} „${ph.pl}” to „${ph[lang]}”.`, key: `phr:${ph.pl}` });
      }
      case 'listenSentence': {
        const s = pick(rng, SENTENCES);
        return finish(rng, s.pl, s.wrongPl, { big: '🎧', prompt: 'Posłuchaj zdania. Co ono znaczy?', speak: { text: s[lang], lang, auto: true }, textAlt: { prompt: 'Przeczytaj zdanie. Co ono znaczy?', hint: 'Znajdź w zdaniu słowa, które już znasz.' }, hint: 'Posłuchaj jeszcze raz, wolniej – kliknij 🐢.', explain: `To zdanie: „${s[lang]}” – znaczy: ${s.pl}`, key: `ls:${s.en}` });
      }
      case 'build': {
        const list = lang === 'en' ? BUILD_EN : BUILD_ES;
        const b = pick(rng, list);
        return { big: b.pl, bigIsText: true, prompt: `Ułóż zdanie po ${name}. Dotykaj słów po kolei.`, options: [], answer: 0, build: { words: shuffle(rng, b.words), target: b.words }, speak: { text: b.words.join(' '), lang }, hint: 'Zdanie zaczyna się od pierwszego słowa z dużej litery.', explain: `Poprawne zdanie: „${b.words.join(' ')}”.`, key: `build:${b.pl}` };
      }
      case 'cloze': {
        const list = lang === 'en' ? CLOZE_EN : CLOZE_ES;
        const c = pick(rng, list);
        return finish(rng, c.answer, c.wrong, { big: c.text, bigIsText: true, prompt: 'Uzupełnij brakujące słowo', hint: `Zdanie znaczy: ${c.pl}`, explain: `Poprawnie: „${c.text.replace('___', c.answer)}” (${c.pl})`, speak: { text: c.text.replace('___', c.answer), lang }, key: `cloze:${c.text}` });
      }
      case 'dialog': {
        const d = pick(rng, lang === 'en' ? DIALOGS_EN : DIALOGS_ES);
        return finish(rng, d.answer, d.wrong, { big: '💬', context: d.lines.join('\n'), prompt: d.question, hint: `Dialog: ${d.pl} Wybierz odpowiedź, która pasuje do pytania.`, explain: `Dobra odpowiedź to: „${d.answer}”.`, speak: { text: dialogSpeech(d.lines), lang }, key: `dlg:${d.question}` });
      }
      case 'story': {
        const s = pick(rng, lang === 'en' ? STORIES_EN : STORIES_ES);
        return finish(rng, s.answer, s.wrong, { big: '📖', context: s.text, prompt: s.question, hint: `O czym jest tekst? ${s.pl}`, explain: `W tekście: ${s.pl} Odpowiedź: „${s.answer}”.`, speak: { text: s.text, lang }, key: `story:${s.question}` });
      }
      case 'situation': {
        const s = lang === 'es' ? (({ pl, es, wrong }) => ({ pl, say: es, wrong }))(pick(rng, SITUATIONS_ES)) : (({ pl, en, wrong }) => ({ pl, say: en, wrong }))(pick(rng, SITUATIONS_EN));
        return finish(rng, s.say, s.wrong, { big: '🗣️', prompt: s.pl + ' Co powiesz?', speak: { text: s.say, lang }, hint: 'Pomyśl, co powiedziałbyś po polsku.', explain: `W tej sytuacji mówimy: „${s.say}”.`, key: `sit:${s.pl}` });
      }
      default:
        // pic2word
        return finish(rng, w[lang], others.slice(0, 3).map((o) => o[lang]), { big: w.emoji, prompt: `Co to jest po ${name}?`, speak: sp(w), hint: hintFirst, explain: `${w.emoji} to po polsku „${w.pl}”, a po ${name}: „${article(w, lang)}”.`, key: `pic:${w[lang]}` });
    }
  };
}

/** rejestr generatorów – klucz = pole `generator` w config/missions.ts */
export const GENERATORS: Record<string, Generator> = {
  math: mathGen,
  vocab_en: vocabGen('en'),
  vocab_es: vocabGen('es'),
  shop: shopGen,
  signs: signsGen,
};
