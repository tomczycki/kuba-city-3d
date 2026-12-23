/**
 * Zdania wypowiadane w zadaniach w mieście. Jedno źródło dla gry i dla listy nagrań lektora
 * (config/speechCatalog.ts) – dzięki temu każde polecenie ma swoje nagranie.
 */
import type { SpeechLang } from '../core/speechText';
import type { PlaceDef } from './places';

/** „a el” → „al”, „de el” → „del” */
export const esContract = (s: string): string => s.replace('A el ', 'Al ').replace(' a el ', ' al ').replace(' de el ', ' del ');

// ------------------------------------------------------------ zbieranie słówek
export const collectFrames = (name: string, lang: 'en' | 'es', level: number): string[] =>
  lang === 'en'
    ? level >= 1
      ? [`Can you find the ${name}?`, `I need the ${name}, please.`, `Where is the ${name}?`]
      : [`Find the ${name}!`]
    : level >= 1
      ? [`¿Puedes encontrar ${name}?`, `Necesito ${name}, por favor.`, `¿Dónde está ${name}?`]
      : [`¡Busca ${name}!`];

/** zagadka o owocu („żółty owoc”) */
export const fruitRiddle = (color: { en: string; es: { f: string } }, lang: 'en' | 'es'): string =>
  lang === 'en' ? `Find a fruit that is ${color.en}.` : `Busca una fruta ${color.es.f}.`;

// ------------------------------------------------------------ taksówka
export const taxiLines = (dest: PlaceDef, lang: 'en' | 'es'): string[] =>
  lang === 'en'
    ? [`To ${dest.en}, please.`, `Please take me to ${dest.en}.`, `Can you drive me to ${dest.en}?`]
    : [`A ${dest.es}, por favor.`, `Lléveme a ${dest.es}, por favor.`, `¿Puede llevarme a ${dest.es}?`].map(esContract);

export const TAXI_THANKS: Record<'en' | 'es', string> = { en: 'Thank you very much!', es: '¡Muchas gracias!' };

// ------------------------------------------------------------ paczki
export const deliverySay = (p: PlaceDef, lang: SpeechLang): string =>
  lang === 'en' ? `Take it to ${p.en}.` : lang === 'es' ? esContract(`Llévalo a ${p.es}.`) : `Zanieś paczkę. Adres: ${p.pl}.`;

// ------------------------------------------------------------ skarby
export interface LandmarkText {
  /** dopełniacz („blisko wiatraka”) */
  gen: string;
  en: string;
  es: string;
}

/** punkty orientacyjne poza zwykłymi miejscami (config/places.ts) */
export const EXTRA_LANDMARKS: (LandmarkText & ({ id: string } | { at: { x: number; z: number } }))[] = [
  { id: 'garage', gen: 'garażu', en: 'the garage', es: 'el garaje' },
  { id: 'workshop', gen: 'warsztatu', en: 'the car workshop', es: 'el taller' },
  { id: 'gas_station', gen: 'stacji benzynowej', en: 'the petrol station', es: 'la gasolinera' },
  { id: 'sports_hall', gen: 'hali sportowej', en: 'the sports hall', es: 'el polideportivo' },
  { at: { x: 126.5, z: -125 }, gen: 'wiatraka', en: 'the windmill', es: 'el molino' },
];

export const treasureClue = (p: LandmarkText, lang: SpeechLang): string =>
  lang === 'en' ? `The treasure is near ${p.en}.` : lang === 'es' ? esContract(`El tesoro está cerca de ${p.es}.`) : `Skarb jest blisko ${p.gen}.`;

// ------------------------------------------------------------ szkoła jazdy
export const DRIVE_TURNS = {
  straight: { pl: 'jedź prosto', en: 'Go straight.', icon: '⬆️' },
  left: { pl: 'skręć w lewo', en: 'Turn left.', icon: '⬅️' },
  right: { pl: 'skręć w prawo', en: 'Turn right.', icon: '➡️' },
};
export type DriveTurn = keyof typeof DRIVE_TURNS;
export const driveCommandPl = (turn: DriveTurn): string => `Na skrzyżowaniu ${DRIVE_TURNS[turn].pl}.`;
export const DRIVE_START = 'Jedź na start. Żółte koło wskaże drogę.';
export const DRIVE_FINISH = 'Meta przed tobą. Zatrzymaj się w żółtym kole.';
export const DRIVE_FAULTS = {
  red: '🔴 Czerwone światło! Trzeba stanąć.',
  zone: '🐢 W strefie 30 jedź wolniej!',
  fast: '🚨 Za szybko! Zwolnij.',
  stop: '🛑 Przed znakiem STOP trzeba się zatrzymać!',
  hit: '💥 Ostrożnie! Stłuczka.',
};
/** komunikat bez ikony na początku (tak, jak czyta go lektor) */
export const spokenFault = (msg: string): string => msg.replace(/^\S+\s/, '');
