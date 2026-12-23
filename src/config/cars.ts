/**
 * Konfiguracja samochodów. Aby dodać nowy: dopisz obiekt tutaj
 * (garaż, zapis, sterowanie i model 3D pobiorą dane automatycznie).
 */
export interface CarDef {
  id: string;
  name: string;
  price: number; // 0 = odblokowany od początku
  /** wymagany poziom gracza (⭐ na ekranie) – same monety nie wystarczą na najlepsze auta */
  level?: number;
  body: string; // kolor karoserii
  accent: string; // pasy / dach
  style: 'hatch' | 'sedan' | 'sport' | 'suv' | 'van';
  /** wysokie auto: nie da się wskoczyć na dach */
  tall?: boolean;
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
  { id: 'racer', name: 'Speedy Racer', price: 500, level: 5, body: '#118ab2', accent: '#ffd166', style: 'sport', length: 4.3, width: 2.0, maxSpeed: 42, accel: 14, brake: 26, steer: 0.5, grip: 7, response: 9, drift: 1.4, roll: 0.6, spring: 170, engine: 66, desc: 'Sportowy bolid – najszybszy w mieście!', plate: 'SPEED 3' },
  { id: 'offroad', name: 'Terenówka Tygrys', price: 1000, level: 7, body: '#2a9d8f', accent: '#f4a261', style: 'suv', tall: true, length: 4.2, width: 2.05, maxSpeed: 30, accel: 11, brake: 23, steer: 0.56, grip: 10, response: 8, drift: 2.8, roll: 1.1, spring: 65, engine: 42, desc: 'Wysoka terenówka – świetnie trzyma się drogi.', plate: 'TYGRYS 4' },
  { id: 'icevan', name: 'Lodowóz Bingo', price: 2000, level: 10, body: '#fff0f5', accent: '#ff70a6', style: 'van', tall: true, length: 4.8, width: 2.1, maxSpeed: 27, accel: 8, brake: 20, steer: 0.55, grip: 9, response: 6.5, drift: 2.6, roll: 1.3, spring: 75, engine: 38, desc: 'Auto z lodami i wielkim rożkiem na dachu!', plate: 'LODY 5' },
];

export const getCar = (id: string): CarDef => CARS.find((c) => c.id === id) ?? CARS[0];
