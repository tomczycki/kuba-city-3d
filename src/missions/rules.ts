/**
 * Zasady nagród i odblokowywania (0.4.3) – czysta logika bez przeglądarki (test: tests/rules.test.ts).
 * Monety i doświadczenie zależą od tego, ile dziecko odpowiedziało dobrze ZA PIERWSZYM RAZEM,
 * a trudniejsze poziomy otwierają się po zaliczeniu poprzednich. Zdobytych monet nigdy nie odejmujemy.
 */
import { getLevel, LEVELS, SUBJECTS, type LevelId, type Subject } from '../config/difficulty';

/** lekcja z monetami ma 10 pytań – wtedy każdy próg nagrody (50/70/90/100%) da się osiągnąć */
export const LESSON_ROUNDS = 10;

/** progi skuteczności (%) → część nagrody bazowej (%) i doświadczenie na poziomie łatwym */
export const TIERS = [
  { from: 0, coins: 0, xp: 5 },
  { from: 50, coins: 20, xp: 10 },
  { from: 70, coins: 50, xp: 20 },
  { from: 90, coins: 85, xp: 30 },
  { from: 100, coins: 120, xp: 40 },
] as const;

const LEVEL_XP = [1, 1.25, 1.5, 2];

/** który próg: 0 (bez monet) … 4 (komplet od razu); liczby całkowite, bez błędów zaokrągleń */
export function tierOf(firstTry: number, total: number): number {
  let t = 0;
  for (let i = 1; i < TIERS.length; i++) if (total > 0 && firstTry * 100 >= TIERS[i].from * total) t = i;
  return t;
}

/** ile dobrych odpowiedzi za pierwszym razem potrzeba na dany próg */
export const neededFor = (tier: number, total: number): number => Math.ceil((TIERS[tier].from * total) / 100);

/**
 * Monety za lekcję: część nagrody bazowej poziomu (100% od razu = pełna + 20%).
 * `share` – jaka część należy się za materiał (opanowane rzeczy liczą się za połowę, patrz materialShare).
 */
export function lessonCoins(base: number, firstTry: number, total: number, share = 1): number {
  return Math.round((base * TIERS[tierOf(firstTry, total)].coins * share) / 100);
}

export function lessonXp(level: number, firstTry: number, total: number): number {
  return Math.round(TIERS[tierOf(firstTry, total)].xp * LEVEL_XP[level]);
}

// ------------------------------------------------------------------ odblokowywanie poziomów
/** tyle zaliczonych lekcji otwiera następny poziom */
export const PASSES_NEEDED = 2;
/** procent dobrych od razu, żeby lekcja się liczyła: Łatwy → Średni 70%, Średni → Trudny 70%, Trudny → Mistrz 80% */
export const PASS_PERCENT = [70, 70, 80];
/** klucz „przedmiot:poziom” → ile zaliczonych lekcji */
export type Passes = Record<string, number>;

export const passKey = (subject: Subject, level: number): string => `${subject}:${LEVELS[level].id}`;

/** liczy się sam procent, niezależnie od liczby pytań; warsztat i sprawdzian po nauce nie zaliczają poziomów wcale */
export function isPass(level: number, firstTry: number, total: number): boolean {
  return level < PASS_PERCENT.length && total > 0 && firstTry * 100 >= PASS_PERCENT[level] * total;
}

/** najwyższy otwarty poziom (0–3): poprzednie muszą być zaliczone po kolei */
export function unlockedIndex(passes: Passes, subject: Subject): number {
  let i = 0;
  while (i < LEVELS.length - 1 && (passes[passKey(subject, i)] ?? 0) >= PASSES_NEEDED) i++;
  return i;
}

/** wybrany poziom, ale nigdy wyższy niż otwarty (także po ręcznej zmianie ustawień czy zapisu) */
export function effectiveLevel(data: { levels: Record<Subject, LevelId>; passes: Passes }, subject: Subject): LevelId {
  return LEVELS[Math.min(getLevel(data.levels[subject]).index, unlockedIndex(data.passes, subject))].id;
}

/**
 * Zapis sprzed 0.4.3: poziom, na którym dziecko naprawdę dobrze odpowiadało (co najmniej 8 trafień od razu
 * i połowa wszystkich prób), liczy się jako zaliczony razem z niższymi. Losowe klikanie tego nie spełnia.
 */
export function grandfather(stats: Record<string, { answers: number; correct: number }>): Passes {
  const out: Passes = {};
  for (const s of SUBJECTS) {
    let best = -1;
    LEVELS.forEach((l, i) => {
      const st = stats[`${s.id}:${l.id}`];
      if (st && st.correct >= 8 && st.correct * 2 >= st.answers) best = i;
    });
    for (let i = 0; i <= best && i < PASS_PERCENT.length; i++) out[passKey(s.id, i)] = PASSES_NEEDED;
  }
  return out;
}

// ------------------------------------------------------------------ opanowany materiał
/** materiał jest opanowany po tylu lekcjach z rzędu, w których był od razu dobrze */
export const MASTERY_LESSONS = 2;
/** pytanie z opanowanego materiału liczy się za połowę nagrody; nowe i sprawiające trudność – w całości */
export const MASTERED_SHARE = 0.5;
/** klucz „poziom:materiał” → ile lekcji z rzędu było dobrze od razu (najwyżej MASTERY_LESSONS) */
export type Mastery = Record<string, number>;

/**
 * Czego uczy pytanie: słówko, zwrot albo zdanie, typ zadania z liczbami (np. dodawanie, reszta)
 * albo konkretny znak czy przepis. Ten sam materiał na wyższym poziomie to nowa, trudniejsza umiejętność.
 */
export function materialKey(level: number, generator: string, q: { item?: string; key?: string; big: string }): string {
  const k = q.key ?? q.big;
  return `${level}:${q.item ?? `${generator}:${generator === 'signs' ? k : k.split(':')[0]}`}`;
}

export const isMastered = (m: Mastery, key: string): boolean => (m[key] ?? 0) >= MASTERY_LESSONS;

/** część nagrody za materiał lekcji: 1 – same nowe lub trudne rzeczy, 0,5 – same opanowane */
export function materialShare(m: Mastery, keys: readonly string[]): number {
  if (!keys.length) return 1;
  return 1 - ((1 - MASTERED_SHARE) * keys.filter((k) => isMastered(m, k)).length) / keys.length;
}

/**
 * Po lekcji: materiał bez błędu przybliża się do opanowania, a materiał z błędem znów płaci w całości.
 * Po lekcji od 50% potrzebuje potem dwóch udanych powtórek (`passed`), po nieudanej – jednej: inaczej
 * opłacałoby się specjalnie psuć lekcję, żeby „odnowić” pełną stawkę.
 */
export function noteMastery(m: Mastery, results: ReadonlyMap<string, boolean>, passed: boolean): void {
  for (const [key, clean] of results) {
    if (clean) m[key] = Math.min(MASTERY_LESSONS, (m[key] ?? 0) + 1);
    else if (passed) delete m[key];
    else if (isMastered(m, key)) m[key] = MASTERY_LESSONS - 1;
  }
}

/** porządkuje dane z zapisu (także z importowanego pliku) */
export function cleanMastery(raw: unknown): Mastery {
  const out: Mastery = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) if (typeof v === 'number' && v >= 1) out[k] = Math.min(MASTERY_LESSONS, Math.floor(v));
  return out;
}

// ------------------------------------------------------------------ sprawdzian po nauce
/** monety za każdą NOWĄ rzecz (jeszcze nienagrodzoną) dobrze od razu w sprawdzianie po nauce */
export const LEARN_BONUS = [3, 4, 5, 6];
/** premia w sprawdzianie po nauce od 4 z 6 od razu (klikanie na chybił trafił tego nie da) */
export const LEARN_PASS_PERCENT = 66;
export const learnPassed = (firstTry: number, total: number): boolean => total > 0 && firstTry * 100 >= LEARN_PASS_PERCENT * total;
/** klucz premii: ta sama rzecz na wyższym poziomie (trudniejsza forma) to nowa umiejętność */
export const paidKey = (level: number, item: string): string => `${level}:${item}`;

// ------------------------------------------------------------------ dzienne liczniki
export interface DayCounts {
  day: string;
  count: Record<string, number>;
}

/** liczniki z dzisiaj (nowy dzień zeruje) – zwraca obiekt, który można zmieniać */
export function countsFor(d: { tasksDay: DayCounts }, day: string): Record<string, number> {
  if (d.tasksDay.day !== day) d.tasksDay = { day, count: {} };
  return d.tasksDay.count;
}

// ------------------------------------------------------------------ zadania w mieście i monety na ulicach
/** to samo zadanie jednego dnia: za 1. razem pełna nagroda, za 2. połowa, potem już tylko zabawa */
export const activityDayFactor = (doneToday: number): number => [1, 0.5][doneToday] ?? 0;
/** nagroda zadania z pytaniami: 40% za wykonanie + 60% za odpowiedzi od razu */
export const knowledgeFactor = (firstTry: number, total: number): number => (total > 0 ? 0.4 + (0.6 * Math.max(0, Math.min(total, firstTry))) / total : 1);
/** tyle monet dziennie (na profil) dają monety zbierane na ulicach; potem można zbierać dla zabawy */
export const STREET_CAP = 100;
/** monety z ulicy: ile jeszcze można dziś dostać z monety o wartości `v` */
export const streetGain = (v: number, today: number): number => Math.max(0, Math.min(v, STREET_CAP - today));
