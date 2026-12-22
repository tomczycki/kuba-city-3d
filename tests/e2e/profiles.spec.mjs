// Profile Kuba / Tata / Gość: migracja starego zapisu, osobne postępy, PIN, eksport, import, kopie, druga karta.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { T, begin, launch, SHOTS, until, URL_BASE } from './lib.mjs';

export const name = 'profile: migracja, PIN, eksport/import, kopie, dwie karty';

const KEY = (id) => `kubacity3d.profile.${id}.v2`;
const legacy = { v: 1, money: 777, unlockedCars: ['mini'], currentCar: 'mini', xp: 120, settings: { sound: false, music: false, gpsVoice: false } };

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({
    init: `if (!localStorage.getItem('e2e-seed')) { localStorage.setItem('kubacity3d.save.v1', ${JSON.stringify(JSON.stringify(legacy))}); localStorage.setItem('e2e-seed', '1'); }`,
  });
  page.on('dialog', (d) => d.accept());
  const G = (f, a) => page.evaluate(f, a);
  const ready = () => page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  /** klik, który przeładowuje grę */
  const reloadAfter = async (fn) => {
    await Promise.all([page.waitForEvent('load', { timeout: 60000 }), fn()]);
    await ready();
  };
  const stored = (id) => G((k) => localStorage.getItem(k), KEY(id));
  const data = async (id) => JSON.parse((await stored(id)) ?? 'null');
  const openSettings = async () => {
    await G(() => window.__game.game.setPaused(true));
    await page.click('#pSettings');
  };
  const closeToStart = async () => {
    await G(() => document.getElementById('settingsClose').click());
    await reloadAfter(() => page.click('#pExit'));
  };

  // --- stary zapis trafia do Kuby, oryginał zostaje
  const k = await data('kuba');
  t.ok(k?.v === 2 && k.money === 777 && k.xp === 120 && k.settings.gpsVoice === true && k.settings.sound === false, 'migracja starego zapisu do profilu Kuby', k && { v: k.v, money: k.money, voice: k.settings.gpsVoice });
  t.ok(await G(() => JSON.parse(localStorage.getItem('kubacity3d.save.v1')).v === 1), 'oryginalny zapis v1 nienaruszony');
  t.ok(await G(() => document.querySelectorAll('#profiles .prof').length === 3 && document.querySelector('[data-prof="kuba"]').classList.contains('on')), 'ekran startowy: trzy profile, wybrany Kuba');
  await page.screenshot({ path: join(SHOTS, 'profile_start.png') });

  // --- Tata ma osobne, puste postępy; Kuba bez zmian
  const kubaBefore = await stored('kuba');
  await reloadAfter(() => page.click('[data-prof="tata"]'));
  t.ok(await G(() => window.__game.game.save.profile === 'tata' && window.__game.game.save.data.money === 0), 'profil Taty: nowa gra');
  await begin(page);
  await G(() => { const s = window.__game.game.save; s.data.money = 50; s.save(); });
  t.ok((await data('tata')).money === 50 && (await stored('kuba')) === kubaBefore, 'zapis Taty nie zmienia zapisu Kuby');

  // --- PIN: ustawienie, „Zapisz i wyjdź”, zły i dobry PIN
  await openSettings();
  await page.click('[data-act="pin"]');
  for (const d of '1234') await page.click(`#pinDialog [data-k="${d}"]`);
  await page.waitForTimeout(400);
  for (const d of '1234') await page.click(`#pinDialog [data-k="${d}"]`);
  t.ok(await until(page, () => !!JSON.parse(localStorage.getItem('kubacity3d.profiles.v1')).pins.tata, null, { timeout: 8000, step: 100 }), 'PIN Taty ustawiony');
  t.ok(await G(() => !localStorage.getItem('kubacity3d.profiles.v1').includes('1234')), 'PIN nie jest zapisany otwartym tekstem');
  await closeToStart();
  t.ok(await G(() => window.__game.game.save.profile === 'tata' && window.__game.game.save.data.money === 50), '„Zapisz i wyjdź”: wraca ekran startowy z postępami Taty');
  await page.click('#btnContinue');
  for (const d of '0000') await page.click(`#pinDialog [data-k="${d}"]`);
  t.ok(await until(page, () => document.querySelector('#pinDialog .pin-err') && window.__game.game.state === 'menu', null, { timeout: 8000, step: 100 }), 'zły PIN: komunikat, gra nie rusza');
  for (const d of '1234') await page.keyboard.press(d);
  t.ok(await until(page, () => window.__game.game.state === 'play', null, { timeout: 8000, step: 100 }), 'dobry PIN (z klawiatury): gra rusza');

  // --- eksport do pliku
  await openSettings();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="export"]')]);
  const file = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  t.ok(file.format === 'kubacity3d-zapis' && file.profile === 'tata' && file.data.money === 50, 'eksport: plik z zapisem Taty', { name: dl.suggestedFilename(), money: file.data.money });
  await closeToStart();

  // --- import do profilu Gościa (z potwierdzeniem); poprzedni zapis w kopii
  await reloadAfter(() => page.click('[data-prof="gosc"]'));
  await begin(page);
  await openSettings();
  file.data.money = 1234;
  const imp = join(SHOTS, 'import.json');
  writeFileSync(imp, JSON.stringify(file));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act="import"]')]);
  await reloadAfter(() => chooser.setFiles(imp));
  t.ok((await data('gosc')).money === 1234 && !!(await G((k) => localStorage.getItem(k), `${KEY('gosc')}.przed-importem`)), 'import: Gość ma wczytany zapis, stary w kopii');

  // --- „Nowa gra” Kuby: kopia, brak ponownej migracji, przywrócenie
  await reloadAfter(() => page.click('[data-prof="kuba"]'));
  await reloadAfter(() => page.click('#btnNew'));
  t.ok((await data('kuba')).money === 0, '„Nowa gra”: czysty zapis (stary zapis v1 nie wraca)');
  await begin(page);
  await openSettings();
  await page.screenshot({ path: join(SHOTS, 'profile_kopie.png') });
  await reloadAfter(() => page.click('[data-restore="nowa-gra"]'));
  t.ok((await data('kuba')).money === 777, 'przywrócenie kopii sprzed „Nowej gry”');

  // --- uszkodzony zapis → kopia
  await G((k) => localStorage.setItem(k, '{zepsute'), KEY('kuba'));
  await reloadAfter(() => page.reload());
  t.ok(await G(() => window.__game.game.save.restoredFromBackup && window.__game.game.save.data.money === 777), 'uszkodzony zapis: wczytana kopia');

  // --- druga karta z tym samym profilem nie nadpisuje nowszych danych
  await begin(page);
  const page2 = await page.context().newPage();
  await page2.goto(URL_BASE, { waitUntil: 'load' });
  await page2.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  await page2.evaluate(() => { window.__game.begin(); const s = window.__game.game.save; s.data.money = 999; s.save(); });
  await page.waitForTimeout(600);
  const stale = await G(() => { const s = window.__game.game.save; s.data.money = 1; return { frozen: s.frozen, saved: s.save() }; });
  await page.close({ runBeforeUnload: true });
  await page2.waitForTimeout(600);
  const after = await page2.evaluate((k) => JSON.parse(localStorage.getItem(k)).money, KEY('kuba'));
  t.ok(stale.frozen && stale.saved === false && after === 999, 'stara karta nie nadpisuje nowszego zapisu', { stale, after });

  await browser.close();
  t.ok(errs.length === 0, 'brak błędów konsoli', errs.slice(0, 3));
  return t;
}
