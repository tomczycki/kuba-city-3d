/** Testy automatycznego doboru grafiki i pór dnia (czysta logika, bez przeglądarki). */
import { AutoQuality, initialLevel, profileFor } from '../src/core/quality';
import { createLook, dayLook, phaseOf } from '../src/world/daynight';
import { CYCLE, DAY_START, FIXED_DAY } from '../src/config/time';

let fails = 0;
const ok = (c: boolean, m: string) => {
  if (!c) {
    fails++;
    console.log('FAIL', m);
  }
};
/** podaje klatki o danym czasie przez `sec` sekund, zwraca liczbę zmian */
function run(a: AutoQuality, ms: number, sec: number): number {
  let changes = 0;
  for (let t = 0; t < sec * 1000; t += ms) if (a.sample(ms)) changes++;
  return changes;
}

ok(initialLevel({ mobile: false, cores: 8, memory: 8 }) === 'high', 'komputer → wysoka');
ok(initialLevel({ mobile: true, cores: 8, memory: 6 }) === 'medium', 'telefon → średnia');
ok(initialLevel({ mobile: true, cores: 4, memory: 3 }) === 'low', 'słaby telefon → niska');
{
  // bardzo wolne urządzenie: najpierw rozdzielczość, potem poziom, na końcu niska i spokój
  const a = new AutoQuality('high', 2);
  run(a, 80, 120);
  ok(a.level === 'low' && Math.abs(a.scale - profileFor('low', 2).minScale) < 0.01, `wolne urządzenie kończy na niskiej (${a.level}, ${a.scale})`);
  ok(run(a, 80, 60) === 0, 'na dnie nic już nie przeskakuje');
  // potem chwilowo szybko: nie wraca do poziomu, który był za wolny
  run(a, 12, 120);
  ok(a.level === 'low', `bez powrotu do wyższego poziomu w tej sesji (${a.level})`);
}
{
  // urządzenie w sam raz: nic się nie zmienia
  const a = new AutoQuality('medium', 2);
  ok(run(a, 26, 120) === 0 && a.level === 'medium', 'stabilne ~38 FPS: bez zmian');
}
{
  // szybkie urządzenie startujące ze średniej powoli idzie w górę, najwyżej o poziom na raz
  const a = new AutoQuality('medium', 2);
  const changes = run(a, 12, 120);
  ok(a.level === 'high' && changes <= 8, `szybkie urządzenie dochodzi do wysokiej bez szarpania (${a.level}, zmian ${changes})`);
  ok(run(a, 12, 60) === 0, 'po dojściu do maksimum bez zmian');
}
{
  // pojedyncze długie klatki (np. przełączenie karty) nie obniżają jakości
  const a = new AutoQuality('high', 1);
  for (let i = 0; i < 40; i++) a.sample(1000);
  run(a, 16, 10);
  ok(a.level === 'high', 'zacięcia > 250 ms są pomijane');
}

// pory dnia
ok(phaseOf(DAY_START).id !== 'noc' && phaseOf(FIXED_DAY).id === 'dzien', 'start i stała pora to dzień');
{
  const look = createLook();
  dayLook(FIXED_DAY, look);
  ok(look.night === 0, 'stały dzień: bez świateł nocnych');
  const ids = new Set<string>();
  let maxStep = 0,
    prev = dayLook(0, createLook()).night,
    minExposure = 9;
  for (let t = 0; t <= CYCLE; t += 5) {
    dayLook(t % CYCLE, look);
    ids.add(phaseOf(t % CYCLE).id);
    maxStep = Math.max(maxStep, Math.abs(look.night - prev));
    prev = look.night;
    minExposure = Math.min(minExposure, look.exposure);
  }
  ok(ids.size === 5, `pięć pór dnia w cyklu (${[...ids].join(', ')})`);
  ok(maxStep < 0.1, `przejścia są płynne (największy skok ${maxStep.toFixed(3)} na 5 s)`);
  ok(minExposure >= 1, `noc nie jest przyciemniana (ekspozycja ≥ 1: ${minExposure.toFixed(2)})`);
}

console.log(fails ? `grafika: ${fails} błędów` : 'grafika: OK');
if (fails) process.exit(1);
