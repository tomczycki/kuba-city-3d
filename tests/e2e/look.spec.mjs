// Wygląd postaci (zapis osobno dla profilu) i kamera przy cofaniu.
import { T, begin, launch, until, SHOTS } from './lib.mjs';

export const name = 'wygląd postaci w profilu, kamera przy cofaniu';
export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch();
  const G = (f, a) => page.evaluate(f, a);
  await begin(page);

  // --- okno wyglądu: inna koszulka i bez czapki
  await page.keyboard.press('Escape');
  await page.click('#pLook');
  await page.click('button[data-part="shirt"][data-color="#1c7ed6"]');
  await page.click('button[data-part="cap"][data-color=""]');
  await page.screenshot({ path: `${SHOTS}/look.png` });
  await page.click('#lookDone');
  t.ok(await G(() => window.__game.game.save.data.look.shirt === '#1c7ed6' && window.__game.game.save.data.look.cap === ''), 'strój zmieniony');
  const saved = await until(page, () => JSON.parse(localStorage.getItem('kubacity3d.profile.kuba.v2') || '{}').look?.shirt === '#1c7ed6', null, { timeout: 20000, step: 500 });
  t.ok(saved, 'strój zapisany w profilu Kuby');
  t.ok(await G(() => !localStorage.getItem('kubacity3d.profile.tata.v2')), 'profil Taty bez zmian');

  await page.reload();
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  t.ok(await G(() => window.__game.game.save.data.look.shirt === '#1c7ed6' && window.__game.game.save.data.look.cap === ''), 'po odświeżeniu strój zostaje');
  await begin(page);

  // --- cofanie: kamera wędruje w górę
  await G(() => {
    window.__game.enter(0);
    window.__game.game.debug.tp(-97.5, -150, 0); // długa prosta, jedziemy na północ
  });
  await page.waitForTimeout(3000);
  const camY = () => G(() => window.__game.game.rig.camera.position.y);
  const before = await camY();
  await page.keyboard.down('s');
  const reversing = await until(page, () => window.__game.game.cars[0].speed < -2, null, { timeout: 60000, step: 200 });
  // kamera podnosi się płynnie, klatka po klatce – czekamy na efekt, nie na stały czas
  await until(page, (y) => window.__game.game.rig.camera.position.y - y > 1, before, { timeout: 20000, step: 200 });
  const after = await camY();
  await page.screenshot({ path: `${SHOTS}/camera_reverse.png` });
  await page.keyboard.up('s');
  t.ok(reversing, 'auto cofa');
  t.ok(after - before > 1, 'przy cofaniu kamera idzie w górę', { before: +before.toFixed(2), after: +after.toFixed(2) });

  t.ok(errs.length === 0, 'brak błędów w konsoli', errs);
  await browser.close();
  return t;
}
