/**
 * Miejsca w mieście po polsku, angielsku i hiszpańsku (taksówka, paczki, skarby).
 * `id` to identyfikator budynku z config/buildings.ts. `need` – zdanie-zagadka dla wyższych poziomów.
 */
export interface PlaceDef {
  id: string;
  icon: string;
  pl: string;
  /** dopełniacz: „obok hotelu”, „blisko szkoły” */
  gen: string;
  /** „dokąd?” – tylko gdy nie „do + dopełniacz” (na dworzec, na pocztę) */
  to?: string;
  en: string;
  es: string;
  /** „chcę zrobić coś” – po angielsku i hiszpańsku, z tłumaczeniem */
  need: { pl: string; en: string; es: string };
}

export const PLACES: PlaceDef[] = [
  { id: 'school', icon: '🏫', pl: 'szkoła', gen: 'szkoły', en: 'the school', es: 'la escuela', need: { pl: 'Chcę się uczyć.', en: 'I want to learn.', es: 'Quiero aprender.' } },
  { id: 'library', icon: '📚', pl: 'biblioteka', gen: 'biblioteki', en: 'the library', es: 'la biblioteca', need: { pl: 'Chcę wypożyczyć książkę.', en: 'I want to borrow a book.', es: 'Quiero pedir un libro prestado.' } },
  { id: 'hospital', icon: '🏥', pl: 'szpital', gen: 'szpitala', en: 'the hospital', es: 'el hospital', need: { pl: 'Boli mnie brzuch.', en: 'I have a tummy ache.', es: 'Me duele la barriga.' } },
  { id: 'cinema', icon: '🎬', pl: 'kino', gen: 'kina', en: 'the cinema', es: 'el cine', need: { pl: 'Chcę obejrzeć film.', en: 'I want to watch a film.', es: 'Quiero ver una película.' } },
  { id: 'museum', icon: '🏛️', pl: 'muzeum', gen: 'muzeum', en: 'the museum', es: 'el museo', need: { pl: 'Chcę zobaczyć stare rzeczy.', en: 'I want to see old things.', es: 'Quiero ver cosas antiguas.' } },
  { id: 'bank', icon: '🏦', pl: 'bank', gen: 'banku', en: 'the bank', es: 'el banco', need: { pl: 'Muszę wpłacić pieniądze.', en: 'I need to save my money.', es: 'Necesito guardar mi dinero.' } },
  { id: 'train_station', icon: '🚉', pl: 'dworzec', gen: 'dworca', to: 'na dworzec', en: 'the train station', es: 'la estación de tren', need: { pl: 'Chcę pojechać pociągiem.', en: 'I want to take a train.', es: 'Quiero tomar un tren.' } },
  { id: 'supermarket', icon: '🛒', pl: 'supermarket', gen: 'supermarketu', en: 'the supermarket', es: 'el supermercado', need: { pl: 'Muszę zrobić zakupy.', en: 'I need to buy food.', es: 'Necesito comprar comida.' } },
  { id: 'bakery', icon: '🥖', pl: 'piekarnia', gen: 'piekarni', en: 'the bakery', es: 'la panadería', need: { pl: 'Chcę kupić chleb.', en: 'I want to buy bread.', es: 'Quiero comprar pan.' } },
  { id: 'toyshop', icon: '🧸', pl: 'sklep z zabawkami', gen: 'sklepu z zabawkami', en: 'the toy shop', es: 'la juguetería', need: { pl: 'Chcę kupić zabawkę.', en: 'I want to buy a toy.', es: 'Quiero comprar un juguete.' } },
  { id: 'icecream', icon: '🍦', pl: 'lodziarnia', gen: 'lodziarni', en: 'the ice cream shop', es: 'la heladería', need: { pl: 'Mam ochotę na lody.', en: 'I would like some ice cream.', es: 'Me apetece un helado.' } },
  { id: 'town_hall', icon: '🏢', pl: 'ratusz', gen: 'ratusza', en: 'the town hall', es: 'el ayuntamiento', need: { pl: 'Mam spotkanie z burmistrzem.', en: 'I have to meet the mayor.', es: 'Tengo que ver al alcalde.' } },
  { id: 'fire_station', icon: '🚒', pl: 'straż pożarna', gen: 'straży pożarnej', en: 'the fire station', es: 'el parque de bomberos', need: { pl: 'Chcę zobaczyć wóz strażacki.', en: 'I want to see the fire engine.', es: 'Quiero ver el camión de bomberos.' } },
  { id: 'hotel', icon: '🏨', pl: 'hotel', gen: 'hotelu', en: 'the hotel', es: 'el hotel', need: { pl: 'Chcę przenocować.', en: 'I need a room for the night.', es: 'Necesito una habitación.' } },
  { id: 'post_office', icon: '📮', pl: 'poczta', gen: 'poczty', to: 'na pocztę', en: 'the post office', es: 'la oficina de correos', need: { pl: 'Chcę wysłać list.', en: 'I want to send a letter.', es: 'Quiero enviar una carta.' } },
  { id: 'cafe', icon: '☕', pl: 'kawiarnia', gen: 'kawiarni', en: 'the café', es: 'la cafetería', need: { pl: 'Chcę się napić kakao.', en: 'I would like a hot chocolate.', es: 'Quiero un chocolate caliente.' } },
];

/** „do hotelu”, „na dworzec” */
export const toPlace = (p: PlaceDef): string => p.to ?? `do ${p.gen}`;

export const placeById = (id: string): PlaceDef | undefined => PLACES.find((p) => p.id === id);
