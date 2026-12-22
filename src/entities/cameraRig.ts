import { Scene } from '@babylonjs/core/scene';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Input } from '../core/input';
import type { Physics } from '../physics/physics';

/** Kamera trzecioosobowa: za postacią / za autem, lekka bezwładność, omijanie budynków. */
export class CameraRig {
  camera: UniversalCamera;
  private yaw = 0;
  private offYaw = 0;
  private offPitch = 0;
  private zoom = 1;
  private shake = 0;
  private fov = 0.95;
  private pos = new Vector3();
  private tgt = new Vector3();
  private dist = 6;
  /** tryb widoku: 0 standardowy, 1 blisko, 2 daleko, 3 z maski (tylko w aucie) */
  view = 0;
  private aheadS = 0;
  private hS = 3;
  private tgtS = new Vector3();
  private tgtInit = false;
  /** 0..1 – płynne przejście do widoku „cofanie” */
  private rev = 0;
  /** obrót kamery w bok, gdy pień drzewa zasłania postać (radiany) */
  private side = 0;

  constructor(private scene: Scene, private phys: Physics) {
    this.camera = new UniversalCamera('cam', new Vector3(0, 5, -10), scene);
    this.camera.inputs.clear();
    this.camera.minZ = 0.4;
    this.camera.maxZ = 1100;
    this.camera.fov = this.fov;
  }

  cycleView(inCar: boolean): string {
    this.view = (this.view + 1) % (inCar ? 4 : 3);
    return ['Widok standardowy', 'Widok z bliska', 'Widok z daleka', 'Widok z maski'][this.view];
  }

  bump(strength: number): void {
    this.shake = Math.min(1, this.shake + strength);
  }

  snap(x: number, z: number, yaw: number): void {
    this.tgtInit = false;
    this.rev = 0;
    this.side = 0;
    this.yaw = yaw;
    this.offYaw = 0;
    this.pos.set(x - Math.sin(yaw) * 6, 3, z - Math.cos(yaw) * 6);
  }

  update(dt: number, input: Input, t: { x: number; z: number; yaw: number; speed: number; maxSpeed: number; y?: number; big?: boolean }, inCar: boolean): void {
    // mysz: przeciąganie obraca kamerę
    this.offYaw += input.mouseDX * 0.006;
    this.offPitch = Math.max(-0.5, Math.min(0.9, this.offPitch + input.mouseDY * 0.004));
    if (input.wheel) this.zoom = Math.max(0.6, Math.min(2.2, this.zoom + input.wheel * 0.12));
    if (input.mouseDX === 0 && input.mouseDY === 0) {
      const decay = Math.min(1, dt * (Math.abs(t.speed) > 1 ? 0.9 : 0.25));
      this.offYaw -= this.offYaw * decay;
      this.offPitch -= this.offPitch * decay * 0.8;
    }
    // podążanie za kierunkiem
    let dy = t.yaw - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    let follow = inCar ? 3.4 : 4.2;
    const st = input.stick;
    if (!inCar && st.active) {
      // gałka działa względem kamery – kamera podąża łagodnie, żeby postać nie kręciła się w kółko
      const forward = st.y / (Math.hypot(st.x, st.y) || 1);
      follow = forward > 0 ? 0.3 + 1.3 * forward : 0;
      this.yaw += this.offYaw;
      this.offYaw = 0;
      dy = Math.atan2(Math.sin(t.yaw - this.yaw), Math.cos(t.yaw - this.yaw));
    }
    this.yaw += dy * Math.min(1, dt * follow);

    const camYaw = this.yaw + this.offYaw;
    if (this.view === 3 && inCar) {
      // widok z maski: kamera tuż przed przednim zderzakiem
      const hy = t.yaw + this.offYaw * 0.6;
      const fx = Math.sin(hy),
        fz = Math.cos(hy);
      const hood = t.big ? 2.55 : 2.1;
      this.camera.position.set(t.x + Math.sin(t.yaw) * hood, t.big ? 1.55 : 1.0, t.z + Math.cos(t.yaw) * hood);
      this.camera.setTarget(new Vector3(this.camera.position.x + fx * 12, 0.9 - this.offPitch * 3, this.camera.position.z + fz * 12));
      this.fov += (1.1 - this.fov) * Math.min(1, dt * 3);
      this.camera.fov = this.fov;
      this.tgtInit = false;
      return;
    }
    const vm = this.view === 1 ? 0.7 : this.view === 2 ? 1.5 : 1;
    // ekran pionowy (telefon): dalej i szerzej, żeby było widać drogę przed sobą
    const tall = Math.max(0, 1 - this.scene.getEngine().getAspectRatio(this.camera));
    // cofanie: kamera wyżej i dalej, patrzy za auto, żeby było widać, dokąd jedziemy
    this.rev += ((inCar && t.speed < -1.2 ? 1 : 0) - this.rev) * Math.min(1, dt * 2.5);
    const rev = this.rev;
    // wysokie auta (terenówka, lodowóz): kamera wyżej i dalej, żeby nadwozie nie zasłaniało drogi
    const big = inCar && t.big ? 1 : 0;
    const baseDist = (inCar ? 7.2 + Math.abs(t.speed) * 0.06 : 5.0) * vm * (1 + tall * 0.55) + rev * 1.4 + big * 1.6;
    const dist = baseDist * this.zoom;
    const by = (t.y ?? 0.12) - 0.12; // gdy gracz stoi na ławce/schodach, kamera unosi się razem z nim
    let height = (inCar ? 2.8 : 2.5) * (0.8 + this.zoom * 0.2) * (0.75 + vm * 0.25) * (1 + tall * 0.45) + this.offPitch * 3.5 + by + rev * 1.9 + big * 1.2;
    const lookY = (inCar ? 1.1 : 1.3) + by - rev * 0.4 + big * 0.55;
    const aheadT = inCar ? Math.min(6, Math.abs(t.speed) * 0.15) : 0.6;
    this.aheadS += (aheadT - this.aheadS) * Math.min(1, dt * 2.5);
    const ahead = this.aheadS * (1 - rev) - 3.5 * rev;

    this.tgt.set(t.x + Math.sin(t.yaw) * ahead, lookY, t.z + Math.cos(t.yaw) * ahead);
    // wygładzony punkt, na który patrzy kamera (mniej drgań przy szybkiej jeździe)
    if (!this.tgtInit) {
      this.tgtS.copyFrom(this.tgt);
      this.tgtInit = true;
    } else Vector3.LerpToRef(this.tgtS, this.tgt, Math.min(1, dt * 10), this.tgtS);
    this.tgt.copyFrom(this.tgtS);
    const dirx = -Math.sin(camYaw),
      dirz = -Math.cos(camYaw);
    // unikanie ścian: promień od celu do pozycji kamery
    // korony drzew: zamiast przysuwać kamerę do postaci, obniżamy ją pod koronę (widać pień i postać, bez zielonej plamy)
    const under = this.phys.canopyUnder(t.x, t.z);
    let cb = this.phys.rayCanopy({ x: t.x, y: height, z: t.z }, { x: dirx, z: dirz }, dist + 0.6);
    const need = cb.t < dist + 0.3 ? cb.y0 : under;
    if (need !== null && need > 0) {
      height = Math.min(height, Math.max(by + 0.9, need - 0.3));
      cb = this.phys.rayCanopy({ x: t.x, y: height, z: t.z }, { x: dirx, z: dirz }, dist + 0.6);
    }
    this.hS += (height - this.hS) * Math.min(1, dt * (height < this.hS ? 9 : 3));
    height = this.hS;
    // ściany: trzy promienie (środek i boki), żeby róg budynku nie wchodził w kadr
    let wall = dist + 0.6;
    for (const a of [0, -0.14, 0.14]) {
      const ca = Math.cos(a),
        sa = Math.sin(a);
      wall = Math.min(wall, this.phys.rayWall({ x: t.x, y: height, z: t.z }, { x: dirx * ca - dirz * sa, y: 0, z: dirx * sa + dirz * ca }, dist + 0.6));
    }
    const hit = Math.min(cb.t, wall, this.phys.rayBuilding({ x: t.x, y: height, z: t.z }, { x: dirx, y: 0, z: dirz }, dist + 0.6));
    this.dist += ((Math.min(dist, hit - 0.6)) - this.dist) * Math.min(1, dt * (hit < dist ? 20 : 3));
    // tuż przy ścianie: kamera nie wchodzi w mur, tylko podnosi się i patrzy z góry
    let d = Math.max(1.6, this.dist);
    if (wall - 0.3 < d) {
      d = Math.max(0.7, wall - 0.3);
      height = Math.max(height, lookY + 0.8 + (1.6 - d) * 1.6);
    }
    // pień drzewa dokładnie między kamerą a postacią: obchodzimy go lekko bokiem
    const turn = (a: number): [number, number] => [dirx * Math.cos(a) - dirz * Math.sin(a), dirx * Math.sin(a) + dirz * Math.cos(a)];
    const clear = (a: number): boolean => {
      const [ex, ez] = turn(a);
      return !this.phys.trunkBetween(t.x, t.z, t.x + ex * d, t.z + ez * d) && this.phys.rayWall({ x: t.x, y: height, z: t.z }, { x: ex, y: 0, z: ez }, d) >= d;
    };
    let want = 0;
    if (height < by + 3.3 && !clear(0)) want = this.side !== 0 && clear(this.side) ? this.side : ([0.35, -0.35, 0.65, -0.65, 0.95, -0.95].find(clear) ?? 0);
    this.side += (want - this.side) * Math.min(1, dt * 4);
    const [vx, vz] = turn(this.side);
    this.pos.set(t.x + vx * d, height, t.z + vz * d);

    this.shake = Math.max(0, this.shake - dt * 2.2);
    const sh = this.shake * 0.25;
    const sx = (Math.random() - 0.5) * sh,
      sy = (Math.random() - 0.5) * sh;
    this.camera.position.set(this.pos.x + sx, this.pos.y + sy, this.pos.z);
    this.camera.setTarget(this.tgt);

    const targetFov = (inCar ? 0.95 + Math.min(0.3, (Math.abs(t.speed) / t.maxSpeed) * 0.3) : 0.95) + tall * 0.2;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * 3);
    this.camera.fov = this.fov;
  }

  /** kierunek patrzenia kamery (do minimapy) */
  get heading(): number {
    return this.yaw + this.offYaw;
  }
}
