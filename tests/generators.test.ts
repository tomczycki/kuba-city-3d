// Test generatorów zadań: poprawność odpowiedzi, brak duplikatów opcji, liczba słówek, powtórzenia.
import { VOCAB } from '../src/config/vocab';
import { makeRng } from '../src/core/rng';
import { GENERATORS, type Question } from '../src/missions/generators';

let fails = 0;
const fail = (m: string) => {
  fails++;
  if (fails < 25) console.log('FAIL', m);
};

const en = new Set(VOCAB.map((w) => w.en)).size;
const es = new Set(VOCAB.map((w) => w.es)).size;
console.log(`Słówka: EN ${en}, ES ${es}`);
if (en < 100 || es < 100) fail('za mało słówek');

function evalMath(big: string): number | null {
  const t = big.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  const m = /^([\d+\-*/() ]+)=\s*\?$/.exec(t);
  if (!m) return null;
  // eslint-disable-next-line no-new-func
  return Function(`"use strict";return (${m[1]})`)() as number;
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
      keys.set(q.key ?? q.big + q.prompt, 1);
    }
    console.log(`${gname} L${level}: ${keys.size} różnych pytań na 300`);
    if (keys.size < 12) fail(`${gname} L${level} za mało różnorodności`);
  }
}
console.log(fails ? `BŁĘDY: ${fails}` : 'OK – wszystkie testy generatorów przeszły');
process.exit(fails ? 1 : 0);
