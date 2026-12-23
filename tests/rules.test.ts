/**
 * Zasady 0.4.3: nagrody zależne od skuteczności, odblokowywanie poziomów, zapisy z 0.4.2, limity dzienne,
 * oraz symulacja gracza klikającego losowo i gracza odpowiadającego poprawnie.
 */
import { getLevel, LEVELS } from '../src/config/difficulty';
import { MISSIONS, WORKSHOP_TASK } from '../src/config/missions';
import { makeRng } from '../src/core/rng';
import { defaultSave, upgrade, type SaveSystem } from '../src/core/save';
import { buildOk, inputOk } from '../src/missions/answers';
import { chips, orders } from '../src/missions/language';
import { MissionManager } from '../src/missions/missionManager';
import {
  activityDayFactor,
  countsFor,
  effectiveLevel,
  grandfather,
  isPass,
  knowledgeFactor,
  learnPassed,
  lessonCoins,
  STREET_CAP,
  streetGain,
  unlockedIndex,
} from '../src/missions/rules';

let fails = 0;
const ok = (cond: boolean, m: string) => {
  if (!cond) {
    fails++;
    console.log('FAIL', m);
  }
};
const eq = (got: unknown, want: unknown, m: string) => ok(JSON.stringify(got) === JSON.stringify(want), `${m}: ${JSON.stringify(got)} (ma być ${JSON.stringify(want)})`);

// ---------- progi nagród z wymagania
const coins = (base: number) => Array.from({ length: 11 }, (_, k) => lessonCoins(base, k, 10));
eq(coins(50), [0, 0, 0, 0, 0, 10, 10, 25, 25, 43, 60], 'łatwy 50');
eq(coins(350), [0, 0, 0, 0, 0, 70, 70, 175, 175, 298, 420], 'mistrz 350');
eq([lessonCoins(100, 4, 10), lessonCoins(100, 5, 10), lessonCoins(100, 7, 10), lessonCoins(100, 9, 10), lessonCoins(100, 10, 10)], [0, 20, 50, 85, 120], 'dokładnie 50/70/90/100%');
eq([lessonCoins(100, 2, 4), lessonCoins(100, 0, 0)], [20, 0], 'inna liczba pytań i brak pytań');

// ---------- zaliczanie i odblokowywanie
ok(isPass(0, 7, 10) && !isPass(0, 6, 10), 'łatwy → średni: 7 z 10');
ok(isPass(1, 7, 10) && !isPass(1, 6, 10), 'średni → trudny: 7 z 10');
ok(isPass(2, 8, 10) && !isPass(2, 7, 10), 'trudny → mistrz: 8 z 10');
ok(!isPass(3, 10, 10) && !isPass(0, 3, 3), 'mistrz i krótkie zadanie nie otwierają poziomów');
eq(unlockedIndex({}, 'math'), 0, 'na początku tylko łatwy');
eq(unlockedIndex({ 'math:easy': 1 }, 'math'), 0, 'jedna lekcja to za mało');
eq(unlockedIndex({ 'math:easy': 2 }, 'math'), 1, 'dwie lekcje otwierają średni');
eq(unlockedIndex({ 'math:easy': 2 }, 'english'), 0, 'każdy przedmiot osobno');
eq(unlockedIndex({ 'math:medium': 9, 'math:hard': 9 }, 'math'), 0, 'poziomy po kolei');
eq(unlockedIndex({ 'math:easy': 2, 'math:medium': 2, 'math:hard': 2 }, 'math'), 3, 'mistrz');
eq(effectiveLevel({ levels: { math: 'master', english: 'easy', spanish: 'easy' }, passes: { 'math:easy': 2 } }, 'math'), 'medium', 'wybór wyższy niż otwarty jest przycinany');

// ---------- zapisy z 0.4.2
eq(grandfather({ 'math:master': { answers: 60, correct: 14 } }), {}, 'losowe klikanie nie odblokowuje (14/60)');
eq(grandfather({ 'english:hard': { answers: 30, correct: 24 } }), { 'english:easy': 2, 'english:medium': 2, 'english:hard': 2 }, 'trudny opanowany w 0.4.2 → mistrz otwarty');
{
  const old = defaultSave() as unknown as Record<string, unknown>;
  delete old.passes;
  delete old.learnPaid;
  delete old.tasksDay;
  Object.assign(old, { money: 1234, unlockedCars: ['mini', 'racer', 'icevan'], xp: 90 });
  old.levels = { math: 'master', english: 'medium', spanish: 'hard' };
  old.levelStats = { 'math:master': { answers: 80, correct: 20, missions: 9 }, 'english:medium': { answers: 40, correct: 30, missions: 6 } };
  const s = upgrade(old)!;
  eq([s.money, s.xp, s.unlockedCars], [1234, 90, ['mini', 'racer', 'icevan']], 'monety, doświadczenie i auta bez zmian');
  eq([s.levels.math, s.levels.english, s.levels.spanish], ['easy', 'medium', 'easy'], 'poziom tylko z dowodem umiejętności');
  eq([s.learnPaid, s.tasksDay.count], [[], {}], 'nowe pola puste');
  const again = upgrade(JSON.parse(JSON.stringify(s)))!;
  eq(again.passes, s.passes, 'drugie wczytanie nic nie zmienia');
  // zapis po ręcznej zmianie poziomu w pliku nie omija blokady
  again.levels.math = 'master';
  eq(upgrade(JSON.parse(JSON.stringify(again)))!.levels.math, 'easy', 'blokada działa także po zmianie zapisu');
}

// ---------- układanie i klawiatura liczbowa
ok(buildOk({ words: ['today', 'sunny', 'It', 'is'], target: ['It', 'is', 'sunny', 'today'], alts: [['Today', 'it', 'is', 'sunny']] }, ['today', 'It', 'is', 'sunny']), 'inna poprawna kolejność');
ok(!buildOk({ words: ['It', 'is'], target: ['It', 'is'] }, ['is', 'It']), 'zła kolejność');
eq(chips("I'm fine, thank you."), ["I'm", 'fine', 'thank', 'you'], 'słowa bez znaków');
ok(orders('Sit down, please.').some((o) => o.join(' ') === 'please Sit down'), '„please” także na początku');
ok(inputOk({ options: ['4,50 zł', '5 zł'], answer: 0 } as never, '4,5') && !inputOk({ options: ['12'], answer: 0 } as never, '21'), 'wpisana liczba i kwota');

// ---------- limity dzienne
eq([activityDayFactor(0), activityDayFactor(1), activityDayFactor(2), activityDayFactor(7)], [1, 0.5, 0, 0], 'to samo zadanie jednego dnia');
eq([knowledgeFactor(0, 2), knowledgeFactor(1, 2), knowledgeFactor(2, 2)], [0.4, 0.7, 1], 'zadania z pytaniami');
ok(learnPassed(4, 6) && !learnPassed(3, 6), 'sprawdzian po nauce od 4 z 6');
{
  const d = { tasksDay: { day: 'wczoraj', count: { street: 100 } } };
  const c = countsFor(d, 'dzisiaj');
  eq([c.street ?? 0, d.tasksDay.day], [0, 'dzisiaj'], 'nowy dzień zeruje liczniki');
  let got = 0;
  for (let i = 0; i < 483; i++) got += streetGain(1, got);
  eq([got, streetGain(5, 98), streetGain(5, 100)], [STREET_CAP, 2, 0], 'monety z ulicy najwyżej do limitu');
}

// ---------- symulacja graczy na prawdziwym menedżerze misji
const fakeSave = () => ({ data: defaultSave(), markDirty() {}, save: () => true }) as unknown as SaveSystem;
const events = { emit() {} } as never;
const rng = makeRng(99);
const subjects = MISSIONS.filter((m) => ['math', 'english', 'spanish', 'shop'].includes(m.id));

/** gracz klikający na chybił trafił: dobrze od razu tylko przypadkiem (układanki i wpisywanie praktycznie nigdy) */
function playRandom(m: MissionManager, def: (typeof MISSIONS)[number]) {
  const s = m.start(def);
  while (m.current()) {
    const q = s.questions[s.index];
    const lucky = !q.build && !q.input && rng() < 1 / q.options.length;
    if (!lucky) m.submit(false);
    m.submit(true);
  }
  return m.finish();
}
for (const def of subjects) {
  const save = fakeSave();
  const m = new MissionManager(save, events);
  let got = 0;
  let unlocked = 0;
  const N = 100;
  for (let i = 0; i < N; i++) {
    const r = playRandom(m, def);
    got += r.reward;
    if (r.unlocked) unlocked++;
  }
  // najwyżej 5% nagrody bazowej średnio (w matematyce są też pytania z 3 odpowiedziami)
  ok(got <= N * getLevel('easy').base * 0.05, `${def.id}: losowe klikanie zarabia średnio ${(got / N).toFixed(2)} 🪙 na lekcję łatwą`);
  ok(unlocked === 0, `${def.id}: losowe klikanie odblokowało poziom`);
  console.log(`losowo · ${def.id}: średnio ${(got / N).toFixed(2)} 🪙 z lekcji (${N} lekcji), poziom: ${m.level(def)}`);
}
// losowo na mistrzu (gdyby był otwarty, np. po grze uczciwej): praktycznie nic
for (const def of subjects) {
  const save = fakeSave();
  for (const l of ['easy', 'medium', 'hard']) save.data.passes[`${def.subject}:${l}`] = 2;
  save.data.levels[def.subject] = 'master';
  const m = new MissionManager(save, events);
  let got = 0;
  for (let i = 0; i < 100; i++) got += playRandom(m, def).reward;
  ok(got === 0, `${def.id}: losowo na mistrzu ${got} 🪙`);
}

/** gracz odpowiadający poprawnie: po 2 zaliczonych lekcjach kolejny poziom, pełna nagroda i premia */
for (const def of subjects) {
  const save = fakeSave();
  const m = new MissionManager(save, events);
  const got: number[] = [];
  for (let level = 0; level < 4; level++) {
    ok(m.setLevel(def, LEVELS[level].id), `${def.id}: poziom ${level} otwarty po zaliczeniu poprzednich`);
    if (level < 3) ok(!m.setLevel(def, LEVELS[level + 1].id), `${def.id}: następny poziom jeszcze zamknięty`);
    for (let n = 0; n < 2; n++) {
      const s = m.start(def);
      ok(s.questions.length === 10, `${def.id}: lekcja ma 10 pytań`);
      while (m.current()) m.submit(true);
      const r = m.finish();
      ok(r.reward === Math.round(getLevel(LEVELS[level].id).base * 1.2), `${def.id} L${level}: komplet od razu = ${r.reward}`);
      got.push(r.reward);
    }
  }
  console.log(`poprawnie · ${def.id}: nagrody za 8 lekcji ${got.join(', ')} → razem ${got.reduce((a, b) => a + b, 0)} 🪙`);
}

// warsztat: bez monet i bez odblokowywania
{
  const save = fakeSave();
  const m = new MissionManager(save, events);
  m.start(WORKSHOP_TASK);
  while (m.current()) m.submit(true);
  const r = m.finish();
  eq([r.reward, r.total, Object.keys(save.data.passes).length], [0, 3, 0], 'zadanie w warsztacie');
}

console.log(fails ? `BŁĘDY: ${fails}` : 'OK – nagrody, odblokowywanie i limity działają');
process.exit(fails ? 1 : 0);
