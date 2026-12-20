# 🚗 KUBA CITY 3D

Edukacyjna gra 3D z otwartym światem dla dzieci w wieku 7–10 lat. Kolorowe, niskopoligonowe miasto 500×500 m do zwiedzania pieszo i samochodem, z monetami do zbierania i trzema misjami edukacyjnymi (matematyka do 20, angielski, hiszpański).

Technologie: **Babylon.js 9**, **TypeScript**, **Vite**, fizyka **Rapier** (WASM wbudowany w paczkę), zapis w **LocalStorage**. Gra jest w całości statyczna i działa na zwykłym hostingu. Cała grafika to geometria generowana w kodzie, a dźwięk jest syntezowany (WebAudio) – bez plików modeli, tekstur i audio, bez płatnych API, bez cudzych zasobów.

## Sterowanie

| Klawisz | Akcja |
|---|---|
| W / S | do przodu / do tyłu (pieszo i autem) |
| A / D | skręt |
| Shift | bieg |
| Spacja | hamulec ręczny (drift) |
| E | wsiadanie / wysiadanie, rozmowa z nauczycielem, zakup auta w garażu (naciśnij E dwa razy) |
| M | mapa miasta (klikalne ikony, zoom, przesuwanie, „Ustaw GPS”) |
| R | powrót do garażu (nie naprawia auta!) |
| G | włącz / wyłącz nawigację GPS |
| C | zmiana kamery (standardowa / blisko / daleko / z maski) |
| Spacja (pieszo) | skok |
| Esc | pauza |
| Mysz (przeciąganie) | obrót kamery |
| 1–4 | odpowiedzi w misjach |

## Co jest w grze

- miasto 4×4 kwartały, 31 typów budynków, ulice, skrzyżowania z sygnalizacją, pasy, chodniki, parki, ławki, latarnie, drzewa,
- postać z animacją chodu, kamera trzecioosobowa (omija budynki),
- samochody z przyspieszaniem, hamowaniem, cofaniem, skrętem, hamulcem ręcznym i kolizjami,
- garaż z trzema autami (Mini – darmowe, Cruiser – 120, Racer – 300 monet),
- minimapa w czasie rzeczywistym, duża mapa (M), HUD z pieniędzmi i prędkością,
- ok. 480 monet (odnawiają się codziennie),
- trzy misje: **Pani Liczba** (matematyka), **Mr. Tom** (angielski), **Señora Luna** (hiszpański),
- automatyczny zapis (LocalStorage, klucz `kubacity3d.save.v1`).

## Nowości w wersji 0.2

- **Mapa i GPS** – klikalna mapa (M) z misjami, garażem, warsztatem i wyścigami; dowolny punkt jako cel; fioletowa trasa po prawdziwych ulicach (A*), przeliczana po zjechaniu z drogi, strzałka skrętu, słup światła na celu, podpowiedzi głosowe.
- **Wymowa i poziomy** – Web Speech API z automatycznym wyborem najlepszego głosu (en-GB/US, es-ES/MX, pl-PL), przyciski Posłuchaj / Wolniej / Powtórz, ustawienia głosu. 4 poziomy trudności dla każdego przedmiotu (50 / 100 / 200 / 350 monet bazowo), ponad 150 słów na język, losowa matematyka, podpowiedzi i wyjaśnienia. Architektura pod własne pliki MP3: `public/audio/README.md`.
- **Uszkodzenia** – 100 pkt sprawności, wgniecenia, pęknięte światła, lekki dym, spadek osiągów w pięciu przedziałach. Bez ognia i wybuchów.
- **KUBA GARAGE** – warsztat z bramą, mechanikiem Maxem, naprawą (2 monety za punkt), zadaniem edukacyjnym za tańszą/darmową naprawę oraz **holownikiem** (menu pauzy, za darmo).
- **Tuning** – 18 lakierów (połysk/metalik/mat), pasy, tablica, 5 felg, 3 spoilery, światła, neony, 3 poziomy silnika/hamulców/przyczepności; podgląd na żywo przed zakupem; stan zapisywany osobno dla każdego auta.
- **Kamera i świat** – widoki (C), kolizje kamery z budynkami i koronami drzew, ślady opon i kurz, skok.
- **XP, osiągnięcia, wyścigi** – poziomy gracza, 8 osiągnięć, 3 wyścigi na czas z odliczaniem, punktami kontrolnymi i medalami.

Testy: `npm test` (generatory zadań i system uszkodzeń), `npm run typecheck`.
Testy przeglądarkowe (Playwright, headless Chromium): `npm run test:e2e` (buduje grę i uruchamia scenariusze z `tests/e2e/`). Wolny bot jeżdżący po wyścigach: `E2E_SLOW=1 npm run test:e2e` lub `node tests/e2e/run.mjs race-bot` (opcje `E2E_RACE=r1|r2|r3`, `E2E_CAR=mini|cruiser|racer`). Wymaga zainstalowanego `playwright` (lokalnie lub globalnie).

## Uruchomienie lokalne

Wymagany Node.js 18+.

```bash
npm install
npm run dev
```

Build produkcyjny i podgląd:

```bash
npm run build
npm run preview
```

Wynik builda trafia do katalogu `dist/`.

## Wdrożenie na Hostinger

1. Lokalnie wykonaj `npm install` i `npm run build`.
2. Zaloguj się do hPanel → **Pliki → Menedżer plików** (albo użyj FTP).
3. Wejdź do `public_html` (lub do podkatalogu, np. `public_html/kubacity`).
4. Wgraj **zawartość** katalogu `dist/` (pliki `index.html`, `assets/`, `.htaccess`). Najprościej: spakuj zawartość `dist` do ZIP, wgraj i użyj „Wypakuj”.
5. Otwórz swoją domenę (lub domenę/podkatalog). Gra używa ścieżek względnych (`base: './'`), więc działa także w podkatalogu.

Uwagi:
- Plik `.htaccess` (z `public/`) ustawia typy MIME dla `.js`/`.wasm`, kompresję i cache. Jeśli go nie widzisz w menedżerze, włącz pokazywanie plików ukrytych.
- Paczka waży ok. 12 MB (po gzip ok. 3,3 MB); pierwsze wczytanie może chwilę potrwać.
- Gra wymaga HTTPS lub localhost tylko dla niektórych funkcji przeglądarki (np. mowy); sama działa także po HTTP. Na Hostingerze włącz darmowy SSL.
- Po aktualizacji gry wgraj nową zawartość `dist/` i odśwież stronę (Ctrl+F5).
- Biały ekran: sprawdź konsolę (F12) – zwykle brakuje folderu `assets/` albo plik trafił do złego katalogu.

## Architektura

```
src/
  config/     ← dane: world, cars, buildings, districts, missions, vocab, tuning, races, difficulty
  core/       ← game (pętla), input, audio, speech, save, events, rng, progress, workshopFlow, raceFlow
  nav/        ← graf ulic, A*, nawigacja GPS
  gfx/        ← geo (generator brył), materials, signs, carModel
  world/      ← city, roads, buildingBuilder, yards, props, coins, sky, npcs, workshop, effects
  entities/   ← player, car, character, cameraRig
  physics/    ← opakowanie Rapiera
  missions/   ← generatory pytań, menedżer misji
  ui/         ← hud, minimap, dialog, settings, workshop, tuningPanel
```

### Jak dodać…

- **samochód**: nowy wpis w `src/config/cars.ts` (cena, prędkość, kolory, przyspieszenie),
- **budynek**: nowy `BuildingDef` w `src/config/buildings.ts`, potem użyj jego id w `districts.ts`,
- **dzielnicę/kwartał**: edytuj `BLOCKS` w `src/config/districts.ts` (rzędy N/S/W/E + typ dziedzińca: park, ogród, plac, rynek, plac zabaw…),
- **misję**: wpis w `src/config/missions.ts` i, jeśli potrzeba nowego typu pytań, generator w `src/missions/generators.ts` (rejestr `GENERATORS`),
- **słówka**: lista `VOCAB` w `src/config/vocab.ts`.

## Licencja i źródła

Wszystkie modele, kolory i dźwięki powstają proceduralnie w kodzie tego projektu. Gra nie używa żadnych zasobów z gier innych firm ani płatnych usług. Brak przemocy, broni i agresji.
