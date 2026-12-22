/** Obsługa klawiatury, myszy (przeciąganie = obrót kamery) i sterowania dotykowego (wirtualne klawisze, gałka). */
export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  /** klawisze trzymane przyciskami na ekranie dotykowym */
  private vdown = new Set<string>();
  /** gałka na ekranie: x – w prawo, y – do przodu (-1..1) */
  readonly stick = { x: 0, y: 0, active: false };
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  enabled = true;
  private dragging = false;

  constructor(canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const k = this.norm(e);
      if (['space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) e.preventDefault();
      if (!this.down.has(k)) this.pressed.add(k);
      this.down.add(k);
    });
    window.addEventListener('keyup', (e) => this.down.delete(this.norm(e)));
    window.addEventListener('blur', () => this.down.clear());
    canvas.addEventListener('mousedown', () => (this.dragging = true));
    window.addEventListener('mouseup', () => (this.dragging = false));
    window.addEventListener('mousemove', (e) => {
      if (this.dragging && this.enabled) {
        this.mouseDX += e.movementX;
        this.mouseDY += e.movementY;
      }
    });
    canvas.addEventListener('wheel', (e) => {
      this.wheel += Math.sign(e.deltaY);
      e.preventDefault();
    }, { passive: false });
  }

  private norm(e: KeyboardEvent): string {
    if (e.code === 'Space') return 'space';
    if (e.code.startsWith('Key')) return e.code.slice(3).toLowerCase();
    if (e.code.startsWith('Shift')) return 'shift';
    return e.code.toLowerCase();
  }

  isDown(k: string): boolean {
    return this.down.has(k) || this.vdown.has(k);
  }
  /** przycisk dotykowy trzymany / puszczony */
  hold(k: string, on: boolean): void {
    if (!on) {
      this.vdown.delete(k);
      return;
    }
    if (!this.enabled) return;
    if (!this.isDown(k)) this.pressed.add(k);
    this.vdown.add(k);
  }
  /** jednorazowe „naciśnięcie” z ekranu dotykowego */
  tap(k: string): void {
    if (this.enabled) this.pressed.add(k);
  }
  /** true tylko w klatce, w której klawisz został wciśnięty */
  wasPressed(k: string): boolean {
    return this.pressed.has(k);
  }
  /** oś: -1..1 */
  axis(neg: string[], pos: string[]): number {
    const n = neg.some((k) => this.isDown(k)) ? 1 : 0;
    const p = pos.some((k) => this.isDown(k)) ? 1 : 0;
    return p - n;
  }
  endFrame(): void {
    this.pressed.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
  }
  clear(): void {
    this.down.clear();
    this.pressed.clear();
    this.vdown.clear();
    this.stick.x = this.stick.y = 0;
    this.stick.active = false;
  }
}
