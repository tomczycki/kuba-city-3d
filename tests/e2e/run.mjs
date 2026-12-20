// Uruchamia wszystkie scenariusze *.spec.mjs po kolei i podsumowuje wynik.
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './lib.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
const only = process.argv.slice(2);
const specs = readdirSync(dir).filter((f) => f.endsWith('.spec.mjs') && (!only.length || only.some((o) => f.includes(o)))).sort();
const server = await startServer();
let failed = 0;
try {
  for (const f of specs) {
    const m = await import(join(dir, f));
    if (m.slow && !only.length && !process.env.E2E_SLOW) {
      console.log(`\n⏭ ${m.name} (wolny – uruchom: E2E_SLOW=1 npm run test:e2e lub node tests/e2e/run.mjs ${f.replace('.spec.mjs', '')})`);
      continue;
    }
    console.log(`\n▶ ${m.name}`);
    try {
      const t = await m.run();
      failed += t.failed;
    } catch (e) {
      failed++;
      console.log('  ✘ wyjątek: ' + (e && e.message ? e.message : e));
    }
  }
} finally {
  server.kill();
}
console.log(failed ? `\n✘ Niepowodzeń: ${failed}` : '\n✔ Wszystkie scenariusze e2e przeszły');
process.exit(failed ? 1 : 0);
