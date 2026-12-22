/** Mistrz parkowania: przodem, tyłem i równolegle między pachołkami – powoli i prosto. */
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { shuffle } from '../core/rng';
import type { ParkingBay } from '../world/ctx';
import { rewardFor, starsForMistakes, type Activity, type ActivityContext, type Status, type Target } from './base';
import { dist, parkedOk, type ParkFace } from './logic';
import { bayMarker, coneMesh, type BayMarker } from './props';

interface Stage {
  bay: ParkingBay;
  face: ParkFace;
  title: string;
}

interface Cone {
  x: number;
  z: number;
  mesh: Mesh;
  fallen: boolean;
}

export class ParkingActivity implements Activity {
  private stages: Stage[] = [];
  private index = 0;
  private penalties = 0;
  private hold = 0;
  private marker: BayMarker | null = null;
  private cones: Cone[] = [];
  private problem = '';

  constructor(private c: ActivityContext, data?: Record<string, unknown>) {
    this.stages = this.plan();
    this.index = Math.max(0, Math.min(Math.floor(Number(data?.index) || 0), this.stages.length - 1));
    this.penalties = Number(data?.penalties) || 0;
    this.build();
  }

  /** wolne miejsca blisko Parkingowego Franka */
  private plan(): Stage[] {
    const h = this.c.h;
    const at = h.npcPos('parking') ?? h.pos();
    const near = h.city.bays.filter((b) => dist(b, at) < 55);
    const free = (b: ParkingBay) => h.phys.isFree(b.x, b.z, 1.3, h.car()?.body);
    const bays = shuffle(this.c.rng, near.filter((b) => !b.aisle && free(b))).sort((a, b) => dist(a, at) - dist(b, at));
    const front = bays[0] ?? near[0];
    const back = bays.find((b) => b !== front && b.yaw !== front.yaw) ?? bays.find((b) => b !== front) ?? front;
    const aisles = near.filter((b) => b.aisle);
    // na alejce szukamy kawałka bez przeszkód (±5 m wzdłuż auta)
    let par: ParkingBay | null = null;
    for (const a of aisles.sort((p, q) => dist(p, at) - dist(q, at))) {
      for (const dx of [0, -12, 12, -20, 20]) {
        const x = a.x + dx;
        if ([-5, 0, 5].every((o) => h.phys.isFree(x + o, a.z, 1.4, h.car()?.body))) {
          par = { ...a, x };
          break;
        }
      }
      if (par) break;
    }
    const stages: Stage[] = [
      { bay: front, face: 'front', title: 'Wjedź <b>przodem</b>' },
      { bay: back, face: 'back', title: 'Wjedź <b>tyłem</b>' },
    ];
    if (par) stages.push({ bay: par, face: 'any', title: 'Zaparkuj <b>równolegle</b> między pachołkami' });
    return stages;
  }

  private stage(): Stage {
    return this.stages[this.index];
  }

  private build(): void {
    this.clear();
    const s = this.stage(),
      h = this.c.h;
    const parallel = !!s.bay.aisle;
    const m = bayMarker(h.scene, parallel ? 2.9 : 3.0, parallel ? 6.4 : 5.8);
    m.root.position.x = s.bay.x;
    m.root.position.z = s.bay.z;
    m.root.rotation.y = s.bay.yaw;
    this.marker = m;
    if (parallel) {
      const fx = Math.sin(s.bay.yaw),
        fz = Math.cos(s.bay.yaw);
      // wzdłuż jednego boku i na końcach (po przeciwnej stronie zostaje otwarty wjazd)
      const spots: [number, number][] = [
        [-3.9, 0], [3.9, 0], [-2.6, 2.1], [0, 2.1], [2.6, 2.1],
      ];
      for (const [along, side] of spots) {
        const x = s.bay.x + fx * along + fz * side,
          z = s.bay.z + fz * along - fx * side;
        const mesh = coneMesh(h.scene, h.mats);
        mesh.position.set(x, h.phys.groundAt(x, z, 0.8), z);
        this.cones.push({ x, z, mesh, fallen: false });
      }
    }
  }

  private clear(): void {
    this.marker?.dispose();
    this.marker = null;
    for (const c of this.cones) c.mesh.dispose();
    this.cones = [];
  }

  status(): Status {
    const h = this.c.h,
      s = this.stage(),
      car = h.car();
    const head = `🅿️ ${this.index + 1}/${this.stages.length}: ${s.title}`;
    if (!car) return { html: `${head}<small>Wsiądź do auta</small>` };
    const d = dist(h.pos(), s.bay);
    const tip = d > 9 ? `Świecące miejsce: ${Math.round(d)} m stąd` : this.problem || 'Stań i poczekaj…';
    return { html: `${head}<small>${tip}${this.penalties ? ` · potrącenia: ${this.penalties}` : ''}</small>` };
  }

  target(): Target | null {
    const b = this.stage().bay;
    return { x: b.x, z: b.z, icon: '🅿️', label: 'Miejsce parkingowe' };
  }

  gps(): Target | null {
    const car = this.c.h.car();
    // blisko celu GPS tylko by przeszkadzał
    return car && dist(this.c.h.pos(), this.stage().bay) > 35 ? this.target() : null;
  }

  update(dt: number): void {
    const car = this.c.h.car();
    if (!car) return;
    // potrącone pachołki
    const cs = Math.cos(car.yaw),
      sn = Math.sin(car.yaw);
    for (const cone of this.cones) {
      if (cone.fallen) continue;
      const dx = cone.x - car.x,
        dz = cone.z - car.z;
      const lx = cs * dx - sn * dz,
        lz = sn * dx + cs * dz;
      if (Math.abs(lx) < car.def.width / 2 + 0.22 && Math.abs(lz) < car.def.length / 2 + 0.22) {
        cone.fallen = true;
        cone.mesh.rotation.z = Math.PI / 2;
        cone.mesh.rotation.y = car.yaw;
        cone.mesh.position.y += 0.18;
        this.penalties++;
        this.c.h.audio.bump(2);
        this.c.h.hud.toast('🚧 Pachołek! Spróbuj ostrożniej.', 'bad');
      }
    }
    const s = this.stage();
    const bad = parkedOk(car, s.bay, s.face);
    const wrongWay = s.face !== 'any' && bad === 'dir';
    this.problem =
      bad === 'pos'
        ? 'Wjedź głębiej, na środek miejsca'
        : bad === 'angle'
          ? 'Wyprostuj auto'
          : wrongWay
            ? s.face === 'front'
              ? 'Teraz tyłem stoisz do środka – wjedź przodem'
              : 'Wjedź tyłem: przodem w stronę alejki'
            : Math.abs(car.speed) > 0.3
              ? 'Zatrzymaj się'
              : '';
    const ok = !bad;
    this.marker?.setGood(ok);
    this.hold = ok && Math.abs(car.speed) < 0.3 ? this.hold + dt : 0;
    if (this.hold < 1.2) return;
    this.hold = 0;
    const h = this.c.h;
    h.audio.arrive();
    h.fx.pop(s.bay.x, 1.5, s.bay.z, true);
    h.hud.toast('✅ Idealnie zaparkowane!', 'good');
    if (this.index + 1 >= this.stages.length) {
      const stars = starsForMistakes(this.penalties, 2);
      h.unlock('parker');
      this.c.done({ stars, text: this.penalties ? `Ukończone! Potrącenia: ${this.penalties}.` : 'Ani jednego potrącenia – mistrzostwo!', ...rewardFor(40, 1, stars) });
      return;
    }
    this.index++;
    this.build();
  }

  onCarHit(power: number): void {
    if (power < 0.12) return;
    this.penalties++;
  }

  save(): Record<string, unknown> {
    return { index: this.index, penalties: this.penalties };
  }

  dispose(): void {
    this.clear();
  }
}
