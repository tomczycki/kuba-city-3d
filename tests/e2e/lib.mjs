// Wspólne narzędzia testów przeglądarkowych (Playwright, headless Chromium).
// Uruchamianie: `npm run test:e2e` (buduje grę, startuje vite preview i odpala wszystkie scenariusze).
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PORT = Number(process.env.E2E_PORT || 4173);
export const URL_BASE = `http://127.0.0.1:${PORT}/`;
export const SHOTS = join(ROOT, 'tests', 'e2e', '.shots');
mkdirSync(SHOTS, { recursive: true });

/** Playwright może być zainstalowany lokalnie albo globalnie – próbujemy obu miejsc. */
export function loadPlaywright() {
  const tries = [() => require('playwright'), () => require(join(execSync('npm root -g').toString().trim(), 'playwright'))];
  for (const t of tries) {
    try {
      return t();
    } catch {
      /* próbuj dalej */
    }
  }
  throw new Error('Brak Playwrighta: npm i -D playwright (albo zainstaluj globalnie)');
}

export async function startServer() {
  if (!existsSync(join(ROOT, 'dist', 'index.html'))) execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });
  const p = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(URL_BASE);
      if (r.ok) return p;
    } catch {
      /* serwer jeszcze wstaje */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  p.kill();
  throw new Error('Serwer podglądu nie wystartował');
}

/** Otwiera grę (małe okno = więcej klatek na sekundę w emulowanym GPU). */
export async function launch({ w = 640, h = 400, init } = {}) {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push('CONSOLE ' + m.text());
  });
  if (init) await page.addInitScript(init);
  await page.goto(URL_BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  return { browser, page, errs };
}

/** wchodzi do gry z czystym zapisem */
export async function begin(page) {
  await page.evaluate(() => window.__game.begin());
  await page.waitForTimeout(700);
}

/** prosty system asercji z raportem */
export class T {
  constructor(name) {
    this.name = name;
    this.results = [];
  }
  ok(cond, msg, info) {
    this.results.push({ ok: !!cond, msg, info });
    console.log(`${cond ? '  ✔' : '  ✘'} ${msg}${info !== undefined ? ' – ' + JSON.stringify(info) : ''}`);
  }
  get failed() {
    return this.results.filter((r) => !r.ok).length;
  }
}

/** czeka, aż warunek (liczony w stronie) stanie się prawdą */
export async function until(page, fn, arg, { timeout = 30000, step = 400 } = {}) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(fn, arg)) return true;
    await page.waitForTimeout(step);
  }
  return false;
}
