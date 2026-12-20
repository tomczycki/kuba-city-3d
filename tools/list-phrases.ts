// Wypisuje wszystkie frazy angielskie i hiszpańskie występujące w grze (wraz z nazwą pliku MP3).
import { BUILD_EN, BUILD_ES, CLOZE_EN, CLOZE_ES, COMMANDS, DIALOGS_EN, DIALOGS_ES, PHRASES, SENTENCES, SITUATIONS_ES } from '../src/config/lessons';
import { VOCAB, sentenceFor } from '../src/config/vocab';
import { clipSlug } from '../src/core/speech';

const out = new Map<string, string>();
const add = (lang: 'en' | 'es', text: string) => out.set(`${lang}/${clipSlug(text)}.mp3`, text);
for (const w of VOCAB) {
  add('en', w.en);
  add('es', w.es);
  add('en', sentenceFor(w, 'en'));
  add('es', sentenceFor(w, 'es'));
}
for (const p of PHRASES) {
  add('en', p.en);
  add('es', p.es);
}
for (const c of COMMANDS) add('en', c.en);
for (const s of SENTENCES) {
  add('en', s.en);
  add('es', s.es);
}
for (const b of BUILD_EN) add('en', b.words.join(' '));
for (const b of BUILD_ES) add('es', b.words.join(' '));
for (const c of CLOZE_EN) add('en', c.text.replace('___', c.answer));
for (const c of CLOZE_ES) add('es', c.text.replace('___', c.answer));
for (const s of SITUATIONS_ES) add('es', s.es);
for (const d of DIALOGS_EN) add('en', d.answer);
for (const d of DIALOGS_ES) add('es', d.answer);
void DIALOGS_EN;
console.log([...out].map(([f, t]) => `${f}\t${t}`).join('\n'));
