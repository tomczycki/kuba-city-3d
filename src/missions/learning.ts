/**
 * Postępy w nauce słówek i zwrotów – osobne w zapisie każdego profilu (Kuba, Tata, Gość) –
 * i inteligentne powtórki. Czysta logika (test: tests/learning.test.ts).
 *
 * Każda rzecz do nauki ma „słabość” 0–6: rośnie po pomyłce, maleje po odpowiedzi dobrej od razu.
 * Rzeczy ze słabością > 0 wracają w następnych lekcjach (MissionManager) i w trybie nauki.
 */
import { shuffle, type RNG } from '../core/rng';

export interface ItemStat {
  /** słabość 0..6 */
  w: number;
  /** ile razy w sprawdzianie */
  n: number;
  /** ile razy pokazane w trybie nauki */
  l: number;
  /** ostatni kontakt (ms od 1970) */
  at: number;
}

/** klucz: „język:rodzaj:treść”, np. „en:w:dog” albo „es:phr:Cześć!” */
export type LearnStats = Record<string, ItemStat>;

export const MAX_WEAK = 6;
/** tyle rzeczy w jednej porcji trybu nauki */
export const LEARN_CARDS = 6;

const stat = (s: LearnStats, id: string): ItemStat => (s[id] ??= { w: 0, n: 0, l: 0, at: 0 });
const weakness = (s: LearnStats, id: string): number => s[id]?.w ?? 0;
const lastSeen = (s: LearnStats, id: string): number => s[id]?.at ?? 0;
const known = (s: LearnStats, id: string): boolean => !!s[id] && s[id].n + s[id].l > 0;

/**
 * Odpowiedź w sprawdzianie. `wrongs`: przy dobrej – ile błędów było wcześniej w tym pytaniu,
 * przy błędnej – który to błąd (1, 2…).
 */
export function noteAnswer(s: LearnStats, id: string, ok: boolean, wrongs: number, now = Date.now()): void {
  // dobra odpowiedź po błędach i trzeci błąd niczego już nie zmieniają
  if (ok ? wrongs > 0 : wrongs > 2) return;
  const st = stat(s, id);
  if (ok) {
    st.n++;
    st.w = Math.max(0, st.w - 1);
  } else if (wrongs === 1) {
    st.n++;
    st.w = Math.min(MAX_WEAK, st.w + 2);
  } else st.w = Math.min(MAX_WEAK, st.w + 1);
  st.at = now;
}

export function noteLearned(s: LearnStats, id: string, now = Date.now()): void {
  const st = stat(s, id);
  st.l++;
  st.at = now;
}

/** rzeczy do powtórki: najtrudniejsze, a przy równej trudności najdawniej widziane */
export function reviewQueue(s: LearnStats, ids: readonly string[], limit: number): string[] {
  return ids
    .filter((id) => weakness(s, id) > 0)
    .sort((a, b) => weakness(s, b) - weakness(s, a) || lastSeen(s, a) - lastSeen(s, b))
    .slice(0, limit);
}

/** porcja do trybu nauki: najpierw do 2 trudnych, potem nowe, na końcu najdawniej widziane */
export function learningPick(rng: RNG, s: LearnStats, ids: readonly string[], count: number): string[] {
  const weak = reviewQueue(s, ids, Math.min(2, count));
  const rest = ids.filter((id) => !weak.includes(id));
  const fresh = shuffle(rng, rest.filter((id) => !known(s, id)));
  const old = rest.filter((id) => known(s, id)).sort((a, b) => lastSeen(s, a) - lastSeen(s, b));
  return shuffle(rng, [...weak, ...fresh, ...old].slice(0, count));
}

/** ile rzeczy w danym języku dziecko już widziało i ile czeka na powtórkę */
export function learnSummary(s: LearnStats, lang: string): { seen: number; weak: number } {
  const mine = Object.entries(s).filter(([k]) => k.startsWith(`${lang}:`));
  return { seen: mine.length, weak: mine.filter(([, v]) => v.w > 0).length };
}

/** porządkuje dane z zapisu (także z importowanego pliku) */
export function cleanStats(raw: unknown): LearnStats {
  const out: LearnStats = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
  for (const [k, v] of Object.entries(raw)) {
    if (!/^(en|es):/.test(k) || !v || typeof v !== 'object') continue;
    const x = v as Record<string, unknown>;
    out[k] = { w: num(x.w, MAX_WEAK), n: num(x.n, 1e6), l: num(x.l, 1e6), at: num(x.at, 1e15) };
  }
  return out;
}
