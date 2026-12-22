import RAPIER from '@dimforge/rapier3d-compat';

/** Grupy kolizji: budynki mają dodatkowy bit, żeby kamera mogła je prześwietlać promieniem. */
/** bit 0x4000 mają tylko budynki – kamera może je odróżnić od słupów i pni */
export const G_DEFAULT = 0xbfffffff;
export const G_BUILDING = 0x4003ffff;
const RAY_BUILDINGS = 0xffff0002;
const RAY_WALLS = 0xffff4000;

/**
 * Warstwy wysokości (bity członkostwa): gracz dynamicznie wyłącza z kolizji te warstwy,
 * których szczyt ma pod stopami – dzięki temu może wskoczyć na ławkę, murek lub auto.
 * T0 – progi do 0,3 m (zawsze do przekroczenia), A – do 0,55, B – do 1,0, C – do 1,6, CAR – samochody.
 */
export const TIER = { T0: 0x0008, A: 0x0010, B: 0x0020, C: 0x0040, CAR: 0x0080, TRAFFIC: 0x0100, TALL: 0x0200 };
export const TIER_TOP = { T0: 0.3, A: 0.55, B: 1.0, C: 1.25, CAR: 1.12 };
export const GROUND_ROAD = 0.05;
export const CAR_STAND_TOP = 1.15;

/** powierzchnia, na której można stanąć (chodnik, schodek, ławka…) */
export interface Surface {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  c: number;
  s: number;
  top: number;
  r?: number;
  /** obiekt (ławka, murek…), a nie nawierzchnia – GPS nie rysuje po nim linii */
  object?: boolean;
  /** tylko dla linii GPS (np. malowane podłogi) – nie zmienia chodzenia */
  routeOnly?: boolean;
  /** wyłączona (np. przewrócony kosz – nie ma już po czym chodzić) */
  off?: boolean;
}

function tierGroups(h: number): number {
  const t = h <= TIER_TOP.T0 ? TIER.T0 : h <= TIER_TOP.A ? TIER.A : h <= TIER_TOP.B ? TIER.B : h <= TIER_TOP.C ? TIER.C : 0;
  return t ? ((t << 16) | 0xffff) >>> 0 : G_DEFAULT;
}

/** stała przeszkoda (kolider świata) – z nich powstaje siatka przejezdności dla GPS */
export interface Obstacle {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  c: number;
  s: number;
  h: number;
  r?: number;
}

/**
 * Cienka warstwa na Rapier. Świat jest "2.5D": ciała poruszają się po płaszczyźnie XZ
 * (translacja Y zablokowana), obracają się tylko wokół osi Y.
 */
export class Physics {
  world!: RAPIER.World;
  static readonly R = RAPIER;

  /** korony drzew – tylko dla kamery (kolidują z promieniem poziomym) */
  canopies: { x: number; z: number; r: number; y0: number; y1: number }[] = [];

  addCanopy(x: number, z: number, r: number, y0: number, y1: number): void {
    this.canopies.push({ x, z, r, y0, y1 });
  }

  surfaces: Surface[] = [];
  /** wszystkie stałe przeszkody (poza ruchomą bramą warsztatu) */
  obstacles: Obstacle[] = [];

  addSurface(cx: number, cz: number, w: number, d: number, rot: number, top: number, object = false, routeOnly = false): void {
    this.surfaces.push({ cx, cz, hx: w / 2, hz: d / 2, c: Math.cos(rot), s: Math.sin(rot), top, object, routeOnly });
  }

  /**
   * Najwyższa powierzchnia pod punktem, której szczyt ≤ maxTop (domyślnie jezdnia).
   * `forRoute` – wysokość dla linii GPS: tylko nawierzchnie (bez ławek itp.) plus podpowiedzi „routeOnly”.
   */
  groundAt(x: number, z: number, maxTop: number, forRoute = false): number {
    let best = GROUND_ROAD;
    for (const f of this.surfaces) {
      if (f.off || f.top > maxTop || f.top <= best || (forRoute ? f.object : f.routeOnly)) continue;
      const dx = x - f.cx,
        dz = z - f.cz;
      if (f.r !== undefined) {
        if (dx * dx + dz * dz <= f.r * f.r) best = f.top;
        continue;
      }
      const lx = f.c * dx - f.s * dz,
        lz = f.s * dx + f.c * dz;
      if (Math.abs(lx) <= f.hx && Math.abs(lz) <= f.hz) best = f.top;
    }
    return best;
  }

  async init(): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.world.timestep = 1 / 60;
  }

  private yawQuat(rot: number) {
    return { x: 0, y: Math.sin(rot / 2), z: 0, w: Math.cos(rot / 2) };
  }

  staticBox(cx: number, cz: number, w: number, d: number, h: number, rot = 0, building = false, nav = true): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(cx, h / 2, cz).setRotation(this.yawQuat(rot)).setFriction(0).setCollisionGroups(building ? G_BUILDING : tierGroups(h));
    if (!building && h > 0.12 && h <= TIER_TOP.C) this.addSurface(cx, cz, w, d, rot, h, true);
    if (nav) this.obstacles.push({ cx, cz, hx: w / 2, hz: d / 2, c: Math.cos(rot), s: Math.sin(rot), h });
    return this.world.createCollider(desc);
  }

  staticCyl(cx: number, cz: number, r: number, h: number, building = false): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.cylinder(h / 2, r).setTranslation(cx, h / 2, cz).setFriction(0).setCollisionGroups(building ? G_BUILDING : tierGroups(h));
    if (!building && h > 0.12 && h <= TIER_TOP.C) this.surfaces.push({ cx, cz, hx: r, hz: r, c: 1, s: 0, top: h, r, object: true });
    this.obstacles.push({ cx, cz, hx: r, hz: r, c: 1, s: 0, h, r });
    return this.world.createCollider(desc);
  }

  /** samochód: dynamiczna bryła blokowana w osi Y i obrotach X/Z */
  createCarBody(x: number, z: number, yaw: number, hx: number, hz: number, tall = false): RAPIER.RigidBody {
    const bd = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, 0.62, z)
      .setRotation(this.yawQuat(yaw))
      .enabledRotations(false, true, false)
      .enabledTranslations(true, false, true)
      .setLinearDamping(0.4)
      .setAngularDamping(2)
      .setCcdEnabled(true);
    const body = this.world.createRigidBody(bd);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, 0.5, hz).setFriction(0).setRestitution(0.15).setDensity(2.5).setCollisionGroups((((tall ? TIER.TALL : TIER.CAR) << 16) | 0xffff) >>> 0), body);
    return body;
  }

  /**
   * Auto z ruchu ulicznego: kinematyczne (jedzie po swoim torze, gracz się od niego odbija).
   * Osobna warstwa, której gracz nigdy nie wyłącza – nie da się „wskoczyć do środka”.
   */
  createTrafficBody(hx: number, hz: number): RAPIER.RigidBody {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -20, 0));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, 0.5, hz).setFriction(0).setRestitution(0.1).setCollisionGroups(((TIER.TRAFFIC << 16) | 0xffff) >>> 0), body);
    return body;
  }

  /** grupy kolizji gracza: wyłącza warstwy, których szczyt jest pod stopami */
  playerGroups(feetY: number): number {
    let f = 0xffff & ~TIER.T0;
    if (feetY >= TIER_TOP.A - 0.06) f &= ~TIER.A;
    if (feetY >= TIER_TOP.B - 0.06) f &= ~TIER.B;
    if (feetY >= TIER_TOP.C - 0.06) f &= ~TIER.C;
    if (feetY >= CAR_STAND_TOP - 0.1) f &= ~TIER.CAR;
    return ((0x0001 << 16) | f) >>> 0;
  }

  createPlayerBody(x: number, z: number): RAPIER.RigidBody {
    const bd = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, 0.85, z)
      .lockRotations()
      .enabledTranslations(true, false, true)
      .setLinearDamping(0)
      .setCcdEnabled(true);
    const body = this.world.createRigidBody(bd);
    this.world.createCollider(RAPIER.ColliderDesc.capsule(0.45, 0.38).setFriction(0).setDensity(0.4).setCollisionGroups(this.playerGroups(0)), body);
    return body;
  }

  step(): void {
    this.world.step();
  }

  /** jak rayBuilding, ale tylko ściany budynków (bez pni, latarni i znaków) */
  rayWall(from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, max: number): number {
    const ray = new RAPIER.Ray(from, dir);
    const hit = this.world.castRay(ray, max, true, undefined, RAY_WALLS);
    return hit ? hit.timeOfImpact : max;
  }

  /** Odległość od `from` w kierunku `dir` do najbliższego budynku lub wysokiej przeszkody (lub max) – dla kamery. */
  rayBuilding(from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, max: number): number {
    const ray = new RAPIER.Ray(from, dir);
    const hit = this.world.castRay(ray, max, true, undefined, RAY_BUILDINGS);
    return hit ? hit.timeOfImpact : max;
  }

  /** korony drzew: najbliższe przecięcie poziomego promienia (t) i dolna krawędź korony (y0); t=max gdy brak */
  rayCanopy(from: { x: number; y: number; z: number }, dir: { x: number; z: number }, max: number): { t: number; y0: number } {
    let best = max;
    let y0 = 0;
    // korony drzew: przecięcie poziomego promienia z walcem (jeśli kamera jest na wysokości korony)
    const dx = dir.x,
      dz = dir.z;
    for (const c of this.canopies) {
      if (from.y < c.y0 || from.y > c.y1) continue;
      const ox = c.x - from.x,
        oz = c.z - from.z;
      const along = ox * dx + oz * dz;
      if (along < -c.r || along > best + c.r) continue;
      const d2 = ox * ox + oz * oz;
      if (d2 < c.r * c.r) continue; // cel stoi pod koroną – nie blokuj
      const perp2 = d2 - along * along;
      if (perp2 > c.r * c.r) continue;
      const t = along - Math.sqrt(c.r * c.r - perp2);
      if (t > 0 && t < best) {
        best = t;
        y0 = c.y0;
      }
    }
    return { t: best, y0 };
  }

  /** czy pień drzewa stoi na poziomym odcinku od postaci (a) do kamery (b) – korony są osadzone na pniach */
  trunkBetween(ax: number, az: number, bx: number, bz: number, r = 0.7): boolean {
    const dx = bx - ax,
      dz = bz - az;
    const len2 = dx * dx + dz * dz || 1;
    for (const c of this.canopies) {
      const t = ((c.x - ax) * dx + (c.z - az) * dz) / len2;
      if (t < 0.1 || t > 1.05) continue;
      const px = ax + dx * t - c.x,
        pz = az + dz * t - c.z;
      if (px * px + pz * pz < r * r) return true;
    }
    return false;
  }

  /** dolna krawędź najniższej korony drzewa nad punktem (gdy stoimy pod drzewem) albo null */
  canopyUnder(x: number, z: number): number | null {
    let y0: number | null = null;
    for (const c of this.canopies) {
      const dx = c.x - x,
        dz = c.z - z;
      if (dx * dx + dz * dz < c.r * c.r && (y0 === null || c.y0 < y0)) y0 = c.y0;
    }
    return y0;
  }

  /** czy w punkcie jest wolne miejsce na kulę o promieniu r */
  isFree(x: number, z: number, r: number, exclude?: RAPIER.RigidBody): boolean {
    const shape = new RAPIER.Ball(r);
    const hit = this.world.intersectionWithShape({ x, y: 0.9, z }, { x: 0, y: 0, z: 0, w: 1 }, shape, undefined, undefined, undefined, exclude);
    return !hit;
  }
}

export function yawOf(q: { x: number; y: number; z: number; w: number }): number {
  return 2 * Math.atan2(q.y, q.w);
}
