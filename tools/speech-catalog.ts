/**
 * Nagrania lektora – lista fraz i manifest.
 *   npm run audio:phrases   → lista wszystkich wypowiedzi gry (JSON dla tools/tts/generate.py)
 *   npm run audio:manifest  → public/audio/manifest.json z plików, które faktycznie istnieją
 */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { speechCatalog } from '../src/config/speechCatalog';
import { clipFile, speechKey, type SpeechLang } from '../src/core/speechText';

const ROOT = 'public/audio';

const ONES = 'zero jeden dwa trzy cztery pięć sześć siedem osiem dziewięć dziesięć jedenaście dwanaście trzynaście czternaście piętnaście szesnaście siedemnaście osiemnaście dziewiętnaście'.split(' ');
const TENS = ' dziesięć dwadzieścia trzydzieści czterdzieści pięćdziesiąt sześćdziesiąt siedemdziesiąt osiemdziesiąt dziewięćdziesiąt'.split(' ');
const numberPl = (n: number): string =>
  n >= 100 ? (n % 100 ? `sto ${numberPl(n % 100)}` : 'sto') : n < 20 ? ONES[n] : n % 10 ? `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}` : TENS[n / 10];
/** obce nazwy aut i warsztatu po polsku (nie „Siti” – to „ś”) */
const NAMES_PL: [string, string][] = [['City Cruiser', 'Syty Kruzer'], ['Speedy Racer', 'Spidi Rejser'], ['Kuba Garage', 'Kuba Garaż']];

/** samo „lluvia” syntezator czyta jak „luvia” – dostaje zapis wg wymowy (w zdaniach i na ekranie bez zmian) */
const SAY_ES: Record<string, string> = { lluvia: 'yuvia' };

/** polski syntezator myli liczby zapisane cyframi („90” brzmiało jak „10”) – podajemy je słownie */
const numbersPl = (text: string): string => text.replace(/zamiast 30\b/g, 'zamiast trzydziestu').replace(/\d+/g, (d) => (Number(d) < 200 ? numberPl(Number(d)) : d));

/** tekst dla syntezatora: bez cudzysłowów, „km/h” słownie, KAPITALIKI jak zwykłe słowa, kropka na końcu */
function ttsText(text: string, lang: SpeechLang): string {
  let t = (lang === 'pl' ? numbersPl(text) : text)
    .replace(/km\/h/g, 'kilometrów na godzinę')
    .replace(/[„”"]/g, '')
    .replace(/\s*\(([^)]*)\)/g, ', $1')
    .replace(/\s+–\s+/g, ', ')
    .replace(/(?<![\p{L}])[A-ZĄĆĘŁŃÓŚŹŻ]{4,}(?![\p{L}])/gu, (w) => w[0] + w.slice(1).toLocaleLowerCase('pl'));
  if (lang === 'pl') for (const [from, to] of NAMES_PL) t = t.replaceAll(from, to);
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

export const entries = speechCatalog().map((e) => ({
  lang: e.lang,
  key: speechKey(e.text),
  file: clipFile(e.text),
  text: e.text,
  say: ttsText((e.lang === 'es' && SAY_ES[e.text]) || e.text, e.lang),
  speed: e.group === 'gps' ? 1 : 0.95,
  slow: e.slow,
  group: e.group,
}));

const files = new Set<string>();
for (const e of entries) {
  const f = `${e.lang}/${e.file}`;
  if (files.has(f)) throw new Error(`Dwie frazy o tej samej nazwie pliku: ${f}`);
  files.add(f);
}

if (process.argv[2] === 'manifest') {
  const clips: Record<string, string> = {};
  const slow: Record<string, string> = {};
  const missing: string[] = [];
  for (const e of entries) {
    const k = `${e.lang}/${e.key}`;
    if (existsSync(`${ROOT}/${e.lang}/${e.file}.mp3`)) clips[k] = `${e.lang}/${e.file}`;
    else missing.push(`${e.lang}/${e.file}.mp3  ${e.text}`);
    if (!e.slow) continue;
    if (existsSync(`${ROOT}/${e.lang}/slow/${e.file}.mp3`)) slow[k] = `${e.lang}/slow/${e.file}`;
    else missing.push(`${e.lang}/slow/${e.file}.mp3  ${e.text}`);
  }
  writeFileSync(`${ROOT}/manifest.json`, JSON.stringify({ version: 2, clips, slow }) + '\n');
  // pliki, których gra już nie używa (np. po zmianie słówek)
  const used = new Set([...Object.values(clips), ...Object.values(slow)].map((p) => `${p}.mp3`));
  const unused: string[] = [];
  for (const lang of ['en', 'es', 'pl'] as SpeechLang[])
    for (const dir of [lang, `${lang}/slow`]) {
      if (!existsSync(`${ROOT}/${dir}`)) continue;
      for (const f of readdirSync(`${ROOT}/${dir}`)) if (f.endsWith('.mp3') && !used.has(`${dir}/${f}`)) unused.push(`${dir}/${f}`);
    }
  console.log(`Manifest: ${Object.keys(clips).length} nagrań, ${Object.keys(slow).length} wolnych; brakuje ${missing.length}, nieużywanych plików ${unused.length}.`);
  for (const m of missing.slice(0, 20)) console.log('  brak', m);
  for (const u of unused.slice(0, 20)) console.log('  nieużywany', u);
  if (missing.length) process.exitCode = 1;
} else console.log(JSON.stringify(entries));
