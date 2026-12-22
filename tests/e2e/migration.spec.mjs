// Zapisy z wersji opublikowanej (przed 0.4): Kuba pod kubacity3d.save.v1, Tata z dopiskiem .dad, Gość .guest,
// przewrócone latarnie w polu fallenLamps, wybrany gracz w sessionStorage „kc.profile”. Po aktualizacji każdy
// ma swoje postępy, a to, co stara wersja dopisze później, nie ginie.
import { T, begin, launch, until } from './lib.mjs';

export const name = 'zapisy z wersji opublikowanej: Kuba, Tata, Gość i leżące latarnie';

const KEY = (id) => `kubacity3d.profile.${id}.v2`;
const OLD = { kuba: 'kubacity3d.save.v1', tata: 'kubacity3d.save.v1.dad', gosc: 'kubacity3d.save.v1.guest' };
const oldSave = (money, extra = {}) => ({ v: 1, money, unlockedCars: ['mini'], currentCar: 'mini', xp: 40, settings: { sound: false, graphics: 'medium', gpsVoice: false, gpsLights: false }, savedAt: 1700000000000, ...extra });

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({ w: 844, h: 390, touch: true });
  page.on('dialog', (d) => d.accept());
  const G = (f, a) => page.evaluate(f, a);
  const ready = () => page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  const reloadAfter = async (fn) => {
    await Promise.all([page.waitForEvent('load', { timeout: 60000 }), fn()]);
    await ready();
  };
  const reload = () => reloadAfter(() => G(() => location.reload()));
  const broken = () => G(() => window.__game.game.destruct.broken);

  // prawdziwe położenie latarni (w starym zapisie przesunięte o 0,4 m – dopasowanie po sąsiedztwie)
  const lamp = await G(() => {
    const b = window.__game.game.city.breakables.find((q) => q.kind === 'lamp' && Math.abs(q.x) < 120 && Math.abs(q.z) < 120);
    return { x: b.x, z: b.z };
  });
  const seed = {
    [OLD.kuba]: JSON.stringify(oldSave(111)),
    [OLD.tata]: JSON.stringify(oldSave(222, { fallenLamps: { [`${lamp.x + 0.4},${lamp.z}`]: 0.3 } })),
    [OLD.gosc]: JSON.stringify(oldSave(333)),
  };
  await G((s) => {
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    sessionStorage.setItem('kc.profile', 'Tata');
  }, seed);
  await reload();

  const data = (id) => G((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY(id));
  const [k, d, g] = [await data('kuba'), await data('tata'), await data('gosc')];
  t.ok(k?.money === 111 && d?.money === 222 && g?.money === 333, 'każdy profil dostał swój stary zapis', [k?.money, d?.money, g?.money]);
  t.ok(d?.settings.graphics === 'auto' && d.settings.sound === false, 'domyślna „średnia” z telefonu → automatyczna, wyciszenie zostaje', d?.settings.graphics);
  t.ok(d?.settings.gpsVoice === true && d.settings.gpsLights === true, 'linia GPS i głos włączone po przeniesieniu');
  t.ok(await G((s) => Object.entries(s).every(([key, v]) => localStorage.getItem(key) === v), seed), 'stare klucze nienaruszone (powrót do poprzedniej wersji działa)');

  t.ok(await G(() => window.__game.game.save.profile === 'tata' && document.querySelector('[data-prof="tata"]').classList.contains('on')), 'gracz wybrany w starej wersji jest nadal wybrany');
  await begin(page);
  t.ok(await G(() => window.__game.game.save.profile === 'tata' && window.__game.game.save.data.money === 222), 'Tata: gra rusza z jego pieniędzmi');
  t.ok((await broken()) === 1, 'latarnia przewrócona w starej wersji nadal leży');
  const yaw = await G(() => Object.values(window.__game.game.destruct.snapshot())[0]);
  t.ok(Math.abs(yaw - -0.3) < 0.01, 'leży w tę samą stronę co w starej wersji', yaw);
  await G(() => window.__game.game.setPaused(true));
  await page.click('#pSave');
  await reload();
  await begin(page);
  t.ok((await broken()) === 1, 'po zapisie i odświeżeniu nadal leży');

  await G(() => window.__game.game.setPaused(true));
  await page.click('#pCity');
  t.ok((await broken()) === 0, '„Napraw miasto” stawia latarnię');
  const saved = await until(page, (key) => Object.keys(JSON.parse(localStorage.getItem(key)).fallen).length === 0, KEY('tata'), { timeout: 30000, step: 500 });
  t.ok(saved, 'naprawa zapisana w profilu');
  await reload();
  t.ok((await broken()) === 0, 'po odświeżeniu latarnia stoi');

  // --- stara wersja (otwarta karta albo powrót do niej) zapisuje jeszcze coś
  await G(([a, b]) => {
    localStorage.setItem(a.key, a.value);
    localStorage.setItem(b.key, b.value);
  }, [
    { key: OLD.gosc, value: JSON.stringify(oldSave(999, { savedAt: 1700000900000 })) },
    { key: OLD.tata, value: JSON.stringify(oldSave(555, { savedAt: 1700000900000 })) },
  ]);
  await reload();
  await begin(page);
  const tata = await G(() => ({ money: window.__game.game.save.data.money, copies: window.__game.game.save.backups().filter((b) => b.id.startsWith('stara-wersja')).map((b) => b.data.money), toast: document.getElementById('toasts').innerText }));
  t.ok(tata.money === 222 && tata.copies.join() === '555', 'grany już w 0.4 (Tata): postępy z 0.4 zostają, nowszy stary zapis jest w kopii', tata);
  t.ok(tata.toast.includes('starej wersji'), 'komunikat o kopii ze starej wersji');
  await G(() => window.__game.game.setPaused(true));
  await reloadAfter(() => page.click('#pExit'));
  await reloadAfter(() => page.click('[data-prof="gosc"]'));
  await begin(page);
  t.ok(await G(() => window.__game.game.save.data.money === 999), 'niegrany w 0.4 (Gość): przejmuje nowszy zapis ze starej wersji');

  t.ok(errs.length === 0, 'brak błędów w konsoli', errs.slice(0, 3));
  await browser.close();
  return t;
}
