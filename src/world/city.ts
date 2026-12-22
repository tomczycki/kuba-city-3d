import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { BUILDINGS } from '../config/buildings';
import { BLOCKS, type BlockLayout } from '../config/districts';
import { WORLD, blockCenter } from '../config/world';
import { makeRng } from '../core/rng';
import { Geo } from '../gfx/geo';
import { TEX_SCALE, type Mats } from '../gfx/materials';
import { buildSignAtlas, type SignReq } from '../gfx/signs';
import type { Physics } from '../physics/physics';
import { buildBuilding, type Placed } from './buildingBuilder';
import { type ParkingBay, MapData, Y_WALK, type Breakable, type Ctx } from './ctx';
import { PropField } from './propField';
import { propKinds } from './propProtos';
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

/** bloki, których płytę stanowi trawa (reszta to płyty chodnikowe) */
const GRASS_BLOCKS: BlockLayout['kind'][] = ['residential', 'park', 'sport'];

export interface Coin {
  x: number;
  z: number;
  v: number;
}

/** siatka statyczna z położeniem sektora – do wyboru rzucających cienie w pobliżu */
export interface Chunk {
  mesh: Mesh;
  x: number;
  z: number;
  size: number;
}

/** Generuje całe miasto z konfiguracji (config/districts.ts + config/buildings.ts). */
export class City {
  map = new MapData();
  placed: Placed[] = [];
  anchors: Record<string, Placed[]> = {};
  coins: Coin[] = [];
  bays: ParkingBay[] = [];
  meshes: Mesh[] = [];
  /** sektory rzucające cienie */
  casterChunks: Chunk[] = [];
  props!: PropField;
  breakables: Breakable[] = [];
  signs: SignReq[] = [];

  constructor(private scene: Scene, private mats: Mats, private phys: Physics) {}

  anchor(id: string): Placed | undefined {
    return this.anchors[id]?.[0];
  }

  build(): void {
    const rng = makeRng(20240601);
    this.props = new PropField(propKinds(this.scene, this.mats));
    const ctx: Ctx = {
      g: new Geo(),
      glow: new Geo(),
      asphalt: new Geo(),
      paving: new Geo(),
      grass: new Geo(),
      lit: new Geo(),
      glass: new Geo(),
      tlNS: new Geo(),
      tlEW: new Geo(),
      props: this.props,
      breakables: this.breakables,
      rng,
      phys: this.phys,
      signs: this.signs,
      map: this.map,
      coins: this.coins,
      bays: this.bays,
    };
    this.buildGround();
    for (const b of BLOCKS) this.buildBlock(ctx, b);
    // drogi i rekwizyty uliczne (potrzebują znać położenie drzwi)
    buildRoads(ctx, this.placed.map((p) => p.door), (id) => this.anchor(id));
    buildOuterRing(ctx);
    this.flush(ctx);

    // mapa: nazwy dzielnic
    for (const b of BLOCKS) {
      const bc = blockCenter(b.i, b.j);
      this.map.labels.push({ x: bc.x, z: bc.z, text: b.name, size: 8 });
    }
  }

  private flush(ctx: Ctx): void {
    const add = (m: Mesh | null): Mesh | null => {
      if (m) this.meshes.push(m);
      return m;
    };
    // bryły miasta w sektorach 100×100 m (granice na osiach ulic) – niewidoczne są pomijane
    for (const cell of ctx.g.splitByGrid(100)) {
      const m = add(cell.geo.toMesh('city_' + cell.key, this.scene, this.mats.flat));
      if (m) this.casterChunks.push({ mesh: m, x: cell.x, z: cell.z, size: 100 });
    }
    add(ctx.glow.toMesh('city_glow', this.scene, this.mats.glow, { receive: false }));
    add(ctx.asphalt.worldUV(TEX_SCALE.asphalt).toMesh('asphalt', this.scene, this.mats.asphalt));
    add(ctx.paving.worldUV(TEX_SCALE.paving).toMesh('paving', this.scene, this.mats.paving));
    add(ctx.grass.worldUV(TEX_SCALE.grass).toMesh('grass', this.scene, this.mats.grass));
    add(ctx.lit.toMesh('windows_lit', this.scene, this.mats.windowLit));
    add(ctx.glass.toMesh('glass', this.scene, this.mats.carGlass));
    add(ctx.tlNS.toMesh('tl_ns', this.scene, this.mats.tlNS, { receive: false }));
    add(ctx.tlEW.toMesh('tl_ew', this.scene, this.mats.tlEW, { receive: false }));
    add(buildSignAtlas(this.scene, this.signs));
    const built = this.props.build(this.scene);
    this.meshes.push(...built.meshes);
    this.casterChunks.push(...built.casters);
  }

  private buildGround(): void {
    const ground = MeshBuilder.CreateGround('ground', { width: 3000, height: 3000 }, this.scene);
    const m = new StandardMaterial('groundmat', this.scene);
    const tex = (this.mats.grass.diffuseTexture as import('@babylonjs/core/Materials/Textures/texture').Texture).clone();
    tex.uScale = tex.vScale = 3000 / TEX_SCALE.grass;
    m.diffuseTexture = tex;
    m.diffuseColor = Color3.FromHexString('#8fdc54');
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
    const mesh = g.worldUV(TEX_SCALE.grass).toMesh('grass_patches', this.scene, this.mats.grass);
    if (mesh) this.meshes.push(mesh);
  }

  private buildBlock(c: Ctx, b: BlockLayout): void {
    const bc = blockCenter(b.i, b.j);
    const H = WORLD.blockSize / 2;
    const slab = GRASS_BLOCKS.includes(b.kind) ? c.grass : c.paving;
    slab.box(bc.x, 0, bc.z, WORLD.blockSize, Y_WALK, WORLD.blockSize, SLAB_COLORS[b.kind], { top: SLAB_COLORS[b.kind] });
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
        (this.anchors[id] ??= []).push(p);
        cur += def.w + gap;
      }
    };
    place(b.rows.N, 'N');
    place(b.rows.S, 'S');
    place(b.rows.W, 'W');
    place(b.rows.E, 'E');

    buildYard(c, b.yard, bc.x - H + dW, bc.z - H + dS, bc.x + H - dE, bc.z + H - dN, (b.i + b.j) % 2);
  }
}
