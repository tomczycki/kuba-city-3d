/**
 * Misje edukacyjne. Aby dodać nową: dopisz wpis tutaj + (jeśli to nowy typ pytań)
 * funkcję generatora w missions/generators.ts i zarejestruj ją w GENERATORS.
 */
export interface MissionDef {
  id: string;
  order: number;
  title: string;
  /** krótki opis na mapie */
  desc: string;
  subject: 'math' | 'english' | 'spanish';
  icon: string;
  color: string; // kolor wiązki / markera
  generator: string;
  rounds: number;
  rewardPerCorrect: number;
  bonus3Stars: number;
  lang?: string; // język syntezatora mowy
  npc: {
    name: string;
    emoji: string;
    building: string; // id budynku z config/buildings.ts
    side: number; // przesunięcie względem drzwi (m)
    look: { shirt: string; pants: string; skin: string; hair: string; cap?: string };
  };
  intro: string;
  outro: string;
}

export const MISSIONS: MissionDef[] = [
  {
    id: 'math', order: 1, title: 'Szkolne liczby', desc: 'Pani Liczba czeka przed szkołą. Rozwiązuj zadania z liczbami!', subject: 'math', icon: '➕', color: '#ffb703', generator: 'math', rounds: 6, rewardPerCorrect: 8, bonus3Stars: 30,
    npc: { name: 'Pani Liczba', emoji: '👩‍🏫', building: 'school', side: 4, look: { shirt: '#9b5de5', pants: '#3a0ca3', skin: '#f2c19b', hair: '#6b3f1d' } },
    intro: 'Cześć Kuba! Jestem Pani Liczba. Pomóż mi w zadaniach z matematyki – dodajemy i odejmujemy do 20!',
    outro: 'Świetnie liczysz! Jesteś mistrzem matematyki!',
  },
  {
    id: 'english', order: 2, title: 'English Time', desc: 'Mr. Tom czeka przy bibliotece. Poznaj angielskie słówka!', subject: 'english', icon: '🇬🇧', color: '#4cc9f0', generator: 'vocab_en', rounds: 6, rewardPerCorrect: 8, bonus3Stars: 30, lang: 'en-US',
    npc: { name: 'Mr. Tom', emoji: '👨‍🏫', building: 'library', side: 5, look: { shirt: '#e63946', pants: '#1d3557', skin: '#f6d3b3', hair: '#2b2d42', cap: '#1d3557' } },
    intro: 'Hello Kuba! I am Mr. Tom. Let us learn English words together! Cześć, uczymy się angielskich słówek!',
    outro: 'Great job! Well done! Wspaniale ci poszło!',
  },
  {
    id: 'spanish', order: 3, title: '¡Hola, español!', desc: 'Señora Luna czeka przy kawiarni. Poznaj hiszpańskie słówka!', subject: 'spanish', icon: '🇪🇸', color: '#ff5d8f', generator: 'vocab_es', rounds: 6, rewardPerCorrect: 8, bonus3Stars: 30, lang: 'es-ES',
    npc: { name: 'Señora Luna', emoji: '💃', building: 'cafe', side: 5, look: { shirt: '#ff5d8f', pants: '#264653', skin: '#d9a273', hair: '#1b1b1b' } },
    intro: '¡Hola, Kuba! Soy la Señora Luna. Poznajmy hiszpańskie słówka! ¿Listo? (Gotowy?)',
    outro: '¡Muy bien! ¡Excelente! Bardzo dobrze!',
  },
];
