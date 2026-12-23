/**
 * Nauka i sprawdzian (0.4.2): lektor nie zdradza odpowiedzi, angielski i hiszpański działają tak samo,
 * kłopotliwe słówka wracają w następnych lekcjach, postępy są osobne, za błędy nie ma kar.
 */
import { COMMANDS } from '../src/config/lessons';
import { MISSIONS } from '../src/config/missions';
import { makeRng } from '../src/core/rng';
import { defaultSave, upgrade, type SaveSystem } from '../src/core/save';
import { GENERATORS, type Question } from '../src/missions/generators';
import { itemById, itemsFor, KINDS, learningCards, reviewQuestion, type Lang2 } from '../src/missions/language';
import { cleanStats, learningPick, learnSummary, noteAnswer, noteLearned, reviewQueue, type LearnStats } from '../src/missions/learning';
import { MissionManager } from '../src/missions/missionManager';

let fails = 0;
const shown = new Set<string>();
const fail = (m: string) => {
  fails++;
  if (shown.size < 25 && !shown.has(m)) console.log('FAIL', m);
  shown.add(m);
};
const ok = (cond: boolean, m: string) => {
  if (!cond) fail(m);
};
const LANGS: Lang2[] = ['en', 'es'];
const prefix = (q: Question) => q.key!.split(':')[0];
/** odpowiedź w nauczanym języku – lektor nie może jej powiedzieć przed odpowiedzią ani podpowiedzieć w całości */
const PRODUCTION = ['pic', 'pl2word', 'phr', 'cloze', 'sit', 'build', 'spell', 'tr'];
/** to, o czym jest pytanie, jest w nauczanym języku – można słuchać przed odpowiedzią */
const RECOGNITION = ['listen', 'word2pl', 'cmd', 'sent', 'ls', 'dict'];
const PREFIX: Record<string, string> = { pic2word: 'pic', command: 'cmd', phrase: 'phr', sentence: 'sent', listenSentence: 'ls', listenBuild: 'dict', dictation: 'dict', translate: 'tr', situation: 'sit', dialog: 'chat' };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasWhole = (text: string, part: string) => new RegExp(`(^|[^\\p{L}])${esc(part)}($|[^\\p{L}])`, 'iu').test(text);

function checkQuestion(lang: Lang2, q: Question): void {
  const kind = prefix(q);
  const tag = `${lang}/${q.key}`;
  const answer = q.build ? q.build.answer ?? q.build.target.join(' ') : q.options[q.answer];
  ok(!!q.after?.text && q.after.lang === lang, `${tag}: brak wymowy po odpowiedzi`);
  ok(!!q.item && !!itemById(lang, q.item!), `${tag}: brak rzeczy do powtórek (${q.item})`);
  ok(!!q.hint && !!q.explain, `${tag}: brak podpowiedzi lub wyjaśnienia`);
  if (PRODUCTION.includes(kind)) {
    ok(!q.speak, `${tag}: lektor przed odpowiedzią czytałby odpowiedź („${q.speak?.text}”)`);
    ok(!hasWhole(q.hint!, answer), `${tag}: podpowiedź zawiera całą odpowiedź (${q.hint})`);
    if (q.build) ok(q.build.words.join(' ') !== answer && q.build.target.join(' ') !== q.build.words.slice(0, q.build.target.length).join(' '), `${tag}: słowa od razu w dobrej kolejności`);
  } else if (RECOGNITION.includes(kind)) {
    ok(q.speak?.text === q.after!.text && q.speak!.auto === true, `${tag}: zadanie ze słuchu bez nagrania pytania`);
    ok(!!q.sayPl && (q.emojiOptions || q.sayPl === (kind === 'dict' ? q.after!.pl : answer)), `${tag}: brak odpowiedzi po polsku do przeczytania (${q.sayPl})`);
    if (kind === 'dict') ok(!!q.textAlt?.show && q.textAlt.show === q.after!.pl, `${tag}: bez dźwięku musi być polski tekst`);
  } else {
    ok(q.speak?.text !== answer && q.after!.text === answer, `${tag}: rozmowa/opowiadanie – zła wymowa`);
    if (kind === 'chat') ok(!hasWhole(q.speak!.text, answer) && !q.speak!.auto, `${tag}: rozmowa czyta odpowiedź`);
  }
}

// ---------- lektor i identyczna logika obu języków
const kinds: Record<string, Set<string>> = {};
const rng = makeRng(7);
for (const lang of LANGS)
  for (let level = 0; level < 4; level++) {
    const set = (kinds[`${lang}${level}`] = new Set<string>());
    for (let i = 0; i < 800; i++) {
      const q = GENERATORS[`vocab_${lang}`](rng, level, i % 10);
      set.add(prefix(q));
      checkQuestion(lang, q);
    }
  }
for (let level = 0; level < 4; level++) {
  const want = [...new Set(KINDS[level].map((k) => PREFIX[k] ?? k))].sort().join(' ');
  for (const lang of LANGS) ok([...kinds[`${lang}${level}`]].sort().join(' ') === want, `${lang} poziom ${level}: typy ${[...kinds[`${lang}${level}`]].sort().join(' ')} (mają być: ${want})`);
}
ok(COMMANDS.every((c) => c.en && c.es && c.pl), 'polecenia w obu językach');
for (const lang of LANGS) {
  const items = itemsFor(lang);
  ok(new Set(items.map((x) => x.id)).size === items.length, `${lang}: powtórzone identyfikatory`);
  for (const it of items)
    for (const level of it.levels)
      for (let i = 0; i < 4; i++) {
        const q = reviewQuestion(rng, lang, level, it.id)!;
        ok(q.item === it.id, `${lang}: powtórka pyta o coś innego (${it.id} → ${q.item})`);
        checkQuestion(lang, q);
      }
}
ok(itemsFor('en').length >= 280 && itemsFor('es').length >= 280, 'za mało rzeczy do nauki');

// ---------- poziomy naprawdę różne
for (const lang of LANGS) {
  const items = itemsFor(lang);
  const words = (l: number) => items.filter((x) => x.type === 'word' && x.levels.includes(l)).map((x) => x.id);
  ok(!words(3).some((id) => words(0).includes(id) || words(1).includes(id)) && !words(2).some((id) => words(0).includes(id)), `${lang}: na trudnym i mistrzu nie ma słówek z łatwego`);
  ok(!words(3).some((id) => /:(tres|three|one|uno)$/.test(id)), `${lang}: „tres” nie pojawia się na mistrzu`);
}

// ---------- słabość i powtórki
{
  const s: LearnStats = {};
  noteAnswer(s, 'en:w:dog', false, 1, 100);
  noteAnswer(s, 'en:w:dog', false, 2, 101);
  noteAnswer(s, 'en:w:dog', false, 3, 102);
  noteAnswer(s, 'en:w:dog', true, 2, 103);
  ok(s['en:w:dog'].w === 3 && s['en:w:dog'].n === 1, `błędy w jednym pytaniu: słabość 3 (${s['en:w:dog'].w}), pytane 1 raz`);
  noteAnswer(s, 'en:w:cat', false, 1, 50);
  ok(reviewQueue(s, ['en:w:cat', 'en:w:sun', 'en:w:dog'], 5).join() === 'en:w:dog,en:w:cat', 'najpierw najtrudniejsze, bez tych bez błędów');
  for (let i = 0; i < 3; i++) noteAnswer(s, 'en:w:dog', true, 0, 200 + i);
  ok(s['en:w:dog'].w === 0 && !reviewQueue(s, ['en:w:dog'], 5).length, 'po dobrych odpowiedziach od razu znika z powtórek');
  for (let i = 0; i < 9; i++) noteAnswer(s, 'en:w:cat', false, 1, 300);
  ok(s['en:w:cat'].w === 6, 'słabość najwyżej 6');

  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((x) => `en:w:${x}`);
  const l: LearnStats = {};
  noteLearned(l, ids[0], 10);
  noteLearned(l, ids[1], 20);
  noteAnswer(l, ids[2], false, 1, 30);
  for (let seed = 1; seed < 40; seed++) {
    const pick = learningPick(makeRng(seed), l, ids, 6);
    ok(pick.length === 6 && pick.includes(ids[2]) && !pick.includes(ids[0]) && !pick.includes(ids[1]), `nauka: trudne i nowe przed znanymi (${pick})`);
  }
  ok(JSON.stringify(learnSummary({ ...l, 'es:w:x': { w: 1, n: 1, l: 0, at: 1 } }, 'en')) === '{"seen":3,"weak":1}', 'podsumowanie tylko danego języka');
  const dirty = cleanStats({ 'en:w:a': { w: 99, n: -3, l: 'x', at: 5.7 }, 'xx:w:b': { w: 1 }, 'es:w:c': null, __proto__x: 1 });
  ok(JSON.stringify(dirty) === '{"en:w:a":{"w":6,"n":0,"l":0,"at":5}}', `porządkowanie zapisu: ${JSON.stringify(dirty)}`);
  ok(JSON.stringify(cleanStats([1, 2])) === '{}', 'tablica zamiast postępów');
  const old = defaultSave() as unknown as Record<string, unknown>;
  delete old.learn;
  ok(JSON.stringify(upgrade(old)!.learn) === '{}', 'zapis sprzed 0.4.2 dostaje puste postępy słówek');
}

// ---------- karty do nauki
for (const lang of LANGS)
  for (let level = 0; level < 4; level++) {
    const cards = learningCards(makeRng(level + 1), {}, lang, level);
    ok(cards.length === 6 && new Set(cards.map((c) => c.id)).size === 6, `${lang} L${level}: 6 różnych kart`);
    ok(cards.every((c) => c.levels.includes(level) && c.text && c.pl), `${lang} L${level}: karty z poziomu`);
    ok(cards.every((c) => !c.sentence || !!c.sentencePl), `${lang} L${level}: każde zdanie ma tłumaczenie`);
  }

// ---------- lekcje: powtórki w następnej lekcji, osobne profile, nagrody za wiedzę
const fakeSave = () => ({ data: defaultSave(), markDirty() {}, save: () => true }) as unknown as SaveSystem;
const events = { emit() {} } as never;
for (const id of ['english', 'spanish']) {
  const def = MISSIONS.find((m) => m.id === id)!;
  const lang: Lang2 = id === 'english' ? 'en' : 'es';
  const kuba = fakeSave();
  const tata = fakeSave();
  const m = new MissionManager(kuba, events);
  const run = (manager: MissionManager, wrongAt: number) => {
    const s = manager.start(def);
    const items = s.questions.map((q) => q.item!);
    ok(new Set(items).size === items.length, `${id}: w lekcji ta sama rzecz dwa razy (${items})`);
    for (let i = 0; i < s.questions.length; i++) {
      if (i === wrongAt) {
        manager.submit(false);
        manager.submit(false);
      }
      manager.submit(true);
    }
    return { items, res: manager.finish() };
  };
  const first = run(m, 0);
  const bad = first.items[0];
  ok(first.res.missed.length === 1 && first.res.missed[0].id === bad, `${id}: podsumowanie pokazuje, co przećwiczyć`);
  ok(first.res.stars === 2 && first.res.reward === 43, `${id}: 9/10 od razu = 85% nagrody (${first.res.reward})`);
  ok(kuba.data.money === 43 && kuba.data.learn[bad].w === 3, `${id}: słówko zapamiętane jako trudne`);
  for (let n = 0; n < 2; n++) {
    const next = run(m, -1);
    ok(next.items.includes(bad), `${id}: trudne słówko wraca w lekcji ${n + 2}`);
    // w drugiej lekcji nic nie jest jeszcze opanowane; później opanowane słówka liczą się za połowę
    const want = Math.round(60 * (1 - (0.5 * next.res.mastered) / 10));
    ok(next.res.reward === want && (n > 0 || next.res.mastered === 0), `${id}: komplet od razu – nowe w całości, opanowane za połowę (${next.res.reward}, opanowane ${next.res.mastered})`);
  }
  run(m, -1);
  ok(kuba.data.learn[bad].w === 0, `${id}: po trzech dobrych odpowiedziach już nie jest trudne`);
  ok(!Object.keys(tata.data.learn).length, `${id}: postępy Taty osobne (${Object.keys(tata.data.learn).length})`);
  ok(m.unlocked(def.subject) === 1 && new MissionManager(tata, events).unlocked(def.subject) === 0, `${id}: odblokowanie osobne dla profili`);
  // sprawdzian po trybie nauki: premia za nowe rzeczy tylko raz i tylko przy dobrym wyniku
  const t = new MissionManager(tata, events);
  const cards = t.learningCards(def);
  cards.forEach((c) => t.noteLearned(c.id));
  const ids = cards.map((c) => c.id);
  const test = (wrongs: number) => {
    const quiz = t.startLearnTest(def, ids);
    ok(quiz.questions.length === 6 && quiz.questions.every((q) => ids.includes(q.item!)), `${id}: sprawdzian z poznanych kart`);
    for (let i = 0; i < quiz.questions.length; i++) {
      if (i < wrongs) t.submit(false);
      t.submit(true);
    }
    return t.finish();
  };
  ok(t.learnBonus(def, ids).fresh === 6, `${id}: sześć nowych rzeczy do premii`);
  const weakTry = test(3);
  ok(weakTry.reward === 0 && !weakTry.learn!.passed, `${id}: 3/6 – bez premii`);
  const good = test(0);
  ok(good.reward === 18 && good.learn!.paid === 6, `${id}: 6/6 – premia za 6 rzeczy (${good.reward})`);
  const again = test(0);
  ok(again.reward === 0 && again.learn!.already === 6, `${id}: tej samej premii nie ma drugi raz`);
  ok(tata.data.money === 18 && !tata.data.missions[def.id], `${id}: sprawdzian po nauce to nie lekcja`);
  ok(cards.every((c) => tata.data.learn[c.id].l === 1) && t.learnSummary(def).seen === 6 && m.learnSummary(def).seen > 0, `${id}: nauka zapisana w profilu ${lang}`);
}

console.log(fails ? `BŁĘDY: ${fails}` : 'OK – nauka, sprawdzian i powtórki działają');
process.exit(fails ? 1 : 0);
