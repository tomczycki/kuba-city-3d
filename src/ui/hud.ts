/** Interfejs: pieniądze, prędkość, cel, podpowiedzi, powiadomienia. */
export class Hud {
  private $ = (id: string) => document.getElementById(id)!;
  private money = this.$('money');
  private moneyVal = this.$('moneyVal');
  private coinsLeft = this.$('coinsLeftVal');
  private obj = this.$('objText');
  private street = this.$('street');
  private speedVal = this.$('speedVal');
  private speedBar = this.$('speedBar').firstElementChild as HTMLElement;
  private speedMode = this.$('speedMode');
  private speedo = this.$('speedo');
  private promptEl = this.$('prompt');
  private toasts = this.$('toasts');
  private floaters = this.$('floaters');
  private carHp = this.$('carHp');
  private carHpBar = this.carHp.querySelector('i') as HTMLElement;
  private carHpTxt = this.carHp.querySelector('b') as HTMLElement;
  private carHpLabel = this.carHp.querySelector('small') as HTMLElement;
  private lastHp = '';
  private shown = 0;
  private lastPrompt = '';
  private lastObj = '';
  private lastStreet = '';
  private dayIco = this.$('dayIco');

  readonly root = this.$('hud');

  show(v: boolean): void {
    this.root.classList.toggle('hidden', !v);
  }

  /** ikona pory dnia w pasku poziomu */
  setPhase(icon: string, label: string): void {
    this.dayIco.textContent = icon;
    this.dayIco.title = label;
  }

  setMoney(total: number, delta = 0): void {
    if (delta > 0) {
      const f = document.createElement('div');
      f.className = 'fl';
      f.textContent = `+${delta}`;
      this.floaters.appendChild(f);
      setTimeout(() => f.remove(), 1000);
      this.money.classList.remove('bump');
      void this.money.offsetWidth;
      this.money.classList.add('bump');
    }
    this.shown = total;
    this.moneyVal.textContent = String(total);
  }

  setCoinsLeft(n: number): void {
    this.coinsLeft.textContent = String(n);
  }

  setSpeed(kmh: number, ratio: number, inCar: boolean): void {
    this.speedVal.textContent = String(Math.round(kmh));
    this.speedBar.style.width = `${Math.min(100, ratio * 100)}%`;
    this.speedMode.textContent = inCar ? '🚗' : '🚶';
    this.speedo.classList.toggle('walking', !inCar);
  }

  /** wskaźnik sprawności auta obok prędkościomierza (null = pieszo) */
  setCarHp(hp: number | null, label = '', color = '#2bb673'): void {
    const key = hp === null ? '' : `${hp}|${label}`;
    if (key === this.lastHp) return;
    this.lastHp = key;
    this.carHp.classList.toggle('hidden', hp === null);
    if (hp === null) return;
    this.carHpBar.style.width = `${hp}%`;
    this.carHpBar.style.background = color;
    this.carHpTxt.textContent = `${hp}%`;
    this.carHpLabel.textContent = label;
    this.carHp.classList.toggle('low', hp <= 25);
  }

  floatText(text: string, color = '#e63946'): void {
    const f = document.createElement('div');
    f.className = 'fl hit';
    f.style.color = color;
    f.textContent = text;
    this.floaters.appendChild(f);
    setTimeout(() => f.remove(), 1400);
  }

  setObjective(t: string): void {
    if (t === this.lastObj) return;
    this.lastObj = t;
    this.obj.innerHTML = t;
  }

  setStreet(name: string | null): void {
    const t = name ? `📍 ${name}` : '';
    if (t === this.lastStreet) return;
    this.lastStreet = t;
    this.street.textContent = t;
    this.street.style.visibility = name ? 'visible' : 'hidden';
  }

  prompt(html: string | null): void {
    const v = html ?? '';
    if (v === this.lastPrompt) return;
    this.lastPrompt = v;
    this.promptEl.classList.toggle('hidden', !html);
    if (html) this.promptEl.innerHTML = html;
  }

  toast(text: string, kind: 'info' | 'good' | 'bad' = 'info'): void {
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    t.textContent = text;
    this.toasts.appendChild(t);
    setTimeout(() => t.remove(), 3800);
    while (this.toasts.children.length > 3) this.toasts.firstElementChild?.remove();
  }
}
