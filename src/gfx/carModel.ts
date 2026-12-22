import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { NEONS, STRIPES, paintColor } from '../config/tuning';
import type { CarMods } from '../core/save';
import { Geo, shade, type V3 } from './geo';
import type { Mats } from './materials';

export interface CarSpec {
  style: 'hatch' | 'sedan' | 'sport' | 'suv' | 'van';
  length: number;
  width: number;
  body: string;
  accent: string;
}

/** wygląd auta: tuning + stan techniczny */
export interface CarLook {
  mods?: CarMods;
  hp?: number;
}

export const WHEEL_R = 0.34;
const GLASS = '#9ad7f2';
const DARK = '#2b2d42';
/** tylne światła pozycyjne – ciemniejsze niż STOP, żeby hamowanie było widać */
const TAIL = '#b81f26';

export function wheelPositions(s: CarSpec): { x: number; z: number }[] {
  const x = s.width / 2 - 0.1;
  const z = s.length * 0.3;
  return [
    { x: -x, z },
    { x, z },
    { x: -x, z: -z },
    { x, z: -z },
  ];
}

/** poziom uszkodzeń wizualnych (0 = brak … 5 = bardzo duże) */
export function damageTier(hp: number): number {
  return hp >= 92 ? 0 : hp >= 80 ? 1 : hp >= 65 ? 2 : hp >= 45 ? 3 : hp >= 25 ? 4 : 5;
}

const TOP: Record<CarSpec['style'], { body: number; roof: number; roofZ: number; roofLen: number; hood0: number; rear: number }> = {
  hatch: { body: 0.85, roof: 1.52, roofZ: -0.22, roofLen: 1.7, hood0: 1.05, rear: 1.55 },
  sedan: { body: 0.88, roof: 1.51, roofZ: -0.3, roofLen: 1.8, hood0: 1.1, rear: 2.0 },
  sport: { body: 0.78, roof: 1.31, roofZ: -0.6, roofLen: 1.0, hood0: 0.7, rear: 1.93 },
  suv: { body: 1.02, roof: 1.8, roofZ: -0.72, roofLen: 2.3, hood0: 0.75, rear: 2.05 },
  van: { body: 1.1, roof: 2.22, roofZ: -0.75, roofLen: 3.3, hood0: 1.75, rear: 2.4 },
};

const isTall = (s: CarSpec): boolean => s.style === 'suv' || s.style === 'van';

/** zarysowania: cienkie skośne pasy na burtach (poly = dowolny czworokąt) */
function scratch(g: Geo, x: number, z0: number, y0: number, z1: number, y1: number, col: string): void {
  const w = 0.022;
  const side = Math.sign(x);
  const c: [number, number, number] = [0, 0, 0];
  const hx = parseInt(col.slice(1, 3), 16) / 255,
    hy = parseInt(col.slice(3, 5), 16) / 255,
    hz = parseInt(col.slice(5, 7), 16) / 255;
  c[0] = hx;
  c[1] = hy;
  c[2] = hz;
  const pts: V3[] = [
    [x, y0, z0],
    [x, y0 + w, z0],
    [x, y1 + w, z1],
    [x, y1, z1],
  ];
  g.poly(pts, c, [x - side, y0, z0]);
}

function damageGeo(g: Geo, glow: Geo, s: CarSpec, paint: string, hp: number): void {
  const tier = damageTier(hp);
  if (tier === 0) return;
  const L = s.length,
    W = s.width,
    t = TOP[s.style];
  const lt = '#e6e9ef',
    dk = '#363845';
  const sx = W / 2 + 0.006;
  const zc = s.style === 'hatch' ? 0.35 : 0.5;
  // 1+: zarysowania lakieru na drzwiach
  scratch(g, -sx, zc - 0.5, 0.45, zc + 0.35, 0.62, lt);
  scratch(g, -sx, zc - 0.35, 0.52, zc + 0.3, 0.6, dk);
  if (tier >= 2) {
    scratch(g, sx, zc - 0.4, 0.4, zc + 0.5, 0.64, lt);
    scratch(g, sx, zc - 0.5, 0.58, zc + 0.1, 0.5, dk);
    // wgniecenie prawego rogu zderzaka
    g.box(W / 2 - 0.35, 0.2, L / 2 + 0.01, 0.42, 0.16, 0.07, shade(DARK, 0.55), { rot: 0.22 });
  }
  if (tier >= 3) {
    // wgnieciona maska: ciemniejsza łata + niski „zmarszczony” klin
    g.box(-0.18, t.body + 0.004, L * 0.3, 0.7, 0.012, 0.65, shade(paint, 0.72));
    g.frustum(-0.18, t.body, L * 0.3, 0.55, 0.45, 0.4, 0.3, 0.08, shade(paint, 0.82), { toz: 0.04 });
    // wgniecenie tylnego zderzaka i zarysowania
    g.box(-0.3, 0.2, -L / 2 - 0.01, 0.5, 0.16, 0.07, shade(DARK, 0.55), { rot: -0.2 });
    scratch(g, -sx, zc - 1.2, 0.4, zc - 0.5, 0.6, lt);
    scratch(g, sx, zc - 1.3, 0.5, zc - 0.6, 0.42, lt);
  }
  if (tier >= 4) {
    g.frustum(0.2, t.body, L * 0.36, 0.7, 0.5, 0.45, 0.28, 0.14, shade(paint, 0.7), { toz: 0.05 });
    g.box(0, 0.3, -L / 2 + 0.02, W * 0.7, 0.2, 0.1, shade(DARK, 0.7), { rot: 0.16 });
    scratch(g, -sx, zc - 0.9, 0.62, zc + 0.6, 0.38, dk);
    scratch(g, sx, zc - 0.7, 0.36, zc + 0.7, 0.6, dk);
  }
  if (tier >= 5) {
    g.frustum(-0.3, t.body, L * 0.32, 0.9, 0.6, 0.5, 0.3, 0.2, shade(paint, 0.62), { toz: 0.06 });
    g.box(0.5, 0.36, L / 2 + 0.03, 0.5, 0.14, 0.08, shade(DARK, 0.45), { rot: 0.3 });
  }
  void glow;
}

/** Nadwozie (bez kół). Początek układu: środek auta na poziomie podłoża, przód = +Z. Szyby trafiają do `glass`. */
export function carBodyGeo(g: Geo, glow: Geo, s: CarSpec, look: CarLook = {}, glass: Geo = g): void {
  const m = look.mods;
  const hp = look.hp ?? 100;
  const paint = paintColor(m?.paint ?? s.body);
  const L = s.length,
    W = s.width;
  const dark = DARK;
  const t = TOP[s.style];
  const customSpoiler = (m?.spoiler ?? 0) > 0;
  if (s.style === 'hatch') {
    g.box(0, 0.3, 0, W, 0.55, L, paint, { top: paint });
    glass.frustum(0, 0.85, -0.15, 1.62, 2.2, 1.42, 1.65, 0.6, GLASS, { toz: -0.1 });
    g.box(0, 1.43, -0.22, 1.46, 0.08, 1.7, s.accent);
    for (const sx of [-0.78, 0.78]) {
      g.box(sx, 0.85, 0.82, 0.07, 0.58, 0.1, paint);
      g.box(sx, 0.85, -1.08, 0.07, 0.58, 0.14, paint);
    }
    g.box(0, 0.86, L * 0.3, 0.5, 0.02, L * 0.38, s.accent);
  } else if (s.style === 'sedan') {
    g.box(0, 0.3, 0, W, 0.58, L, paint);
    glass.frustum(0, 0.88, -0.2, 1.7, 2.35, 1.5, 1.75, 0.56, GLASS, { toz: -0.12 });
    g.box(0, 1.42, -0.3, 1.52, 0.08, 1.8, s.accent);
    for (const sx of [-0.83, 0.83]) {
      g.box(sx, 0.88, 0.88, 0.07, 0.54, 0.1, paint);
      g.box(sx, 0.88, -1.35, 0.07, 0.54, 0.16, paint);
    }
    g.box(0, 0.89, L * 0.34, 0.7, 0.02, L * 0.28, s.accent);
    g.box(0, 0.89, -L * 0.36, 0.9, 0.02, L * 0.2, s.accent);
  } else if (s.style === 'suv') {
    suvGeo(g, glow, s, paint, glass);
  } else if (s.style === 'van') {
    vanGeo(g, glow, s, paint, glass);
  } else {
    g.box(0, 0.28, 0, W, 0.5, L, paint);
    glass.frustum(0, 0.78, -0.25, 1.7, 2.1, 1.25, 1.05, 0.46, GLASS, { toz: -0.35 });
    g.box(0, 1.24, -0.6, 1.2, 0.07, 1.0, s.accent);
    g.frustum(0, 0.78, L * 0.32, W, L * 0.36, W * 0.9, L * 0.34, 0.06, paint, { toz: 0.02 });
    if (!customSpoiler) {
      for (const sx of [-0.7, 0.7]) g.box(sx, 0.78, -L / 2 + 0.25, 0.08, 0.34, 0.1, dark);
      g.box(0, 1.1, -L / 2 + 0.22, W * 0.95, 0.07, 0.42, s.accent);
    }
    g.box(0, 0.79, L * 0.1, 0.38, 0.02, L * 0.6, s.accent);
    for (const sx of [-W / 2 - 0.005, W / 2 + 0.005]) g.box(sx, 0.42, 0, 0.02, 0.1, L * 0.7, s.accent);
  }

  // pasy sportowe
  const stripe = STRIPES.find((x) => x.id === m?.stripes);
  if (stripe && stripe.id) {
    for (const sx of [-0.2, 0.2]) {
      g.box(sx, t.body + (s.style === 'sport' ? 0.07 : 0.0), (t.hood0 + L / 2 - 0.1) / 2, 0.16, 0.012, L / 2 - 0.1 - t.hood0, stripe.color);
      g.box(sx, t.roof, t.roofZ, 0.16, 0.012, t.roofLen - 0.1, stripe.color);
      if (!isTall(s)) g.box(sx, t.body, (-L / 2 + 0.1 - t.rear + 0.4) / 2 - 0.1, 0.16, 0.012, 0.5, stripe.color);
    }
  }

  // spoiler z tuningu
  const sp = m?.spoiler ?? 0;
  if (sp > 0) {
    // wysokie auta: spoiler na tylnej krawędzi dachu, pozostałe: na klapie bagażnika
    const zr = isTall(s) ? t.roofZ - t.roofLen / 2 + 0.22 : -(s.style === 'hatch' ? 1.5 : s.style === 'sedan' ? L / 2 - 0.25 : L / 2 - 0.3);
    const y0 = isTall(s) ? t.roof : s.style === 'sport' ? 0.78 : t.body;
    if (sp === 1) {
      g.box(0, y0 + 0.01, zr, W * 0.78, 0.06, 0.3, dark);
      g.box(0, y0 + 0.06, zr - 0.02, W * 0.78, 0.03, 0.24, s.accent);
    } else if (sp === 2) {
      for (const sx of [-0.6, 0.6]) g.box(sx, y0, zr, 0.08, 0.3, 0.1, dark);
      g.box(0, y0 + 0.3, zr, W * 0.95, 0.07, 0.42, s.accent);
    } else {
      for (const sx of [-0.62, 0.62]) g.box(sx, y0, zr, 0.09, 0.5, 0.12, dark);
      g.box(0, y0 + 0.5, zr, W * 1.0, 0.06, 0.5, s.accent);
      g.box(0, y0 + 0.4, zr - 0.05, W * 0.96, 0.05, 0.36, shade(s.accent, 0.8));
      for (const sx of [-W / 2 + 0.03, W / 2 - 0.03]) g.box(sx, y0 + 0.36, zr, 0.06, 0.26, 0.55, dark);
    }
  }

  // zderzaki + światła
  const crooked = hp < 45;
  if (crooked) {
    g.box(0.1, 0.24, L / 2 + 0.03, W + 0.02, 0.24, 0.16, dark, { rot: 0.1 });
    g.box(-W / 2 + 0.08, 0.1, L / 2 - 0.1, 0.3, 0.1, 0.2, shade(dark, 0.8));
  } else g.box(0, 0.26, L / 2 - 0.02, W + 0.06, 0.24, 0.16, dark);
  g.box(0, 0.26, -L / 2 + 0.02, W + 0.06, 0.24, 0.16, dark);
  g.box(0, 0.12, 0, W - 0.1, 0.12, L - 0.3, dark);
  const hl = m?.headlights ?? '#fff6b0';
  for (const sx of [-1, 1]) {
    // reflektory: przy dużych uszkodzeniach przygasają (rozbite)
    const broken = (sx < 0 && hp < 65) || hp < 40;
    glow.box(sx * (W / 2 - 0.34), 0.56, L / 2 + 0.01, 0.34, 0.15, 0.04, broken ? '#3d3f4a' : hl);
    if (broken) g.box(sx * (W / 2 - 0.34), 0.585, L / 2 + 0.035, 0.32, 0.012, 0.01, '#ffffff', { rot: 0.5 });
    glow.box(sx * (W / 2 - 0.3), 0.56, -L / 2 - 0.01, 0.34, 0.14, 0.04, hp < 30 && sx > 0 ? '#5a2a2a' : TAIL);
  }
  g.box(0, 0.45, L / 2 + 0.005, 0.55, 0.12, 0.03, shade(dark, 1.4));
  damageGeo(g, glow, s, paint, hp);
}

/** Terenówka: wysoko zawieszona, kanciasta, z bagażnikiem na dachu, orurowaniem i kołem zapasowym. */
function suvGeo(g: Geo, glow: Geo, s: CarSpec, paint: string, glass: Geo): void {
  const L = s.length,
    W = s.width;
  const t = TOP.suv;
  g.box(0, 0.42, 0, W, t.body - 0.42, L, paint);
  // czarne nakładki nad kołami
  for (const sx of [-1, 1]) {
    for (const z of [L * 0.3, -L * 0.3]) g.box(sx * (W / 2 + 0.03), 0.66, z, 0.08, 0.14, 0.95, DARK);
    g.box(sx * (W / 2 + 0.04), 0.4, 0, 0.16, 0.08, 1.5, DARK); // próg
  }
  // kabina z szybami
  glass.frustum(0, t.body, -0.68, 1.86, 2.55, 1.66, 2.22, t.roof - t.body - 0.08, GLASS, { toz: -0.06 });
  g.box(0, t.roof - 0.08, t.roofZ, 1.74, 0.1, t.roofLen, s.accent);
  for (const sx of [-0.9, 0.9]) {
    g.box(sx, t.body, 0.5, 0.08, t.roof - t.body - 0.08, 0.12, paint);
    g.box(sx, t.body, -0.65, 0.08, t.roof - t.body - 0.08, 0.14, paint);
    g.box(sx, t.body, -1.82, 0.08, t.roof - t.body - 0.08, 0.2, paint);
  }
  // bagażnik dachowy z kołem i skrzynką
  for (const sx of [-0.72, 0.72]) g.box(sx, t.roof + 0.02, t.roofZ, 0.07, 0.1, t.roofLen - 0.35, DARK);
  for (let i = 0; i < 4; i++) g.box(0, t.roof + 0.09, t.roofZ - 0.82 + i * 0.55, 1.51, 0.05, 0.08, DARK);
  g.box(0.25, t.roof + 0.14, t.roofZ - 0.45, 0.7, 0.22, 0.55, '#f4a261');
  // orurowanie z przodu i światła dachowe
  for (const sx of [-0.62, 0.62]) g.box(sx, 0.28, L / 2 + 0.14, 0.09, 0.6, 0.09, '#c9ced8');
  g.box(0, 0.82, L / 2 + 0.14, 1.34, 0.08, 0.08, '#c9ced8');
  for (const sx of [-0.45, 0, 0.45]) {
    g.box(sx, t.roof + 0.08, t.roofZ + t.roofLen / 2 - 0.15, 0.24, 0.16, 0.1, DARK);
    glow.box(sx, t.roof + 0.11, t.roofZ + t.roofLen / 2 - 0.095, 0.18, 0.1, 0.02, '#fff6b0');
  }
  // koło zapasowe na tylnych drzwiach
  g.pushT(0, 0.92, -L / 2 - 0.1, Math.PI / 2);
  g.cylX(0, 0, 0, 0.36, 0.22, 10, '#22232b');
  g.cylX(0, 0, 0, 0.18, 0.24, 8, '#c9ced8');
  g.popT();
  g.box(0, t.body + 0.004, L * 0.33, 0.6, 0.014, L * 0.26, s.accent);
}

/** Lodowóz: szoferka z przodu, wysoka skrzynia z okienkiem i markizą, wielki rożek na dachu. */
function vanGeo(g: Geo, glow: Geo, s: CarSpec, paint: string, glass: Geo): void {
  const L = s.length,
    W = s.width;
  const t = TOP.van;
  // szoferka (niski przód) i skrzynia
  g.box(0, 0.36, L / 2 - 0.75, W - 0.04, t.body - 0.36, 1.5, paint);
  glass.frustum(0, t.body, 1.3, 1.92, 0.95, 1.8, 0.5, 0.72, GLASS, { toz: -0.2 });
  g.box(0, t.body + 0.72, 1.08, 1.88, 0.09, 0.66, paint);
  g.box(0, 0.36, -0.75, W, t.roof - 0.42, 3.3, paint);
  g.box(0, t.roof - 0.06, -0.75, W + 0.04, 0.09, 3.36, s.accent);
  g.box(0, 0.62, -0.75, W + 0.012, 0.16, 3.32, s.accent);
  // okienko sprzedaży po obu stronach z markizą w paski
  for (const sx of [-1, 1]) {
    g.box(sx * (W / 2 + 0.008), 1.12, -0.85, 0.02, 0.62, 1.5, '#3d2b56');
    glow.box(sx * (W / 2 + 0.02), 1.18, -0.85, 0.012, 0.5, 1.36, '#ffe8b0');
    g.box(sx * (W / 2 + 0.11), 1.07, -0.85, 0.2, 0.06, 1.62, '#c9ced8');
    for (let i = 0; i < 6; i++) g.box(sx * (W / 2 + 0.2), 1.76, -1.53 + i * 0.27, 0.36, 0.07, 0.27, i % 2 ? '#ffffff' : '#ff4d6d');
    // gałki lodów namalowane na burcie
    for (const [z, c] of [[0.45, '#ff70a6'], [0.7, '#70d6ff']] as const) {
      g.box(sx * (W / 2 + 0.008), 1.3, z, 0.014, 0.2, 0.2, c);
      g.box(sx * (W / 2 + 0.008), 1.08, z, 0.014, 0.22, 0.1, '#e0a458');
    }
  }
  // tylne drzwi i kogut na dachu
  g.box(0, 0.5, -L / 2 - 0.005, 1.2, 1.45, 0.02, shade(paint, 0.9));
  g.box(0.06, 1.2, -L / 2 - 0.02, 0.06, 0.2, 0.03, DARK);
  // wielki rożek z gałkami
  g.cyl(0, t.roof + 0.02, -0.4, 0.06, 0.34, 0.62, 10, '#e0a458');
  g.dome(0, t.roof + 0.62, -0.4, 0.37, '#ff70a6', { sides: 10, rings: 3 });
  g.dome(0, t.roof + 0.88, -0.4, 0.27, '#fff1c1', { sides: 10, rings: 3 });
  g.dome(0, t.roof + 1.07, -0.4, 0.17, '#8ce99a', { sides: 8, rings: 3 });
  g.dome(0, t.roof + 1.19, -0.4, 0.08, '#e63946', { sides: 8, rings: 2 });
}

/** Koło o osi X, środek w (0,0,0). `style` – wzór felgi (0–4). */
export function wheelGeo(g: Geo, style = 0): void {
  g.cylX(0, 0, 0, WHEEL_R, 0.26, 10, '#22232b');
  const r = WHEEL_R * 0.55;
  const disc = ['#d7dae0', '#2c2f3a', '#e0b030', '#262833', '#1a3a55', '#f2f4f7', '#111318'][style] ?? '#d7dae0';
  g.cylX(0, 0, 0, r, 0.3, 8, disc);
  if (style === 0) return;
  const spokeCol = ['', '#f2f4f7', '#5a3b00', '#e63946', '#25f4ee', '', '#c9ced8'][style] ?? '#f2f4f7';
  const n = [0, 5, 6, 8, 8, 6, 10][style] ?? 0;
  const rainbow = ['#e63946', '#ff9f1c', '#ffd23f', '#06d6a0', '#4361ee', '#9b5de5'];
  const xs = [-0.155, 0.155];
  for (const x of xs) {
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2;
      const dy = Math.sin(th),
        dz = Math.cos(th);
      const py = dz * 0.9,
        pz = -dy * 0.9; // prostopadły
      const w = style === 3 ? 0.018 : 0.028;
      const r0 = 0.03,
        r1 = r * 0.95;
      const pts: V3[] = [
        [x, dy * r0 + py * w, dz * r0 + pz * w],
        [x, dy * r1 + py * w, dz * r1 + pz * w],
        [x, dy * r1 - py * w, dz * r1 - pz * w],
        [x, dy * r0 - py * w, dz * r0 - pz * w],
      ];
      const c = Number.parseInt((style === 5 ? rainbow[i % rainbow.length] : spokeCol).slice(1), 16);
      g.poly(pts, [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255], [0, 0, 0]);
    }
  }
  if (style === 3) g.cylX(0, 0, 0, r * 0.97, 0.312, 12, '#e63946');
  if (style === 3) g.cylX(0, 0, 0, r * 0.8, 0.316, 12, disc);
}

/** Pełny, statyczny samochód (zaparkowany) wkomponowany w Geo bloku. */
export function addParkedCar(g: Geo, glow: Geo, s: CarSpec, x: number, z: number, rot: number, y = 0.12, glass: Geo = g): void {
  g.pushT(x, y, z, rot);
  if (glow !== g) glow.pushT(x, y, z, rot);
  if (glass !== g) glass.pushT(x, y, z, rot);
  carBodyGeo(g, glow, s, {}, glass);
  for (const wp of wheelPositions(s)) {
    g.pushT(wp.x, WHEEL_R, wp.z, 0);
    wheelGeo(g);
    g.popT();
  }
  if (glass !== g) glass.popT();
  if (glow !== g) glow.popT();
  g.popT();
}

export interface CarModel {
  root: TransformNode;
  tilt: TransformNode; // nadwozie – przechył
  wheels: { pivot: TransformNode; spin: TransformNode; front: boolean }[];
  /** punkt, z którego wychodzi dym spod maski */
  smokeAnchor: Mesh;
  /** miękki cień kontaktowy pod autem */
  blob: Mesh;
  /** snop reflektorów na jezdni (widoczny po zmroku) */
  beam: Mesh;
  /** światła STOP i cofania */
  setLamps(brake: boolean, reverse: boolean): void;
  /** uchylone drzwi (animacja wsiadania); side: -1 lewe, 1 prawe; open 0..1 */
  setDoor(side: number, open: number): void;
  /** przebuduj siatki po zmianie tuningu / uszkodzeń */
  apply(look: CarLook): void;
  meshes(): Mesh[];
  /** wywoływane po każdej przebudowie nadwozia (np. do rejestracji cienia) */
  onRebuild: ((body: Mesh) => void) | null;
}

function plateTexture(scene: Scene, text: string, tex?: DynamicTexture): DynamicTexture {
  const t = tex ?? new DynamicTexture('plate', { width: 256, height: 64 }, scene, true);
  const c = t.getContext() as unknown as CanvasRenderingContext2D;
  c.fillStyle = '#f8f8f2';
  c.fillRect(0, 0, 256, 64);
  c.fillStyle = '#1d3557';
  c.fillRect(0, 0, 34, 64);
  c.fillStyle = '#ffd23f';
  c.font = '800 20px sans-serif';
  c.textAlign = 'center';
  c.fillText('★', 17, 38);
  c.strokeStyle = '#1d3557';
  c.lineWidth = 5;
  c.strokeRect(2, 2, 252, 60);
  c.fillStyle = '#16213a';
  c.font = '900 40px "Trebuchet MS", Arial, sans-serif';
  c.textBaseline = 'middle';
  c.fillText(text, 145, 34);
  t.update();
  return t;
}

function neonTexture(scene: Scene, color: string, tex?: DynamicTexture): DynamicTexture {
  const t = tex ?? new DynamicTexture('neon', { width: 128, height: 256 }, scene, true);
  const c = t.getContext() as unknown as CanvasRenderingContext2D;
  c.clearRect(0, 0, 128, 256);
  const g = c.createRadialGradient(64, 128, 20, 64, 128, 126);
  g.addColorStop(0, color + '00');
  g.addColorStop(0.55, color + 'cc');
  g.addColorStop(1, color + '00');
  c.save();
  c.translate(64, 128);
  c.scale(1, 2);
  c.translate(-64, -64);
  const g2 = c.createRadialGradient(64, 64, 14, 64, 64, 64);
  g2.addColorStop(0, color + '00');
  g2.addColorStop(0.5, color + 'dd');
  g2.addColorStop(1, color + '00');
  c.fillStyle = g2;
  c.fillRect(0, 0, 128, 128);
  c.restore();
  void g;
  t.hasAlpha = true;
  t.update();
  return t;
}

/** Model jezdnego auta: osobna siatka nadwozia + 4 koła (przebudowywane po tuningu). */
export function buildCarModel(scene: Scene, mats: Mats, s: CarSpec, name: string, plate = 'KUBA'): CarModel {
  const root = new TransformNode(name, scene);
  const tilt = new TransformNode(name + '_tilt', scene);
  tilt.parent = root;
  const wheels: CarModel['wheels'] = [];
  const wp = wheelPositions(s);
  wp.forEach((p, i) => {
    const pivot = new TransformNode(`${name}_wp${i}`, scene);
    pivot.parent = root;
    pivot.position.set(p.x, WHEEL_R, p.z);
    const spin = new TransformNode(`${name}_ws${i}`, scene);
    spin.parent = pivot;
    wheels.push({ pivot, spin, front: i < 2 });
  });
  const smokeAnchor = new Mesh(name + '_smoke', scene);
  smokeAnchor.parent = tilt;
  smokeAnchor.position.set(0, TOP[s.style].body + 0.1, s.length * 0.28);
  smokeAnchor.isPickable = false;

  const flatDecal = (suffix: string, geo: Geo, mat: StandardMaterial, y: number): Mesh => {
    const m = geo.toMesh(name + suffix, scene, mat, { receive: false })!;
    m.unfreezeWorldMatrix();
    m.doNotSyncBoundingInfo = false;
    m.parent = root;
    m.position.y = y;
    return m;
  };
  const blob = flatDecal('_blob', new Geo().decal(s.width + 0.75, s.length + 0.75), mats.blobCar, -0.04);
  blob.alphaIndex = 0;
  const beam = flatDecal('_beam', new Geo().decal(5.2, 10, 0, s.length / 2 + 4.9), mats.headBeam, -0.02);
  beam.alphaIndex = 1;
  beam.setEnabled(false);

  const lampMesh = (suffix: string, build: (g: Geo) => void): Mesh => {
    const g = new Geo();
    build(g);
    const m = g.toMesh(name + suffix, scene, mats.glow, { receive: false })!;
    m.unfreezeWorldMatrix();
    m.parent = tilt;
    m.doNotSyncBoundingInfo = false;
    m.setEnabled(false);
    return m;
  };
  const t = TOP[s.style];
  const brakeLamps = lampMesh('_brake_glow', (g) => {
    for (const sx of [-1, 1]) g.box(sx * (s.width / 2 - 0.3), 0.54, -s.length / 2 - 0.025, 0.4, 0.19, 0.03, '#ff4a3d');
    g.box(0, t.roof - 0.08, t.roofZ - t.roofLen / 2 - 0.02, 0.4, 0.07, 0.035, '#ff4a3d');
  });
  const reverseLamps = lampMesh('_rev_glow', (g) => {
    for (const sx of [-1, 1]) g.box(sx * 0.46, 0.33, -s.length / 2 - 0.07, 0.24, 0.1, 0.03, '#ffffff');
  });

  // drzwi (tylko animacja wsiadania): płat w kolorze lakieru + ciemne wnętrze za nim
  const DOOR_LEN = s.style === 'van' ? 0.95 : Math.min(1.25, s.length * 0.3);
  const HINGE_Z = s.style === 'sport' ? 0.35 : s.style === 'van' ? 1.9 : s.style === 'suv' ? 0.66 : 0.6;
  const doors = [-1, 1].map((side) => {
    const pivot = new TransformNode(`${name}_door${side}`, scene);
    pivot.parent = tilt;
    pivot.position.set(side * (s.width / 2 + 0.03), 0, HINGE_Z);
    const inner = lampMesh(`_interior${side}_glow`, (g) => {
      g.box(side * (s.width / 2 + 0.006), 0.36, HINGE_Z - DOOR_LEN / 2, 0.008, t.body - 0.4, DOOR_LEN, '#171922');
    });
    return { side, pivot, inner, mesh: null as Mesh | null };
  });

  let bodyMesh: Mesh | null = null;
  let glassMesh: Mesh | null = null;
  let glowMesh: Mesh | null = null;
  const wheelMeshes: AbstractMesh[] = []; // [0] to wzorzec, reszta to jego instancje
  let wheelProto: Mesh | null = null;
  let plateMat: StandardMaterial | null = null;
  const plateMeshes: Mesh[] = [];
  let neonMesh: Mesh | null = null;
  let neonMat: StandardMaterial | null = null;
  let lastKey = '';
  let lastRims = -1;

  const model: CarModel = {
    root,
    tilt,
    wheels,
    smokeAnchor,
    blob,
    beam,
    onRebuild: null,
    setLamps(brake: boolean, reverse: boolean) {
      if (brakeLamps.isEnabled() !== brake) brakeLamps.setEnabled(brake);
      if (reverseLamps.isEnabled() !== reverse) reverseLamps.setEnabled(reverse);
    },
    setDoor(side: number, open: number) {
      for (const d of doors) {
        const k = d.side === Math.sign(side || 1) ? open : 0;
        const on = k > 0.02;
        d.inner.setEnabled(on);
        d.mesh?.setEnabled(on);
        d.pivot.rotation.y = -d.side * k * 1.1;
      }
    },
    // wzorzec koła rzuca cień za cały komplet
    meshes: () => [bodyMesh, glassMesh, glowMesh, wheelProto].filter((m): m is Mesh => !!m),
    apply(look: CarLook) {
      const mods = look.mods;
      const hp = look.hp ?? 100;
      const tier = damageTier(hp);
      const key = JSON.stringify([mods, tier, hp < 45, hp < 65, hp < 40, hp < 30]);
      const spec: CarSpec = { ...s, body: paintColor(mods?.paint ?? s.body) };
      if (key !== lastKey) {
        lastKey = key;
        bodyMesh?.dispose();
        glassMesh?.dispose();
        glowMesh?.dispose();
        const g = new Geo(),
          gl = new Geo(),
          glass = new Geo();
        carBodyGeo(g, gl, spec, { mods, hp }, glass);
        const finish = mods?.finish ?? 'gloss';
        const mat = finish === 'metal' ? mats.carMetal : finish === 'matte' ? mats.carMatte : mats.carGloss;
        bodyMesh = g.toMesh(name + '_body', scene, mat, { receive: true });
        glassMesh = glass.toMesh(name + '_glass', scene, mats.carGlass, { receive: true });
        glowMesh = gl.toMesh(name + '_glow', scene, mats.glow, { receive: false });
        for (const mm of [bodyMesh, glassMesh, glowMesh]) {
          if (!mm) continue;
          mm.unfreezeWorldMatrix();
          mm.parent = tilt;
          mm.doNotSyncBoundingInfo = false;
        }
        if (bodyMesh) model.onRebuild?.(bodyMesh);
        for (const d of doors) {
          d.mesh?.dispose();
          const dg = new Geo();
          dg.box(0, 0.34, -DOOR_LEN / 2, 0.06, t.body - 0.36, DOOR_LEN, spec.body);
          dg.box(d.side * 0.04, t.body - 0.14, -DOOR_LEN + 0.22, 0.03, 0.05, 0.18, DARK);
          d.mesh = dg.toMesh(`${name}_door${d.side}_m`, scene, mat, { receive: false });
          if (d.mesh) {
            d.mesh.unfreezeWorldMatrix();
            d.mesh.parent = d.pivot;
            d.mesh.setEnabled(false);
          }
        }
      }
      const rims = mods?.rims ?? 0;
      if (rims !== lastRims) {
        lastRims = rims;
        for (let i = wheelMeshes.length - 1; i >= 0; i--) wheelMeshes[i].dispose(); // najpierw instancje
        wheelMeshes.length = 0;
        const wg = new Geo();
        wheelGeo(wg, rims);
        const proto = wg.toMesh(name + '_wheel', scene, mats.flat)!;
        proto.unfreezeWorldMatrix();
        proto.doNotSyncBoundingInfo = false;
        wheelProto = proto;
        // instancje: cztery koła rysowane jednym wywołaniem
        wheels.forEach((w, i) => {
          const mesh: AbstractMesh = i === 0 ? proto : proto.createInstance(`${name}_wheel${i}`);
          mesh.parent = w.spin;
          wheelMeshes.push(mesh);
        });
      }
      // tablice
      const text = mods?.plate || plate;
      if (!plateMat) {
        plateMat = new StandardMaterial(name + '_plate', scene);
        plateMat.disableLighting = true;
        plateMat.diffuseTexture = plateTexture(scene, text);
        plateMat.emissiveColor = new Color3(1, 1, 1);
        plateMat.backFaceCulling = false;
        for (const front of [true, false]) {
          const pm = MeshBuilder.CreatePlane(name + (front ? '_pf' : '_pr'), { width: 0.5, height: 0.125 }, scene);
          pm.material = plateMat;
          pm.parent = tilt;
          pm.position.set(0, 0.34, front ? s.length / 2 + 0.045 : -s.length / 2 - 0.045);
          pm.rotation.y = front ? 0 : Math.PI;
          pm.isPickable = false;
          plateMeshes.push(pm);
        }
      } else plateTexture(scene, text, plateMat.diffuseTexture as DynamicTexture);
      // neon
      const neon = NEONS.find((n) => n.id === mods?.neon);
      if (neon?.id) {
        if (!neonMesh) {
          neonMesh = MeshBuilder.CreateGround(name + '_neon', { width: s.width + 1.6, height: s.length + 1.6 }, scene);
          neonMat = new StandardMaterial(name + '_neonm', scene);
          neonMat.disableLighting = true;
          neonMat.emissiveColor = new Color3(1, 1, 1);
          neonMat.backFaceCulling = false;
          neonMat.useAlphaFromDiffuseTexture = true;
          neonMat.alphaMode = 1; // ADD
          neonMat.fogEnabled = true;
          neonMat.zOffset = -2;
          neonMesh.material = neonMat;
          neonMesh.parent = root;
          neonMesh.position.y = 0.035;
          neonMesh.isPickable = false;
          neonMesh.rotation.y = 0;
        }
        const tex = neonTexture(scene, neon.color, (neonMat!.diffuseTexture as DynamicTexture) ?? undefined);
        neonMat!.diffuseTexture = tex;
        neonMesh.setEnabled(true);
      } else neonMesh?.setEnabled(false);
    },
  };
  model.apply({});
  return model;
}
