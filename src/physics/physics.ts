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
    return hit ? hit.timeOfImpact : max;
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
