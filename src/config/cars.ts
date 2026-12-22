/**
 * Konfiguracja samochodów. Aby dodać nowy: dopisz obiekt tutaj
 * (garaż, zapis, sterowanie i model 3D pobiorą dane automatycznie).
 */
export interface CarDef {
  id: string;
  name: string;
  price: number; // 0 = odblokowany od początku
  body: string; // kolor karoserii
  accent: string; // pasy / dach
  style: 'hatch' | 'sedan' | 'sport';
  length: number;
  width: number;
  maxSpeed: number; // m/s
  accel: number; // m/s²
  brake: number;
  steer: number; // maks. kąt skrętu kół (rad)
  grip: number; // przyczepność boczna
  /** jak szybko koła reagują na skręt (większe = zwinniej) */
  response: number;
  /** przyczepność boczna przy hamulcu ręcznym (mniejsze = dłuższy poślizg) */
  drift: number;
  /** przechyły nadwozia (1 = typowe) */
  roll: number;
  /** sztywność zawieszenia */
  spring: number;
  /** wysokość dźwięku silnika (Hz na biegu jałowym) */
  engine: number;
  desc: string;
  /** domyślna tablica rejestracyjna */
  plate: string;
}

export const CARS: CarDef[] = [
  { id: 'mini', name: 'Kuba Mini', price: 0, body: '#ffd23f', accent: '#ff7b00', style: 'hatch', length: 3.6, width: 1.8, maxSpeed: 24, accel: 9, brake: 20, steer: 0.62, grip: 9, response: 10, drift: 2.2, roll: 1.25, spring: 120, engine: 58, desc: 'Mały, zwinny i bardzo łatwy w prowadzeniu.', plate: 'KUBA 1' },
  { id: 'cruiser', name: 'City Cruiser', price: 120, body: '#ef476f', accent: '#ffffff', style: 'sedan', length: 4.4, width: 1.9, maxSpeed: 32, accel: 10, brake: 22, steer: 0.55, grip: 8, response: 7.5, drift: 1.9, roll: 1, spring: 90, engine: 46, desc: 'Wygodny sedan – szybszy i stabilny.', plate: 'CITY 2' },
  { id: 'racer', name: 'Speedy Racer', price: 300, body: '#118ab2', accent: '#ffd166', style: 'sport', length: 4.3, width: 2.0, maxSpeed: 42, accel: 14, brake: 26, steer: 0.5, grip: 7, response: 9, drift: 1.4, roll: 0.6, spring: 170, engine: 66, desc: 'Sportowy bolid – najszybszy w mieście!', plate: 'SPEED 3' },
];

export const getCar = (id: string): CarDef => CARS.find((c) => c.id === id) ?? CARS[0];
