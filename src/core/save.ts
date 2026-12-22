/**
 * Zapisy gry: trzy profile (Kuba, Tata, Gość), każdy w osobnym kluczu localStorage, z kopią zapasową,
 * eksportem i importem do pliku oraz opcjonalnym PIN-em (ochrona przed przypadkową zmianą, nie zabezpieczenie).
 * Stary zapis (kubacity3d.save.v1) trafia do profilu Kuby; oryginału nigdy nie usuwamy.
 * Wszystko zostaje w tej przeglądarce – inne urządzenie nie ma dostępu do postępów.
 */
import { CARS } from '../config/cars';
import type { LevelId, Subject } from '../config/difficulty';
import type { NavTarget } from '../nav/navigation';

export type ProfileId = 'kuba' | 'tata' | 'gosc';
export const PROFILES: readonly { id: ProfileId; name: string; icon: string }[] = [
  { id: 'kuba', name: 'Kuba', icon: '🧒' },
  { id: 'tata', name: 'Tata', icon: '👨' },
  { id: 'gosc', name: 'Gość', icon: '🙂' },
];

export const LEGACY_KEY = 'kubacity3d.save.v1';
export const INDEX_KEY = 'kubacity3d.profiles.v1';
export const profileKey = (id: ProfileId) => `kubacity3d.profile.${id}.v2`;
/** kopie: poprzednia sesja, przed „Nową grą” i przed importem */
const BACKUPS = [
  { id: 'sesja', label: 'Z początku tej gry' },
  { id: 'nowa-gra', label: 'Sprzed „Nowej gry”' },
  { id: 'import', label: 'Sprzed importu' },
] as const;
export type BackupId = (typeof BACKUPS)[number]['id'];
const backupKeys = (id: ProfileId) => [`${profileKey(id)}.bak`, `${profileKey(id)}.przed-nowa-gra`, `${profileKey(id)}.przed-importem`];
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
    graphics: 'low' | 'medium' | 'high';
    autoLevel: boolean;
    speech: { voiceEn: string; voiceEs: string; voicePl: string; volume: number; rate: number; mp3: boolean };
  };
  flags: Record<string, boolean>;
  /** v0.2: poziom trudności dla każdego przedmiotu */
  levels: Record<Subject, LevelId>;
  /** statystyki odpowiedzi: klucz `${przedmiot}:${poziom}` */
  levelStats: Record<string, { answers: number; correct: number; missions: number }>;
  /** v0.2: stan techniczny i tuning każdego auta */
  carState: Record<string, CarSave>;
  /** v0.2: doświadczenie, osiągnięcia, odkryte miejsca, rekordy wyścigów */
  xp: number;
  achievements: string[];
  discovered: string[];
  races: Record<string, { best: number; medal: number }>;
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
      graphics: 'high',
      autoLevel: false,
      speech: { voiceEn: '', voiceEs: '', voicePl: '', volume: 1, rate: 0.85, mp3: true },
    },
    flags: {},
    levels: { math: 'easy', english: 'easy', spanish: 'easy' },
    levelStats: {},
    carState: {},
    xp: 0,
    achievements: [],
    discovered: [],
    races: {},
  };
}

/** sprawdza i uzupełnia zapis w wersji 1 lub 2; null = to nie jest zapis gry */
export function upgrade(raw: unknown): SaveData | null {
  if (!isObj(raw) || (raw.v !== 1 && raw.v !== 2)) return null;
  if (typeof raw.money !== 'number' || !Array.isArray(raw.unlockedCars)) return null;
  const d = merge(defaultSave(), raw) as SaveData;
  if (raw.v === 1) {
    d.v = 2;
    // w v1 głos nawigacji był domyślnie wyłączony – nowa nawigacja mówi (można wyciszyć przyciskiem 🔊)
    d.settings.gpsVoice = true;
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

function readIndex(): ProfileIndex {
  const def: ProfileIndex = { v: 1, last: 'kuba', pins: {} };
  try {
    const d = JSON.parse(store.get(INDEX_KEY) ?? 'null') as ProfileIndex | null;
    if (d && d.v === 1 && PROFILES.some((p) => p.id === d.last)) return { ...def, ...d };
  } catch {
    /* uszkodzony indeks – wartości domyślne */
  }
  return def;
}

const writeIndex = (i: ProfileIndex) => store.set(INDEX_KEY, JSON.stringify(i));

/** stary zapis sprzed profili → profil Kuby (tylko gdy Kuba nie ma jeszcze zapisu) */
export function migrateLegacy(): boolean {
  if (store.get(profileKey('kuba'))) return false;
  const old = parse(store.get(LEGACY_KEY));
  if (!old) return false;
  old.savedAt = Date.now();
  return store.set(profileKey('kuba'), JSON.stringify(old));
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
  /** po imporcie / przywróceniu / nowej grze nic już nie nadpisujemy – strona się przeładuje */
  frozen = false;
  private dirty = false;
  private timer = 0;

  constructor(profile?: ProfileId) {
    migrateLegacy();
    this.profile = profile ?? readIndex().last;
    this.data = this.load() ?? defaultSave();
    // monety odnawiają się każdego dnia
    if (this.data.coinsDay !== today()) {
      this.data.coinsDay = today();
      this.data.coinsTaken = [];
    }
  }

  get info(): (typeof PROFILES)[number] {
    return PROFILES.find((p) => p.id === this.profile)!;
  }

  hasSave(): boolean {
    return !!store.get(profileKey(this.profile));
  }

  private load(): SaveData | null {
    const key = profileKey(this.profile);
    const raw = store.get(key);
    const d = parse(raw);
    if (d) {
      // kopia stanu z początku sesji (świeża, pusta gra nie nadpisuje kopii)
      if (d.savedAt > 0) store.set(backupKeys(this.profile)[0], raw!);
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
    BACKUPS.forEach((b, i) => {
      const data = parse(store.get(backupKeys(this.profile)[i]));
      if (data) out.push({ ...b, data });
    });
    return out;
  }

  markDirty(): void {
    this.dirty = true;
  }

  save(): boolean {
    if (this.frozen) return false;
    this.data.savedAt = Date.now();
    const ok = store.set(profileKey(this.profile), JSON.stringify(this.data));
    if (ok) this.dirty = false;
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

  /** „Nowa gra” – poprzedni zapis zostaje jako kopia */
  reset(): void {
    const raw = store.get(profileKey(this.profile));
    if (raw) store.set(backupKeys(this.profile)[1], raw);
    this.data = defaultSave();
    // pusty zapis zamiast usuwania klucza – inaczej stary zapis v1 wróciłby przez migrację
    store.set(profileKey(this.profile), JSON.stringify(this.data));
    this.dirty = false;
    this.frozen = true;
  }

  /** przywraca wybraną kopię (grę trzeba potem przeładować) */
  restore(id: BackupId): boolean {
    const b = this.backups().find((x) => x.id === id);
    if (!b) return false;
    this.data = b.data;
    const ok = this.save();
    this.frozen = true;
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
    const raw = store.get(profileKey(this.profile));
    if (raw) store.set(backupKeys(this.profile)[2], raw);
    this.data = data;
    const ok = this.save();
    this.frozen = true;
    return ok;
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
    const d = parse(store.get(profileKey(id))) ?? (id === 'kuba' ? parse(store.get(LEGACY_KEY)) : null);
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
