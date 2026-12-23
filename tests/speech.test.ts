/**
 * Kompletność nagrań lektora: każda wypowiedź gry (katalog, pytania z generatorów, zadania w mieście, GPS)
 * musi mieć plik MP3, żeby było ją słychać na urządzeniu bez głosów systemowych.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { collectSet, itemName, itemTask, taxiQuestion } from '../src/activities/logic';
import { deliverySay, DRIVE_FAULTS, DRIVE_FINISH, DRIVE_START, DRIVE_TURNS, driveCommandPl, EXTRA_LANDMARKS, spokenFault, TAXI_THANKS, taxiLines, treasureClue, type DriveTurn } from '../src/config/activityPhrases';
import { PLACES } from '../src/config/places';
import { gpsLabels, speechCatalog } from '../src/config/speechCatalog';
import { makeRng } from '../src/core/rng';
import { clipFile, clipKeys, speechKey, SPEECH_SAMPLES, type SpeechLang } from '../src/core/speechText';
import { GENERATORS, type Question } from '../src/missions/generators';
import { itemsFor, reviewQuestion } from '../src/missions/language';
import { RULES, SIGN_LESSONS } from '../src/missions/townGenerators';
import { GPS_SAY, gpsIntro, turnPhrase } from '../src/nav/navigation';

let fails = 0;
const fail = (m: string) => {
  fails++;
  if (fails <= 30) console.log('FAIL', m);
};

const manifest = JSON.parse(readFileSync('public/audio/manifest.json', 'utf8')) as { version: number; clips: Record<string, string>; slow: Record<string, string> };
const catalog = speechCatalog();
const files = new Set<string>();
for (const e of catalog) {
  const k = `${e.lang}/${speechKey(e.text)}`;
  const f = `${e.lang}/${clipFile(e.text)}`;
  if (files.has(f)) fail(`dwie frazy w jednym pliku ${f}`);
  files.add(f);
  if (manifest.clips[k] !== f) fail(`brak w manifeście: ${k}`);
  if (e.slow && manifest.slow[k] !== `${e.lang}/slow/${clipFile(e.text)}`) fail(`brak wolnego nagrania w manifeście: ${k}`);
}
let size = 0;
for (const p of [...Object.values(manifest.clips), ...Object.values(manifest.slow)]) {
  const file = `public/audio/${p}.mp3`;
  if (!existsSync(file)) {
    fail(`brak pliku ${file}`);
    continue;
  }
  const n = statSync(file).size;
  if (n < 1500) fail(`podejrzanie mały plik ${file}: ${n} B`);
  size += n;
}

/** wszystko, co gra może powiedzieć, musi dać się złożyć z nagrań (całość albo zdania) */
const checked = new Set<string>();
const need = (lang: SpeechLang, text: string, slow = false) => {
  const tag = `${lang}/${text}/${slow}`;
  if (checked.has(tag)) return;
  checked.add(tag);
  const keys = clipKeys(lang, text, (k) => !!manifest.clips[k]);
  if (!keys) fail(`brak nagrania (${lang}): „${text}”`);
  else if (slow && lang !== 'pl') for (const k of keys) if (!manifest.slow[k]) fail(`brak wolnego nagrania (${lang}): „${text}”`);
};

// pytania w oknie (lekcje, przepisy, znaki): przed odpowiedzią, po odpowiedzi i po drugim błędzie
const rng = makeRng(2024);
const needQuestion = (q: Question) => {
  for (const s of [q.speak, q.after]) {
    if (!s) continue;
    need(s.lang, s.text, true);
    if (s.sentence) need(s.lang, s.sentence);
  }
  if (q.sayPl) need('pl', q.sayPl);
};
for (const [name, gen] of Object.entries(GENERATORS))
  for (let level = 0; level < 4; level++)
    for (let i = 0; i < 1500; i++) {
      const q = gen(rng, level, i % 10);
      needQuestion(q);
      if (name.startsWith('vocab') && !q.after?.text) fail(`${name}: brak wymowy po odpowiedzi (${q.key})`);
    }
// każda rzecz do nauki (karty w trybie nauki i powtórki)
for (const lang of ['en', 'es'] as const)
  for (const it of itemsFor(lang)) {
    need(lang, it.text, true);
    if (it.sentence) need(lang, it.sentence);
    for (const level of it.levels) for (let i = 0; i < 4; i++) needQuestion(reviewQuestion(rng, lang, level, it.id)!);
  }
for (const level of RULES) for (const r of level) need('pl', r.a);
for (const s of Object.values(SIGN_LESSONS)) {
  need('pl', s!.means);
  need('pl', s!.todo);
}

// zadania w mieście
for (let i = 0; i < 300; i++) {
  const set = collectSet(rng);
  for (const it of set.items)
    for (const lang of ['en', 'es'] as const) {
      need(lang, itemName(it, lang));
      for (let level = 0; level < 4; level++) need(lang, itemTask(rng, it, lang, level).text);
    }
}
for (const p of PLACES)
  for (const lang of ['en', 'es'] as const) {
    for (const line of taxiLines(p, lang)) need(lang, line);
    for (let level = 0; level < 4; level++) for (let i = 0; i < 10; i++) needQuestion(taxiQuestion(rng, p, lang, level));
  }
for (const lang of ['en', 'es'] as const) need(lang, TAXI_THANKS[lang]);
for (const lang of ['en', 'es', 'pl'] as const) {
  for (const p of PLACES) need(lang, deliverySay(p, lang));
  for (const p of [...PLACES, ...EXTRA_LANDMARKS]) need(lang, treasureClue(p, lang));
}
for (const turn of Object.keys(DRIVE_TURNS) as DriveTurn[]) {
  need('en', DRIVE_TURNS[turn].en);
  need('pl', driveCommandPl(turn));
}
need('pl', DRIVE_START);
need('pl', DRIVE_FINISH);
for (const f of Object.values(DRIVE_FAULTS)) need('pl', spokenFault(f));

// GPS: powitanie z celem, także sklejone z pierwszym skrętem lub „zaparkuj i dojdź pieszo”
for (const label of gpsLabels()) {
  need('pl', gpsIntro(label));
  need('pl', `${gpsIntro(label)} ${GPS_SAY.nearStart}`);
  for (const dir of ['left', 'right', 'uturn'] as const) for (const d of [3, 17, 58, 96, 115]) need('pl', `${gpsIntro(label)} ${turnPhrase(dir, d, false)}`);
}
for (const t of Object.values(GPS_SAY)) need('pl', t);
for (const dir of ['left', 'right', 'uturn'] as const) {
  need('pl', turnPhrase(dir, 0, true));
  for (let d = 0; d <= 124; d++) need('pl', turnPhrase(dir, d, false));
}
for (const lang of ['en', 'es', 'pl'] as const) need(lang, SPEECH_SAMPLES[lang], true);

console.log(`Katalog: ${catalog.length} fraz, nagrania: ${Object.keys(manifest.clips).length} + ${Object.keys(manifest.slow).length} wolnych (${(size / 1e6).toFixed(1)} MB), sprawdzonych wypowiedzi: ${checked.size}`);
console.log(fails ? `BŁĘDY: ${fails}` : 'OK – każda wypowiedź gry ma nagranie');
process.exit(fails ? 1 : 0);
