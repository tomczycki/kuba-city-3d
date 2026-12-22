import type { Collider } from '@dimforge/rapier3d-compat';
import type { Geo } from '../gfx/geo';
import type { RNG } from '../core/rng';
import type { Physics } from '../physics/physics';
import type { SignReq } from '../gfx/signs';
import type { PropField, PropRef } from './propField';

/** obiekt, który auto może przewrócić (latarnia, znak, kosz) */
export interface Breakable {
  kind: 'lamp' | 'sign' | 'bin';
  x: number;
  y: number;
  z: number;
  /** wszystkie instancje należące do obiektu (przewracają się razem) */
  parts: PropRef[];
  /** kolizja – wyłączana po przewróceniu */
  collider: Collider;
  /** plama światła latarni (gaśnie po przewróceniu) */
  pool?: PropRef;
}

export interface MapRect {
  x: number;
  z: number;
  w: number;
  d: number;
  rot: number;
  color: string;
}

export interface MapLabel {
  x: number;
  z: number;
  text: string;
  size: number;
}

/** dane do rysowania mapy (generowane razem ze światem) */
export class MapData {
  ground: MapRect[] = [];
  buildings: MapRect[] = [];
  water: MapRect[] = [];
  labels: MapLabel[] = [];
}

/** kontekst budowy jednego fragmentu świata (bloku) */
export interface ParkingBay {
  x: number;
  z: number;
  yaw: number;
  /** punkt na alejce między rzędami (parkowanie równoległe) */
  aisle?: boolean;
}

export interface Ctx {
  g: Geo;
  glow: Geo;
  /** nawierzchnie z fakturą (osobne materiały, UV z położenia w świecie) */
  asphalt: Geo;
  paving: Geo;
  grass: Geo;
  /** okna zapalane wieczorem */
  lit: Geo;
  /** szyby samochodów (odbijają otoczenie) */
  glass: Geo;
  props: PropField;
  breakables: Breakable[];
  rng: RNG;
  phys: Physics;
  signs: SignReq[];
  map: MapData;
  /** geometria świateł drogowych (materiały zmieniane w czasie) */
  tlNS: Geo;
  tlEW: Geo;
  /** miejsca monet */
  coins: { x: number; z: number; v: number }[];
  /** wolne miejsca parkingowe (yaw = w stronę alejki) i środki alejek – ćwiczenia parkowania */
  bays: ParkingBay[];
  /** rejestruje powierzchnię do stania w układzie świata (ustawiane przez buildBuilding) */
  surf?: (lx: number, lz: number, w: number, d: number, top: number) => void;
  /** wysokość malowanej podłogi (tylko dla linii GPS) */
  routeFloor?: (lx: number, lz: number, w: number, d: number, top: number) => void;
}

export const Y_WALK = 0.12;
/** wysokość krawężnika: chodnik przy jezdni jest wyższy od asfaltu (0,05) o 15 cm */
export const Y_CURB = 0.2;
