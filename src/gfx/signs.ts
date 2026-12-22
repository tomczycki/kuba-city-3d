import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Geo } from './geo';

const cache = new Map<string, StandardMaterial>();

function drawSign(ctx: CanvasRenderingContext2D, x: number, y: number, W: number, H: number, text: string, bg: string, fg: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, W - 10, H - 10);
  let fs = 84;
  ctx.font = `800 ${fs}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  while (ctx.measureText(text).width > W - 40 && fs > 20) {
    fs -= 4;
    ctx.font = `800 ${fs}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, H / 2 + 4);
  ctx.restore();
}

const TILE_H = 128;
const tileWidth = (aspect: number) => Math.round(Math.min(2048, Math.max(256, TILE_H * aspect)));

/** materiał z napisem (kolorowa tabliczka) dla pojedynczych obiektów. Cache po treści. */
export function signMaterial(scene: Scene, text: string, bg: string, fg: string, aspect: number): StandardMaterial {
  const key = `${text}|${bg}|${fg}|${aspect.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = tileWidth(aspect);
  const tex = new DynamicTexture('sign_' + text, { width: W, height: TILE_H }, scene, true);
  drawSign(tex.getContext() as unknown as CanvasRenderingContext2D, 0, 0, W, TILE_H, text, bg, fg);
  tex.update();
  const mat = new StandardMaterial('signmat_' + key, scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.emissiveColor = new Color3(0.55, 0.55, 0.55);
  mat.specularColor = new Color3(0, 0, 0);
  mat.disableLighting = false;
  cache.set(key, mat);
  return mat;
}

/**
 * Wszystkie tabliczki świata w jednej siatce i jednej teksturze (atlas) – jedno wywołanie rysowania
 * zamiast kilkudziesięciu.
 */
export function buildSignAtlas(scene: Scene, signs: SignReq[]): Mesh | null {
  if (!signs.length) return null;
  const AW = 2048;
  const keyOf = (s: SignReq) => `${s.text}|${s.bg}|${s.fg}|${(s.w / s.h).toFixed(2)}`;
  const tiles = new Map<string, { s: SignReq; w: number; x: number; y: number }>();
  for (const s of signs) if (!tiles.has(keyOf(s))) tiles.set(keyOf(s), { s, w: tileWidth(s.w / s.h), x: 0, y: 0 });
  // pakowanie półkowe: najszersze najpierw
  const rows: number[] = [];
  for (const t of [...tiles.values()].sort((a, b) => b.w - a.w)) {
    let row = rows.findIndex((used) => used + t.w <= AW);
    if (row < 0) row = rows.push(0) - 1;
    t.x = rows[row];
    t.y = row * TILE_H;
    rows[row] += t.w;
  }
  let AH = 256;
  while (AH < rows.length * TILE_H) AH *= 2;
  const tex = new DynamicTexture('sign_atlas', { width: AW, height: AH }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  for (const t of tiles.values()) drawSign(ctx, t.x, t.y, t.w, TILE_H, t.s.text, t.s.bg, t.s.fg);
  tex.update();
  tex.anisotropicFilteringLevel = 4;

  const g = new Geo();
  for (const s of signs) {
    const t = tiles.get(keyOf(s))!;
    // „w prawo” z punktu widzenia czytającego
    const rx = -s.nz,
      rz = s.nx;
    const hw = s.w / 2,
      hh = s.h / 2;
    const u0 = t.x / AW,
      u1 = (t.x + t.w) / AW,
      vTop = 1 - t.y / AH,
      vBot = 1 - (t.y + TILE_H) / AH;
    g.poly(
      [
        [s.x - rx * hw, s.y - hh, s.z - rz * hw],
        [s.x + rx * hw, s.y - hh, s.z + rz * hw],
        [s.x + rx * hw, s.y + hh, s.z + rz * hw],
        [s.x - rx * hw, s.y + hh, s.z - rz * hw],
      ],
      [1, 1, 1],
      [s.x - s.nx, s.y, s.z - s.nz],
      [u0, vBot, u1, vBot, u1, vTop, u0, vTop],
    );
  }
  const mat = new StandardMaterial('sign_atlas_mat', scene);
  mat.diffuseTexture = tex;
  mat.emissiveColor = new Color3(0.32, 0.32, 0.32);
  mat.specularColor = new Color3(0, 0, 0);
  return g.toMesh('signs', scene, mat, { receive: false });
}

export interface SignReq {
  text: string;
  bg: string;
  fg: string;
  w: number;
  h: number;
  x: number;
  y: number;
  z: number;
  /** normalna (kierunek, w który patrzy napis) w świecie */
  nx: number;
  nz: number;
}
