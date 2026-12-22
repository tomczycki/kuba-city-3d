import { MISSIONS } from '../config/missions';
import { WORLD } from '../config/world';
import type { MapData, MapRect } from '../world/ctx';

const S = 2; // px na metr w mapie bazowej
const MARGIN = 260;
const SIZE = MARGIN * 2 * S;

export interface MapMarker {
  /** identyfikator do klikania (np. 'mission:math') */
  id?: string;
  kind?: 'mission' | 'activity' | 'garage' | 'workshop' | 'car' | 'custom' | 'race';
  x: number;
  z: number;
  icon: string;
  color: string;
  label?: string;
  important?: boolean;
  pulse?: boolean;
}

export interface MapState {
  x: number;
  z: number;
  yaw: number;
  markers: MapMarker[];
  coins: { x: number; z: number; v: number; taken: boolean }[];
  /** pozostała część trasy GPS i cel */
  route?: { x: number; z: number }[] | null;
  target?: { x: number; z: number; icon: string } | null;
}

export type MapPick = { marker: MapMarker } | { point: { x: number; z: number } };

/** Minimapa (obracana, aktualizowana co klatkę) i duża mapa miasta (klawisz M). */
export class MapRenderer {
  private base: HTMLCanvasElement;
  private mini = document.getElementById('minimap') as HTMLCanvasElement;
  private big = document.getElementById('bigmap') as HTMLCanvasElement;
  private mctx = this.mini.getContext('2d')!;
  private bctx = this.big.getContext('2d')!;
  zoom = 1.45; // px/m na minimapie
  /** widok dużej mapy: środek (m) i szerokość widocznego obszaru (m) */
  private vx = 0;
  private vz = 0;
  private span = 466;
  selected: string | null = null;
  customPin: { x: number; z: number } | null = null;
  onPick: ((p: MapPick) => void) | null = null;
  private lastMarkers: MapMarker[] = [];
  private drag: { px: number; py: number; moved: boolean; id: number } | null = null;
  /** palce na dużej mapie (dwa = przybliżanie) */
  private fingers = new Map<number, { x: number; y: number }>();

  constructor(private data: MapData) {
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = SIZE;
    this.drawBase();
    this.bindBig();
  }

  // ---- widok dużej mapy: przesuwanie, zoom, klikanie
  private get bs(): number {
    return this.big.width / this.span; // px na metr
  }
  private bpx = (x: number) => (x - this.vx) * this.bs + this.big.width / 2;
  private bpz = (z: number) => (this.vz - z) * this.bs + this.big.width / 2;
  private clampView(): void {
    const lim = Math.max(0, 250 - this.span / 2);
    this.vx = Math.max(-lim, Math.min(lim, this.vx));
    this.vz = Math.max(-lim, Math.min(lim, this.vz));
  }
  resetView(): void {
    this.span = 466;
    this.vx = this.vz = 0;
  }
  zoomBy(f: number, cx = 0.5, cy = 0.5): void {
    const old = this.span;
    this.span = Math.max(110, Math.min(466, this.span / f));
    // utrzymaj punkt pod kursorem
    const wx = this.vx + (cx - 0.5) * old,
      wz = this.vz - (cy - 0.5) * old;
    this.vx = wx - (cx - 0.5) * this.span;
    this.vz = wz + (cy - 0.5) * this.span;
    this.clampView();
  }
  focus(x: number, z: number): void {
    this.span = Math.min(this.span, 260);
    this.vx = x;
    this.vz = z;
    this.clampView();
  }
  private bindBig(): void {
    const c = this.big;
    const rel = (e: PointerEvent | WheelEvent) => {
      const r = c.getBoundingClientRect();
      return { fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height };
    };
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const { fx, fy } = rel(e);
      this.zoomBy(e.deltaY < 0 ? 1.25 : 0.8, fx, fy);
    }, { passive: false });
    const pinch = () => {
      const [a, b] = [...this.fingers.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    c.addEventListener('pointerdown', (e) => {
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.fingers.size === 1) this.drag = { px: e.clientX, py: e.clientY, moved: false, id: e.pointerId };
      else if (this.drag) this.drag.moved = true; // szczypanie to nie kliknięcie
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        /* zdarzenie syntetyczne */
      }
    });
    c.addEventListener('pointermove', (e) => {
      const f = this.fingers.get(e.pointerId);
      if (f && this.fingers.size === 2) {
        const before = pinch();
        f.x = e.clientX;
        f.y = e.clientY;
        const now = pinch();
        const r = c.getBoundingClientRect();
        if (before.d > 8) this.zoomBy(now.d / before.d, (now.x - r.left) / r.width, (now.y - r.top) / r.height);
        const mpp = this.span / r.width;
        this.vx -= (now.x - before.x) * mpp;
        this.vz += (now.y - before.y) * mpp;
        this.clampView();
        return;
      }
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      const r = c.getBoundingClientRect();
      const dx = e.clientX - d.px,
        dy = e.clientY - d.py;
      // palec drży bardziej niż mysz – większy próg, żeby dotknięcie nie przesuwało mapy
      if (!d.moved && Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 12 : 5)) return;
      d.moved = true;
      const mpp = this.span / r.width; // m na piksel ekranu
      this.vx -= dx * mpp;
      this.vz += dy * mpp;
      d.px = e.clientX;
      d.py = e.clientY;
      this.clampView();
    });
    c.addEventListener('pointercancel', (e) => {
      this.fingers.delete(e.pointerId);
      this.drag = null;
    });
    c.addEventListener('pointerup', (e) => {
      this.fingers.delete(e.pointerId);
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      this.drag = null;
      if (d.moved) return;
      const { fx, fy } = rel(e);
      this.click((fx - 0.5) * this.span + this.vx, this.vz - (fy - 0.5) * this.span, this.span / c.getBoundingClientRect().width, e.pointerType === 'touch' ? 34 : 22);
    });
  }
  private click(wx: number, wz: number, mpp: number, radius = 22): void {
    // najbliższy znacznik w promieniu ~22 px ekranu (palcem – 34 px)
    let best: MapMarker | null = null;
    let bd = radius * mpp;
    for (const m of this.lastMarkers) {
      if (!m.id) continue;
      const d = Math.hypot(m.x - wx, m.z - wz);
      if (d < bd) {
        bd = d;
        best = m;
      }
    }
    if (best) this.onPick?.({ marker: best });
    else if (Math.abs(wx) < 235 && Math.abs(wz) < 235) this.onPick?.({ point: { x: wx, z: wz } });
  }

  private wx = (x: number) => (x + MARGIN) * S;
  private wz = (z: number) => (MARGIN - z) * S;

  private rect(ctx: CanvasRenderingContext2D, r: MapRect, stroke?: string): void {
    ctx.save();
    ctx.translate(this.wx(r.x), this.wz(r.z));
    ctx.rotate(r.rot);
    ctx.fillStyle = r.color;
    ctx.fillRect((-r.w / 2) * S, (-r.d / 2) * S, r.w * S, r.d * S);
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.strokeRect((-r.w / 2) * S, (-r.d / 2) * S, r.w * S, r.d * S);
    }
    ctx.restore();
  }

  private drawBase(): void {
    const ctx = this.base.getContext('2d')!;
    ctx.fillStyle = '#86d14c';
    ctx.fillRect(0, 0, SIZE, SIZE);
    // lasy przy krawędzi
    ctx.fillStyle = '#5fb54a';
    const edge = 215;
    ctx.fillRect(this.wx(-250), this.wz(250), 500 * S, (250 - edge) * S);
    ctx.fillRect(this.wx(-250), this.wz(-edge), 500 * S, (250 - edge) * S);
    ctx.fillRect(this.wx(-250), this.wz(edge), (250 - edge) * S, 2 * edge * S);
    ctx.fillRect(this.wx(edge), this.wz(edge), (250 - edge) * S, 2 * edge * S);
    // bloki
    for (const r of this.data.ground) this.rect(ctx, r);
    // drogi
    const C = WORLD.roadCenters;
    const w = WORLD.roadWidth;
    ctx.fillStyle = '#e4e6ec';
    for (const c of C) {
      ctx.fillRect(this.wx(c - w / 2), this.wz(208), w * S, 416 * S);
      ctx.fillRect(this.wx(-208), this.wz(c + w / 2), 416 * S, w * S);
    }
    ctx.fillStyle = '#6b7280';
    for (const c of C) {
      ctx.fillRect(this.wx(c - 5), this.wz(205), 10 * S, 410 * S);
      ctx.fillRect(this.wx(-205), this.wz(c + 5), 410 * S, 10 * S);
    }
    // oś jezdni
    ctx.strokeStyle = '#f7c948';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 6]);
    for (const c of C) {
      ctx.beginPath();
      ctx.moveTo(this.wx(c), this.wz(205));
      ctx.lineTo(this.wx(c), this.wz(-205));
      ctx.moveTo(this.wx(-205), this.wz(c));
      ctx.lineTo(this.wx(205), this.wz(c));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const r of this.data.water) {
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.arc(this.wx(r.x), this.wz(r.z), (r.w / 2) * S, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const r of this.data.buildings) this.rect(ctx, r, 'rgba(29,53,87,.75)');
  }

  private markerIcon(ctx: CanvasRenderingContext2D, m: MapMarker, size: number, t: number): void {
    const pulse = m.pulse ? 1 + Math.sin(t * 5) * 0.12 : 1;
    ctx.save();
    ctx.scale(pulse, pulse);
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.75, 0, Math.PI * 2);
    ctx.fillStyle = m.color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1d3557';
    ctx.stroke();
    ctx.font = `${size}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000';
    ctx.fillText(m.icon, 0, 1);
    ctx.restore();
  }

  private arrow(ctx: CanvasRenderingContext2D, size: number): void {
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.75, size * 0.8);
    ctx.lineTo(0, size * 0.4);
    ctx.lineTo(-size * 0.75, size * 0.8);
    ctx.closePath();
    ctx.fillStyle = '#ff3b3b';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  }

  drawMini(st: MapState, t: number): void {
    const ctx = this.mctx;
    const W = this.mini.width,
      H = this.mini.height;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-st.yaw);
    const k = this.zoom / S;
    ctx.scale(k, k);
    const bx = this.wx(st.x),
      by = this.wz(st.z);
    ctx.drawImage(this.base, -bx, -by);
    // monety
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#b86e00';
    ctx.lineWidth = 1;
    const R = (W / 2 / this.zoom) * 1.05;
    for (const c of st.coins) {
      if (c.taken) continue;
      const dx = c.x - st.x,
        dz = c.z - st.z;
      if (dx * dx + dz * dz > R * R) continue;
      ctx.beginPath();
      ctx.arc(this.wx(c.x) - bx, this.wz(c.z) - by, c.v >= 5 ? 5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // trasa GPS (gruba fioletowa linia)
    if (st.route && st.route.length > 1) {
      this.strokeRoute(ctx, st.route, (x) => this.wx(x) - bx, (z) => this.wz(z) - by, 9 / k, t);
    }
    if (st.target) {
      const dx = st.target.x - st.x,
        dz = st.target.z - st.z;
      const dist = Math.hypot(dx, dz);
      const lim = (W / 2 - 18) / this.zoom;
      const f = dist > lim ? lim / dist : 1;
      ctx.save();
      ctx.translate(this.wx(st.x + dx * f) - bx, this.wz(st.z + dz * f) - by);
      ctx.rotate(st.yaw);
      ctx.scale(1 / k, 1 / k);
      this.drawPin(ctx, 0, 6, st.target.icon, 15, t);
      ctx.restore();
    }
    // znaczniki
    for (const m of st.markers) {
      let mx = this.wx(m.x) - bx,
        my = this.wz(m.z) - by;
      const dx = m.x - st.x,
        dz = m.z - st.z;
      const dist = Math.hypot(dx, dz);
      const lim = (W / 2 - 16) / this.zoom;
      let size = 24;
      if (dist > lim) {
        if (!m.important) continue;
        const f = lim / dist;
        mx = this.wx(st.x + dx * f) - bx;
        my = this.wz(st.z + dz * f) - by;
        size = 18;
      }
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(st.yaw);
      ctx.scale(1 / k, 1 / k);
      this.markerIcon(ctx, m, size * 0.7, t);
      ctx.restore();
    }
    ctx.restore();
    // gracz
    ctx.save();
    ctx.translate(W / 2, H / 2);
    this.arrow(ctx, 11);
    ctx.restore();
  }

  /** rysuje trasę GPS jako grubą fioletową linię (ctx w układzie 'px'/'pz') */
  private strokeRoute(ctx: CanvasRenderingContext2D, pts: { x: number; z: number }[], X: (x: number) => number, Z: (z: number) => number, w: number, t: number): void {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const path = () => {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Z(p.z)) : ctx.moveTo(X(p.x), Z(p.z))));
    };
    path();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = w + 5;
    ctx.stroke();
    path();
    ctx.strokeStyle = '#9d3df0';
    ctx.lineWidth = w;
    ctx.stroke();
    path();
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = Math.max(2, w * 0.28);
    ctx.setLineDash([w * 1.2, w * 2.2]);
    ctx.lineDashOffset = -t * w * 3;
    ctx.stroke();
    ctx.restore();
  }

  private drawPin(ctx: CanvasRenderingContext2D, x: number, y: number, icon: string, size: number, t: number): void {
    ctx.save();
    ctx.translate(x, y - Math.abs(Math.sin(t * 4)) * 4);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-size * 0.9, -size * 0.8, -size * 0.8, -size * 1.9, 0, -size * 1.9);
    ctx.bezierCurveTo(size * 0.8, -size * 1.9, size * 0.9, -size * 0.8, 0, 0);
    ctx.fillStyle = '#9d3df0';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.font = `${size * 0.9}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icon, 0, -size * 1.1);
    ctx.restore();
  }

  drawBig(st: MapState, t: number): void {
    const ctx = this.bctx;
    const W = this.big.width;
    const sc = this.bs;
    this.clampView();
    ctx.clearRect(0, 0, W, W);
    // wycinek mapy bazowej
    const half = this.span / 2;
    const sx = this.wx(this.vx - half),
      sy = this.wz(this.vz + half),
      sw = this.span * S;
    ctx.fillStyle = '#5fb54a';
    ctx.fillRect(0, 0, W, W);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.base, sx, sy, sw, sw, 0, 0, W, W);
    const px = this.bpx,
      pz = this.bpz;
    const z = Math.min(2.2, sc / 1.9);
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#b86e00';
    ctx.lineWidth = 1;
    for (const c of st.coins) {
      if (c.taken) continue;
      ctx.beginPath();
      ctx.arc(px(c.x), pz(c.z), (c.v >= 5 ? 4.5 : 2.4) * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // podpisy znaczników: od najważniejszych, pod ikoną albo nad nią; bez miejsca – pomijamy
    // (np. pięć aut przy garażu); pierwszeństwo mają przed nazwami dzielnic i ulic
    const taken: [number, number, number, number][] = [];
    const place = (text: string, mx: number, ys: number[], force = false): { x: number; y: number } | null => {
      const hw = ctx.measureText(text).width / 2 + 2;
      // podpis przy brzegu mapy wsuwamy do środka, żeby nie był ucięty (ikony poza widokiem zostają bez zmian)
      const x = mx > 0 && mx < W ? Math.min(W - hw - 2, Math.max(hw + 2, mx)) : mx;
      for (const y of ys) {
        const box: [number, number, number, number] = [x - hw, y - 12, x + hw, y + 4];
        if (taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
        taken.push(box);
        return { x, y };
      }
      if (force) taken.push([x - hw, ys[0] - 12, x + hw, ys[0] + 4]);
      return force ? { x, y: ys[0] } : null;
    };
    const rank = (m: MapMarker) => (m.id && m.id === this.selected ? 0 : m.kind === 'mission' ? 1 : m.kind === 'workshop' || m.kind === 'garage' ? 2 : m.kind === 'activity' ? 3 : m.kind === 'race' ? 4 : 5);
    const tags: { text: string; x: number; y: number }[] = [];
    ctx.font = '800 14px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const m of [...st.markers].sort((a, b) => rank(a) - rank(b))) {
      if (!m.label) continue;
      const at = place(m.label, px(m.x), [pz(m.z) + 30, pz(m.z) - 20], !rank(m));
      if (at) tags.push({ text: m.label, ...at });
    }
    ctx.font = `800 ${Math.round(14 * Math.min(1.5, Math.max(0.9, z)))}px "Trebuchet MS", system-ui, sans-serif`;
    ctx.lineJoin = 'round';
    for (const l of this.data.labels) {
      if (l.size < 8.5 && l.text === 'Wiatrak') continue;
      const at = place(l.text, px(l.x), [pz(l.z) - 4]);
      if (!at) continue;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.strokeText(l.text, at.x, at.y);
      ctx.fillStyle = '#1d3557';
      ctx.fillText(l.text, at.x, at.y);
    }
    if (st.route && st.route.length > 1) this.strokeRoute(ctx, st.route, px, pz, 7 + z * 2, t);
    this.lastMarkers = st.markers;
    for (const m of st.markers) {
      ctx.save();
      ctx.translate(px(m.x), pz(m.z));
      if (m.id && m.id === this.selected) {
        ctx.beginPath();
        ctx.arc(0, 0, 26 + Math.sin(t * 6) * 3, 0, Math.PI * 2);
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#9d3df0';
        ctx.stroke();
      }
      this.markerIcon(ctx, m, 26, t);
      ctx.restore();
    }
    ctx.font = '800 14px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 4;
    for (const tg of tags) {
      ctx.strokeStyle = '#fff';
      ctx.strokeText(tg.text, tg.x, tg.y);
      ctx.fillStyle = '#1d3557';
      ctx.fillText(tg.text, tg.x, tg.y);
    }
    if (this.customPin) this.drawPin(ctx, px(this.customPin.x), pz(this.customPin.z), '📍', 22, t);
    if (st.target) this.drawPin(ctx, px(st.target.x), pz(st.target.z), st.target.icon, 24, t);
    ctx.save();
    ctx.translate(px(st.x), pz(st.z));
    ctx.rotate(st.yaw);
    this.arrow(ctx, 13);
    ctx.restore();
  }

  static missionIcon(id: string): string {
    return MISSIONS.find((m) => m.id === id)?.icon ?? '❗';
  }
}
