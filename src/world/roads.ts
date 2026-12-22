import { WORLD } from '../config/world';
import { pick, range } from '../core/rng';
import type { Placed } from './buildingBuilder';
import type { Ctx } from './ctx';
import { Y_CURB, Y_WALK } from './ctx';
import { bench, bin, busStop, hydrant, lamp, roadSign, tree } from './props';

const C = WORLD.roadCenters;
const ASPHALT = '#4a4f57';
const SIDEWALK = '#cbced6';
const MARK_Y = 0.078;
const ROAD_Y = 0.05;
const E = 208; // skraj sieci dróg

interface Pt {
  x: number;
  z: number;
}

/** Drogi, chodniki, oznakowanie, latarnie, drzewa uliczne, sygnalizacja, znaki. */
export function buildRoads(c: Ctx, avoid: Pt[], anchor: (id: string) => Placed | undefined): void {
  const { g, rng } = c;
  const sw = (x0: number, z0: number, x1: number, z1: number) => {
    if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return;
    c.paving.box((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, Y_CURB, z1 - z0, SIDEWALK, { top: '#d6d9e0' });
    c.phys.addSurface((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0, Y_CURB);
  };
  /** jasny pas krawężnika wzdłuż jezdni */
  const curb = (x0: number, z0: number, x1: number, z1: number) => g.flat(x0, z0, x1, z1, Y_CURB + 0.012, '#eef0f4');
  const near = (x: number, z: number, r: number) => avoid.some((p) => Math.hypot(p.x - x, p.z - z) < r);

  // ---- asfalt
  for (const cx of C) c.asphalt.flat(cx - 5, -205, cx + 5, 205, ROAD_Y, ASPHALT);
  for (const cz of C) for (let k = 0; k < 4; k++) c.asphalt.flat(C[k] + 5, cz - 5, C[k + 1] - 5, cz + 5, ROAD_Y, ASPHALT);
  // krawężniki
  for (const x of C)
    for (let j = 0; j < 4; j++) {
      curb(x - 5.3, C[j] + 8, x - 5, C[j + 1] - 8);
      curb(x + 5, C[j] + 8, x + 5.3, C[j + 1] - 8);
    }
  for (const z of C)
    for (let k = 0; k < 4; k++) {
      curb(C[k] + 8, z - 5.3, C[k + 1] - 8, z - 5);
      curb(C[k] + 8, z + 5, C[k + 1] - 8, z + 5.3);
    }
  // studzienki w jezdni
  for (let i = 0; i < 70; i++) {
    const k = Math.floor(rng() * 5),
      j = Math.floor(rng() * 4);
    const along = C[j] + range(rng, 14, 86),
      side = rng() < 0.5 ? -2.4 : 2.6;
    const [x, z] = rng() < 0.5 ? [C[k] + side, along] : [along, C[k] + side];
    g.cyl(x, ROAD_Y, z, 0.42, 0.42, 0.012, 10, '#6d737d', { capBottom: false });
    g.cyl(x, ROAD_Y, z, 0.31, 0.31, 0.016, 10, '#4d535d', { capBottom: false });
  }

  // ---- chodniki (pionowe drogi)
  for (let k = 0; k < 5; k++) {
    const x = C[k];
    for (const s of [-1, 1]) {
      const xa = s > 0 ? x + 5 : x - 8,
        xb = s > 0 ? x + 8 : x - 5;
      const outer = (k === 4 && s > 0) || (k === 0 && s < 0);
      if (outer) {
        sw(xa, -E, xb, E);
        continue;
      }
      sw(xa, -E, xb, C[0] - 5);
      for (let j = 0; j < 4; j++) sw(xa, C[j] + 5, xb, C[j + 1] - 5);
      sw(xa, C[4] + 5, xb, E);
    }
  }
  // ---- chodniki (poziome drogi)
  for (let j = 0; j < 5; j++) {
    const z = C[j];
    for (const s of [-1, 1]) {
      const za = s > 0 ? z + 5 : z - 8,
        zb = s > 0 ? z + 8 : z - 5;
      const outer = (j === 4 && s > 0) || (j === 0 && s < 0);
      if (outer) continue; // zrobione przez pionowe pasy wzdłuż krawędzi? nie – dorysuj
      for (let k = 0; k < 4; k++) sw(C[k] + 8, za, C[k + 1] - 8, zb);
      sw(-E, za, C[0] - 8, zb);
      sw(C[4] + 8, za, E, zb);
    }
  }
  // zewnętrzne chodniki poziome (północ/południe): pełna długość
  sw(-E, E - 3, E, E);
  sw(-E, -E, E, -E + 3);

  // ---- oznakowanie
  const white = '#f4f4f0',
    yellow = '#f7c948';
  for (let k = 0; k < 5; k++) {
    const x = C[k];
    for (let j = 0; j < 4; j++) {
      const za = C[j] + 8,
        zb = C[j + 1] - 8;
      // linie krawędziowe
      g.flat(x - 4.75, za, x - 4.63, zb, MARK_Y, white);
      g.flat(x + 4.63, za, x + 4.75, zb, MARK_Y, white);
      // linia środkowa: przerywana (biała) lub podwójna ciągła na głównej alei
      if (k === 2) {
        g.flat(x - 0.2, za, x - 0.08, zb, MARK_Y, yellow);
        g.flat(x + 0.08, za, x + 0.2, zb, MARK_Y, yellow);
      } else for (let z = za + 2; z < zb - 3; z += 6) g.flat(x - 0.07, z, x + 0.07, z + 3, MARK_Y, white);
    }
  }
  for (let j = 0; j < 5; j++) {
    const z = C[j];
    for (let k = 0; k < 4; k++) {
      const xa = C[k] + 8,
        xb = C[k + 1] - 8;
      g.flat(xa, z - 4.75, xb, z - 4.63, MARK_Y, white);
      g.flat(xa, z + 4.63, xb, z + 4.75, MARK_Y, white);
      if (j === 2) {
        g.flat(xa, z - 0.2, xb, z - 0.08, MARK_Y, yellow);
        g.flat(xa, z + 0.08, xb, z + 0.2, MARK_Y, yellow);
      } else for (let x = xa + 2; x < xb - 3; x += 6) g.flat(x, z - 0.07, x + 3, z + 0.07, MARK_Y, white);
    }
  }
  // przejścia dla pieszych + linie zatrzymania
  for (let k = 0; k < 5; k++)
    for (let j = 0; j < 5; j++) {
      const ix = C[k],
        iz = C[j];
      const arms: { dx: number; dz: number }[] = [];
      if (j < 4) arms.push({ dx: 0, dz: 1 });
      if (j > 0) arms.push({ dx: 0, dz: -1 });
      if (k < 4) arms.push({ dx: 1, dz: 0 });
      if (k > 0) arms.push({ dx: -1, dz: 0 });
      for (const a of arms) {
        if (a.dx === 0) {
          for (let i = -4; i <= 4; i++) {
            const bx = ix + i * 1.1;
            const z0 = iz + a.dz * 5.4,
              z1 = iz + a.dz * 7.6;
            g.flat(bx - 0.28, Math.min(z0, z1), bx + 0.28, Math.max(z0, z1), MARK_Y, white);
          }
          const zs = iz + a.dz * 8.4;
          // pas wjeżdżający: kierunek -a.dz; prawa strona dla jadącego w -z to -x
          const sx = a.dz > 0 ? -1 : 1;
          g.flat(sx > 0 ? ix + 0.2 : ix - 4.8, zs - 0.18, sx > 0 ? ix + 4.8 : ix - 0.2, zs + 0.18, MARK_Y, white);
        } else {
          for (let i = -4; i <= 4; i++) {
            const bz = iz + i * 1.1;
            const x0 = ix + a.dx * 5.4,
              x1 = ix + a.dx * 7.6;
            g.flat(Math.min(x0, x1), bz - 0.28, Math.max(x0, x1), bz + 0.28, MARK_Y, white);
          }
          const xs = ix + a.dx * 8.4;
          const sz = a.dx > 0 ? 1 : -1;
          g.flat(xs - 0.18, sz > 0 ? iz + 0.2 : iz - 4.8, xs + 0.18, sz > 0 ? iz + 4.8 : iz - 0.2, MARK_Y, white);
        }
      }
    }

  // ---- latarnie + drzewa uliczne + hydranty
  const sideLamp = (x: number, z: number, rot: number) => {
    if (near(x, z, 3.2)) return;
    lamp(c, x, z, rot);
  };
  const sideTree = (x: number, z: number) => {
    if (near(x, z, 3.5)) return;
    tree(c, x, z, pick(rng, ['round', 'linden', 'linden', 'blossom', 'poplar', 'birch']));
  };
  for (let k = 0; k < 5; k++) {
    const x = C[k];
    for (let j = 0; j < 4; j++) {
      const za = C[j] + 14,
        zb = C[j + 1] - 14;
      for (let t = 0, z = za; z <= zb; z += 17, t++) {
        for (const s of [-1, 1]) {
          const outer = (k === 4 && s > 0) || (k === 0 && s < 0);
          const px = x + s * 5.7;
          if (!outer && t % 2 === 0) sideTree(px, z);
          if (t % 2 === (s > 0 ? 1 : 0) && !outer) sideLamp(x + s * 7.6, z, s > 0 ? -Math.PI / 2 : Math.PI / 2);
          if (outer && t % 3 === 0) sideTree(x + s * 6.2, z);
        }
      }
      if (j % 2 === 0) {
        hydrant(c, x + 7.6, (za + zb) / 2 + 6);
        bin(c, x - 7.6, (za + zb) / 2 - 6);
      }
    }
  }
  for (let j = 0; j < 5; j++) {
    const z = C[j];
    for (let k = 0; k < 4; k++) {
      const xa = C[k] + 14,
        xb = C[k + 1] - 14;
      for (let t = 0, x = xa; x <= xb; x += 17, t++) {
        for (const s of [-1, 1]) {
          const outer = (j === 4 && s > 0) || (j === 0 && s < 0);
          const pz = z + s * 5.7;
          if (!outer && t % 2 === 1) sideTree(x, pz);
          if (t % 2 === (s > 0 ? 0 : 1) && !outer) sideLamp(x, z + s * 7.6, s > 0 ? Math.PI : 0);
          if (outer && t % 3 === 1) sideTree(x, z + s * 6.2);
        }
      }
    }
  }

  // ---- przystanki i ławki
  const bus: [number, number, number][] = [
    [-100 + 6.7, -50, -Math.PI / 2],
    [100 - 6.7, 50, Math.PI / 2],
    [6.7, -150, -Math.PI / 2],
    [-6.7, 150, Math.PI / 2],
    [-150, -100 + 6.7, Math.PI],
    [150, 100 - 6.7, 0],
    [-50, 6.7, Math.PI],
    [50, -6.7, 0],
  ];
  for (const [bx, bz, br] of bus) if (!near(bx, bz, 4)) busStop(c, bx, bz, br);
  for (let i = 0; i < 10; i++) {
    const k = Math.floor(rng() * 5),
      j = Math.floor(rng() * 4);
    const z = (C[j] + C[j + 1]) / 2 + range(rng, -20, 20);
    if (!near(C[k] + 7.7, z, 4)) bench(c, C[k] + 7.7, z, Math.PI / 2 * 3);
  }

  // ---- sygnalizacja świetlna i tabliczki z nazwami ulic
  for (let k = 0; k < 5; k++)
    for (let j = 0; j < 5; j++) {
      const ix = C[k],
        iz = C[j];
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          if ((sx > 0 && k === 4) || (sx < 0 && k === 0) || (sz > 0 && j === 4) || (sz < 0 && j === 0)) continue;
          const px = ix + sx * 5.6,
            pz = iz + sz * 5.6;
          c.g.cyl(px, Y_WALK, pz, 0.1, 0.08, 4.4, 6, '#4a4e69');
          c.phys.staticCyl(px, pz, 0.25, 4);
          // głowica dla ruchu po pionowej drodze (patrzy w stronę sz)
          c.g.box(px, 3.2, pz + sz * 0.15, 0.42, 1.0, 0.3, '#22232b');
          c.tlNS.box(px, 3.55, pz + sz * 0.33, 0.28, 0.28, 0.05, '#ffffff');
          // dla ruchu po poziomej (patrzy w stronę sx)
          c.g.box(px + sx * 0.15, 3.9, pz, 0.3, 0.8, 0.42, '#22232b');
          c.tlEW.box(px + sx * 0.33, 4.0, pz, 0.05, 0.28, 0.28, '#ffffff');
        }
      // tabliczka z nazwą ulicy (NE róg, jeśli istnieje)
      if (k < 4 && j < 4) {
        const px = ix + 7.4,
          pz = iz + 7.4;
        c.g.cyl(px, Y_WALK, pz, 0.07, 0.07, 3.3, 5, '#6c757d');
        c.signs.push({ text: WORLD.streetNamesX[k], bg: '#1d6fb8', fg: '#ffffff', w: 2.6, h: 0.5, x: px, y: Y_WALK + 3.3, z: pz + 0.1, nx: 0, nz: 1 });
        c.signs.push({ text: WORLD.streetNamesX[k], bg: '#1d6fb8', fg: '#ffffff', w: 2.6, h: 0.5, x: px, y: Y_WALK + 3.3, z: pz - 0.1, nx: 0, nz: -1 });
        c.signs.push({ text: WORLD.streetNamesZ[j], bg: '#1d6fb8', fg: '#ffffff', w: 2.6, h: 0.5, x: px + 0.1, y: Y_WALK + 2.7, z: pz, nx: 1, nz: 0 });
        c.signs.push({ text: WORLD.streetNamesZ[j], bg: '#1d6fb8', fg: '#ffffff', w: 2.6, h: 0.5, x: px - 0.1, y: Y_WALK + 2.7, z: pz, nx: -1, nz: 0 });
      }
    }

  // ---- znaki drogowe (tarcza patrzy na nadjeżdżających)
  const signAt = (kind: Parameters<typeof roadSign>[1], x: number, z: number, fx: number, fz: number) => {
    if (near(x, z, 2.6)) return;
    roadSign(c, kind, x, z, fx, fz, Y_CURB);
  };
  // ograniczenie prędkości po prawej stronie dla jadących na południe (zachodni chodnik)
  for (let i = 0; i < 14; i++) {
    const k = Math.floor(rng() * 5),
      j = Math.floor(rng() * 4);
    const z = (C[j] + C[j + 1]) / 2 + range(rng, -15, 15);
    signAt('speed30', C[k] - 7.2, z, 0, 1);
  }
  // przejścia dla pieszych w centrum i przy szkole
  for (const [ix, iz] of [[0, 0], [0, 100], [100, 100], [100, 200]]) {
    if (iz > C[0]) signAt('crosswalk', ix + 5.7, iz - 9.8, 0, -1);
    if (iz < C[4]) signAt('crosswalk', ix - 5.7, iz + 9.8, 0, 1);
    signAt('crosswalk', ix - 9.8, iz - 5.7, -1, 0);
    signAt('crosswalk', ix + 9.8, iz + 5.7, 1, 0);
  }
  // „Uwaga, dzieci” przed szkołą (z obu stron)
  const school = anchor('school');
  if (school) {
    const zr = C.reduce((a, b) => (Math.abs(b - school.door.z) < Math.abs(a - school.door.z) ? b : a));
    signAt('children', school.x - 24, zr - 5.7, -1, 0);
    signAt('children', school.x + 24, zr + 5.7, 1, 0);
  }

  // ---- monety na jezdniach
  C.forEach((cx, k) => {
    for (let j = 0; j < 4; j++) {
      const lane = (j + k) % 2 ? 2.5 : -2.5;
      for (let i = 0; i < 6; i++) c.coins.push({ x: cx + lane, z: C[j] + 14 + i * ((84 - 28) / 5), v: 1 });
    }
  });
  C.forEach((cz, j) => {
    for (let k = 0; k < 4; k++) {
      const lane = (j + k) % 2 ? 2.5 : -2.5;
      for (let i = 0; i < 6; i++) c.coins.push({ x: C[k] + 14 + i * ((84 - 28) / 5), z: cz + lane, v: 1 });
    }
  });
  for (const cx of C) for (const cz of C) c.coins.push({ x: cx, z: cz, v: 2 });
}

/** pas zewnętrzny: żywopłot, las, wzgórza w oddali. */
export function buildOuterRing(c: Ctx): void {
  const { g, rng } = c;
  const L = 246;
  // żywopłot / mur
  for (const s of [-1, 1]) {
    g.box(0, 0, s * L, 2 * L + 4, 1.4, 1.6, '#3f9b4f', { top: '#58b368' });
    g.box(s * L, 0, 0, 1.6, 1.4, 2 * L + 4, '#3f9b4f', { top: '#58b368' });
    c.phys.staticBox(0, s * (L + 1), 2 * L + 20, 2, 8, 0, false);
    c.phys.staticBox(s * (L + 1), 0, 2, 2 * L + 20, 8, 0, false);
  }
  // las przy krawędzi
  for (let i = 0; i < 420; i++) {
    const side = Math.floor(rng() * 4);
    const t = range(rng, -240, 240);
    const dist = range(rng, 214, 243);
    const x = side < 2 ? (side === 0 ? -dist : dist) : t;
    const z = side < 2 ? t : side === 2 ? -dist : dist;
    tree(c, x, z, pick(rng, ['pine', 'pine', 'round', 'poplar']), 0);
  }
  // wzgórza w oddali: ciemniejsze u podnóża (głębia), wyższe mają ośnieżone szczyty
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rng() * 0.1;
    const dist = range(rng, 330, 430);
    const r = range(rng, 55, 110),
      h = range(rng, 40, 110);
    const col = pick(rng, ['#7fb98a', '#6aa97b', '#8cc29a', '#7aa8b8']);
    const rot = rng();
    const hill = (x: number, z: number, rBot: number, height: number, color: string) => {
      const rTop = rBot * 0.12;
      const v0 = g.vertexCount;
      g.cyl(x, -2, z, rBot, rTop, height, 7, color, { rot });
      g.gradeHeight(v0, -2, height - 2, 0.72);
      if (height <= 72) return;
      // czapa śniegu: nieco szersza od zbocza na tej samej wysokości
      const cap = height * 0.24;
      const rAt = rBot + (rTop - rBot) * (1 - cap / height);
      g.cyl(x, height - 2 - cap, z, rAt * 1.04, rTop * 1.1, cap * 1.03, 7, '#eef4fa', { rot, capBottom: false });
    };
    hill(Math.cos(a) * dist, Math.sin(a) * dist, r, h, col);
    // niższy pagórek z przodu co drugi raz – horyzont ma warstwy
    if (i % 2 === 0) hill(Math.cos(a + 0.07) * (dist - 55), Math.sin(a + 0.07) * (dist - 55), r * 0.55, h * 0.38, i % 4 ? '#63a86c' : '#78b97a');
  }
}
