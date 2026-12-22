/** Panel nawigacji: duża strzałka, komunikat, odległość do skrętu i do celu, głos, anulowanie. */
import type { NavInfo, NavTarget } from '../nav/navigation';
import type { TurnDir } from '../nav/roadGraph';

type Icon = 'straight' | 'left' | 'right' | 'uturn' | 'park' | 'flag';

const PATHS: Record<Exclude<Icon, 'left' | 'park'>, string> = {
  straight: 'M24 4 L42 24 H31 V44 H17 V24 H6 Z',
  right: 'M10 44 V24 Q10 13 21 13 H27 V4 L45 18 L27 32 V23 H22 Q20 23 20 25 V44 Z',
  uturn: 'M37 44 V18 Q37 4 24 4 Q11 4 11 18 V26 H4 L17 42 L30 26 H22 V19 Q22 15 24 15 Q26 15 26 19 V44 Z',
  flag: 'M10 4 H16 V44 H10 Z M18 6 H40 L33 15 L40 24 H18 Z',
};

function svg(icon: Icon): string {
  if (icon === 'park') return '<span class="gps-p">P</span>';
  const d = icon === 'left' ? PATHS.right : PATHS[icon];
  const flip = icon === 'left' ? ' style="transform:scaleX(-1)"' : '';
  return `<svg viewBox="0 0 48 48"${flip}><path d="${d}"/></svg>`;
}

/** „35 m”, „140 m” – okrągłe liczby czytelne dla dziecka */
export function fmtDist(m: number): string {
  const r = m < 15 ? Math.max(1, Math.round(m)) : m < 100 ? Math.round(m / 5) * 5 : Math.round(m / 10) * 10;
  return `${r} m`;
}

const TXT: Record<TurnDir, string> = { left: 'Skręć w lewo', right: 'Skręć w prawo', uturn: 'Zawróć' };

const $ = (id: string) => document.getElementById(id)!;

export class GpsPanel {
  private box = $('gps');
  private icon = $('gpsIcon');
  private turn = $('gpsTurn');
  private dist = $('gpsDist');
  private name = $('gpsName');
  private voiceBtn = $('gpsVoice') as HTMLButtonElement;
  private last = '';

  constructor(onCancel: () => void, onVoice: () => void) {
    $('gpsCancel').onclick = onCancel;
    this.voiceBtn.onclick = onVoice;
  }

  setVoice(on: boolean): void {
    this.voiceBtn.textContent = on ? '🔊' : '🔇';
    this.voiceBtn.classList.toggle('off', !on);
    this.voiceBtn.setAttribute('aria-pressed', String(on));
  }

  hide(): void {
    this.box.classList.add('hidden');
    document.body.classList.remove('gps-on');
    this.last = '';
  }

  show(info: NavInfo, target: NavTarget, inCar: boolean): void {
    const walk = !inCar;
    const near = walk ? 30 : 85;
    let icon: Icon = 'straight';
    let title = walk ? 'Idź prosto' : 'Jedź prosto';
    let sub = '';
    if (info.wrongWay) {
      icon = 'uturn';
      title = 'Zawróć!';
      sub = walk ? 'Idziesz w złą stronę' : 'Jedziesz w złą stronę';
    } else if (info.phase === 'park' && inCar) {
      icon = 'park';
      title = 'Zaparkuj tutaj';
      sub = 'i dojdź pieszo';
    } else if (info.turn && info.turn.dist < near) {
      icon = info.turn.dir;
      title = TXT[info.turn.dir];
      sub = info.turn.dist < (walk ? 3.5 : 9) ? 'teraz!' : `za ${fmtDist(info.turn.dist)}`;
    } else if (info.turn) {
      sub = `skręt za ${fmtDist(info.turn.dist)}`;
    } else {
      if (info.remaining < 30) icon = 'flag';
      sub = 'cel przed Tobą';
    }
    const name = `${target.icon} ${target.label} · ${fmtDist(info.remaining)}`;
    const key = `${icon}|${title}|${sub}|${name}|${info.wrongWay}`;
    this.box.classList.remove('hidden');
    document.body.classList.add('gps-on');
    if (key === this.last) return;
    this.last = key;
    this.icon.innerHTML = svg(icon);
    this.turn.textContent = title;
    this.dist.textContent = sub;
    this.name.textContent = name;
    this.box.classList.toggle('warn', info.wrongWay);
  }
}
