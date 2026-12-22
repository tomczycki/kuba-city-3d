/**
 * Płynny cykl dnia: poranek → dzień → zachód słońca → wieczór → noc (pełny obrót 30 minut gry).
 * Zwraca „wygląd” świata dla dowolnej chwili: słońce/księżyc, światło otoczenia, kolory nieba i mgły,
 * stopień zmroku (latarnie, okna, reflektory). Noc jest celowo jasna – gra jest dla dzieci.
 */
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CYCLE } from '../config/time';

export interface DayLook {
  /** kierunek, z którego świeci słońce/księżyc (wektor do źródła) */
  toSun: { x: number; y: number; z: number };
  sunColor: Color3;
  sunI: number;
  hemiI: number;
  hemiSky: Color3;
  hemiGround: Color3;
  skyTop: Color3;
  skyHorizon: Color3;
  fog: number;
  /** 0 dzień … 1 pełna noc */
  night: number;
  exposure: number;
  shadowDarkness: number;
  cloud: Color3;
  /** czy źródłem światła jest księżyc */
  moon: boolean;
}

interface Key {
  t: number;
  elev: number;
  az: number;
  sun: string;
  sunI: number;
  hemiI: number;
  sky: string;
  ground: string;
  top: string;
  hor: string;
  fog: number;
  night: number;
  exp: number;
  dark: number;
  cloud: string;
}

const K = (t: number, elev: number, az: number, sun: string, sunI: number, hemiI: number, sky: string, ground: string, top: string, hor: string, fog: number, night: number, exp: number, dark: number, cloud: string): Key => ({ t, elev, az, sun, sunI, hemiI, sky, ground, top, hor, fog, night, exp, dark, cloud });

const KEYS: Key[] = [
  K(0, 10, 100, '#ffb584', 0.5, 0.56, '#ffe9dc', '#8f8a92', '#6c9bd6', '#ffd0b0', 0.0019, 0.25, 1.05, 0.45, '#ffd9cc'),
  K(150, 26, 82, '#ffdcb0', 0.72, 0.55, '#fff2e6', '#93a596', '#5aa3e8', '#ffe6cc', 0.0018, 0, 1.05, 0.35, '#fff4ea'),
  K(330, 46, 55, '#fff2da', 0.82, 0.5, '#ffffff', '#9ab1a0', '#4a9be8', '#cfe9ff', 0.0016, 0, 1.05, 0.3, '#ffffff'),
  K(640, 60, 32, '#fff8ea', 0.86, 0.5, '#ffffff', '#9ab1a0', '#3f90e6', '#c6e5ff', 0.0015, 0, 1.03, 0.3, '#ffffff'),
  K(1000, 40, -25, '#ffedcc', 0.82, 0.5, '#fffaf0', '#9aa894', '#4a96e0', '#d8ecff', 0.0016, 0, 1.05, 0.32, '#fffaf0'),
  K(1150, 15, -68, '#ff9f5c', 0.7, 0.52, '#ffd9bb', '#7e7280', '#5b7ec6', '#ffb47a', 0.0019, 0.1, 1.08, 0.45, '#ffbf9a'),
  K(1260, 4, -84, '#ff7d68', 0.36, 0.58, '#e2c3d8', '#6a6580', '#41559a', '#e98f8a', 0.002, 0.6, 1.1, 0.6, '#e89aa0'),
  K(1350, 34, 150, '#a9c2ff', 0.3, 0.62, '#aabef2', '#586080', '#24366e', '#52639f', 0.0018, 1, 1.18, 0.65, '#54619a'),
  K(1500, 52, 168, '#b4caff', 0.34, 0.62, '#a3b6ec', '#525a78', '#142352', '#324379', 0.0016, 1, 1.22, 0.65, '#3f4a78'),
  K(1660, 40, 186, '#b4caff', 0.32, 0.62, '#a3b6ec', '#525a78', '#182858', '#3a4b80', 0.0017, 1, 1.22, 0.65, '#3f4a78'),
  K(1740, 5, 108, '#ff9d80', 0.24, 0.6, '#d9c0d4', '#66647c', '#3b4a86', '#c88c98', 0.002, 0.7, 1.12, 0.6, '#c995a4'),
];

const COLORS = KEYS.map((k) => ({
  sun: Color3.FromHexString(k.sun),
  sky: Color3.FromHexString(k.sky),
  ground: Color3.FromHexString(k.ground),
  top: Color3.FromHexString(k.top),
  hor: Color3.FromHexString(k.hor),
  cloud: Color3.FromHexString(k.cloud),
}));

const dirOf = (elev: number, az: number) => {
  const e = (elev * Math.PI) / 180,
    a = (az * Math.PI) / 180;
  return { x: Math.cos(e) * Math.sin(a), y: Math.sin(e), z: Math.cos(e) * Math.cos(a) };
};
const DIRS = KEYS.map((k) => dirOf(k.elev, k.az));

export function createLook(): DayLook {
  return {
    toSun: { x: 0.5, y: 0.8, z: 0.35 },
    sunColor: new Color3(),
    sunI: 0.8,
    hemiI: 0.5,
    hemiSky: new Color3(),
    hemiGround: new Color3(),
    skyTop: new Color3(),
    skyHorizon: new Color3(),
    fog: 0.0016,
    night: 0,
    exposure: 1.05,
    shadowDarkness: 0.3,
    cloud: new Color3(),
    moon: false,
  };
}

/** wygląd o chwili `t` (sekundy w cyklu) – wpisywany do `out` */
export function dayLook(t: number, out: DayLook): DayLook {
  const tt = ((t % CYCLE) + CYCLE) % CYCLE;
  let i = KEYS.length - 1;
  while (i > 0 && KEYS[i].t > tt) i--;
  const j = (i + 1) % KEYS.length;
  const a = KEYS[i],
    b = KEYS[j];
  const span = (j === 0 ? CYCLE : b.t) - a.t;
  const raw = Math.max(0, Math.min(1, (tt - a.t) / span));
  const k = raw * raw * (3 - 2 * raw); // łagodne przejścia
  const n = (x: number, y: number) => x + (y - x) * k;
  Color3.LerpToRef(COLORS[i].sun, COLORS[j].sun, k, out.sunColor);
  Color3.LerpToRef(COLORS[i].sky, COLORS[j].sky, k, out.hemiSky);
  Color3.LerpToRef(COLORS[i].ground, COLORS[j].ground, k, out.hemiGround);
  Color3.LerpToRef(COLORS[i].top, COLORS[j].top, k, out.skyTop);
  Color3.LerpToRef(COLORS[i].hor, COLORS[j].hor, k, out.skyHorizon);
  Color3.LerpToRef(COLORS[i].cloud, COLORS[j].cloud, k, out.cloud);
  const p = DIRS[i],
    q = DIRS[j];
  let x = n(p.x, q.x),
    y = n(p.y, q.y),
    z = n(p.z, q.z);
  const l = Math.hypot(x, y, z) || 1;
  x /= l;
  y /= l;
  z /= l;
  out.toSun.x = x;
  out.toSun.y = y;
  out.toSun.z = z;
  out.sunI = n(a.sunI, b.sunI);
  out.hemiI = n(a.hemiI, b.hemiI);
  out.fog = n(a.fog, b.fog);
  out.night = n(a.night, b.night);
  out.exposure = n(a.exp, b.exp);
  out.shadowDarkness = n(a.dark, b.dark);
  out.moon = tt >= 1300 && tt < 1720;
  return out;
}

export interface Phase {
  id: 'poranek' | 'dzien' | 'zachod' | 'wieczor' | 'noc';
  label: string;
  icon: string;
}

export function phaseOf(t: number): Phase {
  const tt = ((t % CYCLE) + CYCLE) % CYCLE;
  if (tt < 280 || tt >= 1720) return { id: 'poranek', label: 'Poranek', icon: '🌅' };
  if (tt < 1100) return { id: 'dzien', label: 'Dzień', icon: '☀️' };
  if (tt < 1280) return { id: 'zachod', label: 'Zachód słońca', icon: '🌇' };
  if (tt < 1430) return { id: 'wieczor', label: 'Wieczór', icon: '🌆' };
  return { id: 'noc', label: 'Noc', icon: '🌙' };
}
