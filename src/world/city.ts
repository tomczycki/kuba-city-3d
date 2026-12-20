import { Color3, Mesh, MeshBuilder, Scene, ShadowGenerator, StandardMaterial } from '@babylonjs/core';
import { BUILDINGS } from '../config/buildings';
import { BLOCKS, type BlockLayout } from '../config/districts';
import { WORLD, blockCenter } from '../config/world';
import { makeRng, type RNG } from '../core/rng';
import { Geo } from '../gfx/geo';
import type { Mats } from '../gfx/materials';
import { buildSign, type SignReq } from '../gfx/signs';
import type { Physics } from '../physics/physics';
import { buildBuilding, type Placed } from './buildingBuilder';
import { MapData, Y_WALK, type Ctx } from './ctx';
import { buildOuterRing, buildRoads } from './roads';
import { buildYard } from './yards';

const SLAB_COLORS: Record<BlockLayout['kind'], string> = {
  residential: '#b9d79b',
  commercial: '#d0d0d8',
  downtown: '#c6cad2',
  civic: '#d9d3c1',
  industrial: '#a9adb4',
  sport: '#9ad66b',
  park: '#7ccf52',
  plaza: '#dad4c5',
};

export interface Coin {
  x: number;
  z: number;
  v: number;
}

/** Generuje całe miasto z konfiguracji (config/districts.ts + config/buildings.ts). */
export class City {
  map = new MapData();
  placed: Placed[] = [];
  anchors: Record<string, Placed[]> = {};
  coins: Coin[] = [];
  meshes: Mesh[] = [];
  signs: SignReq[] = [];
  private tlGeoNS = new Geo();
  private tlGeoEW = new Geo();

  constructor(private scene: Scene, private mats: Mats, private phys: Physics, private shadows: ShadowGenerator | null) {}

  anchor(id: string): Placed | undefined {
    return this.anchors[id]?.[0];
  }

  build(): void {
    const rng = makeRng(20240601);
    this.buildGround();
    for (const b of BLOCKS) {
      const ctx = this.newCtx(rng);
      this.buildBlock(ctx, b, rng);
      this.flush(ctx, `block_${b.i}_${b.j}`);
    }
    this.lastBlockPlaced = [];

    // drogi i rekwizyty uliczne (potrzebują znać położenie drzwi)
    const rc = this.newCtx(rng);
    buildRoads(rc, this.placed.map((p) => p.door));
    buildOuterRing(rc);
    this.flush(rc, 'roads');

    for (const s of this.signs) buildSign(this.scene, s);

    // mapa: nazwy dzielnic
    for (const b of BLOCKS) {
      const bc = blockCenter(b.i, b.j);
      this.map.labels.push({ x: bc.x, z: bc.z, text: b.name, size: 8 });
    }
  }

  private lastBlockPlaced: Placed[] = [];

  private newCtx(rng: RNG): Ctx {
    return {
      g: new Geo(),
      glow: new Geo(),
      rng,
      phys: this.phys,
      signs: this.signs,
      map: this.map,
      tlNS: this.tlGeoNS,
      tlEW: this.tlGeoEW,
      coins: this.coins,
    };
  }

  private flush(ctx: Ctx, name: string): void {
    const m1 = ctx.g.toMesh(name, this.scene, this.mats.flat);
    const m2 = ctx.glow.toMesh(name + '_glow', this.scene, this.mats.glow, { receive: false });
    for (const m of [m1, m2]) if (m) this.meshes.push(m);
    if (m1) this.shadows?.addShadowCaster(m1);
    // światła drogowe – osobne siatki ze zmiennym kolorem
    if (name === 'roads') {
      const t1 = this.tlGeoNS.toMesh('tl_ns', this.scene, this.mats.tlNS, { receive: false });
      const t2 = this.tlGeoEW.toMesh('tl_ew', this.scene, this.mats.tlEW, { receive: false });
      for (const m of [t1, t2]) if (m) this.meshes.push(m);
    }
  }

  private buildGround(): void {
    const ground = MeshBuilder.CreateGround('ground', { width: 3000, height: 3000 }, this.scene);
    const m = new StandardMaterial('groundmat', this.scene);
    m.diffuseColor = Color3.FromHexString('#86d14c');
    m.specularColor = new Color3(0, 0, 0);
    ground.material = m;
    ground.receiveShadows = true;
    ground.isPickable = false;
    ground.freezeWorldMatrix();
    this.meshes.push(ground);
    // plamy trawy dla urozmaicenia (poza miastem)
    const g = new Geo();
    const rng = makeRng(7);
    for (let i = 0; i < 140; i++) {
      const a = rng() * Math.PI * 2,
        r = 215 + rng() * 260;
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      const s = 14 + rng() * 40;
      g.flat(x - s, z - s * 0.7, x + s, z + s * 0.7, 0.01, rng() < 0.5 ? '#7ac744' : '#93d95a');
    }
    const mesh = g.toMesh('grass_patches', this.scene, this.mats.flat);
    if (mesh) this.meshes.push(mesh);
  }

  private buildBlock(c: Ctx, b: BlockLayout, rng: RNG): void {
    const bc = blockCenter(b.i, b.j);
    const H = WORLD.blockSize / 2;
    c.g.box(bc.x, 0, bc.z, WORLD.blockSize, Y_WALK, WORLD.blockSize, SLAB_COLORS[b.kind], { top: SLAB_COLORS[b.kind] });
    c.phys.addSurface(bc.x, bc.z, WORLD.blockSize, WORLD.blockSize, 0, Y_WALK);
    this.map.ground.push({ x: bc.x, z: bc.z, w: WORLD.blockSize, d: WORLD.blockSize, rot: 0, color: SLAB_COLORS[b.kind] });

    const depthOf = (ids?: string[]) => (ids && ids.length ? Math.max(...ids.map((id) => BUILDINGS[id].d)) : 0);
    const dN = depthOf(b.rows.N),
      dS = depthOf(b.rows.S),
      dW = depthOf(b.rows.W),
      dE = depthOf(b.rows.E);

    const place = (ids: string[] | undefined, side: 'N' | 'S' | 'W' | 'E') => {
      if (!ids || !ids.length) return;
      const alongX = side === 'N' || side === 'S';
      const lo = alongX ? bc.x - H : bc.z - H + dS;
      const hi = alongX ? bc.x + H : bc.z + H - dN;
      const span = hi - lo;
      const sum = ids.reduce((s, id) => s + BUILDINGS[id].w, 0);
      let gap = (span - sum) / (ids.length + 1);
      if (gap < 0.6) {
        console.warn(`Blok ${b.name}/${side}: budynki nie mieszczą się (${sum.toFixed(1)} > ${span.toFixed(1)})`);
        gap = Math.max(0.2, gap);
      }
      let cur = lo + gap;
      for (const id of ids) {
        const def = BUILDINGS[id];
        const mid = cur + def.w / 2;
        let x: number, z: number, rot: number;
        if (side === 'N') {
          x = mid; z = bc.z + H - def.d / 2; rot = 0;
        } else if (side === 'S') {
          x = mid; z = bc.z - H + def.d / 2; rot = Math.PI;
        } else if (side === 'W') {
          x = bc.x - H + def.d / 2; z = mid; rot = -Math.PI / 2;
        } else {
          x = bc.x + H - def.d / 2; z = mid; rot = Math.PI / 2;
        }
        const p = buildBuilding(c, id, x, z, rot);
        this.placed.push(p);
        this.lastBlockPlaced.push(p);
        (this.anchors[id] ??= []).push(p);
        cur += def.w + gap;
      }
    };
    place(b.rows.N, 'N');
    place(b.rows.S, 'S');
    place(b.rows.W, 'W');
    place(b.rows.E, 'E');

    buildYard(c, b.yard, bc.x - H + dW, bc.z - H + dS, bc.x + H - dE, bc.z + H - dN, (b.i + b.j) % 2);
    void rng;
  }
}
