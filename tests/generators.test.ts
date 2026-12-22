// Test generatorów zadań: poprawność odpowiedzi, brak duplikatów opcji, liczba słówek, powtórzenia.
import { VOCAB } from '../src/config/vocab';
import { makeRng } from '../src/core/rng';
import { GENERATORS, type Question } from '../src/missions/generators';
import { plural, zl } from '../src/missions/townGenerators';

let fails = 0;
const fail = (m: string) => {
  fails++;
  if (fails < 25) console.log('FAIL', m);
};

const en = new Set(VOCAB.map((w) => w.en)).size;
const es = new Set(VOCAB.map((w) => w.es)).size;
console.log(`Słówka: EN ${en}, ES ${es}`);
const LIZAK: [string, string, string] = ['lizak', 'lizaki', 'lizaków'];
for (const [n, w] of [[1, 'lizak'], [2, 'lizaki'], [4, 'lizaki'], [5, 'lizaków'], [12, 'lizaków'], [22, 'lizaki'], [25, 'lizaków']] as const) if (plural(n, LIZAK) !== w) fail(`liczba mnoga ${n} → ${plural(n, LIZAK)}`);
if (zl(450) !== '4,50 zł' || zl(1200) !== '12 zł' || zl(5) !== '0,05 zł') fail(`kwoty: ${zl(450)} ${zl(1200)} ${zl(5)}`);
if (en < 100 || es < 100) fail('za mało słówek');

function evalMath(big: string): number | null {
  const t = big.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  const m = /^([\d+\-*/() ]+)=\s*\?$/.exec(t);
  if (!m) return null;
  // eslint-disable-next-line no-new-func
  return Function(`"use strict";return (${m[1]})`)() as number;
}

/** poprawna odpowiedź zakupów policzona z klucza pytania */
function shopAnswer(key: string): string | null {
  const [kind, ...r] = key.split(':');
  const n = (i: number) => Number(r[i]);
  switch (kind) {
    case 'change': return zl((n(2) - n(1)) * 100);
    case 'sum': return zl((n(1) + n(3)) * 100);
    case 'sum3': return zl((n(0) + n(1) + n(2)) * 100);
    case 'multi': return zl(n(0) * n(1) * 100);
    case 'howmany': return String(Math.floor(n(0) / n(1)));
    case 'grosze+': return zl(n(0) + n(1));
    case 'grosze-': return zl(2000 - n(0) - n(1));
    case 'gratis': return zl(n(1) * 2 * n(0) * 100);
    case 'half': return zl((n(0) / 2) * n(1) * 100);
    default: return null;
  }
}

const rng = makeRng(12345);
const stats: Record<string, number> = {};
for (const gname of Object.keys(GENERATORS)) {
  for (let level = 0; level < 4; level++) {
    const keys = new Map<string, number>();
    for (let i = 0; i < 300; i++) {
      const q: Question = GENERATORS[gname](rng, level, i % 6);
      const tag = `${gname}/L${level}`;
      stats[tag] = (stats[tag] ?? 0) + 1;
      if (q.build) {
        const sorted = [...q.build.words].sort().join('|');
        if (sorted !== [...q.build.target].sort().join('|')) fail(`${tag} build niespójne`);
        continue;
      }
      if (q.options.length < 2) fail(`${tag} za mało opcji: ${q.big}`);
      if (new Set(q.options).size !== q.options.length) fail(`${tag} duplikaty opcji: ${q.big} ${q.options}`);
      if (q.answer < 0 || q.answer >= q.options.length) fail(`${tag} zły indeks odpowiedzi: ${q.big}`);
      if (!q.hint) fail(`${tag} brak podpowiedzi: ${q.big}`);
      if (!q.explain) fail(`${tag} brak wyjaśnienia: ${q.big}`);
      if (gname === 'math') {
        const v = evalMath(q.big);
        if (v !== null && String(v) !== q.options[q.answer]) fail(`${tag} zły wynik ${q.big} → ${q.options[q.answer]} (powinno ${v})`);
        for (const o of q.options) if (/^-/.test(o)) fail(`${tag} ujemna opcja ${q.big}`);
      }
      if (gname === 'shop') {
        const got = q.options[q.answer];
        const want = shopAnswer(q.key ?? '');
        if (want !== null && got !== want) fail(`${tag} zły wynik zakupów ${q.key} → ${got} (powinno ${want})`);
        for (const o of q.options) if (/^-/.test(o)) fail(`${tag} ujemna kwota ${q.key}`);
        // reszta nie może być większa niż to, czym płacimy; cztery odpowiedzi do wyboru
        const paid = q.key?.startsWith('change:') ? Number(q.key.split(':')[3]) : 0;
        if (paid && q.options.some((o) => Number.parseFloat(o.replace(',', '.')) >= paid)) fail(`${tag} reszta ≥ wpłaty ${q.key}: ${q.options}`);
        if (q.options.length !== 4 && !q.key?.startsWith('cheaper:')) fail(`${tag} mniej niż 4 odpowiedzi ${q.key}: ${q.options}`);
      }
      if (q.optionSigns && q.optionSigns.length !== q.options.length) fail(`${tag} liczba znaków ≠ liczba odpowiedzi: ${q.key}`);
      keys.set(q.key ?? q.big + q.prompt, 1);
    }
    console.log(`${gname} L${level}: ${keys.size} różnych pytań na 300`);
    if (keys.size < 12) fail(`${gname} L${level} za mało różnorodności`);
  }
}
console.log(fails ? `BŁĘDY: ${fails}` : 'OK – wszystkie testy generatorów przeszły');
process.exit(fails ? 1 : 0);
