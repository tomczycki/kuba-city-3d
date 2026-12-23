type Handler<T> = (payload: T) => void;

/** minimalny, typowany emiter zdarzeń do łączenia modułów bez zależności cyklicznych */
export class Emitter<M extends Record<string, unknown>> {
  private map = new Map<keyof M, Set<Handler<never>>>();
  on<K extends keyof M>(k: K, h: Handler<M[K]>): () => void {
    if (!this.map.has(k)) this.map.set(k, new Set());
    this.map.get(k)!.add(h as Handler<never>);
    return () => this.map.get(k)?.delete(h as Handler<never>);
  }
  emit<K extends keyof M>(k: K, payload: M[K]): void {
    this.map.get(k)?.forEach((h) => (h as Handler<M[K]>)(payload));
  }
}

export interface GameEvents extends Record<string, unknown> {
  money: { total: number; delta: number };
  coin: { x: number; z: number; value: number };
  carChanged: { id: string };
  enterCar: { id: string };
  exitCar: { id: string };
  bump: { force: number };
  toast: { text: string; kind?: 'info' | 'good' | 'bad' };
  missionDone: { id: string; stars: number; reward: number; xp: number; firstTry: number; total: number };
  learnDone: { xp: number };
}
