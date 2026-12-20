import { DynamicTexture, Mesh, MeshBuilder, Scene, StandardMaterial, Color3 } from '@babylonjs/core';

const cache = new Map<string, StandardMaterial>();

/** materiał z napisem (kolorowa tabliczka). Cache po treści. */
export function signMaterial(scene: Scene, text: string, bg: string, fg: string, aspect: number): StandardMaterial {
  const key = `${text}|${bg}|${fg}|${aspect.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const H = 128;
  const W = Math.round(Math.min(2048, Math.max(256, H * aspect)));
  const tex = new DynamicTexture('sign_' + text, { width: W, height: H }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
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

export function buildSign(scene: Scene, s: SignReq): Mesh {
  const m = MeshBuilder.CreatePlane('sign', { width: s.w, height: s.h }, scene);
  m.material = signMaterial(scene, s.text, s.bg, s.fg, s.w / s.h);
  m.position.set(s.x, s.y, s.z);
  m.rotation.y = Math.atan2(-s.nx, -s.nz);
  m.isPickable = false;
  m.freezeWorldMatrix();
  return m;
}
