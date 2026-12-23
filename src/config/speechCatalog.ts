/**
 * Lista wszystkich wypowiedzi lektora w grze. Na jej podstawie powstają nagrania w public/audio/
 * (tools/speech-catalog.ts) i działa test kompletności (tests/speech.test.ts).
 * Nowe zdanie wypowiadane w grze musi trafić tutaj, inaczej na urządzeniu bez głosu nie będzie go słychać.
 */
import { itemName, COLORS, THINGS, type Item } from '../activities/logic';
import { dialogSpeech, GPS_VOICE_ON, SPEECH_SAMPLES, speechKey, type SpeechLang } from '../core/speechText';
import { GPS_SAY, gpsIntro, turnPhrase } from '../nav/navigation';
import { RULES, SIGN_LESSONS, SIGN_NAME_QUESTION, SIGN_TODO_QUESTION, signPickQuestion } from '../missions/townGenerators';
import { ACTIVITIES } from './activities';
import {
  collectFrames,
  deliverySay,
  DRIVE_FAULTS,
  DRIVE_FINISH,
  DRIVE_START,
  DRIVE_TURNS,
  driveCommandPl,
  EXTRA_LANDMARKS,
  fruitRiddle,
  spokenFault,
  TAXI_THANKS,
  taxiLines,
  treasureClue,
  type DriveTurn,
} from './activityPhrases';
import { CARS } from './cars';
import { BUILD_EN, BUILD_ES, CLOZE_EN, CLOZE_ES, COMMANDS, DIALOGS_EN, DIALOGS_ES, LONG_DIALOGS_EN, LONG_DIALOGS_ES, LONG_SENTENCES, PHRASES, SENTENCES, SITUATIONS_EN, SITUATIONS_ES, STORIES_EN, STORIES_ES } from './lessons';
import { MISSIONS } from './missions';
import { PLACES } from './places';
import { RACES } from './races';
import { sentenceFor, VOCAB } from './vocab';

/** nazwy celów, które GPS czyta po polsku (game.ts, mapa, zadania) */
export function gpsLabels(): string[] {
  return [
    ...MISSIONS.map((m) => (m.place ?? m.title).toLocaleLowerCase('pl')),
    ...ACTIVITIES.map((a) => a.place.toLocaleLowerCase('pl')),
    ...CARS.map((c) => c.name),
    ...RACES.map((r) => `Wyścig: ${r.name}`),
    'warsztat',
    'KUBA GARAGE – warsztat',
    'Garaż',
    'Zadanie',
    'Cel',
    'wybrany punkt',
    'park',
    'szkoła jazdy',
    'miejsce parkingowe',
    'pasażer',
    ...PLACES.map((p) => p.pl),
    'paczka',
    ...PLACES.map((p) => `paczka: ${p.pl}`),
  ];
}

export interface SpeechEntry {
  lang: SpeechLang;
  text: string;
  /** potrzebna też wolna wersja (przycisk 🐢 w lekcji) */
  slow: boolean;
  group: 'lekcja' | 'zadanie' | 'gps' | 'ui';
}

export function speechCatalog(): SpeechEntry[] {
  const out = new Map<string, SpeechEntry>();
  const add = (lang: SpeechLang, text: string, group: SpeechEntry['group'], slow = false) => {
    const k = `${lang}/${speechKey(text)}`;
    const e = out.get(k);
    if (e) e.slow ||= slow;
    else out.set(k, { lang, text, slow, group });
  };
  const lesson = (lang: SpeechLang, text: string, slow = true) => add(lang, text, 'lekcja', slow);
  const task = (lang: SpeechLang, text: string) => add(lang, text, 'zadanie');
  const gps = (text: string) => add('pl', text, 'gps');

  // ---------- lekcje u nauczycieli (misje)
  for (const w of VOCAB) {
    lesson('en', w.en);
    lesson('es', w.es);
    lesson('en', sentenceFor(w, 'en'), false);
    lesson('es', sentenceFor(w, 'es'), false);
  }
  for (const p of PHRASES) {
    lesson('en', p.en);
    lesson('es', p.es);
  }
  for (const c of COMMANDS) {
    lesson('en', c.en);
    lesson('es', c.es);
  }
  for (const s of SENTENCES) {
    lesson('en', s.en);
    lesson('es', s.es);
  }
  for (const b of BUILD_EN) lesson('en', b.words.join(' '));
  for (const b of BUILD_ES) lesson('es', b.words.join(' '));
  for (const c of CLOZE_EN) lesson('en', c.text.replace('___', c.answer));
  for (const c of CLOZE_ES) lesson('es', c.text.replace('___', c.answer));
  // nagrania rozmów z 0.4.2 (bez pytania) zostają w grze
  for (const d of DIALOGS_EN) lesson('en', dialogSpeech(d.lines));
  for (const d of DIALOGS_ES) lesson('es', dialogSpeech(d.lines));
  // rozmowa razem z pytaniem, na które dziecko układa odpowiedź (trudny i mistrz)
  for (const d of [...DIALOGS_EN, ...LONG_DIALOGS_EN]) lesson('en', dialogSpeech([...d.lines, d.question]));
  for (const d of [...DIALOGS_ES, ...LONG_DIALOGS_ES]) lesson('es', dialogSpeech([...d.lines, d.question]));
  for (const d of LONG_DIALOGS_EN) lesson('en', d.answer);
  for (const d of LONG_DIALOGS_ES) lesson('es', d.answer);
  for (const s of LONG_SENTENCES) {
    lesson('en', s.en);
    lesson('es', s.es);
    lesson('pl', s.pl, false);
  }
  for (const s of STORIES_EN) lesson('en', s.text);
  for (const s of STORIES_ES) lesson('es', s.text);
  for (const s of SITUATIONS_EN) lesson('en', s.en);
  for (const s of SITUATIONS_ES) lesson('es', s.es);
  // poprawne odpowiedzi w rozmowach i opowiadaniach (po odpowiedzi)
  for (const d of DIALOGS_EN) lesson('en', d.answer);
  for (const d of DIALOGS_ES) lesson('es', d.answer);
  for (const s of STORIES_EN) lesson('en', s.answer);
  for (const s of STORIES_ES) lesson('es', s.answer);
  // poprawne odpowiedzi po polsku (czytane po drugim błędzie)
  for (const w of VOCAB) lesson('pl', w.pl, false);
  for (const c of COMMANDS) lesson('pl', c.pl, false);
  for (const s of SENTENCES) lesson('pl', s.pl, false);
  for (const p of PLACES) lesson('pl', p.pl, false);

  // ---------- taksówka: pytanie o cel (okno z 🐢) i komunikaty w drodze
  for (const p of PLACES) {
    for (const lang of ['en', 'es'] as const) {
      lesson(lang, p.need[lang]);
      for (const line of taxiLines(p, lang)) lesson(lang, line);
    }
  }
  for (const lang of ['en', 'es'] as const) task(lang, TAXI_THANKS[lang]);

  // ---------- zbieranie słówek
  const items: Item[] = [];
  for (const thing of THINGS) {
    if (thing.fruit) items.push({ thing });
    else for (const color of COLORS) items.push({ thing, color });
  }
  for (const lang of ['en', 'es'] as const) {
    for (const it of items) {
      const name = itemName(it, lang);
      task(lang, name);
      for (const level of [0, 1]) for (const f of collectFrames(name, lang, level)) task(lang, f);
    }
    for (const thing of THINGS) {
      const color = thing.fruit ? COLORS.find((c) => c.id === thing.color) : undefined;
      if (color) task(lang, fruitRiddle(color, lang));
    }
  }

  // ---------- paczki, skarby, szkoła jazdy
  for (const p of PLACES) for (const lang of ['en', 'es', 'pl'] as const) task(lang, deliverySay(p, lang));
  for (const p of [...PLACES, ...EXTRA_LANDMARKS]) for (const lang of ['en', 'es', 'pl'] as const) task(lang, treasureClue(p, lang));
  for (const turn of Object.keys(DRIVE_TURNS) as DriveTurn[]) {
    task('en', DRIVE_TURNS[turn].en);
    task('pl', driveCommandPl(turn));
  }
  task('pl', DRIVE_START);
  task('pl', DRIVE_FINISH);
  for (const f of Object.values(DRIVE_FAULTS)) task('pl', spokenFault(f));

  // ---------- pytania z przepisów i znaków (czyta po polsku)
  for (const level of RULES)
    for (const r of level) {
      lesson('pl', r.q, false);
      lesson('pl', r.a, false);
    }
  for (const s of Object.values(SIGN_LESSONS)) {
    lesson('pl', signPickQuestion(s!.means), false);
    lesson('pl', s!.means, false);
    lesson('pl', s!.todo, false);
  }
  lesson('pl', SIGN_TODO_QUESTION, false);
  lesson('pl', SIGN_NAME_QUESTION, false);

  // ---------- GPS
  for (const label of gpsLabels()) gps(gpsIntro(label));
  for (const t of Object.values(GPS_SAY)) gps(t);
  for (const dir of ['left', 'right', 'uturn'] as const) {
    gps(turnPhrase(dir, 0, true));
    for (let d = 10; d <= 120; d += 10) gps(turnPhrase(dir, d, false));
  }

  // ---------- ustawienia
  for (const lang of ['en', 'es', 'pl'] as const) add(lang, SPEECH_SAMPLES[lang], 'ui', true);
  add('pl', GPS_VOICE_ON, 'ui');

  return [...out.values()];
}
