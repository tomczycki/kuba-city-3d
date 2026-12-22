/**
 * Poziomy grafiki i tryb automatyczny. „Automatyczna” dobiera poziom do urządzenia, a potem dostraja
 * najpierw rozdzielczość, a dopiero gdy to nie wystarcza – poziom. Zmiany są rzadkie (okna pomiaru
 * i odstępy), a po obniżeniu poziomu gra nie wraca do wyższego w tej sesji – obraz nie „pływa”.
 */
export type Quality = 'low' | 'medium' | 'high';
export type QualitySetting = 'auto' | Quality;

export const LEVEL_ORDER: Quality[] = ['low', 'medium', 'high'];

export interface QualityProfile {
  /** zakres gęstości renderowania (piksele gry na piksel CSS) */
  minScale: number;
  maxScale: number;
  shadows: boolean;
  shadowSize: number;
  /** co ile klatek odświeżać mapę cieni */
  shadowEvery: number;
  /** promień, w którym bryły miasta rzucają cień */
  shadowRadius: number;
  /** od tej odległości drzewa rysowane są w uproszczeniu */
  lodDistance: number;
  bloom: boolean;
  bloomScale: number;
  bloomKernel: number;
  fxaa: boolean;
  vignette: boolean;
  fx: number;
}

export function profileFor(q: Quality, dpr: number): QualityProfile {
  if (q === 'high')
    return { minScale: Math.min(dpr, 1.1), maxScale: Math.min(dpr, 1.75), shadows: true, shadowSize: 2048, shadowEvery: 1, shadowRadius: 100, lodDistance: 105, bloom: true, bloomScale: 0.5, bloomKernel: 48, fxaa: true, vignette: true, fx: 1 };
  if (q === 'medium')
    return { minScale: Math.min(dpr, 0.9), maxScale: Math.min(dpr, 1.25), shadows: true, shadowSize: 1024, shadowEvery: 2, shadowRadius: 80, lodDistance: 70, bloom: true, bloomScale: 0.25, bloomKernel: 24, fxaa: true, vignette: true, fx: 0.7 };
  return { minScale: 0.65, maxScale: 0.85, shadows: false, shadowSize: 512, shadowEvery: 4, shadowRadius: 0, lodDistance: 45, bloom: false, bloomScale: 0.25, bloomKernel: 16, fxaa: false, vignette: false, fx: 0.4 };
}

export interface DeviceHint {
  /** ekran dotykowy o małej przekątnej lub tablet */
  mobile: boolean;
  cores: number;
  /** GB wg przeglądarki (0 = nieznane) */
  memory: number;
}

export function detectDevice(): DeviceHint {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const touch = 'ontouchstart' in window || nav.maxTouchPoints > 0;
  return { mobile: touch && Math.min(screen.width, screen.height) < 1100, cores: nav.hardwareConcurrency || 4, memory: nav.deviceMemory ?? 0 };
}

export function initialLevel(d: DeviceHint): Quality {
  if (!d.mobile) return d.cores >= 4 ? 'high' : 'medium';
  if (d.cores <= 4 || (d.memory > 0 && d.memory <= 3)) return 'low';
  return 'medium';
}

const SLOW_MS = 36;
const FAST_MS = 19;
const WINDOW_MS = 2500;

export class AutoQuality {
  level: Quality;
  scale: number;
  /** najwyższy dozwolony poziom w tej sesji (spada po obniżeniu) */
  private ceiling: Quality = 'high';
  private sum = 0;
  private frames = 0;
  private time = 0;
  private skip = 1;
  private slow = 0;
  private fast = 0;

  constructor(start: Quality, private dpr: number) {
    this.level = start;
    this.scale = profileFor(start, dpr).maxScale;
  }

  /** wołane co klatkę; true = poziom lub rozdzielczość się zmieniły */
  sample(ms: number): boolean {
    if (ms > 250) return false; // przełączanie kart, chwilowe zacięcie
    this.sum += ms;
    this.frames++;
    this.time += ms;
    if (this.time < WINDOW_MS) return false;
    const avg = this.sum / this.frames;
    this.sum = this.frames = this.time = 0;
    if (this.skip > 0) {
      this.skip--;
      return false;
    }
    const p = profileFor(this.level, this.dpr);
    const i = LEVEL_ORDER.indexOf(this.level);
    if (avg > SLOW_MS) {
      this.fast = 0;
      this.slow++;
      if (this.scale > p.minScale + 0.01) {
        this.scale = Math.max(p.minScale, this.scale - 0.15);
        this.skip = 1;
        return true;
      }
      if (this.slow >= 2 && i > 0) {
        this.level = LEVEL_ORDER[i - 1];
        this.ceiling = this.level;
        this.scale = profileFor(this.level, this.dpr).maxScale;
        this.slow = 0;
        this.skip = 2;
        return true;
      }
      return false;
    }
    this.slow = 0;
    if (avg >= FAST_MS) {
      this.fast = 0;
      return false;
    }
    this.fast++;
    if (this.fast >= 4 && this.scale < p.maxScale - 0.01) {
      this.scale = Math.min(p.maxScale, this.scale + 0.1);
      this.fast = 0;
      this.skip = 1;
      return true;
    }
    if (this.fast >= 10 && i < LEVEL_ORDER.indexOf(this.ceiling)) {
      this.level = LEVEL_ORDER[i + 1];
      const np = profileFor(this.level, this.dpr);
      this.scale = Math.max(np.minScale, Math.min(this.scale, np.maxScale));
      this.fast = 0;
      this.skip = 2;
      return true;
    }
    return false;
  }
}
