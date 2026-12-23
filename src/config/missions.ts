import { LESSON_ROUNDS } from '../missions/rules';
import type { Subject } from './difficulty';

/**
 * Misje edukacyjne. Aby dodać nową: dopisz wpis tutaj + (jeśli to nowy typ pytań)
 * funkcję generatora w missions/generators.ts i zarejestruj ją w GENERATORS.
 */
export interface MissionDef {
  id: string;
  order: number;
  title: string;
  /** nazwa miejsca na mapie i w nawigacji, np. „Szkoła hiszpańskiego” */
  place?: string;
  /** krótki opis na mapie */
  desc: string;
  subject: Subject;
  icon: string;
  color: string; // kolor wiązki / markera
  generator: string;
  rounds: number;
  rewardPerCorrect: number;
  bonus3Stars: number;
  lang?: string; // język syntezatora mowy
  /** zadanie od mechanika: zamiast monet daje zniżkę/darmową naprawę, nie jest misją z mapy */
  workshop?: boolean;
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
    id: 'math', order: 1, title: 'Szkolne liczby', place: 'Szkoła matematyki', desc: 'Pani Liczba czeka przed szkołą. Rozwiązuj zadania z liczbami!', subject: 'math', icon: '➕', color: '#ffb703', generator: 'math', rounds: LESSON_ROUNDS, rewardPerCorrect: 8, bonus3Stars: 30,
    npc: { name: 'Pani Liczba', emoji: '👩‍🏫', building: 'school', side: 4, look: { shirt: '#9b5de5', pants: '#3a0ca3', skin: '#f2c19b', hair: '#6b3f1d' } },
    intro: 'Cześć {imie}! Jestem Pani Liczba. Pomóż mi w zadaniach z matematyki – policzymy razem!',
    outro: 'Świetnie liczysz! Jesteś mistrzem matematyki!',
  },
  {
    id: 'english', order: 2, title: 'English Time', place: 'Szkoła angielskiego', desc: 'Mr. Tom czeka przy bibliotece. Poznaj angielskie słówka!', subject: 'english', icon: '🇬🇧', color: '#4cc9f0', generator: 'vocab_en', rounds: LESSON_ROUNDS, rewardPerCorrect: 8, bonus3Stars: 30, lang: 'en-US',
    npc: { name: 'Mr. Tom', emoji: '👨‍🏫', building: 'library', side: 5, look: { shirt: '#e63946', pants: '#1d3557', skin: '#f6d3b3', hair: '#2b2d42', cap: '#1d3557' } },
    intro: 'Hello {name}! I am Mr. Tom. Let us learn English words together! Cześć, uczymy się angielskich słówek!',
    outro: 'Great job! Well done! Wspaniale ci poszło!',
  },
  {
    id: 'spanish', order: 3, title: '¡Hola, español!', place: 'Szkoła hiszpańskiego', desc: 'Señora Luna czeka przy kawiarni. Poznaj hiszpańskie słówka!', subject: 'spanish', icon: '🇪🇸', color: '#ff5d8f', generator: 'vocab_es', rounds: LESSON_ROUNDS, rewardPerCorrect: 8, bonus3Stars: 30, lang: 'es-ES',
    npc: { name: 'Señora Luna', emoji: '💃', building: 'cafe', side: 5, look: { shirt: '#ff5d8f', pants: '#264653', skin: '#d9a273', hair: '#1b1b1b' } },
    intro: '¡Hola, {name}! Soy la Señora Luna. Poznajmy hiszpańskie słówka! ¿Listo? (Gotowy?)',
    outro: '¡Muy bien! ¡Excelente! Bardzo dobrze!',
  },
  {
    id: 'shop', order: 4, title: 'Zakupy i reszta', place: 'Sklep – zakupy', desc: 'Pani Basia przy supermarkecie. Policz ceny i resztę!', subject: 'math', icon: '🛒', color: '#2a9d8f', generator: 'shop', rounds: LESSON_ROUNDS, rewardPerCorrect: 8, bonus3Stars: 30,
    npc: { name: 'Pani Basia', emoji: '🧑‍💼', building: 'supermarket', side: -7, look: { shirt: '#2a9d8f', pants: '#343a40', skin: '#eab38a', hair: '#d9480f' } },
    intro: 'Dzień dobry! Pomożesz mi przy kasie? Policz, ile kosztują zakupy i ile wydać reszty.',
    outro: 'Brawo! Kasa się zgadza co do złotówki!',
  },
  {
    id: 'signs', order: 5, title: 'Znaki drogowe', place: 'Miasteczko ruchu drogowego', desc: 'Policjant Paweł przy ratuszu. Poznaj znaki drogowe!', subject: 'road', icon: '🚸', color: '#4361ee', generator: 'signs', rounds: LESSON_ROUNDS, rewardPerCorrect: 8, bonus3Stars: 30,
    npc: { name: 'Policjant Paweł', emoji: '👮', building: 'town_hall', side: -8, look: { shirt: '#1d3557', pants: '#14213d', skin: '#f2c19b', hair: '#3b2a1a', cap: '#14213d' } },
    intro: 'Cześć! Dobry kierowca i pieszy znają znaki drogowe. Sprawdźmy, które już znasz!',
    outro: 'Świetnie! Teraz jesteś ekspertem od znaków!',
  },
];

/** Zadanie mechanika Maxa z warsztatu KUBA GARAGE (nie ma znacznika na mapie, nie liczy się do misji). */
export const WORKSHOP_TASK: MissionDef = {
  id: 'workshop_task', order: 99, title: 'Zadanie mechanika', desc: 'Rozwiąż dobrze co najmniej 2 z 3 zadań, a Max naprawi auto taniej lub za darmo.', subject: 'math', icon: '🔧', color: '#ff7b00', generator: 'math', rounds: 3, rewardPerCorrect: 0, bonus3Stars: 0, workshop: true,
  npc: { name: 'Mechanik Max', emoji: '👨‍🔧', building: 'workshop', side: 0, look: { shirt: '#1d78c1', pants: '#1d78c1', skin: '#f2c19b', hair: '#3b2a1a', cap: '#ff7b00' } },
  intro: 'Cześć {imie}! Jestem Max, mechanik. Rozwiąż 3 zadania z liczbami – jeśli co najmniej 2 pójdą od razu dobrze, naprawię Twoje auto taniej, albo za darmo, gdy brakuje Ci monet!',
  outro: 'Brawo! Dobra robota. Biorę się za naprawę!',
};
