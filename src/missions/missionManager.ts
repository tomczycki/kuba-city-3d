import { getLevel, LEVELS, type LevelId, type Subject } from '../config/difficulty';
import { MISSIONS, type MissionDef } from '../config/missions';
import type { Emitter, GameEvents } from '../core/events';
import { makeRng, shuffle, type RNG } from '../core/rng';
import type { SaveSystem } from '../core/save';
import { GENERATORS, type Question } from './generators';
import { itemById, itemIds, learningCards, reviewQuestion, type Lang2, type LearnItem } from './language';
import { learnSummary, noteAnswer, noteLearned, reviewQueue } from './learning';
import { effectiveLevel, isMastered, isPass, LEARN_BONUS, learnPassed, lessonCoins, lessonXp, materialKey, materialShare, noteMastery, paidKey, PASS_PERCENT, passKey, PASSES_NEEDED, tierOf, unlockedIndex } from './rules';

export interface Session {
  def: MissionDef;
  /** lekcja z nagrodą albo krótki sprawdzian z trybu nauki */
  kind: 'lesson' | 'learn';
  questions: Question[];
  index: number;
  firstTry: number;
  wrongOnThis: number;
  mistakes: number;
  level: LevelId;
  levelIndex: number;
  /** rzeczy, w których w tej lekcji był błąd */
  missed: string[];
  /** rzeczy z odpowiedzią dobrą od razu */
  clean: string[];
  /** materiał lekcji (rules.materialKey) → czy wszystkie pytania z niego poszły od razu dobrze */
  material: Map<string, boolean>;
}

export interface FinishResult {
  kind: 'lesson' | 'learn';
  stars: number;
  reward: number;
  xp: number;
  firstTry: number;
  total: number;
  level: LevelId;
  levelChange: 'up' | 'down' | null;
  newLevel: LevelId;
  /** do przećwiczenia następnym razem */
  missed: LearnItem[];
  /** zaliczanie poziomu (null: poziom już zaliczony, mistrz, warsztat albo sprawdzian po nauce) */
  pass: { passed: boolean; have: number; need: number; needCorrect: number } | null;
  /** poziom właśnie otwarty tą lekcją */
  unlocked: LevelId | null;
  /** sprawdzian po nauce: za ile rzeczy premia, ile już ją miało */
  learn: { passed: boolean; paid: number; already: number } | null;
  /** ile pytań było z opanowanego materiału i jaka część nagrody się za to należy (1 = całość) */
  mastered: number;
  share: number;
}

/** język lekcji (null: matematyka, zakupy, znaki) */
export const lessonLang = (def: MissionDef): Lang2 | null => (def.generator === 'vocab_en' ? 'en' : def.generator === 'vocab_es' ? 'es' : null);

/** Logika misji: poziomy, generowanie pytań bez powtórek, punktacja, nagrody, statystyki. UI jest w ui/dialog.ts. */
export class MissionManager {
  session: Session | null = null;
  private rng: RNG = makeRng(Date.now() & 0xffff);
  /** ostatnio zadane pytania (osobno dla przedmiotu) – ograniczają powtórki */
  private recent: Record<string, string[]> = {};

  constructor(private save: SaveSystem, private events: Emitter<GameEvents>) {}

  progress(id: string) {
    return this.save.data.missions[id] ?? { done: 0, bestStars: 0, correct: 0 };
  }

  isDone(id: string): boolean {
    return this.progress(id).done > 0;
  }

  /** pierwsza nieukończona misja (cel w HUD) */
  nextMission(): MissionDef | null {
    return [...MISSIONS].sort((a, b) => a.order - b.order).find((m) => !this.isDone(m.id)) ?? null;
  }

  /** wybrany poziom – nigdy wyższy niż otwarty */
  level(def: MissionDef): LevelId {
    return effectiveLevel(this.save.data, def.subject);
  }

  /** najwyższy otwarty poziom przedmiotu (0–3) */
  unlocked(subject: Subject): number {
    return unlockedIndex(this.save.data.passes, subject);
  }

  /** zaliczone lekcje na poziomie (do otwarcia następnego) */
  passes(subject: Subject, level: number): number {
    return this.save.data.passes[passKey(subject, level)] ?? 0;
  }

  /** zmiana poziomu; zamkniętego nie da się wybrać */
  setLevel(def: MissionDef, id: LevelId): boolean {
    if (getLevel(id).index > this.unlocked(def.subject)) return false;
    this.save.data.levels[def.subject] = id;
    this.save.markDirty();
    return true;
  }

  /** monety za lekcję na bieżącym poziomie przy `firstTry` dobrych od razu */
  coinsFor(def: MissionDef, firstTry: number): number {
    return def.workshop ? 0 : lessonCoins(getLevel(this.level(def)).base, firstTry, def.rounds);
  }

  /** maksymalna możliwa nagroda za misję na bieżącym poziomie */
  maxReward(def: MissionDef): number {
    return this.coinsFor(def, def.rounds);
  }

  /** czy część materiału na bieżącym poziomie jest już opanowana (za nią połowa monet) */
  hasMastered(def: MissionDef): boolean {
    const prefix = `${getLevel(this.level(def)).index}:${lessonLang(def) ?? def.generator}:`;
    return Object.keys(this.save.data.mastery).some((k) => k.startsWith(prefix) && isMastered(this.save.data.mastery, k));
  }

  private newSession(def: MissionDef, kind: Session['kind'], questions: Question[]): Session {
    const level = this.level(def);
    return (this.session = { def, kind, questions, index: 0, firstTry: 0, wrongOnThis: 0, mistakes: 0, level, levelIndex: getLevel(level).index, missed: [], clean: [], material: new Map() });
  }

  /** nowa lekcja; w językowych do połowy pytań to powtórki tego, co sprawiało kłopot na tym poziomie */
  start(def: MissionDef): Session {
    this.rng = makeRng((Date.now() ^ (def.order * 7919)) & 0xffffff);
    const li = getLevel(this.level(def)).index;
    const gen = GENERATORS[def.generator];
    const lang = lessonLang(def);
    const questions: Question[] = [];
    const seen = new Set<string>();
    const items = new Set<string>();
    const rec = (this.recent[def.id] ??= []);
    const key = (x: Question) => x.key ?? x.big + x.prompt;
    const add = (q: Question) => {
      seen.add(key(q));
      if (q.item) items.add(q.item);
      questions.push(q);
    };
    if (lang) {
      for (const id of reviewQueue(this.save.data.learn, itemIds(lang, li), Math.ceil(def.rounds / 2))) {
        const q = questions.length < def.rounds ? reviewQuestion(this.rng, lang, li, id) : null;
        if (q && !seen.has(key(q))) add(q);
      }
    }
    for (let i = questions.length; i < def.rounds; i++) {
      let q = gen(this.rng, li, i);
      let guard = 0;
      const used = (x: Question) => seen.has(key(x)) || (!!x.item && items.has(x.item));
      while ((used(q) || (rec.includes(key(q)) && guard < 25)) && guard++ < 40) q = gen(this.rng, li, i);
      add(q);
    }
    for (const q of questions) rec.push(key(q));
    while (rec.length > 40) rec.shift(); // pamiętamy ostatnie ~4 lekcje
    // powtórki nie zawsze na początku
    return this.newSession(def, 'lesson', lang ? shuffle(this.rng, questions) : questions);
  }

  /** krótki sprawdzian z kart obejrzanych w trybie nauki (w trudniejszej formie tego poziomu) */
  startLearnTest(def: MissionDef, ids: readonly string[]): Session {
    this.rng = makeRng((Date.now() ^ (def.order * 15485863)) & 0xffffff);
    const lang = lessonLang(def)!;
    const li = getLevel(this.level(def)).index;
    const questions = ids.map((id) => reviewQuestion(this.rng, lang, li, id)).filter((q): q is Question => !!q);
    return this.newSession(def, 'learn', shuffle(this.rng, questions));
  }

  /** ile rzeczy z zestawu nie miało jeszcze premii na tym poziomie i ile monet za jedną */
  learnBonus(def: MissionDef, ids: readonly string[]): { fresh: number; each: number } {
    const li = getLevel(this.level(def)).index;
    return { fresh: ids.filter((id) => !this.save.data.learnPaid.includes(paidKey(li, id))).length, each: LEARN_BONUS[li] };
  }

  /** porcja trybu nauki na bieżącym poziomie */
  learningCards(def: MissionDef): LearnItem[] {
    const lang = lessonLang(def);
    if (!lang) return [];
    this.rng = makeRng((Date.now() ^ (def.order * 104729)) & 0xffffff);
    return learningCards(this.rng, this.save.data.learn, lang, getLevel(this.level(def)).index);
  }

  noteLearned(id: string): void {
    noteLearned(this.save.data.learn, id);
    this.save.markDirty();
  }

  /** poznane rzeczy i ile na tym poziomie czeka na powtórkę */
  learnSummary(def: MissionDef): { seen: number; weak: number } {
    const lang = lessonLang(def);
    if (!lang) return { seen: 0, weak: 0 };
    const here = reviewQueue(this.save.data.learn, itemIds(lang, getLevel(this.level(def)).index), Infinity);
    return { seen: learnSummary(this.save.data.learn, lang).seen, weak: here.length };
  }

  current(): Question | null {
    const s = this.session;
    return s ? s.questions[s.index] ?? null : null;
  }

  private stat() {
    const s = this.session!;
    const k = `${s.def.subject}:${s.level}`;
    return (this.save.data.levelStats[k] ??= { answers: 0, correct: 0, missions: 0 });
  }

  /** zwraca: poprawna? czy to było ostatnie pytanie? (za błędy nie ma kar) */
  submit(correct: boolean): { correct: boolean; finished: boolean; wrongs: number } {
    const s = this.session!;
    const d = this.save.data;
    d.stats.answers++;
    const st = this.stat();
    st.answers++;
    const q = s.questions[s.index];
    const item = q?.item;
    const mat = q ? materialKey(s.levelIndex, s.def.generator, q) : '';
    if (correct) {
      const wrongs = s.wrongOnThis;
      if (item) noteAnswer(d.learn, item, true, wrongs);
      if (wrongs === 0) {
        s.firstTry++;
        if (item) s.clean.push(item);
        if (!s.material.has(mat)) s.material.set(mat, true);
        d.stats.correct++;
        st.correct++;
      }
      s.index++;
      s.wrongOnThis = 0;
      this.save.markDirty();
      return { correct: true, finished: s.index >= s.questions.length, wrongs };
    }
    s.wrongOnThis++;
    s.mistakes++;
    s.material.set(mat, false);
    if (item) {
      noteAnswer(d.learn, item, false, s.wrongOnThis);
      if (s.wrongOnThis === 1) s.missed.push(item);
    }
    this.save.markDirty();
    return { correct: false, finished: false, wrongs: s.wrongOnThis };
  }

  answer(i: number): { correct: boolean; finished: boolean; wrongs: number } {
    const q = this.session!.questions[this.session!.index];
    return this.submit(i === q.answer);
  }

  /** podsumowanie i nagroda */
  finish(): FinishResult {
    const s = this.session!;
    const total = s.questions.length;
    const ratio = total ? s.firstTry / total : 0;
    const stars = ratio >= 1 ? 3 : ratio >= 0.7 ? 2 : 1;
    const lang = lessonLang(s.def);
    const missed = lang ? s.missed.map((id) => itemById(lang, id)).filter((x): x is LearnItem => !!x) : [];
    const res: FinishResult = { kind: s.kind, stars, reward: 0, xp: 0, firstTry: s.firstTry, total, level: s.level, levelChange: null, newLevel: s.level, missed, pass: null, unlocked: null, learn: null, mastered: 0, share: 1 };
    const d = this.save.data;
    if (s.def.workshop) this.stat().missions++;
    else if (s.kind === 'learn') this.finishLearn(s, res);
    else this.finishLesson(s, res);
    this.save.save();
    if (res.reward) this.events.emit('money', { total: d.money, delta: res.reward });
    if (!s.def.workshop && s.kind === 'lesson') this.events.emit('missionDone', { id: s.def.id, stars, reward: res.reward, xp: res.xp, firstTry: s.firstTry, total });
    if (s.kind === 'learn' && res.xp) this.events.emit('learnDone', { xp: res.xp });
    this.session = null;
    return res;
  }

  /** premia tylko za rzeczy, których jeszcze nie nagrodzono, i tylko gdy sprawdzian poszedł dobrze */
  private finishLearn(s: Session, res: FinishResult): void {
    const d = this.save.data;
    const fresh = [...new Set(s.clean)].filter((id) => !d.learnPaid.includes(paidKey(s.levelIndex, id)));
    const passed = learnPassed(s.firstTry, res.total);
    if (passed) {
      // błąd = z tym materiałem jest jeszcze kłopot, więc w lekcjach znów płaci w całości
      for (const [k, clean] of s.material) if (!clean) delete d.mastery[k];
      d.learnPaid.push(...fresh.map((id) => paidKey(s.levelIndex, id)));
      res.reward = fresh.length * LEARN_BONUS[s.levelIndex];
      res.xp = 5;
      d.money += res.reward;
    }
    res.learn = { passed, paid: passed ? fresh.length : 0, already: new Set(s.clean).size - fresh.length };
  }

  private finishLesson(s: Session, res: FinishResult): void {
    const d = this.save.data;
    // opanowany materiał (stan sprzed tej lekcji) liczy się za połowę
    const keys = s.questions.map((q) => materialKey(s.levelIndex, s.def.generator, q));
    res.mastered = keys.filter((k) => isMastered(d.mastery, k)).length;
    res.share = materialShare(d.mastery, keys);
    res.reward = lessonCoins(getLevel(s.level).base, s.firstTry, res.total, res.share);
    noteMastery(d.mastery, s.material, tierOf(s.firstTry, res.total) > 0);
    res.xp = lessonXp(s.levelIndex, s.firstTry, res.total);
    const p = this.progress(s.def.id);
    d.missions[s.def.id] = { done: p.done + 1, bestStars: Math.max(p.bestStars, res.stars), correct: p.correct + s.firstTry };
    this.stat().missions++;
    d.money += res.reward;
    // zaliczenie poziomu i otwarcie następnego
    const before = unlockedIndex(d.passes, s.def.subject);
    if (s.levelIndex >= before && s.levelIndex < PASS_PERCENT.length) {
      const passed = isPass(s.levelIndex, s.firstTry, res.total);
      const k = passKey(s.def.subject, s.levelIndex);
      if (passed) d.passes[k] = (d.passes[k] ?? 0) + 1;
      res.pass = { passed, have: Math.min(d.passes[k] ?? 0, PASSES_NEEDED), need: PASSES_NEEDED, needCorrect: Math.ceil((PASS_PERCENT[s.levelIndex] * res.total) / 100) };
    }
    const after = unlockedIndex(d.passes, s.def.subject);
    if (after > before) res.unlocked = LEVELS[after].id;
    // opcjonalne automatyczne dopasowanie trudności (tylko wśród otwartych poziomów)
    if (d.settings.autoLevel) {
      const ratio = s.firstTry / res.total;
      const to = ratio >= 1 && s.levelIndex < after ? s.levelIndex + 1 : ratio <= 0.34 && s.levelIndex > 0 ? s.levelIndex - 1 : s.levelIndex;
      if (to !== s.levelIndex) {
        res.newLevel = LEVELS[to].id;
        res.levelChange = to > s.levelIndex ? 'up' : 'down';
        d.levels[s.def.subject] = res.newLevel;
      }
    }
  }

  cancel(): void {
    this.session = null;
  }
}
