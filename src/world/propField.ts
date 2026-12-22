/**
 * Powtarzalne obiekty (drzewa, latarnie, kosze, znaki…) jako instancje jednego wzorca:
 * jedno wywołanie rysowania na gatunek i sektor, uproszczony model w oddali, a każdą sztukę
 * można osobno przesunąć (przewracanie latarni i znaków).
 */
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Scene } from '@babylonjs/core/scene';
import { Geo } from '../gfx/geo';

export interface PropKind {
  build: (g: Geo) => void;
  /** uproszczony model dla dalekich sektorów */
  far?: (g: Geo) => void;
  material: () => Material;
  /** bok sektora w metrach; 0 = jedna grupa dla całego miasta */
  region?: number;
  cast?: boolean;
  receive?: boolean;
  /** bez kolorów wierzchołków (np. plamy światła z własną teksturą) */
  plain?: boolean;
  /** rysowane po obiektach nieprzezroczystych */
  alphaIndex?: number;
}

export interface PropRef {
  kind: string;
  group: string;
  index: number;
}

interface Inst {
  x: number;
  y: number;
  z: number;
  rot: number;
  s: number;
  tint: [number, number, number] | null;
}

interface Group {
  kind: string;
  items: Inst[];
  cx: number;
  cz: number;
  near?: Mesh;
  far?: Mesh;
  buf?: Float32Array;
  isFar: boolean;
}

const tmpQ = new Quaternion();
const tmpS = new Vector3();
const tmpP = new Vector3();

export class PropField {
  private groups = new Map<string, Group>();
  private kinds: Record<string, PropKind>;

  constructor(kinds: Record<string, PropKind>) {
    this.kinds = kinds;
  }

  add(kind: string, x: number, y: number, z: number, rot = 0, s = 1, tint: [number, number, number] | null = null): PropRef {
    const k = this.kinds[kind];
    if (!k) throw new Error('Nieznany rekwizyt: ' + kind);
    const size = k.region ?? 0;
    const i = size ? Math.floor((x + 250) / size) : 0;
    const j = size ? Math.floor((z + 250) / size) : 0;
    const key = `${kind}:${i}_${j}`;
    let g = this.groups.get(key);
    if (!g) {
      g = { kind, items: [], cx: size ? -250 + (i + 0.5) * size : 0, cz: size ? -250 + (j + 0.5) * size : 0, isFar: false };
      this.groups.set(key, g);
    }
    g.items.push({ x, y, z, rot, s, tint });
    return { kind, group: key, index: g.items.length - 1 };
  }

  /** tworzy siatki; zwraca też te, które rzucają cień (z położeniem sektora) */
  build(scene: Scene): { meshes: Mesh[]; casters: { mesh: Mesh; x: number; z: number; size: number }[] } {
    const meshes: Mesh[] = [];
    const casters: { mesh: Mesh; x: number; z: number; size: number }[] = [];
    const protos = new Map<string, { near: Geo; far: Geo | null }>();
    for (const [key, group] of this.groups) {
      const k = this.kinds[group.kind];
      let p = protos.get(group.kind);
      if (!p) {
        const near = new Geo();
        k.build(near);
        const far = k.far ? new Geo() : null;
        if (far) k.far!(far);
        protos.set(group.kind, (p = { near, far }));
      }
      const buf = new Float32Array(group.items.length * 16);
      const col = new Float32Array(group.items.length * 4);
      let tinted = false;
      group.items.forEach((it, i) => {
        Quaternion.RotationYawPitchRollToRef(it.rot, 0, 0, tmpQ);
        Matrix.ComposeToRef(tmpS.set(it.s, it.s, it.s), tmpQ, tmpP.set(it.x, it.y, it.z), TMP);
        TMP.copyToArray(buf, i * 16);
        const t = it.tint;
        if (t) tinted = true;
        col.set(t ? [t[0], t[1], t[2], 1] : [1, 1, 1, 1], i * 4);
      });
      group.buf = buf;
      const make = (geo: Geo, suffix: string): Mesh => {
        const m = geo.toMesh(`prop_${key}${suffix}`, scene, k.material(), { receive: k.receive ?? false })!;
        if (k.plain) m.useVertexColors = false;
        m.doNotSyncBoundingInfo = false;
        m.thinInstanceSetBuffer('matrix', suffix ? buf.slice() : buf, 16, false);
        if (tinted) m.thinInstanceSetBuffer('color', col, 4, true);
        m.thinInstanceRefreshBoundingInfo(true);
        if (k.alphaIndex !== undefined) m.alphaIndex = k.alphaIndex;
        meshes.push(m);
        return m;
      };
      group.near = make(p.near, '');
      if (p.far) {
        group.far = make(p.far, '_far');
        group.far.setEnabled(false);
      }
      if (k.cast) casters.push({ mesh: group.near, x: group.cx, z: group.cz, size: k.region || 2000 });
    }
    return { meshes, casters };
  }

  /** przełącza modele w sektorach zależnie od odległości od kamery (z histerezą) */
  updateLod(cx: number, cz: number, nearDist: number): void {
    for (const g of this.groups.values()) {
      if (!g.far || !g.near) continue;
      const size = this.kinds[g.kind].region ?? 0;
      // odległość do najbliższej krawędzi sektora
      const dx = Math.max(0, Math.abs(cx - g.cx) - size / 2),
        dz = Math.max(0, Math.abs(cz - g.cz) - size / 2);
      const d = Math.hypot(dx, dz);
      const far = g.isFar ? d > nearDist - 12 : d > nearDist + 12;
      if (far !== g.isFar) {
        g.isFar = far;
        g.near.setEnabled(!far);
        g.far.setEnabled(far);
      }
    }
  }

  /** nowe położenie jednej sztuki (przewracanie); zero = ukrycie */
  setMatrix(ref: PropRef, m: Matrix): void {
    const g = this.groups.get(ref.group);
    if (!g?.near) return;
    g.near.thinInstanceSetMatrixAt(ref.index, m, true);
    g.far?.thinInstanceSetMatrixAt(ref.index, m, true);
  }

  /** macierz spoczynkowa sztuki */
  rest(ref: PropRef): { matrix: Matrix; x: number; y: number; z: number; rot: number; s: number } {
    const g = this.groups.get(ref.group)!;
    const it = g.items[ref.index];
    const q = Quaternion.RotationYawPitchRoll(it.rot, 0, 0);
    return { matrix: Matrix.Compose(new Vector3(it.s, it.s, it.s), q, new Vector3(it.x, it.y, it.z)), x: it.x, y: it.y, z: it.z, rot: it.rot, s: it.s };
  }
}

const TMP = new Matrix();
