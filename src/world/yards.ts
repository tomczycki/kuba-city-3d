import type { Yard } from '../config/districts';
import { pick, range } from '../core/rng';
import type { Ctx } from './ctx';
import { Y_WALK } from './ctx';
import { bench, bin, bush, flowers, fountain, floodlight, goalPost, lamp, parkedCar, roadSign, sandbox, slide, stall, swings, tree, hydrant } from './props';

const Y1 = Y_WALK + 0.02;

function lawn(c: Ctx, x0: number, z0: number, x1: number, z1: number, col = '#86cf4a'): void {
  c.grass.flat(x0, z0, x1, z1, Y1, col);
  c.map.ground.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, rot: 0, color: col });
}

function coinRing(c: Ctx, cx: number, cz: number, r: number, n: number, v = 1): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    c.coins.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, v });
  }
}

function paved(c: Ctx, x0: number, z0: number, x1: number, z1: number, a = '#dad4c7', b = '#d4cebf'): void {
  const S = 6;
  const nx = Math.ceil((x1 - x0) / S),
    nz = Math.ceil((z1 - z0) / S);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const xa = x0 + i * S,
        za = z0 + j * S;
      c.paving.flat(xa, za, Math.min(x1, xa + S), Math.min(z1, za + S), Y1, (i + j) % 2 ? a : b);
    }
  c.map.ground.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, rot: 0, color: '#d9d3c4' });
}

export function buildYard(c: Ctx, type: Yard, x0: number, z0: number, x1: number, z1: number, variant: number): void {
  const W = x1 - x0,
    D = z1 - z0;
  if (W < 6 || D < 6 || type === 'none') return;
  const cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  const { rng } = c;
  switch (type) {
    case 'park': {
      lawn(c, x0, z0, x1, z1, '#7ccf52');
      // ścieżki
      c.paving.flat(x0, cz - 1.6, x1, cz + 1.6, Y1 + 0.01, '#ecd9a8');
      c.paving.flat(cx - 1.6, z0, cx + 1.6, z1, Y1 + 0.01, '#ecd9a8');
      c.paving.cyl(cx, Y1, cz, 8.5, 8.5, 0.02, 18, '#e6cf96');
      fountain(c, cx, cz, 4.4);
      // staw
      const px = cx + (variant % 2 ? -1 : 1) * W * 0.24,
        pz = cz + (variant % 2 ? -1 : 1) * D * 0.24;
      const pr = 11;
      c.g.cyl(px, Y1, pz, pr + 0.8, pr + 0.8, 0.05, 14, '#cdb47e');
      c.g.cyl(px, Y1, pz, pr, pr, 0.09, 14, '#4cc9f0');
      c.phys.staticCyl(px, pz, pr, 0.6);
      c.map.water.push({ x: px, z: pz, w: pr * 2, d: pr * 2, rot: 0, color: '#4cc9f0' });
      for (let i = 0; i < 4; i++) c.g.blob(px + range(rng, -6, 6), Y1 + 0.2, pz + range(rng, -6, 6), 0.7, 0.3, 0.7, '#2e9d4a', rng, { sides: 5, rings: 2 });
      for (let i = 0; i < 3; i++) {
        const dx = px + range(rng, -5, 5),
          dz = pz + range(rng, -5, 5);
        c.g.blob(dx, Y1 + 0.35, dz, 0.5, 0.4, 0.6, '#ffffff', rng, { sides: 5, rings: 3 });
        c.g.blob(dx, Y1 + 0.75, dz + 0.35, 0.28, 0.28, 0.28, '#ffffff', rng, { sides: 5, rings: 2 });
        c.g.box(dx, Y1 + 0.7, dz + 0.65, 0.15, 0.1, 0.25, '#ffb703');
      }
      if (variant === 1) windmill(c, cx - W * 0.28, cz + D * 0.3);
      // drzewa
      let n = 0,
        tries = 0;
      while (n < 38 && tries++ < 400) {
        const x = range(rng, x0 + 3, x1 - 3),
          z = range(rng, z0 + 3, z1 - 3);
        if (Math.abs(x - cx) < 4 || Math.abs(z - cz) < 4) continue;
        if (Math.hypot(x - cx, z - cz) < 11) continue;
        if (Math.hypot(x - px, z - pz) < pr + 3) continue;
        if (variant === 1 && Math.hypot(x - (cx - W * 0.28), z - (cz + D * 0.3)) < 8) continue;
        tree(c, x, z);
        n++;
      }
      for (const [bx, bz, br] of [[cx - 6, cz + 3.4, 0], [cx + 6, cz - 3.4, Math.PI], [cx + 3.4, cz + 7, Math.PI / 2], [cx - 3.4, cz - 7, -Math.PI / 2]] as number[][]) bench(c, bx, bz, br);
      for (const [lx, lz] of [[cx - 12, cz - 2.4], [cx + 12, cz + 2.4], [cx + 2.4, cz - 12], [cx - 2.4, cz + 12]]) lamp(c, lx, lz);
      for (let i = 0; i < 6; i++) flowers(c, range(rng, x0 + 6, x1 - 6), cz + (i % 2 ? 6 : -6) + range(rng, -2, 2));
      coinRing(c, cx, cz, 10.5, 12);
      for (let i = 0; i < 8; i++) c.coins.push({ x: x0 + 6 + i * ((W - 12) / 7), z: cz + 0.0, v: 1 });
      for (let i = 0; i < 8; i++) c.coins.push({ x: cx, z: z0 + 6 + i * ((D - 12) / 7), v: 1 });
      c.coins.push({ x: px, z: pz + pr + 2, v: 5 });
      break;
    }
    case 'garden': {
      lawn(c, x0, z0, x1, z1, '#92d557');
      for (let i = 0; i < Math.max(4, (W * D) / 160); i++) {
        const x = range(rng, x0 + 2, x1 - 2),
          z = range(rng, z0 + 2, z1 - 2);
        if (rng() < 0.55) tree(c, x, z);
        else bush(c, x, z);
      }
      for (let i = 0; i < 3; i++) flowers(c, range(rng, x0 + 3, x1 - 3), range(rng, z0 + 3, z1 - 3));
      bench(c, cx, cz, rng() * 3);
      coinRing(c, cx, cz, 3, 5);
      break;
    }
    case 'plaza':
    case 'fountain': {
      paved(c, x0, z0, x1, z1, type === 'fountain' ? '#dfd9cc' : '#d9d3c6', type === 'fountain' ? '#d9d2c2' : '#d2ccbd');
      if (type === 'fountain') {
        fountain(c, cx, cz, 6.2);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.2;
          if (i % 2 === 0) bench(c, cx + Math.cos(a) * 11, cz + Math.sin(a) * 11, -a + Math.PI / 2);
          else flowers(c, cx + Math.cos(a) * 11, cz + Math.sin(a) * 11);
        }
        coinRing(c, cx, cz, 8.8, 14);
        coinRing(c, cx, cz, 15, 18);
        c.coins.push({ x: cx + 0.5, z: cz - 9, v: 10 });
      } else {
        for (let i = 0; i < 4; i++) {
          const px = x0 + 6 + i * ((W - 12) / 3);
          tree(c, px, z0 + 4, 'round');
          tree(c, px, z1 - 4, 'blossom');
          if (i % 2 === 0) bench(c, px + 4, cz, 0);
        }
        bin(c, cx - 4, cz + 3);
        lamp(c, cx + 8, cz + 2);
        lamp(c, cx - 8, cz - 2);
        for (const [fx, fz] of [[x0 + 5, cz - 5], [x1 - 5, cz + 5], [cx - 9, z1 - 9], [cx + 9, z0 + 9]]) flowers(c, fx, fz);
        hydrant(c, x0 + 2.4, cz);
        coinRing(c, cx, cz, 5, 8);
      }
      for (const [lx, lz] of [[x0 + 2.5, z0 + 2.5], [x1 - 2.5, z0 + 2.5], [x0 + 2.5, z1 - 2.5], [x1 - 2.5, z1 - 2.5]]) lamp(c, lx, lz);
      break;
    }
    case 'market': {
      paved(c, x0, z0, x1, z1, '#e3d8c2', '#dccfb6');
      const cols = ['#e63946', '#2a9d8f', '#ffb703', '#118ab2', '#9b5de5', '#f77f00'];
      const n = Math.max(2, Math.floor((W - 8) / 9));
      for (let i = 0; i < n; i++) {
        const sx = x0 + 6 + i * ((W - 12) / Math.max(1, n - 1));
        stall(c, sx, cz + 7, 0, cols[i % cols.length]);
        stall(c, sx, cz - 7, Math.PI, cols[(i + 3) % cols.length]);
        for (let k = 0; k < 4; k++) c.coins.push({ x: sx - 1.5 + k, z: cz, v: 1 });
      }
      for (const px of [x0 + 4, x1 - 4]) {
        tree(c, px, z0 + 3.5);
        tree(c, px, z1 - 3.5);
      }
      lamp(c, cx, cz + 11);
      bin(c, x0 + 4, cz);
      break;
    }
    case 'playground': {
      lawn(c, x0, z0, x1, z1, '#8bd24e');
      c.g.flat(cx - 16, cz - 12, cx + 16, cz + 12, Y1 + 0.01, '#f07f5a');
      c.map.ground.push({ x: cx, z: cz, w: 32, d: 24, rot: 0, color: '#f07f5a' });
      slide(c, cx - 9, cz, Math.PI / 2);
      slide(c, cx + 4, cz - 6, 0);
      swings(c, cx + 7, cz + 6, 0);
      sandbox(c, cx - 8, cz - 7);
      bench(c, cx, cz + 9.5, Math.PI);
      bench(c, cx - 11, cz + 9.5, Math.PI);
      for (let i = 0; i < 6; i++) tree(c, range(rng, x0 + 3, x1 - 3), pick(rng, [z0 + 3, z1 - 3]));
      coinRing(c, cx, cz, 4, 6);
      c.coins.push({ x: cx + 4, z: cz + 2, v: 5 });
      break;
    }
    case 'sports': {
      lawn(c, x0, z0, x1, z1, '#9ad66b');
      const pw = Math.min(64, W - 12),
        pd = Math.min(40, D - 10);
      const pz = cz + 2;
      const stripes = 8;
      for (let i = 0; i < stripes; i++) c.grass.flat(cx - pw / 2 + (i * pw) / stripes, pz - pd / 2, cx - pw / 2 + ((i + 1) * pw) / stripes, pz + pd / 2, Y1 + 0.01, i % 2 ? '#4fb34a' : '#5cc255');
      c.map.ground.push({ x: cx, z: pz, w: pw, d: pd, rot: 0, color: '#4fb34a' });
      const L = '#ffffff';
      const yy = Y1 + 0.02,
        t = 0.2;
      c.g.flat(cx - pw / 2, pz - pd / 2, cx + pw / 2, pz - pd / 2 + t, yy, L);
      c.g.flat(cx - pw / 2, pz + pd / 2 - t, cx + pw / 2, pz + pd / 2, yy, L);
      c.g.flat(cx - pw / 2, pz - pd / 2, cx - pw / 2 + t, pz + pd / 2, yy, L);
      c.g.flat(cx + pw / 2 - t, pz - pd / 2, cx + pw / 2, pz + pd / 2, yy, L);
      c.g.flat(cx - t / 2, pz - pd / 2, cx + t / 2, pz + pd / 2, yy, L);
      c.g.cyl(cx, yy, pz, 5, 5, 0.01, 16, L);
      c.g.cyl(cx, yy + 0.005, pz, 4.8, 4.8, 0.01, 16, '#5cc255');
      goalPost(c, cx - pw / 2 - 0.1, pz, Math.PI / 2);
      goalPost(c, cx + pw / 2 + 0.1, pz, -Math.PI / 2);
      c.phys.staticBox(cx - pw / 2 - 1, pz, 2, 4, 2.2);
      c.phys.staticBox(cx + pw / 2 + 1, pz, 2, 4, 2.2);
      // trybuna
      for (let i = 0; i < 4; i++) c.g.box(cx, Y_WALK, z0 + 1.8 + i * 0.7, pw * 0.7 - i * 2, 0.5 + i * 0.5, 1.2, i % 2 ? '#e63946' : '#ffffff');
      c.phys.staticBox(cx, z0 + 3, pw * 0.7, 3.5, 2.5);
      for (const [fx, fz] of [[cx - pw / 2 - 3, pz - pd / 2 - 3], [cx + pw / 2 + 3, pz - pd / 2 - 3], [cx - pw / 2 - 3, pz + pd / 2 + 3], [cx + pw / 2 + 3, pz + pd / 2 + 3]]) floodlight(c, fx, fz, fz > pz ? Math.PI : 0);
      coinRing(c, cx, pz, 12, 14);
      c.coins.push({ x: cx, z: pz, v: 10 });
      break;
    }
    case 'parking': {
      c.asphalt.flat(x0, z0, x1, z1, Y1, '#5d636c');
      c.map.ground.push({ x: cx, z: cz, w: W, d: D, rot: 0, color: '#8d939c' });
      // znaki „Parking” w narożnikach placu
      roadSign(c, 'parking', x0 + 1.3, z1 - 1.3, 0, 1, Y_WALK);
      roadSign(c, 'parking', x1 - 1.3, z0 + 1.3, 0, -1, Y_WALK);
      const rows = Math.max(1, Math.floor(D / 12));
      for (let r = 0; r < rows; r++) {
        const zz = z0 + 6 + r * ((D - 12) / Math.max(1, rows - 1 || 1));
        for (let x = x0 + 4; x < x1 - 3; x += 3.4) {
          c.g.flat(x - 0.06, zz - 3.3, x + 0.06, zz + 3.3, Y1 + 0.01, '#f1f3f5');
          if (rng() < 0.38 && x < x1 - 6) parkedCar(c, x + 1.7, zz, rng() < 0.5 ? 0 : Math.PI);
          // wolne miejsca w skrajnych rzędach (alejka od strony środka placu)
          else if (x + 3.4 < x1 - 3 && rows > 1 && (r === 0 || r === rows - 1)) c.bays.push({ x: x + 1.7, z: zz, yaw: r === 0 ? 0 : Math.PI });
        }
      }
      // środki alejek między rzędami (parkowanie równoległe w ćwiczeniach)
      for (let r = 0; r + 1 < rows; r++) c.bays.push({ x: cx, z: z0 + 6 + (r + 0.5) * ((D - 12) / (rows - 1)), yaw: Math.PI / 2, aisle: true });
      for (const [lx, lz] of [[x0 + 2, cz], [x1 - 2, cz]]) lamp(c, lx, lz);
      break;
    }
  }
}

function windmill(c: Ctx, x: number, z: number): void {
  const { g } = c;
  g.cyl(x, Y_WALK, z, 3.2, 1.9, 9, 8, '#f1e4c8');
  g.cyl(x, Y_WALK + 9, z, 2.2, 0.1, 3, 8, '#b5543a');
  g.box(x, Y_WALK, z + 3.1, 1.2, 2.2, 0.15, '#6d4c41');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const px = x + Math.cos(a) * 3.6,
      py = Y_WALK + 7.4 + Math.sin(a) * 3.6;
    g.box(px, py, z + 2.2, 0.3, 0.3, 0.2, '#6d4c41');
    g.box((x + px) / 2, (Y_WALK + 7.4 + py) / 2, z + 2.1, 0.25 + Math.abs(Math.cos(a)) * 3.4, 0.25 + Math.abs(Math.sin(a)) * 3.4, 0.12, '#ffffff');
  }
  c.phys.staticCyl(x, z, 3.2, 9);
  c.map.labels.push({ x, z, text: 'Wiatrak', size: 9 });
}
