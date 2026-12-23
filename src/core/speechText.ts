/**
 * Czyste funkcje tekstu dla lektora (bez przeglądarki) – wspólne dla gry, generatora nagrań i testów.
 */
export type SpeechLang = 'en' | 'es' | 'pl';

export const LANG_NAMES: Record<SpeechLang, string> = { en: 'angielski', es: 'hiszpański', pl: 'polski' };

/** próbki w ustawieniach (test dźwięku) */
export const SPEECH_SAMPLES: Record<SpeechLang, string> = {
  en: 'Hello! My name is Kuba. I like apples.',
  es: '¡Hola! Me llamo Kuba. Me gustan las manzanas.',
  pl: 'Cześć! Mam na imię Kuba. Lubię jabłka.',
};
export const GPS_VOICE_ON = 'Głos włączony.';

/**
 * Klucz nagrania: bez wielkości liter i interpunkcji, ale z polskimi i hiszpańskimi znakami
 * (hiszpańskie „sí” to nie „si”, a „año” to nie „ano”).
 */
export function speechKey(text: string): string {
  return text.normalize('NFC').toLocaleLowerCase('pl').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** krótki skrót (FNV-1a) – żeby dwa różne teksty o podobnej nazwie nie trafiły do jednego pliku */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0').slice(0, 6);
}

/** nazwa pliku nagrania (bez rozszerzenia): czytelny początek tekstu + skrót */
export function clipFile(text: string): string {
  const key = speechKey(text);
  const slug = key
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 40)
    .replace(/^_+|_+$/g, '');
  return `${slug || 'x'}-${hash(key)}`;
}

/** kolejne zdania – gdy nie ma nagrania całej wypowiedzi, odtwarzamy je po kolei */
export function sentencesOf(text: string): string[] {
  // bez „lookbehind” w wyrażeniu regularnym – starsze Safari na iOS nie wczytałyby wtedy gry
  return (text.match(/[^.!?…]+[.!?…]*/g) ?? []).map((s) => s.trim()).filter((s) => speechKey(s));
}

/** dialog → same wypowiedzi, bez imion mówiących („Kuba: …”) */
export function dialogSpeech(lines: string[]): string {
  return lines.map((l) => l.replace(/^[^:]{1,24}:\s*/, '')).join(' ');
}

/** klucze nagrań dla wypowiedzi: całej albo kolejnych zdań (np. „Prowadzę do celu: park. Zawróć.”) */
export function clipKeys(lang: SpeechLang, text: string, has: (key: string) => boolean): string[] | null {
  const whole = `${lang}/${speechKey(text)}`;
  if (has(whole)) return [whole];
  const parts = sentencesOf(text);
  if (parts.length < 2) return null;
  const keys = parts.map((p) => `${lang}/${speechKey(p)}`);
  return keys.every(has) ? keys : null;
}

