import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, VertexData } from '@babylonjs/core';
import type { InstancedMesh } from '@babylonjs/core';
import { planRoute, Route, type Pt } from './roadGraph';

export interface NavTarget {
  x: number;
  z: number;
  label: string;
  icon: string;
  kind: 'mission' | 'garage' | 'workshop' | 'custom' | 'car' | 'race';
  id?: string;
}

export interface NavInfo {
  remaining: number;
  turn: { dist: number; dir: 'left' | 'right' | 'uturn' } | null;
  arrived: boolean;
}

const LIGHT_SPACING = 8;
const LIGHT_COUNT = 22;
const PURPLE = Color3.FromHexString('#b05cff');

/**
 * Nawigacja GPS: trasa po ulicach (A*), przeliczanie po zjechaniu z drogi,
 * kolejny skręt, słup światła nad celem i świetlne strzałki na jezdni.
 * Logika (roadGraph.ts) jest niezależna od silnika 3D.
 */
export class Navigation {
  target: NavTarget | null = null;
  route: Route | null = null;
  lightsOn = true;
  voiceOn = false;
  onSay: ((text: string) => void) | null = null;
  onArrive: ((t: NavTarget) => void) | null = null;
  onChange: (() => void) | null = null;

  private beam: Mesh;
  private beamCore: Mesh;
  private ring: Mesh;
  private chevrons: InstancedMesh[] = [];
  private chevronSrc: Mesh;
  private lightMat: StandardMaterial;
  private offTime = 0;
  private rerouteCool = 0;
  private lastSaid = '';
  private lastSaidAt = -99;
  private sayStage = 0;
  private t = 0;
  private lastPos: Pt = { x: 0, z: 0 };
  private lastHeading = 0;
  rerouteCount = 0;

  constructor(scene: Scene) {
    const mk = (name: string, a: number, fog = false) => {
      const m = new StandardMaterial(name, scene);
      m.disableLighting = true;
      m.emissiveColor = PURPLE;
      m.alpha = a;
      m.backFaceCulling = false;
      m.fogEnabled = fog;
      return m;
    };
    this.beam = MeshBuilder.CreateCylinder('gps_beam', { diameter: 5, height: 320, tessellation: 18, cap: Mesh.NO_CAP }, scene);
    this.beam.material = mk('gps_beam_m', 0.26);
    this.beamCore = MeshBuilder.CreateCylinder('gps_core', { diameter: 1.4, height: 320, tessellation: 10, cap: Mesh.NO_CAP }, scene);
    this.beamCore.material = mk('gps_core_m', 0.55);
    this.ring = MeshBuilder.CreateTorus('gps_ring', { diameter: 9, thickness: 0.5, tessellation: 32 }, scene);
    this.ring.material = mk('gps_ring_m', 0.9);
    for (const m of [this.beam, this.beamCore, this.ring]) {
      m.isPickable = false;
      m.setEnabled(false);
      m.alwaysSelectAsActiveMesh = true;
    }
    this.lightMat = mk('gps_light_m', 0.85, true);
    this.chevronSrc = new Mesh('gps_chevron', scene);
    const vd = new VertexData();
    // płaska strzałka skierowana do +Z
    vd.positions = [0, 0, 1.6, -1.5, 0, -1.2, 0, 0, -0.35, 1.5, 0, -1.2];
    vd.indices = [0, 2, 1, 0, 3, 2];
    vd.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
    vd.applyToMesh(this.chevronSrc);
    this.chevronSrc.material = this.lightMat;
    this.chevronSrc.isPickable = false;
    this.chevronSrc.setEnabled(false);
    for (let i = 0; i < LIGHT_COUNT; i++) {
      const c = this.chevronSrc.createInstance('gps_c' + i);
      c.isPickable = false;
      c.setEnabled(false);
      c.alwaysSelectAsActiveMesh = true;
      this.chevrons.push(c);
    }
  }

  get active(): boolean {
    return !!this.target;
  }

  setTarget(t: NavTarget, from: Pt, heading: number): void {
    this.target = t;
    this.sayStage = 0;
    this.lastSaid = '';
    this.plan(from, heading);
    this.beam.position.set(t.x, 160, t.z);
    this.beamCore.position.set(t.x, 160, t.z);
    this.ring.position.set(t.x, 0.4, t.z);
    for (const m of [this.beam, this.beamCore, this.ring]) m.setEnabled(true);
    this.say('Nawigacja włączona. Jedź prosto.');
    this.onChange?.();
  }

  cancel(): void {
    if (!this.target) return;
    this.target = null;
    this.route = null;
    for (const m of [this.beam, this.beamCore, this.ring]) m.setEnabled(false);
    for (const c of this.chevrons) c.setEnabled(false);
    this.onChange?.();
  }

  private plan(from: Pt, heading: number): void {
    if (!this.target) return;
    this.route = planRoute(from, this.target, heading);
    this.offTime = 0;
    this.sayStage = 0;
  }

  /** długość trasy ulicami do dowolnego punktu (do panelu informacyjnego mapy) */
  static distance(from: Pt, to: Pt): number {
    return planRoute(from, to).total;
  }

  private say(text: string): void {
    if (!this.voiceOn || !this.onSay) return;
    if (text === this.lastSaid && this.t - this.lastSaidAt < 8) return;
    this.lastSaid = text;
    this.lastSaidAt = this.t;
    this.onSay(text);
  }

  update(dt: number, x: number, z: number, heading: number, inCar: boolean): NavInfo | null {
    this.t += dt;
    const tg = this.target;
    const rt = this.route;
    if (!tg || !rt) return null;
    this.lastPos = { x, z };
    this.lastHeading = heading;
    const pr = rt.project(x, z);

    // dotarcie do celu
    const dTarget = Math.hypot(tg.x - x, tg.z - z);
    if (dTarget < (inCar ? 11 : 5.5)) {
      const t = tg;
      this.cancel();
      this.onArrive?.(t);
      return { remaining: 0, turn: null, arrived: true };
    }

    // zjechanie z trasy → przeliczenie (z opóźnieniem, żeby nie liczyć co klatkę)
    this.rerouteCool -= dt;
    const limit = inCar ? 13 : 9;
    if (pr.dist > limit) {
      this.offTime += dt;
      if (this.offTime > 0.8 && this.rerouteCool <= 0) {
        this.rerouteCool = 1.5;
        this.plan({ x, z }, heading);
        this.rerouteCount++;
        this.say('Przeliczam trasę.');
        return this.update(0, x, z, heading, inCar);
      }
    } else this.offTime = 0;

    const remaining = Math.max(0, rt.total - pr.s);
    const turn = rt.nextTurn(pr.s);
    this.voice(turn, remaining);
    this.updateLights(pr.s);
    const pulse = 0.22 + Math.sin(this.t * 3) * 0.06;
    (this.beam.material as StandardMaterial).alpha = pulse;
    this.ring.rotation.y = this.t * 1.5;
    this.ring.scaling.setAll(1 + Math.sin(this.t * 3) * 0.08);
    return { remaining, turn, arrived: false };
  }

  private voice(turn: { dist: number; dir: string } | null, remaining: number): void {
    if (!this.voiceOn) return;
    const dirText = (d: string) => (d === 'left' ? 'w lewo' : d === 'right' ? 'w prawo' : 'zawróć');
    if (remaining < 60 && this.sayStage < 9) {
      this.sayStage = 9;
      this.say('Dotarłeś prawie do celu.');
      return;
    }
    if (!turn) return;
    if (turn.dist < 22 && this.sayStage < 3) {
      this.sayStage = 3;
      this.say(turn.dir === 'uturn' ? 'Zawróć.' : `Skręć ${dirText(turn.dir)}.`);
    } else if (turn.dist < 62 && this.sayStage < 2) {
      this.sayStage = 2;
      this.say(`Za 50 metrów skręć ${dirText(turn.dir)}.`);
    } else if (turn.dist > 130 && this.sayStage < 1) {
      this.sayStage = 1;
      this.say('Jedź prosto.');
    }
    if (turn.dist > 70 && this.sayStage >= 3 && this.sayStage < 9) this.sayStage = 0;
  }

  private updateLights(s: number): void {
    const rt = this.route!;
    if (!this.lightsOn) {
      for (const c of this.chevrons) c.setEnabled(false);
      return;
    }
    let k = Math.max(1, Math.ceil((s + 4) / LIGHT_SPACING));
    const pulse = 0.55 + 0.45 * Math.sin(this.t * 4);
    this.lightMat.alpha = 0.55 + pulse * 0.4;
    for (const c of this.chevrons) {
      const d = k * LIGHT_SPACING;
      if (d >= rt.total - 6) {
        c.setEnabled(false);
        k++;
        continue;
      }
      const p = rt.at(d);
      c.setEnabled(true);
      c.position.set(p.x, 0.11, p.z);
      c.rotation.y = Math.atan2(p.dx, p.dz);
      c.scaling.setAll(1.45 + 0.25 * Math.sin(this.t * 4 - k * 0.7));
      k++;
    }
  }

  /** trasa do narysowania na mapach (od bieżącej pozycji do celu) */
  remainingPath(): Pt[] | null {
    if (!this.route) return null;
    return this.route.remaining(this.lastPos.x, this.lastPos.z);
  }

  get heading(): number {
    return this.lastHeading;
  }
}
