/** Testy logiki GPS: pas ruchu, siatka przejezdności, planer, prowadzenie. */
import { Navigation, turnPhrase, type NavTarget } from '../src/nav/navigation';
import { NavGrid, isAsphalt } from '../src/nav/navGrid';
import { planRoute, type Route } from '../src/nav/planner';
import { lanePath, roadPath, snapToRoad } from '../src/nav/roadGraph';
import type { Obstacle } from '../src/physics/physics';

let fails = 0;
const ok = (c: boolean, m: string) => {
  if (!c) {
    fails++;
    console.log('FAIL', m);
  }
};
const box = (cx: number, cz: number, w: number, d: number, h = 6): Obstacle => ({ cx, cz, hx: w / 2, hz: d / 2, c: 1, s: 0, h });

/** czy linia trasy wchodzi w bryłę przeszkody (z niewielkim luzem) */
function crosses(route: Route, obs: Obstacle[], tol = 0.05): boolean {
  for (let s = 0; s <= route.total; s += 0.25) {
    const p = route.at(s);
    for (const o of obs) {
      const dx = p.x - o.cx,
        dz = p.z - o.cz;
      const lx = o.c * dx - o.s * dz,
        lz = o.s * dx + o.c * dz;
      if (Math.abs(lx) < o.hx - tol && Math.abs(lz) < o.hz - tol) return true;
    }
  }
  return false;
}

// --- rzut na ulicę i prawy pas
ok(snapToRoad(3, 40).p.x === 0, 'snap do ulicy x=0');
{
  const north = lanePath(roadPath({ x: 0, z: 10 }, { x: 0, z: 80 }, 0), 2.5);
  ok(north.pts.every((p) => Math.abs(p.x - 2.5) < 0.01), 'jazda na północ po prawym (wschodnim) pasie');
  const east = lanePath(roadPath({ x: 10, z: 0 }, { x: 80, z: 0 }, Math.PI / 2), 2.5);
  ok(east.pts.every((p) => Math.abs(p.z + 2.5) < 0.01), 'jazda na wschód po prawym (południowym) pasie');
  // na skrzyżowaniu (0,0): z południa w prawo (na wschód) i w lewo (na zachód)
  const right = lanePath(roadPath({ x: 0, z: -60 }, { x: 60, z: 0 }, 0), 2.5);
  ok(right.corners.length === 1 && right.corners[0].dir === 'right', 'skręt w prawo wykryty');
  const left = lanePath(roadPath({ x: 0, z: -60 }, { x: -60, z: 0 }, 0), 2.5);
  ok(left.corners.length === 1 && left.corners[0].dir === 'left', 'skręt w lewo wykryty');
  ok(right.pts.every((p) => p.x > -0.1 && p.z < 0.1), 'skręt w prawo nie zjeżdża na lewy pas');
}

// --- skręt ok. 50 m przed autem też musi być zapowiedziany (dawniej bywał gubiony)
{
  const grid = new NavGrid([]);
  const missing: number[] = [];
  for (let z = -64; z <= -36; z += 0.5) {
    const r = planRoute(grid, { x: -2.5, z, yaw: Math.PI }, { x: 60, z: -100 }, 'car');
    if (r.turns[0]?.dir !== 'left') missing.push(z);
  }
  ok(missing.length === 0, `pierwszy skręt wykryty z każdej odległości (brak dla z=${missing.join(', ')})`);
}

// --- siatka: obejście budynku
{
  const obs = [box(40, 40, 20, 30)];
  const grid = new NavGrid(obs);
  const p = grid.findPath({ x: 20, z: 40 }, { x: 60, z: 40 }, 'foot')!;
  ok(!!p, 'ścieżka wokół budynku istnieje');
  const r = planRoute(grid, { x: 20, z: 40, yaw: 0 }, { x: 60, z: 40 }, 'foot');
  ok(!crosses(r, obs), 'trasa piesza nie przechodzi przez budynek');
  ok(r.total < 90, `obejście jest krótkie (${r.total.toFixed(1)} m)`);
}
{
  // „garaż” otwarty tylko z jednej strony (północ); auto w środku, cel na południe
  const obs = [box(-150, -150 - 9, 30, 1), box(-165, -150, 1, 19), box(-135, -150, 1, 19)];
  const grid = new NavGrid(obs);
  const r = planRoute(grid, { x: -150, z: -150, yaw: 0 }, { x: -150, z: -190 }, 'car');
  ok(!crosses(r, obs), 'wyjazd z garażu przez otwarty bok, nie przez ściany');
  ok(r.pts.some((p) => p.z > -140), 'trasa najpierw wyjeżdża na północ z garażu');
}
{
  // start na placu w głębi bloku, bez przeszkód: wyjazd na ulicę bez „pętli” i bez zawracania
  const grid = new NavGrid([]);
  const r = planRoute(grid, { x: -79.5, z: -120.5, yaw: 0 }, { x: -85.6, z: 106.4, kind: 'mission' }, 'car');
  let back = 0,
    prevZ = r.at(0).z;
  for (let s = 0.5; s < 45; s += 0.5) {
    const z = r.at(s).z;
    if (z < prevZ - 0.2) back++;
    prevZ = z;
  }
  ok(back === 0, `wyjazd na północ nie cofa się (${back})`);
  ok(r.turns.length >= 2 && r.turns[0].dir === 'left', 'najpierw w lewo na ulicę: ' + r.turns.map((t) => t.dir).join(','));
  ok(r.walkS < r.total - 2, 'cel przy drzwiach: końcówka pieszo');
  ok(isAsphalt(r.at(r.walkS).x, r.at(r.walkS).z), 'parkujemy na asfalcie');
}
{
  // cel tuż obok auta, ale poza jezdnią – od razu „zaparkuj i dojdź”
  const grid = new NavGrid([]);
  const nav = new Navigation(grid);
  const said: string[] = [];
  nav.onSay = (t) => said.push(t);
  nav.setTarget({ x: 20, z: 6.4, label: 'Szkoła', icon: 'S', kind: 'mission' }, { x: 2.5, z: 2.5, yaw: 0, speed: 0, inCar: true });
  ok(nav.phase === 'park' && said[0].includes('zaparkuj'), 'blisko celu: ' + said[0]);
}
{
  // cel w głębi bloku: dojazd autem, a ostatni odcinek pieszo
  const grid = new NavGrid([]);
  const r = planRoute(grid, { x: 2.5, z: -60, yaw: 0 }, { x: 40, z: 130 }, 'car');
  ok(r.walkS < r.total - 5, 'jest odcinek pieszy');
  const park = r.at(r.walkS);
  ok(snapToRoad(park.x, park.z).dist < 4, 'parking leży na jezdni');
  ok(r.turns.some((t) => t.dir === 'right'), 'po drodze skręt w prawo');
}
{
  // obejście w trybie pieszym korzysta z chodnika i przejścia, nie biegnie środkiem jezdni
  const grid = new NavGrid([]);
  const r = planRoute(grid, { x: 6.5, z: 30, yaw: 0 }, { x: 6.5, z: 90 }, 'foot');
  let road = 0;
  for (let s = 0; s < r.total; s += 1) {
    const p = r.at(s);
    if (Math.abs(p.x) < 4.5 && Math.abs(p.z % 100) > 9) road++;
  }
  ok(road < 4, `pieszy trzyma się chodnika (metry na jezdni: ${road})`);
}

// --- prowadzenie
{
  const grid = new NavGrid([]);
  const nav = new Navigation(grid);
  const said: string[] = [];
  let arrived = false;
  nav.onSay = (t) => said.push(t);
  nav.onArrive = () => (arrived = true);
  const target: NavTarget = { x: 60, z: 2.5, label: 'Test', icon: 'T', kind: 'custom', say: 'test' };
  const pos = { x: 2.5, z: -60, yaw: 0, speed: 0, inCar: true };
  nav.setTarget(target, pos);
  ok(said[0] === 'Prowadzę do celu: test. Za 60 metrów skręć w prawo.', 'powitanie z pierwszym skrętem: ' + said[0]);
  // jedziemy dokładnie po trasie
  let last = null;
  for (let i = 0; i < 2000 && !arrived; i++) {
    const s = Math.min(nav.route!.total, nav.s + 0.5);
    const p = nav.route!.at(s);
    last = nav.update(1 / 30, { x: p.x, z: p.z, yaw: Math.atan2(p.dx, p.dz), speed: 10, inCar: true });
  }
  ok(arrived, 'dojazd do celu');
  ok(said.some((t) => /Za \d+0 metrów skręć w prawo/.test(t)), 'zapowiedź skrętu z odległością: ' + said.join(' | '));
  ok(said.filter((t) => t.includes('skręć w prawo')).length === 1, 'zapowiedź tylko raz');
  ok(said.includes('Skręć w prawo.'), 'komunikat „teraz”');
  ok(said.includes('Jesteś na miejscu!'), 'komunikat o dojeździe');
  ok(nav.rerouteCount === 0, 'bez przeliczania na poprawnej trasie');
  void last;
}
{
  const grid = new NavGrid([]);
  const nav = new Navigation(grid);
  const said: string[] = [];
  nav.onSay = (t) => said.push(t);
  nav.setTarget({ x: 60, z: 2.5, label: 'Test', icon: 'T', kind: 'custom' }, { x: 2.5, z: -60, yaw: 0, speed: 0, inCar: true });
  // jedziemy w złą stronę (na południe) po naszym pasie
  let info = null;
  for (let i = 0; i < 60; i++) info = nav.update(1 / 30, { x: 2.5, z: -60 - i * 0.2, yaw: Math.PI, speed: 6, inCar: true });
  ok(!!info && info.wrongWay, 'wykryta jazda w złą stronę');
  ok(said.includes('Zawróć.'), 'głos: zawróć');
}
{
  const grid = new NavGrid([]);
  const nav = new Navigation(grid);
  const said: string[] = [];
  nav.onSay = (t) => said.push(t);
  nav.setTarget({ x: 60, z: 2.5, label: 'Test', icon: 'T', kind: 'custom' }, { x: 2.5, z: -60, yaw: 0, speed: 0, inCar: true });
  // przejeżdżamy skrzyżowanie prosto zamiast skręcić w prawo
  let z = -60;
  for (let i = 0; i < 300; i++) {
    z += 0.3;
    nav.update(1 / 30, { x: 2.5, z, yaw: 0, speed: 9, inCar: true });
  }
  ok(nav.rerouteCount >= 1, 'przeliczenie po pominiętym skręcie');
  ok(said.includes('Przeliczam trasę.'), 'głos: przeliczam trasę');
  ok(nav.route!.project(2.5, z).dist < 6, 'nowa trasa zaczyna się tu, gdzie jesteśmy');
}
{
  // przejechany ostatni skręt przed szkołą: przeliczenie, a nie „zaparkuj”
  const grid = new NavGrid([]);
  const nav = new Navigation(grid);
  const said: string[] = [];
  nav.onSay = (t) => said.push(t);
  nav.setTarget({ x: -85.6, z: 106.4, label: 'Szkoła', icon: 'S', kind: 'mission' }, { x: -97.5, z: -60, yaw: 0, speed: 0, inCar: true });
  let z = -60;
  for (let i = 0; i < 1200 && nav.rerouteCount === 0 && nav.target; i++) {
    z += 0.3;
    nav.update(1 / 30, { x: -97.5, z, yaw: 0, speed: 9, inCar: true });
  }
  ok(nav.rerouteCount >= 1, `przeliczenie po przejechaniu skrętu przy celu (z=${z.toFixed(0)}, faza ${nav.phase})`);
  ok(!said.some((t) => t.includes('Zaparkuj')), 'bez fałszywego „zaparkuj”: ' + said.join(' | '));
}
{
  // wysiadka: trasa piesza od auta
  const grid = new NavGrid([]);
  const nav = new Navigation(grid);
  nav.setTarget({ x: 30, z: 60, label: 'Szkoła', icon: 'S', kind: 'mission' }, { x: 2.5, z: -60, yaw: 0, speed: 0, inCar: true });
  ok(nav.route!.walkS < nav.route!.total, 'w aucie: końcówka piesza');
  nav.update(1 / 30, { x: 2.5, z: 58, yaw: 0, speed: 0, inCar: true });
  ok(nav.phase === 'park', `przy parkingu: „zaparkuj” (faza ${nav.phase})`);
  nav.update(1 / 30, { x: 4.5, z: 58, yaw: 0, speed: 0, inCar: false });
  ok(nav.phase === 'walk' && nav.route!.mode === 'foot', 'po wyjściu: trasa piesza');
}

ok(turnPhrase('left', 47, false) === 'Za 50 metrów skręć w lewo.', 'fraza 50 m');
ok(turnPhrase('uturn', 4, true) === 'Zawróć.', 'fraza zawróć');

console.log(fails ? `nav: ${fails} błędów` : 'nav: OK');
if (fails) process.exit(1);
