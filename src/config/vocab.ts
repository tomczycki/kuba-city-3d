/**
 * Słownictwo do misji językowych. Aby dodać słówka – dopisz wiersze do tabeli RAW.
 * Format wiersza:  emoji | polski | angielski | hiszpański | kategoria | rodzaj hiszp. (m/f/-) | poziom (0–3)
 * Poziom = najniższy poziom trudności, na którym słówko się pojawia (0 łatwy … 3 mistrz).
 */
export type WordCat = 'animals' | 'food' | 'colors' | 'things' | 'nature' | 'family' | 'numbers' | 'body' | 'clothes' | 'places' | 'school' | 'weather' | 'verbs' | 'jobs';

export interface Word {
  emoji: string;
  pl: string;
  en: string;
  es: string;
  cat: WordCat;
  /** rodzaj słowa hiszpańskiego: m, f lub '' (brak rodzajnika) */
  g: 'm' | 'f' | '';
  /** najniższy poziom trudności (0–3) */
  tier: number;
}

const CATS: Record<string, WordCat> = { a: 'animals', f: 'food', c: 'colors', t: 'things', n: 'nature', m: 'family', '#': 'numbers', b: 'body', l: 'clothes', p: 'places', s: 'school', w: 'weather', v: 'verbs', j: 'jobs' };

const RAW = `
🔴|czerwony|red|rojo|c|-|0
🔵|niebieski|blue|azul|c|-|0
🟢|zielony|green|verde|c|-|0
🟡|żółty|yellow|amarillo|c|-|0
⚫|czarny|black|negro|c|-|0
⚪|biały|white|blanco|c|-|0
🟠|pomarańczowy|orange|naranja|c|-|0
🟣|fioletowy|purple|morado|c|-|0
🟤|brązowy|brown|marrón|c|-|0
🌸|różowy|pink|rosa|c|-|0
🐶|pies|dog|perro|a|m|0
🐱|kot|cat|gato|a|m|0
🐴|koń|horse|caballo|a|m|0
🐟|ryba|fish|pez|a|m|0
🐦|ptak|bird|pájaro|a|m|0
🐰|królik|rabbit|conejo|a|m|0
🐮|krowa|cow|vaca|a|f|0
🐷|świnia|pig|cerdo|a|m|0
🐑|owca|sheep|oveja|a|f|0
🦆|kaczka|duck|pato|a|m|0
🐸|żaba|frog|rana|a|f|0
🐭|mysz|mouse|ratón|a|m|0
🦁|lew|lion|león|a|m|0
🐵|małpa|monkey|mono|a|m|0
🐘|słoń|elephant|elefante|a|m|1
🐻|niedźwiedź|bear|oso|a|m|1
🐯|tygrys|tiger|tigre|a|m|1
🦒|żyrafa|giraffe|jirafa|a|f|1
🐢|żółw|turtle|tortuga|a|f|1
🦋|motyl|butterfly|mariposa|a|f|1
🐝|pszczoła|bee|abeja|a|f|1
🐧|pingwin|penguin|pingüino|a|m|1
🦓|zebra|zebra|cebra|a|f|2
🐬|delfin|dolphin|delfín|a|m|2
🦉|sowa|owl|búho|a|m|2
🐍|wąż|snake|serpiente|a|f|2
1️⃣|jeden|one|uno|#|-|0
2️⃣|dwa|two|dos|#|-|0
3️⃣|trzy|three|tres|#|-|0
4️⃣|cztery|four|cuatro|#|-|0
5️⃣|pięć|five|cinco|#|-|0
6️⃣|sześć|six|seis|#|-|0
7️⃣|siedem|seven|siete|#|-|0
8️⃣|osiem|eight|ocho|#|-|0
9️⃣|dziewięć|nine|nueve|#|-|0
🔟|dziesięć|ten|diez|#|-|0
🏠|dom|house|casa|t|f|0
🚗|samochód|car|coche|t|m|0
📖|książka|book|libro|t|m|0
⚽|piłka|ball|pelota|t|f|0
🚲|rower|bike|bicicleta|t|f|0
🪑|krzesło|chair|silla|t|f|0
🛏️|łóżko|bed|cama|t|f|0
🚪|drzwi|door|puerta|t|f|0
🔑|klucz|key|llave|t|f|0
📱|telefon|phone|teléfono|t|m|0
⏰|zegar|clock|reloj|t|m|0
☂️|parasol|umbrella|paraguas|t|m|0
🎩|kapelusz|hat|sombrero|t|m|0
🧸|miś|teddy bear|osito|t|m|1
🎈|balon|balloon|globo|t|m|1
✏️|ołówek|pencil|lápiz|s|m|1
🎒|plecak|backpack|mochila|s|f|1
✂️|nożyczki|scissors|tijeras|s|f|1
🖊️|długopis|pen|bolígrafo|s|m|1
📝|zeszyt|notebook|cuaderno|s|m|1
🏫|szkoła|school|escuela|p|f|1
🍎|jabłko|apple|manzana|f|f|1
🍌|banan|banana|plátano|f|m|1
🍞|chleb|bread|pan|f|m|1
🥛|mleko|milk|leche|f|f|1
🧀|ser|cheese|queso|f|m|1
🍕|pizza|pizza|pizza|f|f|1
🍦|lody|ice cream|helado|f|m|1
🍓|truskawka|strawberry|fresa|f|f|1
🥕|marchewka|carrot|zanahoria|f|f|1
💧|woda|water|agua|f|f|1
🍇|winogrona|grapes|uvas|f|f|1
🍉|arbuz|watermelon|sandía|f|f|1
🍪|ciastko|cookie|galleta|f|f|1
🥚|jajko|egg|huevo|f|m|1
🍚|ryż|rice|arroz|f|m|1
🍫|czekolada|chocolate|chocolate|f|m|1
🍅|pomidor|tomato|tomate|f|m|1
🧃|sok|juice|zumo|f|m|1
🍗|kurczak|chicken|pollo|f|m|2
🥪|kanapka|sandwich|bocadillo|f|m|2
🍰|ciasto|cake|pastel|f|m|2
👩|mama|mother|madre|m|f|1
👨|tata|father|padre|m|m|1
👧|dziewczynka|girl|niña|m|f|1
👦|chłopiec|boy|niño|m|m|1
👵|babcia|grandmother|abuela|m|f|1
👴|dziadek|grandfather|abuelo|m|m|1
👶|dziecko|baby|bebé|m|m|1
👫|przyjaciel|friend|amigo|m|m|1
🌳|drzewo|tree|árbol|n|m|1
☀️|słońce|sun|sol|n|m|1
🌙|księżyc|moon|luna|n|f|1
⭐|gwiazda|star|estrella|n|f|1
🌷|kwiat|flower|flor|n|f|1
🌊|morze|sea|mar|n|m|1
⛰️|góra|mountain|montaña|n|f|1
🏖️|plaża|beach|playa|n|f|1
🌧️|deszcz|rain|lluvia|w|f|2
❄️|śnieg|snow|nieve|w|f|2
💨|wiatr|wind|viento|w|m|2
☁️|chmura|cloud|nube|w|f|2
🌈|tęcza|rainbow|arcoíris|w|m|2
👁️|oko|eye|ojo|b|m|1
👃|nos|nose|nariz|b|f|1
👄|usta|mouth|boca|b|f|1
👂|ucho|ear|oreja|b|f|1
✋|ręka|hand|mano|b|f|1
🦶|stopa|foot|pie|b|m|1
🦷|ząb|tooth|diente|b|m|2
💪|ramię|arm|brazo|b|m|2
👕|koszulka|T-shirt|camiseta|l|f|2
👖|spodnie|trousers|pantalones|l|m|2
👟|but|shoe|zapato|l|m|2
🧦|skarpetka|sock|calcetín|l|m|2
🧢|czapka|cap|gorra|l|f|2
🧥|kurtka|jacket|chaqueta|l|f|2
👗|sukienka|dress|vestido|l|m|2
🧤|rękawiczka|glove|guante|l|m|2
🏥|szpital|hospital|hospital|p|m|2
📚|biblioteka|library|biblioteca|p|f|2
🏪|sklep|shop|tienda|p|f|2
🏞️|park|park|parque|p|m|2
🚉|dworzec|station|estación|p|f|2
🏨|hotel|hotel|hotel|p|m|2
🎬|kino|cinema|cine|p|m|2
⛽|stacja benzynowa|petrol station|gasolinera|p|f|2
☕|kawiarnia|café|cafetería|p|f|2
🏃|biegać|run|correr|v|-|2
🍽️|jeść|eat|comer|v|-|2
😴|spać|sleep|dormir|v|-|2
🏊|pływać|swim|nadar|v|-|2
🎤|śpiewać|sing|cantar|v|-|2
💃|tańczyć|dance|bailar|v|-|2
🎮|grać|play|jugar|v|-|2
🥤|pić|drink|beber|v|-|2
🤸|skakać|jump|saltar|v|-|2
📃|czytać|read|leer|v|-|2
🧑‍⚕️|lekarz|doctor|médico|j|m|3
🧑‍🏫|nauczyciel|teacher|profesor|j|m|3
🧑‍🚒|strażak|firefighter|bombero|j|m|3
🧑‍🍳|kucharz|cook|cocinero|j|m|3
🧑‍✈️|pilot|pilot|piloto|j|m|3
🧑‍🌾|rolnik|farmer|granjero|j|m|3
🧑‍🔧|mechanik|mechanic|mecánico|j|m|3
👮|policjant|police officer|policía|j|m|3
🎨|malarz|painter|pintor|j|m|3
🧁|piekarz|baker|panadero|j|m|3
🚌|autobus|bus|autobús|t|m|1
🚆|pociąg|train|tren|t|m|1
✈️|samolot|plane|avión|t|m|1
🚢|statek|ship|barco|t|m|1
🪟|okno|window|ventana|t|f|1
📺|telewizor|TV|televisión|t|f|1
🖥️|komputer|computer|ordenador|t|m|1
🚕|taksówka|taxi|taxi|t|m|2
🚚|ciężarówka|truck|camión|t|m|2
🏍️|motocykl|motorbike|moto|t|f|2
🚁|helikopter|helicopter|helicóptero|t|m|2
🚦|sygnalizator|traffic lights|semáforo|t|m|2
🛁|wanna|bathtub|bañera|t|f|2
🪥|szczoteczka do zębów|toothbrush|cepillo de dientes|t|m|2
🧹|miotła|broom|escoba|t|f|3
🗺️|mapa|map|mapa|s|m|2
📏|linijka|ruler|regla|s|f|2
🖍️|kredka|crayon|cera|s|f|2
🏦|bank|bank|banco|p|m|2
🏛️|muzeum|museum|museo|p|m|2
🏰|zamek|castle|castillo|p|m|2
🌉|most|bridge|puente|p|m|2
🛝|plac zabaw|playground|parque infantil|p|m|2
🍐|gruszka|pear|pera|f|f|2
🍋|cytryna|lemon|limón|f|m|2
🥔|ziemniak|potato|patata|f|f|2
🥗|sałatka|salad|ensalada|f|f|2
🍲|zupa|soup|sopa|f|f|2
🥩|mięso|meat|carne|f|f|2
🍑|brzoskwinia|peach|melocotón|f|m|3
🍯|miód|honey|miel|f|f|3
🦊|lis|fox|zorro|a|m|2
🐺|wilk|wolf|lobo|a|m|2
🐳|wieloryb|whale|ballena|a|f|2
🐜|mrówka|ant|hormiga|a|f|3
🐊|krokodyl|crocodile|cocodrilo|a|m|3
🌲|las|forest|bosque|n|m|2
🍃|liść|leaf|hoja|n|f|2
🔥|ogień|fire|fuego|n|m|2
🏝️|wyspa|island|isla|n|f|3
🌋|wulkan|volcano|volcán|n|m|3
⛈️|burza|storm|tormenta|w|f|2
🌫️|mgła|fog|niebla|w|f|3
❤️|serce|heart|corazón|b|m|2
🦵|noga|leg|pierna|b|f|2
👆|palec|finger|dedo|b|m|2
🧠|mózg|brain|cerebro|b|m|3
✍️|pisać|write|escribir|v|-|2
🖌️|malować|paint|pintar|v|-|2
🚶|chodzić|walk|caminar|v|-|2
🎧|słuchać|listen|escuchar|v|-|2
🗣️|mówić|speak|hablar|v|-|2
👀|patrzeć|look|mirar|v|-|2
😂|śmiać się|laugh|reír|v|-|2
🤗|przytulać|hug|abrazar|v|-|2
`;

export const VOCAB: Word[] = RAW.trim()
  .split('\n')
  .map((line) => {
    const [emoji, pl, en, es, c, g, tier] = line.split('|');
    return { emoji, pl, en, es, cat: CATS[c], g: g === '-' ? '' : (g as 'm' | 'f'), tier: Number(tier) };
  });

/** słówka dostępne na danym poziomie (0–3) */
export const vocabFor = (level: number): Word[] => VOCAB.filter((w) => w.tier <= level);

const article = (en: string): string => (/^[aeiou]/i.test(en) ? 'an' : 'a');

/** biernik (po „Widzę …” i „Spójrz na …”) – tylko gdy inny niż mianownik */
const ACC_PL = 'pies:psa,kot:kota,koń:konia,ryba:rybę,ptak:ptaka,królik:królika,krowa:krowę,świnia:świnię,owca:owcę,kaczka:kaczkę,żaba:żabę,lew:lwa,małpa:małpę,słoń:słonia,niedźwiedź:niedźwiedzia,tygrys:tygrysa,żyrafa:żyrafę,żółw:żółwia,motyl:motyla,pszczoła:pszczołę,pingwin:pingwina,zebra:zebrę,delfin:delfina,sowa:sowę,wąż:węża,lis:lisa,wilk:wilka,wieloryb:wieloryba,mrówka:mrówkę,krokodyl:krokodyla,książka:książkę,piłka:piłkę,miś:misia,taksówka:taksówkę,ciężarówka:ciężarówkę,wanna:wannę,szczoteczka do zębów:szczoteczkę do zębów,miotła:miotłę,mapa:mapę,linijka:linijkę,kredka:kredkę,szkoła:szkołę,biblioteka:bibliotekę,kawiarnia:kawiarnię,stacja benzynowa:stację benzynową,banan:banana,pizza:pizzę,truskawka:truskawkę,marchewka:marchewkę,woda:wodę,czekolada:czekoladę,pomidor:pomidora,kurczak:kurczaka,kanapka:kanapkę,arbuz:arbuza,gruszka:gruszkę,cytryna:cytrynę,ziemniak:ziemniaka,sałatka:sałatkę,zupa:zupę,brzoskwinia:brzoskwinię,mama:mamę,tata:tatę,dziewczynka:dziewczynkę,chłopiec:chłopca,babcia:babcię,dziadek:dziadka,przyjaciel:przyjaciela,gwiazda:gwiazdę,góra:górę,plaża:plażę,chmura:chmurę,tęcza:tęczę,wyspa:wyspę,burza:burzę,mgła:mgłę,ręka:rękę,stopa:stopę,noga:nogę,koszulka:koszulkę,skarpetka:skarpetkę,czapka:czapkę,kurtka:kurtkę,sukienka:sukienkę,rękawiczka:rękawiczkę';
export const ACC: Record<string, string> = Object.fromEntries(ACC_PL.split(',').map((x) => x.split(':')));
/** narzędnik zawodów („Chcę być …”) */
const INS: Record<string, string> = { lekarz: 'lekarzem', nauczyciel: 'nauczycielem', strażak: 'strażakiem', kucharz: 'kucharzem', pilot: 'pilotem', rolnik: 'rolnikiem', mechanik: 'mechanikiem', policjant: 'policjantem', malarz: 'malarzem', piekarz: 'piekarzem' };

/** polskie tłumaczenie zdania z `sentenceFor` */
export function sentencePl(w: Word, lang: 'en' | 'es'): string {
  switch (w.cat) {
    case 'colors':
      return `Samochód jest ${w.pl}.`;
    case 'numbers':
      return `To jest liczba ${w.pl}.`;
    case 'verbs':
      return w.pl.endsWith(' się') ? `Lubię się ${w.pl.slice(0, -4)}.` : `Lubię ${w.pl}.`;
    case 'jobs':
      return `Chcę być ${INS[w.pl] ?? w.pl}.`;
    default: {
      const acc = ACC[w.pl] ?? w.pl;
      return lang === 'en' ? `Spójrz na ${acc}!` : `Widzę ${acc}.`;
    }
  }
}

/** rodzajnik hiszpański; wyjątki: liczba mnoga i „el agua” (rodzaj żeński, ale „el”) */
const ES_ART: Record<string, string> = { tijeras: 'las', uvas: 'las', pantalones: 'los', agua: 'el' };
export const esArticle = (w: Word): string => ES_ART[w.es] ?? (w.g === 'f' ? 'la' : 'el');

/** proste zdanie z użyciem słówka (do odsłuchu w kontekście) */
export function sentenceFor(w: Word, lang: 'en' | 'es'): string {
  if (lang === 'en') {
    switch (w.cat) {
      case 'colors':
        return `The car is ${w.en}.`;
      case 'numbers':
        return `The number is ${w.en}.`;
      case 'verbs':
        return `I like to ${w.en}.`;
      case 'jobs':
        return `I want to be ${article(w.en)} ${w.en}.`;
      default:
        return `Look at the ${w.en}!`;
    }
  }
  switch (w.cat) {
    case 'colors':
      return `El coche es ${w.es}.`;
    case 'numbers':
      return `Es el número ${w.es}.`;
    case 'verbs':
      return `Me gusta ${w.es}.`;
    case 'jobs':
      return `Quiero ser ${w.es}.`;
    case 'family': {
      // przed osobą po hiszpańsku stoi „a”: „Veo a la madre”, „Veo al niño” (a + el = al)
      const art = esArticle(w);
      return art === 'el' ? `Veo al ${w.es}.` : `Veo a ${art} ${w.es}.`;
    }
    default:
      return `Veo ${esArticle(w)} ${w.es}.`;
  }
}
