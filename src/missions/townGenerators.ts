/** Misje w mieście: zakupy u pani Basi (liczenie pieniędzy) i znaki oraz przepisy u policjanta Pawła. */
import { pick, randInt, shuffle, type RNG } from '../core/rng';
import type { SignKind } from '../gfx/roadSigns';
import { finish, typedAnswer } from './finish';
import type { Generator, Question } from './generators';

// ====================================================================== SKLEP
interface Goods {
  e: string;
  /** 1 / 2–4 / 5+ */
  f: [string, string, string];
  /** typowe ceny w zł */
  p: number[];
}

const GOODS: Goods[] = [
  { e: '🍎', f: ['jabłko', 'jabłka', 'jabłek'], p: [1, 2, 3] },
  { e: '🥖', f: ['bułka', 'bułki', 'bułek'], p: [1, 2] },
  { e: '🍞', f: ['chleb', 'chleby', 'chlebów'], p: [4, 5, 6] },
  { e: '🧀', f: ['kawałek sera', 'kawałki sera', 'kawałków sera'], p: [5, 6, 8] },
  { e: '🍭', f: ['lizak', 'lizaki', 'lizaków'], p: [2, 3] },
  { e: '🍦', f: ['lód', 'lody', 'lodów'], p: [4, 5, 6] },
  { e: '🍫', f: ['czekolada', 'czekolady', 'czekolad'], p: [5, 6, 7] },
  { e: '🍌', f: ['banan', 'banany', 'bananów'], p: [2, 3] },
  { e: '🧃', f: ['sok', 'soki', 'soków'], p: [3, 4, 5] },
  { e: '🍪', f: ['ciastko', 'ciastka', 'ciastek'], p: [2, 3, 4] },
  { e: '📓', f: ['zeszyt', 'zeszyty', 'zeszytów'], p: [3, 4, 6] },
  { e: '🧸', f: ['miś', 'misie', 'misiów'], p: [15, 18, 20] },
  { e: '🚙', f: ['autko', 'autka', 'autek'], p: [8, 12, 15] },
  { e: '⚽', f: ['piłka', 'piłki', 'piłek'], p: [10, 14, 18] },
];

/** polska liczba mnoga: 1 lizak, 3 lizaki, 5 lizaków */
export function plural(n: number, f: [string, string, string]): string {
  if (n === 1) return f[0];
  const d = n % 10,
    t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? f[1] : f[2];
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** 450 → „4,50 zł”, 500 → „5 zł” */
export const zl = (grosze: number): string => (grosze % 100 ? `${(grosze / 100).toFixed(2).replace('.', ',')} zł` : `${grosze / 100} zł`);

/** odpowiedzi w złotówkach: typowe pomyłki (o 1, 2, 10 zł albo o grosze); `below` – np. reszta musi być mniejsza niż zapłacona kwota */
function moneyQuestion(rng: RNG, grosze: number, base: Omit<Question, 'options' | 'answer'>, below = Infinity): Question {
  const near = grosze % 100 ? [-10, 10, -50, 50, -100, 100, -200, -150, 150] : [-100, 100, -200, 200, -1000, 1000, 500, -300, 300, -400, -500];
  const wrong = shuffle(rng, near)
    .map((d) => grosze + d)
    .filter((v) => v > 0 && v < below)
    .slice(0, 3);
  return finish(rng, zl(grosze), wrong.map(zl), base);
}

const priceTag = (g: Goods, zlote: number) => `${g.e} ${g.f[0]} – ${zlote} zł`;

/** dwa różne towary */
function two(rng: RNG): [Goods, Goods] {
  const [a, b] = shuffle(rng, GOODS);
  return [a, b];
}

const shopRaw: Generator = (rng, level, index) => {
  const kinds = [
    ['change', 'sum', 'enough', 'change'],
    ['multi', 'sum3', 'change', 'multi'],
    ['howmany', 'multi', 'cheaper', 'change'],
    ['grosze', 'gratis', 'half', 'grosze'],
  ][level];
  const kind = kinds[(index + randInt(rng, 0, kinds.length - 1)) % kinds.length];
  const g = pick(rng, GOODS);
  const p = pick(rng, g.p);

  switch (kind) {
    case 'change': {
      const pay = [10, 20, 50, 50][level] ?? 20;
      const [a, b] = two(rng);
      const cost = level === 0 ? Math.min(pay - 1, pick(rng, g.p)) : pick(rng, a.p) + pick(rng, b.p) * (level >= 2 ? randInt(rng, 2, 4) : 1);
      if (cost >= pay) return shopRaw(rng, level, index + 1);
      const what = level === 0 ? `${cap(g.f[0])} za ${cost} zł` : `Zakupy za ${cost} zł`;
      return moneyQuestion(rng, (pay - cost) * 100, {
        big: `${level === 0 ? g.e : '🛒'} ${cost} zł  💵 ${pay} zł`,
        bigIsText: true,
        prompt: `${what}. Płacisz ${pay} zł. Ile reszty dostaniesz?`,
        hint: `Reszta to ${pay} zł minus ${cost} zł. Możesz doliczać od ${cost} do ${pay}.`,
        explain: `${pay} zł − ${cost} zł = ${pay - cost} zł reszty.`,
        key: `change:${g.f[0]}:${cost}:${pay}`,
      }, pay * 100);
    }
    case 'sum': {
      const [a, b] = two(rng);
      const x = pick(rng, a.p),
        y = pick(rng, b.p);
      if (x + y > 20) return shopRaw(rng, level, index + 1);
      return moneyQuestion(rng, (x + y) * 100, {
        big: `${a.e} ${x} zł + ${b.e} ${y} zł`,
        bigIsText: true,
        prompt: `${cap(a.f[0])} kosztuje ${x} zł, a ${b.f[0]} – ${y} zł. Ile płacisz razem?`,
        hint: `Dodaj ${x} i ${y}.`,
        explain: `${x} zł + ${y} zł = ${x + y} zł.`,
        key: `sum:${a.f[0]}:${x}:${b.f[0]}:${y}`,
      });
    }
    case 'sum3': {
      const [a, b, c] = shuffle(rng, GOODS);
      const x = pick(rng, a.p),
        y = pick(rng, b.p),
        z = pick(rng, c.p);
      return moneyQuestion(rng, (x + y + z) * 100, {
        big: `${a.e} ${x} + ${b.e} ${y} + ${c.e} ${z}`,
        bigIsText: true,
        prompt: `Na liście zakupów: ${a.f[0]} za ${x} zł, ${b.f[0]} za ${y} zł i ${c.f[0]} za ${z} zł. Ile razem?`,
        hint: `Najpierw ${x} + ${y} = ${x + y}. Potem dodaj ${z}.`,
        explain: `${x} + ${y} + ${z} = ${x + y + z} zł.`,
        key: `sum3:${x}:${y}:${z}:${a.f[0]}`,
      });
    }
    case 'enough': {
      // tylko jeden towar na półce mieści się w kieszeni
      const money = randInt(rng, 4, 9);
      const cheap = pick(rng, GOODS.filter((x) => x.p.some((v) => v <= money)));
      const price = pick(rng, cheap.p.filter((v) => v <= money));
      const wrong = shuffle(rng, GOODS.filter((x) => x !== cheap))
        .slice(0, 3)
        .map((x) => priceTag(x, pick(rng, x.p.filter((v) => v > money)) ?? money + randInt(rng, 1, 6)));
      return finish(rng, priceTag(cheap, price), wrong, {
        big: `👛 ${money} zł`,
        bigIsText: true,
        prompt: `Masz ${money} zł. Na co Ci wystarczy?`,
        hint: `Szukaj ceny, która nie jest większa niż ${money} zł.`,
        explain: `${price} zł to nie więcej niż ${money} zł. Dobra odpowiedź: ${cheap.f[0]}.`,
        key: `enough:${money}:${cheap.f[0]}:${price}`,
      });
    }
    case 'multi': {
      const n = randInt(rng, 2, level >= 2 ? 9 : 5);
      const price = level >= 2 ? randInt(rng, 3, 9) : pick(rng, [2, 3, 5, 10]);
      return moneyQuestion(rng, n * price * 100, {
        big: `${g.e.repeat(Math.min(n, 5))} po ${price} zł`,
        bigIsText: true,
        prompt: `Kupujesz ${n} ${plural(n, g.f)} po ${price} zł. Ile płacisz?`,
        hint: `${n} razy po ${price} zł.`,
        explain: `${n} × ${price} zł = ${n * price} zł.`,
        key: `multi:${n}:${price}:${g.f[0]}`,
      });
    }
    case 'howmany': {
      const price = randInt(rng, 3, 8);
      const k = randInt(rng, 3, 8);
      const money = price * k + randInt(rng, 0, price - 1);
      const opts = [k, k + 1, k - 1, k + 2].filter((v) => v > 0).map((v) => `${v}`);
      return finish(rng, opts[0], opts.slice(1), {
        big: `👛 ${money} zł  ${g.e} ${price} zł`,
        bigIsText: true,
        prompt: `Masz ${money} zł. Jedna rzecz (${g.f[0]}) kosztuje ${price} zł. Ile takich kupisz najwięcej?`,
        hint: `Ile razy ${price} mieści się w ${money}?`,
        explain: `${k} × ${price} = ${k * price} zł. ${money - k * price ? `Zostanie ${money - k * price} zł.` : 'Wydasz wszystko.'}`,
        key: `howmany:${money}:${price}`,
      });
    }
    case 'cheaper': {
      const [a, b] = two(rng);
      const n = randInt(rng, 2, 4),
        m = randInt(rng, 2, 4);
      const x = pick(rng, a.p),
        y = pick(rng, b.p);
      if (n * x === m * y) return shopRaw(rng, level, index + 1);
      const A = `${a.e} ${n} × ${x} zł`,
        B = `${b.e} ${m} × ${y} zł`;
      const win = n * x < m * y ? A : B;
      const opts = shuffle(rng, [A, B]);
      return {
        big: '⚖️',
        prompt: 'Co jest TAŃSZE?',
        options: opts,
        answer: opts.indexOf(win),
        hint: 'Policz oba zestawy i porównaj.',
        explain: `${n} × ${x} = ${n * x} zł, a ${m} × ${y} = ${m * y} zł.`,
        key: `cheaper:${a.f[0]}:${n}:${x}:${b.f[0]}:${m}:${y}`,
      };
    }
    case 'grosze': {
      const x = randInt(rng, 2, 9) * 100 + pick(rng, [20, 50, 30, 80]);
      const y = randInt(rng, 1, 8) * 100 + pick(rng, [20, 50, 70]);
      const [a, b] = two(rng);
      if (rng() < 0.5)
        return moneyQuestion(rng, x + y, {
          big: `${a.e} ${zl(x)} + ${b.e} ${zl(y)}`,
          bigIsText: true,
          prompt: 'Ile to razem?',
          hint: 'Dodaj osobno złote i grosze. 100 groszy to 1 zł.',
          explain: `${zl(x)} + ${zl(y)} = ${zl(x + y)}.`,
          key: `grosze+:${x}:${y}`,
        });
      const pay = x + y <= 1900 ? 2000 : 5000;
      return moneyQuestion(rng, pay - x - y, {
        big: `${a.e} ${zl(x)} + ${b.e} ${zl(y)}`,
        bigIsText: true,
        prompt: `Płacisz banknotem ${zl(pay)}. Ile reszty?`,
        hint: `Najpierw dodaj ceny (${zl(x + y)}), potem odejmij od ${zl(pay)}.`,
        explain: `${zl(pay)} − ${zl(x + y)} = ${zl(pay - x - y)}.`,
        key: `grosze-:${x}:${y}`,
      }, pay);
    }
    case 'gratis': {
      const price = randInt(rng, 2, 9);
      const sets = randInt(rng, 2, 4);
      return moneyQuestion(rng, sets * 2 * price * 100, {
        big: `🎁 3 za cenę 2`,
        bigIsText: true,
        prompt: `Promocja „3 za cenę 2”: jedna sztuka (${g.f[0]}) to ${price} zł. Bierzesz ${sets * 3}. Ile płacisz?`,
        hint: `W każdej trójce płacisz tylko za 2 sztuki. Trójek jest ${sets}.`,
        explain: `${sets} trójki × 2 płatne = ${sets * 2} ${plural(sets * 2, ['sztuka', 'sztuki', 'sztuk'])} × ${price} zł = ${sets * 2 * price} zł.`,
        key: `gratis:${price}:${sets}:${g.f[0]}`,
      });
    }
    default: {
      // half: połowa ceny
      const full = p * 2 + pick(rng, [0, 2, 4]);
      const n = randInt(rng, 2, 6);
      return moneyQuestion(rng, (full / 2) * n * 100, {
        big: `✂️ ½ ceny`,
        bigIsText: true,
        prompt: `Wyprzedaż za pół ceny! ${cap(g.f[0])} kosztuje ${full} zł. Ile zapłacisz za ${n} ${plural(n, g.f)}?`,
        hint: `Najpierw pół ceny: ${full} ÷ 2. Potem razy ${n}.`,
        explain: `Pół z ${full} zł to ${full / 2} zł. ${n} × ${full / 2} = ${(full / 2) * n} zł.`,
        key: `half:${full}:${n}:${g.f[0]}`,
      });
    }
  }
};

/** na trudnym i mistrzu kwoty i liczby wpisuje się na klawiaturze ekranowej */
export const shopGen: Generator = (rng, level, index) => typedAnswer(shopRaw(rng, level, index), level);

// ====================================================================== ZNAKI I PRZEPISY
interface SignLesson {
  means: string;
  /** co robię, gdy widzę ten znak */
  todo: string;
  wrong: string[];
  /** od którego poziomu pytamy o znak */
  level: number;
}

export const SIGN_LESSONS: Partial<Record<SignKind, SignLesson>> = {
  stop: { means: 'Stop – zatrzymaj się', todo: 'Zatrzymuję się i przepuszczam innych', wrong: ['Jadę dalej bez zatrzymania', 'Trąbię i przejeżdżam', 'Parkuję przy samym znaku'], level: 0 },
  crosswalk: { means: 'Przejście dla pieszych', todo: 'Zwalniam i przepuszczam pieszych', wrong: ['Przyspieszam, żeby zdążyć', 'Parkuję na pasach', 'Wyprzedzam inne auta'], level: 0 },
  parking: { means: 'Parking', todo: 'Mogę tu zostawić auto', wrong: ['Nie wolno się tu zatrzymać', 'Czekam tu na pociąg', 'Jadę tu tylko rowerem'], level: 0 },
  busstop: { means: 'Przystanek autobusowy', todo: 'Czekam tu na autobus', wrong: ['Parkuję tu auto na noc', 'Przebiegam przez ulicę', 'Gram tu w piłkę'], level: 0 },
  children: { means: 'Uwaga, dzieci', todo: 'Jadę wolno i bardzo uważam', wrong: ['Przyspieszam przy szkole', 'Trąbię, żeby dzieci uciekały', 'Nie muszę się rozglądać'], level: 0 },
  speed30: { means: 'Najwyżej 30 km/h', todo: 'Jadę najwyżej 30 km/h', wrong: ['Jadę co najmniej 30 km/h', 'Jadę 60 km/h', 'Czekam 30 sekund'], level: 1 },
  yield: { means: 'Ustąp pierwszeństwa', todo: 'Zwalniam i przepuszczam auta na drodze głównej', wrong: ['Mam pierwszeństwo i jadę pierwszy', 'Przyspieszam przed skrzyżowaniem', 'Trąbię i jadę dalej'], level: 1 },
  noentry: { means: 'Zakaz wjazdu', todo: 'Nie wjeżdżam w tę ulicę', wrong: ['Wjeżdżam powoli', 'Wjeżdżam, jeśli nikt nie patrzy', 'Parkuję tu na chwilę'], level: 1 },
  bikepath: { means: 'Droga dla rowerów', todo: 'To droga dla rowerów – nie chodzę po niej', wrong: ['Spaceruję środkiem tej drogi', 'Parkuję tu samochód', 'Tu mogą jeździć tylko ciężarówki'], level: 1 },
  roundabout: { means: 'Ruch okrężny (rondo)', todo: 'Jadę dookoła wyspy w kierunku strzałek', wrong: ['Jadę prosto przez wyspę', 'Jadę pod prąd', 'Zawracam przed znakiem'], level: 1 },
};

/** pytania o zasady: [poprawna, złe...] */
interface Rule {
  big: string;
  q: string;
  a: string;
  wrong: string[];
  why: string;
}

const R = (big: string, q: string, a: string, wrong: string[], why: string): Rule => ({ big, q, a, wrong, why });

export const RULES: Rule[][] = [
  // łatwy
  [
    R('🚦🔴', 'Świeci czerwone światło dla pieszych. Co robisz?', 'Stoję i czekam na zielone', ['Biegnę bardzo szybko', 'Idę, gdy nie widzę aut', 'Skaczę przez ulicę'], 'Czerwone znaczy stój – nawet gdy droga wygląda na pustą.'),
    R('🚶🟢', 'Masz zielone światło. Co robisz przed wejściem na pasy?', 'Rozglądam się w lewo i w prawo', ['Zamykam oczy', 'Biegnę bez patrzenia', 'Czytam książkę'], 'Zawsze warto sprawdzić, czy wszystkie auta się zatrzymały.'),
    R('⚽🛣️', 'Piłka potoczyła się na jezdnię. Co robisz?', 'Proszę dorosłego o pomoc', ['Biegnę za nią od razu', 'Skaczę na środek ulicy', 'Idę po nią tyłem'], 'Na jezdnię nie wbiegamy – piłkę można odzyskać później.'),
    R('🚶❓', 'Gdzie bezpiecznie przechodzimy przez ulicę?', 'Na przejściu dla pieszych', ['Gdzie popadnie', 'Zza stojącego autobusu', 'Na zakręcie'], 'Na pasach kierowcy spodziewają się pieszych.'),
    R('🚗💺', 'Wsiadasz do auta. Co robisz od razu?', 'Zapinam pasy', ['Zdejmuję buty', 'Otwieram okno i wychylam się', 'Siadam na kolanach'], 'Pasy chronią Cię przy hamowaniu.'),
    R('🚑📞', 'Który numer alarmowy działa w całej Europie?', '112', ['123', '555', '321'], '112 to numer alarmowy: pogotowie, straż i policja.'),
    R('🌙🚶', 'Idziesz po ciemku poboczem. Co warto mieć?', 'Coś odblaskowego', ['Czarne ubranie', 'Okulary przeciwsłoneczne', 'Balonik'], 'Odblask błyszczy w światłach aut i kierowca widzi Cię z daleka.'),
    R('🛣️🚶', 'Nie ma chodnika. Którą stroną drogi idziesz?', 'Lewą – twarzą do jadących aut', ['Środkiem drogi', 'Prawą – plecami do aut', 'Zygzakiem'], 'Idąc lewą stroną, widzisz nadjeżdżające auta.'),
    R('⚽🌳', 'Gdzie najlepiej grać w piłkę?', 'Na boisku albo w parku', ['Na jezdni', 'Na parkingu', 'Przy torach'], 'Ulica i parking to miejsca dla aut.'),
    R('🚗🔴', 'Kierowca widzi czerwone światło. Co robi?', 'Zatrzymuje się', ['Jedzie szybciej', 'Trąbi i jedzie', 'Skręca bez patrzenia'], 'Czerwone światło znaczy: stój.'),
    R('🚲⛑️', 'Co warto założyć na rower?', 'Kask', ['Klapki', 'Kaptur na oczy', 'Rękawice bokserskie'], 'Kask chroni głowę.'),
  ],
  // średni
  [
    R('🏙️🚗', 'Jak szybko wolno jechać w mieście (obszar zabudowany)?', 'Najwyżej 50 km/h', ['Najwyżej 90 km/h', 'Najwyżej 140 km/h', 'Tylko 5 km/h'], 'W mieście jest ograniczenie do 50 km/h, a w strefach jeszcze mniejsze.'),
    R('🚦🟡', 'Zielone zmienia się na żółte. Co robi kierowca?', 'Zatrzymuje się, jeśli zdąży bezpiecznie', ['Zawsze przyspiesza', 'Trąbi', 'Cofa'], 'Żółte ostrzega, że zaraz będzie czerwone.'),
    R('👶🚗', 'Jak powinno jechać dziecko w samochodzie?', 'W foteliku i z zapiętymi pasami', ['Na kolanach dorosłego', 'W bagażniku', 'Z przodu bez pasów'], 'Fotelik dopasowuje pasy do Twojego wzrostu.'),
    R('🚲⬅️', 'Jedziesz rowerem i chcesz skręcić w lewo. Co robisz?', 'Rozglądam się i wyciągam lewą rękę', ['Skręcam bez patrzenia', 'Wyciągam prawą rękę', 'Zamykam oczy i skręcam'], 'Ręka pokazuje innym, dokąd pojedziesz.'),
    R('📱🚶', 'Przechodzisz przez pasy. Co z telefonem?', 'Chowam go i patrzę na drogę', ['Piszę wiadomość', 'Gram w grę', 'Robię zdjęcie na środku'], 'Na przejściu trzeba patrzeć i słuchać.'),
    R('🚌🚶', 'Wysiadasz z autobusu. Jak przechodzisz na drugą stronę?', 'Czekam, aż autobus odjedzie, i idę na pasy', ['Biegnę przed autobusem', 'Wyskakuję zza autobusu', 'Przechodzę pod autobusem'], 'Zza autobusu kierowcy Cię nie widzą.'),
  ],
  // trudny
  [
    R('✖️🚗', 'Skrzyżowanie bez świateł i znaków. Kto jedzie pierwszy?', 'Auto nadjeżdżające z prawej strony', ['Największe auto', 'Najszybsze auto', 'Auto z lewej strony'], 'To zasada prawej ręki.'),
    R('👮✋', 'Świeci zielone, ale policjant pokazuje „stój”. Kogo słuchasz?', 'Policjanta', ['Świateł', 'Nikogo', 'Kierowcy za mną'], 'Polecenia policjanta są ważniejsze od świateł i znaków.'),
    R('🚑💨', 'Jedzie karetka na sygnale, a Ty masz zielone. Co robisz?', 'Czekam, aż karetka przejedzie', ['Idę, bo mam zielone', 'Biegnę przed karetką', 'Macham i przechodzę'], 'Pojazdy na sygnale mają pierwszeństwo.'),
    R('🏘️🚗', 'Strefa zamieszkania. Jak szybko wolno jechać?', 'Najwyżej 20 km/h', ['Najwyżej 50 km/h', 'Najwyżej 70 km/h', 'Dowolnie'], 'W strefie zamieszkania piesi mogą chodzić całą ulicą.'),
    R('🚲📇', 'Od ilu lat można zdobyć kartę rowerową?', 'Od 10 lat', ['Od 4 lat', 'Od 18 lat', 'Od 21 lat'], 'Kartę rowerową można zdobyć od 10. roku życia.'),
    R('🚗🚗🚶', 'Czy wolno wyprzedzać na przejściu dla pieszych?', 'Nie, nie wolno', ['Tak, zawsze', 'Tak, gdy się spieszymy', 'Tak, w weekend'], 'Wyprzedzane auto może zasłaniać pieszego.'),
    R('🚶🚗✋', 'Auto obok zatrzymało się przed pasami. Co robisz jako kierowca?', 'Też się zatrzymuję', ['Wyprzedzam je', 'Trąbię na pieszych', 'Przejeżdżam szybko'], 'Na pewno ktoś przechodzi.'),
  ],
  // mistrz
  [
    R('🌧️🛑', 'Dlaczego w deszczu trzeba jechać wolniej?', 'Bo droga hamowania jest dłuższa', ['Bo auto jest wtedy cięższe', 'Bo światła gasną', 'Bo deszcz pcha auto do tyłu'], 'Na mokrym koła gorzej trzymają się drogi.'),
    R('🚗💨', 'Jedziesz 50 zamiast 30 km/h. Co z drogą hamowania?', 'Jest dużo dłuższa', ['Jest krótsza', 'Jest taka sama', 'Auto staje w miejscu'], 'Im szybciej, tym dalej auto pojedzie, zanim stanie.'),
    R('🟢➡️', 'Czerwone światło i zielona strzałka w prawo. Co robi kierowca?', 'Zatrzymuje się i skręca, gdy nikomu nie przeszkodzi', ['Skręca bez zatrzymania', 'Jedzie prosto', 'Czeka na policjanta'], 'Strzałka pozwala skręcić warunkowo – po zatrzymaniu.'),
    R('🚂🚧', 'Przejazd kolejowy: zapory się zamykają. Co robisz?', 'Stoję przed zaporą i czekam', ['Przebiegam pod zaporą', 'Czekam na torach', 'Omijam zaporę bokiem'], 'Pociąg nie potrafi szybko zahamować.'),
    R('🔄⚠️', 'Rondo ze znakiem „ustąp pierwszeństwa”. Kto ma pierwszeństwo?', 'Ci, którzy już jadą po rondzie', ['Ci, którzy dopiero wjeżdżają', 'Największy pojazd', 'Ten, kto głośniej trąbi'], 'Wjeżdżając, przepuszczasz auta na rondzie.'),
    R('💡🚗', 'Kiedy włączamy kierunkowskaz?', 'Przed skrętem lub zmianą pasa', ['Dopiero po skręcie', 'Tylko w nocy', 'Nigdy'], 'Kierunkowskaz uprzedza innych o tym, co zrobisz.'),
    R('🚲🛣️', 'Jedzie rowerzysta, a obok jest droga dla rowerów. Gdzie powinien jechać?', 'Po drodze dla rowerów', ['Środkiem jezdni', 'Po trawniku', 'Po torach'], 'Droga dla rowerów jest dla nich najbezpieczniejsza.'),
    R('🌫️🚗', 'Jest gęsta mgła. Co robi kierowca?', 'Zwalnia i włącza światła', ['Przyspiesza', 'Wyłącza światła', 'Jedzie na pamięć'], 'W mgle widać mniej, więc trzeba wolniej.'),
  ],
];

const signsFor = (level: number): SignKind[] => (Object.keys(SIGN_LESSONS) as SignKind[]).filter((k) => SIGN_LESSONS[k]!.level <= level);

/** pytania o znaki czytane przez lektora (też lista nagrań) */
export const signPickQuestion = (means: string): string => `Który znak oznacza: „${means}”?`;
export const SIGN_TODO_QUESTION = 'Co robisz, gdy widzisz ten znak?';
export const SIGN_NAME_QUESTION = 'Co oznacza ten znak?';

export const signsGen: Generator = (rng, level, index) => {
  const kinds = [
    ['name', 'rule', 'pick', 'name', 'rule'],
    ['name', 'todo', 'rule', 'pick'],
    ['todo', 'rule', 'pick', 'rule'],
    ['rule', 'todo', 'rule', 'pick', 'rule'],
  ][level];
  const kind = kinds[(index + randInt(rng, 0, kinds.length - 1)) % kinds.length];

  if (kind === 'rule') {
    const pool = RULES[Math.min(level, RULES.length - 1)].concat(level > 0 ? RULES[level - 1].slice(0, 4) : []);
    const r = pick(rng, pool);
    return finish(rng, r.a, r.wrong, {
      big: r.big,
      prompt: r.q,
      hint: 'Pomyśl, jak być bezpiecznym i widocznym na drodze.',
      explain: r.why,
      speak: { text: r.q, lang: 'pl' },
      sayPl: r.a,
      key: `rule:${r.q}`,
    });
  }

  const pool = signsFor(level);
  const k = pick(rng, pool);
  const lesson = SIGN_LESSONS[k]!;
  const others = shuffle(rng, pool.filter((x) => x !== k));
  if (kind === 'pick') {
    const opts = shuffle(rng, [k, ...others.slice(0, 3)]);
    const q = signPickQuestion(lesson.means);
    return {
      big: '🚸',
      prompt: q,
      options: opts.map((x) => SIGN_LESSONS[x]!.means),
      optionSigns: opts,
      answer: opts.indexOf(k),
      hint: 'Kształt i kolor znaku też coś mówią: czerwone koło – zakaz, niebieskie koło – nakaz, niebieski kwadrat – informacja, żółty trójkąt – uwaga.',
      explain: `Ten znak oznacza: ${lesson.means}.`,
      speak: { text: q, lang: 'pl' },
      sayPl: lesson.means,
      key: `pick:${k}`,
    };
  }
  if (kind === 'todo')
    return finish(rng, lesson.todo, lesson.wrong, {
      big: '🚸',
      sign: k,
      prompt: SIGN_TODO_QUESTION,
      hint: `Ten znak to: ${lesson.means}.`,
      explain: `${lesson.means}: ${lesson.todo.toLocaleLowerCase('pl')}.`,
      speak: { text: SIGN_TODO_QUESTION, lang: 'pl' },
      sayPl: lesson.todo,
      key: `todo:${k}`,
    });
  return finish(
    rng,
    lesson.means,
    others.slice(0, 3).map((x) => SIGN_LESSONS[x]!.means),
    {
      big: '🚸',
      sign: k,
      prompt: SIGN_NAME_QUESTION,
      hint: 'Popatrz na kształt, kolor i rysunek na znaku.',
      explain: `To znak „${lesson.means}”.`,
      speak: { text: SIGN_NAME_QUESTION, lang: 'pl' },
      sayPl: lesson.means,
      key: `name:${k}`,
    },
  );
};
