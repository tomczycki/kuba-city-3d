/**
 * Tekstury rysowane w przeglądarce (canvas) – bez plików graficznych i bez cudzych zasobów:
 * asfalt, płyty chodnikowe, trawa, miękki cień, plama światła i „otoczenie” odbijające się w lakierze.
 * Tekstury nawierzchni są prawie białe – mnożą kolory wierzchołków, dając ziarno i fakturę.
 */
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Scene } from '@babylonjs/core/scene';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { makeRng, range, type RNG } from '../core/rng';

type Draw = (c: CanvasRenderingContext2D, w: number, h: number, rng: RNG) => void;

export function canvasTexture(scene: Scene, name: string, w: number, h: number, draw: Draw, o: { alpha?: boolean; mip?: boolean; seed?: number } = {}): DynamicTexture {
  const t = new DynamicTexture(name, { width: w, height: h }, scene, o.mip ?? true);
  const c = t.getContext() as unknown as CanvasRenderingContext2D;
  draw(c, w, h, makeRng(o.seed ?? 5));
  t.hasAlpha = !!o.alpha;
  t.update();
  return t;
}

const gray = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;

export function asphaltTexture(scene: Scene): Texture {
  return canvasTexture(scene, 'tex_asphalt', 256, 256, (c, w, h, rng) => {
    c.fillStyle = gray(236);
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = gray(rng() < 0.5 ? 196 : 255, range(rng, 0.25, 0.8));
      const s = range(rng, 1, 2.4);
      c.fillRect(rng() * w, rng() * h, s, s);
    }
    // drobne łaty i pęknięcia
    for (let i = 0; i < 5; i++) {
      c.fillStyle = gray(215, 0.35);
      c.fillRect(rng() * w, rng() * h, range(rng, 18, 46), range(rng, 10, 30));
    }
    c.strokeStyle = gray(180, 0.55);
    c.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      let x = rng() * w,
        y = rng() * h;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 7; k++) {
        x += range(rng, -14, 14);
        y += range(rng, 4, 14);
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });
}

/** płyty chodnikowe 1×1 m (tekstura obejmuje 4×4 płyty) */
export function pavingTexture(scene: Scene): Texture {
  return canvasTexture(scene, 'tex_paving', 256, 256, (c, w, h, rng) => {
    const n = 4,
      s = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        c.fillStyle = gray(Math.round(range(rng, 232, 255)));
        c.fillRect(i * s, j * s, s, s);
        for (let k = 0; k < 40; k++) {
          c.fillStyle = gray(rng() < 0.5 ? 208 : 255, 0.6);
          c.fillRect(i * s + rng() * s, j * s + rng() * s, 1.6, 1.6);
        }
      }
    c.strokeStyle = gray(186);
    c.lineWidth = 2.5;
    for (let i = 0; i <= n; i++) {
      c.beginPath();
      c.moveTo(i * s, 0);
      c.lineTo(i * s, h);
      c.moveTo(0, i * s);
      c.lineTo(w, i * s);
      c.stroke();
    }
  });
}

export function grassTexture(scene: Scene): Texture {
  return canvasTexture(scene, 'tex_grass', 256, 256, (c, w, h, rng) => {
    c.fillStyle = gray(232);
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      c.fillStyle = gray(rng() < 0.5 ? 214 : 250, 0.45);
      c.beginPath();
      c.ellipse(rng() * w, rng() * h, range(rng, 10, 34), range(rng, 8, 24), rng() * 3, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 1500; i++) {
      c.strokeStyle = gray(rng() < 0.45 ? 190 : 255, 0.7);
      c.lineWidth = 1.4;
      const x = rng() * w,
        y = rng() * h;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + range(rng, -2.5, 2.5), y - range(rng, 3, 7));
      c.stroke();
    }
  });
}

/** miękka, zaokrąglona plama – cień kontaktowy pod autem / postacią (przezroczystość z kanału alfa) */
export function blobTexture(scene: Scene, rounded = false): Texture {
  return canvasTexture(
    scene,
    rounded ? 'tex_blob_car' : 'tex_blob_round',
    128,
    128,
    (c, w, h) => {
      c.clearRect(0, 0, w, h);
      if (rounded) {
        for (let k = 0; k < 16; k++) {
          const m = 4 + k * 2.4;
          c.fillStyle = 'rgba(0,0,0,0.09)';
          c.beginPath();
          c.roundRect(m, m * 0.7, w - m * 2, h - m * 1.4, 24);
          c.fill();
        }
      } else {
        const g = c.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2 - 2);
        g.addColorStop(0, 'rgba(0,0,0,0.85)');
        g.addColorStop(0.6, 'rgba(0,0,0,0.45)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      }
    },
    { alpha: true },
  );
}

/** plama światła pod latarnią i przed autem */
export function lightTexture(scene: Scene, shape: 'round' | 'beam'): Texture {
  return canvasTexture(
    scene,
    'tex_light_' + shape,
    128,
    shape === 'beam' ? 256 : 128,
    (c, w, h) => {
      c.clearRect(0, 0, w, h);
      if (shape === 'round') {
        const g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.45, 'rgba(255,255,255,0.45)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        return;
      }
      // snop reflektorów: dwa stożki od dołu obrazka (przy aucie) ku górze
      for (const sx of [0.3, 0.7]) {
        const g = c.createLinearGradient(0, h, 0, 0);
        g.addColorStop(0, 'rgba(255,255,255,0.85)');
        g.addColorStop(0.55, 'rgba(255,255,255,0.3)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.filter = 'blur(6px)';
        c.beginPath();
        c.moveTo(w * sx - 7, h);
        c.lineTo(w * sx + 7, h);
        c.lineTo(w * sx + 40, 0);
        c.lineTo(w * sx - 40, 0);
        c.closePath();
        c.fill();
        c.filter = 'none';
      }
    },
    { alpha: true },
  );
}

/** panorama „otoczenia” (niebo, horyzont z dachami, ziemia) – odbicia w lakierze i szybach */
export function envTexture(scene: Scene): DynamicTexture {
  const t = canvasTexture(
    scene,
    'tex_env',
    256,
    128,
    (c, w, h, rng) => {
      const sky = c.createLinearGradient(0, 0, 0, h / 2);
      sky.addColorStop(0, '#3d7fd6');
      sky.addColorStop(1, '#e8f4ff');
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h / 2);
      const gnd = c.createLinearGradient(0, h / 2, 0, h);
      gnd.addColorStop(0, '#8a9099');
      gnd.addColorStop(1, '#2c3038');
      c.fillStyle = gnd;
      c.fillRect(0, h / 2, w, h / 2);
      for (let x = 0; x < w; ) {
        const bw = range(rng, 8, 22);
        const bh = range(rng, 4, 20);
        c.fillStyle = ['#7b8aa6', '#a98b7a', '#6f7f95', '#b9a98a'][Math.floor(rng() * 4)];
        c.fillRect(x, h / 2 - bh, bw - 2, bh);
        x += bw;
      }
      // jasny punkt „słońca” dla błysku
      const s = c.createRadialGradient(w * 0.2, h * 0.14, 1, w * 0.2, h * 0.14, 14);
      s.addColorStop(0, 'rgba(255,255,255,1)');
      s.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = s;
      c.fillRect(0, 0, w, h / 2);
    },
    { mip: true },
  );
  t.coordinatesMode = Texture.FIXED_EQUIRECTANGULAR_MODE;
  return t;
}
