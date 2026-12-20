/**
 * Logika uszkodzeń samochodu (bez zależności od silnika 3D – łatwa do testowania).
 * Każde auto ma 100 punktów sprawności. Kontakt z przeszkodą zlicza się RAZ (okno zbierania szczytu siły).
 */
export type ImpactZone = 'front' | 'rear' | 'left' | 'right';
export type Severity = 'scratch' | 'light' | 'medium' | 'strong';

export interface ImpactResult {
  points: number;
  severity: Severity;
  zone: ImpactZone;
  dv: number;
}

const ZONE_FACTOR: Record<ImpactZone, number> = { front: 1.1, left: 0.9, right: 0.9, rear: 0.8 };

/** punkty sprawności z siły uderzenia (dv = nagły spadek prędkości w m/s) i miejsca uderzenia */
export function impactPoints(dv: number, zone: ImpactZone): ImpactResult | null {
  const e = dv * ZONE_FACTOR[zone];
  if (e < 1.2) return null;
  let severity: Severity;
  let points: number;
  if (e < 2.5) {
    severity = 'scratch';
    points = e < 1.8 ? 0 : e < 2.2 ? 1 : 2; // delikatne otarcie 0–2
  } else if (e < 6) {
    severity = 'light';
    points = 3 + Math.min(4, Math.floor(((e - 2.5) / 3.5) * 5)); // lekkie 3–7
  } else if (e < 12) {
    severity = 'medium';
    points = 8 + Math.min(7, Math.floor(((e - 6) / 6) * 8)); // średnie 8–15
  } else {
    severity = 'strong';
    points = 16 + Math.min(14, Math.floor(((e - 12) / 12) * 15)); // silne 16–30
  }
  return { points, severity, zone, dv };
}

/**
 * Wykrywa pojedyncze zderzenia: pierwsza wartość dv > próg otwiera okno 0,12 s (zbieramy szczyt),
 * potem naliczamy szkodę JEDEN raz i blokujemy kolejne naliczenia do końca kontaktu
 * (ciągłe ocieranie o ścianę lub parkowanie nie niszczy auta).
 */
export class ContactTracker {
  private state: 'idle' | 'collect' | 'locked' = 'idle';
  private peak = 0;
  private zone: ImpactZone = 'front';
  private timer = 0;
  private quiet = 0;
  private lockedPeak = 0;

  update(dt: number, dv: number, zone: ImpactZone): ImpactResult | null {
    switch (this.state) {
      case 'idle':
        if (dv >= 1.0) {
          this.state = 'collect';
          this.peak = dv;
          this.zone = zone;
          this.timer = 0.12;
        }
        return null;
      case 'collect': {
        if (dv > this.peak) {
          this.peak = dv;
          this.zone = zone;
        }
        this.timer -= dt;
        if (this.timer > 0) return null;
        this.state = 'locked';
        this.lockedPeak = this.peak;
        this.quiet = 0;
        return impactPoints(this.peak, this.zone);
      }
      default:
        if (dv >= 0.4) {
          this.quiet = 0;
          // wyraźnie silniejsze, osobne uderzenie w trakcie kontaktu
          if (dv > Math.max(3.5, this.lockedPeak * 1.8)) {
            this.state = 'collect';
            this.peak = dv;
            this.zone = zone;
            this.timer = 0.1;
          }
        } else {
          this.quiet += dt;
          if (this.quiet >= 0.45) this.state = 'idle';
        }
        return null;
    }
  }
}

export interface Perf {
  speed: number; // mnożnik prędkości maks.
  accel: number;
  /** maksymalna prędkość bezwzględna (m/s) w trybie awaryjnym, lub null */
  cap: number | null;
  label: string;
  color: string;
}

/** wpływ stanu technicznego na jazdę */
export function perfFor(hp: number): Perf {
  if (hp >= 76) return { speed: 1, accel: 1, cap: null, label: 'Pełna sprawność', color: '#2bb673' };
  if (hp >= 51) return { speed: 0.93, accel: 0.88, cap: null, label: 'Lekko uszkodzony', color: '#9bd23c' };
  if (hp >= 26) return { speed: 0.78, accel: 0.7, cap: null, label: 'Uszkodzony', color: '#ffb703' };
  if (hp >= 1) return { speed: 0.5, accel: 0.5, cap: null, label: 'Tryb awaryjny', color: '#ff6b2c' };
  return { speed: 0.2, accel: 0.4, cap: 4.5, label: 'Wezwij pomoc drogową!', color: '#e63946' };
}

/** poziom wizualnych uszkodzeń (0–5) – zgodny z gfx/carModel.damageTier */
export function damageTierOf(hp: number): number {
  return hp >= 92 ? 0 : hp >= 80 ? 1 : hp >= 65 ? 2 : hp >= 45 ? 3 : hp >= 25 ? 4 : 5;
}
