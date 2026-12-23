# KUBA CITY 0.4.3 – raport: wiedza zamiast klikania

Gałąź: `claude/happy-hopper-xkjsxc`. Paczka: `kuba-city-0.4.3-hostinger.zip`. **Gałąź `main` bez zmian, nic nie zostało opublikowane na Hostingerze.**

## Przyczyna problemu

W 0.4.2 każda ukończona lekcja dawała pełną nagrodę, bez względu na odpowiedzi. Na Mistrzu było to 350 monet (420 za komplet), a wszystkie poziomy były otwarte od początku. Po 3 lekcjach klikanych na chybił trafił starczało na najdroższe auto (800 monet).

## 1. Nagrody

Liczy się tylko **pierwsza odpowiedź** na każde z 10 pytań (wcześniej lekcja miała 6 pytań – przy 6 nie dałoby się osiągnąć progu 90%).

| Dobrze od razu | Część nagrody | Łatwy | Średni | Trudny | Mistrz |
|---|---|---|---|---|---|
| 0–4 z 10 (poniżej 50%) | brak | 0 | 0 | 0 | 0 |
| 5–6 (50–69%) | 20% | 10 | 20 | 40 | 70 |
| 7–8 (70–89%) | 50% | 25 | 50 | 100 | 175 |
| 9 (90–99%) | 85% | 43 | 85 | 170 | 298 |
| 10 (100%) | pełna + 20% | 60 | 120 | 240 | 420 |

- Monet nigdy nie odejmujemy.
- Błąd nadal można poprawić: po pierwszym druga próba z podpowiedzią, po drugim poprawna odpowiedź na ekranie i w lektorze. Komunikaty zostały pozytywne.
- Po błędzie jest **1,2 s przerwy**, więc szybkie klikanie nic nie daje.
- Tabelę z progami widać przed lekcją, a po lekcji – ile brakowało do wyższego progu.

### Opanowany materiał – połowa nagrody

- **Materiał** to słówko, zwrot lub zdanie, typ zadania (np. dodawanie, reszta w sklepie) albo konkretny znak – osobno na każdym poziomie.
- **Opanowany** jest po 2 lekcjach z rzędu, w których był od razu dobrze. Od tej pory pytania z niego liczą się za pół; w lekcji mieszanej nagroda jest proporcjonalna (np. 6 pytań opanowanych i 4 nowe → 70% nagrody).
- **W całości płaci** nowy materiał i ten, z którym jest kłopot: po błędzie znów trzeba 2 udanych lekcji, zanim spadnie do połowy. Błąd w zaliczonym sprawdzianie z kart też się liczy.
- Po nieudanej lekcji (poniżej 50%) rzeczy z błędem też płacą w całości, ale wystarczy jedna udana powtórka, żeby wróciły do połowy – inaczej opłacałoby się psuć lekcję specjalnie.
- Liczy się od 0.4.3: przy pierwszych lekcjach wszystko płaci w całości. Doświadczenie (⭐), zadania w mieście i limity dzienne bez zmian.
- Przed lekcją i po niej gra pokazuje prostym zdaniem, że za to, co już umiesz, jest połowa.

## 2. Odblokowywanie trudności

Na początku otwarty jest tylko **Łatwy**. Każdy przedmiot (matematyka, angielski, hiszpański, znaki) i każdy profil ma osobny postęp.

| Żeby otworzyć | Trzeba zaliczyć | Próg |
|---|---|---|
| Średni | 2 lekcje na Łatwym | co najmniej 7/10 od razu |
| Trudny | 2 lekcje na Średnim | co najmniej 7/10 |
| Mistrz | 2 lekcje na Trudnym | co najmniej 8/10 |

Dlaczego takie progi: 7/10 to solidne opanowanie materiału dla 7–8-latka, a zgadywaniem (4 odpowiedzi) wychodzi mniej więcej raz na 285 lekcji – i potrzeba dwóch takich. Mistrz wymaga 8/10.

Progi są **procentowe** i nie zależą od liczby pytań w lekcji (sprawdzone dla lekcji od 1 do 30 pytań). Przy okazji poprawione: wcześniej zaliczenie wymagało co najmniej 10 pytań, a podpowiedź u mechanika pokazywała „3/10” zamiast „7 z 10”.

Zabezpieczenia: zamknięty poziom jest wyłączony w oknie lekcji i w ustawieniach; nawet ręcznie zmieniony zapis gra obcina do otwartego poziomu. Lekcje „Zakupy” liczą się do matematyki, a mechanik zadaje pytania z otwartego poziomu matematyki.

## 3. Zróżnicowanie trudności

**Angielski i hiszpański** (10 pytań na lekcję):

| Poziom | Zadania | Pytania wyboru |
|---|---|---|
| Łatwy | słówka, liczby, kolory, zwierzęta, obrazki, słuchanie | 100% |
| Średni | zdania, zwroty, polecenia, słuchanie, układanie usłyszanego zdania | 80% |
| Trudny | brakujące litery, układanie zdań, luki, krótkie rozmowy (odpowiedź z klocków) | 20% |
| Mistrz | tłumaczenie z rozsypanych słów ze zmyłkami, całe słowa z liter, dyktando, dłuższe rozmowy, sytuacje, opowiadania | 10% |

- Słówka z Łatwego i Średniego nie wracają na Mistrzu (koniec z „tres” = „trzy” na poziomie mistrzowskim).
- Doszło po 16 dłuższych zdań i po 8 dłuższych rozmów w każdym języku.
- Wszystko działa palcem: klocki ze słowami i literami. Klawiatura komputera też działa, ale nie jest potrzebna.
- Słowa identyczne po polsku (np. „hotel”, „zebra”) nie są zadawane do pisania ani tłumaczenia, bo odpowiedź byłaby na ekranie.
- **Inteligentne powtórki** działają dalej (te same zapisane słówka), ale w lekcji wracają te z wybranego poziomu – słabe słówko z Łatwego ćwiczy się na Łatwym.

**Matematyka** – poziomy już wcześniej różniły się treścią (dodawanie do 20 → liczby do 100, mnożenie, zegar → tabliczka mnożenia, dzielenie, obwód → liczby do 1000, kolejność działań, ułamki, rzymskie). Problemem było zgadywanie z 4 odpowiedzi. Teraz na **Trudnym i Mistrzu** wynik liczbowy wpisuje się na klawiaturze na ekranie (pytań wyboru: 8% i 0%). Tak samo w „Zakupach” (22% i 0%) i w rachunkach kuriera.

**Znaki drogowe** nadal są pytaniami wyboru na każdym poziomie (nie było ich w zadaniu); zgadywanie i tam prawie nic nie daje, bo działa ta sama tabela nagród i te same blokady poziomów.

## 4. „Poznaj słówka”

- Pod każdym przykładowym zdaniem jest polskie tłumaczenie (np. „Veo el cerdo.” – „Widzę świnię.”).
- Przyciski 🔊 Posłuchaj, 🐢 Wolniej, 🔁 Powtórz i 💬 W zdaniu – bez zmian.
- Po 6 kartach jest **sprawdzian z premią**: od 4 z 6 od razu dostaje się monety za każdą **nową** rzecz odpowiedzianą od razu (3 / 4 / 5 / 6 na poziomach Łatwy–Mistrz). Za tę samą rzecz na tym samym poziomie premia jest tylko raz.
- Samo „Dalej” nie daje monet.
- Karty są dobrane do poziomu (np. Trudny: słówka, układanie zdań i luki; Mistrz: słówka i dłuższe zdania).

## 5. Ekonomia

### Skąd są monety i czym są ograniczone

| Źródło | Ograniczenie w 0.4.3 |
|---|---|
| Lekcje | tylko za dobre odpowiedzi od razu (tabela wyżej) |
| Sprawdzian z kart | od 4/6, każda rzecz raz na poziom |
| Monety na ulicach | **100 dziennie** (dalej można zbierać dla zabawy) |
| Zadania w mieście | to samo zadanie dziennie: 100%, potem 50%, potem 0; kurier/taksówka/zbieranie: 40% za wykonanie + 60% za wiedzę |
| Wyzwania dnia | raz dziennie; „odpowiedz dobrze” liczy tylko odpowiedzi od razu |
| Wyścigi | nagroda tylko za lepszy medal niż dotąd (jak wcześniej; najwyżej 1540 monet na profil) |

Dodatkowo: pełne doświadczenie za wyścig tylko za lepszy medal; tańsza naprawa dopiero od 2 z 3 dobrych od razu.

### Ceny aut (monety i ⭐ poziom doświadczenia) – zostają, zgodnie z Twoją decyzją

| Auto | 0.4.2 | 0.4.3 |
|---|---|---|
| City Cruiser | 120 | 120 (bez wymaganego poziomu) |
| Speedy Racer | 300 | **500 i ⭐5** (500 XP) |
| Terenówka Tygrys | 500 | **1000 i ⭐7** (1050 XP) |
| Lodowóz Bingo | 800 | **2000 i ⭐10** (2250 XP) |

Kupione auta, monety i doświadczenie zostają. Kto dopiero zbiera na auto, którego nie ma, będzie potrzebował więcej monet i poziomu.

### Ile dni trwa zdobycie auta (symulacja)

Symulacja na prawdziwych regułach gry (200 graczy, 30 dni, 5 lekcji dziennie), przy „+ miasto” także ok. 60 monet z ulic, dwa zadania i wyzwania dnia. To model, nie pomiar na dziecku.

| Gracz (dobrze od razu: Łatwy/Średni/Trudny/Mistrz) | Cruiser | Racer | Tygrys | Bingo |
|---|---|---|---|---|
| Dobry uczeń (90/85/80/70%) + miasto | 1 | 2 | 3 | 7 |
| Przeciętny (75/65/60/50%) + miasto | 1 | 2 | 4 | 9 |
| Zgaduje w lekcjach + miasto | 1 | 3 | 8 | 18 |
| Tylko zgaduje w lekcjach (bez miasta) | ponad 30 | ponad 30 | ponad 30 | ponad 30 |
| Powtarza tylko Łatwy (90%), same lekcje | 1 | 4 | 9 | 23 (bez połowy: 17) |

**Co zmienia połowa za opanowane** (monety z lekcji dziennie po dwóch miesiącach):

| Gracz | wcześniej | teraz |
|---|---|---|
| Dobry uczeń | ok. 780 | ok. 650 |
| Przeciętny | ok. 320 | ok. 290 |
| Powtarza tylko Łatwy | ok. 220 | ok. 145 |

Kto idzie na wyższe poziomy, prawie tego nie odczuje (nowy materiał płaci w całości); kto w kółko robi łatwe lekcje, dostaje o ok. jedną trzecią mniej. Zgadujący zarabia na lekcjach ok. 4 monety dziennie, ale grając w mieście (jazda, zadania, wyzwania) z czasem uzbiera na auta – dzienne limity zostają bez zmian.

## 6. Zapisy z 0.4.2

- Zapisy wczytują się bez zmian: monety, auta, doświadczenie, gwiazdki, powtórki słówek i ustawienia zostają.
- Nowe pola (zaliczone poziomy, wypłacone premie, liczniki dnia) dodają się same.
- **Poziomy:** jeśli w zapisie widać, że na danym poziomie dziecko naprawdę dobrze odpowiadało (co najmniej 8 trafień od razu i przynajmniej połowa wszystkich prób), ten poziom i niższe są uznane. Samo klikanie tego nie spełnia, więc **Kuba, jeśli głównie zgadywał, zacznie od Łatwego** i otworzy kolejne poziomy lekcjami.

## Testy

### Gracz zgadujący i gracz poprawny

| Sprawdzenie | Wynik |
|---|---|
| Symulacja na prawdziwej logice lekcji, zgadywanie | średnio poniżej 1 monety za łatwą lekcję, 0 na Mistrzu |
| Symulacja, same dobre odpowiedzi | 8 lekcji w jednym przedmiocie: 60, 60, 120, 120, 240, 240, 420, 420 |
| W grze: każda pierwsza odpowiedź zła | 0 z 10, **0 monet**, życzliwy komunikat |
| W grze: komplet dwa razy | 60 + 60 monet i otwarty Średni (tylko w tym przedmiocie) |
| W grze: komplet z opanowanych słówek | 30 monet zamiast 60 i wyjaśnienie dlaczego |
| Na logice gry: 60 bezbłędnych łatwych lekcji z rzędu | dwie pierwsze po 60, potem coraz bliżej 30 (matematyka i zakupy od ok. 6. lekcji, języki wolniej, bo mają więcej słówek) |
| Na logice gry: błąd w opanowanym materiale | znów cała stawka: do dwóch udanych lekcji (po nieudanej lekcji – do jednej) |
| Szybkie klikanie po błędzie | ignorowane |
| Monety z ulic | zebrane monety warte 146 → wypłacone 100 i komunikat |
| To samo zadanie 4 razy jednego dnia (nagroda 40) | 40, 20, 0, 0; ze złą odpowiedzią: 40% nagrody |

### Testy końcowe (na ostatecznej paczce)

- `npm test` – 9 zestawów, wszystkie przeszły: nagrody i odblokowywanie (także połowa za opanowane, progi procentowe dla lekcji od 1 do 30 pytań i wczytanie zapisu z 0.4.2), generatory zadań, nauka i powtórki, lektor (każda wypowiedź ma nagranie), uszkodzenia, GPS, grafika, ruch, zadania.
- Przeglądarka – **wszystkie 18 scenariuszy przeszło (257 sprawdzeń, 0 błędów)** na dokładnie tych plikach, które są w paczce (Chromium bez okna): nagrody i blokady 0.4.3, pełny „scenariusz Taty” z GPS, zapisy z opublikowanej wersji, profile, sklep, wyścig, ruch uliczny, fizyka, lektor, dotyk.
- **Komputer:** w oknie 900×600 odpowiadanie z klawiatury (liczby, złotówki, litery, klawisze 1–4) działa.
- **Telefon w poziomie 844×390 (emulacja):** klawiatura liczbowa i klocki z literami reagują na dotknięcia. Poprawione przy okazji: przyciski „Poznaj słówka” i „Sprawdź się” chowały się pod dolną krawędzią okna lekcji.
- **Zapisy:** przejście 0.4.3 → 0.4.2 → 0.4.3 nie gubi żadnego pola (sprawdzone na logice zapisu).

**Czego nie sprawdziłem:** prawdziwego telefonu, tabletu ani komputera (testy dotyku to emulacja w Chromium) i tego, czy dźwięk słychać w głośnikach (nagrania sprawdzone rozpoznawaniem mowy i odtwarzane w przeglądarce testowej).

## Nagrania

- Wszystkie **2877 dotychczasowych plików MP3 zostało** (także 12 dawnych, błędnych zdań hiszpańskich – gra ich już nie używa).
- Doszło **188 nowych** (dłuższe zdania i rozmowy, poprawione zdania). Razem 3065 plików, ok. 23,7 MB.
- Każdy nowy plik sprawdzony rozpoznawaniem mowy (zgodność od 90%). Manifest: niczego nie brakuje.

## Twoje decyzje po przeglądzie (wdrożone)

- Nowe ceny aut i wymagane poziomy doświadczenia – **zostają**.
- Powtarzanie opanowanego materiału – **za połowę**; nowe i trudne – w całości.
- Dzienne limity – **bez zmian**.
- Dotychczasowe monety, auta i postępy – **zachowane**.

## Wdrożenie na Hostingerze (dopiero gdy zdecydujesz)

1. **Kopia obecnej gry.** W menedżerze plików Hostingera przenieś `index.html`, `.htaccess`, `assets/` i `audio/` z folderu gry do nowego podfolderu `kopia-0.4.2`. Dla pewności wyeksportuj zapisy: Ustawienia → ⬇️ Eksport do pliku (każdy profil na swoim urządzeniu).
2. **Wgranie.** Wgraj `kuba-city-0.4.3-hostinger.zip` do folderu gry i rozpakuj **bezpośrednio w nim**. Plików jest ponad 3000, to chwilę potrwa.
3. **Czy to 0.4.3.** W szkole hiszpańskiego pod poziomami ma być tabelka „Dobrze od razu: 5/10 → …”.
4. **Telefon dziecka.** Zrób jedną lekcję: czy słychać lektora i czy klocki ze słowami wygodnie się dotyka.

**Powrót do 0.4.2:** usuń nowe `index.html`, `.htaccess`, `assets/` i `audio/` i przenieś z powrotem te z `kopia-0.4.2`. Postępy zostają – sprawdzone na danych zapisu: 0.4.2 nie kasuje nowych pól i po ponownym wgraniu 0.4.3 wszystko jest na miejscu.
