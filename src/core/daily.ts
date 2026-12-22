/**
 * Wyzwania dnia: trzy cele na każdy dzień (nauka, miasto, zadanie) – ten sam zestaw przez cały dzień.
 * Bez kar za nieobecność: nowy dzień to nowy zestaw, nic nie przepada i nic się nie odejmuje.
 * Nagrody przyznają się same. Czysta logika (test: tests/activities.test.ts).
 */
import { makeRng, pick, type RNG } from './rng';

export type DailyKind = 'answers' | 'missions' | 'coins' | 'meters' | 'delivery' | 'taxi' | 'treasure' | 'parking' | 'driving' | 'collect' | 'activities';

export interface DailyDef {
  kind: DailyKind;
  icon: string;
  goal: number;
  coins: number;
  text: string;
}

const LEARN: DailyDef[] = [
  { kind: 'answers', icon: '🧠', goal: 10, coins: 30, text: 'Odpowiedz dobrze na 10 pytań' },
  { kind: 'answers', icon: '🧠', goal: 6, coins: 20, text: 'Odpowiedz dobrze na 6 pytań' },
  { kind: 'missions', icon: '🎓', goal: 1, coins: 25, text: 'Ukończ misję u nauczyciela' },
];
const CITY: DailyDef[] = [
  { kind: 'coins', icon: '🪙', goal: 15, coins: 20, text: 'Zbierz 15 monet w mieście' },
  { kind: 'coins', icon: '🪙', goal: 25, coins: 30, text: 'Zbierz 25 monet w mieście' },
  { kind: 'meters', icon: '🚗', goal: 800, coins: 20, text: 'Przejedź autem 800 metrów' },
  { kind: 'meters', icon: '🚗', goal: 1500, coins: 30, text: 'Przejedź autem 1,5 kilometra' },
];
const TASK: DailyDef[] = [
  { kind: 'delivery', icon: '📦', goal: 1, coins: 35, text: 'Rozwieź paczki (Kurier)' },
  { kind: 'taxi', icon: '🚕', goal: 1, coins: 35, text: 'Zrób zmianę taksówkarza' },
  { kind: 'treasure', icon: '🗺️', goal: 1, coins: 35, text: 'Znajdź skarby' },
  { kind: 'parking', icon: '🅿️', goal: 1, coins: 35, text: 'Zalicz parkowanie' },
  { kind: 'collect', icon: '🧺', goal: 1, coins: 35, text: 'Pozbieraj rzeczy pani Zosi' },
  { kind: 'activities', icon: '⭐', goal: 2, coins: 45, text: 'Wykonaj dwa zadania w mieście' },
];
export const DAILY_POOLS = [LEARN, CITY, TASK];
/** dodatkowa nagroda za komplet trzech */
export const DAILY_BONUS = 50;

export interface DailyItem {
  /** indeks definicji w puli (pula = pozycja na liście) */
  def: number;
  have: number;
}

export interface DailyState {
  date: string;
  items: DailyItem[];
  /** komplet nagrodzony */
  bonus: boolean;
}

/** lokalna data „YYYY-MM-DD” – dzień zmienia się o północy u gracza */
export function dayKey(d = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

export function newDay(date: string): DailyState {
  const rng: RNG = makeRng(hash(date));
  return { date, items: DAILY_POOLS.map((pool) => ({ def: pool.indexOf(pick(rng, pool)), have: 0 })), bonus: false };
}

export const dailyDef = (i: number, item: DailyItem): DailyDef => DAILY_POOLS[i]?.[item.def] ?? DAILY_POOLS[i][0];

export const dailyDone = (i: number, item: DailyItem): boolean => item.have >= dailyDef(i, item).goal;

/** uszkodzony albo stary stan → świeży zestaw na dzisiaj */
export function checkDay(s: DailyState | undefined, today = dayKey()): DailyState {
  const ok = s && s.date === today && Array.isArray(s.items) && s.items.length === DAILY_POOLS.length && s.items.every((it, i) => !!DAILY_POOLS[i][it?.def] && typeof it.have === 'number');
  return ok ? s : newDay(today);
}

export interface DailyReward {
  def: DailyDef;
  /** czy tym zdarzeniem domknięto komplet (nagroda dodatkowa) */
  all: boolean;
}

/** dolicza postęp; zwraca wyzwania ukończone właśnie teraz */
export function trackDaily(s: DailyState, kind: DailyKind, amount = 1): DailyReward[] {
  const out: DailyReward[] = [];
  s.items.forEach((it, i) => {
    const d = dailyDef(i, it);
    const match = d.kind === kind || (d.kind === 'activities' && ['delivery', 'taxi', 'treasure', 'parking', 'driving', 'collect'].includes(kind));
    if (!match || it.have >= d.goal) return;
    it.have = Math.min(d.goal, it.have + amount);
    if (it.have >= d.goal) out.push({ def: d, all: false });
  });
  if (out.length && !s.bonus && s.items.every((it, i) => dailyDone(i, it))) {
    s.bonus = true;
    out[out.length - 1].all = true;
  }
  return out;
}
