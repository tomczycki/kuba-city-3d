import RAPIER from '@dimforge/rapier3d-compat';

/** Grupy kolizji: budynki mają dodatkowy bit, żeby kamera mogła je prześwietlać promieniem. */
export const G_DEFAULT = 0xffffffff;
export const G_BUILDING = 0x0003ffff;
const RAY_BUILDINGS = 0xffff0002;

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

  async init(): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.world.timestep = 1 / 60;
  }

  private yawQuat(rot: number) {
    return { x: 0, y: Math.sin(rot / 2), z: 0, w: Math.cos(rot / 2) };
  }

  staticBox(cx: number, cz: number, w: number, d: number, h: number, rot = 0, building = false): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(cx, h / 2, cz).setRotation(this.yawQuat(rot)).setFriction(0).setCollisionGroups(building ? G_BUILDING : G_DEFAULT);
    return this.world.createCollider(desc);
  }

  staticCyl(cx: number, cz: number, r: number, h: number, building = false): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.cylinder(h / 2, r).setTranslation(cx, h / 2, cz).setFriction(0).setCollisionGroups(building ? G_BUILDING : G_DEFAULT);
    return this.world.createCollider(desc);
  }

  /** samochód: dynamiczna bryła blokowana w osi Y i obrotach X/Z */
  createCarBody(x: number, z: number, yaw: number, hx: number, hz: number): RAPIER.RigidBody {
    const bd = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, 0.62, z)
      .setRotation(this.yawQuat(yaw))
      .enabledRotations(false, true, false)
      .enabledTranslations(true, false, true)
      .setLinearDamping(0.4)
      .setAngularDamping(2)
      .setCcdEnabled(true);
    const body = this.world.createRigidBody(bd);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, 0.5, hz).setFriction(0).setRestitution(0.15).setDensity(2.5), body);
    return body;
  }

  createPlayerBody(x: number, z: number): RAPIER.RigidBody {
    const bd = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, 0.85, z)
      .lockRotations()
      .enabledTranslations(true, false, true)
      .setLinearDamping(0)
      .setCcdEnabled(true);
    const body = this.world.createRigidBody(bd);
    this.world.createCollider(RAPIER.ColliderDesc.capsule(0.45, 0.38).setFriction(0).setDensity(0.4), body);
    return body;
  }

  step(): void {
    this.world.step();
  }

  /** Odległość od `from` w kierunku `dir` do najbliższego budynku (lub max) – dla kamery. */
  rayBuilding(from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, max: number): number {
    const ray = new RAPIER.Ray(from, dir);
    const hit = this.world.castRay(ray, max, true, undefined, RAY_BUILDINGS);
    let best = hit ? hit.timeOfImpact : max;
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
      if (t > 0 && t < best) best = t;
    }
    return best;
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
