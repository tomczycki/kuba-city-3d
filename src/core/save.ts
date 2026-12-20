import { CARS } from '../config/cars';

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
  settings: { sound: boolean; music: boolean; shadows: boolean };
  flags: Record<string, boolean>;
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
    settings: { sound: true, music: true, shadows: true },
    flags: {},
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
      return { ...defaultSave(), ...d, settings: { ...defaultSave().settings, ...d.settings } };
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
