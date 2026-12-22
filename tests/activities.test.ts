/** Testy logiki zadań w mieście i wyzwań dnia (czysta logika, bez przeglądarki). */
import { checkDay, DAILY_BONUS, DAILY_POOLS, dailyDef, newDay, trackDaily } from '../src/core/daily';
import { collectSet, crossingAt, headingDir, heatOf, itemName, itemTask, parcelQuestion, parkedOk, taxiQuestion, type Bay } from '../src/activities/logic';
import { PLACES } from '../src/config/places';
import { makeRng } from '../src/core/rng';

let fails = 0;
const ok = (c: boolean, m: string) => {
  if (!c) {
    fails++;
    console.log('FAIL', m);
  }
};

// --- parkowanie
{
  const bay: Bay = { x: 10, z: 20, yaw: Math.PI };
  ok(parkedOk({ x: 10, z: 20, yaw: Math.PI }, bay, 'any') === null, 'idealnie');
  ok(parkedOk({ x: 10.4, z: 20.9, yaw: 0.05 }, bay, 'any') === null, 'w tolerancji, przodem lub tyłem');
  ok(parkedOk({ x: 11, z: 20, yaw: Math.PI }, bay, 'any') === 'pos', 'za bardzo w bok');
  ok(parkedOk({ x: 10, z: 22, yaw: Math.PI }, bay, 'any') === 'pos', 'wystaje');
  ok(parkedOk({ x: 10, z: 20, yaw: Math.PI + 0.45 }, bay, 'any') === 'angle', 'krzywo');
  // „front”: wjechał przodem, więc przód w głąb miejsca (przeciwnie do bay.yaw)
  ok(parkedOk({ x: 10, z: 20, yaw: 0 }, bay, 'front') === null, 'przodem');
  ok(parkedOk({ x: 10, z: 20, yaw: Math.PI }, bay, 'front') === 'dir', 'front, a stoi tyłem');
  ok(parkedOk({ x: 10, z: 20, yaw: Math.PI }, bay, 'back') === null, 'tyłem');
  ok(parkedOk({ x: 10, z: 20, yaw: 0 }, bay, 'back') === 'dir', 'back, a stoi przodem');
}

// --- termometr skarbów: rosnąco przy zbliżaniu
{
  let prev = -1;
  for (const d of [200, 90, 45, 20, 5]) {
    const h = heatOf(d).level;
    ok(h > prev, `cieplej przy ${d} m`);
    prev = h;
  }
}

// --- skrzyżowania i kierunki
ok(crossingAt(0, 0)?.i === 2 && crossingAt(101, -99)?.j === 1, 'punkt na skrzyżowaniu');
ok(crossingAt(0, 20) === null, 'środek odcinka to nie skrzyżowanie');
ok(headingDir(0) === 0 && headingDir(Math.PI / 2) === 1 && headingDir(Math.PI) === 2 && headingDir(-Math.PI / 2) === 3 && headingDir(-3.1) === 2, 'kierunek z kąta');

// --- zbieranie słówek
{
  const rng = makeRng(5);
  for (let i = 0; i < 40; i++) {
    const { items, order } = collectSet(rng);
    ok(items.length === 12, '12 rzeczy');
    ok(new Set(items.map((it) => itemName(it, 'en'))).size === 12, 'bez dwóch takich samych');
    ok(order.length === 5 && new Set(order).size === 5 && order.every((o) => o >= 0 && o < 12), '5 poleceń');
    for (const level of [0, 1, 2, 3]) {
      for (const lang of ['en', 'es'] as const) {
        const it = items[order[0]];
        const t = itemTask(rng, it, lang, level);
        ok(t.text.length > 5 && t.pl.length > 5, `polecenie ${lang} ${level}: ${t.text}`);
        // polecenie musi jednoznacznie wskazywać rzecz: albo nazwa, albo „owoc w kolorze” tylko jeden taki w zestawie
        if (/fruit|fruta/.test(t.text)) ok(items.filter((x) => x.thing.fruit && x.thing.color === it.thing.color).length === 1, `zagadka o owocu jednoznaczna: ${t.text}`);
        else ok(t.text.toLowerCase().includes(itemName(it, lang).toLowerCase()), `nazwa w poleceniu: ${t.text}`);
      }
    }
  }
  const banana = { thing: collectSet(rng).items.find((i) => i.thing.fruit)!.thing };
  ok(itemName(banana, 'es').startsWith('la ') || itemName(banana, 'es').startsWith('el '), 'rodzajnik');
}

// --- pytania: taksówka i paczki
{
  const rng = makeRng(9);
  for (let i = 0; i < 60; i++) {
    const dest = PLACES[i % PLACES.length];
    for (const lang of ['en', 'es'] as const) {
      const q = taxiQuestion(rng, dest, lang, i % 4);
      ok(q.options.length === 4 && new Set(q.options).size === 4, '4 różne odpowiedzi');
      ok(q.options[q.answer] === `${dest.icon} ${dest.pl}`, 'dobra odpowiedź to cel');
      ok(!!q.speak?.text && !/\bA el\b| a el /.test(q.speak.text), `poprawny hiszpański: ${q.speak?.text}`);
    }
    const p = parcelQuestion(rng, i % 4, 3);
    const kg = (p.big.match(/\d+/g) ?? []).map(Number);
    ok(p.options[p.answer] === `${kg.reduce((a, b) => a + b, 0)} kg`, `suma paczek ${p.big}`);
    ok(new Set(p.options).size === p.options.length && p.options.length === 4, 'odpowiedzi bez powtórek');
  }
}

// --- wyzwania dnia
{
  const a = newDay('2026-12-22');
  const b = newDay('2026-12-22');
  ok(JSON.stringify(a) === JSON.stringify(b), 'ten sam dzień – ten sam zestaw');
  let differ = 0;
  for (let d = 1; d <= 28; d++) if (JSON.stringify(newDay(`2027-01-${String(d).padStart(2, '0')}`).items) !== JSON.stringify(a.items)) differ++;
  ok(differ > 14, `zestawy się zmieniają (${differ}/28)`);
  ok(checkDay(a, '2026-12-22') === a, 'dzisiejszy stan zostaje');
  ok(checkDay(a, '2026-12-23').date === '2026-12-23', 'nowy dzień – nowy zestaw bez kar');
  ok(checkDay({ date: '2026-12-22', items: [], bonus: false }, '2026-12-22').items.length === 3, 'uszkodzony stan naprawiony');
  ok(checkDay(undefined, '2026-12-22').items.length === 3, 'brak stanu');

  // ukończenie wszystkich trzech: nagrody raz, komplet raz
  const s = newDay('2026-12-22');
  let rewards = 0,
    bonus = 0;
  for (let i = 0; i < 3; i++) {
    const d = dailyDef(i, s.items[i]);
    const kind = d.kind === 'activities' ? 'taxi' : d.kind;
    for (let k = 0; k < d.goal + 5; k++)
      for (const r of trackDaily(s, kind, 1)) {
        rewards++;
        if (r.all) bonus++;
      }
  }
  ok(rewards === 3 && bonus === 1 && s.bonus, `3 nagrody i 1 komplet (${rewards}, ${bonus})`);
  ok(trackDaily(s, 'coins', 100).length === 0, 'po ukończeniu nic więcej');
  ok(DAILY_BONUS > 0 && DAILY_POOLS.every((p) => p.every((d) => d.goal > 0 && d.coins > 0)), 'definicje sensowne');
}

if (fails) {
  console.log(`${fails} błędów`);
  process.exit(1);
}
console.log('zadania i wyzwania: OK');
