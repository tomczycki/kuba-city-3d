/**
 * Zapisy gry: trzy profile (Kuba, Tata, Gość), każdy w osobnym kluczu localStorage, z kopią zapasową,
 * eksportem i importem do pliku oraz opcjonalnym PIN-em (ochrona przed przypadkową zmianą, nie zabezpieczenie).
 * Zapisy sprzed 0.4 (kubacity3d.save.v1, a w wersji opublikowanej także .dad i .guest) trafiają do
 * profili Kuby, Taty i Gościa; oryginałów nigdy nie usuwamy.
 * Wszystko zostaje w tej przeglądarce – inne urządzenie nie ma dostępu do postępów.
 */
import type { TrafficLevel } from '../traffic/traffic';
import { DAY_START } from '../config/time';
import { cleanLook, DEFAULT_LOOK, type PlayerLook } from './look';
import type { Quality, QualitySetting } from './quality';
import { CARS } from '../config/cars';
import type { LevelId, Subject } from '../config/difficulty';
import type { NavTarget } from '../nav/navigation';
import type { DailyState } from './daily';
import type { ActivityId } from '../config/activities';
import { cleanStats, type LearnStats } from '../missions/learning';
import { cleanMastery, effectiveLevel, grandfather, type DayCounts, type Mastery, type Passes } from '../missions/rules';
import { SUBJECTS } from '../config/difficulty';

export type ProfileId = 'kuba' | 'tata' | 'gosc';
export const PROFILES: readonly { id: ProfileId; name: string; icon: string }[] = [
  { id: 'kuba', name: 'Kuba', icon: '🧒' },
  { id: 'tata', name: 'Tata', icon: '👨' },
  { id: 'gosc', name: 'Gość', icon: '🙂' },
];

export const LEGACY_KEY = 'kubacity3d.save.v1';
/** klucze sprzed 0.4: opublikowana wersja miała już profile (Tata i Gość z dopiskiem) */
export const LEGACY_KEYS: Record<ProfileId, string> = { kuba: LEGACY_KEY, tata: `${LEGACY_KEY}.dad`, gosc: `${LEGACY_KEY}.guest` };
export const INDEX_KEY = 'kubacity3d.profiles.v1';
export const profileKey = (id: ProfileId) => `kubacity3d.profile.${id}.v2`;
/**
 * Kopie zapasowe: z początku sesji oraz po 3 ostatnie sprzed „Nowej gry”, importu i przywrócenia kopii.
 * Gdy w rodzinie brakuje miejsca, wypada kopia z najmniejszym postępem (nigdy najnowsza ani najlepsza),
 * więc seria „Nowych gier” nie wypchnie zapisu z prawdziwymi postępami.
 */
const BACKUP_KINDS = [
  { id: 'sesja', label: 'Z początku tej gry', suffix: 'bak', slots: 1 },
  { id: 'nowa-gra', label: 'Sprzed „Nowej gry”', suffix: 'przed-nowa-gra', slots: 3 },
  { id: 'import', label: 'Sprzed importu', suffix: 'przed-importem', slots: 3 },
  { id: 'przywrocenie', label: 'Sprzed przywrócenia', suffix: 'przed-przywroceniem', slots: 3 },
  { id: 'stara-wersja', label: 'Z poprzedniej wersji gry', suffix: 'ze-starej-wersji', slots: 2 },
] as const;
type BackupKind = (typeof BACKUP_KINDS)[number]['id'];
/** np. „nowa-gra” (najnowsza) albo „nowa-gra:2” (starsza) */
export type BackupId = string;
const slotKey = (id: ProfileId, suffix: string, i: number) => `${profileKey(id)}.${suffix}${i ? `.${i + 1}` : ''}`;
const UNLOCKED_KEY = 'kubacity3d.unlocked';
const FORMAT = 'kubacity3d-zapis';

export interface MissionProgress {
  done: number; // ile razy ukończono
  bestStars: number;
  correct: number; // suma poprawnych odpowiedzi
}

export interface SaveData {
  v: 2;
  /** czas ostatniego zapisu (ms od 1970) */
  savedAt: number;
  money: number;
  unlockedCars: string[];
  currentCar: string;
  coinsDay: string;
  coinsTaken: number[];
  missions: Record<string, MissionProgress>;
  player: { x: number; z: number; yaw: number } | null;
  inCar: string | null;
  carPos: Record<string, { x: number; z: number; yaw: number }>;
  /** cel GPS w chwili zapisu – po powrocie nawigacja rusza dalej */
  activeNav: NavTarget | null;
  stats: { coins: number; meters: number; answers: number; correct: number };
  settings: {
    sound: boolean;
    music: boolean;
    shadows: boolean;
    /** opcjonalny licznik FPS w rogu ekranu */
    showFps: boolean;
    gpsLights: boolean;
    gpsVoice: boolean;
    /** 'auto' = gra sama dobiera jakość do urządzenia */
    graphics: QualitySetting;
    /** ostatni poziom wybrany przez tryb automatyczny (start następnej gry) */
    autoGraphics: Quality | '';
    /** 'day' = stale jasny dzień, bez zmroku */
    dayCycle: 'auto' | 'day';
    /** natężenie ruchu ulicznego (auta i spacerowicze) */
    traffic: TrafficLevel;
    autoLevel: boolean;
    speech: { voiceEn: string; voiceEs: string; voicePl: string; volume: number; rate: number; mp3: boolean; source?: 'auto' | 'recorded' | 'device' };
  };
  flags: Record<string, boolean>;
  /** v0.2: poziom trudności dla każdego przedmiotu */
  levels: Record<Subject, LevelId>;
  /** statystyki odpowiedzi: klucz `${przedmiot}:${poziom}` */
  levelStats: Record<string, { answers: number; correct: number; missions: number }>;
  /** 0.4.2: słówka i zwroty – co już było i co sprawia kłopot (inteligentne powtórki) */
  learn: LearnStats;
  /** 0.4.3: zaliczone lekcje „przedmiot:poziom” – od nich zależy otwarcie trudniejszych poziomów */
  passes: Passes;
  /** 0.4.3: rzeczy, za które była już premia w sprawdzianie po nauce */
  learnPaid: string[];
  /** jak dobrze opanowany jest materiał lekcji (rules.materialKey → liczba udanych lekcji) */
  mastery: Mastery;
  /** 0.4.3: dzisiejsze liczniki – wykonane zadania w mieście i monety z ulic (limity na dzień) */
  tasksDay: DayCounts;
  /** v0.2: stan techniczny i tuning każdego auta */
  carState: Record<string, CarSave>;
  /** v0.2: doświadczenie, osiągnięcia, odkryte miejsca, rekordy wyścigów */
  xp: number;
  achievements: string[];
  discovered: string[];
  races: Record<string, { best: number; medal: number }>;
  /** pora dnia w cyklu (sekundy) */
  timeOfDay: number;
  /** strój postaci */
  look: PlayerLook;
  /** kupione dodatki do stroju, np. „head:crown” */
  owned: string[];
  /** wyzwania dnia */
  daily: DailyState;
  /** rozpoczęte zadanie w mieście (wraca po wczytaniu) */
  task: { id: ActivityId; data: Record<string, unknown> } | null;
  /** przewrócone latarnie, znaki i kosze: „rodzaj:x,z” → kierunek upadku (rad) */
  fallen: Record<string, number>;
}

export interface CarMods {
  paint: string;
  finish: 'gloss' | 'metal' | 'matte';
  rims: number;
  spoiler: number;
  stripes: string | null;
  neon: string | null;
  headlights: string;
  plate: string;
  engine: number;
  brakes: number;
  grip: number;
}

export interface CarSave {
  hp: number; // 0..100
  mods: CarMods;
  /** kupione elementy tuningu, np. 'paint:red', 'rims:2' (zakup raz – zakładanie za darmo) */
  owned?: string[];
}

export interface SaveSummary {
  money: number;
  xp: number;
  missions: number;
  savedAt: number;
}

export interface Backup {
  id: BackupId;
  label: string;
  data: SaveData;
}

interface ProfileIndex {
  v: 1;
  last: ProfileId;
  pins: Partial<Record<ProfileId, { salt: string; hash: string }>>;
  /** savedAt ostatnio przejętego zapisu sprzed 0.4 */
  legacy?: Partial<Record<ProfileId, number>>;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** głębokie scalenie: pola brakujące w zapisie dostają wartości domyślne, nieznane są zachowane */
function merge<T>(def: T, src: unknown): T {
  if (!isObj(def) || !isObj(src)) return (src === undefined ? def : src) as T;
  const out: Record<string, unknown> = { ...def };
  for (const k of Object.keys(src)) out[k] = isObj(def[k]) && isObj(src[k]) ? merge(def[k], src[k]) : src[k];
  return out as T;
}

const today = (): string => new Date().toISOString().slice(0, 10);

export function defaultSave(): SaveData {
  return {
    v: 2,
    savedAt: 0,
    money: 0,
    unlockedCars: CARS.filter((c) => c.price === 0).map((c) => c.id),
    currentCar: CARS[0].id,
    coinsDay: today(),
    coinsTaken: [],
    missions: {},
    player: null,
    inCar: null,
    carPos: {},
    activeNav: null,
    stats: { coins: 0, meters: 0, answers: 0, correct: 0 },
    settings: {
      sound: true,
      music: true,
      shadows: true,
      showFps: false,
      gpsLights: true,
      gpsVoice: true,
      graphics: 'auto',
      autoGraphics: '',
      dayCycle: 'auto',
      traffic: 'medium',
      autoLevel: false,
      speech: { voiceEn: '', voiceEs: '', voicePl: '', volume: 1, rate: 0.85, mp3: true, source: 'auto' },
    },
    flags: {},
    levels: { math: 'easy', english: 'easy', spanish: 'easy', road: 'easy' },
    levelStats: {},
    learn: {},
    passes: {},
    learnPaid: [],
    mastery: {},
    tasksDay: { day: '', count: {} },
    carState: {},
    xp: 0,
    achievements: [],
    discovered: [],
    races: {},
    timeOfDay: DAY_START,
    look: { ...DEFAULT_LOOK },
    owned: [],
    daily: { date: '', items: [], bonus: false },
    task: null,
    fallen: {},
  };
}

/** sprawdza i uzupełnia zapis w wersji 1 lub 2; null = to nie jest zapis gry */
export function upgrade(raw: unknown): SaveData | null {
  if (!isObj(raw) || (raw.v !== 1 && raw.v !== 2)) return null;
  if (typeof raw.money !== 'number' || !Array.isArray(raw.unlockedCars)) return null;
  const d = merge(defaultSave(), raw) as SaveData;
  d.look = cleanLook(d.look);
  d.owned = Array.isArray(d.owned) ? d.owned.filter((x) => typeof x === 'string') : [];
  if (d.task && !(isObj(d.task) && typeof d.task.id === 'string')) d.task = null;
  if (!['off', 'low', 'medium', 'high'].includes(d.settings.traffic)) d.settings.traffic = 'medium';
  if (!isObj(d.fallen)) d.fallen = {};
  d.learn = cleanStats(d.learn);
  d.learnPaid = Array.isArray(d.learnPaid) ? d.learnPaid.filter((x) => typeof x === 'string') : [];
  d.mastery = cleanMastery(d.mastery);
  if (!isObj(d.tasksDay) || typeof d.tasksDay.day !== 'string' || !isObj(d.tasksDay.count)) d.tasksDay = { day: '', count: {} };
  if (!isObj(d.levels)) d.levels = defaultSave().levels;
  if (!isObj(d.levelStats)) d.levelStats = {};
  // zapis sprzed 0.4.3 nie ma zaliczeń – przyznajemy je za naprawdę dobre odpowiedzi (patrz rules.ts)
  d.passes = isObj(raw.passes) ? (Object.fromEntries(Object.entries(raw.passes).filter(([, v]) => typeof v === 'number' && v > 0)) as Passes) : grandfather(d.levelStats);
  for (const { id } of SUBJECTS) d.levels[id] = effectiveLevel(d, id);
  // opublikowana wersja zapisywała przewrócone latarnie jako "x,z" → kąt osi obrotu
  const lamps = (d as { fallenLamps?: unknown }).fallenLamps;
  if (isObj(lamps)) for (const [k, a] of Object.entries(lamps)) if (typeof a === 'number') d.fallen[`lamp:${k}`] ??= Math.atan2(-Math.sin(a), Math.cos(a));
  delete (d as { fallenLamps?: unknown }).fallenLamps;
  if (raw.v === 1) {
    d.v = 2;
    // w v1 głos nawigacji był domyślnie wyłączony – nowa nawigacja mówi (można wyciszyć przyciskiem 🔊)
    d.settings.gpsVoice = true;
    // dawne „światła na jezdni” to nie nowa linia trasy – wyłączenie tamtych nie może jej ukryć
    d.settings.gpsLights = true;
    // „wysoka” (na dotyku „średnia”) była domyślną – teraz domyślna jest automatyczna; świadomy wybór niższej zostaje
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    if (d.settings.graphics === 'high' || (coarse && d.settings.graphics === 'medium')) d.settings.graphics = 'auto';
  }
  return d;
}

const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string): boolean {
    try {
      localStorage.setItem(k, v);
      return true;
    } catch {
      return false; // tryb prywatny / brak miejsca
    }
  },
  remove(k: string): void {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

function parse(raw: string | null): SaveData | null {
  if (!raw) return null;
  try {
    return upgrade(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** opublikowana wersja przed 0.4 pamiętała wybranego gracza w karcie przeglądarki */
function oldChoice(): ProfileId {
  try {
    const name = sessionStorage.getItem('kc.profile');
    return PROFILES.find((p) => p.name === name)?.id ?? 'kuba';
  } catch {
    return 'kuba';
  }
}

function readIndex(): ProfileIndex {
  const def: ProfileIndex = { v: 1, last: oldChoice(), pins: {} };
  try {
    const d = JSON.parse(store.get(INDEX_KEY) ?? 'null') as ProfileIndex | null;
    if (d && d.v === 1 && PROFILES.some((p) => p.id === d.last)) return { ...def, ...d };
  } catch {
    /* uszkodzony indeks – wartości domyślne */
  }
  return def;
}

const writeIndex = (i: ProfileIndex) => store.set(INDEX_KEY, JSON.stringify(i));

function markLegacy(id: ProfileId, stamp: number): void {
  const i = readIndex();
  i.legacy = { ...i.legacy, [id]: stamp };
  writeIndex(i);
}

/** zapisy sprzed 0.4 → profile (tylko gdy profil nie ma jeszcze nowego zapisu); zwraca liczbę przeniesionych */
export function migrateLegacy(): number {
  let n = 0;
  for (const { id } of PROFILES) {
    if (store.get(profileKey(id))) continue;
    const old = parse(store.get(LEGACY_KEYS[id]));
    if (!old) continue;
    const stamp = old.savedAt;
    old.savedAt ||= Date.now();
    if (!store.set(profileKey(id), JSON.stringify(old))) continue;
    markLegacy(id, stamp);
    n++;
  }
  return n;
}

/**
 * Po przeniesieniu stara wersja mogła jeszcze coś zapisać (otwarta karta, powrót do niej). Profil od
 * przeniesienia nietknięty → bierze nowszy zapis. Grany już w 0.4 → nowszy trafia do kopii (zwraca true).
 */
function takeOldChanges(id: ProfileId): boolean {
  const raw = store.get(LEGACY_KEYS[id]);
  const old = parse(raw);
  const seen = readIndex().legacy?.[id];
  // bez nowego zapisu nie ma z czym porównywać – stary jest wtedy bieżącym (patrz load)
  if (!old || old.savedAt <= (seen ?? 0) || !store.get(profileKey(id))) return false;
  if (seen && storedAt(id) === seen) {
    if (store.set(profileKey(id), JSON.stringify(old))) markLegacy(id, old.savedAt);
    return false;
  }
  if (!pushBackup(id, 'stara-wersja', raw!)) return false;
  markLegacy(id, old.savedAt);
  return true;
}

/** znacznik czasu zapisu w pamięci przeglądarki (0 = brak albo nieczytelny) */
function storedAt(id: ProfileId): number {
  try {
    return (JSON.parse(store.get(profileKey(id)) ?? 'null') as { savedAt?: number } | null)?.savedAt ?? 0;
  } catch {
    return 0;
  }
}

/** przybliżona „wartość” zapisu – którą kopię można w razie czego poświęcić */
function progressScore(d: SaveData): number {
  const missions = Object.values(d.missions).reduce((a, m) => a + m.done, 0);
  return d.xp + d.money + 200 * Math.max(0, d.unlockedCars.length - 1) + 50 * missions;
}

/** dokłada kopię na początek rodziny; false = nie udało się jej zapisać (wtedy niczego nie nadpisujemy) */
function pushBackup(id: ProfileId, kind: BackupKind, raw: string): boolean {
  const d = parse(raw);
  if (!d) return store.set(`${profileKey(id)}.uszkodzony`, raw);
  if (d.savedAt === 0) return true; // świeży, nigdy niegrany zapis – nie ma czego chronić
  const k = BACKUP_KINDS.find((b) => b.id === kind)!;
  const list = [raw];
  for (let i = 0; i < k.slots; i++) {
    const old = store.get(slotKey(id, k.suffix, i));
    if (old && old !== raw) list.push(old);
  }
  while (list.length > k.slots) {
    const score = list.map((r) => {
      const x = parse(r);
      return x ? progressScore(x) : -1;
    });
    const best = score.indexOf(Math.max(...score));
    let drop = -1;
    for (let i = 1; i < list.length; i++) if (i !== best && (drop < 0 || score[i] <= score[drop])) drop = i;
    list.splice(drop < 0 ? list.length - 1 : drop, 1);
  }
  // od końca: przy braku miejsca źródło każdej kopii zostaje nienaruszone
  for (let i = list.length - 1; i >= 0; i--) if (!store.set(slotKey(id, k.suffix, i), list[i])) return false;
  return true;
}

/** prosty skrót PIN-u (nie jest to zabezpieczenie kryptograficzne – chroni przed pomyłką) */
function pinHash(salt: string, pin: string): string {
  let h = 2166136261;
  for (let r = 0; r < 64; r++)
    for (const c of `${salt}:${pin}:${r}`) {
      h ^= c.charCodeAt(0);
      h = Math.imul(h, 16777619) >>> 0;
    }
  return h.toString(16);
}

export class SaveSystem {
  data: SaveData;
  readonly profile: ProfileId;
  /** główny zapis był uszkodzony – wczytano kopię */
  restoredFromBackup = false;
  /** stara wersja gry zapisała coś po przeniesieniu – trafiło do kopii */
  oldVersionCopy = false;
  /** po imporcie / przywróceniu / nowej grze nic już nie nadpisujemy – strona się przeładuje */
  frozen = false;
  /** inna karta zapisała nowsze postępy */
  conflict = false;
  onConflict?: () => void;
  /** zapis się nie udał (np. brak miejsca) */
  onWriteError?: () => void;
  private dirty = false;
  private timer = 0;
  /** znacznik czasu zapisu, który ta karta zna (wczytała albo sama zapisała) */
  private seen = 0;

  constructor(profile?: ProfileId) {
    migrateLegacy();
    this.profile = profile ?? readIndex().last;
    this.oldVersionCopy = takeOldChanges(this.profile);
    this.data = this.load() ?? defaultSave();
    this.seen = storedAt(this.profile);
    // monety odnawiają się każdego dnia
    if (this.data.coinsDay !== today()) {
      this.data.coinsDay = today();
      this.data.coinsTaken = [];
    }
  }

  /** w pamięci przeglądarki leży zapis nowszy niż ten, który znamy */
  isStale(): boolean {
    return storedAt(this.profile) > this.seen;
  }

  get info(): (typeof PROFILES)[number] {
    return PROFILES.find((p) => p.id === this.profile)!;
  }

  hasSave(): boolean {
    return !!store.get(profileKey(this.profile)) || !!parse(store.get(LEGACY_KEYS[this.profile]));
  }

  private load(): SaveData | null {
    const key = profileKey(this.profile);
    const raw = store.get(key);
    // migracja mogła się nie udać (brak miejsca) – wtedy stary zapis nadal jest postępami tego gracza
    if (!raw) {
      const old = parse(store.get(LEGACY_KEYS[this.profile]));
      if (old) return old;
    }
    const d = parse(raw);
    if (d) {
      // kopia stanu z początku sesji (świeża, pusta gra nie nadpisuje kopii)
      if (d.savedAt > 0) store.set(slotKey(this.profile, 'bak', 0), raw!);
      return d;
    }
    if (raw) store.set(`${key}.uszkodzony`, raw); // nie nadpisujemy uszkodzonych danych bez śladu
    const b = this.backups().sort((x, y) => y.data.savedAt - x.data.savedAt)[0]?.data ?? null;
    if (b) this.restoredFromBackup = true;
    return b;
  }

  /** dostępne kopie zapasowe tego profilu */
  backups(): Backup[] {
    const out: Backup[] = [];
    for (const k of BACKUP_KINDS)
      for (let i = 0; i < k.slots; i++) {
        const data = parse(store.get(slotKey(this.profile, k.suffix, i)));
        if (data) out.push({ id: i ? `${k.id}:${i + 1}` : k.id, label: i ? `${k.label} (starsza)` : k.label, data });
      }
    return out;
  }

  markDirty(): void {
    this.dirty = true;
  }

  save(): boolean {
    if (this.frozen) return false;
    // nowszego zapisu z innej karty nie nadpisujemy
    if (this.isStale()) {
      this.frozen = this.conflict = true;
      this.onConflict?.();
      return false;
    }
    this.data.savedAt = Math.max(Date.now(), this.seen + 1);
    const ok = store.set(profileKey(this.profile), JSON.stringify(this.data));
    if (ok) {
      this.seen = this.data.savedAt;
      this.dirty = false;
    } else this.onWriteError?.();
    return ok;
  }

  /** zapisuje od razu, jeśli coś się zmieniło */
  flush(): void {
    if (this.dirty) this.save();
  }

  /** wołane co klatkę – zapis co ~6 s jeśli coś się zmieniło */
  tick(dt: number): void {
    this.timer += dt;
    if (this.timer > 6) {
      this.timer = 0;
      if (this.dirty) this.save();
    }
  }

  /** zapis do skopiowania przed nadpisaniem (także jeszcze nieprzeniesiony sprzed 0.4) */
  private current(): string | null {
    return store.get(profileKey(this.profile)) ?? store.get(LEGACY_KEYS[this.profile]);
  }

  /** „Nowa gra” – poprzedni zapis zostaje jako kopia; false = brak miejsca, niczego nie zmieniono */
  reset(): boolean {
    const raw = this.current();
    if (raw && !pushBackup(this.profile, 'nowa-gra', raw)) return false;
    const fresh = defaultSave();
    // pusty zapis zamiast usuwania klucza – inaczej stary zapis v1 wróciłby przez migrację
    if (!store.set(profileKey(this.profile), JSON.stringify(fresh))) return false;
    this.data = fresh;
    this.dirty = false;
    this.frozen = true;
    return true;
  }

  /** przywraca wybraną kopię (grę trzeba potem przeładować); obecny stan też trafia do kopii */
  restore(id: BackupId): boolean {
    const b = this.backups().find((x) => x.id === id);
    if (!b) return false;
    const raw = this.current();
    if (raw && !pushBackup(this.profile, 'przywrocenie', raw)) return false;
    return this.replace(b.data);
  }

  /** świadome zastąpienie zapisu (import, przywrócenie) */
  private replace(data: SaveData): boolean {
    const prev = this.data;
    this.data = data;
    this.frozen = false;
    this.seen = storedAt(this.profile);
    const ok = this.save();
    if (ok) this.frozen = true;
    else this.data = prev;
    return ok;
  }

  exportText(): string {
    return JSON.stringify({ format: FORMAT, app: 'KUBA CITY 3D', profile: this.profile, exportedAt: new Date().toISOString(), data: this.data }, null, 1);
  }

  /** sprawdza plik z zapisem (eksport gry albo sam obiekt zapisu) */
  static parseImport(text: string): { data: SaveData; profile: ProfileId | null } | null {
    try {
      const j = JSON.parse(text) as { format?: string; data?: unknown; profile?: ProfileId };
      const data = upgrade(j.format === FORMAT ? j.data : j);
      if (!data) return null;
      return { data, profile: PROFILES.some((p) => p.id === j.profile) ? j.profile! : null };
    } catch {
      return null;
    }
  }

  /** wczytuje zaimportowany zapis do bieżącego profilu (poprzedni zostaje jako kopia) */
  importData(data: SaveData): boolean {
    const raw = this.current();
    if (raw && !pushBackup(this.profile, 'import', raw)) return false;
    return this.replace(data);
  }

  // ---- profile i PIN
  static last(): ProfileId {
    return readIndex().last;
  }

  static setLast(id: ProfileId): void {
    const i = readIndex();
    i.last = id;
    writeIndex(i);
  }

  static summary(id: ProfileId): SaveSummary | null {
    const d = parse(store.get(profileKey(id))) ?? parse(store.get(LEGACY_KEYS[id]));
    return d ? { money: d.money, xp: d.xp, missions: Object.values(d.missions).reduce((a, m) => a + m.done, 0), savedAt: d.savedAt } : null;
  }

  static hasPin(id: ProfileId): boolean {
    return !!readIndex().pins[id];
  }

  static setPin(id: ProfileId, pin: string | null): void {
    const i = readIndex();
    if (!pin) delete i.pins[id];
    else {
      const salt = Math.random().toString(36).slice(2, 10);
      i.pins[id] = { salt, hash: pinHash(salt, pin) };
      SaveSystem.unlock(id);
    }
    writeIndex(i);
  }

  static checkPin(id: ProfileId, pin: string): boolean {
    const p = readIndex().pins[id];
    return !p || p.hash === pinHash(p.salt, pin);
  }

  /** po „Zapisz i wyjdź” PIN trzeba podać od nowa */
  static lockAll(): void {
    try {
      sessionStorage.removeItem(UNLOCKED_KEY);
    } catch {
      /* ignore */
    }
  }

  /** PIN podany w tej karcie przeglądarki – nie pytamy drugi raz */
  static unlock(id: ProfileId): void {
    try {
      const list = new Set(JSON.parse(sessionStorage.getItem(UNLOCKED_KEY) ?? '[]') as string[]);
      list.add(id);
      sessionStorage.setItem(UNLOCKED_KEY, JSON.stringify([...list]));
    } catch {
      /* ignore */
    }
  }

  static isUnlocked(id: ProfileId): boolean {
    if (!SaveSystem.hasPin(id)) return true;
    try {
      return (JSON.parse(sessionStorage.getItem(UNLOCKED_KEY) ?? '[]') as string[]).includes(id);
    } catch {
      return false;
    }
  }
}
