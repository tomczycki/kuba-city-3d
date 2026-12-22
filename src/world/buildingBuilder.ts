import { BUILDINGS, type BuildingDef } from '../config/buildings';
import { pick, randInt } from '../core/rng';
import { hex, shade, type Geo, type V3 } from '../gfx/geo';
import { WINDOW_LIT_DIFFUSE } from '../gfx/materials';
import type { Ctx } from './ctx';

export interface Placed {
  def: BuildingDef;
  x: number;
  z: number;
  rot: number;
  height: number;
  /** punkt tuż przed wejściem (świat) */
  door: { x: number; z: number };
  /** miejsca na auta (garaż) */
  slots: { x: number; z: number; rot: number }[];
}

const WIN_DARK = '#2b3a55';
const STONE = '#d7ccb8';

/** Buduje budynek w lokalnym układzie i rejestruje kolizje/napisy. Front = +Z, rot = obrót wokół Y. */
export function buildBuilding(c: Ctx, defId: string, x: number, z: number, rot: number): Placed {
  const def = BUILDINGS[defId];
  if (!def) throw new Error('Nieznany budynek: ' + defId);
  const { g, glow, rng } = c;
  const cs = Math.cos(rot),
    sn = Math.sin(rot);
  const wx = (lx: number, lz: number) => x + cs * lx + sn * lz;
  const wz = (lx: number, lz: number) => z - sn * lx + cs * lz;
  const wn = (nx: number, nz: number): [number, number] => [cs * nx + sn * nz, -sn * nx + cs * nz];
  const { w, d } = def;
  const Y0 = 0.12;

  const collide = (lx: number, lz: number, bw: number, bd: number, h: number) => c.phys.staticBox(wx(lx, lz), wz(lx, lz), bw, bd, h, rot, true);
  const sign = (text: string, bg: string, fg: string, sw: number, sh: number, lx: number, ly: number, lz: number, nx: number, nz: number) => {
    const [a, b] = wn(nx, nz);
    c.signs.push({ text, bg, fg, w: sw, h: sh, x: wx(lx, lz) + a * 0.06, y: ly + Y0, z: wz(lx, lz) + b * 0.06, nx: a, nz: b });
  };

  c.surf = (lx, lz, bw, bd, top) => c.phys.addSurface(wx(lx, lz), wz(lx, lz), bw, bd, rot, Y0 + top);
  c.routeFloor = (lx, lz, bw, bd, top) => c.phys.addSurface(wx(lx, lz), wz(lx, lz), bw, bd, rot, Y0 + top, false, true);
  g.pushT(x, Y0, z, rot);
  glow.pushT(x, Y0, z, rot);
  c.lit.pushT(x, Y0, z, rot);
  c.glass.pushT(x, Y0, z, rot);

  const slots: Placed['slots'] = [];
  let H = 0;
  let roofH = 0;

  if (def.kind === 'garage') {
    H = buildGarage(c, def, collide, sign);
    // trzy stanowiska z pasami + dwa boczne (nowe auta ze sklepu)
    for (const [sx, sz] of [[-11, -1.5], [0, -1.5], [11, -1.5], [-15.2, 4], [15.2, 4]] as const) slots.push({ x: wx(sx, sz), z: wz(sx, sz), rot });
  } else if (def.kind === 'workshop') {
    H = buildWorkshop(c, def, collide, sign);
    slots.push({ x: wx(0, -3.5), z: wz(0, -3.5), rot });
  } else if (def.kind === 'gas') {
    H = buildGas(c, def, collide, sign);
  } else if (def.kind === 'station') {
    H = buildStation(c, def, collide, sign);
  } else if (def.kind === 'round') {
    H = buildRound(c, def, rng, (r, h) => c.phys.staticCyl(x, z, r, h, true));
  } else if (def.kind === 'stepped') {
    H = buildStepped(c, def, collide);
  } else {
    const r = buildStandard(c, def, collide, sign);
    H = r.H;
    roofH = r.roofH;
  }

  c.glass.popT();
  c.lit.popT();
  glow.popT();
  g.popT();

  const [fx, fz] = wn(0, 1);
  const door = { x: wx(0, d / 2) + fx * 2.2, z: wz(0, d / 2) + fz * 2.2 };
  c.map.buildings.push({ x, z, w, d, rot, color: def.mapColor ?? '#ced4da' });
  return { def, x, z, rot, height: H + roofH, door, slots };
}

// ============================================================ STANDARD

interface Face {
  n: [number, number];
  u: [number, number];
  len: number;
  off: number;
  front: boolean;
}

function faces(w: number, d: number): Face[] {
  return [
    { n: [0, 1], u: [1, 0], len: w, off: d / 2, front: true },
    { n: [0, -1], u: [-1, 0], len: w, off: d / 2, front: false },
    { n: [1, 0], u: [0, -1], len: d, off: w / 2, front: false },
    { n: [-1, 0], u: [0, 1], len: d, off: w / 2, front: false },
  ];
}

/** kolor okna podzielony przez barwę materiału: w dzień wygląda jak zwykłe, wieczorem świeci ciepło */
function litColor(c: string): [number, number, number] {
  const [r, g, b] = hex(c);
  return [Math.min(2, r / WINDOW_LIT_DIFFUSE[0]), Math.min(2, g / WINDOW_LIT_DIFFUSE[1]), Math.min(2, b / WINDOW_LIT_DIFFUSE[2])];
}

/** szyba: zapalana wieczorem (z prawdopodobieństwem `p`) albo zwykła */
function pane(c: Ctx, p: number, at: V3, u: [number, number], n: [number, number], w: number, h: number, color: string, off: number): void {
  if (c.rng() < p) c.lit.panel(at, u, n, w, h, litColor(color), off);
  else c.g.panel(at, u, n, w, h, color, off);
}

type Collide = (lx: number, lz: number, bw: number, bd: number, h: number) => unknown;
type SignFn = (text: string, bg: string, fg: string, sw: number, sh: number, lx: number, ly: number, lz: number, nx: number, nz: number) => void;

function windowsOnFace(c: Ctx, def: BuildingDef, f: Face, floors: number, gh: number, fh: number, wallCol: string, skipGroundFront: boolean, rngv: () => number): void {
  const g = c.g;
  const win = def.windows;
  const homey = !!win.shutter || def.ground === 'door';
  if (win.style === 'none') return;
  const cx = f.n[0] * f.off,
    cz = f.n[1] * f.off;
  for (let k = 0; k < floors; k++) {
    const y0 = k === 0 ? 0 : gh + (k - 1) * fh;
    const hk = k === 0 ? gh : fh;
    if (k === 0 && f.front && skipGroundFront) continue;
    if (win.style === 'glass') {
      const col = shade(wallCol, 0.9 + rngv() * 0.2);
      g.panel([cx, y0 + hk / 2, cz], f.u, f.n, f.len - 0.6, hk - 0.5, col, 0.04);
      // słupki
      const cols = Math.floor(f.len / 3);
      const step = f.len / cols;
      for (let i = 0; i <= cols; i++) {
        const s = (i - cols / 2) * step;
        g.panel([cx + f.u[0] * s, y0 + hk / 2, cz + f.u[1] * s], f.u, f.n, 0.12, hk, win.frame, 0.06);
      }
      // niektóre pokoje biurowe zostają zapalone na noc
      for (let i = 0; i < cols; i++) {
        if (rngv() > 0.2) continue;
        const s = (i - (cols - 1) / 2) * step;
        c.lit.panel([cx + f.u[0] * s, y0 + hk / 2, cz + f.u[1] * s], f.u, f.n, step - 0.16, hk - 0.7, litColor(col), 0.05);
      }
      g.panel([cx, y0 + hk - 0.12, cz], f.u, f.n, f.len, 0.2, win.frame, 0.06);
      continue;
    }
    const cols = Math.max(1, Math.floor((f.len - 2) / win.spacing));
    for (let i = 0; i < cols; i++) {
      const s = (i - (cols - 1) / 2) * win.spacing;
      if (k === 0 && f.front && Math.abs(s) < 1.8) continue;
      const cy = y0 + hk / 2 + 0.1;
      const p: V3 = [cx + f.u[0] * s, cy, cz + f.u[1] * s];
      if (win.style === 'band') {
        g.panel(p, f.u, f.n, win.w + 0.6, win.h + 0.2, win.frame, 0.03);
        pane(c, 0.28, p, f.u, f.n, win.w + 0.3, win.h, win.color, 0.06);
      } else {
        g.panel(p, f.u, f.n, win.w + 0.34, win.h + 0.34, win.frame, 0.03);
        pane(c, 0.32, p, f.u, f.n, win.w, win.h, win.color, 0.06);
        g.panel(p, f.u, f.n, 0.07, win.h, win.frame, 0.08);
        if (win.shutter) {
          for (const sg of [-1, 1]) g.panel([p[0] + f.u[0] * sg * (win.w / 2 + 0.42), p[1], p[2] + f.u[1] * sg * (win.w / 2 + 0.42)], f.u, f.n, 0.55, win.h + 0.3, win.shutter, 0.05);
        }
        // parapet (bryła daje cień i głębię) i czasem skrzynka z kwiatami
        const along = Math.abs(f.u[0]) > 0.5;
        const sill = (y: number, depth: number, h: number, len: number, col: string) => g.box(p[0] + f.n[0] * depth / 2, y, p[2] + f.n[1] * depth / 2, along ? len : depth, h, along ? depth : len, col);
        sill(cy - win.h / 2 - 0.17, 0.2, 0.09, win.w + 0.44, win.frame);
        if (homey && k > 0 && rngv() < 0.13) {
          sill(cy - win.h / 2 - 0.42, 0.34, 0.24, win.w + 0.1, '#8d5524');
          const bloom = pick(c.rng, ['#ff595e', '#ffca3a', '#ff8fab', '#ffffff', '#b388ff']);
          for (let q = -1; q <= 1; q++) g.blob(p[0] + f.n[0] * 0.2 + f.u[0] * q * win.w * 0.3, cy - win.h / 2 - 0.12, p[2] + f.n[1] * 0.2 + f.u[1] * q * win.w * 0.3, 0.17, 0.13, 0.17, q ? bloom : '#3f9b4f', c.rng, { sides: 4, rings: 2 });
        }
      }
    }
  }
}

function groundFront(g: Geo, def: BuildingDef, f: Face, gh: number, rng: () => number): void {
  const mode = def.ground ?? 'door';
  const cx = 0,
    cz = def.d / 2;
  const f0: V3 = [0, 0, 0];
  void f0;
  const doorCol = pick(rng, ['#6d4c41', '#c1121f', '#1d3557', '#2a9d8f', '#e07a1f']);
  const door = (dw = 2.1, dh = 2.8) => {
    g.panel([cx, dh / 2, cz], [1, 0], [0, 1], dw + 0.5, dh + 0.3, def.trim, 0.04);
    g.panel([cx, dh / 2, cz], [1, 0], [0, 1], dw, dh, doorCol, 0.07);
    g.panel([cx - dw / 4, dh / 2 + 0.3, cz], [1, 0], [0, 1], dw / 2 - 0.2, dh * 0.45, '#cfefff', 0.09);
    g.panel([cx + dw / 4, dh / 2 + 0.3, cz], [1, 0], [0, 1], dw / 2 - 0.2, dh * 0.45, '#cfefff', 0.09);
    g.box(cx, 0, cz + 0.55, dw + 1, 0.12, 1.1, '#bfc5cc');
  };
  if (mode === 'shop') {
    const sw = def.w / 2 - 2.6;
    for (const sg of [-1, 1]) {
      const px = sg * (1.8 + sw / 2 + 0.7);
      g.panel([px, gh * 0.5 + 0.1, cz], [1, 0], [0, 1], sw + 0.4, gh - 0.9, def.trim, 0.04);
      g.panel([px, gh * 0.5 + 0.1, cz], [1, 0], [0, 1], sw, gh - 1.3, '#bfe9ff', 0.07);
      g.panel([px, 0.45, cz], [1, 0], [0, 1], sw + 0.4, 0.8, shade(def.trim, 0.85), 0.05);
    }
    door(2.0, Math.min(2.9, gh - 0.7));
  } else if (mode === 'arcade') {
    g.panel([0, (gh - 0.2) / 2 + 0.1, cz], [1, 0], [0, 1], def.w - 1.2, gh - 0.4, '#5a7fa0', 0.05);
    const n = Math.floor(def.w / 3);
    for (let i = 0; i <= n; i++) g.panel([(i - n / 2) * (def.w / n), gh / 2, cz], [1, 0], [0, 1], 0.25, gh, def.trim, 0.08);
    door(3.2, Math.min(3, gh - 0.5));
  } else if (mode === 'garagedoors') {
    const n = Math.max(1, Math.floor(def.w / 9));
    const dc = def.groundColor ?? '#6d6875';
    for (let i = 0; i < n; i++) {
      const px = (i - (n - 1) / 2) * (def.w / n);
      const dh = Math.min(gh - 0.8, 4.4);
      g.panel([px, dh / 2, cz], [1, 0], [0, 1], 6.4, dh + 0.3, '#ffffff', 0.04);
      g.panel([px, dh / 2, cz], [1, 0], [0, 1], 6, dh, dc, 0.07);
      for (let k = 1; k < 6; k++) g.panel([px, (dh / 6) * k, cz], [1, 0], [0, 1], 6, 0.08, shade(dc, 0.7), 0.09);
    }
  } else if (mode === 'door') {
    door();
  }
}

function buildStandard(c: Ctx, def: BuildingDef, collide: Collide, sign: SignFn): { H: number; roofH: number } {
  const { g, glow, rng } = c;
  const { w, d } = def;
  const floors = randInt(rng, def.floors[0], def.floors[1]);
  const fh = def.fh;
  const gh = def.groundH ?? fh;
  const H = gh + (floors - 1) * fh;
  const wall = pick(rng, def.walls);

  // korpus (ściany lekko ciemniejsze u dołu – udawane cieniowanie przy ziemi)
  const body = g.vertexCount;
  if (def.rainbow) {
    const n = def.rainbow.length;
    for (let i = 0; i < n; i++) g.box(-w / 2 + (i + 0.5) * (w / n), 0, 0, w / n + 0.02, H, d, def.rainbow[i]);
  } else {
    g.box(0, 0, 0, w, H, d, wall);
  }
  g.gradeHeight(body, 0.12, 0.12 + H, 0.86);
  g.box(0, 0, 0, w + 0.3, 0.9, d + 0.3, def.plinth ?? shade(wall, 0.78));
  g.box(0, H - 0.05, 0, w + 0.6, 0.45, d + 0.6, def.trim);
  // gzyms nad parterem i rynny w narożnikach
  if (floors >= 3 && def.windows.style !== 'glass') g.box(0, gh - 0.12, 0, w + 0.22, 0.22, d + 0.22, def.trim);
  if (floors <= 4 && def.windows.style === 'grid') for (const sx of [-1, 1]) g.box(sx * (w / 2 + 0.07), 0.9, d / 2 + 0.07, 0.12, H - 0.9, 0.12, '#8d99ae');

  const gMode = def.ground ?? 'none';
  const skip = gMode !== 'none';
  const rv = () => rng();
  for (const f of faces(w, d)) windowsOnFace(c, def, f, floors, gh, fh, wall, skip, rv);
  if (gMode !== 'none') groundFront(g, def, faces(w, d)[0], gh, rv);

  collide(0, 0, w, d, H);

  // dach
  const r = def.roof;
  let roofH = 0;
  if (r.type === 'flat') {
    g.box(0, H + 0.3, 0, w + 0.5, 0.3, d + 0.5, r.color);
    g.box(0, H + 0.4, d / 2 + 0.2, w + 0.7, 0.8, 0.25, def.trim);
    g.box(0, H + 0.4, -d / 2 - 0.2, w + 0.7, 0.8, 0.25, def.trim);
    g.box(w / 2 + 0.2, H + 0.4, 0, 0.25, 0.8, d + 0.4, def.trim);
    g.box(-w / 2 - 0.2, H + 0.4, 0, 0.25, 0.8, d + 0.4, def.trim);
    roofH = 0.9;
  } else if (r.type === 'gable') {
    roofH = r.h ?? 3;
    if (r.ridge === 'z') g.gable(0, H + 0.2, 0, d, w, roofH, r.color, { over: 0.55, rot: Math.PI / 2, end: shade(r.color, 0.8) });
    else g.gable(0, H + 0.2, 0, w, d, roofH, r.color, { over: 0.55, end: shade(r.color, 0.8) });
  } else if (r.type === 'hip') {
    roofH = r.h ?? 3;
    g.hip(0, H + 0.2, 0, w, d, roofH, r.color, { over: 0.6, ridge: 0.2 });
  } else if (r.type === 'sawtooth') {
    const n = Math.max(2, Math.floor(d / 6));
    const L = d / n;
    for (let i = 0; i < n; i++) {
      const z0 = -d / 2 + i * L;
      g.extrudeX([[z0, H], [z0 + L, H], [z0 + L, H + 2.6]], -w / 2 - 0.2, w / 2 + 0.2, r.color, { end: shade(r.color, 0.8) });
      g.panel([0, H + 1.3, z0 + L + 0.01], [1, 0], [0, 1], w - 1, 2.2, '#b5e3f5', 0.0);
    }
    roofH = 2.6;
  } else if (r.type === 'arch') {
    const rr = d / 2;
    const rh = rr * 0.55;
    const prof: [number, number][] = [];
    for (let k = 0; k <= 10; k++) {
      const a = (Math.PI * k) / 10;
      prof.push([Math.cos(a) * rr, H + Math.sin(a) * rh]);
    }
    g.extrudeX(prof, -w / 2, w / 2, r.color, { end: wallEnd(def), ref: [0, H + rh * 0.3, 0] });
    roofH = rh;
  }

  roofDetails(c, def, H, roofH);

  // elementy dodatkowe
  const ctx: FeatureCtx = { c, def, collide, sign, H, roofH, floors, gh, fh, w, d, portico: null };
  for (const f of def.features ?? []) feature(ctx, f);
  void glow;
  return { H, roofH };
}

const wallEnd = (def: BuildingDef) => shade(def.walls[0], 0.95);

const BUSY_ROOF = ['helipad', 'dome', 'clocktower', 'balloons', 'icecone', 'smokestack', 'watertank', 'ac', 'solar', 'sign'];

/** kalenica na dachach skośnych; na płaskich – klimatyzatory, wywietrzniki, świetliki */
function roofDetails(c: Ctx, def: BuildingDef, H: number, roofH: number): void {
  const { g, rng } = c;
  const { w, d } = def;
  const r = def.roof;
  if (r.type === 'gable') {
    const cap = shade(r.color, 0.72);
    if (r.ridge === 'z') g.box(0, H + 0.2 + roofH - 0.06, 0, 0.3, 0.18, d + 1.1, cap);
    else g.box(0, H + 0.2 + roofH - 0.06, 0, w + 1.1, 0.18, 0.3, cap);
    return;
  }
  if (r.type !== 'flat' || (def.features ?? []).some((f) => BUSY_ROOF.includes(f.t))) return;
  const y = H + 0.6;
  const n = 1 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const px = (rng() - 0.5) * (w - 4),
      pz = (rng() - 0.5) * (d - 4);
    const kind = rng();
    if (kind < 0.45) {
      g.box(px, y, pz, 1.6, 0.8, 1.2, '#cfd4da');
      g.box(px, y + 0.8, pz, 1.0, 0.08, 0.7, '#6c757d');
    } else if (kind < 0.75) {
      g.cyl(px, y, pz, 0.3, 0.3, 0.9, 6, '#adb5bd');
      g.cyl(px, y + 0.9, pz, 0.45, 0.45, 0.1, 6, '#868e96');
    } else {
      g.frustum(px, y, pz, 2.2, 1.6, 1.8, 1.2, 0.35, '#8ecae6');
    }
  }
}

interface FeatureCtx {
  c: Ctx;
  def: BuildingDef;
  collide: Collide;
  sign: SignFn;
  H: number;
  roofH: number;
  floors: number;
  gh: number;
  fh: number;
  w: number;
  d: number;
  portico: { span: number; h: number } | null;
}

function feature(F: FeatureCtx, f: { t: string; [k: string]: unknown }): void {
  const { c, def, H, w, d } = F;
  const { g, glow, rng } = c;
  const str = (k: string, dflt: string) => (typeof f[k] === 'string' ? (f[k] as string) : dflt);
  const num = (k: string, dflt: number) => (typeof f[k] === 'number' ? (f[k] as number) : dflt);
  switch (f.t) {
    case 'chimney': {
      const hh = F.roofH * 0.8 + 1.8;
      g.box(w * 0.25, H, -d * 0.18, 1.1, hh, 1.1, '#a0522d');
      g.box(w * 0.25, H + hh, -d * 0.18, 1.4, 0.25, 1.4, '#6d4c41');
      break;
    }
    case 'porch': {
      g.box(0, 2.9, d / 2 + 1.1, 3.8, 0.2, 2.4, def.roof.color);
      for (const sx of [-1.7, 1.7]) g.box(sx, 0, d / 2 + 2.0, 0.18, 2.9, 0.18, '#ffffff');
      break;
    }
    case 'stripe': {
      g.box(0, num('y', 3), 0, w + 0.14, num('h', 0.6), d + 0.14, str('color', '#e76f51'));
      break;
    }
    case 'garagedoor': {
      const px = -w * 0.3;
      g.panel([px, 1.3, d / 2], [1, 0], [0, 1], 3.8, 2.6, '#adb5bd', 0.07);
      for (let k = 1; k < 5; k++) g.panel([px, k * 0.52, d / 2], [1, 0], [0, 1], 3.8, 0.06, '#7d8791', 0.09);
      break;
    }
    case 'solar': {
      for (let i = 0; i < 3; i++) g.hexa([[-w * 0.3 + i * 2.2, H + 0.6, -1], [-w * 0.3 + i * 2.2, H + 0.6, 1], [-w * 0.3 + i * 2.0 + 1.9, H + 0.6, 1], [-w * 0.3 + i * 2.0 + 1.9, H + 0.6, -1], [-w * 0.3 + i * 2.2, H + 0.9, -1], [-w * 0.3 + i * 2.2, H + 1.4, 1], [-w * 0.3 + i * 2.0 + 1.9, H + 1.4, 1], [-w * 0.3 + i * 2.0 + 1.9, H + 0.9, -1]], '#1d3557', '#2a4d8f');
      break;
    }
    case 'columns': {
      const n = num('n', 4);
      const ch = num('h', Math.min(H * 0.8, 7));
      const span = Math.min(w - 4, n * 3.2);
      for (let i = 0; i < n; i++) {
        const px = (i - (n - 1) / 2) * (span / Math.max(1, n - 1));
        g.cyl(px, 0.4, d / 2 + 1.5, 0.45, 0.4, ch, 8, '#f5efe3');
      }
      g.box(0, 0, d / 2 + 1.5, span + 2, 0.4, 2.6, STONE);
      g.box(0, ch + 0.4, d / 2 + 0.9, span + 1.6, 0.6, 3.2, '#efe6d6');
      F.portico = { span: span + 1.6, h: ch + 1.0 };
      break;
    }
    case 'pediment': {
      const p = F.portico;
      if (!p) break;
      g.extrudeX([[d / 2 - 0.7, p.h], [d / 2 + 2.5, p.h], [d / 2 + 0.9, p.h + 2.6]], -p.span / 2, p.span / 2, '#efe6d6', { end: '#e0d4bd' });
      break;
    }
    case 'balcony': {
      const by = F.gh + 0.2;
      g.box(0, by, d / 2 + 0.7, 4.2, 0.2, 1.4, '#ffffff');
      g.box(0, by + 0.2, d / 2 + 1.35, 4.2, 0.9, 0.08, '#ffffff');
      for (const sx of [-2.05, 2.05]) g.box(sx, by + 0.2, d / 2 + 0.7, 0.08, 0.9, 1.3, '#ffffff');
      break;
    }
    case 'balconies': {
      const col = str('color', '#e76f51');
      const cols = Math.max(1, Math.floor((w - 2) / 3.2));
      for (let k = 1; k < F.floors; k++) {
        const by = F.gh + (k - 1) * F.fh;
        for (let i = 0; i < cols; i++) {
          if ((i + k) % 2) continue;
          const px = (i - (cols - 1) / 2) * 3.2;
          g.box(px, by, d / 2 + 0.6, 2.2, 0.15, 1.2, '#ffffff');
          g.box(px, by + 0.15, d / 2 + 1.15, 2.2, 0.8, 0.07, col);
        }
      }
      break;
    }
    case 'watertank': {
      g.cyl(w * 0.25, H + 0.5, 0, 1.6, 1.6, 2.2, 8, '#8d6e63');
      g.cyl(w * 0.25, H + 2.7, 0, 1.7, 0.1, 0.8, 8, '#6d4c41');
      for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(w * 0.25 + a * 1.1, H + 0.3, b * 1.1, 0.14, 0.4, 0.14, '#5c4033');
      break;
    }
    case 'antenna': {
      const ah = num('h', 8);
      g.cyl(0, H + 0.9, 0, 0.35, 0.12, ah, 5, '#b0b7c0');
      glow.box(0, H + 0.9 + ah, 0, 0.5, 0.5, 0.5, '#ff3030');
      break;
    }
    case 'ac': {
      for (let i = 0; i < 3; i++) g.box(-w * 0.28 + i * 3, H + 0.9, d * 0.2, 2, 1.1, 1.6, '#d0d4d9');
      break;
    }
    case 'canopy': {
      const cw = num('w', 8);
      const col = str('color', '#c1121f');
      g.box(0, 3.5, d / 2 + 2.2, cw, 0.25, 4.4, col);
      for (const sx of [-cw / 2 + 0.3, cw / 2 - 0.3]) g.box(sx, 0, d / 2 + 4.1, 0.2, 3.5, 0.2, '#ffffff');
      break;
    }
    case 'awning': {
      const cols = (f.colors as string[]) ?? ['#e63946', '#ffffff'];
      const aw = Math.min(w - 2, 20);
      const n = Math.floor(aw / 0.8);
      const y = F.gh - 0.7;
      for (let i = 0; i < n; i++) {
        const x0 = -aw / 2 + i * (aw / n);
        const x1 = x0 + aw / n;
        g.hexa([[x0, y, d / 2], [x0, y - 0.7, d / 2 + 1.9], [x1, y - 0.7, d / 2 + 1.9], [x1, y, d / 2], [x0, y + 0.18, d / 2], [x0, y - 0.52, d / 2 + 1.9], [x1, y - 0.52, d / 2 + 1.9], [x1, y + 0.18, d / 2]], cols[i % cols.length]);
      }
      break;
    }
    case 'sign': {
      const text = str('text', '');
      const sw = num('w', 6),
        sh = num('h', 1.5);
      if (f.onRoof) {
        const ry = H + F.roofH + 0.4;
        for (const sx of [-sw / 2 + 0.6, sw / 2 - 0.6]) g.box(sx, H, 0, 0.2, ry - H + 0.5, 0.2, '#4a4e69');
        F.sign(text, str('bg', '#c1121f'), str('fg', '#ffffff'), sw, sh, 0, ry + sh / 2 + 0.4, 0.2, 0, 1);
        F.sign(text, str('bg', '#c1121f'), str('fg', '#ffffff'), sw, sh, 0, ry + sh / 2 + 0.4, -0.2, 0, -1);
      } else {
        F.sign(text, str('bg', '#c1121f'), str('fg', '#ffffff'), sw, sh, 0, num('y', 4), d / 2 + 0.1, 0, 1);
      }
      break;
    }
    case 'clocktower': {
      const th = num('h', 7);
      const tw = 5;
      const tz = d * 0.1;
      g.box(0, H, tz, tw, th, tw, shade(def.walls[0], 0.95), { top: def.trim });
      g.box(0, H + th, tz, tw + 0.8, 0.4, tw + 0.8, def.trim);
      g.hip(0, H + th + 0.4, tz, tw, tw, 3.4, def.roof.color === '#6c757d' ? '#8d99ae' : def.roof.color, { over: 0.4, ridge: 0.05 });
      if (!f.plain) {
        for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const px = nx * (tw / 2 + 0.05),
            pz = tz + nz * (tw / 2 + 0.05);
          g.panel([px, H + th - 1.6, pz], [nz, -nx], [nx, nz], 2.4, 2.4, '#ffffff', 0.04);
          g.panel([px, H + th - 1.6, pz], [nz, -nx], [nx, nz], 0.12, 1.0, '#222222', 0.07);
          g.panel([px + nx * 0.0, H + th - 1.3, pz], [nz, -nx], [nx, nz], 0.8, 0.12, '#222222', 0.07);
        }
      }
      break;
    }
    case 'flag': {
      g.cyl(w / 2 - 2, H, d / 2 - 2, 0.1, 0.07, 6, 5, '#e0e0e0');
      g.box(w / 2 - 2, H + 5, d / 2 - 2 + 0.7, 0.04, 1.0, 1.4, '#e63946');
      g.box(w / 2 - 2, H + 5.5, d / 2 - 2 + 0.7, 0.05, 0.5, 1.4, '#ffffff');
      break;
    }
    case 'redcross': {
      const y = F.gh + 2.2;
      g.panel([w * 0.28, y, d / 2], [1, 0], [0, 1], 4.4, 4.4, '#ffffff', 0.1);
      g.panel([w * 0.28, y, d / 2], [1, 0], [0, 1], 3.4, 1.1, '#e63946', 0.13);
      g.panel([w * 0.28, y, d / 2], [1, 0], [0, 1], 1.1, 3.4, '#e63946', 0.13);
      break;
    }
    case 'helipad': {
      g.cyl(0, H + 0.6, 0, 6, 6, 0.2, 12, '#6c757d');
      g.flat(-1.3, -2, -0.9, 2, H + 0.85, '#ffffff');
      g.flat(0.9, -2, 1.3, 2, H + 0.85, '#ffffff');
      g.flat(-1.3, -0.2, 1.3, 0.2, H + 0.85, '#ffffff');
      break;
    }
    case 'steps': {
      for (let i = 0; i < 4; i++) {
        g.box(0, 0, d / 2 + 0.6 + i * 0.5, 7 - i * 0.4, 0.14 * (4 - i), 1, '#d9d2c3');
        // stopnie do wchodzenia: każdy ma 0,5 m głębokości i 14 cm wysokości
        F.c.surf?.(0, d / 2 + 0.35 + i * 0.5, 7 - i * 0.4, 0.5, 0.14 * (4 - i));
      }
      break;
    }
    case 'dome': {
      const ry = H + F.roofH;
      g.cyl(0, ry, -d * 0.1, 5, 5, 2.4, 12, '#efe6d6');
      g.dome(0, ry + 2.4, -d * 0.1, 5.2, '#8ecae6', { sides: 12, rings: 4 });
      g.cyl(0, ry + 7.5, -d * 0.1, 0.18, 0.05, 2.2, 5, '#c9a227');
      break;
    }
    case 'balloons': {
      const cols = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93'];
      for (let i = 0; i < 5; i++) {
        const px = -3 + i * 1.5;
        g.cyl(px, H + 0.6, 0, 0.03, 0.03, 2.2 + (i % 2) * 0.6, 3, '#ffffff');
        g.blob(px, H + 3.5 + (i % 2) * 0.6, 0, 0.7, 0.85, 0.7, cols[i], rng, { sides: 6, rings: 4 });
      }
      break;
    }
    case 'icecone': {
      g.cyl(0, H + 0.8, 0, 0.25, 1.7, 4.4, 8, '#e9b872');
      g.blob(0, H + 5.7, 0, 1.9, 1.5, 1.9, '#ff8fab', rng);
      g.blob(0, H + 7.0, 0, 1.4, 1.2, 1.4, '#fff1f3', rng);
      g.blob(0.1, H + 8.1, 0, 0.45, 0.45, 0.45, '#e63946', rng, { sides: 5, rings: 3 });
      break;
    }
    case 'smokestack': {
      const n = num('n', 2);
      for (let i = 0; i < n; i++) {
        const px = -w * 0.3 + i * 4.5;
        g.cyl(px, H, -d * 0.25, 1.4, 1.0, 11, 8, '#9d4b3b');
        g.cyl(px, H + 9, -d * 0.25, 1.1, 1.0, 1.0, 8, '#ffffff');
        g.cyl(px, H + 10, -d * 0.25, 1.05, 1.0, 1.0, 8, '#e63946');
        g.blob(px + 0.8, H + 13.2, -d * 0.25, 1.6, 1.2, 1.6, '#f1f3f5', rng, { sides: 6, rings: 4, jitter: 0.02 });
        g.blob(px + 2.0, H + 15, -d * 0.25, 1.2, 0.9, 1.2, '#f8f9fa', rng, { sides: 6, rings: 4, jitter: 0.02 });
      }
      break;
    }
    default:
      break;
  }
}

// ============================================================ SPECJALNE

function buildStepped(c: Ctx, def: BuildingDef, collide: Collide): number {
  const { g, glow, rng } = c;
  const tiers = def.tiers ?? [{ scale: 1, floors: 8 }];
  const wall = pick(rng, def.walls);
  let y = 0;
  const fh = def.fh;
  tiers.forEach((t, ti) => {
    const tw = def.w * t.scale,
      td = def.d * t.scale;
    const th = t.floors * fh + (ti === 0 ? 1.5 : 0);
    g.box(0, y, 0, tw, th, td, wall);
    g.box(0, y + th - 0.2, 0, tw + 0.5, 0.5, td + 0.5, def.trim);
    const sub: BuildingDef = { ...def, w: tw, d: td };
    for (const f of faces(tw, td)) {
      // okna na całych kondygnacjach
      for (let k = 0; k < t.floors; k++) {
        const yy = y + (ti === 0 ? 1.5 : 0) + k * fh;
        if (ti === 0 && k === 0 && f.front) continue;
        const cols = Math.max(1, Math.floor((f.len - 1.5) / 3));
        for (let i = 0; i < cols; i++) {
          const s = (i - (cols - 1) / 2) * (f.len / cols);
          const p: V3 = [f.n[0] * f.off + f.u[0] * s, yy + fh / 2, f.n[1] * f.off + f.u[1] * s];
          g.panel(p, f.u, f.n, 1.1, fh - 1.4, def.trim, 0.04);
          pane(c, 0.3, p, f.u, f.n, 0.9, fh - 1.6, '#3b6a8f', 0.07);
        }
      }
    }
    void sub;
    y += th;
  });
  // przyziemie
  g.panel([0, 1.3, def.d / 2], [1, 0], [0, 1], def.w - 2, 2.2, '#5a7fa0', 0.05);
  g.panel([0, 1.2, def.d / 2], [1, 0], [0, 1], 2.6, 2.4, '#c9a227', 0.08);
  g.cyl(0, y, 0, 1.2, 0.05, 6, 6, '#c9a227');
  glow.cyl(0, y + 6, 0, 0.12, 0.12, 2.2, 5, '#ffe28a');
  collide(0, 0, def.w, def.d, y);
  return y + 6;
}

function buildRound(c: Ctx, def: BuildingDef, rng: () => number, collideCyl: (r: number, h: number) => void): number {
  const { g } = c;
  const floors = randInt(rng, def.floors[0], def.floors[1]);
  const R = def.w / 2;
  const sides = 16;
  const H = 4.5 + floors * def.fh;
  const wall = pick(rng, def.walls);
  g.cyl(0, 0, 0, R, R, H, sides, wall);
  g.cyl(0, 0, 0, R + 0.3, R + 0.3, 4.4, sides, '#5a7fa0');
  g.cyl(0, H, 0, R + 0.6, R + 0.6, 0.5, sides, def.trim);
  for (let k = 0; k < floors; k++) {
    const y = 4.5 + k * def.fh + def.fh / 2;
    for (let i = 0; i < sides; i++) {
      const a = ((i + 0.5) / sides) * Math.PI * 2;
      const nx = Math.cos(a),
        nz = Math.sin(a);
      const rr = R * Math.cos(Math.PI / sides);
      pane(c, 0.3, [nx * rr, y, nz * rr], [-nz, nx], [nx, nz], 2.7, def.fh - 1.2, def.windows.color, 0.05);
    }
  }
  g.cyl(0, H + 0.5, 0, R * 0.55, R * 0.55, 2.6, 10, '#ced4da');
  g.cyl(0, H + 3.1, 0, 0.3, 0.1, 10, 5, '#b0b7c0');
  c.glow.box(0, H + 13, 0, 0.6, 0.6, 0.6, '#ff3030');
  c.glow.cyl(0, H + 0.4, 0, R + 0.7, R + 0.7, 0.12, sides, '#bfe9ff');
  collideCyl(R, H);
  return H + 13;
}

function buildGas(c: Ctx, def: BuildingDef, collide: Collide, sign: SignFn): number {
  const { g, glow } = c;
  const { w, d } = def;
  // sklepik z tyłu
  g.box(-w / 2 + 7.5, 0, -d / 2 + 4, 15, 3.8, 8, '#f8f9fa');
  g.box(-w / 2 + 7.5, 3.8, -d / 2 + 4, 15.6, 0.4, 8.6, '#e63946');
  g.panel([-w / 2 + 7.5, 1.9, -d / 2 + 8.02], [1, 0], [0, 1], 12, 2, '#bfe9ff', 0.03);
  g.panel([-w / 2 + 7.5, 1.4, -d / 2 + 8.02], [1, 0], [0, 1], 1.8, 2.6, '#6d4c41', 0.05);
  collide(-w / 2 + 7.5, -d / 2 + 4, 15, 8, 4.2);
  // zadaszenie
  const cz = d / 2 - 5;
  g.box(2, 5, cz, 20, 0.5, 9, '#ffffff');
  g.box(2, 4.9, cz + 4.6, 20.2, 0.9, 0.3, '#e63946');
  g.box(2, 4.9, cz - 4.6, 20.2, 0.9, 0.3, '#e63946');
  for (const sx of [-6, 10]) {
    g.box(sx, 0, cz - 3.5, 0.6, 5, 0.6, '#d0d4d9');
    collide(sx, cz - 3.5, 0.6, 0.6, 5);
  }
  sign('STACJA', '#e63946', '#ffffff', 6, 1.4, 2, 5.4, cz + 4.8, 0, 1);
  // dystrybutory
  for (const sx of [-2, 6]) {
    g.box(sx, 0, cz, 0.9, 1.5, 0.6, '#ffca3a');
    g.box(sx, 1.2, cz, 0.95, 0.4, 0.65, '#e63946');
    glow.box(sx, 1.0, cz + 0.33, 0.5, 0.25, 0.02, '#a8ffcf');
  }
  return 6;
}

function buildStation(c: Ctx, def: BuildingDef, collide: Collide, sign: SignFn): number {
  const { g } = c;
  const { w, d } = def;
  const hallW = 24,
    fh = def.fh;
  const wing = (w - hallW) / 2;
  g.box(0, 0, 0, hallW, fh, d, '#f3ede0');
  const rr = d / 2,
    rh = rr * 0.6;
  const prof: [number, number][] = [];
  for (let k = 0; k <= 10; k++) {
    const a = (Math.PI * k) / 10;
    prof.push([Math.cos(a) * rr, fh + Math.sin(a) * rh]);
  }
  g.extrudeX(prof, -hallW / 2 - 0.5, hallW / 2 + 0.5, def.roof.color, { end: '#e8ebef', ref: [0, fh + rh * 0.3, 0] });
  g.panel([0, fh * 0.55, d / 2], [1, 0], [0, 1], hallW - 4, fh - 2.5, '#7ec8e8', 0.05);
  for (let i = -3; i <= 3; i++) g.panel([i * 3.3, fh * 0.55, d / 2], [1, 0], [0, 1], 0.22, fh - 2.5, '#ffffff', 0.08);
  g.panel([0, 1.5, d / 2], [1, 0], [0, 1], 4, 3, '#3d405b', 0.1);
  for (const s of [-1, 1]) {
    const cx = s * (hallW / 2 + wing / 2);
    g.box(cx, 0, 0, wing, 5.5, d - 2, '#e5989b');
    g.box(cx, 5.5, 0, wing + 0.6, 0.4, d - 1.4, '#ffffff');
    for (let i = 0; i < 2; i++) g.panel([cx + (i - 0.5) * 4.5, 3, (d - 2) / 2], [1, 0], [0, 1], 2.2, 2.2, '#8fd3f4', 0.05);
  }
  // wieża zegarowa
  g.box(0, fh + rh * 0.55, d / 2 - 3, 4.6, 7, 4.6, '#f3ede0');
  g.hip(0, fh + rh * 0.55 + 7, d / 2 - 3, 4.6, 4.6, 3.2, '#e63946', { over: 0.4, ridge: 0.05 });
  g.panel([0, fh + rh * 0.55 + 4.8, d / 2 - 0.67], [1, 0], [0, 1], 2.6, 2.6, '#ffffff', 0.04);
  g.panel([0, fh + rh * 0.55 + 4.8, d / 2 - 0.67], [1, 0], [0, 1], 0.12, 1.1, '#222', 0.07);
  g.panel([0.3, fh + rh * 0.55 + 4.5, d / 2 - 0.67], [1, 0], [0, 1], 0.7, 0.12, '#222', 0.07);
  sign('DWORZEC', '#1d3557', '#ffffff', 9, 1.7, 0, fh - 0.8, d / 2 + 0.1, 0, 1);
  collide(0, 0, w, d, fh + 2);
  // perony z tyłu
  g.box(0, 0, -d / 2 - 5, w, 0.5, 5, '#b8bec6');
  return fh + rh + 12;
}

function buildGarage(c: Ctx, def: BuildingDef, collide: Collide, sign: SignFn): number {
  const { g, glow } = c;
  const { w, d } = def;
  const H = 6;
  const t = 0.8;
  const wall = '#f1faee';
  // podłoga
  g.box(0, 0.001, 0, w - t * 2, 0.04, d - t, '#c5cbd6');
  c.routeFloor?.(0, 0, w - t * 2, d - t, 0.1);
  // ściany: tył, boki
  g.box(0, 0, -d / 2 + t / 2, w, H, t, wall);
  g.box(-w / 2 + t / 2, 0, 0, t, H, d, wall);
  g.box(w / 2 - t / 2, 0, 0, t, H, d, wall);
  collide(0, -d / 2 + t / 2, w, t, H);
  collide(-w / 2 + t / 2, 0, t, d, H);
  collide(w / 2 - t / 2, 0, t, d, H);
  // pasy stanowisk
  const cols = ['#ffd23f', '#ef476f', '#118ab2'];
  [-11, 0, 11].forEach((sx, i) => {
    g.flat(sx - 4.4, -d / 2 + 2, sx - 4.25, d / 2 - 1, 0.1, '#ffd23f');
    g.flat(sx + 4.25, -d / 2 + 2, sx + 4.4, d / 2 - 1, 0.1, '#ffd23f');
    g.box(sx, 0.06, -3.5, 7.4, 0.02, 9, shade('#8d99ae', 1.12));
    g.box(sx, H - 1.4, -d / 2 + t + 0.05, 5.4, 1.1, 0.15, cols[i]);
    glow.box(sx, H - 0.35, 1, 6, 0.12, 0.6, '#fffbe0');
  });
  // dach wystający do przodu + belka z napisem
  // dach z świetlikami nad stanowiskami (jasne wnętrze)
  g.box(0, H, -7.75, w + 1, 0.6, 5.5, '#457b9d');
  g.box(0, H, 7.25, w + 1, 0.6, 8.5, '#457b9d');
  for (const [px, pw] of [[-16.25, 4.5], [-5.5, 5], [5.5, 5], [16.25, 4.5]]) g.box(px, H, -1, pw, 0.6, 8, '#457b9d');
  g.box(0, H - 1.6, d / 2 + 0.55, w + 1, 1.7, 0.4, '#ffb703');
  for (const sx of [-w / 2 + 0.6, -5.5, 5.5, w / 2 - 0.6]) {
    g.box(sx, 0, d / 2 + 0.1, 0.7, H, 0.7, '#ffb703');
    collide(sx, d / 2 + 0.1, 0.7, 0.7, H);
  }
  sign('GARAŻ KUBY', '#ffb703', '#1d3557', 13, 2.0, 0, H + 1.6, d / 2 - 0.4, 0, 1);
  g.box(0, H + 0.6, d / 2 - 0.5, 14, 2.6, 0.3, '#ffb703');
  // narzędzia / opony przy tylnej ścianie
  for (let i = 0; i < 4; i++) g.cylX(-w / 2 + 2 + (i % 2) * 1.2, 0.5 + Math.floor(i / 2) * 0.7, -d / 2 + 1.5, 0.5, 0.45, 10, '#22232b');
  g.box(w / 2 - 3, 0, -d / 2 + 1.2, 3.6, 1.6, 0.9, '#e63946');
  g.box(w / 2 - 3, 1.6, -d / 2 + 1.2, 3.8, 0.12, 1.0, '#c1121f');
  return H + 4;
}

/** KUBA GARAGE: jasny warsztat z bramą (brama jest osobnym obiektem – patrz world/workshop.ts), podnośnikami i narzędziami. */
function buildWorkshop(c: Ctx, def: BuildingDef, collide: Collide, sign: SignFn): number {
  const { g, glow } = c;
  const { w, d } = def;
  const H = 6;
  const t = 0.7;
  const wall = '#fbfbfd';
  const gate = 5; // połowa szerokości wjazdu
  // jasna podłoga + żółte pasy bezpieczeństwa
  g.box(0, 0.001, 0, w - t * 2, 0.04, d - t, '#e7ebf0');
  c.routeFloor?.(0, 0, w - t * 2, d - t, 0.09);
  g.box(0, 0.045, -3.5, 12, 0.02, 10, '#cfd6de');
  for (const sx of [-6.2, 6.2]) g.flat(sx - 0.12, -8.5, sx + 0.12, 1.5, 0.08, '#ffd23f');
  g.flat(-6.2, -8.62, 6.2, -8.38, 0.08, '#ffd23f');
  // ściany: tył, boki (niebieski pas na dole), front z wjazdem
  g.box(0, 0, -d / 2 + t / 2, w, H, t, wall);
  g.box(-w / 2 + t / 2, 0, 0, t, H, d, wall);
  g.box(w / 2 - t / 2, 0, 0, t, H, d, wall);
  g.box(0, 0, -d / 2 + t + 0.02, w - 2 * t, 1.1, 0.06, '#1d78c1');
  collide(0, -d / 2 + t / 2, w, t, H);
  collide(-w / 2 + t / 2, 0, t, d, H);
  collide(w / 2 - t / 2, 0, t, d, H);
  const fw = w / 2 - gate;
  for (const sg of [-1, 1]) {
    g.box(sg * (gate + fw / 2), 0, d / 2 - t / 2, fw, H, t, wall);
    g.box(sg * (gate + fw / 2), 0, d / 2 - t / 2 + 0.03, fw, 1.1, t, '#1d78c1');
    collide(sg * (gate + fw / 2), d / 2 - t / 2, fw, t, H);
    // słupy ramy bramy
    g.box(sg * (gate + 0.2), 0, d / 2 - t / 2, 0.5, 4.4, t + 0.3, '#ff7b00');
  }
  g.box(0, 4.4, d / 2 - t / 2, gate * 2 + 0.9, H - 4.4, t + 0.3, '#ff7b00');
  // dach z świetlikiem (żeby w środku było jasno)
  const roof = '#1d78c1';
  g.box(0, H, -d / 2 + 4.5, w + 1, 0.5, 9, roof);
  g.box(0, H, d / 2 - 3.5, w + 1, 0.5, 7, roof);
  g.box(-(w / 2 + 0.5 - 4.5), H, 0.5, 9, 0.5, d - 16, roof);
  g.box(w / 2 + 0.5 - 4.5, H, 0.5, 9, 0.5, d - 16, roof);
  // jasne panele oświetleniowe pod dachem
  for (const sx of [-10, -4, 4, 10]) glow.box(sx, H - 0.2, -7, 3.2, 0.12, 0.7, '#fffbe0');
  for (const sx of [-10, 10]) glow.box(sx, H - 0.2, 2, 3.2, 0.12, 0.7, '#fffbe0');
  // neon + szyld nad bramą
  g.box(0, H + 0.5, d / 2 - 0.3, 16, 3.3, 0.5, '#14213d');
  glow.box(0, H + 0.45, d / 2 - 0.02, 16.4, 0.14, 0.14, '#ff7b00');
  glow.box(0, H + 3.75, d / 2 - 0.02, 16.4, 0.14, 0.14, '#ff7b00');
  glow.box(-8.1, H + 0.45, d / 2 - 0.02, 0.14, 3.44, 0.14, '#ff7b00');
  glow.box(8.1, H + 0.45, d / 2 - 0.02, 0.14, 3.44, 0.14, '#ff7b00');
  sign('KUBA GARAGE', '#14213d', '#ffd23f', 14.6, 2.4, 0, H + 1.0, d / 2 - 0.02, 0, 1);
  sign('🔧 NAPRAWA · TUNING', '#ff7b00', '#ffffff', 10, 0.9, 0, 4.9, d / 2 + 0.2, 0, 1);
  // podnośniki po bokach stanowiska
  for (const sx of [-9.5, 9.5]) {
    g.box(sx - 1.6, 0, -6.5, 0.35, 3.4, 0.35, '#ffb703');
    g.box(sx + 1.6, 0, -6.5, 0.35, 3.4, 0.35, '#ffb703');
    g.box(sx, 3.2, -6.5, 3.6, 0.3, 0.5, '#e63946');
    g.box(sx, 0.05, -6.5, 3.6, 0.2, 1.4, '#495057');
    collide(sx, -6.5, 3.8, 1.5, 3.5);
  }
  // stanowisko obsługi na środku: wyraźna platforma
  g.box(0, 0.045, -3.5, 7.4, 0.07, 9.2, '#ffd23f');
  g.box(0, 0.1, -3.5, 7.0, 0.04, 8.8, '#adb5bd');
  // ściana z narzędziami (tablica) + skrzynia narzędziowa
  g.box(-9, 1.2, -d / 2 + t + 0.06, 8, 3, 0.12, '#8d99ae');
  const tools = ['#e63946', '#ffd23f', '#06d6a0', '#118ab2', '#ef476f', '#f8f9fa'];
  for (let i = 0; i < 9; i++) g.box(-12.4 + i * 0.85, 1.6 + (i % 3) * 0.7, -d / 2 + t + 0.15, 0.18, 0.9, 0.12, tools[i % tools.length]);
  g.box(-3.5, 0, -d / 2 + 1.1, 2.6, 1.3, 1.0, '#e63946');
  g.box(-3.5, 1.3, -d / 2 + 1.1, 2.8, 0.1, 1.1, '#c1121f');
  // regały z pudłami i opony
  for (const lvl of [0, 1.4, 2.8]) {
    g.box(10, lvl, -d / 2 + 1.2, 6.5, 0.12, 1.5, '#6c757d');
    for (let i = 0; i < 4; i++) g.box(7.6 + i * 1.55, lvl + 0.12, -d / 2 + 1.2, 1.2, 0.9, 1.1, ['#ffb703', '#8ecae6', '#ff7b00', '#b5e48c'][(i + lvl * 2 | 0) % 4]);
  }
  for (let i = 0; i < 4; i++) {
    g.cylX(w / 2 - 3, 0.38 + i * 0.7, 3.5, 0.38, 0.5, 12, '#22232b');
    g.cylX(-w / 2 + 3, 0.38 + i * 0.7, 3.5, 0.38, 0.5, 12, '#22232b');
  }
  collide(w / 2 - 3, 3.5, 0.9, 1, 3);
  collide(-w / 2 + 3, 3.5, 0.9, 1, 3);
  return H + 4;
}
