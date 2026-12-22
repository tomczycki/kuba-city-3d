// Pomiary wydajności i zrzuty ekranu w 5 rozdzielczościach (do porównań „przed / po”).
// UWAGA: headless Chromium renderuje tu programowo (SwiftShader). Czasy klatek służą WYŁĄCZNIE do porównania
// dwóch wersji gry na tej samej maszynie – nie mówią, ile FPS będzie na prawdziwym telefonie.
// Liczba wywołań rysowania i trójkątów jest niezależna od sprzętu.
//
// Użycie: node tools/bench.mjs [--dist dist] [--out bench-out] [--port 4300] [--only 390x844] [--no-shots]
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { loadPlaywright, ROOT, VITE } from '../tests/e2e/lib.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : def;
};
const DIST = resolve(arg('dist', join(ROOT, 'dist')));
const OUT = resolve(arg('out', join(ROOT, 'bench-out')));
const PORT = Number(arg('port', 4300));
const ONLY = arg('only', '');
const SHOTS = !process.argv.includes('--no-shots');
mkdirSync(OUT, { recursive: true });

export const VIEWPORTS = [
  { name: '1920x1080', w: 1920, h: 1080, dsf: 1, mobile: false, label: 'komputer' },
  { name: '1366x768', w: 1366, h: 768, dsf: 1, mobile: false, label: 'laptop' },
  { name: '390x844', w: 390, h: 844, dsf: 2, mobile: true, label: 'telefon pionowo' },
  { name: '844x390', w: 844, h: 390, dsf: 2, mobile: true, label: 'telefon poziomo' },
  { name: '1024x768', w: 1024, h: 768, dsf: 1, mobile: true, label: 'tablet' },
];

/** liczniki wywołań WebGL (instalowane przed uruchomieniem gry) */
const GL_HOOK = () => {
  const st = { calls: 0, tris: 0 };
  window.__gl = st;
  for (const P of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype]) {
    if (!P) continue;
    const wrap = (name, countArg, instArg) => {
      const orig = P[name];
      if (!orig) return;
      P[name] = function (...a) {
        st.calls++;
        if (a[0] === 4) st.tris += (a[countArg] / 3) * (instArg === null ? 1 : a[instArg]);
        return orig.apply(this, a);
      };
    };
    wrap('drawElements', 1, null);
    wrap('drawArrays', 2, null);
    wrap('drawElementsInstanced', 1, 4);
    wrap('drawArraysInstanced', 2, 3);
  }
};

function bundleSizes(dist) {
  const out = {};
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(js|css|html)$/.test(f)) {
        const buf = readFileSync(p);
        const key = f.replace(/-[A-Za-z0-9_-]{8}\./, '.');
        out[key] = { raw: buf.length, gzip: gzipSync(buf).length };
      }
    }
  };
  walk(dist);
  const total = Object.values(out).reduce((s, v) => ({ raw: s.raw + v.raw, gzip: s.gzip + v.gzip }), { raw: 0, gzip: 0 });
  return { files: out, total };
}

async function startPreview() {
  const p = spawn(process.execPath, [VITE, 'preview', '--outDir', DIST, '--port', String(PORT), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { cwd: ROOT, stdio: 'ignore' });
  process.once('exit', () => p.kill());
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/`)).ok) return p;
    } catch {
      /* czekamy */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  p.kill();
  throw new Error('Serwer podglądu nie wystartował');
}

/** średnie z N klatek */
async function measure(page, frames = 40) {
  return page.evaluate(async (frames) => {
    const g = window.__game.game;
    const eng = g.engine;
    let n = 0,
      js = 0,
      begin = 0,
      t0 = 0,
      c0 = 0,
      tr0 = 0;
    await new Promise((res) => {
      const a = eng.onBeginFrameObservable.add(() => (begin = performance.now()));
      const b = eng.onEndFrameObservable.add(() => {
        if (n === 0) {
          t0 = performance.now();
          c0 = window.__gl.calls;
          tr0 = window.__gl.tris;
        } else js += performance.now() - begin;
        if (++n > frames) {
          eng.onBeginFrameObservable.remove(a);
          eng.onEndFrameObservable.remove(b);
          res();
        }
      });
    });
    const sc = g.scene;
    return {
      frameMs: +((performance.now() - t0) / frames).toFixed(1),
      jsMs: +(js / frames).toFixed(1),
      drawCalls: Math.round((window.__gl.calls - c0) / frames),
      triangles: Math.round((window.__gl.tris - tr0) / frames),
      activeMeshes: sc.getActiveMeshes().length,
      meshes: sc.meshes.length,
      vertices: sc.getTotalVertices(),
      materials: sc.materials.length,
      textures: sc.textures.length,
      heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
      scaling: eng.getHardwareScalingLevel(),
    };
  }, frames);
}

async function run() {
  const { chromium } = loadPlaywright();
  const server = await startPreview();
  const report = { dist: DIST, date: new Date().toISOString(), bundle: bundleSizes(DIST), views: {} };
  try {
    for (const v of VIEWPORTS) {
      if (ONLY && !ONLY.split(',').includes(v.name)) continue;
      const browser = await chromium.launch({
        args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--enable-precise-memory-info', '--autoplay-policy=no-user-gesture-required'],
      });
      const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: v.dsf, isMobile: v.mobile, hasTouch: v.mobile, locale: 'pl-PL' });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      await page.addInitScript(GL_HOOK);
      const shot = async (name) => SHOTS && page.screenshot({ path: join(OUT, `${v.name}_${name}.png`), timeout: 180000 });
      const settle = (ms = 2500) => page.waitForTimeout(ms);
      const res = {};
      const t0 = Date.now();
      await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 180000 });
      res.loadMs = Date.now() - t0;
      await settle(1500);
      await shot('1_start');
      await page.evaluate(() => {
        window.__game.begin();
        window.__game.game.save.data.settings.graphics = 'high';
        window.__game.game.applyGraphics('high');
      });
      await settle();
      await shot('2_pieszo');
      res.foot = await measure(page);
      await page.evaluate(() => window.__game.game.debug.enter(0));
      await settle(3000);
      await shot('3_auto');
      res.car = await measure(page);
      // mapa i wybór szkoły hiszpańskiego (tak jak dotknięcie na liście misji)
      await page.evaluate(() => window.__game.game.toggleMap(true));
      await settle(1500);
      await shot('4_mapa');
      await page.click('.m-item[data-m="spanish"]');
      await settle(2500);
      await shot('5_mapa_wybor');
      await page.evaluate(() => {
        const g = window.__game.game;
        if (g.mapOpen) g.toggleMap(false);
        if (!g.nav.active) g.startNav(g.missionTarget(g.npcs.list.find((n) => n.def.id === 'spanish').def));
      });
      await settle(3000);
      await shot('6_gps_start');
      res.gps = await measure(page);
      // na drodze (40 m dalej trasą) i przed pierwszym skrętem
      const place = (s) =>
        page.evaluate((s) => {
          const g = window.__game.game;
          const r = g.nav.route;
          if (!r) return false;
          const turn = (r.turns.find((t) => t.s >= 55) ?? r.turns[0])?.s ?? r.total / 2;
          const at = r.at(s === 'turn' ? Math.max(0, turn - 24) : s);
          const yaw = Math.atan2(at.dx, at.dz);
          g.inCar.teleport(at.x, at.z, yaw);
          g.rig.snap(at.x, at.z, yaw);
          return true;
        }, s);
      await place(45);
      await settle(3000);
      await shot('7_gps_droga');
      await place('turn');
      await settle(3000);
      await shot('8_gps_skret');
      res.gpsRoad = await measure(page);
      // widok z góry na pierwszy skręt (czy trasę widać na jezdni)
      await page.evaluate(() => {
        const g = window.__game.game;
        const r = g.nav.route;
        const s = (r.turns.find((t) => t.s >= 55) ?? r.turns[0])?.s ?? r.total / 2;
        const at = r.at(s);
        const p = g.rig.camera.position.clone();
        p.set(at.x + 6, 34, at.z - 20);
        const t = p.clone();
        t.set(at.x, 0, at.z);
        g.freeCam = { p, t };
      });
      await settle(2000);
      await shot('9_gps_zgory');
      await page.evaluate(() => (window.__game.game.freeCam = null));
      res.errors = errors.slice(0, 5);
      report.views[v.name] = res;
      console.log(v.name, JSON.stringify(res));
      await browser.close();
    }
  } finally {
    server.kill();
  }
  writeFileSync(join(OUT, 'metrics.json'), JSON.stringify(report, null, 2));
  console.log('bundle', JSON.stringify(report.bundle.total));
}

await run();
