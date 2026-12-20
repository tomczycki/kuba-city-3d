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
  level: number;
}

/** Logika misji: stan zapisu, generowanie pytań, punktacja. UI jest osobno (ui/quiz.ts). */
export class MissionManager {
  session: Session | null = null;
  private rng: RNG = makeRng(Date.now() & 0xffff);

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

  start(def: MissionDef): Session {
    this.rng = makeRng((Date.now() ^ (def.order * 7919)) & 0xffffff);
    const done = this.progress(def.id).done;
    const level = Math.min(2, done);
    const gen = GENERATORS[def.generator];
    const questions: Question[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < def.rounds; i++) {
      let q = gen(this.rng, level, i);
      let guard = 0;
      while (seen.has(q.big + q.prompt) && guard++ < 12) q = gen(this.rng, level, i);
      seen.add(q.big + q.prompt);
      questions.push(q);
    }
    this.session = { def, questions, index: 0, firstTry: 0, wrongOnThis: 0, level };
    return this.session;
  }

  current(): Question | null {
    const s = this.session;
    return s ? s.questions[s.index] ?? null : null;
  }

  /** zwraca: poprawna? czy to było ostatnie pytanie? */
  answer(i: number): { correct: boolean; finished: boolean } {
    const s = this.session!;
    const q = s.questions[s.index];
    const d = this.save.data;
    d.stats.answers++;
    if (i === q.answer) {
      if (s.wrongOnThis === 0) {
        s.firstTry++;
        d.stats.correct++;
      }
      s.index++;
      s.wrongOnThis = 0;
      this.save.markDirty();
      return { correct: true, finished: s.index >= s.questions.length };
    }
    s.wrongOnThis++;
    return { correct: false, finished: false };
  }

  /** podsumowanie i nagroda */
  finish(): { stars: number; reward: number; firstTry: number; total: number } {
    const s = this.session!;
    const total = s.questions.length;
    const ratio = s.firstTry / total;
    const stars = ratio >= 0.99 ? 3 : ratio >= 0.65 ? 2 : 1;
    const reward = s.firstTry * s.def.rewardPerCorrect + (stars === 3 ? s.def.bonus3Stars : 5);
    const p = this.progress(s.def.id);
    this.save.data.missions[s.def.id] = { done: p.done + 1, bestStars: Math.max(p.bestStars, stars), correct: p.correct + s.firstTry };
    this.save.data.money += reward;
    this.save.save();
    this.events.emit('money', { total: this.save.data.money, delta: reward });
    this.events.emit('missionDone', { id: s.def.id, stars, reward });
    const res = { stars, reward, firstTry: s.firstTry, total };
    this.session = null;
    return res;
  }

  cancel(): void {
    this.session = null;
  }
}
