import { CARS } from '../config/cars';
import type { LevelId, Subject } from '../config/difficulty';

const KEY = 'kubacity3d.save.v1';

export interface MissionProgress {
  done: number; // ile razy ukończono
  bestStars: number;
  correct: number; // suma poprawnych odpowiedzi
}

export interface SaveData {
  v: 1;
  money: number;
  unlockedCars: string[];
  currentCar: string;
  coinsDay: string;
  coinsTaken: number[];
  missions: Record<string, MissionProgress>;
  player: { x: number; z: number; yaw: number } | null;
  inCar: string | null;
  carPos: Record<string, { x: number; z: number; yaw: number }>;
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
    v: 1,
    money: 0,
    unlockedCars: CARS.filter((c) => c.price === 0).map((c) => c.id),
    currentCar: CARS[0].id,
    coinsDay: today(),
    coinsTaken: [],
    missions: {},
    player: null,
    inCar: null,
    carPos: {},
    stats: { coins: 0, meters: 0, answers: 0, correct: 0 },
    settings: {
      sound: true,
      music: true,
      shadows: true,
      showFps: false,
      gpsLights: true,
      gpsVoice: false,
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

export class SaveSystem {
  data: SaveData;
  private dirty = false;
  private timer = 0;

  constructor() {
    this.data = this.load() ?? defaultSave();
    // monety odnawiają się każdego dnia
    if (this.data.coinsDay !== today()) {
      this.data.coinsDay = today();
      this.data.coinsTaken = [];
    }
  }

  hasSave(): boolean {
    try {
      return !!localStorage.getItem(KEY);
    } catch {
      return false;
    }
  }

  private load(): SaveData | null {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const d = JSON.parse(raw) as SaveData;
      if (d.v !== 1) return null;
      return merge(defaultSave(), d) as SaveData; // stare zapisy dostają wartości domyślne nowych pól
    } catch {
      return null;
    }
  }

  markDirty(): void {
    this.dirty = true;
  }

  save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
      this.dirty = false;
    } catch {
      /* tryb prywatny / brak miejsca – ignorujemy */
    }
  }

  /** wołane co klatkę – zapis co ~6 s jeśli coś się zmieniło */
  tick(dt: number): void {
    this.timer += dt;
    if (this.timer > 6) {
      this.timer = 0;
      if (this.dirty) this.save();
    }
  }

  reset(): void {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    this.data = defaultSave();
  }
}
