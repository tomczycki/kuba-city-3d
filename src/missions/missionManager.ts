import { LEVELS, getLevel, type LevelId } from '../config/difficulty';
import { MISSIONS, type MissionDef } from '../config/missions';
import type { Emitter, GameEvents } from '../core/events';
import { makeRng, type RNG } from '../core/rng';
import type { SaveSystem } from '../core/save';
import { GENERATORS, type Question } from './generators';

export interface Session {
  def: MissionDef;
  questions: Question[];
  index: number;
  firstTry: number;
  wrongOnThis: number;
  mistakes: number;
  level: LevelId;
  levelIndex: number;
}

export interface FinishResult {
  stars: number;
  reward: number;
  firstTry: number;
  total: number;
  level: LevelId;
  levelChange: 'up' | 'down' | null;
  newLevel: LevelId;
}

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

  level(def: MissionDef): LevelId {
    return this.save.data.levels[def.subject] ?? 'easy';
  }

  setLevel(def: MissionDef, id: LevelId): void {
    this.save.data.levels[def.subject] = id;
    this.save.markDirty();
  }

  /** maksymalna możliwa nagroda za misję na danym poziomie */
  maxReward(def: MissionDef): number {
    if (def.workshop) return 0;
    return Math.round(getLevel(this.level(def)).base * 1.2);
  }

  start(def: MissionDef): Session {
    this.rng = makeRng((Date.now() ^ (def.order * 7919)) & 0xffffff);
    const level = this.level(def);
    const li = getLevel(level).index;
    const gen = GENERATORS[def.generator];
    const questions: Question[] = [];
    const seen = new Set<string>();
    const rec = (this.recent[def.id] ??= []);
    for (let i = 0; i < def.rounds; i++) {
      let q = gen(this.rng, li, i);
      let guard = 0;
      const key = (x: Question) => x.key ?? x.big + x.prompt;
      while ((seen.has(key(q)) || (rec.includes(key(q)) && guard < 25)) && guard++ < 40) q = gen(this.rng, li, i);
      seen.add(key(q));
      questions.push(q);
    }
    for (const q of questions) rec.push(q.key ?? q.big + q.prompt);
    while (rec.length > 24) rec.shift(); // pamiętamy ostatnie ~4 sesje
    this.session = { def, questions, index: 0, firstTry: 0, wrongOnThis: 0, mistakes: 0, level, levelIndex: li };
    return this.session;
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

  /** zwraca: poprawna? czy to było ostatnie pytanie? (brak kar finansowych za błędy) */
  submit(correct: boolean): { correct: boolean; finished: boolean; wrongs: number } {
    const s = this.session!;
    const d = this.save.data;
    d.stats.answers++;
    const st = this.stat();
    st.answers++;
    if (correct) {
      const wrongs = s.wrongOnThis;
      if (wrongs === 0) {
        s.firstTry++;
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
    const ratio = s.firstTry / total;
    const stars = ratio >= 0.99 ? 3 : ratio >= 0.65 ? 2 : 1;
    const base = getLevel(s.level).base;
    const wsTask = !!s.def.workshop;
    const reward = wsTask ? 0 : Math.round(base * (0.5 + 0.5 * ratio)) + (stars === 3 ? Math.round(base * 0.2) : 0);
    const p = this.progress(s.def.id);
    const d = this.save.data;
    if (!wsTask) d.missions[s.def.id] = { done: p.done + 1, bestStars: Math.max(p.bestStars, stars), correct: p.correct + s.firstTry };
    this.stat().missions++;
    d.money += reward;
    if (wsTask) {
      this.save.save();
      const res: FinishResult = { stars, reward: 0, firstTry: s.firstTry, total, level: s.level, levelChange: null, newLevel: s.level };
      this.session = null;
      return res;
    }
    // opcjonalne automatyczne dopasowanie trudności
    let levelChange: 'up' | 'down' | null = null;
    let newLevel = s.level;
    if (d.settings.autoLevel) {
      if (ratio >= 0.99 && s.levelIndex < LEVELS.length - 1) {
        newLevel = LEVELS[s.levelIndex + 1].id;
        levelChange = 'up';
      } else if (ratio <= 0.34 && s.levelIndex > 0) {
        newLevel = LEVELS[s.levelIndex - 1].id;
        levelChange = 'down';
      }
      if (levelChange) d.levels[s.def.subject] = newLevel;
    }
    this.save.save();
    this.events.emit('money', { total: d.money, delta: reward });
    this.events.emit('missionDone', { id: s.def.id, stars, reward });
    const res: FinishResult = { stars, reward, firstTry: s.firstTry, total, level: s.level, levelChange, newLevel };
    this.session = null;
    return res;
  }

  cancel(): void {
    this.session = null;
  }
}
