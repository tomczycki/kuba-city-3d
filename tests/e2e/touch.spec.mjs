// Dotyk (emulowany telefon): gałka, skok, gaz + kierownica jednocześnie (dwa palce),
// obrót kamery palcem, mapa i wybór misji, brak przewijania strony.
import { T, begin, launch, until } from './lib.mjs';

export const name = 'dotyk: gałka, przyciski, multi-touch, kamera, mapa';

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({ w: 390, h: 844, touch: true });
  await begin(page);
  const G = (f, a) => page.evaluate(f, a);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, points = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const center = async (sel) => {
    const b = await page.locator(sel).boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };

  const st = await G(() => ({ touch: document.body.classList.contains('touch'), mode: document.getElementById('touch').dataset.mode, hidden: document.getElementById('touch').classList.contains('hidden') }));
  t.ok(st.touch && st.mode === 'foot' && !st.hidden, 'dotyk wykryty, przyciski piesze', st);

  // gałka do przodu – postać idzie przed siebie (względem kamery)
  const joy = await center('#joyBase');
  const p0 = await G(() => ({ x: window.__game.game.player.x, z: window.__game.game.player.z, yaw: window.__game.game.player.yaw }));
  await touch('touchStart', [{ ...joy, id: 1 }]);
  await touch('touchMove', [{ x: joy.x, y: joy.y - 70, id: 1 }]);
  await until(page, (p) => Math.hypot(window.__game.game.player.x - p.x, window.__game.game.player.z - p.z) > 1.2, p0, { timeout: 30000 });
  const p1 = await G(() => ({ x: window.__game.game.player.x, z: window.__game.game.player.z, yaw: window.__game.game.player.yaw }));
  await touch('touchEnd');
  const fwd = (p1.x - p0.x) * Math.sin(p0.yaw) + (p1.z - p0.z) * Math.cos(p0.yaw);
  t.ok(fwd > 1, 'gałka w górę: ruch do przodu', { fwd: +fwd.toFixed(2) });
  t.ok(await G(() => !window.__game.game.input.stick.active), 'po puszczeniu gałka wraca');

  // skok
  const jump = await center('#tJump');
  await touch('touchStart', [{ ...jump, id: 2 }]);
  await touch('touchEnd');
  t.ok(await until(page, () => window.__game.game.player.airborne, null, { timeout: 8000, step: 50 }), 'przycisk skoku');

  // obrót kamery przeciągnięciem po mieście (prawa górna część ekranu)
  const h0 = await G(() => window.__game.game.rig.heading);
  await touch('touchStart', [{ x: 250, y: 330, id: 3 }]);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [{ x: 250 - i * 20, y: 330, id: 3 }]);
  await page.waitForTimeout(400);
  const h1 = await G(() => window.__game.game.rig.heading);
  await touch('touchEnd');
  t.ok(Math.abs(Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0))) > 0.25, 'przeciągnięcie obraca kamerę', { h0: +h0.toFixed(2), h1: +h1.toFixed(2) });

  // w aucie: gaz i skręt jednocześnie
  await G(() => { const g = window.__game.game; g.debug.enter(0); g.debug.tp(2.5, -60, 0); g.rig.snap(2.5, -60, 0); });
  await page.waitForTimeout(800);
  t.ok(await G(() => document.getElementById('touch').dataset.mode === 'car'), 'w aucie przyciski samochodowe');
  const gas = await center('#tGas');
  const right = await center('#tRight');
  const yaw0 = await G(() => window.__game.game.inCar.yaw);
  await touch('touchStart', [{ ...gas, id: 4 }]);
  await touch('touchStart', [{ ...gas, id: 4 }, { ...right, id: 5 }]);
  const moved = await until(page, (y) => window.__game.game.inCar.speed > 2 && Math.abs(window.__game.game.inCar.yaw - y) > 0.15, yaw0, { timeout: 30000, step: 200 });
  t.ok(moved, 'dwa palce naraz: gaz + skręt', await G(() => ({ v: +window.__game.game.inCar.speed.toFixed(1), yaw: +window.__game.game.inCar.yaw.toFixed(2) })));
  await touch('touchEnd');
  await page.waitForTimeout(300);
  t.ok(await G(() => !window.__game.game.input.isDown('w') && !window.__game.game.input.isDown('d')), 'po puszczeniu przyciski zwolnione');

  // trzymany gaz nie „martwieje”, gdy startuje wyścig
  await touch('touchStart', [{ ...gas, id: 6 }]);
  await page.waitForTimeout(200);
  const kept = await G(() => { const g = window.__game.game; g.race.begin(window.__game.races[0]); const down = g.input.isDown('w'); g.race.cancel(); return down; });
  await touch('touchEnd');
  t.ok(kept, 'trzymany gaz działa po starcie wyścigu');

  // pieszo: lewa część podpowiedzi nie może być zasłonięta przez joystick
  await G(() => window.__game.game.exitCar());
  await page.waitForTimeout(1500);
  const promptHit = await G(() => {
    const el = document.getElementById('prompt');
    el.textContent = 'porozmawiaj z Panią Liczbą';
    el.classList.remove('hidden');
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + 8, r.top + r.height / 2);
    return { left: Math.round(r.left), id: hit?.id || hit?.parentElement?.id || hit?.className };
  });
  t.ok(promptHit.id === 'prompt', 'dotknięcie lewej części podpowiedzi trafia w podpowiedź', promptHit);

  await G(() => window.__game.game.debug.enter(0));
  await page.waitForTimeout(800);

  // mapa i misja dotykiem
  await G(() => { const c = window.__game.game.inCar; c.teleport(2.5, -60, 0); });
  await page.tap('#bMap');
  await page.waitForTimeout(600);
  t.ok(await G(() => document.getElementById('touch').classList.contains('hidden')), 'na mapie przyciski jazdy ukryte');
  await page.tap('.m-item[data-m="english"]');
  const nav = await G(() => ({ map: document.getElementById('mapOverlay').classList.contains('hidden'), id: window.__game.game.nav.target?.id }));
  t.ok(nav.map && nav.id === 'mission:english', 'dotknięcie misji: GPS i zamknięcie mapy', nav);
  t.ok(await G(() => document.scrollingElement.scrollTop === 0 && window.visualViewport.scale === 1), 'strona nie przewija się ani nie powiększa');

  await browser.close();
  t.ok(errs.length === 0, 'brak błędów konsoli', errs.slice(0, 3));
  return t;
}
