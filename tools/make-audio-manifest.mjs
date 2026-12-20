// Skanuje public/audio/{en,es,pl}/*.mp3 i buduje public/audio/manifest.json.
// Nazwa pliku = slug frazy (patrz npm run audio:phrases), np. "dog.mp3", "i_have_a_dog.mp3".
import { readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'audio');
const clips = {};
for (const lang of ['en', 'es', 'pl']) {
  const dir = join(root, lang);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    if (f.toLowerCase().endsWith('.mp3')) clips[`${lang}/${f.slice(0, -4)}`] = `audio/${lang}/${f}`;
  }
}
writeFileSync(join(root, 'manifest.json'), JSON.stringify({ version: 1, clips }, null, 2) + '\n');
console.log(`Zapisano manifest: ${Object.keys(clips).length} nagrań.`);
