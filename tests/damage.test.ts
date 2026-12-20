import { ContactTracker, impactPoints, perfFor, type ImpactResult } from '../src/entities/carDamage';

let fails = 0;
const ok = (c: boolean, m: string) => {
  if (!c) {
    fails++;
    console.log('FAIL', m);
  }
};

// zakresy punktów odpowiadają kategoriom z opisu
const range = (lo: number, hi: number, zone: 'front' | 'rear' | 'left' | 'right' = 'front') => {
  let mn = 99,
    mx = -1;
  for (let dv = lo; dv <= hi; dv += 0.05) {
    const r = impactPoints(dv, zone);
    if (r) {
      mn = Math.min(mn, r.points);
      mx = Math.max(mx, r.points);
    }
  }
  return [mn, mx];
};
const sev = (dv: number) => impactPoints(dv, 'front')?.severity;
ok(sev(2) === 'scratch' && sev(4) === 'light' && sev(8) === 'medium' && sev(15) === 'strong', 'kategorie');
for (const zone of ['front', 'left', 'rear'] as const) {
  const all: ImpactResult[] = [];
  for (let dv = 0; dv < 40; dv += 0.05) {
    const r = impactPoints(dv, zone);
    if (r) all.push(r);
  }
  for (const r of all) {
    const lim = { scratch: [0, 2], light: [3, 7], medium: [8, 15], strong: [16, 30] }[r.severity];
    ok(r.points >= lim[0] && r.points <= lim[1], `${zone} ${r.severity} ${r.points} poza zakresem`);
  }
}
void range;
ok(impactPoints(0.8, 'front') === null, 'parkowanie bez szkód');
ok(impactPoints(5, 'front')!.points > impactPoints(5, 'rear')!.points, 'przód boli bardziej niż tył');

// jedno zderzenie = jedno naliczenie, nawet przy długim ocieraniu
const t = new ContactTracker();
let total = 0;
let hits = 0;
const step = (dv: number) => {
  const r = t.update(1 / 60, dv, 'front');
  if (r) {
    total += r.points;
    hits++;
  }
};
for (let i = 0; i < 6; i++) step(0); // jazda
for (let i = 0; i < 30; i++) step(i < 3 ? 6 : 1.5); // uderzenie + przytarcie o ścianę (30 klatek)
for (let i = 0; i < 40; i++) step(0);
ok(hits === 1, `jedno uderzenie = jedno naliczenie (było ${hits})`);
ok(total >= 8 && total <= 15, `średnie uderzenie ${total}`);
// ciągłe lekkie ocieranie nie rozbija auta w nieskończoność
const t2 = new ContactTracker();
let h2 = 0;
for (let i = 0; i < 600; i++) if (t2.update(1 / 60, 0.9, 'left')) h2++;
ok(h2 === 0, 'poślizg < próg nie liczy się');
// wiele osobnych uderzeń = wiele naliczeń
let h3 = 0;
const t3 = new ContactTracker();
for (let k = 0; k < 3; k++) {
  for (let i = 0; i < 20; i++) if (t3.update(1 / 60, i < 2 ? 5 : 0, 'front')) h3++;
  for (let i = 0; i < 40; i++) t3.update(1 / 60, 0, 'front');
}
ok(h3 === 3, `3 osobne uderzenia (${h3})`);

// wpływ na jazdę
ok(perfFor(100).speed === 1 && perfFor(76).speed === 1, '100–76%');
ok(perfFor(75).speed < 1 && perfFor(51).speed > perfFor(50).speed, '75–51%');
ok(perfFor(50).speed < perfFor(51).speed && perfFor(26).speed > 0.5, '50–26%');
ok(perfFor(25).label === 'Tryb awaryjny' && perfFor(1).label === 'Tryb awaryjny', '25–1% awaryjny');
ok(perfFor(0).cap !== null, '0% – pełzanie do warsztatu');
console.log(fails ? `BŁĘDY: ${fails}` : 'OK – test uszkodzeń przeszedł');
process.exit(fails ? 1 : 0);
