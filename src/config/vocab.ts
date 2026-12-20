/** Słownictwo do misji językowych. Aby dodać słówka – dopisz wiersze. */
export interface Word {
  emoji: string;
  pl: string;
  en: string;
  es: string;
  cat: 'animals' | 'food' | 'colors' | 'things' | 'nature' | 'family' | 'numbers';
}

export const VOCAB: Word[] = [
  { emoji: '🐶', pl: 'pies', en: 'dog', es: 'perro', cat: 'animals' },
  { emoji: '🐱', pl: 'kot', en: 'cat', es: 'gato', cat: 'animals' },
  { emoji: '🐴', pl: 'koń', en: 'horse', es: 'caballo', cat: 'animals' },
  { emoji: '🐟', pl: 'ryba', en: 'fish', es: 'pez', cat: 'animals' },
  { emoji: '🐦', pl: 'ptak', en: 'bird', es: 'pájaro', cat: 'animals' },
  { emoji: '🐰', pl: 'królik', en: 'rabbit', es: 'conejo', cat: 'animals' },
  { emoji: '🐮', pl: 'krowa', en: 'cow', es: 'vaca', cat: 'animals' },
  { emoji: '🐘', pl: 'słoń', en: 'elephant', es: 'elefante', cat: 'animals' },
  { emoji: '🐵', pl: 'małpa', en: 'monkey', es: 'mono', cat: 'animals' },
  { emoji: '🦁', pl: 'lew', en: 'lion', es: 'león', cat: 'animals' },
  { emoji: '🍎', pl: 'jabłko', en: 'apple', es: 'manzana', cat: 'food' },
  { emoji: '🍌', pl: 'banan', en: 'banana', es: 'plátano', cat: 'food' },
  { emoji: '🍞', pl: 'chleb', en: 'bread', es: 'pan', cat: 'food' },
  { emoji: '🥛', pl: 'mleko', en: 'milk', es: 'leche', cat: 'food' },
  { emoji: '🧀', pl: 'ser', en: 'cheese', es: 'queso', cat: 'food' },
  { emoji: '🍕', pl: 'pizza', en: 'pizza', es: 'pizza', cat: 'food' },
  { emoji: '🍦', pl: 'lody', en: 'ice cream', es: 'helado', cat: 'food' },
  { emoji: '🍓', pl: 'truskawka', en: 'strawberry', es: 'fresa', cat: 'food' },
  { emoji: '🥕', pl: 'marchewka', en: 'carrot', es: 'zanahoria', cat: 'food' },
  { emoji: '💧', pl: 'woda', en: 'water', es: 'agua', cat: 'food' },
  { emoji: '🏠', pl: 'dom', en: 'house', es: 'casa', cat: 'things' },
  { emoji: '🚗', pl: 'samochód', en: 'car', es: 'coche', cat: 'things' },
  { emoji: '📖', pl: 'książka', en: 'book', es: 'libro', cat: 'things' },
  { emoji: '⚽', pl: 'piłka', en: 'ball', es: 'pelota', cat: 'things' },
  { emoji: '🚲', pl: 'rower', en: 'bike', es: 'bicicleta', cat: 'things' },
  { emoji: '🌳', pl: 'drzewo', en: 'tree', es: 'árbol', cat: 'nature' },
  { emoji: '☀️', pl: 'słońce', en: 'sun', es: 'sol', cat: 'nature' },
  { emoji: '🌙', pl: 'księżyc', en: 'moon', es: 'luna', cat: 'nature' },
  { emoji: '⭐', pl: 'gwiazda', en: 'star', es: 'estrella', cat: 'nature' },
  { emoji: '🌸', pl: 'kwiat', en: 'flower', es: 'flor', cat: 'nature' },
  { emoji: '🔴', pl: 'czerwony', en: 'red', es: 'rojo', cat: 'colors' },
  { emoji: '🔵', pl: 'niebieski', en: 'blue', es: 'azul', cat: 'colors' },
  { emoji: '🟢', pl: 'zielony', en: 'green', es: 'verde', cat: 'colors' },
  { emoji: '🟡', pl: 'żółty', en: 'yellow', es: 'amarillo', cat: 'colors' },
  { emoji: '⚫', pl: 'czarny', en: 'black', es: 'negro', cat: 'colors' },
  { emoji: '⚪', pl: 'biały', en: 'white', es: 'blanco', cat: 'colors' },
  { emoji: '🟠', pl: 'pomarańczowy', en: 'orange', es: 'naranja', cat: 'colors' },
  { emoji: '1️⃣', pl: 'jeden', en: 'one', es: 'uno', cat: 'numbers' },
  { emoji: '2️⃣', pl: 'dwa', en: 'two', es: 'dos', cat: 'numbers' },
  { emoji: '3️⃣', pl: 'trzy', en: 'three', es: 'tres', cat: 'numbers' },
  { emoji: '4️⃣', pl: 'cztery', en: 'four', es: 'cuatro', cat: 'numbers' },
  { emoji: '5️⃣', pl: 'pięć', en: 'five', es: 'cinco', cat: 'numbers' },
  { emoji: '6️⃣', pl: 'sześć', en: 'six', es: 'seis', cat: 'numbers' },
  { emoji: '7️⃣', pl: 'siedem', en: 'seven', es: 'siete', cat: 'numbers' },
  { emoji: '8️⃣', pl: 'osiem', en: 'eight', es: 'ocho', cat: 'numbers' },
  { emoji: '9️⃣', pl: 'dziewięć', en: 'nine', es: 'nueve', cat: 'numbers' },
  { emoji: '🔟', pl: 'dziesięć', en: 'ten', es: 'diez', cat: 'numbers' },
  { emoji: '👩', pl: 'mama', en: 'mother', es: 'madre', cat: 'family' },
  { emoji: '👨', pl: 'tata', en: 'father', es: 'padre', cat: 'family' },
  { emoji: '👧', pl: 'dziewczynka', en: 'girl', es: 'niña', cat: 'family' },
  { emoji: '👦', pl: 'chłopiec', en: 'boy', es: 'niño', cat: 'family' },
];

/** Krótkie zwroty (pytanie PL → poprawna odpowiedź + błędne). */
export interface Phrase {
  pl: string;
  en: string;
  es: string;
  wrongEn: string[];
  wrongEs: string[];
}

export const PHRASES: Phrase[] = [
  { pl: 'Cześć!', en: 'Hello!', es: '¡Hola!', wrongEn: ['Goodbye!', 'Thanks!'], wrongEs: ['¡Adiós!', '¡Gracias!'] },
  { pl: 'Do widzenia!', en: 'Goodbye!', es: '¡Adiós!', wrongEn: ['Hello!', 'Please!'], wrongEs: ['¡Hola!', '¡Por favor!'] },
  { pl: 'Dziękuję!', en: 'Thank you!', es: '¡Gracias!', wrongEn: ['Sorry!', 'Hello!'], wrongEs: ['¡Hola!', '¡Adiós!'] },
  { pl: 'Proszę.', en: 'Please.', es: 'Por favor.', wrongEn: ['Thank you!', 'Goodbye!'], wrongEs: ['¡Gracias!', '¡Hola!'] },
  { pl: 'Dzień dobry!', en: 'Good morning!', es: '¡Buenos días!', wrongEn: ['Good night!', 'Good bye!'], wrongEs: ['¡Buenas noches!', '¡Adiós!'] },
  { pl: 'Dobranoc!', en: 'Good night!', es: '¡Buenas noches!', wrongEn: ['Good morning!', 'Hello!'], wrongEs: ['¡Buenos días!', '¡Hola!'] },
  { pl: 'Jak masz na imię?', en: 'What is your name?', es: '¿Cómo te llamas?', wrongEn: ['How are you?', 'Where are you?'], wrongEs: ['¿Cómo estás?', '¿Dónde estás?'] },
  { pl: 'Jak się masz?', en: 'How are you?', es: '¿Cómo estás?', wrongEn: ['What is your name?', 'How old are you?'], wrongEs: ['¿Cómo te llamas?', '¿Cuántos años tienes?'] },
];
