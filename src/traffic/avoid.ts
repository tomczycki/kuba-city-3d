/**
 * Omijanie aut przez ludzi (piesi i nauczyciele): odskok w bok przed nadjeżdżającym autem
 * i twarda gwarancja, że postać nigdy nie znajdzie się w obrysie samochodu. Czysta logika.
 */
export interface Vehicle {
  x: number;
  z: number;
  yaw: number;
  /** m/s, ze znakiem (ujemna = cofanie) */
  speed: number;
  halfL: number;
  halfW: number;
}

/** kierunek odskoku (jednostkowy), gdy auto za chwilę będzie w tym miejscu; `look` – ile sekund jazdy przewidujemy */
export function threat(px: number, pz: number, v: Vehicle, look = 1.1): { x: number; z: number } | null {
  if (Math.abs(v.speed) < 0.6) return null;
  const dx = px - v.x,
    dz = pz - v.z;
  if (dx * dx + dz * dz > 400) return null;
  const fx = Math.sin(v.yaw),
    fz = Math.cos(v.yaw);
  const sign = v.speed >= 0 ? 1 : -1;
  const along = (dx * fx + dz * fz) * sign;
  const lat = dx * fz - dz * fx; // + = po prawej stronie auta
  const reach = v.halfL + Math.abs(v.speed) * look + 0.8;
  if (along < -v.halfL || along > reach || Math.abs(lat) > v.halfW + 0.9) return null;
  const side = lat >= 0 ? 1 : -1;
  return { x: fz * side, z: -fx * side };
}

/** jeśli punkt jest w obrysie auta (z marginesem) – zwraca najbliższe miejsce poza nim */
export function pushOut(px: number, pz: number, v: Vehicle, margin = 0.4): { x: number; z: number } | null {
  const dx = px - v.x,
    dz = pz - v.z;
  const fx = Math.sin(v.yaw),
    fz = Math.cos(v.yaw);
  let along = dx * fx + dz * fz;
  let lat = dx * fz - dz * fx;
  const L = v.halfL + margin,
    W = v.halfW + margin;
  if (Math.abs(along) >= L || Math.abs(lat) >= W) return null;
  // wyjście najkrótszą drogą: w bok albo w przód/tył
  if (W - Math.abs(lat) <= L - Math.abs(along)) lat = (lat >= 0 ? 1 : -1) * W;
  else along = (along >= 0 ? 1 : -1) * L;
  return { x: v.x + fx * along + fz * lat, z: v.z + fz * along - fx * lat };
}

/** odsunięcie od miejsca, w którym ktoś zwykle stoi (nauczyciel przed budynkiem) */
export interface Dodge {
  ox: number;
  oz: number;
}

/**
 * Jeden krok uskakiwania i wracania: osoba z miejsca (bx,bz) odskakuje przed autami, a gdy jest
 * bezpiecznie, wraca. Zwraca nowe położenie i czy właśnie ucieka.
 */
export function dodgeStep(d: Dodge, bx: number, bz: number, vehicles: (Vehicle & { ai?: boolean })[], dt: number): { x: number; z: number; hopping: boolean } {
  let fx = 0,
    fz = 0;
  for (const v of vehicles) {
    // auta z ruchu i tak hamują przed ludźmi – odskok tylko, gdy są naprawdę blisko
    const f = threat(bx + d.ox, bz + d.oz, v, v.ai ? 0.35 : 1.1);
    if (f) {
      fx += f.x;
      fz += f.z;
    }
  }
  const fl = Math.hypot(fx, fz);
  if (fl > 0) {
    d.ox += (fx / fl) * 4.5 * dt;
    d.oz += (fz / fl) * 4.5 * dt;
    const o = Math.hypot(d.ox, d.oz);
    if (o > 2.6) {
      d.ox *= 2.6 / o;
      d.oz *= 2.6 / o;
    }
  } else {
    const o = Math.hypot(d.ox, d.oz);
    const k = o > 0 ? Math.max(0, o - 0.9 * dt) / o : 0;
    d.ox *= k;
    d.oz *= k;
  }
  let x = bx + d.ox,
    z = bz + d.oz;
  let hopping = fl > 0;
  // twarda gwarancja: nigdy w obrysie auta
  for (const v of vehicles) {
    const out = pushOut(x, z, v);
    if (out) {
      x = out.x;
      z = out.z;
      d.ox = x - bx;
      d.oz = z - bz;
      hopping = true;
    }
  }
  return { x, z, hopping };
}
