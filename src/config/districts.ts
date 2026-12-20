/**
 * Dzielnice (bloki 4×4). Każdy blok to kwadrat 84×84 m między ulicami.
 * Aby dodać nową dzielnicę lub zmienić układ: edytuj wpisy poniżej.
 *   i – kolumna bloku 0..3 (zachód→wschód), j – rząd 0..3 (południe→północ)
 *   rows – listy budynków wzdłuż boków N/S/W/E (fronty zwrócone do ulicy)
 *   yard – co wypełnia środek bloku
 */
export type Yard = 'park' | 'garden' | 'plaza' | 'fountain' | 'market' | 'playground' | 'sports' | 'parking' | 'none';

export interface BlockLayout {
  i: number;
  j: number;
  name: string;
  kind: 'residential' | 'commercial' | 'downtown' | 'civic' | 'industrial' | 'sport' | 'park' | 'plaza';
  rows: { N?: string[]; S?: string[]; W?: string[]; E?: string[] };
  yard: Yard;
}

export const BLOCKS: BlockLayout[] = [
  // --- północ ---
  { i: 0, j: 3, name: 'Zielone Osiedle', kind: 'residential', yard: 'garden',
    rows: { N: ['house_small', 'house_modern', 'villa', 'house_small', 'house_modern'], S: ['villa', 'house_small', 'house_small', 'house_modern', 'house_small'], W: ['house_small', 'house_small', 'villa'], E: ['house_modern', 'house_small', 'house_small'] } },
  { i: 1, j: 3, name: 'Rynek Handlowy', kind: 'commercial', yard: 'market',
    rows: { N: ['supermarket', 'bakery', 'icecream', 'toyshop'], S: ['cafe', 'cinema', 'bakery', 'icecream'] } },
  { i: 2, j: 3, name: 'Szkolna', kind: 'civic', yard: 'playground',
    rows: { N: ['school', 'post_office'], S: ['house_small', 'house_modern', 'house_small', 'villa'] } },
  { i: 3, j: 3, name: 'Park Północny', kind: 'park', yard: 'park', rows: {} },
  // --- druga linia ---
  { i: 0, j: 2, name: 'Kamieniczki', kind: 'residential', yard: 'garden',
    rows: { N: ['townhouse', 'townhouse', 'townhouse', 'townhouse', 'townhouse', 'townhouse', 'townhouse'], S: ['apartment', 'apartment'], W: ['house_small', 'house_small'], E: ['house_modern', 'villa'] } },
  { i: 1, j: 2, name: 'Śródmieście Północ', kind: 'downtown', yard: 'plaza',
    rows: { N: ['skyscraper_glass', 'office_block', 'hotel'], S: ['bank', 'skyscraper_stepped', 'tower_round'] } },
  { i: 2, j: 2, name: 'Śródmieście Wschód', kind: 'downtown', yard: 'plaza',
    rows: { N: ['office_block', 'skyscraper_glass', 'apartment_tall'], S: ['hotel', 'skyscraper_stepped', 'bank'] } },
  { i: 3, j: 2, name: 'Osiedle Wschodnie', kind: 'residential', yard: 'garden',
    rows: { N: ['apartment', 'apartment_tall'], S: ['apartment_tall', 'apartment'], W: ['house_small'], E: ['house_modern', 'house_small'] } },
  // --- pierwsza linia ---
  { i: 0, j: 1, name: 'Dzielnica Przemysłowa', kind: 'industrial', yard: 'parking',
    rows: { N: ['factory', 'warehouse'], S: ['gas_station', 'warehouse'] } },
  { i: 1, j: 1, name: 'Centrum Miasta', kind: 'civic', yard: 'fountain',
    rows: { N: ['town_hall', 'library'], S: ['museum', 'post_office'] } },
  { i: 2, j: 1, name: 'Plac Centralny', kind: 'plaza', yard: 'fountain', rows: { N: ['cafe', 'bakery'], S: ['icecream', 'toyshop', 'cafe'] } },
  { i: 3, j: 1, name: 'Szpitalna', kind: 'civic', yard: 'garden',
    rows: { N: ['hospital', 'fire_station'], S: ['house_modern', 'house_small', 'villa', 'house_small'] } },
  // --- południe ---
  { i: 0, j: 0, name: 'Sportowa', kind: 'sport', yard: 'sports', rows: { N: ['sports_hall'] } },
  { i: 1, j: 0, name: 'Warsztaty', kind: 'industrial', yard: 'parking',
    rows: { N: ['garage', 'toyshop', 'bakery'], S: ['workshop', 'warehouse'] } },
  { i: 2, j: 0, name: 'Dworzec', kind: 'plaza', yard: 'plaza', rows: { N: ['train_station'], S: ['gas_station'] } },
  { i: 3, j: 0, name: 'Park Południowy', kind: 'park', yard: 'park', rows: {} },
];
