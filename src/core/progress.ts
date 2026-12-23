import type { SaveSystem } from './save';

export interface AchievementDef {
  id: string;
  icon: string;
  name: string;
  desc: string;
  xp: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_mission', icon: '🎓', name: 'Pierwsza misja', desc: 'Ukończ swoją pierwszą misję.', xp: 30 },
  { id: 'first_car', icon: '🚗', name: 'Pierwsze auto', desc: 'Kup swój pierwszy samochód.', xp: 40 },
  { id: 'math_master', icon: '🧮', name: 'Mistrz matematyki', desc: 'Ukończ 3 misje z matematyki.', xp: 50 },
  { id: 'polyglot', icon: '🌍', name: 'Mały poliglota', desc: 'Ukończ misję po angielsku i po hiszpańsku.', xp: 50 },
  { id: 'explorer', icon: '🧭', name: 'Odkrywca miasta', desc: 'Odwiedź wszystkie 16 dzielnic.', xp: 80 },
  { id: 'careful', icon: '🛡️', name: 'Ostrożny kierowca', desc: 'Przejedź 1500 m bez żadnego uszkodzenia auta.', xp: 60 },
  { id: 'tuner', icon: '🎨', name: 'Mistrz tuningu', desc: 'Kup pierwszy dodatek do auta w warsztacie.', xp: 30 },
  { id: 'racer', icon: '🏁', name: 'Rajdowiec', desc: 'Ukończ wyścig.', xp: 60 },
  { id: 'courier', icon: '📦', name: 'Kurier', desc: 'Rozwieź wszystkie paczki.', xp: 40 },
  { id: 'taxi', icon: '🚕', name: 'Taksówkarz', desc: 'Zawieź pasażerów na miejsce.', xp: 40 },
  { id: 'treasure', icon: '💰', name: 'Łowca skarbów', desc: 'Znajdź trzy skrzynie.', xp: 40 },
  { id: 'parker', icon: '🅿️', name: 'Mistrz parkowania', desc: 'Zalicz ćwiczenia na parkingu.', xp: 40 },
  { id: 'license', icon: '🪪', name: 'Prawo jazdy', desc: 'Zdaj egzamin w szkole jazdy.', xp: 80 },
  { id: 'collector', icon: '🧺', name: 'Zbieracz słówek', desc: 'Znajdź rzeczy po angielsku i hiszpańsku.', xp: 40 },
  { id: 'shopper', icon: '🛍️', name: 'Modniś', desc: 'Kup dodatek do stroju.', xp: 20 },
  { id: 'daily', icon: '📅', name: 'Dzień na medal', desc: 'Wykonaj wszystkie wyzwania dnia.', xp: 50 },
];

/** poziom gracza z sumy XP: kolejne poziomy wymagają coraz więcej (50, 150, 300, …) */
export function levelOf(xp: number): { level: number; cur: number; next: number } {
  let level = 1;
  let need = 50;
  let left = xp;
  while (left >= need) {
    left -= need;
    level++;
    need = 50 + (level - 1) * 50;
  }
  return { level, cur: left, next: need };
}

/** Doświadczenie, poziomy i osiągnięcia (dane w zapisie: xp, achievements, discovered). */
export class Progress {
  onLevelUp: ((level: number) => void) | null = null;
  onAchievement: ((a: AchievementDef) => void) | null = null;
  onChange: (() => void) | null = null;
  private cleanMeters = 0;

  constructor(private save: SaveSystem) {}

  get level() {
    return levelOf(this.save.data.xp);
  }

  addXp(n: number): void {
    if (n <= 0) return;
    const before = levelOf(this.save.data.xp).level;
    this.save.data.xp += n;
    const after = levelOf(this.save.data.xp).level;
    this.save.markDirty();
    this.onChange?.();
    if (after > before) this.onLevelUp?.(after);
  }

  has(id: string): boolean {
    return this.save.data.achievements.includes(id);
  }

  unlock(id: string): void {
    if (this.has(id)) return;
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a) return;
    this.save.data.achievements.push(id);
    this.save.markDirty();
    this.onAchievement?.(a);
    this.addXp(a.xp);
  }

  /** wywoływane po każdej ukończonej misji; doświadczenie zależy od wyniku (missions/rules.ts) */
  missionDone(id: string, xp: number): void {
    this.addXp(xp);
    const d = this.save.data;
    this.unlock('first_mission');
    if ((d.missions['math']?.done ?? 0) >= 3) this.unlock('math_master');
    if ((d.missions['english']?.done ?? 0) > 0 && (d.missions['spanish']?.done ?? 0) > 0) this.unlock('polyglot');
  }

  /** odwiedzone dzielnice (indeks bloku 0..3, 0..3) */
  visit(i: number, j: number): boolean {
    const k = `${i},${j}`;
    const d = this.save.data;
    if (d.discovered.includes(k)) return false;
    d.discovered.push(k);
    this.addXp(5);
    if (d.discovered.length >= 16) this.unlock('explorer');
    this.save.markDirty();
    return true;
  }

  /** metry jazdy bez uszkodzeń */
  drive(m: number): void {
    this.cleanMeters += m;
    if (this.cleanMeters > 1500) this.unlock('careful');
  }

  damaged(): void {
    this.cleanMeters = 0;
  }
}
