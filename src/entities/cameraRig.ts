import { Scene, UniversalCamera, Vector3 } from '@babylonjs/core';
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

  constructor(scene: Scene, private phys: Physics) {
    this.camera = new UniversalCamera('cam', new Vector3(0, 5, -10), scene);
    this.camera.inputs.clear();
    this.camera.minZ = 0.4;
    this.camera.maxZ = 1100;
    this.camera.fov = this.fov;
  }

  bump(strength: number): void {
    this.shake = Math.min(1, this.shake + strength);
  }

  snap(x: number, z: number, yaw: number): void {
    this.yaw = yaw;
    this.offYaw = 0;
    this.pos.set(x - Math.sin(yaw) * 6, 3, z - Math.cos(yaw) * 6);
  }

  update(dt: number, input: Input, t: { x: number; z: number; yaw: number; speed: number; maxSpeed: number }, inCar: boolean): void {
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
    const follow = inCar ? 3.4 : 4.2;
    this.yaw += dy * Math.min(1, dt * follow);

    const camYaw = this.yaw + this.offYaw;
    const baseDist = inCar ? 7.2 + Math.abs(t.speed) * 0.06 : 5.0;
    const dist = baseDist * this.zoom;
    const height = (inCar ? 2.8 : 2.5) * (0.8 + this.zoom * 0.2) + this.offPitch * 3.5;
    const lookY = inCar ? 1.1 : 1.3;
    const ahead = inCar ? Math.min(6, Math.abs(t.speed) * 0.15) : 0.6;

    this.tgt.set(t.x + Math.sin(t.yaw) * ahead, lookY, t.z + Math.cos(t.yaw) * ahead);
    const dirx = -Math.sin(camYaw),
      dirz = -Math.cos(camYaw);
    // unikanie ścian: promień od celu do pozycji kamery
    const hit = this.phys.rayBuilding({ x: t.x, y: height, z: t.z }, { x: dirx, y: 0, z: dirz }, dist + 0.6);
    this.dist += ((Math.min(dist, hit - 0.6)) - this.dist) * Math.min(1, dt * (hit < dist ? 20 : 3));
    const d = Math.max(1.6, this.dist);
    this.pos.set(t.x + dirx * d, height, t.z + dirz * d);

    this.shake = Math.max(0, this.shake - dt * 2.2);
    const sh = this.shake * 0.25;
    const sx = (Math.random() - 0.5) * sh,
      sy = (Math.random() - 0.5) * sh;
    this.camera.position.set(this.pos.x + sx, this.pos.y + sy, this.pos.z);
    this.camera.setTarget(this.tgt);

    const targetFov = inCar ? 0.95 + Math.min(0.3, (Math.abs(t.speed) / t.maxSpeed) * 0.3) : 0.95;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * 3);
    this.camera.fov = this.fov;
  }

  /** kierunek patrzenia kamery (do minimapy) */
  get heading(): number {
    return this.yaw + this.offYaw;
  }
}
