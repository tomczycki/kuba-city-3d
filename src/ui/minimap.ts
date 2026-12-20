import { MISSIONS } from '../config/missions';
import { WORLD } from '../config/world';
import type { MapData, MapRect } from '../world/ctx';

const S = 2; // px na metr w mapie bazowej
const MARGIN = 260;
const SIZE = MARGIN * 2 * S;

export interface MapMarker {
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
}

/** Minimapa (obracana, aktualizowana co klatkę) i duża mapa miasta (klawisz M). */
export class MapRenderer {
  private base: HTMLCanvasElement;
  private mini = document.getElementById('minimap') as HTMLCanvasElement;
  private big = document.getElementById('bigmap') as HTMLCanvasElement;
  private mctx = this.mini.getContext('2d')!;
  private bctx = this.big.getContext('2d')!;
  zoom = 1.45; // px/m na minimapie

  constructor(private data: MapData) {
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = SIZE;
    this.drawBase();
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

  drawBig(st: MapState, t: number): void {
    const ctx = this.bctx;
    const W = this.big.width;
    const k = W / SIZE;
    ctx.clearRect(0, 0, W, W);
    ctx.drawImage(this.base, 0, 0, W, W);
    const px = (x: number) => this.wx(x) * k,
      pz = (z: number) => this.wz(z) * k;
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#b86e00';
    ctx.lineWidth = 1;
    for (const c of st.coins) {
      if (c.taken) continue;
      ctx.beginPath();
      ctx.arc(px(c.x), pz(c.z), c.v >= 5 ? 4.5 : 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.font = '800 15px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (const l of this.data.labels) {
      if (l.size < 8.5 && l.text === 'Wiatrak') continue;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.strokeText(l.text, px(l.x), pz(l.z) - 4);
      ctx.fillStyle = '#1d3557';
      ctx.fillText(l.text, px(l.x), pz(l.z) - 4);
    }
    for (const m of st.markers) {
      ctx.save();
      ctx.translate(px(m.x), pz(m.z));
      this.markerIcon(ctx, m, 26, t);
      if (m.label) {
        ctx.font = '800 14px "Trebuchet MS", system-ui, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#fff';
        ctx.strokeText(m.label, 0, 28);
        ctx.fillStyle = '#1d3557';
        ctx.fillText(m.label, 0, 28);
      }
      ctx.restore();
    }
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
