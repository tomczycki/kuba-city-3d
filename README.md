# 🚗 KUBA CITY 3D

Edukacyjna gra 3D z otwartym światem dla dzieci w wieku 7–10 lat. Kolorowe miasto 500×500 m do zwiedzania pieszo i samochodem: matematyka, angielski i hiszpański, zadania w mieście, sklep za monety z gry, ruch uliczny oraz dzień i noc.

Technologie: **Babylon.js 9**, **TypeScript**, **Vite**, fizyka **Rapier** (WASM wbudowany w paczkę). Gra jest w całości statyczna i działa na zwykłym hostingu – na komputerze, telefonie i tablecie, bez instalowania aplikacji. Cała grafika to geometria generowana w kodzie, a efekty i muzyka są syntezowane (WebAudio): bez plików modeli i tekstur. Jedyne pliki dźwiękowe to nagrania lektora (MP3), dzięki którym wymowę słychać także na urządzeniu bez głosów systemowych. Bez płatnych usług, reklam i prawdziwych płatności. Bez przemocy.

## Sterowanie

### Klawiatura i mysz

| Klawisz | Akcja |
|---|---|
| W / S (strzałki) | do przodu / do tyłu (pieszo i autem) |
| A / D (strzałki) | skręt |
| Shift | bieg |
| Spacja | pieszo: skok, w aucie: hamulec ręczny |
| E | wsiadanie / wysiadanie, rozmowa, zakup auta w garażu (naciśnij dwa razy) |
| M | mapa miasta i lista zadań |
| K | wyzwania dnia i sklep 🎒 |
| G | włącz / wyłącz nawigację GPS |
| R | powrót do garażu (nie naprawia auta) |
| C | zmiana kamery |
| Esc | pauza / zamknięcie okna |
| Mysz (przeciąganie, kółko) | obrót i przybliżanie kamery |
| 1–4 | odpowiedzi w zadaniach |

### Telefon i tablet

Na ekranie dotykowym sterowanie pojawia się samo i zmienia się zależnie od tego, czy grasz pieszo, czy w aucie:

- **pieszo:** gałka (chodzenie względem kamery) i przyciski **Skok**, **Bieg** (włącz / wyłącz), 📷,
- **w aucie:** ◀ ▶ (kierowanie), **Gaz**, **Hamulec**, **Ręczny**, **Wysiądź**, 📷,
- obrót kamery: przesuń palcem po ekranie; dwa palce to zoom; działa kilka palców naraz,
- podpowiedź „wsiądź / porozmawiaj” jest przyciskiem.

Strona nie przewija się i nie powiększa w czasie gry, a przyciski omijają wycięcia ekranu (`env(safe-area-inset-*)`). Działa w pionie i w poziomie.

## Co jest w grze

### Nawigacja GPS
Dotknięcie misji lub zadania na mapie (albo na liście) od razu włącza nawigację i zamyka mapę. Na jezdni widać ciągłą fioletową linię z przesuwającymi się strzałkami, duże strzałki przed skrętami i pinezkę nad celem. Panel pokazuje odległość do celu i do następnego skrętu, komunikat „Zawróć” i przycisk anulowania; po złym skręcie trasa liczy się od nowa. Głos mówi po polsku („Za 50 metrów skręć w prawo”) i czeka, aż lektor lekcji skończy. GPS prowadzi autem i pieszo, także z garażu i do samych drzwi.

### Zadania edukacyjne i zadania w mieście
- quizy u nauczycieli: **matematyka** (od dodawania do ułamków i liczb rzymskich), **angielski** i **hiszpański** (209 słówek na język, zdania, dialogi, historyjki), **zakupy i reszta**, **znaki drogowe** – cztery poziomy trudności otwierane po kolei, gwiazdki i monety zależne od odpowiedzi dobrze za pierwszym razem (poniżej połowy 0, komplet 100% nagrody + 20%, powtarzanie opanowanego materiału za połowę),
- w szkołach językowych dwa tryby: **📖 Poznaj słówka** (karty z wymową i tłumaczeniem zdań, potem sprawdzian z premią) i **🎯 Sprawdź się**; słówka z błędami wracają w następnych lekcjach (inteligentne powtórki, osobno dla każdego profilu),
- zadania w mieście: **kurier** (paczki), **taksówka**, **poszukiwacz skarbów** („ciepło–zimno”), **mistrz parkowania**, **szkoła jazdy** (światła, STOP, strefa 30 – zdobądź prawo jazdy), **zbieranie słówek** po angielsku i hiszpańsku,
- **wyzwania dnia** (losowane z daty, bez serii i bez kar za nieobecność), XP, poziomy gracza, osiągnięcia i 3 wyścigi na czas.

### Sklep i wygląd
Za monety z gry: auta (Kuba Mini za darmo, City Cruiser, a od ⭐ poziomu 5/7/10: Speedy Racer, Terenówka Tygrys, Lodowóz Bingo), lakiery, pasy, felgi, spoilery, światła i ulepszenia w warsztacie KUBA GARAGE, wzory na koszulce, okulary, słuchawki, korona, plecak, peleryna i inne dodatki. Kolory koszulki, spodni, butów i czapki są darmowe w przymierzalni. Wygląd zapisuje się osobno dla każdego gracza.

### Miasto
Ulice z sygnalizacją i przejściami, 32 typy budynków, parki, place zabaw, parkingi, przystanki, drzewa, ławki, latarnie, kosze, hydranty i znaki. Płynny cykl dnia i nocy (30 minut); w nocy świecą latarnie, reflektory i okna (można też wybrać „Zawsze dzień”). Po mieście jeżdżą auta (pasy, światła, ustępowanie) i chodzą mieszkańcy, których nie da się potrącić.

### Auta i kolizje
Płynne przyspieszanie i hamowanie, skręt zależny od prędkości, hamulec ręczny z kontrolowanym poślizgiem, praca zawieszenia, koła na krawężnikach, światła STOP i cofania, ślady opon, dźwięk silnika. Każde auto prowadzi się trochę inaczej. Latarnie, znaki i kosze można przewrócić mocnym uderzeniem (latarnia gaśnie); „Napraw miasto” w menu pauzy przywraca je. System uszkodzeń i warsztat działają jak wcześniej.

## Profile i zapisy

- Trzy profile: **Kuba**, **Tata**, **Gość**. Każdy ma osobne postępy (także nauki słówek i powtórek), monety, auta, osiągnięcia, wygląd, poziomy trudności, pozycję, aktywne zadanie i ustawienia.
- Zapis jest automatyczny; w menu pauzy są też „Zapisz grę” i „Zapisz i wyjdź”. Po powrocie gra zaczyna się w ostatnim miejscu.
- Zapisy są **tylko w tej przeglądarce** (LocalStorage). Ktoś, kto wejdzie na stronę z innego urządzenia, nie widzi i nie zmienia postępów Kuby ani Taty.
- **Kopie zapasowe:** gra trzyma kopię z początku sesji oraz sprzed „Nowej gry”, importu i przywrócenia (Ustawienia → Zapis gry → Przywróć kopię).
- **Eksport / import:** Ustawienia → Zapis gry. Eksport tworzy plik JSON; import na innym urządzeniu (lub po wyczyszczeniu przeglądarki) przywraca postępy.
- **PIN** (opcjonalny) chroni profil przed przypadkową zmianą na wspólnym urządzeniu. To nie jest zabezpieczenie przed kimś, kto ma dostęp do przeglądarki.
- Zapisy z poprzedniej wersji (`kubacity3d.save.v1`, a ze strony opublikowanej także `…v1.dad` i `…v1.guest`) trafiają do profili Kuby, Taty i Gościa. Stare klucze zostają nienaruszone. Jeśli stara wersja zapisze coś później (otwarta karta, powrót do niej), profil niegrany w 0.4 przejmie te postępy, a grany dostanie je jako kopię „Z poprzedniej wersji gry”.

## Grafika i wydajność

Ustawienia → Grafika: **Automatyczna** (domyślna), **Niska**, **Średnia**, **Wysoka**. Tryb automatyczny najpierw obniża rozdzielczość, potem poziom, i w tej samej sesji nie podnosi ich z powrotem (bez przeskakiwania). Na niskiej grafice ruch uliczny jest mniejszy. W Ustawieniach można włączyć licznik FPS.

## Uruchomienie lokalne i testy

Wymagany Node.js 20.19+ (albo 22.12+).

```bash
npm install
npm run dev
```

Build produkcyjny i podgląd:

```bash
npm run build
npm run preview
```

Testy:

```bash
npm run typecheck
npm test
npm run build && npm run test:e2e
```

`npm test` to testy jednostkowe (generatory zadań, uszkodzenia, nawigacja, jakość grafiki, ruch uliczny, zadania w mieście, komplet nagrań lektora). `npm run test:e2e` uruchamia scenariusze Playwright z `tests/e2e/` w headless Chromium (wymaga `playwright`). Wolne scenariusze (bot jeżdżący po wyścigach i pełny scenariusz profilu Taty): `E2E_SLOW=1 npm run test:e2e` albo `node tests/e2e/run.mjs race-bot` / `node tests/e2e/run.mjs scenario-tata`. Pomiary i zrzuty w pięciu rozdzielczościach: `node tools/bench.mjs` (renderowanie programowe – nie mówi nic o FPS na prawdziwym telefonie).

Wynik builda trafia do katalogu `dist/`.

## Wymowa (lektor)

- Lektor czyta po angielsku, hiszpańsku i polsku: najpierw naturalny głos urządzenia (jeśli jest), inaczej nagrania z gry. Źródło i głosy wybiera się w **Ustawienia → Wymowa i głos lektora**, tam też test dźwięku dla każdego języka (zwykły i wolny).
- W lekcjach: 🔊 **Posłuchaj**, 🐢 **Wolniej**, 🔁 **Powtórz**. Zadanie ze słuchu ma przycisk „📖 Nie słyszysz? Pokaż tekst”, a gdy dźwięku nie da się odtworzyć, tekst pojawia się sam – punkty są takie same.
- W sprawdzianie lektor nie zdradza odpowiedzi: gdy odpowiedź jest w nauczanym języku, przyciski odblokowują się dopiero po niej („🔒 po odpowiedzi”). Po dobrej odpowiedzi czyta poprawną wymowę, po drugim błędzie pokazuje i czyta rozwiązanie.
- Na telefonie lektor rusza po pierwszym dotknięciu ekranu (tak działają przeglądarki). Na iPhonie sprawdź wyciszenie i głośność.

## Wdrożenie na Hostinger (kubacity.ptstudio.pl)

**Zanim cokolwiek wgrasz, zrób kopię zapasową strony:**

1. W hPanel → **Pliki → Menedżer plików** wejdź do katalogu strony, zaznacz wszystko (także pliki ukryte, np. `.htaccess`), **spakuj** i **pobierz** ZIP na komputer. Dzięki temu można wrócić do poprzedniej wersji.
2. Nie czyść danych przeglądarki na urządzeniach graczy – zapisy są tylko tam (poprzednia opublikowana wersja nie ma eksportu; 0.4 przenosi jej postępy sama).

**Wdrożenie:**

3. Rozpakuj paczkę produkcyjną (albo zbuduj: `npm install`, `npm run build` i spakuj **zawartość** `dist/`).
4. Wgraj zawartość (pliki `index.html`, `assets/`, `audio/`, `.htaccess`) do katalogu strony, zastępując stare pliki.
5. Otwórz stronę i odśwież bez pamięci podręcznej (Ctrl+F5; na telefonie zamknij kartę i otwórz ją ponownie).

**Powrót do poprzedniej wersji:** wgraj i rozpakuj ZIP z kroku 1. Stara wersja zobaczy postępy sprzed aktualizacji. To, co gracz zdobędzie po powrocie, po ponownym wdrożeniu 0.4 będzie w kopiach profilu (Ustawienia → Zapis gry).

Uwagi:
- Plik `.htaccess` (z `public/`) ustawia typy MIME dla `.js`/`.wasm`, kompresję i cache. Jeśli go nie widzisz w menedżerze, włącz pokazywanie plików ukrytych.
- Gra używa ścieżek względnych (`base: './'`), więc działa także w podkatalogu.
- Włącz na Hostingerze darmowy SSL (HTTPS) – część funkcji przeglądarki (np. mowa) tego wymaga.
- Po wdrożeniu sprawdź, czy `https://…/audio/manifest.json` się otwiera (bez katalogu `audio/` gra nie ma nagrań lektora).
- Biały ekran: sprawdź konsolę (F12) – zwykle brakuje folderu `assets/` albo plik trafił do złego katalogu.

## Architektura

```
src/
  config/     ← dane: world, cars, buildings, districts, missions, activities, places, shop, vocab, tuning, races, difficulty, time
  core/       ← game (pętla), input, audio, speech, save, daily, look, progress, quality, events, rng, workshopFlow, raceFlow
  nav/        ← graf ulic, siatka przejezdności, planowanie, nawigacja GPS i rysowanie trasy
  traffic/    ← pasy i światła, ruch aut, piesi, uniki
  activities/ ← zadania w mieście (kurier, taxi, skarby, parkowanie, szkoła jazdy, zbieranie)
  missions/   ← generatory pytań, menedżer misji
  gfx/        ← geo (generator brył), materials, signs, roadSigns, carModel
  world/      ← city, roads, buildingBuilder, yards, props, propField, destructibles, daynight, sky, npcs, coins, workshop, effects
  entities/   ← player, character, car, carDamage, cameraRig
  physics/    ← opakowanie Rapiera
  ui/         ← hud, minimap, gpsPanel, dialog, taskPanel, touch, settings, profiles, shop, look, workshop, tuningPanel
```

### Jak dodać…

- **samochód**: nowy wpis w `src/config/cars.ts` (cena, prędkość, przyspieszenie, przyczepność, zawieszenie, kolory),
- **budynek**: nowy `BuildingDef` w `src/config/buildings.ts`, potem użyj jego id w `districts.ts`,
- **dzielnicę/kwartał**: edytuj `BLOCKS` w `src/config/districts.ts`,
- **misję (quiz)**: wpis w `src/config/missions.ts` i, jeśli potrzeba nowego typu pytań, generator w `src/missions/`,
- **zadanie w mieście**: klasa w `src/activities/`, wpis w `src/config/activities.ts` i w `src/activities/manager.ts`,
- **dodatek do stroju**: wpis w `src/config/shop.ts` i obsługa w `src/entities/character.ts`,
- **słówka**: `src/config/vocab.ts`,
- **nową wypowiedź lektora**: dopisz ją w `src/config/speechCatalog.ts` i dograj (`public/audio/README.md`),
- **funkcję Babylon.js**, która „nie istnieje” w działaniu: importujemy silnik moduł po module, więc dopisz potrzebny moduł w `src/gfx/babylonFeatures.ts`.

## Licencja i źródła

Wszystkie modele, kolory i dźwięki powstają proceduralnie w kodzie tego projektu. Gra nie używa żadnych zasobów z gier innych firm ani płatnych usług.
