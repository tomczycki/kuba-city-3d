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
  { pl: 'Wszystkiego najlepszego!', en: 'Happy birthday!', es: '¡Feliz cumpleaños!', wrongEn: ['Good night!', 'Enjoy your meal!', 'See you!'], wrongEs: ['¡Buenas noches!', '¡Buen provecho!', '¡Hasta luego!'] },
  { pl: 'Smacznego!', en: 'Enjoy your meal!', es: '¡Buen provecho!', wrongEn: ['Good luck!', 'Good morning!', 'Happy birthday!'], wrongEs: ['¡Buena suerte!', '¡Buenos días!', '¡Feliz cumpleaños!'] },
  { pl: 'Powodzenia!', en: 'Good luck!', es: '¡Buena suerte!', wrongEn: ['Good night!', 'Goodbye!', 'Sorry!'], wrongEs: ['¡Buenas noches!', '¡Adiós!', '¡Perdón!'] },
  { pl: 'Pomocy!', en: 'Help!', es: '¡Socorro!', wrongEn: ['Hello!', 'Jump!', 'Thanks!'], wrongEs: ['¡Hola!', '¡Salta!', '¡Gracias!'] },
  { pl: 'Ile to kosztuje?', en: 'How much is it?', es: '¿Cuánto cuesta?', wrongEn: ['What time is it?', 'How old are you?', 'Where is it?'], wrongEs: ['¿Qué hora es?', '¿Cuántos años tienes?', '¿Dónde está?'] },
  { pl: 'Gdzie jest toaleta?', en: 'Where is the toilet?', es: '¿Dónde está el baño?', wrongEn: ['What is this?', 'Where are you from?', 'How are you?'], wrongEs: ['¿Qué es esto?', '¿De dónde eres?', '¿Cómo estás?'] },
  { pl: 'Poproszę wodę.', en: 'Some water, please.', es: 'Agua, por favor.', wrongEn: ['The water is cold.', 'I like water.', 'No water here.'], wrongEs: ['El agua está fría.', 'Me gusta el agua.', 'Aquí no hay agua.'] },
  { pl: 'Nie wiem.', en: 'I do not know.', es: 'No sé.', wrongEn: ['I do not want it.', 'I am not here.', 'I cannot see.'], wrongEs: ['No lo quiero.', 'No estoy aquí.', 'No veo.'] },
  { pl: 'Bardzo mi się podoba!', en: 'I love it!', es: '¡Me encanta!', wrongEn: ['I am lost.', 'I am cold.', 'I do not like it.'], wrongEs: ['Estoy perdido.', 'Tengo frío.', 'No me gusta.'] },
];

/** polecenia (poziom średni) – te same po angielsku i po hiszpańsku */
export const COMMANDS: { en: string; es: string; pl: string }[] = [
  { en: 'Sit down.', es: 'Siéntate.', pl: 'Usiądź.' },
  { en: 'Stand up.', es: 'Levántate.', pl: 'Wstań.' },
  { en: 'Open the door.', es: 'Abre la puerta.', pl: 'Otwórz drzwi.' },
  { en: 'Close the window.', es: 'Cierra la ventana.', pl: 'Zamknij okno.' },
  { en: 'Look at me.', es: 'Mírame.', pl: 'Spójrz na mnie.' },
  { en: 'Listen, please.', es: 'Escucha, por favor.', pl: 'Posłuchaj, proszę.' },
  { en: 'Come here.', es: 'Ven aquí.', pl: 'Chodź tutaj.' },
  { en: 'Be quiet.', es: 'Guarda silencio.', pl: 'Bądź cicho.' },
  { en: 'Wash your hands.', es: 'Lávate las manos.', pl: 'Umyj ręce.' },
  { en: 'Clap your hands.', es: 'Da palmadas.', pl: 'Klaśnij w dłonie.' },
  { en: 'Raise your hand.', es: 'Levanta la mano.', pl: 'Podnieś rękę.' },
  { en: 'Write your name.', es: 'Escribe tu nombre.', pl: 'Napisz swoje imię.' },
  { en: 'Read the book.', es: 'Lee el libro.', pl: 'Przeczytaj książkę.' },
  { en: 'Turn left.', es: 'Gira a la izquierda.', pl: 'Skręć w lewo.' },
  { en: 'Turn right.', es: 'Gira a la derecha.', pl: 'Skręć w prawo.' },
  { en: 'Go straight.', es: 'Sigue recto.', pl: 'Idź prosto.' },
  { en: 'Stop!', es: '¡Para!', pl: 'Stój!' },
  { en: 'Jump!', es: '¡Salta!', pl: 'Skacz!' },
  { en: 'Open your book.', es: 'Abre tu libro.', pl: 'Otwórz książkę.' },
  { en: 'Close your eyes.', es: 'Cierra los ojos.', pl: 'Zamknij oczy.' },
  { en: 'Touch your nose.', es: 'Tócate la nariz.', pl: 'Dotknij nosa.' },
  { en: 'Draw a house.', es: 'Dibuja una casa.', pl: 'Narysuj dom.' },
  { en: 'Count to ten.', es: 'Cuenta hasta diez.', pl: 'Policz do dziesięciu.' },
  { en: 'Say it again.', es: 'Dilo otra vez.', pl: 'Powiedz to jeszcze raz.' },
  { en: 'Put on your shoes.', es: 'Ponte los zapatos.', pl: 'Załóż buty.' },
  { en: 'Look left and right.', es: 'Mira a la izquierda y a la derecha.', pl: 'Spójrz w lewo i w prawo.' },
  { en: 'Fasten your seat belt.', es: 'Abróchate el cinturón.', pl: 'Zapnij pas.' },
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
  { pl: 'Jeżdżę autobusem.', en: 'I go by bus.', es: 'Voy en autobús.', wrongPl: ['Jeżdżę rowerem.', 'Widzę autobus.', 'Czekam na autobus.'] },
  { pl: 'Lubię grać w piłkę.', en: 'I like playing football.', es: 'Me gusta jugar al fútbol.', wrongPl: ['Nie lubię grać w piłkę.', 'Mam nową piłkę.', 'Lubię oglądać mecze.'] },
  { pl: 'To jest mój rower.', en: 'This is my bike.', es: 'Esta es mi bicicleta.', wrongPl: ['To jest mój samochód.', 'To jest twój rower.', 'Mam dwa rowery.'] },
  { pl: 'Pies jest pod stołem.', en: 'The dog is under the table.', es: 'El perro está debajo de la mesa.', wrongPl: ['Pies jest na stole.', 'Kot jest pod stołem.', 'Pies jest za drzwiami.'] },
  { pl: 'Mam niebieski plecak.', en: 'I have a blue backpack.', es: 'Tengo una mochila azul.', wrongPl: ['Mam czerwony plecak.', 'Mam niebieski rower.', 'Lubię niebieski kolor.'] },
  { pl: 'Jest mi zimno.', en: 'I am cold.', es: 'Tengo frío.', wrongPl: ['Jest mi gorąco.', 'Jestem głodny.', 'Chce mi się pić.'] },
  { pl: 'Idziemy do parku.', en: 'We are going to the park.', es: 'Vamos al parque.', wrongPl: ['Wracamy z parku.', 'Jesteśmy w domu.', 'Idziemy do szkoły.'] },
  { pl: 'Moja mama robi kolację.', en: 'My mum is making dinner.', es: 'Mi madre está haciendo la cena.', wrongPl: ['Moja mama robi śniadanie.', 'Mój tata robi kolację.', 'Moja mama czyta.'] },
  { pl: 'On ma trzy koty.', en: 'He has three cats.', es: 'Él tiene tres gatos.', wrongPl: ['Ona ma trzy koty.', 'On ma trzy psy.', 'On ma dwa koty.'] },
  { pl: 'Czy lubisz jabłka?', en: 'Do you like apples?', es: '¿Te gustan las manzanas?', wrongPl: ['Czy masz jabłka?', 'Czy lubisz gruszki?', 'Lubię jabłka.'] },
  { pl: 'Nie mogę spać.', en: 'I cannot sleep.', es: 'No puedo dormir.', wrongPl: ['Chcę spać.', 'Nie chcę wstać.', 'Śpię smacznie.'] },
  { pl: 'Dzisiaj są moje urodziny.', en: 'Today is my birthday.', es: 'Hoy es mi cumpleaños.', wrongPl: ['Jutro są moje urodziny.', 'Dzisiaj jest sobota.', 'Dzisiaj są twoje urodziny.'] },
];

/** zdania do układania (trudny): słowa w poprawnej kolejności; `alt` – też poprawne zdania z tych słów */
export const BUILD_EN: { pl: string; words: string[]; alt?: string[] }[] = [
  { pl: 'Mam czerwony samochód.', words: ['I', 'have', 'a', 'red', 'car'] },
  { pl: 'Kot śpi w domu.', words: ['The', 'cat', 'sleeps', 'in', 'the', 'house'] },
  { pl: 'Lubię jeść lody.', words: ['I', 'like', 'to', 'eat', 'ice', 'cream'] },
  { pl: 'Mój tata jest wysoki.', words: ['My', 'father', 'is', 'tall'] },
  { pl: 'Pies biega w parku.', words: ['The', 'dog', 'runs', 'in', 'the', 'park'] },
  { pl: 'Ona czyta książkę.', words: ['She', 'reads', 'a', 'book'] },
  { pl: 'Dzisiaj jest słonecznie.', words: ['It', 'is', 'sunny', 'today'], alt: ['Today it is sunny'] },
  { pl: 'Mam na imię Kuba.', words: ['My', 'name', 'is', 'Kuba'] },
  { pl: 'Oni grają w piłkę.', words: ['They', 'play', 'with', 'a', 'ball'] },
  { pl: 'Mam niebieski rower.', words: ['I', 'have', 'a', 'blue', 'bike'] },
  { pl: 'Moja siostra lubi koty.', words: ['My', 'sister', 'likes', 'cats'] },
  { pl: 'Idę do szkoły.', words: ['I', 'go', 'to', 'school'] },
  { pl: 'Jabłko leży na stole.', words: ['The', 'apple', 'is', 'on', 'the', 'table'] },
  { pl: 'Potrafię pływać.', words: ['I', 'can', 'swim'] },
  { pl: 'Czy lubisz lody?', words: ['Do', 'you', 'like', 'ice', 'cream'] },
];

export const BUILD_ES: { pl: string; words: string[]; alt?: string[] }[] = [
  { pl: 'Tengo un perro.', words: ['Tengo', 'un', 'perro'] },
  { pl: 'Me llamo Kuba.', words: ['Me', 'llamo', 'Kuba'] },
  { pl: 'Quiero un helado.', words: ['Quiero', 'un', 'helado'] },
  { pl: 'El gato es negro.', words: ['El', 'gato', 'es', 'negro'] },
  { pl: 'Mi madre está en casa.', words: ['Mi', 'madre', 'está', 'en', 'casa'] },
  { pl: 'Me gusta la pizza.', words: ['Me', 'gusta', 'la', 'pizza'] },
  { pl: 'La casa es grande.', words: ['La', 'casa', 'es', 'grande'] },
  { pl: 'Hoy hace sol.', words: ['Hoy', 'hace', 'sol'], alt: ['Hace sol hoy'] },
  { pl: 'Tengo una bicicleta azul.', words: ['Tengo', 'una', 'bicicleta', 'azul'] },
  { pl: 'Voy a la escuela.', words: ['Voy', 'a', 'la', 'escuela'] },
  { pl: 'Mi hermano come pan.', words: ['Mi', 'hermano', 'come', 'pan'] },
  { pl: 'El perro corre en el parque.', words: ['El', 'perro', 'corre', 'en', 'el', 'parque'] },
  { pl: 'Me gusta leer.', words: ['Me', 'gusta', 'leer'] },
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
  { text: 'I ___ to school by bus.', answer: 'go', wrong: ['eat', 'sleep', 'drink'], pl: 'Jeżdżę do szkoły autobusem.' },
  { text: 'The ___ says "moo".', answer: 'cow', wrong: ['cat', 'dog', 'duck'], pl: 'Krowa muczy.' },
  { text: 'In winter it often ___.', answer: 'snows', wrong: ['swims', 'reads', 'sings'], pl: 'Zimą często pada śnieg.' },
  { text: 'We read books in the ___.', answer: 'library', wrong: ['garage', 'bathtub', 'kitchen'], pl: 'Czytamy książki w bibliotece.' },
  { text: 'You see with your ___.', answer: 'eyes', wrong: ['ears', 'feet', 'nose'], pl: 'Widzisz oczami.' },
  { text: 'A fish lives in ___.', answer: 'water', wrong: ['trees', 'a bag', 'a shoe'], pl: 'Ryba żyje w wodzie.' },
  { text: 'My father ___ a car.', answer: 'drives', wrong: ['eats', 'sings', 'swims'], pl: 'Mój tata prowadzi samochód.' },
  { text: 'They ___ playing football.', answer: 'are', wrong: ['is', 'am', 'be'], pl: 'Oni grają w piłkę.' },
];

export const CLOZE_ES: Cloze[] = [
  { text: 'Yo ___ un perro.', answer: 'tengo', wrong: ['soy', 'eres', 'tiene'], pl: 'Mam psa.' },
  { text: 'Ella ___ mi hermana.', answer: 'es', wrong: ['soy', 'tengo', 'eres'], pl: 'Ona jest moją siostrą.' },
  { text: 'El cielo es ___.', answer: 'azul', wrong: ['perro', 'correr', 'dos'], pl: 'Niebo jest niebieskie.' },
  { text: 'Yo bebo ___ por la mañana.', answer: 'leche', wrong: ['silla', 'saltar', 'azul'], pl: 'Rano piję mleko.' },
  { text: 'Me ___ el helado.', answer: 'gusta', wrong: ['llamo', 'tengo', 'soy'], pl: 'Lubię lody.' },
  { text: '¿Cómo te ___?', answer: 'llamas', wrong: ['gusta', 'tienes', 'eres'], pl: 'Jak masz na imię?' },
  { text: 'Tengo ___ años.', answer: 'ocho', wrong: ['rojo', 'perro', 'casa'], pl: 'Mam osiem lat.' },
  { text: 'Yo ___ a la escuela.', answer: 'voy', wrong: ['vas', 'vamos', 'van'], pl: 'Idę do szkoły.' },
  { text: 'La vaca dice "___".', answer: 'muu', wrong: ['miau', 'guau', 'pío'], pl: 'Krowa muczy.' },
  { text: 'Veo con los ___.', answer: 'ojos', wrong: ['oídos', 'pies', 'dientes'], pl: 'Widzę oczami.' },
  { text: 'El pez vive en el ___.', answer: 'agua', wrong: ['árbol', 'zapato', 'libro'], pl: 'Ryba żyje w wodzie.' },
  { text: 'En invierno hace ___.', answer: 'frío', wrong: ['calor', 'hambre', 'rojo'], pl: 'Zimą jest zimno.' },
  { text: 'Ellos ___ al fútbol.', answer: 'juegan', wrong: ['comen', 'beben', 'leen'], pl: 'Oni grają w piłkę.' },
];

/** dialogi (poziom mistrz): ostatnia kwestia do uzupełnienia */
export interface Dialog {
  lines: string[];
  question: string;
  answer: string;
  wrong: string[];
  pl: string;
  /** polskie znaczenie odpowiedzi – dziecko układa ją ze słów */
  answerPl: string;
}

export const DIALOGS_EN: Dialog[] = [
  { lines: ['Tom: Hello! What is your name?', 'Kuba: My name is Kuba.'], question: 'Tom: Nice to meet you, Kuba! How old are you?', answer: 'I am eight years old.', wrong: ['I am a dog.', 'I like blue.', 'My car is red.'], pl: 'Tom pyta o wiek.', answerPl: 'Mam osiem lat.' },
  { lines: ['Waiter: Good morning! What would you like?', 'Kuba: An ice cream, please.'], question: 'Waiter: Here you are. What else?', answer: 'Thank you. That is all.', wrong: ['I am sleeping.', 'Goodbye, cat.', 'It is raining.'], pl: 'Kelner podaje lody.', answerPl: 'Dziękuję. To wszystko.' },
  { lines: ['Anna: Where is the library?', 'Kuba: It is near the park.'], question: 'Anna: Thank you very much!', answer: "You're welcome!", wrong: ['I am hungry.', 'Yes, I can fly.', 'Good night, Anna.'], pl: 'Anna dziękuje.', answerPl: 'Nie ma za co!' },
  { lines: ['Mum: Kuba, dinner is ready!', 'Kuba: Great! I am very hungry.'], question: 'Mum: Wash your hands, please.', answer: 'OK, Mum!', wrong: ['The sun is blue.', 'I have a bike.', 'Two apples.'], pl: 'Mama prosi o umycie rąk.', answerPl: 'Dobrze, mamo!' },
  { lines: ['Shop assistant: Can I help you?', 'Kuba: Yes, I want a red ball.'], question: 'Shop assistant: Here it is. It is five coins.', answer: 'Here you are. Thank you!', wrong: ['I am a ball.', 'No, I am sleeping.', 'It is Monday.'], pl: 'W sklepie z zabawkami.', answerPl: 'Proszę bardzo. Dziękuję!' },
  { lines: ['Driver: Where do you want to go?', 'Kuba: To the museum, please.'], question: 'Driver: Fasten your seat belt, please.', answer: 'Sure, no problem.', wrong: ['I am a museum.', 'It is a yellow banana.', 'Good night!'], pl: 'Kierowca taksówki prosi o zapięcie pasów.', answerPl: 'Jasne, nie ma sprawy.' },
  { lines: ['Policeman: Hello! Can I help you?', 'Kuba: Yes, where is the school?'], question: 'Policeman: Go straight and turn left.', answer: 'Thank you very much!', wrong: ['I like pizza.', 'My dog is brown.', 'I am seven.'], pl: 'Policjant pokazuje drogę do szkoły.', answerPl: 'Bardzo dziękuję!' },
  { lines: ['Lisa: Do you like dogs?', 'Kuba: Yes, I do!'], question: 'Lisa: I have a puppy. Do you want to see it?', answer: 'Yes, please!', wrong: ['No, I am a cat.', 'It is Monday.', 'The car is red.'], pl: 'Lisa chce pokazać szczeniaka.', answerPl: 'Tak, poproszę!' },
];

export const DIALOGS_ES: Dialog[] = [
  { lines: ['Ana: ¡Hola! ¿Cómo te llamas?', 'Kuba: Me llamo Kuba.'], question: 'Ana: ¡Mucho gusto! ¿Cuántos años tienes?', answer: 'Tengo ocho años.', wrong: ['Tengo un perro.', 'Me gusta el azul.', 'Es mi coche.'], pl: 'Ana pyta o wiek.', answerPl: 'Mam osiem lat.' },
  { lines: ['Camarero: ¡Buenos días! ¿Qué quieres?', 'Kuba: Un helado, por favor.'], question: 'Camarero: Aquí tienes. ¿Algo más?', answer: 'No, gracias.', wrong: ['Estoy durmiendo.', 'Adiós, gato.', 'Llueve mucho.'], pl: 'Kelner podaje lody.', answerPl: 'Nie, dziękuję.' },
  { lines: ['Pedro: ¿Dónde está la biblioteca?', 'Kuba: Está cerca del parque.'], question: 'Pedro: ¡Muchas gracias!', answer: '¡De nada!', wrong: ['Tengo hambre.', 'Sí, puedo volar.', 'Buenas noches, Pedro.'], pl: 'Pedro dziękuje.', answerPl: 'Nie ma za co!' },
  { lines: ['Mamá: ¡Kuba, la comida está lista!', 'Kuba: ¡Genial! Tengo mucha hambre.'], question: 'Mamá: Lávate las manos, por favor.', answer: '¡Vale, mamá!', wrong: ['El sol es azul.', 'Tengo una bici.', 'Dos manzanas.'], pl: 'Mama prosi o umycie rąk.', answerPl: 'Dobrze, mamo!' },
  { lines: ['Vendedora: ¿Puedo ayudarte?', 'Kuba: Sí, quiero una pelota roja.'], question: 'Vendedora: Aquí la tienes. Son cinco monedas.', answer: 'Aquí tienes. ¡Gracias!', wrong: ['Soy una pelota.', 'No, estoy durmiendo.', 'Es lunes.'], pl: 'W sklepie z zabawkami.', answerPl: 'Proszę bardzo. Dziękuję!' },
  { lines: ['Conductor: ¿Adónde vas?', 'Kuba: Al museo, por favor.'], question: 'Conductor: Abróchate el cinturón, por favor.', answer: 'Claro, ya está.', wrong: ['Soy un museo.', 'Me gusta el plátano.', '¡Buenas noches!'], pl: 'Kierowca taksówki prosi o zapięcie pasów.', answerPl: 'Jasne, już gotowe.' },
  { lines: ['Policía: ¿Puedo ayudarte?', 'Kuba: Sí, ¿dónde está la escuela?'], question: 'Policía: Sigue recto y gira a la izquierda.', answer: '¡Muchas gracias!', wrong: ['Tengo un perro.', 'Me gusta el azul.', 'Tengo siete años.'], pl: 'Policjant pokazuje drogę do szkoły.', answerPl: 'Bardzo dziękuję!' },
  { lines: ['Lucía: ¿Te gustan los perros?', 'Kuba: ¡Sí, mucho!'], question: 'Lucía: Tengo un cachorro. ¿Quieres verlo?', answer: '¡Sí, por favor!', wrong: ['No, soy un gato.', 'Es lunes.', 'El coche es rojo.'], pl: 'Lucía chce pokazać szczeniaka.', answerPl: 'Tak, poproszę!' },
];

/** dłuższe zdania (poziom mistrz): samodzielne tłumaczenie i dyktando ze słów; `alt` = też poprawna kolejność */
export interface LongSentence {
  pl: string;
  en: string;
  es: string;
  alt?: { en?: string[]; es?: string[] };
}

export const LONG_SENTENCES: LongSentence[] = [
  { pl: 'Mój brat ma czerwony rower.', en: 'My brother has a red bike.', es: 'Mi hermano tiene una bicicleta roja.' },
  { pl: 'Lubię czytać książki w domu.', en: 'I like reading books at home.', es: 'Me gusta leer libros en casa.' },
  { pl: 'Dzisiaj jest bardzo zimno.', en: 'It is very cold today.', es: 'Hoy hace mucho frío.', alt: { en: ['Today it is very cold.'], es: ['Hace mucho frío hoy.'] } },
  { pl: 'Mój pies śpi pod łóżkiem.', en: 'My dog sleeps under the bed.', es: 'Mi perro duerme debajo de la cama.' },
  { pl: 'W parku jest dużo drzew.', en: 'There are many trees in the park.', es: 'En el parque hay muchos árboles.', alt: { en: ['In the park there are many trees.'], es: ['Hay muchos árboles en el parque.'] } },
  { pl: 'Moja siostra pije sok pomarańczowy.', en: 'My sister is drinking orange juice.', es: 'Mi hermana bebe zumo de naranja.' },
  { pl: 'W sobotę idziemy do zoo.', en: 'On Saturday we go to the zoo.', es: 'El sábado vamos al zoo.', alt: { en: ['We go to the zoo on Saturday.'], es: ['Vamos al zoo el sábado.'] } },
  { pl: 'Gdzie jest mój niebieski plecak?', en: 'Where is my blue backpack?', es: '¿Dónde está mi mochila azul?' },
  { pl: 'Chcę dwa czekoladowe lody.', en: 'I want two chocolate ice creams.', es: 'Quiero dos helados de chocolate.' },
  { pl: 'Nauczycielka mówi po angielsku.', en: 'The teacher speaks English.', es: 'La profesora habla inglés.' },
  { pl: 'Tata gotuje zupę w kuchni.', en: 'Dad is cooking soup in the kitchen.', es: 'Papá cocina sopa en la cocina.' },
  { pl: 'Mam nową czerwoną czapkę.', en: 'I have a new red cap.', es: 'Tengo una gorra roja nueva.', alt: { es: ['Tengo una gorra nueva roja.'] } },
  { pl: 'Rano jem chleb z serem.', en: 'In the morning I eat bread and cheese.', es: 'Por la mañana como pan con queso.', alt: { en: ['I eat bread and cheese in the morning.'], es: ['Como pan con queso por la mañana.'] } },
  { pl: 'Ten słoń jest bardzo duży.', en: 'That elephant is very big.', es: 'Ese elefante es muy grande.' },
  { pl: 'Po szkole możemy grać w piłkę.', en: 'We can play football after school.', es: 'Después del colegio podemos jugar al fútbol.', alt: { en: ['After school we can play football.'], es: ['Podemos jugar al fútbol después del colegio.'] } },
  { pl: 'Czy możesz otworzyć okno?', en: 'Can you open the window?', es: '¿Puedes abrir la ventana?' },
];

/** dłuższe rozmowy (poziom mistrz): odpowiedź na ostatnie pytanie dziecko układa ze słów */
export const LONG_DIALOGS_EN: Dialog[] = [
  { lines: ['Mum: Look, Kuba! The elephants are over there.', 'Kuba: Wow, they are very big!', 'Mum: Do you want to see the monkeys too?', 'Kuba: Yes, I love monkeys.', 'Mum: But first we can eat something.'], question: 'Mum: What would you like to eat?', answer: 'A cheese sandwich, please.', wrong: [], pl: 'W zoo mama pyta, co zjeść.', answerPl: 'Poproszę kanapkę z serem.' },
  { lines: ['Lucy: Hi! My name is Lucy.', 'Kuba: Hello, Lucy. I am Kuba.', 'Lucy: Is this your bike?', 'Kuba: Yes, it is. It is new.', 'Lucy: It is so nice!'], question: 'Lucy: What colour is your bike?', answer: 'My bike is blue and white.', wrong: [], pl: 'Lucy pyta o rower.', answerPl: 'Mój rower jest niebieski i biały.' },
  { lines: ['Teacher: Good morning, children!', 'Kuba: Good morning!', 'Teacher: Today we are talking about pets.', 'Kuba: I have a dog at home.', 'Teacher: That is nice!'], question: 'Teacher: What is your dog called?', answer: 'His name is Max.', wrong: [], pl: 'Na lekcji o zwierzętach.', answerPl: 'Ma na imię Max.' },
  { lines: ['Tom: Happy birthday, Kuba!', 'Kuba: Thank you, Tom!', 'Tom: This present is for you.', 'Kuba: Wow! A new football!', 'Tom: We can play in the park.'], question: 'Tom: Do you want to play now?', answer: 'Great idea! Let\'s go!', wrong: [], pl: 'Urodziny i nowa piłka.', answerPl: 'Świetny pomysł! Chodźmy!' },
  { lines: ['Shop assistant: Hello! Can I help you?', 'Kuba: Yes, I am looking for a present.', 'Shop assistant: Who is it for?', 'Kuba: It is for my sister. She likes animals.', 'Shop assistant: We have a soft teddy bear.'], question: 'Shop assistant: It is ten coins. Do you want it?', answer: 'Yes, I will take it.', wrong: [], pl: 'Zakupy – prezent dla siostry.', answerPl: 'Tak, wezmę go.' },
  { lines: ['Kuba: Excuse me, I am looking for the library.', 'Woman: It is not far from here.', 'Kuba: Can I walk there?', 'Woman: Yes. Go straight to the park.', 'Woman: Then turn right next to the school.'], question: 'Woman: Do you understand?', answer: 'Yes, thank you for your help.', wrong: [], pl: 'Droga do biblioteki.', answerPl: 'Tak, dziękuję za pomoc.' },
  { lines: ['Dad: Look out of the window, Kuba.', 'Kuba: Oh no, it is raining.', 'Dad: We cannot go to the beach today.', 'Kuba: What can we do at home?', 'Dad: We can cook or draw pictures.'], question: 'Dad: What do you want to do?', answer: 'I want to draw a castle.', wrong: [], pl: 'Pada, więc planujemy zabawę w domu.', answerPl: 'Chcę narysować zamek.' },
  { lines: ['Mum: Good morning! Did you sleep well?', 'Kuba: Yes, I did. I am hungry now.', 'Mum: There is bread, cheese and eggs.', 'Kuba: Can I have milk too?', 'Mum: Of course. The milk is in the fridge.'], question: 'Mum: Do you want eggs or cheese?', answer: 'Eggs, please. Thank you, Mum.', wrong: [], pl: 'Śniadanie.', answerPl: 'Poproszę jajka. Dziękuję, mamo.' },
];

export const LONG_DIALOGS_ES: Dialog[] = [
  { lines: ['Mamá: ¡Mira, Kuba! Los elefantes están allí.', 'Kuba: ¡Guau, son muy grandes!', 'Mamá: ¿Quieres ver también los monos?', 'Kuba: Sí, me encantan los monos.', 'Mamá: Pero primero podemos comer algo.'], question: 'Mamá: ¿Qué quieres comer?', answer: 'Un bocadillo de queso, por favor.', wrong: [], pl: 'W zoo mama pyta, co zjeść.', answerPl: 'Poproszę kanapkę z serem.' },
  { lines: ['Lucía: ¡Hola! Me llamo Lucía.', 'Kuba: Hola, Lucía. Soy Kuba.', 'Lucía: ¿Es tu bicicleta?', 'Kuba: Sí, es nueva.', 'Lucía: ¡Qué bonita es!'], question: 'Lucía: ¿De qué color es tu bicicleta?', answer: 'Mi bicicleta es azul y blanca.', wrong: [], pl: 'Lucía pyta o rower.', answerPl: 'Mój rower jest niebieski i biały.' },
  { lines: ['Profesor: ¡Buenos días, niños!', 'Kuba: ¡Buenos días!', 'Profesor: Hoy hablamos de las mascotas.', 'Kuba: Yo tengo un perro en casa.', 'Profesor: ¡Qué bien!'], question: 'Profesor: ¿Cómo se llama tu perro?', answer: 'Mi perro se llama Max.', wrong: [], pl: 'Na lekcji o zwierzętach.', answerPl: 'Mój pies ma na imię Max.' },
  { lines: ['Pablo: ¡Feliz cumpleaños, Kuba!', 'Kuba: ¡Gracias, Pablo!', 'Pablo: Este regalo es para ti.', 'Kuba: ¡Guau! ¡Una pelota nueva!', 'Pablo: Podemos jugar en el parque.'], question: 'Pablo: ¿Quieres jugar ahora?', answer: '¡Buena idea! ¡Vamos!', wrong: [], pl: 'Urodziny i nowa piłka.', answerPl: 'Świetny pomysł! Chodźmy!' },
  { lines: ['Vendedora: ¡Hola! ¿Puedo ayudarte?', 'Kuba: Sí, busco un regalo.', 'Vendedora: ¿Para quién es?', 'Kuba: Es para mi hermana. Le gustan los animales.', 'Vendedora: Tenemos un osito muy suave.'], question: 'Vendedora: Son diez monedas. ¿Lo quieres?', answer: 'Sí, me lo llevo.', wrong: [], pl: 'Zakupy – prezent dla siostry.', answerPl: 'Tak, biorę go.' },
  { lines: ['Kuba: Perdón, busco la biblioteca.', 'Señora: No está lejos de aquí.', 'Kuba: ¿Puedo ir andando?', 'Señora: Sí. Sigue recto hasta el parque.', 'Señora: Luego gira a la derecha, junto a la escuela.'], question: 'Señora: ¿Lo entiendes?', answer: 'Sí, gracias por tu ayuda.', wrong: [], pl: 'Droga do biblioteki.', answerPl: 'Tak, dziękuję za pomoc.' },
  { lines: ['Papá: Mira por la ventana, Kuba.', 'Kuba: ¡Oh, no! Está lloviendo.', 'Papá: Hoy no podemos ir a la playa.', 'Kuba: ¿Qué podemos hacer en casa?', 'Papá: Podemos cocinar o dibujar.'], question: 'Papá: ¿Qué quieres hacer?', answer: 'Quiero dibujar un castillo.', wrong: [], pl: 'Pada, więc planujemy zabawę w domu.', answerPl: 'Chcę narysować zamek.' },
  { lines: ['Mamá: ¡Buenos días! ¿Has dormido bien?', 'Kuba: Sí. Ahora tengo hambre.', 'Mamá: Hay pan, queso y huevos.', 'Kuba: ¿Puedo beber leche también?', 'Mamá: Claro. La leche está en la nevera.'], question: 'Mamá: ¿Quieres huevos o queso?', answer: 'Huevos, por favor. Gracias, mamá.', wrong: [], pl: 'Śniadanie.', answerPl: 'Poproszę jajka. Dziękuję, mamo.' },
];

/** praktyczne sytuacje (mistrz) */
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
  { pl: 'Idziesz spać.', es: 'Buenas noches.', wrong: ['Buenos días.', 'Tengo hambre.', 'La cuenta, por favor.'] },
  { pl: 'Kolega ma urodziny.', es: '¡Feliz cumpleaños!', wrong: ['¡Feliz Navidad!', '¡Hasta luego!', '¡Socorro!'] },
  { pl: 'Ktoś bardzo Ci pomógł.', es: '¡Muchas gracias!', wrong: ['¡Lo siento!', 'Tengo frío.', '¿Qué hora es?'] },
  { pl: 'Chcesz wiedzieć, gdzie jest toaleta.', es: '¿Dónde está el baño?', wrong: ['¿Cómo te llamas?', '¿Cuánto cuesta?', 'Me llamo Kuba.'] },
];

export const SITUATIONS_EN: { pl: string; en: string; wrong: string[] }[] = [
  { pl: 'Chcesz zamówić lody w kawiarni.', en: 'An ice cream, please.', wrong: ['I have a dog.', 'Good night!', 'My name is Kuba.'] },
  { pl: 'Chcesz zapytać, ile coś kosztuje.', en: 'How much is it?', wrong: ['What is your name?', 'Where is the toilet?', 'I am eight.'] },
  { pl: 'Nie rozumiesz i prosisz o powtórzenie.', en: 'Can you repeat that, please?', wrong: ['I am happy.', 'It is very big.', 'I like pizza.'] },
  { pl: 'Pytasz, gdzie jest dworzec.', en: 'Where is the station?', wrong: ['What time is it?', 'How much is it?', 'My name is Kuba.'] },
  { pl: 'Kolega ma urodziny.', en: 'Happy birthday!', wrong: ['Merry Christmas!', 'See you later!', 'Help!'] },
  { pl: 'Zgubiłeś się i prosisz o pomoc.', en: 'I am lost. Can you help me?', wrong: ['Good morning.', 'I want some water.', 'I like the cinema.'] },
  { pl: 'Ktoś bardzo Ci pomógł.', en: 'Thank you very much!', wrong: ['I am sorry!', 'I am cold.', 'What time is it?'] },
  { pl: 'Chcesz przeprosić, bo się spóźniłeś.', en: 'Sorry I am late.', wrong: ['Good morning, my friend.', 'I have a car.', 'I like the sun.'] },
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
  { text: 'Max is a little dog. He loves running in the garden. In the evening he sleeps next to the sofa.', pl: 'Max biega po ogrodzie, a wieczorem śpi obok kanapy.', question: 'Where does Max sleep?', answer: 'Next to the sofa', wrong: ['In the garden', 'On the bed', 'In a box'] },
  { text: 'Emma has ten crayons. She gives three crayons to her friend Olek.', pl: 'Emma daje koledze trzy kredki.', question: 'How many crayons does Emma have now?', answer: 'Seven', wrong: ['Three', 'Ten', 'Thirteen'] },
  { text: 'On Sunday the family goes to the zoo. They see a giraffe, two lions and a funny monkey. The monkey eats a banana.', pl: 'Rodzina w zoo ogląda zwierzęta.', question: 'What does the monkey eat?', answer: 'A banana', wrong: ['An apple', 'A carrot', 'A cake'] },
  { text: 'The bus is late today. Kuba walks to school with his mum. He is not late!', pl: 'Autobus się spóźnia, więc Kuba idzie pieszo.', question: 'How does Kuba get to school?', answer: 'He walks', wrong: ['By bus', 'By car', 'By bike'] },
];

export const STORIES_ES: Story[] = [
  { text: 'Ana tiene un gato negro. El gato se llama Luna y le gusta dormir en la ventana.', pl: 'Ana ma czarnego kota Lunę, który śpi na oknie.', question: '¿Cómo se llama el gato?', answer: 'Luna', wrong: ['Ana', 'Max', 'Sol'] },
  { text: 'Hoy es sábado. Pedro va al parque con su bicicleta y juega con sus amigos.', pl: 'W sobotę Pedro jedzie rowerem do parku.', question: '¿Adónde va Pedro?', answer: 'Al parque', wrong: ['A la escuela', 'A la playa', 'Al cine'] },
  { text: 'María compra pan y leche en la tienda. Después vuelve a casa.', pl: 'María kupuje chleb i mleko.', question: '¿Qué compra María?', answer: 'Pan y leche', wrong: ['Un libro', 'Una pelota', 'Un helado'] },
  { text: 'En mi familia somos cuatro: mi padre, mi madre, mi hermana y yo. Vivimos en una casa grande.', pl: 'W rodzinie jest czworo osób.', question: '¿Cuántas personas hay en la familia?', answer: 'Cuatro', wrong: ['Dos', 'Tres', 'Cinco'] },
  { text: 'Hace mucho calor. Luis come un helado de fresa y bebe agua fría.', pl: 'Jest gorąco; Luis je lody truskawkowe.', question: '¿Qué helado come Luis?', answer: 'De fresa', wrong: ['De limón', 'De chocolate', 'De vainilla'] },
  { text: 'Max es un perro pequeño. Le gusta correr en el jardín. Por la noche duerme al lado del sofá.', pl: 'Max biega po ogrodzie, a w nocy śpi obok kanapy.', question: '¿Dónde duerme Max?', answer: 'Al lado del sofá', wrong: ['En el jardín', 'En la cama', 'En una caja'] },
  { text: 'El domingo vamos al zoo. Vemos una jirafa, dos leones y un mono muy divertido. El mono come un plátano.', pl: 'W niedzielę w zoo małpka je banana.', question: '¿Qué come el mono?', answer: 'Un plátano', wrong: ['Una manzana', 'Una zanahoria', 'Un pastel'] },
  { text: 'Lucía tiene diez lápices. Le da tres lápices a su amigo Pablo.', pl: 'Lucía oddaje koledze trzy ołówki.', question: '¿Cuántos lápices tiene Lucía ahora?', answer: 'Siete', wrong: ['Tres', 'Diez', 'Trece'] },
];
