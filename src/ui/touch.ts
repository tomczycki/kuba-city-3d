/**
 * Sterowanie dotykowe (telefon, tablet): gałka i przyciski pieszo, kierownica i pedały w aucie,
 * obracanie kamery palcem i zoom dwoma palcami. Zdarzenia pointer – działa wiele palców naraz.
 */
import type { Input } from '../core/input';

export type TouchMode = 'foot' | 'car' | null;

interface Btn {
  id: string;
  icon: string;
  label: string;
  key: string;
  /** hold – trzymany, tap – jedno naciśnięcie, toggle – włącz / wyłącz */
  type: 'hold' | 'tap' | 'toggle';
  mode: 'foot' | 'car' | 'both';
}

const BUTTONS: Btn[] = [
  { id: 'tJump', icon: '⤒', label: 'Skok', key: 'space', type: 'tap', mode: 'foot' },
  { id: 'tRun', icon: '🏃', label: 'Bieg', key: 'shift', type: 'toggle', mode: 'foot' },
  { id: 'tLeft', icon: '◀', label: '', key: 'a', type: 'hold', mode: 'car' },
  { id: 'tRight', icon: '▶', label: '', key: 'd', type: 'hold', mode: 'car' },
  { id: 'tGas', icon: '▲', label: 'Gaz', key: 'w', type: 'hold', mode: 'car' },
  { id: 'tBrake', icon: '▼', label: 'Hamulec', key: 's', type: 'hold', mode: 'car' },
  { id: 'tHand', icon: '✋', label: 'Ręczny', key: 'space', type: 'hold', mode: 'car' },
  { id: 'tExit', icon: '🚪', label: 'Wysiądź', key: 'e', type: 'tap', mode: 'car' },
  { id: 'tCam', icon: '📷', label: '', key: 'c', type: 'tap', mode: 'both' },
];

const JOY_R = 56;

export class TouchControls {
  /** czy to urządzenie dotykowe (włącza się też po pierwszym dotknięciu) */
  active = false;
  private mode: TouchMode = null;
  private root = document.createElement('div');
  private zone = document.createElement('div');
  private base = document.createElement('div');
  private knob = document.createElement('div');
  private joy: { id: number; x: number; y: number } | null = null;
  private runOn = false;
  private held = new Map<string, number>();
  private fingers = new Map<number, { x: number; y: number }>();

  constructor(
    private input: Input,
    canvas: HTMLCanvasElement,
    private onEnable: () => void,
  ) {
    this.build();
    this.bindCamera(canvas);
    this.bindJoystick();
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch') this.enable();
      },
      { capture: true },
    );
    // przytrzymanie palca nie może otwierać menu, a gesty iOS nie mogą powiększać strony
    document.addEventListener('contextmenu', (e) => {
      if (this.active) e.preventDefault();
    });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    // prompt „wsiądź / porozmawiaj” działa jak przycisk
    document.getElementById('prompt')!.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      e.preventDefault();
      this.input.tap('e');
    });
    if (window.matchMedia('(pointer: coarse)').matches) this.enable();
  }

  private enable(): void {
    if (this.active) return;
    this.active = true;
    document.body.classList.add('touch');
    this.onEnable();
  }

  private build(): void {
    this.root.id = 'touch';
    this.root.className = 'hidden';
    this.zone.id = 'joyZone';
    this.base.id = 'joyBase';
    this.knob.id = 'joyKnob';
    this.base.appendChild(this.knob);
    this.zone.appendChild(this.base);
    this.root.appendChild(this.zone);
    for (const b of BUTTONS) {
      const el = document.createElement('button');
      el.type = 'button';
      el.id = b.id;
      el.className = `tbtn m-${b.mode}`;
      el.setAttribute('aria-label', b.label || b.icon);
      el.innerHTML = `<span>${b.icon}</span>${b.label ? `<small>${b.label}</small>` : ''}`;
      this.bindButton(el, b);
      this.root.appendChild(el);
    }
    document.body.appendChild(this.root);
  }

  private bindButton(el: HTMLButtonElement, b: Btn): void {
    const release = (e: PointerEvent) => {
      if (this.held.get(b.id) !== e.pointerId) return;
      this.held.delete(b.id);
      el.classList.remove('down');
      if (b.type === 'hold') this.input.hold(b.key, false);
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.held.set(b.id, e.pointerId);
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* np. zdarzenie syntetyczne */
      }
      el.classList.add('down');
      if (b.type === 'hold') this.input.hold(b.key, true);
      else if (b.type === 'tap') this.input.tap(b.key);
      else {
        this.runOn = !this.runOn;
        el.classList.toggle('on', this.runOn);
        this.input.hold(b.key, this.runOn);
      }
      if (navigator.vibrate && b.type !== 'hold') navigator.vibrate(8);
    });
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
  }

  private bindJoystick(): void {
    const z = this.zone;
    const move = (e: PointerEvent) => {
      const j = this.joy;
      if (!j || j.id !== e.pointerId) return;
      let dx = e.clientX - j.x,
        dy = e.clientY - j.y;
      const m = Math.hypot(dx, dy);
      if (m > JOY_R) {
        dx *= JOY_R / m;
        dy *= JOY_R / m;
      }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.input.stick.x = dx / JOY_R;
      this.input.stick.y = -dy / JOY_R;
      this.input.stick.active = true;
    };
    const end = (e: PointerEvent) => {
      if (this.joy?.id !== e.pointerId) return;
      this.resetJoystick();
    };
    z.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.joy) return;
      try {
        z.setPointerCapture(e.pointerId);
      } catch {
        /* zdarzenie syntetyczne */
      }
      // gałka pojawia się pod kciukiem (w granicach strefy)
      const r = z.getBoundingClientRect();
      const half = this.base.offsetWidth / 2;
      const x = Math.max(r.left + half, Math.min(r.right - half, e.clientX));
      const y = Math.max(r.top + half, Math.min(r.bottom - half, e.clientY));
      this.base.style.left = `${x - r.left - half}px`;
      this.base.style.top = `${y - r.top - half}px`;
      this.base.style.bottom = 'auto';
      this.base.classList.add('on');
      this.joy = { id: e.pointerId, x, y };
      move(e);
    });
    z.addEventListener('pointermove', move);
    z.addEventListener('pointerup', end);
    z.addEventListener('pointercancel', end);
    z.addEventListener('lostpointercapture', end);
  }

  private resetJoystick(): void {
    this.joy = null;
    this.input.stick.x = this.input.stick.y = 0;
    this.input.stick.active = false;
    this.knob.style.transform = '';
    this.base.style.left = this.base.style.top = this.base.style.bottom = '';
    this.base.classList.remove('on');
  }

  /** przeciąganie po mieście obraca kamerę, dwa palce przybliżają */
  private bindCamera(canvas: HTMLCanvasElement): void {
    const pinch = () => {
      const [a, b] = [...this.fingers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* zdarzenie syntetyczne */
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = this.fingers.get(e.pointerId);
      if (!p || !this.input.enabled) return;
      if (this.fingers.size === 1) {
        this.input.mouseDX += (e.clientX - p.x) * 1.2;
        this.input.mouseDY += (e.clientY - p.y) * 0.8;
        p.x = e.clientX;
        p.y = e.clientY;
      } else if (this.fingers.size === 2) {
        const before = pinch();
        p.x = e.clientX;
        p.y = e.clientY;
        this.input.wheel += (before - pinch()) / 40;
      }
    });
    const up = (e: PointerEvent) => this.fingers.delete(e.pointerId);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('lostpointercapture', up);
  }

  /** po input.clear() w trakcie gry: trzymane przyciski działają dalej (np. gaz przy starcie wyścigu) */
  reapply(): void {
    for (const b of BUTTONS) if (b.type === 'hold' && this.held.has(b.id)) this.input.hold(b.key, true);
  }

  /** puszcza wszystko (np. gdy otwiera się okno) */
  private releaseAll(): void {
    for (const b of BUTTONS) if (b.type === 'hold') this.input.hold(b.key, false);
    this.input.hold('shift', false);
    this.held.clear();
    this.root.querySelectorAll('.down').forEach((el) => el.classList.remove('down'));
    this.fingers.clear();
    this.resetJoystick();
  }

  /** wołane co klatkę: które przyciski pokazać */
  setMode(mode: TouchMode): void {
    if (!this.active) mode = null;
    if (mode !== this.mode) {
      this.releaseAll();
      this.mode = mode;
      this.root.classList.toggle('hidden', !mode);
      this.root.dataset.mode = mode ?? '';
    }
    // bieg włączony przyciskiem trzyma się po zamknięciu okien
    if (mode === 'foot' && this.runOn && !this.input.isDown('shift')) this.input.hold('shift', true);
  }
}
