// Licznik FPS (ustawienie + overlay) i trzy poziomy grafiki. Mierzy średni czas klatki i liczbę wywołań rysowania.
// UWAGA: w headless Chromium renderuje CPU (SwiftShader) – liczby służą tylko do porównania poziomów między sobą,
// NIE oddają wydajności na prawdziwej karcie graficznej / telefonie.
import { T, begin, launch, until } from './lib.mjs';

export const name = 'grafika: licznik FPS, poziomy jakości, pora dnia';

export async function run() {
  const t = new T(name);
  const { browser, page, errs } = await launch({ w: 640, h: 400 });
  await begin(page);
  const G = (f, a) => page.evaluate(f, a);
  // licznik FPS: domyślnie wyłączony, włączany w ustawieniach, zapamiętywany w zapisie
  const hidden0 = await G(() => document.getElementById('fps').classList.contains('hidden'));
  t.ok(hidden0, 'licznik FPS domyślnie ukryty');
  await G(() => { window.__game.game.settings.toggle(true); });
  await page.click('input[data-tog="showFps"]');
  await G(() => window.__game.game.settings.toggle(false));
  const shown = await until(page, () => /FPS/.test(document.getElementById('fps').textContent) && !document.getElementById('fps').classList.contains('hidden'), null, { timeout: 15000, step: 300 });
  t.ok(shown, 'po włączeniu w ustawieniach licznik pokazuje FPS i czas klatki', await G(() => document.getElementById('fps').textContent));
  t.ok(await G(() => window.__game.game.save.data.settings.showFps === true), 'ustawienie showFps zapisane');
  // poziomy grafiki: pomiar ~120 klatek na każdym
  const out = {};
  for (const q of ['high', 'medium', 'low']) {
    out[q] = await G(async (q) => {
      const g = window.__game.game;
      g.applyGraphics(q);
      g.debug.tp(0, -50, 0);
      await new Promise((r) => setTimeout(r, 600));
      const sc = g.scene;
      const inst = { frames: 0, ms: 0 };
      const t0 = performance.now();
      let n = 0;
      await new Promise((res) => {
        const o = g.engine.onEndFrameObservable.add(() => { if (++n >= 60) { g.engine.onEndFrameObservable.remove(o); res(); } });
      });
      const ms = (performance.now() - t0) / n;
      return { ms: +ms.toFixed(1), scale: g.engine.getHardwareScalingLevel(), active: sc.getActiveMeshes().length, bloom: g.pipe.bloomEnabled, fxaa: g.pipe.fxaaEnabled, shadows: g.sky.sun.shadowEnabled, shadowSize: g.sky.shadows.getShadowMap().getSize().width };
    }, q);
    console.log(`    ${q}: ${JSON.stringify(out[q])}`);
  }
  t.ok(out.low.ms < out.high.ms, 'niska jest szybsza niż wysoka (czas klatki, emulowany GPU)', { low: out.low.ms, medium: out.medium.ms, high: out.high.ms });
  t.ok(out.medium.ms <= out.high.ms * 1.05, 'średnia nie jest wolniejsza od wysokiej', { medium: out.medium.ms, high: out.high.ms });
  t.ok(out.low.shadows === false && out.low.bloom === false && out.low.fxaa === false, 'niska: bez cieni, bloomu i FXAA', out.low);
  t.ok(out.high.bloom && out.high.shadows && out.high.shadowSize === 2048, 'wysoka: bloom + cienie 2048', out.high);
  t.ok(out.medium.shadowSize === 1024, 'średnia: cienie 1024', out.medium);
  // cztery ustawienia grafiki i przełącznik pory dnia w ustawieniach
  await G(() => window.__game.game.settings.toggle(true));
  const ui = await G(() => ({ gfx: document.querySelectorAll('[data-gfx]').length, cycle: document.querySelectorAll('[data-cycle]').length }));
  t.ok(ui.gfx === 4 && ui.cycle === 2, 'ustawienia: 4 poziomy grafiki i przełącznik pory dnia', ui);
  await page.click('[data-gfx="auto"]');
  t.ok(await G(() => window.__game.game.save.data.settings.graphics === 'auto' && ['low', 'medium', 'high'].includes(window.__game.game.quality)), 'tryb automatyczny wybiera konkretny poziom');
  await G(() => window.__game.game.settings.toggle(false));
  // noc: świecą okna i latarnie; „zawsze dzień” je wyłącza
  const light = () => G(async () => {
    await new Promise((r) => setTimeout(r, 500));
    const m = window.__game.game.mats;
    return { night: +m.night.toFixed(2), window: +m.windowLit.emissiveColor.r.toFixed(2), pool: +m.lampPool.alpha.toFixed(2) };
  });
  await G(() => { const g = window.__game.game; g.save.data.settings.dayCycle = 'auto'; g.dayTime = 1500; });
  const night = await light();
  t.ok(night.night > 0.9 && night.window > 0.9 && night.pool > 0.4, 'noc: okna i latarnie świecą', night);
  await G(() => (window.__game.game.save.data.settings.dayCycle = 'day'));
  const day = await light();
  t.ok(day.night === 0 && day.pool === 0, '„zawsze dzień”: bez nocnych świateł', day);
  // pora dnia płynie i jest zapisywana
  await G(() => { const g = window.__game.game; g.save.data.settings.dayCycle = 'auto'; g.dayTime = 700; });
  await page.waitForTimeout(1500);
  const saved = await G(() => { const g = window.__game.game; g.persist(true); return { now: g.dayTime, saved: g.save.data.timeOfDay }; });
  t.ok(saved.now > 700 && Math.abs(saved.saved - saved.now) <= 1, 'pora dnia płynie i trafia do zapisu', saved);

  await browser.close();
  t.ok(errs.length === 0, 'brak błędów konsoli', errs.slice(0, 3));
  return t;
}
