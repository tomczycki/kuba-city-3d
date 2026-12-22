import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { ACTIVITIES, type ActivityDef } from '../config/activities';
import { MISSIONS, type MissionDef } from '../config/missions';
import { buildStander } from '../entities/character';
import { Geo } from '../gfx/geo';
import type { Mats } from '../gfx/materials';
import type { Physics } from '../physics/physics';
import { dodgeStep, type Dodge, type Vehicle } from '../traffic/avoid';
import type { City } from './city';

export type NpcDef = MissionDef | ActivityDef;
export type NpcKind = 'mission' | 'activity';

export interface MissionNpc {
  /** np. „mission:math” albo „activity:taxi” (ten sam klucz co cel GPS i znacznik mapy) */
  key: string;
  kind: NpcKind;
  def: NpcDef;
  x: number;
  z: number;
  yaw: number;
  model: ReturnType<typeof buildStander>;
  /** słup światła (tylko nauczyciele) */
  beacon: Mesh | null;
  beaconMat: StandardMaterial | null;
  ring: Mesh;
  icon: Mesh;
  /** odskok przed autem (postaci nie da się potrącić) */
  off: Dodge;
}

function emojiMaterial(scene: Scene, emoji: string): StandardMaterial {
  const tex = new DynamicTexture('emoji_' + emoji, { width: 128, height: 128 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 128, 128);
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fillStyle = '#fffdf6';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#1d3557';
  ctx.stroke();
  ctx.font = '76px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 64, 70);
  tex.hasAlpha = true;
  tex.update();
  const m = new StandardMaterial('emojimat_' + emoji, scene);
  m.diffuseTexture = tex;
  m.emissiveTexture = tex;
  m.opacityTexture = tex;
  m.disableLighting = true;
  m.backFaceCulling = false;
  m.fogEnabled = false;
  return m;
}

/** Ludzie do rozmowy: nauczyciele (misje) i zleceniodawcy zadań – postać + ikonka nad głową. */
export class MissionNpcs {
  list: MissionNpc[] = [];
  private blobs: Mesh | null = null;

  constructor(private scene: Scene, private mats: Mats, city: City, phys: Physics) {
    const people: { kind: NpcKind; def: NpcDef }[] = [
      ...MISSIONS.map((def) => ({ kind: 'mission' as const, def })),
      ...ACTIVITIES.map((def) => ({ kind: 'activity' as const, def })),
    ];
    for (const { kind, def } of people) {
      const at = this.place(def, city, phys);
      if (!at) {
        console.warn('Brak miejsca dla postaci', def.id);
        continue;
      }
      const { x, z, rot } = at;
      const model = buildStander(scene, mats, { ...def.npc.look, shoes: '#222' }, 'npc_' + def.id);
      model.root.position.set(x, 0.12, z);
      model.root.rotation.y = rot + (kind === 'mission' ? 0.3 : 0);
      const col = Color3.FromHexString(def.color);
      let beacon: Mesh | null = null,
        bm: StandardMaterial | null = null;
      if (kind === 'mission') {
        bm = new StandardMaterial('beacon_' + def.id, scene);
        bm.disableLighting = true;
        bm.emissiveColor = col;
        bm.alpha = 0.28;
        bm.backFaceCulling = false;
        bm.fogEnabled = false;
        beacon = MeshBuilder.CreateCylinder('beacon_' + def.id, { diameter: 2.6, height: 90, tessellation: 14 }, scene);
        beacon.position.set(x, 45, z);
        beacon.material = bm;
        beacon.isPickable = false;
      }
      const ring = MeshBuilder.CreateTorus('ring_' + def.id, { diameter: kind === 'mission' ? 6 : 3.6, thickness: 0.28, tessellation: 28 }, scene);
      ring.position.set(x, 0.3, z);
      const rm = new StandardMaterial('ringmat_' + def.id, scene);
      rm.disableLighting = true;
      rm.emissiveColor = col;
      ring.material = rm;
      ring.isPickable = false;
      const icon = MeshBuilder.CreatePlane('icon_' + def.id, { size: kind === 'mission' ? 2.2 : 1.8 }, scene);
      icon.material = emojiMaterial(scene, def.icon);
      icon.billboardMode = Mesh.BILLBOARDMODE_ALL;
      icon.position.set(x, 3.6, z);
      icon.isPickable = false;
      this.list.push({ key: `${kind}:${def.id}`, kind, def, x, z, yaw: rot, model, beacon, beaconMat: bm, ring, icon, off: { ox: 0, oz: 0 } });
    }
    // cienie pod postaciami (instancje jednej siatki – wędrują razem z nimi)
    this.blobs = new Geo().decal(0.95, 0.95).toMesh('npc_blobs', scene, mats.blobRound, { receive: false });
    if (this.blobs) {
      this.blobs.alwaysSelectAsActiveMesh = true;
      const buf = new Float32Array(this.list.length * 16);
      this.list.forEach((n, i) => Matrix.Translation(n.x, 0.135, n.z).copyToArray(buf, i * 16));
      this.blobs.thinInstanceSetBuffer('matrix', buf, 16, false);
    }
  }

  /** przed drzwiami budynku (przesunięcie w bok) albo w podanym punkcie – zawsze w wolnym miejscu */
  private place(def: NpcDef, city: City, phys: Physics): { x: number; z: number; rot: number } | null {
    const npc = def.npc;
    let x: number, z: number, rot: number;
    const spot = 'spot' in npc ? npc.spot : undefined;
    if (spot) ({ x, z, rot } = spot);
    else {
      const p = npc.building ? city.anchor(npc.building) : undefined;
      if (!p) return null;
      const c = Math.cos(p.rot),
        s = Math.sin(p.rot);
      const lx = npc.side ?? 0,
        lz = p.def.d / 2 + 1.6;
      x = p.x + c * lx + s * lz;
      z = p.z - s * lx + c * lz;
      rot = p.rot;
    }
    // coś stoi w tym miejscu (ławka, donica…) → najbliższe wolne obok
    for (let r = 0; r <= 4; r += 0.8)
      for (let a = 0; a < (r ? 8 : 1); a++) {
        const nx = x + Math.sin((a / 8) * Math.PI * 2) * r,
          nz = z + Math.cos((a / 8) * Math.PI * 2) * r;
        if (phys.isFree(nx, nz, 0.6)) return { x: nx, z: nz, rot };
      }
    return { x, z, rot };
  }

  /**
   * gps – klucz celu GPS (jego znaczniki zastępuje oznaczenie celu); cam – do ukrywania dalekich postaci;
   * hidden – postać zniknęła na czas zadania (np. pasażer w aucie)
   */
  update(t: number, activeKey: string | null, doneIds: Set<string>, gps: string | null, vehicles: Vehicle[], dt: number, cam: Vector3): void {
    this.list.forEach((n, i) => {
      // uskakujemy przed autami i wracamy na miejsce
      const pos = dodgeStep(n.off, n.x, n.z, vehicles, dt);
      if (Math.abs(pos.x - n.model.root.position.x) + Math.abs(pos.z - n.model.root.position.z) > 0.002) {
        n.model.root.position.x = pos.x;
        n.model.root.position.z = pos.z;
        this.blobs?.thinInstanceSetMatrixAt(i, Matrix.Translation(pos.x, 0.135, pos.z), true);
      }
      const d = Math.hypot(cam.x - n.x, cam.z - n.z);
      const atGps = n.key === gps;
      n.model.root.setEnabled(d < 100);
      n.ring.setEnabled(!atGps && d < 80);
      n.icon.setEnabled(!atGps && d < 170);
      const active = n.key === activeKey;
      const done = n.kind === 'mission' && doneIds.has(n.def.id);
      if (n.beacon && n.beaconMat) {
        n.beacon.setEnabled(!atGps);
        // nocą słup światła jest delikatniejszy, żeby nie dominował nad miastem
        n.beaconMat.alpha = (active ? 0.34 + Math.sin(t * 3) * 0.08 : done ? 0.1 : 0.2) * (1 - 0.45 * this.mats.night);
      }
      n.ring.rotation.y = t * 1.2;
      n.ring.scaling.setAll(1 + Math.sin(t * 3) * 0.06);
      n.icon.position.y = 3.6 + Math.sin(t * 2.4 + n.x) * 0.2;
      // machanie ręką (przy uskoku – obie w górę)
      n.model.armR.rotation.x = -2.5 + Math.sin(t * 5) * 0.35;
      n.model.armL.rotation.x = pos.hopping ? -2.5 : 0;
      n.model.body.position.y = pos.hopping ? Math.abs(Math.sin(t * 12)) * 0.18 : Math.abs(Math.sin(t * 2.5)) * 0.02;
    });
  }

  nearest(x: number, z: number, r: number): MissionNpc | null {
    let best: MissionNpc | null = null;
    let bd = r;
    for (const n of this.list) {
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  }
}

export type { TransformNode };
