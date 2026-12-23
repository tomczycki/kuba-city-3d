// Scenariusz Taty (bez teleportacji): profil → auto → mapa → szkoła hiszpańskiego → jazda po trasie
// z celowym złym skrętem → dojście pieszo → zadanie → zapis → odświeżenie → profil Kuby bez zmian.
// Bot prowadzi klawiszami, tak jak dziecko: w/s/a/d. Wolny (pełny przejazd), więc nie w domyślnym zestawie.
import { join } from 'node:path';
import { T, launch, SHOTS, until } from './lib.mjs';

export const name = 'scenariusz Taty: pełny przejazd z GPS, zapis i odczyt';
export const slow = true;

const KEY = (id) => `kubacity3d.profile.${id}.v2`;
const legacy = { v: 1, money: 111, unlockedCars: ['mini'], currentCar: 'mini', xp: 40, settings: { sound: false, music: false } };

/**
 * Prowadzi auto albo postać po trasie GPS. `wrong` = przy pierwszym skręcie jedzie prosto (ok. 45 m).
 * Kończy, gdy auto stanie przy miejscu parkowania (`parked`), nawigacja ogłosi cel (`arrived`)
 * albo coś się zatnie (`stuck`).
 */
export const follow = (page, wrong = false) =>
  page.evaluate(
    (wantWrong) =>
      new Promise((resolve) => {
        const g = window.__game.game;
        const down = g.input.down;
        const keys = ['w', 's', 'a', 'd'];
        const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
        const log = { frames: 0, stuck: 0, wrong: null, wrongWay: false };
        const reroutes0 = g.nav.rerouteCount;
        let detour = null,
          revUntil = 0,
          mark = null;
        const obs = g.engine.onBeginFrameObservable.add(() => {
          for (const k of keys) down.delete(k);
          const car = g.inCar;
          const me = car ?? g.player;
          const { x, z, yaw } = me;
          const speed = car ? car.speed : 0;
          const done = (why) => {
            g.engine.onBeginFrameObservable.remove(obs);
            for (const k of keys) down.delete(k);
            resolve({ why, ...log, x: +x.toFixed(1), z: +z.toFixed(1), reroutes: g.nav.rerouteCount - reroutes0 });
          };
          if (!g.nav.target) return done('arrived');
          if (g.dialog.open || g.paused) return;
          if (++log.frames > 30000) return done('limit');
          if (g.gpsPanel && document.getElementById('gpsTurn')?.textContent === 'Zawróć') log.wrongWay = true;
          const route = g.nav.route;
          if (car && route.walkS < Infinity && g.nav.phase === 'park') {
            const p = route.at(route.walkS);
            if (Math.hypot(p.x - x, p.z - z) < 7) {
              if (Math.abs(speed) < 0.8) return done('parked');
              down.add(speed > 0 ? 's' : 'w');
              return;
            }
          }
          const path = g.nav.remainingPath();
          if (!path || path.length < 2) return;
          // punkt celowania kawałek przed nami
          let rem = car ? Math.max(6, Math.abs(speed) * 0.7) : 1.8,
            tx = path[path.length - 1].x,
            tz = path[path.length - 1].z,
            bend = 0,
            run = 0,
            prev = null,
            found = false;
          for (let i = 1; i < path.length && run < 22; i++) {
            const a = path[i - 1],
              b = path[i];
            const len = Math.hypot(b.x - a.x, b.z - a.z);
            if (len < 0.01) continue;
            const dir = Math.atan2(b.x - a.x, b.z - a.z);
            if (prev !== null) bend += Math.abs(wrap(dir - prev));
            prev = dir;
            run += len;
            if (!found && rem <= len) {
              tx = a.x + ((b.x - a.x) * rem) / len;
              tz = a.z + ((b.z - a.z) * rem) / len;
              found = true;
            }
            rem -= len;
          }
          // celowy zły skręt: przed pierwszym zakrętem jedziemy dalej prosto
          if (wantWrong && car && !detour && g.nav.phase === 'drive' && speed > 3) {
            const t = route.nextTurn(g.nav.s);
            // prawdziwe skrzyżowanie, nie łuk przy wyjeździe z garażu (tam jazda prosto to ta sama ulica)
            if (t && t.dir !== 'uturn' && t.dist < 16 && t.dist > 6 && route.turns[t.index].s > 60) {
              const turn = route.turns[t.index];
              const ahead = { x: turn.x + Math.sin(turn.inYaw) * 45, z: turn.z + Math.cos(turn.inYaw) * 45 };
              if (Math.abs(ahead.x) <= 200 && Math.abs(ahead.z) <= 200) {
                const lane = route.at(turn.s - 15); // jedziemy dalej prosto tym samym pasem
                detour = { x: lane.x, z: lane.z, yaw: turn.inYaw, to: ahead };
                log.wrong = { at: [Math.round(x), Math.round(z)], expected: t.dir };
              }
            }
          }
          // trzymamy się pasa jak kierowca: odchylenie w bok od trasy koryguje cel (inaczej auto ociera o krawężnik)
          if (car && route) {
            const c = route.at(g.nav.s);
            const side = (x - c.x) * c.dz - (z - c.z) * c.dx;
            if (Math.abs(side) > 0.4 && Math.abs(side) < 6) {
              tx -= c.dz * side * 0.8;
              tz += c.dx * side * 0.8;
            }
          }
          let want = Math.atan2(tx - x, tz - z),
            vMax = car ? (bend > 0.6 ? 5 : g.nav.s < 25 ? 4 : 11) : 0;
          if (detour && !detour.over) {
            const along = (x - detour.x) * Math.sin(detour.yaw) + (z - detour.z) * Math.cos(detour.yaw) + 7;
            const to = (detour.to.x - detour.x) * Math.sin(detour.yaw) + (detour.to.z - detour.z) * Math.cos(detour.yaw);
            // koniec objazdu: po przeliczeniu trasy albo 45 m za skrzyżowaniem
            if (along - 7 > to - 6 || g.nav.rerouteCount > reroutes0) detour.over = true;
            else {
              want = Math.atan2(detour.x + Math.sin(detour.yaw) * along - x, detour.z + Math.cos(detour.yaw) * along - z);
              vMax = 8;
            }
          }
          const err = wrap(want - yaw);
          if (!car) {
            if (err > 0.12) down.add('d');
            else if (err < -0.12) down.add('a');
            if (Math.abs(err) < 0.9) down.add('w');
          } else if (log.frames < revUntil) {
            // cofanie: kierownica w przeciwną stronę, żeby obrócić przód ku trasie
            down.add('s');
            down.add(err > 0 ? 'a' : 'd');
          } else {
            if (Math.abs(err) > 2.1 && Math.abs(speed) < 1.5) revUntil = log.frames + 25;
            if (err > 0.08) down.add('d');
            else if (err < -0.08) down.add('a');
            const v = Math.abs(err) > 0.5 ? Math.min(vMax, 4.5) : vMax;
            if (speed < v - 0.4) down.add('w');
            else if (speed > v + 1.5) down.add('s');
          }
          // zacięcie (auto z ruchu, słupek): krótko cofamy
          if (!mark || log.frames - mark.f > 80) {
            if (mark && Math.hypot(x - mark.x, z - mark.z) < 0.7) {
              log.stuck++;
              // za drugim razem cofamy dłużej, żeby ominąć przeszkodę
              if (car) revUntil = log.frames + Math.min(30 * log.stuck, 90);
              if (log.stuck > 12) return done('stuck');
            }
            mark = { x, z, f: log.frames };
          }
        });
      }),
    wrong,
  );

/** ostatnie metry pieszo prosto do celu (nawigacja kończy się 4 m przed nim) */
const approach = (page, x, z, near) =>
  page.evaluate(
    ([x, z, near]) =>
      new Promise((resolve) => {
        const g = window.__game.game;
        const down = g.input.down;
        let n = 0;
        const obs = g.engine.onBeginFrameObservable.add(() => {
          for (const k of ['w', 'a', 'd']) down.delete(k);
          const p = g.player;
          const d = Math.hypot(x - p.x, z - p.z);
          if (d < near || ++n > 600) {
            g.engine.onBeginFrameObservable.remove(obs);
            return resolve(d);
          }
          const err = Math.atan2(Math.sin(Math.atan2(x - p.x, z - p.z) - p.yaw), Math.cos(Math.atan2(x - p.x, z - p.z) - p.yaw));
          if (err > 0.12) down.add('d');
          else if (err < -0.12) down.add('a');
          if (Math.abs(err) < 0.7) down.add('w');
        });
      }),
    [x, z, near],
  );

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({
    w: 844,
    h: 390,
    touch: true,
    init: `if (!localStorage.getItem('e2e-seed')) { localStorage.setItem('kubacity3d.save.v1', ${JSON.stringify(JSON.stringify(legacy))}); localStorage.setItem('e2e-seed', '1'); }`,
  });
  const G = (f, a) => page.evaluate(f, a);
  const ready = () => page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  const shot = (n) => page.screenshot({ path: join(SHOTS, `tata-${n}.png`) });
  const kubaBefore = await G((k) => localStorage.getItem(k), KEY('kuba'));

  // 1. profil Taty
  await Promise.all([page.waitForEvent('load', { timeout: 60000 }), page.click('[data-prof="tata"]')]);
  await ready();
  await shot('01-start');
  await page.click('#btnContinue');
  await page.waitForTimeout(1500);
  t.ok(await G(() => window.__game.game.save.profile === 'tata' && window.__game.game.state === 'play'), '1. profil Taty, gra ruszyła');

  // 2. do auta: podchodzimy (klawiatura) i wsiadamy
  const car = await G(() => {
    const g = window.__game.game;
    const c = g.cars.find((q) => q.def.id === 'mini');
    return { x: c.x, z: c.z };
  });
  await G((c) => window.__game.game.startNav({ x: c.x, z: c.z, label: 'Kuba Mini', icon: '🚗', kind: 'car', id: 'car:mini', say: 'auto' }), car);
  await follow(page);
  await approach(page, car.x, car.z, 2.8);
  await G(() => window.__game.game.nav.cancel());
  await page.keyboard.press('e');
  t.ok(await until(page, () => !!window.__game.game.inCar, null, { timeout: 15000 }), '2. Tata wsiadł do Kuba Mini');

  // 3–4. mapa i wybór szkoły hiszpańskiego
  await page.keyboard.press('m');
  await page.waitForTimeout(800);
  await shot('03-mapa');
  await page.click('#missionList .m-item[data-m="spanish"]');
  await page.waitForTimeout(1500);
  t.ok(await G(() => document.getElementById('mapOverlay').classList.contains('hidden') && window.__game.game.nav.target?.id === 'mission:spanish'), '3–4. po dotknięciu misji mapa się zamyka i GPS rusza');

  // 5. trasa widoczna na jezdni
  const route = await G(() => {
    const g = window.__game.game;
    return { walkS: g.nav.route.walkS, total: g.nav.route.total, ribbons: g.routeView.ribbons.filter((r) => r.mesh.isEnabled()).length, panel: !document.getElementById('gps').classList.contains('hidden') };
  });
  await shot('05-trasa');
  t.ok(route.ribbons > 0 && route.panel && route.total > 50, '5. wstęga na jezdni i panel GPS', route);

  // 6–8. jazda, celowy zły skręt i przeliczenie
  const drive = await follow(page, true);
  await shot('08-po-jezdzie');
  t.ok(drive.wrong && drive.reroutes >= 1, '6–8. zły skręt i przeliczona trasa', drive);
  t.ok(drive.why === 'parked', '9. autem na parking przy szkole (bez teleportacji)', drive);

  // 9. dojście pieszo pod szkołę
  await page.keyboard.press('e');
  await until(page, () => !window.__game.game.inCar && !window.__game.game.player.animating, null, { timeout: 15000 });
  await page.waitForTimeout(600);
  await shot('09-pieszo');
  const walk = await follow(page);
  t.ok(walk.why === 'arrived', '9. pieszo do szkoły hiszpańskiego', walk);

  // 10. zadanie u Señory Luny
  await until(page, () => !window.__game.game.dialog.open, null, { timeout: 5000 });
  const npc = await G(() => {
    const n = window.__game.game.npcs.list.find((q) => q.key === 'mission:spanish');
    return { x: n.x, z: n.z };
  });
  await approach(page, npc.x, npc.z, 2.2);
  await page.keyboard.press('e');
  await until(page, () => window.__game.game.dialog.open, null, { timeout: 10000 });
  await shot('10-zadanie');
  await page.click('#dgStart', { force: true });
  let asked = 0;
  for (; asked < 12; asked++) {
    await page.waitForTimeout(500);
    const q = await G(() => {
      const d = window.__game.game.dialog;
      const c = d.currentQ;
      if (!d.open || !c) return null;
      if (c.build) return { build: c.build.target.map((w) => c.build.words.indexOf(w)) };
      return document.querySelector('#dialogCard .opt') ? { answer: c.answer } : null;
    });
    if (!q) break;
    if (q.build) for (const i of q.build) await page.click(`#bdWords .chip[data-i="${i}"]`, { force: true });
    else await page.click(`#dialogCard .opt[data-i="${q.answer}"]`, { force: true });
    // po dobrej odpowiedzi lektor czyta wymowę; dziecko może od razu nacisnąć „Dalej”
    await page.click('#dgNext', { force: true, timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(600);
  }
  await shot('10-wynik');
  const result = await G(() => window.__game.game.save.data.missions.spanish);
  t.ok(asked >= 5 && result?.done === 1 && result.bestStars === 3, '10. zadanie rozwiązane, 3 gwiazdki', { asked, result });
  await G(() => window.__game.game.dialog.close());
  await page.waitForTimeout(800);
  if (await G(() => !document.getElementById('levelUp').classList.contains('hidden'))) await page.click('#luOk');

  // 11. zapis
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  await page.click('#pSave');
  await page.waitForTimeout(600);
  await shot('11-zapis');
  const saved = await G(() => {
    const g = window.__game.game;
    const d = g.save.data;
    return { money: d.money, xp: d.xp, x: Math.round(d.player.x), z: Math.round(d.player.z), stars: d.missions.spanish.bestStars };
  });
  t.ok(saved.money > 0 && saved.stars === 3, '11. zapisane', saved);

  // 12–13. odświeżenie i odtworzenie
  await page.reload();
  await ready();
  t.ok(await G(() => window.__game.game.save.profile === 'tata'), '12. po odświeżeniu nadal profil Taty');
  await page.click('#btnContinue');
  await page.waitForTimeout(2000);
  const back = await G(() => {
    const g = window.__game.game;
    const d = g.save.data;
    return { money: d.money, xp: d.xp, x: Math.round(g.player.x), z: Math.round(g.player.z), stars: d.missions.spanish?.bestStars };
  });
  await shot('13-wczytane');
  t.ok(back.money === saved.money && back.xp === saved.xp && back.stars === 3 && Math.hypot(back.x - saved.x, back.z - saved.z) < 4, '13. postępy i miejsce odtworzone', { saved, back });

  // 14. Kuba bez zmian
  t.ok((await G((k) => localStorage.getItem(k), KEY('kuba'))) === kubaBefore && JSON.parse(kubaBefore).money === 111, '14. zapis Kuby bez żadnej zmiany');
  t.ok(!errs.length, 'bez błędów strony', errs.slice(0, 3));
  await browser.close();
  return t;
}
