# Changelog

## 0.4.3 (do sprawdzenia przed wdrożeniem – nieopublikowana)

### Monety za wiedzę, nie za klikanie
- Nagroda za lekcję zależy od liczby odpowiedzi dobrze za pierwszym razem: poniżej 50% – 0, 50–69% – 20%, 70–89% – 50%, 90–99% – 85%, 100% – 120% (pełna nagroda i premia 20%). Zdobytych monet nic nie odejmuje.
- Lekcja ma 10 pytań (wcześniej 6), żeby każdy próg dało się osiągnąć.
- **Opanowany materiał za połowę:** słówko, typ zadania albo znak zrobiony od razu dobrze w 2 lekcjach z rzędu liczy się potem za pół. Nowe rzeczy i te z błędem – w całości.
- Po błędzie 1,2 s przerwy – klikanie na chybił trafił nic nie przyspiesza. Błędy nadal można poprawić.
- Limity dzienne: monety z ulic do 100 dziennie; to samo zadanie w mieście: pełna nagroda, potem połowa, potem już tylko zabawa. W kurierze, taksówce i zbieraniu nagroda zależy też od odpowiedzi.
- Pełne doświadczenie za wyścig tylko za lepszy medal; tańsza naprawa od 2 z 3 dobrych od razu; wyzwanie „odpowiedz dobrze” liczy tylko odpowiedzi od razu.

### Poziomy otwierają się po kolei
- Na początku tylko Łatwy. Następny poziom po 2 zaliczonych lekcjach: Łatwy → Średni i Średni → Trudny od 70%, Trudny → Mistrz od 80% dobrze od razu. Progi są procentowe. Osobno dla każdego przedmiotu i profilu.
- Zamkniętego poziomu nie włączy ani okno lekcji, ani ustawienia, ani zmieniony zapis.
- Zapisy z 0.4.2: poziom, na którym dziecko naprawdę dobrze odpowiadało, jest uznany; samo klikanie go nie daje.

### Prawdziwe poziomy (angielski i hiszpański)
- Łatwy: słówka, liczby, kolory, zwierzęta i obrazki. Średni: zdania, zwroty, polecenia i słuchanie. Trudny: brakujące litery, układanie zdań, krótkie rozmowy. Mistrz: własne tłumaczenie z rozsypanych słów (ze zmyłkami), pisanie słów z liter, dłuższe rozmowy i opowiadania.
- Słówka z Łatwego (np. „tres”) nie wracają na Trudnym i Mistrzu. Na wyższych poziomach mało pytań wyboru; wszystko da się zrobić palcem.
- Matematyka i zakupy: na Trudnym i Mistrzu wynik wpisuje się na klawiaturze liczbowej na ekranie.

### Poznaj słówka
- Pod każdym przykładowym zdaniem polskie tłumaczenie.
- Po kartach krótki sprawdzian z premią (od 4 z 6 od razu): monety za każdą nową rzecz, tylko raz na poziom.

### Ekonomia
- Ceny aut i wymagany poziom: Speedy Racer 500 🪙 i ⭐5, Terenówka Tygrys 1000 🪙 i ⭐7, Lodowóz Bingo 2000 🪙 i ⭐10 (City Cruiser bez zmian: 120 🪙). Posiadane auta i monety zostają.

### Poprawki
- Hiszpańskie zdania: „Veo a la madre”, „Veo al niño” itd. (przed osobą „a”) oraz „Veo las tijeras/uvas”, „Veo los pantalones”, „Veo el agua”. Nowe nagrania; dotychczasowe zostają.

## 0.4.2 (gotowa do wdrożenia na Hostingerze)

### Lektor nie zdradza odpowiedzi
- Przed odpowiedzią lektor czyta tylko to, co i tak jest w pytaniu (zadania ze słuchu, „Co to znaczy?”, rozmowy i opowiadania). W „Jak to będzie po…?”, przy obrazku, zwrocie, luce, sytuacji i układaniu zdania jest „🔒 po odpowiedzi”.
- Po dobrej odpowiedzi czytana jest poprawna wymowa słowa lub całego zdania; można jej słuchać dowolnie wiele razy (🔊 🐢 🔁 💬), a „Dalej” przechodzi dalej (albo okno idzie samo).
- Po pierwszym błędzie druga próba z podpowiedzią. Po drugim: poprawna odpowiedź na ekranie i w lektorze (po hiszpańsku lub angielsku, a potem po polsku).
- Podpowiedzi nie zawierają już całej odpowiedzi (np. „Zwrot zaczyna się od: Hello!”, „Krowa robi muu”).

### Nauka i sprawdzian, powtórki
- W szkołach angielskiego i hiszpańskiego dwa tryby: „📖 Poznaj słówka” (6 kart z obrazkiem, wymową i zdaniem) i „🎯 Sprawdź się” – po nauce sprawdzian z poznanych kart.
- Inteligentne powtórki: słówka i zwroty z błędem wracają w następnych lekcjach (do połowy pytań), aż kilka razy pójdą od razu dobrze. W nauce też mają pierwszeństwo.
- Postępy słówek osobno dla Kuby, Taty i Gościa (w zapisie profilu; dotychczasowe zapisy bez zmian).
- Angielski i hiszpański mają teraz tę samą logikę: te same typy zadań na każdym poziomie i te same słówka; polecenia także po hiszpańsku.

### Bez karania
- Nagroda za ukończoną lekcję nie maleje przez błędy (komplet od razu dalej daje premię).
- Pozytywne komunikaty, łagodny dźwięk zamiast „brzęczyka”, szare zamiast czerwonych złych odpowiedzi.
- Zbieranie słówek w mieście: po drugiej pomyłce zielone kółko wskazuje szukaną rzecz; polecenie zadania także wolno (🐢).

## 0.4.1 (niewdrożone – bez publikacji na Hostingerze)

### Naprawa: lektor nie było słychać (lekcja hiszpańskiego, „Posłuchaj”, „Powtórz”)
- Przyczyna: gra mówiła wyłącznie syntezatorem przeglądarki, a w opublikowanej wersji nie było żadnych nagrań. Na urządzeniu bez głosu w danym języku nic nie grało, komunikat chował się pod oknem lekcji, a zadań ze słuchu nie dało się zrobić inaczej niż zgadując.
- Nagrania MP3 wszystkich słówek, zdań, dialogów, poleceń i komunikatów GPS (EN, ES, PL; słówka i zdania z lekcji także wolno) – działają bez głosów systemowych i bez płatnych usług.
- Nowy lektor: naturalny głos urządzenia → nagranie → inny głos; gdy głos urządzenia nie zadziała, od razu nagranie. Odblokowanie dźwięku pierwszym dotknięciem (iOS/Android), obejścia błędów Chrome i Safari.
- Zadania ze słuchu: przycisk „Pokaż tekst”, a przy awarii dźwięku tekst pojawia się sam – bez utraty punktów. Czytelny komunikat w oknie lekcji.
- Ustawienia: wybór źródła (automatycznie / nagrania / głos urządzenia) i test dźwięku każdego języka w obu tempach.
- Jeden głos naraz: przyciski > lekcja i polecenia > GPS; muzyka cichnie na czas mówienia; powiadomienia widoczne nad oknami.
- GPS nie czyta angielskich i hiszpańskich adresów polskim głosem (mówi „paczka”). Dialogi nie czytają imion rozmówców.
- GPS nie urywa własnego komunikatu w pół słowa (następny czeka), a po wyłączeniu trasy nie czyta starych poleceń.

## 0.4.0 (opublikowane na kubacity.ptstudio.pl)

### Nawigacja GPS
- Dotknięcie misji lub zadania (na mapie lub liście) od razu włącza GPS i zamyka mapę.
- Ciągła, świecąca fioletowa linia na jezdni, chodnikach i placach, z animowanymi szewronami, dużymi strzałkami przed skrętami i pinezką nad celem.
- Panel: odległość do celu i do następnego skrętu, „Zawróć”, przeliczanie po złym skręcie, przycisk anulowania.
- Głos po polsku („Za 50 metrów skręć w prawo”), gdy urządzenie ma polski głos.
- Prowadzenie autem i pieszo, z wyjazdem z garażu i dojściem do samych drzwi.

### Telefon i tablet
- Gałka, Skok i Bieg pieszo; ◀ ▶, Gaz, Hamulec, Ręczny i Wysiądź w aucie; podpowiedź „wsiądź / porozmawiaj” działa jak przycisk.
- Kilka palców naraz, obrót kamery palcem, bez przewijania i zoomu strony, bezpieczne obszary ekranu, układ pionowy i poziomy.

### Profile i zapisy
- Profile Kuba, Tata i Gość z osobnymi postępami; opcjonalny PIN.
- „Zapisz i wyjdź”, eksport i import do pliku, kopie zapasowe z przywracaniem.
- Zapisy z poprzedniej, opublikowanej wersji trafiają do profili Kuby, Taty i Gościa (stare klucze zostają nienaruszone), także te dopisane przez starą wersję później (w razie konfliktu jako kopia); starsza karta nie nadpisuje nowszego zapisu.

### Grafika i świat
- Nowe drzewa (6 gatunków), proceduralne tekstury asfaltu, chodników i trawy, cienie kontaktowe, odbicia nieba w lakierze i szybach, miękkie cienie, mgła i niebo z chmurami.
- Przystanki, hydranty, kosze, znaki, klomby, place zabaw, parkingi.
- Cykl dnia i nocy (30 minut) z latarniami, reflektorami i oknami; opcja „Zawsze dzień”.
- Grafika: automatyczna, niska, średnia, wysoka.

### Auta, kolizje, postać
- Płynne przyspieszanie i hamowanie, skręt zależny od prędkości, kontrolowany poślizg, zawieszenie, koła na krawężnikach, światła STOP i cofania, ślady opon, dźwięk silnika z biegami; każde auto prowadzi się inaczej.
- Przewracane latarnie (gasną), znaki i kosze, zapamiętywane w profilu (także latarnie przewrócone w poprzedniej wersji); „Napraw miasto” w menu pauzy.
- Nowe animacje chodu, biegu, schodów, skoku, lądowania, bezczynności i wsiadania; kamera przy ścianach i przy cofaniu, obchodzi pień drzewa, który zasłaniałby postać.
- Wygląd postaci (kolory i czapka) zapisany w profilu.

### Ruch uliczny i mieszkańcy
- Auta AI na pasach: skrzyżowania, czerwone światło, omijanie przeszkód, ustępowanie graczowi i pieszym; spacerowicze, których nie da się potrącić.
- Ustawienie natężenia: wyłączony, mały, średni, duży; mniej obiektów przy niskiej grafice.

### Nowe misje, sklep i personalizacja
- Zadania w mieście: kurier, taksówka, poszukiwacz skarbów, mistrz parkowania, szkoła jazdy (prawo jazdy), zbieranie słówek po angielsku i hiszpańsku.
- Misje „Zakupy i reszta” (ceny i reszta) oraz „Znaki drogowe”.
- Wyzwania dnia bez serii i kar; sklep za monety: auta (w tym terenówka i lodowóz), dodatki do stroju; nowe lakiery i felgi w warsztacie.
- Więcej treści w szkołach: 209 słówek na język (było ok. 150), nowe zwroty, zdania, układanki, dialogi, historyjki i sytuacje po angielsku i hiszpańsku; w matematyce 9 nowych typów zadań (kształty, dwa razy i połowa, dni tygodnia, metry i centymetry, obwód, ułamki, liczby rzymskie, mnożenie rzędów).
- Powitania zwracają się do aktywnego gracza (Kuba, Tata, Gość), a nie zawsze do Kuby.

### Wydajność i rozmiar
- Silnik Babylon.js dołączany moduł po module: plik silnika 2,2 MB zamiast 7,5 MB (po kompresji ok. 0,5 MB zamiast 1,6 MB), szybsze wczytywanie.
- Koła zaparkowanych aut rysowane jako instancje – mniej wywołań rysowania.
- Czas skryptów na klatkę zbliżony do 0.3 (o ok. 1–3 ms więcej w pomiarach) mimo większej liczby obiektów.

### Naprawiono
- Przymierzalnia: na niskich i wąskich ekranach górne wiersze kolorów były poza zasięgiem.
- Zamknięcie pytania tuż po dobrej odpowiedzi blokowało zadanie; przytrzymana spacja od razu zamykała okno wyniku; pytanie taksówki wracało w pętli; paczka znikała po zmianie stroju.
- Błędna odmiana w zadaniach z matematyki („23 jabłek”, „5 lizaki”, „3 naklejek”).
- Bryła wiaty przystankowej przy drogach północ–południe była przesunięta w stronę jezdni.
- Po dotknięciu odpowiedzi na telefonie podświetlenie nie zostaje na następnym pytaniu.

### Do sprawdzenia przed publikacją
- Kodu opublikowanej wersji (w tym commita `79e3502`) nie ma w repozytorium. Porównanie plików ze strony: jej funkcje są w 0.4, a zapisy się przenoszą (szczegóły w `PLAN.md`).

## 0.3.0 (niewdrożone – bez publikacji na Hostingerze)
### Dodano
- Fizyczne krawężniki (15 cm nad jezdnią) i schody przed budynkami z płynnym wchodzeniem/schodzeniem (podnoszone kolana, pochylenie sylwetki).
- Prawdziwa fizyka skoku (≈1,4 m): wskakiwanie na ławki, murki i zaparkowane auta; mniejsza kontrola w powietrzu.
- Kamera pod drzewami i przy przeszkodach: obniża się pod koronę, nie wchodzi w ściany, podąża za wysokością postaci.
- Kolizja bramy warsztatu (zamknięta blokuje, otwiera się po podejściu).
- Kolejka okien: awans na kolejny poziom czeka, aż zamkniesz wynik wyścigu / dialog / warsztat.
- Opcjonalny licznik FPS (Ustawienia → Gra): FPS, średni i najgorszy czas klatki.
- Testy przeglądarkowe Playwright w repozytorium (`npm run test:e2e`): ruch, kamera/okna, regresja, wymowa (zamockowana), grafika/FPS oraz bot jeżdżący po wyścigach (`E2E_SLOW=1`).

### Zmieniono
- Medale wyścigów skalibrowane botem jadącym Kubą Mini: Mała pętla 36/48/68 s, Wielka pętla 66/88/127 s, Miejski zygzak 101/135/194 s.
- Poziomy grafiki: Wysoka (do 1,75×, bloom, cień 2048), Średnia (do 1,25×, lekki bloom, cień 1024 co 2. klatkę), Niska (80% rozdzielczości, bez bloomu/FXAA/winiety/cieni, mniej kurzu).
- Wybór głosów: ścisłe dopasowanie języka (np. `et-EE` nie jest już brane za `en`/`es`).

### Znane ograniczenia
- Krawężniki są fizyczne tylko dla postaci (auta nadal po nich przejeżdżają).
- Postać stojąca na dachu auta nie jedzie razem z nim.

## 0.2.0
### Dodano
- Interaktywna mapa (klikalne ikony, zoom, przesuwanie), nawigacja GPS po grafie ulic (A*), ponowne wyznaczanie trasy, strzałka skrętu, światełka na drodze, słup światła i dźwięk na celu, opcjonalny lektor.
- Wymowa: wybór głosu, tempo normalne/wolne, przyciski Posłuchaj / Wolniej / Powtórz / W zdaniu, ustawienia głosu, wyciszanie muzyki podczas mowy, miejsce na własne pliki MP3.
- Cztery poziomy trudności (Łatwy/Średni/Trudny/Mistrz) osobno dla matematyki, angielskiego i hiszpańskiego, statystyki, opcjonalne automatyczne dopasowanie, bez kar finansowych.
- Ponad 150 słów na język, zdania, układanki, dialogi, krótkie historyjki, rozbudowane generatory matematyki.
- System uszkodzeń aut (zadrapania, wgniecenia, pęknięte światła, dym, spadek osiągów, tryb awaryjny), wskaźnik sprawności, zapis stanu osobno dla każdego auta.
- Warsztat KUBA GARAGE: brama, mechanik, naprawa za monety, zadanie edukacyjne za zniżkę lub darmową naprawę, holownik z menu pauzy.
- Tuning: lakiery, pasy, tablica, felgi, spoilery, światła, neony, ulepszenia silnika/hamulców/przyczepności, podgląd na żywo, orbitująca kamera.
- Kamera: widoki (klawisz C), obrót myszą, kolizje z koronami drzew, wygładzone śledzenie.
- Ślady opon i kurz przy poślizgu, skok, animacja bezruchu oraz animacje wsiadania i wysiadania z auta.
- XP, poziomy gracza, osiągnięcia, 3 wyścigi na czas z medalami.
- Opcje grafiki (niska/średnia/wysoka), okno ustawień.

### Zmieniono
- Klawisz R zwraca auto do garażu, ale go **nie naprawia**.
- Jaśniejszy garaż (świetliki w dachu), poprawione oświetlenie i cienie.
- Zapis zachowuje zgodność z v0.1 (klucz `kubacity3d.save.v1`, brakujące pola uzupełniane domyślnie).

## 0.1.0
- Pierwszy prototyp: miasto 3D, auta, mapa, monety, garaż, trzy misje, zapis.
