/**
 * Materiały lekcyjne dla misji językowych: zwroty, zdania, dialogi i krótkie historyjki.
 * Aby dodać nowe – dopisz obiekty do odpowiedniej tablicy (generatory pobierają je automatycznie).
 */

/** zwrot: polskie znaczenie + wersje językowe + błędne odpowiedzi */
export interface Phrase {
  pl: string;
  en: string;
  es: string;
  wrongEn: string[];
  wrongEs: string[];
}

export const PHRASES: Phrase[] = [
  { pl: 'Cześć!', en: 'Hello!', es: '¡Hola!', wrongEn: ['Goodbye!', 'Thanks!', 'Sorry!'], wrongEs: ['¡Adiós!', '¡Gracias!', '¡Perdón!'] },
  { pl: 'Do widzenia!', en: 'Goodbye!', es: '¡Adiós!', wrongEn: ['Hello!', 'Please!', 'Thanks!'], wrongEs: ['¡Hola!', '¡Por favor!', '¡Gracias!'] },
  { pl: 'Dziękuję!', en: 'Thank you!', es: '¡Gracias!', wrongEn: ['Sorry!', 'Hello!', 'Goodbye!'], wrongEs: ['¡Hola!', '¡Adiós!', '¡Perdón!'] },
  { pl: 'Proszę.', en: 'Please.', es: 'Por favor.', wrongEn: ['Thank you!', 'Goodbye!', 'Sorry.'], wrongEs: ['¡Gracias!', '¡Hola!', '¡Perdón!'] },
  { pl: 'Przepraszam.', en: 'Sorry.', es: 'Perdón.', wrongEn: ['Please.', 'Hello!', 'Thank you!'], wrongEs: ['Por favor.', '¡Hola!', '¡Gracias!'] },
  { pl: 'Dzień dobry!', en: 'Good morning!', es: '¡Buenos días!', wrongEn: ['Good night!', 'Goodbye!', 'Good evening!'], wrongEs: ['¡Buenas noches!', '¡Adiós!', '¡Buenas tardes!'] },
  { pl: 'Dobranoc!', en: 'Good night!', es: '¡Buenas noches!', wrongEn: ['Good morning!', 'Hello!', 'Good afternoon!'], wrongEs: ['¡Buenos días!', '¡Hola!', '¡Buenas tardes!'] },
  { pl: 'Jak masz na imię?', en: 'What is your name?', es: '¿Cómo te llamas?', wrongEn: ['How are you?', 'Where are you?', 'How old are you?'], wrongEs: ['¿Cómo estás?', '¿Dónde estás?', '¿Cuántos años tienes?'] },
  { pl: 'Jak się masz?', en: 'How are you?', es: '¿Cómo estás?', wrongEn: ['What is your name?', 'How old are you?', 'Where are you?'], wrongEs: ['¿Cómo te llamas?', '¿Cuántos años tienes?', '¿Dónde estás?'] },
  { pl: 'Mam na imię Kuba.', en: 'My name is Kuba.', es: 'Me llamo Kuba.', wrongEn: ['I am hungry.', 'I am eight.', 'I like Kuba.'], wrongEs: ['Tengo hambre.', 'Tengo ocho años.', 'Me gusta Kuba.'] },
  { pl: 'Mam osiem lat.', en: 'I am eight years old.', es: 'Tengo ocho años.', wrongEn: ['I have eight dogs.', 'I am eighty.', 'I like eight.'], wrongEs: ['Tengo ocho perros.', 'Tengo hambre.', 'Me llamo ocho.'] },
  { pl: 'Jestem głodny.', en: 'I am hungry.', es: 'Tengo hambre.', wrongEn: ['I am happy.', 'I am tired.', 'I am cold.'], wrongEs: ['Estoy contento.', 'Estoy cansado.', 'Tengo frío.'] },
  { pl: 'Jestem szczęśliwy.', en: 'I am happy.', es: 'Estoy contento.', wrongEn: ['I am hungry.', 'I am sad.', 'I am tired.'], wrongEs: ['Tengo hambre.', 'Estoy triste.', 'Estoy cansado.'] },
  { pl: 'Tak.', en: 'Yes.', es: 'Sí.', wrongEn: ['No.', 'Maybe.', 'Please.'], wrongEs: ['No.', 'Quizás.', 'Por favor.'] },
  { pl: 'Nie.', en: 'No.', es: 'No.', wrongEn: ['Yes.', 'Maybe.', 'Hello.'], wrongEs: ['Sí.', 'Quizás.', 'Hola.'] },
  { pl: 'Do zobaczenia!', en: 'See you!', es: '¡Hasta luego!', wrongEn: ['Good night!', 'Hello!', 'Thank you!'], wrongEs: ['¡Buenas noches!', '¡Hola!', '¡Gracias!'] },
  { pl: 'Miło mi cię poznać.', en: 'Nice to meet you.', es: 'Mucho gusto.', wrongEn: ['See you later.', 'Thank you.', 'I am sorry.'], wrongEs: ['Hasta luego.', 'Muchas gracias.', 'Lo siento.'] },
  { pl: 'Nie rozumiem.', en: 'I do not understand.', es: 'No entiendo.', wrongEn: ['I do not know you.', 'I am sorry.', 'I do not like it.'], wrongEs: ['No te conozco.', 'Lo siento.', 'No me gusta.'] },
];

/** polecenia po angielsku (poziom średni) */
export const COMMANDS: { en: string; pl: string }[] = [
  { en: 'Sit down.', pl: 'Usiądź.' },
  { en: 'Stand up.', pl: 'Wstań.' },
  { en: 'Open the door.', pl: 'Otwórz drzwi.' },
  { en: 'Close the window.', pl: 'Zamknij okno.' },
  { en: 'Look at me.', pl: 'Spójrz na mnie.' },
  { en: 'Listen, please.', pl: 'Posłuchaj, proszę.' },
  { en: 'Come here.', pl: 'Chodź tutaj.' },
  { en: 'Be quiet.', pl: 'Bądź cicho.' },
  { en: 'Wash your hands.', pl: 'Umyj ręce.' },
  { en: 'Clap your hands.', pl: 'Klaśnij w dłonie.' },
  { en: 'Raise your hand.', pl: 'Podnieś rękę.' },
  { en: 'Write your name.', pl: 'Napisz swoje imię.' },
  { en: 'Read the book.', pl: 'Przeczytaj książkę.' },
  { en: 'Turn left.', pl: 'Skręć w lewo.' },
  { en: 'Turn right.', pl: 'Skręć w prawo.' },
  { en: 'Go straight.', pl: 'Idź prosto.' },
  { en: 'Stop!', pl: 'Stój!' },
  { en: 'Jump!', pl: 'Skacz!' },
];

/** krótkie zdania EN/ES z tłumaczeniem (średni/trudny) */
export interface Sentence {
  pl: string;
  en: string;
  es: string;
  /** błędne tłumaczenia po polsku (do zadań „co to znaczy”) */
  wrongPl: string[];
}

export const SENTENCES: Sentence[] = [
  { pl: 'Mam psa.', en: 'I have a dog.', es: 'Tengo un perro.', wrongPl: ['Mam kota.', 'Lubię psy.', 'Nie mam psa.'] },
  { pl: 'To jest moja mama.', en: 'This is my mother.', es: 'Esta es mi madre.', wrongPl: ['To jest mój tata.', 'To jest mój dom.', 'Moja mama śpi.'] },
  { pl: 'Kot jest czarny.', en: 'The cat is black.', es: 'El gato es negro.', wrongPl: ['Kot jest biały.', 'Pies jest czarny.', 'Kot jest duży.'] },
  { pl: 'Lubię pizzę.', en: 'I like pizza.', es: 'Me gusta la pizza.', wrongPl: ['Nie lubię pizzy.', 'Jem lody.', 'Mam pizzę.'] },
  { pl: 'Jesteśmy przyjaciółmi.', en: 'We are friends.', es: 'Somos amigos.', wrongPl: ['Mam przyjaciela.', 'Oni są mali.', 'Lubimy się uczyć.'] },
  { pl: 'To jest duży dom.', en: 'It is a big house.', es: 'Es una casa grande.', wrongPl: ['To jest mały dom.', 'To jest duży pies.', 'Mam dom.'] },
  { pl: 'Słońce jest gorące.', en: 'The sun is hot.', es: 'El sol está caliente.', wrongPl: ['Woda jest zimna.', 'Słońce jest żółte.', 'Jest deszcz.'] },
  { pl: 'Gdzie jest samochód?', en: 'Where is the car?', es: '¿Dónde está el coche?', wrongPl: ['Jaki to samochód?', 'Mam samochód.', 'Kto jedzie?'] },
  { pl: 'Potrafię szybko biegać.', en: 'I can run fast.', es: 'Puedo correr rápido.', wrongPl: ['Lubię wolno chodzić.', 'Muszę spać.', 'Biegnę do szkoły.'] },
  { pl: 'On jest szczęśliwy.', en: 'He is happy.', es: 'Él está contento.', wrongPl: ['On jest smutny.', 'Ona jest szczęśliwa.', 'On jest głodny.'] },
  { pl: 'Chcę wody.', en: 'I want water.', es: 'Quiero agua.', wrongPl: ['Piję mleko.', 'Mam wodę.', 'Woda jest zimna.'] },
  { pl: 'Mieszkam w Polsce.', en: 'I live in Poland.', es: 'Vivo en Polonia.', wrongPl: ['Jadę do Polski.', 'Lubię Polskę.', 'Mieszkam w domu.'] },
  { pl: 'Mam dwie siostry.', en: 'I have two sisters.', es: 'Tengo dos hermanas.', wrongPl: ['Mam dwóch braci.', 'Mam trzy siostry.', 'Lubię siostry.'] },
  { pl: 'Moja szkoła jest blisko.', en: 'My school is near.', es: 'Mi escuela está cerca.', wrongPl: ['Moja szkoła jest duża.', 'Lubię szkołę.', 'Idę do szkoły.'] },
  { pl: 'Pada deszcz.', en: 'It is raining.', es: 'Está lloviendo.', wrongPl: ['Świeci słońce.', 'Wieje wiatr.', 'Pada śnieg.'] },
  { pl: 'Jestem zmęczony.', en: 'I am tired.', es: 'Estoy cansado.', wrongPl: ['Jestem głodny.', 'Jestem szczęśliwy.', 'Jestem zimny.'] },
];

/** zdania do układania (trudny): słowa w poprawnej kolejności */
export const BUILD_EN: { pl: string; words: string[] }[] = [
  { pl: 'Mam czerwony samochód.', words: ['I', 'have', 'a', 'red', 'car'] },
  { pl: 'Kot śpi w domu.', words: ['The', 'cat', 'sleeps', 'in', 'the', 'house'] },
  { pl: 'Lubię jeść lody.', words: ['I', 'like', 'to', 'eat', 'ice', 'cream'] },
  { pl: 'Mój tata jest wysoki.', words: ['My', 'father', 'is', 'tall'] },
  { pl: 'Pies biega w parku.', words: ['The', 'dog', 'runs', 'in', 'the', 'park'] },
  { pl: 'Ona czyta książkę.', words: ['She', 'reads', 'a', 'book'] },
  { pl: 'Dzisiaj jest słonecznie.', words: ['It', 'is', 'sunny', 'today'] },
  { pl: 'Mam na imię Kuba.', words: ['My', 'name', 'is', 'Kuba'] },
  { pl: 'Oni grają w piłkę.', words: ['They', 'play', 'with', 'a', 'ball'] },
];

export const BUILD_ES: { pl: string; words: string[] }[] = [
  { pl: 'Tengo un perro.', words: ['Tengo', 'un', 'perro'] },
  { pl: 'Me llamo Kuba.', words: ['Me', 'llamo', 'Kuba'] },
  { pl: 'Quiero un helado.', words: ['Quiero', 'un', 'helado'] },
  { pl: 'El gato es negro.', words: ['El', 'gato', 'es', 'negro'] },
  { pl: 'Mi madre está en casa.', words: ['Mi', 'madre', 'está', 'en', 'casa'] },
  { pl: 'Me gusta la pizza.', words: ['Me', 'gusta', 'la', 'pizza'] },
  { pl: 'La casa es grande.', words: ['La', 'casa', 'es', 'grande'] },
  { pl: 'Hoy hace sol.', words: ['Hoy', 'hace', 'sol'] },
];

/** uzupełnianie brakujących słów (trudny) */
export interface Cloze {
  text: string; // z ___ w miejscu luki
  answer: string;
  wrong: string[];
  pl: string;
}

export const CLOZE_EN: Cloze[] = [
  { text: 'I ___ a dog.', answer: 'have', wrong: ['am', 'is', 'are'], pl: 'Mam psa.' },
  { text: 'She ___ my sister.', answer: 'is', wrong: ['am', 'are', 'have'], pl: 'Ona jest moją siostrą.' },
  { text: 'We ___ happy.', answer: 'are', wrong: ['is', 'am', 'has'], pl: 'Jesteśmy szczęśliwi.' },
  { text: 'The sky is ___.', answer: 'blue', wrong: ['dog', 'run', 'two'], pl: 'Niebo jest niebieskie.' },
  { text: 'I drink ___ every morning.', answer: 'milk', wrong: ['chair', 'jump', 'blue'], pl: 'Rano piję mleko.' },
  { text: 'He ___ football.', answer: 'plays', wrong: ['eats', 'sleeps', 'reads'], pl: 'On gra w piłkę nożną.' },
  { text: 'A bird can ___.', answer: 'fly', wrong: ['drive', 'read', 'cook'], pl: 'Ptak potrafi latać.' },
  { text: 'I wear a ___ on my head.', answer: 'hat', wrong: ['sock', 'shoe', 'glove'], pl: 'Na głowie noszę kapelusz.' },
];

export const CLOZE_ES: Cloze[] = [
  { text: 'Yo ___ un perro.', answer: 'tengo', wrong: ['soy', 'eres', 'tiene'], pl: 'Mam psa.' },
  { text: 'Ella ___ mi hermana.', answer: 'es', wrong: ['soy', 'tengo', 'eres'], pl: 'Ona jest moją siostrą.' },
  { text: 'El cielo es ___.', answer: 'azul', wrong: ['perro', 'correr', 'dos'], pl: 'Niebo jest niebieskie.' },
  { text: 'Yo bebo ___ por la mañana.', answer: 'leche', wrong: ['silla', 'saltar', 'azul'], pl: 'Rano piję mleko.' },
  { text: 'Me ___ el helado.', answer: 'gusta', wrong: ['llamo', 'tengo', 'soy'], pl: 'Lubię lody.' },
  { text: '¿Cómo te ___?', answer: 'llamas', wrong: ['gusta', 'tienes', 'eres'], pl: 'Jak masz na imię?' },
  { text: 'Tengo ___ años.', answer: 'ocho', wrong: ['rojo', 'perro', 'casa'], pl: 'Mam osiem lat.' },
];

/** dialogi (poziom mistrz): ostatnia kwestia do uzupełnienia */
export interface Dialog {
  lines: string[];
  question: string;
  answer: string;
  wrong: string[];
  pl: string;
}

export const DIALOGS_EN: Dialog[] = [
  { lines: ['Tom: Hello! What is your name?', 'Kuba: My name is Kuba.'], question: 'Tom: Nice to meet you, Kuba! How old are you?', answer: 'I am eight years old.', wrong: ['I am a dog.', 'I like blue.', 'My car is red.'], pl: 'Tom pyta o wiek.' },
  { lines: ['Waiter: Good morning! What would you like?', 'Kuba: An ice cream, please.'], question: 'Waiter: Here you are. What else?', answer: 'Thank you. That is all.', wrong: ['I am sleeping.', 'Goodbye, cat.', 'It is raining.'], pl: 'Kelner podaje lody.' },
  { lines: ['Anna: Where is the library?', 'Kuba: It is near the park.'], question: 'Anna: Thank you very much!', answer: "You're welcome!", wrong: ['I am hungry.', 'Yes, I can fly.', 'Good night, Anna.'], pl: 'Anna dziękuje.' },
  { lines: ['Mum: Kuba, dinner is ready!', 'Kuba: Great! I am very hungry.'], question: 'Mum: Wash your hands, please.', answer: 'OK, Mum!', wrong: ['The sun is blue.', 'I have a bike.', 'Two apples.'], pl: 'Mama prosi o umycie rąk.' },
  { lines: ['Shop assistant: Can I help you?', 'Kuba: Yes, I want a red ball.'], question: 'Shop assistant: Here it is. It is five coins.', answer: 'Here you are. Thank you!', wrong: ['I am a ball.', 'No, I am sleeping.', 'It is Monday.'], pl: 'W sklepie z zabawkami.' },
];

export const DIALOGS_ES: Dialog[] = [
  { lines: ['Ana: ¡Hola! ¿Cómo te llamas?', 'Kuba: Me llamo Kuba.'], question: 'Ana: ¡Mucho gusto! ¿Cuántos años tienes?', answer: 'Tengo ocho años.', wrong: ['Tengo un perro.', 'Me gusta el azul.', 'Es mi coche.'], pl: 'Ana pyta o wiek.' },
  { lines: ['Camarero: ¡Buenos días! ¿Qué quieres?', 'Kuba: Un helado, por favor.'], question: 'Camarero: Aquí tienes. ¿Algo más?', answer: 'No, gracias.', wrong: ['Estoy durmiendo.', 'Adiós, gato.', 'Llueve mucho.'], pl: 'Kelner podaje lody.' },
  { lines: ['Pedro: ¿Dónde está la biblioteca?', 'Kuba: Está cerca del parque.'], question: 'Pedro: ¡Muchas gracias!', answer: '¡De nada!', wrong: ['Tengo hambre.', 'Sí, puedo volar.', 'Buenas noches, Pedro.'], pl: 'Pedro dziękuje.' },
  { lines: ['Mamá: ¡Kuba, la comida está lista!', 'Kuba: ¡Genial! Tengo mucha hambre.'], question: 'Mamá: Lávate las manos, por favor.', answer: '¡Vale, mamá!', wrong: ['El sol es azul.', 'Tengo una bici.', 'Dos manzanas.'], pl: 'Mama prosi o umycie rąk.' },
  { lines: ['Vendedora: ¿Puedo ayudarte?', 'Kuba: Sí, quiero una pelota roja.'], question: 'Vendedora: Aquí la tienes. Son cinco monedas.', answer: 'Aquí tienes. ¡Gracias!', wrong: ['Soy una pelota.', 'No, estoy durmiendo.', 'Es lunes.'], pl: 'W sklepie z zabawkami.' },
];

/** praktyczne sytuacje (mistrz, hiszpański) */
export const SITUATIONS_ES: { pl: string; es: string; wrong: string[] }[] = [
  { pl: 'Chcesz zamówić lody w kawiarni.', es: 'Quiero un helado, por favor.', wrong: ['Tengo un perro.', 'Buenas noches.', 'Me llamo Kuba.'] },
  { pl: 'Chcesz zapytać, ile coś kosztuje.', es: '¿Cuánto cuesta?', wrong: ['¿Cómo te llamas?', '¿Dónde está el baño?', 'Tengo ocho años.'] },
  { pl: 'Chcesz poprosić o rachunek.', es: 'La cuenta, por favor.', wrong: ['Hasta luego.', 'No entiendo.', 'Tengo sueño.'] },
  { pl: 'Nie rozumiesz i prosisz o powtórzenie.', es: '¿Puedes repetir, por favor?', wrong: ['Estoy contento.', 'Es muy grande.', 'Me gusta la pizza.'] },
  { pl: 'Pytasz, gdzie jest dworzec.', es: '¿Dónde está la estación?', wrong: ['¿Qué hora es?', '¿Cuánto cuesta?', 'Me llamo Kuba.'] },
  { pl: 'Jesteś głodny.', es: 'Tengo hambre.', wrong: ['Tengo frío.', 'Estoy triste.', 'Tengo ocho años.'] },
  { pl: 'Zgubiłeś się i prosisz o pomoc.', es: 'Estoy perdido, ¿puedes ayudarme?', wrong: ['Buenos días.', 'Quiero agua.', 'Me gusta el cine.'] },
  { pl: 'Chcesz się przedstawić.', es: 'Hola, me llamo Kuba.', wrong: ['La cuenta, por favor.', 'Estoy perdido.', '¿Cuánto cuesta?'] },
  { pl: 'Chcesz przeprosić, bo się spóźniłeś.', es: 'Perdón por llegar tarde.', wrong: ['Buenos días, amigo.', 'Tengo un coche.', 'Me gusta el sol.'] },
  { pl: 'Pytasz o godzinę.', es: '¿Qué hora es?', wrong: ['¿Cómo estás?', '¿Cuánto cuesta?', 'Tengo frío.'] },
];

/** historyjki (mistrz, angielski) – krótkie teksty + pytanie ze zrozumienia */
export interface Story {
  text: string;
  pl: string; // streszczenie po polsku (podpowiedź)
  question: string;
  answer: string;
  wrong: string[];
}

export const STORIES_EN: Story[] = [
  { text: 'Kuba has a small red car. Every Saturday he drives to the park with his dog Max.', pl: 'Kuba ma małe czerwone auto i jeździ z psem do parku.', question: 'Where does Kuba drive on Saturday?', answer: 'To the park', wrong: ['To school', 'To the sea', 'To the shop'] },
  { text: 'Anna is hungry. She goes to the bakery and buys two rolls and a bottle of milk.', pl: 'Anna idzie do piekarni po bułki i mleko.', question: 'What does Anna buy?', answer: 'Two rolls and milk', wrong: ['A book', 'Three apples', 'An ice cream'] },
  { text: 'It is a rainy day. Tom takes his yellow umbrella and walks to school with his friend.', pl: 'Pada deszcz, Tom idzie do szkoły z parasolem.', question: 'What colour is the umbrella?', answer: 'Yellow', wrong: ['Blue', 'Green', 'Black'] },
  { text: 'Lisa likes animals. She has a cat, two rabbits and a green parrot. The parrot can say hello!', pl: 'Lisa ma kota, dwa króliki i papugę.', question: 'How many rabbits does Lisa have?', answer: 'Two', wrong: ['One', 'Three', 'Four'] },
  { text: 'At the beach Mia builds a big sandcastle. Then a wave comes and the castle is gone. Mia laughs and builds a new one.', pl: 'Mia buduje zamek z piasku; fala go zmywa; buduje nowy.', question: 'How does Mia feel at the end?', answer: 'She laughs', wrong: ['She cries', 'She is angry', 'She sleeps'] },
  { text: 'Ben wakes up at seven. He eats breakfast, brushes his teeth and takes the bus to school at eight.', pl: 'Ben wstaje o siódmej i o ósmej jedzie do szkoły.', question: 'When does Ben take the bus?', answer: 'At eight', wrong: ['At seven', 'At nine', 'At ten'] },
];

export const STORIES_ES: Story[] = [
  { text: 'Ana tiene un gato negro. El gato se llama Luna y le gusta dormir en la ventana.', pl: 'Ana ma czarnego kota Lunę, który śpi na oknie.', question: '¿Cómo se llama el gato?', answer: 'Luna', wrong: ['Ana', 'Max', 'Sol'] },
  { text: 'Hoy es sábado. Pedro va al parque con su bicicleta y juega con sus amigos.', pl: 'W sobotę Pedro jedzie rowerem do parku.', question: '¿Adónde va Pedro?', answer: 'Al parque', wrong: ['A la escuela', 'A la playa', 'Al cine'] },
  { text: 'María compra pan y leche en la tienda. Después vuelve a casa.', pl: 'María kupuje chleb i mleko.', question: '¿Qué compra María?', answer: 'Pan y leche', wrong: ['Un libro', 'Una pelota', 'Un helado'] },
  { text: 'En mi familia somos cuatro: mi padre, mi madre, mi hermana y yo. Vivimos en una casa grande.', pl: 'W rodzinie jest czworo osób.', question: '¿Cuántas personas hay en la familia?', answer: 'Cuatro', wrong: ['Dos', 'Tres', 'Cinco'] },
  { text: 'Hace mucho calor. Luis come un helado de fresa y bebe agua fría.', pl: 'Jest gorąco; Luis je lody truskawkowe.', question: '¿Qué helado come Luis?', answer: 'De fresa', wrong: ['De limón', 'De chocolate', 'De vainilla'] },
];
