import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Material } from '@babylonjs/core/Materials/material';
import type { RNG } from '../core/rng';

export type V3 = [number, number, number];

export function hex(c: string): [number, number, number] {
  const k = Color3.FromHexString(c);
  return [k.r, k.g, k.b];
}

/** mnoży jasność koloru (hex -> hex) */
export function shade(c: string, f: number): string {
  const [r, g, b] = hex(c);
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v * f * 255)));
  return '#' + [cl(r), cl(g), cl(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

interface T {
  c: number;
  s: number;
  x: number;
  y: number;
  z: number;
}

/**
 * Akumulator geometrii low-poly (płaskie ściany, kolory na wierzchołkach).
 * Wszystkie prymitywy rysują w lokalnym układzie; pushT/popT składa transformacje (obrót Y + przesunięcie).
 * Konwencja: przód obiektu = +Z.
 */
export class Geo {
  p: number[] = [];
  n: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  private stack: T[] = [];
  private cur: T = { c: 1, s: 0, x: 0, y: 0, z: 0 };

  get triCount(): number {
    return this.idx.length / 3;
  }

  pushT(x: number, y: number, z: number, rotY = 0): this {
    this.stack.push(this.cur);
    const c = Math.cos(rotY),
      s = Math.sin(rotY);
    const p = this.cur;
    // nowa = parent ∘ local
    const wx = p.c * x + p.s * z + p.x;
    const wz = -p.s * x + p.c * z + p.z;
    const ang = Math.atan2(p.s, p.c) + rotY;
    this.cur = { c: Math.cos(ang), s: Math.sin(ang), x: wx, y: p.y + y, z: wz };
    void c;
    void s;
    return this;
  }

  popT(): this {
    this.cur = this.stack.pop()!;
    return this;
  }

  private tx(v: V3): V3 {
    const t = this.cur;
    return [t.c * v[0] + t.s * v[2] + t.x, v[1] + t.y, -t.s * v[0] + t.c * v[2] + t.z];
  }

  /** wypukły wielokąt; ref = punkt wewnątrz bryły (do orientacji ścian na zewnątrz); vcols – osobny kolor wierzchołka */
  poly(verts: V3[], color: [number, number, number], ref: V3, uvs?: number[], vcols?: [number, number, number][]): this {
    let vs = verts.map((v) => this.tx(v));
    const r = this.tx(ref);
    let order = verts.map((_, i) => i);
    // normalna (a-b)x(c-b)
    const norm = (a: V3, b: V3, c: V3): V3 => {
      const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
      const v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
      return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    };
    let nn = norm(vs[0], vs[1], vs[2]);
    // wybierz trzy niewspółliniowe
    for (let i = 1; i < vs.length - 1 && Math.hypot(nn[0], nn[1], nn[2]) < 1e-9; i++) nn = norm(vs[i - 1], vs[i], vs[i + 1]);
    const cen: V3 = [0, 0, 0];
    for (const v of vs) {
      cen[0] += v[0] / vs.length;
      cen[1] += v[1] / vs.length;
      cen[2] += v[2] / vs.length;
    }
    if (nn[0] * (cen[0] - r[0]) + nn[1] * (cen[1] - r[1]) + nn[2] * (cen[2] - r[2]) < 0) {
      order = order.reverse();
      vs = order.map((i) => vs[i]);
      nn = [-nn[0], -nn[1], -nn[2]];
    }
    const len = Math.hypot(nn[0], nn[1], nn[2]) || 1;
    const base = this.p.length / 3;
    for (let k = 0; k < vs.length; k++) {
      const v = vs[k];
      this.p.push(v[0], v[1], v[2]);
      this.n.push(nn[0] / len, nn[1] / len, nn[2] / len);
      const oi = order[k] * 2;
      this.uv.push(uvs ? uvs[oi] : 0, uvs ? uvs[oi + 1] : 0);
      const vc = vcols ? vcols[order[k]] : color;
      this.col.push(vc[0], vc[1], vc[2], 1);
    }
    for (let k = 1; k < vs.length - 1; k++) this.idx.push(base, base + k, base + k + 1);
    return this;
  }

  quad(a: V3, b: V3, c: V3, d: V3, color: string | [number, number, number], ref: V3): this {
    return this.poly([a, b, c, d], typeof color === 'string' ? hex(color) : color, ref);
  }

  /** hexahedron z 8 punktów: 0-3 dół (po obwodzie), 4-7 góra (nad 0-3) */
  hexa(p: V3[], color: string, topColor?: string, bottom = true): this {
    const c = hex(color);
    const tc = topColor ? hex(topColor) : c;
    const ref: V3 = [0, 0, 0];
    for (const v of p) {
      ref[0] += v[0] / 8;
      ref[1] += v[1] / 8;
      ref[2] += v[2] / 8;
    }
    this.poly([p[0], p[1], p[2], p[3]], c, ref);
    if (bottom) void 0;
    this.poly([p[4], p[5], p[6], p[7]], tc, ref);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.poly([p[i], p[j], p[j + 4], p[i + 4]], c, ref);
    }
    return this;
  }

  /** prostopadłościan; (cx,y,cz) = środek podstawy */
  box(cx: number, y: number, cz: number, w: number, h: number, d: number, color: string, o: { top?: string; rot?: number; noBottom?: boolean } = {}): this {
    if (o.rot) this.pushT(cx, 0, cz, o.rot);
    const ox = o.rot ? 0 : cx,
      oz = o.rot ? 0 : cz;
    const x0 = ox - w / 2,
      x1 = ox + w / 2,
      z0 = oz - d / 2,
      z1 = oz + d / 2,
      y0 = y,
      y1 = y + h;
    const c = hex(color);
    const tc = o.top ? hex(o.top) : c;
    const ref: V3 = [ox, y + h / 2, oz];
    this.poly([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], tc, ref);
    if (!o.noBottom) this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], c, ref);
    this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], c, ref);
    this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], c, ref);
    this.poly([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], c, ref);
    this.poly([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], c, ref);
    if (o.rot) this.popT();
    return this;
  }

  /** frustum: prostokąt dołu (bw×bd) i góry (tw×td, przesunięty o tox,toz) */
  frustum(cx: number, y: number, cz: number, bw: number, bd: number, tw: number, td: number, h: number, color: string, o: { tox?: number; toz?: number; rot?: number; top?: string } = {}): this {
    if (o.rot) this.pushT(cx, 0, cz, o.rot);
    const ox = o.rot ? 0 : cx,
      oz = o.rot ? 0 : cz;
    const tox = o.tox ?? 0,
      toz = o.toz ?? 0;
    const p: V3[] = [
      [ox - bw / 2, y, oz - bd / 2],
      [ox - bw / 2, y, oz + bd / 2],
      [ox + bw / 2, y, oz + bd / 2],
      [ox + bw / 2, y, oz - bd / 2],
      [ox + tox - tw / 2, y + h, oz + toz - td / 2],
      [ox + tox - tw / 2, y + h, oz + toz + td / 2],
      [ox + tox + tw / 2, y + h, oz + toz + td / 2],
      [ox + tox + tw / 2, y + h, oz + toz - td / 2],
    ];
    this.hexa(p, color, o.top);
    if (o.rot) this.popT();
    return this;
  }

  /** wypukły profil (z,y) wyciągnięty wzdłuż osi X */
  extrudeX(profile: [number, number][], x0: number, x1: number, color: string, o: { end?: string; ref?: V3 } = {}): this {
    const c = hex(color);
    const ec = o.end ? hex(o.end) : c;
    const ref: V3 = o.ref ?? [(x0 + x1) / 2, profile.reduce((s, q) => s + q[1], 0) / profile.length, profile.reduce((s, q) => s + q[0], 0) / profile.length];
    this.poly(profile.map((q) => [x0, q[1], q[0]] as V3), ec, ref);
    this.poly(profile.map((q) => [x1, q[1], q[0]] as V3), ec, ref);
    for (let i = 0; i < profile.length; i++) {
      const j = (i + 1) % profile.length;
      const a = profile[i],
        b = profile[j];
      this.poly([[x0, a[1], a[0]], [x1, a[1], a[0]], [x1, b[1], b[0]], [x0, b[1], b[0]]], c, ref);
    }
    return this;
  }

  /** dach dwuspadowy, kalenica wzdłuż X. Podstawa w×d na wysokości y */
  gable(cx: number, y: number, cz: number, w: number, d: number, h: number, color: string, o: { over?: number; rot?: number; end?: string; thick?: number } = {}): this {
    const over = o.over ?? 0.5;
    const th = o.thick ?? 0.25;
    if (o.rot) this.pushT(cx, 0, cz, o.rot);
    const ox = o.rot ? 0 : cx,
      oz = o.rot ? 0 : cz;
    const hd = d / 2 + over;
    const prof: [number, number][] = [
      [oz - hd, y],
      [oz + hd, y],
      [oz + hd, y + th],
      [oz, y + h],
      [oz - hd, y + th],
    ];
    this.extrudeX(prof, ox - w / 2 - over * 0.6, ox + w / 2 + over * 0.6, color, { end: o.end ?? color, ref: [ox, y + h * 0.35, oz] });
    if (o.rot) this.popT();
    return this;
  }

  /** dach kopertowy / piramida */
  hip(cx: number, y: number, cz: number, w: number, d: number, h: number, color: string, o: { over?: number; rot?: number; ridge?: number } = {}): this {
    const over = o.over ?? 0.5;
    const rw = Math.max(0.01, (o.ridge ?? 0) * w);
    return this.frustum(cx, y, cz, w + over * 2, d + over * 2, rw || 0.01, 0.01, h, color, { rot: o.rot });
  }

  /** walec/stożek o n bokach */
  cyl(cx: number, y: number, cz: number, rBot: number, rTop: number, h: number, sides: number, color: string, o: { top?: string; rot?: number; capBottom?: boolean; sx?: number; sz?: number } = {}): this {
    const c = hex(color);
    const tc = o.top ? hex(o.top) : c;
    const ref: V3 = [cx, y + h / 2, cz];
    const ph = o.rot ?? 0;
    const sx = o.sx ?? 1,
      sz = o.sz ?? 1;
    const pt = (r: number, a: number, yy: number): V3 => [cx + Math.cos(a + ph) * r * sx, yy, cz + Math.sin(a + ph) * r * sz];
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2,
        a1 = ((i + 1) / sides) * Math.PI * 2;
      if (rTop > 0.001) this.poly([pt(rBot, a0, y), pt(rBot, a1, y), pt(rTop, a1, y + h), pt(rTop, a0, y + h)], c, ref);
      else this.poly([pt(rBot, a0, y), pt(rBot, a1, y), [cx, y + h, cz]], c, ref);
    }
    if (rTop > 0.001) {
      const top: V3[] = [];
      for (let i = 0; i < sides; i++) top.push(pt(rTop, (i / sides) * Math.PI * 2, y + h));
      this.poly(top, tc, ref);
    }
    if (o.capBottom !== false && rBot > 0.001) {
      const bot: V3[] = [];
      for (let i = 0; i < sides; i++) bot.push(pt(rBot, (i / sides) * Math.PI * 2, y));
      this.poly(bot, c, ref);
    }
    return this;
  }

  /** walec o osi X (koła) */
  cylX(cx: number, cy: number, cz: number, r: number, len: number, sides: number, color: string): this {
    const c = hex(color);
    const ref: V3 = [cx, cy, cz];
    const pt = (a: number, x: number): V3 => [x, cy + Math.sin(a) * r, cz + Math.cos(a) * r];
    const x0 = cx - len / 2,
      x1 = cx + len / 2;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2,
        a1 = ((i + 1) / sides) * Math.PI * 2;
      this.poly([pt(a0, x0), pt(a1, x0), pt(a1, x1), pt(a0, x1)], c, ref);
    }
    const l: V3[] = [],
      rr: V3[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      l.push(pt(a, x0));
      rr.push(pt(a, x1));
    }
    this.poly(l, c, ref);
    this.poly(rr, c, ref);
    return this;
  }

  /** półkula / kopuła */
  dome(cx: number, y: number, cz: number, r: number, color: string, o: { sides?: number; rings?: number; sy?: number } = {}): this {
    const sides = o.sides ?? 10,
      rings = o.rings ?? 4,
      sy = o.sy ?? 1;
    const c = hex(color);
    const ref: V3 = [cx, y, cz];
    const pt = (i: number, k: number): V3 => {
      const phi = (k / rings) * (Math.PI / 2);
      const a = (i / sides) * Math.PI * 2;
      return [cx + Math.cos(a) * Math.cos(phi) * r, y + Math.sin(phi) * r * sy, cz + Math.sin(a) * Math.cos(phi) * r];
    };
    for (let k = 0; k < rings; k++)
      for (let i = 0; i < sides; i++) {
        const j = i + 1;
        if (k === rings - 1) this.poly([pt(i, k), pt(j, k), pt(0, rings)], c, ref);
        else this.poly([pt(i, k), pt(j, k), pt(j, k + 1), pt(i, k + 1)], c, ref);
      }
    return this;
  }

  /** niskopoligonowa kula (elipsoida) */
  blob(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: string, rng?: RNG, o: { sides?: number; rings?: number; jitter?: number } = {}): this {
    const sides = o.sides ?? 6,
      rings = o.rings ?? 4;
    const base = hex(color);
    const ref: V3 = [cx, cy, cz];
    const jit = o.jitter ?? 0.06;
    const pt = (i: number, k: number): V3 => {
      const phi = -Math.PI / 2 + (k / rings) * Math.PI;
      const a = (i / sides) * Math.PI * 2;
      return [cx + Math.cos(a) * Math.cos(phi) * rx, cy + Math.sin(phi) * ry, cz + Math.sin(a) * Math.cos(phi) * rz];
    };
    for (let k = 0; k < rings; k++)
      for (let i = 0; i < sides; i++) {
        const j = i + 1;
        const f = 1 + (rng ? (rng() - 0.5) * 2 * jit : 0) + (k / rings - 0.5) * 0.18;
        const col: [number, number, number] = [Math.min(1, base[0] * f), Math.min(1, base[1] * f), Math.min(1, base[2] * f)];
        if (k === 0) this.poly([pt(i, 1), pt(j, 1), pt(0, 0)], col, ref);
        else if (k === rings - 1) this.poly([pt(i, k), pt(j, k), pt(0, rings)], col, ref);
        else this.poly([pt(i, k), pt(j, k), pt(j, k + 1), pt(i, k + 1)], col, ref);
      }
    return this;
  }

  /** pionowy kwadrat/prostokąt elewacji (okna, znaki): środek c, wektor poziomy u (jednostkowy), wymiary ww×wh, normalna n */
  panel(c: V3, u: [number, number], n: [number, number], ww: number, wh: number, color: string | [number, number, number], off = 0.04): this {
    const cx = c[0] + n[0] * off,
      cz = c[2] + n[1] * off;
    const hw = ww / 2,
      hh = wh / 2;
    const a: V3 = [cx - u[0] * hw, c[1] - hh, cz - u[1] * hw];
    const b: V3 = [cx + u[0] * hw, c[1] - hh, cz + u[1] * hw];
    const cc: V3 = [cx + u[0] * hw, c[1] + hh, cz + u[1] * hw];
    const d: V3 = [cx - u[0] * hw, c[1] + hh, cz - u[1] * hw];
    const ref: V3 = [c[0] - n[0], c[1], c[2] - n[1]];
    return this.poly([a, b, cc, d], typeof color === 'string' ? hex(color) : color, ref);
  }

  /** panel z gradientem (np. szyba: ciemniejsza na dole, jaśniejsza u góry – udaje odbicie nieba) */
  panelGrad(c: V3, u: [number, number], n: [number, number], ww: number, wh: number, bottom: string, top: string, off = 0.04): this {
    const cx = c[0] + n[0] * off,
      cz = c[2] + n[1] * off;
    const hw = ww / 2,
      hh = wh / 2;
    const v: V3[] = [
      [cx - u[0] * hw, c[1] - hh, cz - u[1] * hw],
      [cx + u[0] * hw, c[1] - hh, cz + u[1] * hw],
      [cx + u[0] * hw, c[1] + hh, cz + u[1] * hw],
      [cx - u[0] * hw, c[1] + hh, cz - u[1] * hw],
    ];
    const b = hex(bottom),
      t = hex(top);
    return this.poly(v, b, [c[0] - n[0], c[1], c[2] - n[1]], undefined, [b, b, t, t]);
  }

  /**
   * Przyciemnia wierzchołki tym bardziej, im niżej (udawane cienie kontaktowe / okluzja przy ziemi).
   * Działa od wierzchołka `from` (liczba wierzchołków sprzed dodania brył).
   */
  gradeHeight(from: number, y0: number, y1: number, k = 0.78): this {
    for (let i = from; i < this.p.length / 3; i++) {
      const t = Math.max(0, Math.min(1, (this.p[i * 3 + 1] - y0) / Math.max(1e-6, y1 - y0)));
      const f = k + (1 - k) * t;
      this.col[i * 4] *= f;
      this.col[i * 4 + 1] *= f;
      this.col[i * 4 + 2] *= f;
    }
    return this;
  }

  /** dokleja inną geometrię, opcjonalnie przyciemniając jej kolory */
  append(o: Geo, tint: [number, number, number] = [1, 1, 1]): this {
    const base = this.p.length / 3;
    for (const v of o.p) this.p.push(v);
    for (const v of o.n) this.n.push(v);
    for (const v of o.uv) this.uv.push(v);
    for (let i = 0; i < o.col.length; i += 4) this.col.push(o.col[i] * tint[0], o.col[i + 1] * tint[1], o.col[i + 2] * tint[2], o.col[i + 3]);
    for (const i of o.idx) this.idx.push(base + i);
    return this;
  }

  get vertexCount(): number {
    return this.p.length / 3;
  }

  /** UV z położenia w świecie (tekstury nawierzchni powtarzają się co `scale` metrów) */
  worldUV(scale: number): this {
    for (let i = 0; i < this.p.length / 3; i++) {
      const x = this.p[i * 3],
        y = this.p[i * 3 + 1],
        z = this.p[i * 3 + 2];
      const up = Math.abs(this.n[i * 3 + 1]) > 0.7;
      this.uv[i * 2] = (up ? x : x + z) / scale;
      this.uv[i * 2 + 1] = (up ? z : y) / scale;
    }
    return this;
  }

  /** dzieli geometrię na kwadratowe sektory (wg środka trójkąta) – pozwala pominąć niewidoczne */
  splitByGrid(size: number, off = 0): { key: string; x: number; z: number; geo: Geo }[] {
    const cells = new Map<string, { x: number; z: number; geo: Geo; map: Map<number, number> }>();
    for (let t = 0; t < this.idx.length; t += 3) {
      const a = this.idx[t],
        b = this.idx[t + 1],
        c = this.idx[t + 2];
      const i = Math.floor(((this.p[a * 3] + this.p[b * 3] + this.p[c * 3]) / 3 + off) / size);
      const j = Math.floor(((this.p[a * 3 + 2] + this.p[b * 3 + 2] + this.p[c * 3 + 2]) / 3 + off) / size);
      const key = `${i}_${j}`;
      let cell = cells.get(key);
      if (!cell) cells.set(key, (cell = { x: (i + 0.5) * size - off, z: (j + 0.5) * size - off, geo: new Geo(), map: new Map() }));
      const g = cell.geo;
      for (const v of [a, b, c]) {
        let n = cell.map.get(v);
        if (n === undefined) {
          n = g.p.length / 3;
          cell.map.set(v, n);
          g.p.push(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2]);
          g.n.push(this.n[v * 3], this.n[v * 3 + 1], this.n[v * 3 + 2]);
          g.uv.push(this.uv[v * 2], this.uv[v * 2 + 1]);
          g.col.push(this.col[v * 4], this.col[v * 4 + 1], this.col[v * 4 + 2], this.col[v * 4 + 3]);
        }
        g.idx.push(n);
      }
    }
    return [...cells.entries()].map(([key, c]) => ({ key, x: c.x, z: c.z, geo: c.geo }));
  }

  /** płaski kwadrat z pełnymi UV (plama światła, cień kontaktowy); v rośnie w kierunku +z */
  decal(w: number, d: number, y = 0, cz = 0): this {
    return this.poly(
      [
        [-w / 2, y, cz - d / 2],
        [w / 2, y, cz - d / 2],
        [w / 2, y, cz + d / 2],
        [-w / 2, y, cz + d / 2],
      ],
      [1, 1, 1],
      [0, y - 1, cz],
      [0, 0, 1, 0, 1, 1, 0, 1],
    );
  }

  /** pozioma płaska płytka (np. oznakowanie drogi) y=const, widziana od góry */
  flat(x0: number, z0: number, x1: number, z1: number, y: number, color: string | [number, number, number]): this {
    const c = typeof color === 'string' ? hex(color) : color;
    return this.poly([[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]], c, [(x0 + x1) / 2, y - 1, (z0 + z1) / 2]);
  }

  /** zrzut do siatki Babylon */
  toMesh(name: string, scene: Scene, mat: Material, o: { shadows?: boolean; receive?: boolean; cast?: boolean } = {}): Mesh | null {
    if (this.idx.length === 0) return null;
    const m = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = this.p;
    vd.normals = this.n;
    vd.uvs = this.uv;
    vd.colors = this.col;
    vd.indices = this.idx;
    vd.applyToMesh(m, false);
    m.material = mat;
    m.receiveShadows = o.receive ?? true;
    m.isPickable = false;
    m.freezeWorldMatrix();
    m.doNotSyncBoundingInfo = true;
    return m;
  }
}

/** zestaw akumulatorów wg materiału */
export class GeoSet {
  flat = new Geo();
  glow = new Geo();
  /** wszystkie akumulatory */
  all(): [string, Geo][] {
    return [
      ['flat', this.flat],
      ['glow', this.glow],
    ];
  }
}
