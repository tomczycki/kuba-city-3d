import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { MEDALS, RACES, type RaceDef } from '../config/races';
import type { Game } from './game';

const $ = (id: string) => document.getElementById(id)!;
const fmt = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

/** Wyścigi na czas: odliczanie 3-2-1, punkty kontrolne, medale, nagrody i ponowna próba. */
export class RaceFlow {
  race: RaceDef | null = null;
  private cp = 0; // indeks następnego punktu (1..n); n = meta
  private t = 0;
  private countdown = 0;
  private running = false;
  private gate: Mesh;
  private ghost: Mesh;
  private beam: Mesh;
  private starts: { race: RaceDef; ring: Mesh; beam: Mesh }[] = [];
  private lastShown = -1;

  constructor(private g: Game) {
    const scene = g.scene;
    const mk = (name: string, a: number, col: string) => {
      const m = new StandardMaterial(name, scene);
      m.disableLighting = true;
      m.emissiveColor = Color3.FromHexString(col);
      m.alpha = a;
      m.fogEnabled = false;
      m.backFaceCulling = false;
      return m;
    };
    this.gate = MeshBuilder.CreateTorus('race_gate', { diameter: 14, thickness: 0.7, tessellation: 28 }, scene);
    this.gate.material = mk('rg', 0.95, '#ffe066');
    this.ghost = MeshBuilder.CreateTorus('race_ghost', { diameter: 14, thickness: 0.5, tessellation: 24 }, scene);
    this.ghost.material = mk('rgh', 0.35, '#ffffff');
    this.beam = MeshBuilder.CreateCylinder('race_beam', { diameter: 2.4, height: 70, tessellation: 12 }, scene);
    this.beam.material = mk('rb', 0.25, '#ffe066');
    for (const m of [this.gate, this.ghost, this.beam]) {
      m.isPickable = false;
      m.setEnabled(false);
    }
    // znaczniki startu na mapie świata
    for (const r of RACES) {
      const [x, z] = r.pts[0];
      const ring = MeshBuilder.CreateTorus('race_start_' + r.id, { diameter: 8, thickness: 0.4, tessellation: 24 }, scene);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 0.4, z);
      ring.material = mk('rs_' + r.id, 0.9, r.color);
      ring.isPickable = false;
      const b = MeshBuilder.CreateCylinder('race_sb_' + r.id, { diameter: 1.6, height: 40, tessellation: 10 }, scene);
      b.position.set(x, 20, z);
      b.material = mk('rsb_' + r.id, 0.22, r.color);
      b.isPickable = false;
      this.starts.push({ race: r, ring, beam: b });
    }
    $('rStop').onclick = () => this.cancel();
  }

  get active(): boolean {
    return !!this.race;
  }

  /** blokada sterowania: odliczanie albo ekran wyniku */
  get locked(): boolean {
    return this.countdown > 0 || !$('raceRes').classList.contains('hidden');
  }

  nearStart(x: number, z: number): RaceDef | null {
    if (this.race) return null;
    for (const r of RACES) if (Math.hypot(r.pts[0][0] - x, r.pts[0][1] - z) < 9) return r;
    return null;
  }

  best(id: string) {
    return this.g.save.data.races[id];
  }

  begin(r: RaceDef): void {
    const g = this.g;
    const car = g.inCar;
    if (!car) return;
    const [sx, sz] = r.pts[0];
    const [nx, nz] = r.pts[1];
    const yaw = Math.atan2(nx - sx, nz - sz);
    car.teleport(sx - Math.sin(yaw) * 4, sz - Math.cos(yaw) * 4, yaw);
    g.rig.snap(car.x, car.z, yaw);
    g.cancelNav();
    this.race = r;
    this.cp = 1;
    this.t = 0;
    this.countdown = 3.99;
    this.running = false;
    this.lastShown = -1;
    $('raceRes').classList.add('hidden');
    $('raceHud').classList.remove('hidden');
    this.place();
    g.input.clear();
    g.touch.reapply();
  }

  private target(): [number, number] {
    const r = this.race!;
    return this.cp >= r.pts.length ? r.pts[0] : r.pts[this.cp];
  }

  private place(): void {
    const r = this.race;
    if (!r) {
      for (const m of [this.gate, this.ghost, this.beam]) m.setEnabled(false);
      return;
    }
    const [x, z] = this.target();
    const prev = r.pts[this.cp - 1];
    const yaw = Math.atan2(x - prev[0], z - prev[1]);
    this.gate.setEnabled(true);
    this.gate.position.set(x, 4.2, z);
    // torus leży płasko – obracamy go pionowo, oś otworu wzdłuż kierunku jazdy
    this.gate.rotation.set(Math.PI / 2, yaw, 0);
    this.beam.setEnabled(true);
    this.beam.position.set(x, 35, z);
    // kolejny punkt – blady podgląd
    if (this.cp < r.pts.length) {
      const nxt = this.cp + 1 >= r.pts.length ? r.pts[0] : r.pts[this.cp + 1];
      this.ghost.setEnabled(true);
      this.ghost.position.set(nxt[0], 4.2, nxt[1]);
      this.ghost.rotation.set(Math.PI / 2, Math.atan2(nxt[0] - x, nxt[1] - z), 0);
    } else this.ghost.setEnabled(false);
  }

  cancel(): void {
    if (!this.race) return;
    this.race = null;
    this.running = false;
    this.countdown = 0;
    $('raceHud').classList.add('hidden');
    $('countdown').classList.add('hidden');
    this.place();
    this.g.hud.toast('Wyścig przerwany. Spróbuj jeszcze raz! 🏁', 'info');
  }

  /** następny punkt dla minimapy */
  nextTarget(): { x: number; z: number; icon: string } | null {
    if (!this.race) return null;
    const [x, z] = this.target();
    return { x, z, icon: '🏁' };
  }

  update(dt: number, t: number): void {
    for (const s of this.starts) {
      s.ring.rotation.z = t * 0.8;
      s.ring.scaling.setAll(this.race ? 0.001 : 1 + Math.sin(t * 3) * 0.05);
      s.beam.setEnabled(!this.race);
    }
    const r = this.race;
    if (!r) return;
    const car = this.g.inCar;
    if (!car) {
      this.cancel();
      return;
    }
    const cd = $('countdown');
    if (this.countdown > 0) {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown);
      if (n !== this.lastShown) {
        this.lastShown = n;
        cd.classList.remove('hidden');
        cd.textContent = n > 0 ? String(n) : 'START!';
        cd.style.animation = 'none';
        void cd.offsetWidth;
        cd.style.animation = '';
        this.g.audio.click();
      }
      if (this.countdown <= 0) {
        this.running = true;
        cd.textContent = 'START! 🏁';
        this.g.audio.arrive();
        setTimeout(() => cd.classList.add('hidden'), 700);
      }
      return;
    }
    if (!this.running) return;
    this.t += dt;
    $('rTime').textContent = fmt(this.t);
    $('rCp').textContent = `Punkt ${Math.min(this.cp, r.pts.length)} / ${r.pts.length}`;
    this.gate.scaling.setAll(1 + Math.sin(t * 6) * 0.03);
    const [x, z] = this.target();
    if (Math.hypot(car.x - x, car.z - z) < 11) {
      this.g.audio.coin(true);
      this.g.fx.pop(x, 2, z, true);
      this.cp++;
      if (this.cp > r.pts.length) this.finish();
      else this.place();
    }
  }

  private finish(): void {
    const r = this.race!;
    const g = this.g;
    const time = this.t;
    this.running = false;
    this.race = null;
    this.place();
    $('raceHud').classList.add('hidden');
    const medal = time <= r.medals[0] ? 0 : time <= r.medals[1] ? 1 : time <= r.medals[2] ? 2 : -1;
    const prev = g.save.data.races[r.id];
    const bestBefore = prev?.best ?? Infinity;
    const prevMedal = prev && prev.medal >= 0 ? prev.medal : 9;
    const newMedal = Math.min(prevMedal, medal >= 0 ? medal : 9);
    let prize = 0;
    if (medal >= 0 && medal < prevMedal) prize = r.prizes[medal as 0 | 1 | 2]; // nagroda za lepszy medal niż dotąd
    g.save.data.races[r.id] = { best: Math.min(bestBefore, time), medal: newMedal === 9 ? -1 : newMedal };
    if (prize > 0) {
      g.save.data.money += prize;
      g.events.emit('money', { total: g.save.data.money, delta: prize });
    }
    g.save.save();
    g.audio.fanfare();
    const m = medal >= 0 ? MEDALS[medal] : null;
    $('raceCard').innerHTML = `
      <h2>${r.icon} ${r.name}</h2>
      <div class="rr-medal">${m ? m.icon : '🏁'}</div>
      <div class="rr-time">${fmt(time)}</div>
      <p>${m ? `${m.name} medal!` : 'Meta! Spróbuj pobić czas medalu brązowego: ' + fmt(r.medals[2])}</p>
      ${time < bestBefore ? '<p><b>⭐ Nowy rekord!</b></p>' : `<p>Rekord: ${fmt(bestBefore)}</p>`}
      ${prize ? `<div class="reward">+${prize} 🪙 nagrody!</div>` : ''}
      <div class="rr-limits">🥇 ${fmt(r.medals[0])} · 🥈 ${fmt(r.medals[1])} · 🥉 ${fmt(r.medals[2])}</div>
      <div class="menu-buttons"><button class="btn orange" id="rrAgain">↻ Jeszcze raz</button><button class="btn green" id="rrOk">Gotowe</button></div>`;
    $('raceRes').classList.remove('hidden');
    // XP dopiero po pokazaniu wyniku – ewentualny awans poczeka w kolejce, aż zamkniesz to okno
    // pełne doświadczenie tylko za lepszy medal niż dotąd – powtarzanie tego samego przejazdu nie podbija poziomu
    g.progress.addXp(medal >= 0 && medal < prevMedal ? 15 + (3 - medal) * 15 : 5);
    g.progress.unlock('racer');
    g.input.clear();
    $('rrOk').onclick = () => {
      $('raceRes').classList.add('hidden');
      ($('game') as HTMLCanvasElement).focus();
    };
    $('rrAgain').onclick = () => {
      $('raceRes').classList.add('hidden');
      this.begin(r);
    };
  }
}
