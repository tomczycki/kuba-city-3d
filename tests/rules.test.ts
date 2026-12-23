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
  isMastered,
  isPass,
  knowledgeFactor,
  learnPassed,
  lessonCoins,
  materialKey,
  materialShare,
  noteMastery,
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
ok(!isPass(3, 10, 10), 'mistrz nie ma czego otwierać');
// progi są procentowe – niezależnie od liczby pytań w lekcji
ok(isPass(0, 5, 7) && !isPass(0, 4, 6), '70% także przy 6–7 pytaniach');
ok(isPass(2, 4, 5) && !isPass(2, 7, 9) && isPass(2, 16, 20) && !isPass(2, 15, 20), '80% przy 5, 9 i 20 pytaniach');
ok(isPass(1, 3, 3) && isPass(1, 14, 20) && !isPass(1, 13, 20) && !isPass(0, 0, 0), 'krótka i długa lekcja, brak pytań');
for (let n = 1; n <= 30; n++)
  for (let k = 0; k <= n; k++) {
    ok(isPass(0, k, n) === k / n >= 0.7 - 1e-9 && isPass(2, k, n) === k / n >= 0.8 - 1e-9, `próg procentowy ${k}/${n}`);
  }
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

// ---------- opanowany materiał: połowa nagrody, nowe i trudne w całości
{
  eq([lessonCoins(100, 10, 10, 0.5), lessonCoins(100, 7, 10, 0.75), lessonCoins(100, 4, 10, 0.5)], [60, 38, 0], 'udział materiału w nagrodzie');
  eq(
    [materialKey(0, 'math', { key: 'add:2 + 3 = ?', big: '' }), materialKey(2, 'shop', { key: 'half:600:3:x', big: '' }), materialKey(1, 'signs', { key: 'name:stop', big: '' }), materialKey(3, 'vocab_es', { item: 'es:w:tres', key: 'spell:3:tres', big: '' })],
    ['0:math:add', '2:shop:half', '1:signs:name:stop', '3:es:w:tres'],
    'typ zadania, konkretny znak albo słówko – osobno na każdym poziomie',
  );
  const m: Record<string, number> = {};
  const lesson = (clean: boolean, passed = true) => noteMastery(m, new Map([['a', clean]]), passed);
  eq([materialShare(m, ['a', 'b']), isMastered(m, 'a')], [1, false], 'nowy materiał płaci w całości');
  lesson(true);
  eq(isMastered(m, 'a'), false, 'jedna udana lekcja to jeszcze nie opanowanie');
  lesson(true);
  lesson(true);
  eq([isMastered(m, 'a'), m.a, materialShare(m, ['a']), materialShare(m, ['a', 'b'])], [true, 2, 0.5, 0.75], 'po dwóch udanych – połowa za to, co opanowane');
  lesson(false, false);
  eq([isMastered(m, 'a'), materialShare(m, ['a'])], [false, 1], 'kłopot w nieudanej lekcji – następna powtórka w całości');
  lesson(true);
  eq(isMastered(m, 'a'), true, 'po nieudanej lekcji wystarczy jedna udana powtórka (nie opłaca się psuć specjalnie)');
  lesson(false);
  eq([m.a, materialShare(m, ['a'])], [undefined, 1], 'kłopot w udanej lekcji – znów cała stawka');
  noteMastery(m, new Map([['z', false]]), false);
  eq('z' in m, false, 'błąd w nowym materiale nic nie zapisuje');
  lesson(true);
  eq(materialShare(m, ['a']), 1, 'powtórka po błędzie płaci w całości');
  lesson(true);
  eq(materialShare(m, ['a']), 0.5, 'i dopiero po dwóch udanych znów połowa');
  const s = upgrade({ ...JSON.parse(JSON.stringify(defaultSave())), mastery: { a: 2, b: 7, c: 1, d: -1, e: 'x', f: 0.5 } })!;
  eq(s.mastery, { a: 2, b: 2, c: 1 }, 'zapis opanowania jest porządkowany');
  const old = defaultSave() as unknown as Record<string, unknown>;
  delete old.mastery;
  eq(upgrade(old)!.mastery, {}, 'zapis bez opanowania (0.4.2) – zaczyna od zera, nic nie ginie');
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

// powtarzanie opanowanego materiału płaci połowę; błąd (przy wyniku od 50%) przywraca całą stawkę dla tego materiału
for (const def of MISSIONS.filter((d) => d.subject !== 'road' || d.generator === 'signs')) {
  const save = fakeSave();
  const m = new MissionManager(save, events);
  const got: number[] = [];
  const perfect = () => {
    m.start(def);
    while (m.current()) m.submit(true);
    return m.finish();
  };
  for (let n = 0; n < 60; n++) got.push(perfect().reward);
  const full = Math.round(getLevel('easy').base * 1.2);
  ok(got[0] === full && got[1] === full, `${def.id}: pierwsze lekcje w całości (${got[0]}, ${got[1]})`);
  ok(got.every((c) => c >= full / 2 && c <= full), `${def.id}: między połową a całością`);
  ok(!def.generator.startsWith('vocab') ? got[59] === full / 2 : got[59] < full, `${def.id}: po wielu powtórkach mniej (${got[59]})`);
  console.log(`powtórki · ${def.id}: ${[0, 1, 2, 3, 5, 9, 19, 59].map((i) => got[i]).join(', ')} 🪙 (lekcja 1, 2, 3, 4, 6, 10, 20, 60)`);
  // jeden błąd w opanowanym materiale: następne pytania z niego znów płacą w całości
  if (!def.generator.startsWith('vocab')) {
    const s = m.start(def);
    const wrongKey = materialKey(0, def.generator, s.questions[0]);
    m.submit(false);
    while (m.current()) m.submit(true);
    const r = m.finish();
    eq([r.firstTry, isMastered(save.data.mastery, wrongKey)], [9, false], `${def.id}: błąd – materiał znów do nauki`);
    const same = m.start(def).questions.filter((q) => materialKey(0, def.generator, q) === wrongKey).length;
    while (m.current()) m.submit(true);
    const next = m.finish();
    eq(next.reward, Math.round((getLevel('easy').base * 1.2 * (1 - (0.5 * (10 - same)) / 10))), `${def.id}: ${same} pytań z trudnego materiału w całości (${next.reward})`);
  }
}

// sprawdzian po nauce: błąd też oznacza kłopot; poprawne odpowiedzi w nim nie „opanowują” materiału
{
  const def = MISSIONS.find((d) => d.id === 'english')!;
  const save = fakeSave();
  const m = new MissionManager(save, events);
  const ids = m.learningCards(def).map((c) => c.id);
  m.startLearnTest(def, ids);
  while (m.current()) m.submit(true);
  m.finish();
  eq(Object.keys(save.data.mastery).length, 0, 'sam sprawdzian z kart nie zmniejsza nagród w lekcjach');
  for (const id of ids) save.data.mastery[`0:${id}`] = 2;
  const s = m.startLearnTest(def, ids);
  const bad = s.questions[0].item!;
  m.submit(false);
  while (m.current()) m.submit(true);
  m.finish();
  eq([isMastered(save.data.mastery, `0:${bad}`), ids.filter((id) => isMastered(save.data.mastery, `0:${id}`)).length], [false, ids.length - 1], 'błąd w sprawdzianie z kart – to słówko znów w całości');
}

// warsztat: bez monet i bez odblokowywania
{
  const save = fakeSave();
  const m = new MissionManager(save, events);
  m.start(WORKSHOP_TASK);
  while (m.current()) m.submit(true);
  const r = m.finish();
  eq([r.reward, r.total, Object.keys(save.data.passes).length, Object.keys(save.data.mastery).length], [0, 3, 0, 0], 'zadanie w warsztacie');
}

console.log(fails ? `BŁĘDY: ${fails}` : 'OK – nagrody, odblokowywanie i limity działają');
process.exit(fails ? 1 : 0);
