import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode } from '@babylonjs/core';
import { MISSIONS, type MissionDef } from '../config/missions';
import { buildCharacter, type CharModel } from '../entities/character';
import { Geo } from '../gfx/geo';
import type { Mats } from '../gfx/materials';
import { dodgeStep, type Dodge, type Vehicle } from '../traffic/avoid';
import type { City } from './city';

export interface MissionNpc {
  def: MissionDef;
  x: number;
  z: number;
  yaw: number;
  model: CharModel;
  beacon: Mesh;
  beaconMat: StandardMaterial;
  ring: Mesh;
  icon: Mesh;
  /** odskok przed autem (nauczycieli nie da się potrącić) */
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

/** Nauczyciele-zleceniodawcy misji: postać + słup światła + ikonka nad głową. */
export class MissionNpcs {
  list: MissionNpc[] = [];
  private blobs: Mesh | null = null;

  constructor(private scene: Scene, private mats: Mats, city: City) {
    for (const def of MISSIONS) {
      const p = city.anchor(def.npc.building);
      if (!p) {
        console.warn('Brak budynku dla misji', def.id);
        continue;
      }
      const c = Math.cos(p.rot),
        s = Math.sin(p.rot);
      const lx = def.npc.side,
        lz = p.def.d / 2 + 1.6;
      const x = p.x + c * lx + s * lz;
      const z = p.z - s * lx + c * lz;
      const model = buildCharacter(scene, mats, { ...def.npc.look, shoes: '#222' }, 'npc_' + def.id);
      model.root.position.set(x, 0.12, z);
      model.root.rotation.y = p.rot + 0.3;
      const col = Color3.FromHexString(def.color);
      const bm = new StandardMaterial('beacon_' + def.id, scene);
      bm.disableLighting = true;
      bm.emissiveColor = col;
      bm.alpha = 0.28;
      bm.backFaceCulling = false;
      bm.fogEnabled = false;
      const beacon = MeshBuilder.CreateCylinder('beacon_' + def.id, { diameter: 2.6, height: 90, tessellation: 14 }, scene);
      beacon.position.set(x, 45, z);
      beacon.material = bm;
      beacon.isPickable = false;
      const ring = MeshBuilder.CreateTorus('ring_' + def.id, { diameter: 6, thickness: 0.28, tessellation: 28 }, scene);
      ring.position.set(x, 0.3, z);
      const rm = new StandardMaterial('ringmat_' + def.id, scene);
      rm.disableLighting = true;
      rm.emissiveColor = col;
      ring.material = rm;
      ring.isPickable = false;
      const icon = MeshBuilder.CreatePlane('icon_' + def.id, { size: 2.2 }, scene);
      icon.material = emojiMaterial(scene, def.icon);
      icon.billboardMode = Mesh.BILLBOARDMODE_ALL;
      icon.position.set(x, 3.6, z);
      icon.isPickable = false;
      this.list.push({ def, x, z, yaw: p.rot, model, beacon, beaconMat: bm, ring, icon, off: { ox: 0, oz: 0 } });
    }
    // cienie pod nauczycielami (instancje jednej siatki – wędrują razem z nimi)
    this.blobs = new Geo().decal(0.95, 0.95).toMesh('npc_blobs', scene, mats.blobRound, { receive: false });
    if (this.blobs) {
      this.blobs.alwaysSelectAsActiveMesh = true;
      const buf = new Float32Array(this.list.length * 16);
      this.list.forEach((n, i) => Matrix.Translation(n.x, 0.135, n.z).copyToArray(buf, i * 16));
      this.blobs.thinInstanceSetBuffer('matrix', buf, 16, false);
    }
  }

  /** gpsId – misja, do której prowadzi GPS: jej znaczniki zastępuje oznaczenie celu GPS */
  update(t: number, activeId: string | null, doneIds: Set<string>, gpsId: string | null = null, vehicles: Vehicle[] = [], dt = 0): void {
    this.list.forEach((n, i) => {
      // uskakujemy przed autami i wracamy na miejsce
      const pos = dodgeStep(n.off, n.x, n.z, vehicles, dt);
      if (Math.abs(pos.x - n.model.root.position.x) + Math.abs(pos.z - n.model.root.position.z) > 0.002) {
        n.model.root.position.x = pos.x;
        n.model.root.position.z = pos.z;
        this.blobs?.thinInstanceSetMatrixAt(i, Matrix.Translation(pos.x, 0.135, pos.z), true);
      }
      const gps = n.def.id === gpsId;
      n.beacon.setEnabled(!gps);
      n.ring.setEnabled(!gps);
      const active = n.def.id === activeId;
      const done = doneIds.has(n.def.id);
      n.ring.rotation.y = t * 1.2;
      n.ring.scaling.setAll(1 + Math.sin(t * 3) * 0.06);
      n.icon.position.y = 3.6 + Math.sin(t * 2.4 + n.x) * 0.2;
      // nocą słup światła jest delikatniejszy, żeby nie dominował nad miastem
      n.beaconMat.alpha = (active ? 0.34 + Math.sin(t * 3) * 0.08 : done ? 0.1 : 0.2) * (1 - 0.45 * this.mats.night);
      n.icon.setEnabled(!gps);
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
