# KUBA CITY 0.4 – plan i stan prac

Ten plik pozwala wznowić pracę po przerwie. Aktualizowany po każdym etapie.
Gałąź robocza: `claude/happy-hopper-xkjsxc`. **Nie łączyć z `main`, nie publikować na Hostingerze** bez zgody.

## Ważne ustalenia (przeczytaj przed integracją i publikacją)

1. **Kodu opublikowanej wersji nie ma w repozytorium** (commita `79e3502` też nie; na zdalnym są tylko `main`
   = `13d4752` i gałąź robocza). Porównanie z plikami z https://kubacity.ptstudio.pl/ (22.12): to 0.3 z
   repozytorium plus profile (sessionStorage `kc.profile`), sterowanie dotykowe (gałka także w aucie) i
   przewracane latarnie zapamiętywane w zapisie. Wszystko to jest w 0.4; różnice widoczne dla gracza: w aucie ◀ ▶ zamiast
   gałki, osiągnięcia w pauzie, grafika „automatyczna”. Źródła tamtej wersji warto dodać na osobnej gałęzi.
2. **Zapisy opublikowanej wersji**: `kubacity3d.save.v1` (Kuba), `…v1.dad` (Tata), `…v1.guest` (Gość), format
   v1; `fallenLamps`: `"x,z"` → kąt osi obrotu. Migracja w `core/save.ts` (testy `migration.spec.mjs` i próba
   na prawdziwych zapisach z opublikowanej gry). Starych kluczy nie usuwać – umożliwiają powrót.
   Indeks profili pamięta `savedAt` przejętego starego zapisu; nowszy (stara wersja grała po przeniesieniu)
   zastępuje profil niegrany w 0.4, a dla granego trafia do kopii `…ze-starej-wersji`.
3. Do porównań z opublikowaną wersją środowisko sesji potrzebuje dostępu sieciowego do domeny strony.

## Etapy i stan

| Etap | Zakres | Stan |
|---|---|---|
| 0 | Analiza kodu, pomiary i zrzuty „przed” (`tools/bench.mjs`) | ✅ |
| 1 | GPS, sterowanie mobilne, profile i zapisy | ✅ (testy e2e: gps, touch, profiles, core) |
| 2 | Grafika, oświetlenie, dzień i noc, wydajność, 4 poziomy jakości | ✅ (testy: graphics, quality; zrzuty) |
| 3 | Fizyka aut, kolizje i niszczone obiekty, animacje, kamera, wygląd postaci | ✅ (testy: physics, movement, look, camera-ui) |
| 4 | Ruch uliczny i piesi | ✅ (testy: traffic – jednostkowe i e2e; gps z ruchem) |
| 5 | Nowe misje, wyzwania dzienne, sklep i personalizacja | ✅ (testy: activities – jednostkowe i e2e, generators) |
| 6 | Testy całości (5 rozdzielczości, scenariusz Taty), README, CHANGELOG, paczka ZIP, raport | ✅ (`docs/RAPORT-0.4.md`) |

## Decyzje architektoniczne

### GPS (Etap 1)
- Auto: graf ulic + trasa **prawym pasem** (±2,5 m od osi) z zaokrąglonymi skrętami; wyjazd z garażu /
  parkingu i dojazd do bramy przez siatkę przejezdności (bez przechodzenia przez budynki).
- Pieszo: siatka przejezdności zbudowana z koliderów (chodniki i przejścia tanie, jezdnia droga).
- Cel poza jezdnią: trasa auta kończy się na „parkingu” przy drodze, dalej odcinek pieszy do drzwi/NPC.
- Rysowanie: wstęga na wysokości faktycznej nawierzchni (jezdnia 0,05 / blok 0,12 / chodnik 0,2) + poświata +
  przesuwające się szewrony; duże strzałki przed skrętami; pinezka i słup światła nad celem.
- Prowadzenie: monotoniczny postęp po trasie, przeliczanie po zjechaniu, „Zawróć” przy jeździe w złą stronę,
  głos polski (`speechSynthesis`, pomijany bez polskiego głosu i podczas quizu).

### Sterowanie mobilne (Etap 1)
- Warstwa dotykowa: pieszo joystick (względem kamery) + Skok/Bieg (podpowiedź działa jak przycisk akcji); w aucie kierowanie ◀ ▶ + Gaz/Hamulec/
  Ręczny/Wysiądź. Pointer Events (kilka palców naraz), obrót kamery palcem po ekranie, bez przewijania i zoomu,
  `env(safe-area-inset-*)`, układy pion i poziom.

### Profile i zapisy (Etap 1)
- `src/core/save.ts`: profile `kuba`, `tata`, `gosc`; klucz `kubacity3d.profile.<id>.v2`, kopie `.bak`
  (początek sesji), `.przed-nowa-gra`, `.przed-importem`; indeks `kubacity3d.profiles.v1` (ostatni profil,
  PIN-y jako sól + skrót).
- Migracja `kubacity3d.save.v1` / `.dad` / `.guest` → profile Kuby, Taty i Gościa (tylko gdy profil nie ma
  nowego zapisu); stare klucze zostają nienaruszone. „Nowa gra” zapisuje pusty stan (nie usuwa klucza, żeby
  migracja nie wróciła).
- Zmiana profilu i „Zapisz i wyjdź” przez przeładowanie strony. Starsza karta (także wczytana w tle) nie
  nadpisze nowszego zapisu: `save()` porównuje `savedAt` i pokazuje ostrzeżenie `#saveWarn`.
- Kopie „Sprzed Nowej gry / importu / przywrócenia” trzymają po 3 wersje; przy rotacji nigdy nie wypada
  zapis o największym postępie. Brak miejsca na kopię = operacja odmówiona.
- Ustawienia → Zapis gry: eksport/import JSON, przywracanie kopii, PIN; `src/ui/profiles.ts`.
- Dla nowych pól w `SaveData` wystarczy dopisać je do `defaultSave()` (scalanie zachowuje nieznane pola).
  Zmiana znaczenia istniejącego pola → nowa wersja `v` i migracja w `upgrade()`.

### Grafika i oświetlenie (Etap 2)
- Powtarzalne obiekty (drzewa 6 gatunków z LOD, latarnie, ławki, kosze, hydranty, znaki) to thin instances
  w `src/world/propField.ts`; każdy egzemplarz ma referencję (`PropRef`) – można go przewrócić (`setMatrix`)
  i przywrócić (`rest`). Lista rzeczy do przewrócenia: `city.breakables`.
- Proceduralne tekstury (asfalt, płyty, trawa), cienie kontaktowe (auta, postać, NPC), odbicie nieba w lakierze
  i szybach, napisy szyldów w jednym atlasie.
- Cień rzucają tylko bryły w pobliżu gracza (`game.refreshCasters`).
- Cykl doby 30 min (`src/world/daynight.ts`): niebo, słońce/księżyc, okna, latarnie, reflektory; ustawienie
  „Zawsze dzień”; pora dnia w zapisie (`timeOfDay`).
- Grafika: auto (domyślnie) / niska / średnia / wysoka (`src/core/quality.ts`); tryb auto najpierw obniża
  rozdzielczość, potem poziom; po obniżeniu nie wraca do wyższego w tej sesji (bez skakania).

### Fizyka, kolizje, animacje (Etap 3)
- `src/world/destructibles.ts`: latarnie, znaki i kosze. Słabe uderzenie (< próg) – chwianie, auto stoi na
  koliderze; mocne – kolider wyłączony przed krokiem fizyki, obiekt pada w kierunku jazdy, auto `knock()`
  (lekkie zarysowanie), latarnia gaśnie. Stan w zapisie profilu (`save.fallen`: `"rodzaj:x,z"` → kierunek);
  „Napraw miasto” w pauzie stawia wszystko.
- Auta: płynny gaz, hamulec ręczny z kontrolowanym poślizgiem, parametry na auto (`response`, `drift`,
  `roll`, `spring`, `engine` w `config/cars.ts`), koła na krawężnikach + nadwozie na sprężynie, światła STOP
  i cofania, drzwi przy wsiadaniu, dźwięk silnika z „biegami”.
- Postać: łokcie, kolana, głowa; pozy (chód/bieg, schody, skok, lądowanie, bezruch, wsiadanie) mieszane
  płynnie (`entities/character.ts`, `player.ts`). Strój: `save.look` (osobno dla profilu), okno „Wygląd”.
- Kamera: przy cofaniu wyżej i patrzy za auto, przy ścianach 3 promienie i unoszenie zamiast wejścia w mur.

### Ruch uliczny i mieszkańcy (Etap 4)
- `src/traffic/`: `lanes.ts` (pasy, łuki, światła – jeden zegar sygnalizacji dla gry i aut), `sim.ts`
  (auta: rezerwacja skrzyżowań, czerwone, omijanie stojących przeszkód i przewróconych latarni, ustępowanie
  pieszym; po 6 s czekania za autem gracza – klakson i cofnięcie), `peds.ts` (spacerowicze po chodnikach
  i pasach), `avoid.ts` (odskok przed autem – nikogo nie da się potrącić), `view.ts`/`traffic.ts` (thin
  instances, liczba wg ustawienia i jakości; w czasie wyścigu ulice są puste).
- Ustawienia → „Ruch uliczny”: wyłączony / mały / średni (domyślnie) / duży; limit zależny od jakości grafiki.
- Auta z ruchu mają kinematyczne kolidery (grupa `TIER.TRAFFIC`); na dach stojącego można wskoczyć.

### Nowe misje, sklep, personalizacja (Etap 5)
- Sześć zadań w mieście (`src/activities/`): paczki, taxi, skarby, parkowanie, szkoła jazdy, zbieranie EN/ES.
  `ActivityManager` trzyma najwyżej jedno naraz, `save()` każdego trafia do `save.task` i wraca po
  odświeżeniu; `TaskPanel` (#task) pokazuje krok, 🔊 i ✖ (przerwanie po drugim dotknięciu). Nowe zadanie:
  klasa w `src/activities/`, wpis w `config/activities.ts` i `manager.ts`.
- Dwie misje quizowe u postaci: „Zakupy i reszta” (matematyka) i „Znaki drogowe” (nowy przedmiot `road`),
  generatory w `missions/townGenerators.ts`, obrazki znaków `gfx/roadSigns.ts`; opisy poziomów zależą od
  generatora (`LEVEL_SHORT`).
- Sklep 🎒 (`ui/shop.ts`): wyzwania dnia, auta (5, w tym terenówka i lodowóz), styl; dodatki w
  przymierzalni (`ui/look.ts`, `config/shop.ts`), lakiery i felgi w warsztacie. Tylko monety z gry.
- Wyzwania dnia (`core/daily.ts`): 3 losowane z daty + premia za komplet; brak serii i kar za nieobecność.
- Układ paska górnego: cel/zadanie/GPS omijają przyciski i liczniki od 360 px do 1920 px szerokości
  (media queries w `style.css`); na wąskim lub niskim ekranie dźwięk i muzyka są w menu pauzy.

## Pomiary „przed” (commit `8cd5d41`)

`node tools/bench.mjs --dist <dist> --out <katalog>` – headless Chromium z **programowym** renderowaniem
(SwiftShader). Czasy klatek służą tylko do porównania wersji na tej samej maszynie, nie mówią nic o FPS
na telefonie. Wywołania rysowania i trójkąty nie zależą od sprzętu.

| Widok | pieszo: rys. / tys. trójk. / ms | auto: rys. / tys. trójk. / ms | GPS: rys. / ms |
|---|---|---|---|
| 1920×1080 | 119 / 256 / 426 | 176 / 359 / 527 | 179 / 542 |
| 1366×768 | 119 / 256 / 236 | 175 / 359 / 364 | 179 / 331 |
| 390×844 (DPR 2) | 89 / 250 / 249 | 109 / 306 / 338 | 111 / 319 |
| 844×390 (DPR 2) | 120 / 257 / 252 | 183 / 361 / 282 | 187 / 301 |
| 1024×768 | 113 / 253 / 181 | 161 / 343 / 223 | 165 / 231 |

Scena: 940 siatek, 451 tys. wierzchołków, 70 materiałów, 42 tekstury. Paczka: 12,1 MB (3,39 MB gzip);
Babylon.js 7,5 MB (import całego pakietu – do zoptymalizowania), Rapier 4,3 MB.

### Po etapie 2 (commit `8d7bcae`)
| Widok | pieszo: rys. / tys. trójk. / ms | auto | GPS: rys. / ms |
|---|---|---|---|
| 1920×1080 | 183 / 220 / 416 | 238 / 352 / 468 | 244 / 484 |
| 390×844 (auto-jakość, skala 0,57) | 145 / 191 / 240 | 176 / 283 / 272 | 182 / 286 |

Czasy klatek (SwiftShader) nieco lepsze niż przed zmianami, ale wywołań rysowania o ok. 50% więcej –
do ograniczenia w etapie 6 (`tools/bench.mjs`).

### Etap 6 – poprawki po testach całości
- Ekspozycja obrazu jest zapisywana tylko po realnej zmianie (`applyDaylight`): zapis w każdej klatce
  unieważniał shadery wszystkich materiałów i podwajał czas skryptów (ok. 13 → 6–8 ms na tej maszynie).
  Nie ustawiać w pętli gry właściwości `imageProcessing` ani innych, które unieważniają materiały.
- Kamera obraca się lekko w bok, gdy pień drzewa stoi między nią a postacią (`phys.trunkBetween`).
- Powitania z imieniem profilu (`core/greet.ts`, znaczniki `{imie}` / `{name}`).
- Babylon.js tylko przez głębokie importy; efekty uboczne silnika w `src/gfx/babylonFeatures.ts`.
  Import z `'@babylonjs/core'` przywróciłby 7,5 MB silnika.
- Raport: `docs/RAPORT-0.4.md`. Paczka: `npm run build`, potem ZIP zawartości `dist/` (z `.htaccess`).

### Po etapie 6 (finalny build)
| Widok | pieszo: rys. / tys. trójk. / skrypty ms | auto | GPS: rys. / skrypty ms |
|---|---|---|---|
| 1920×1080 | 239 / 243 / 8,0 | 258 / 363 / 7,9 | 267 / 6,7 |
| 1366×768 | 237 / 244 / 6,8 | 255 / 364 / 6,7 | 266 / 7,2 |
| 390×844 (DPR 2) | 191 / 213 / 6,9 | 206 / 295 / 7,2 | 216 / 6,5 |
| 844×390 (DPR 2) | 244 / 244 / 7,9 | 267 / 368 / 7,4 | 281 / 6,6 |
| 1024×768 | 220 / 237 / 7,6 | 245 / 340 / 6,8 | 257 / 7,3 |

Scena: 1211 siatek, 531 tys. wierzchołków, 95 materiałów, 45 tekstur. Paczka: 7,1 MB (2,3 MB gzip).
Skrypty w 0.3: 4,8–7,3 ms. Jeśli na telefonie zabraknie klatek, najwięcej da łączenie modeli drzew
(6 gatunków × sektor) i mniej siatek na auto.

## Jak sprawdzać

```bash
npm run typecheck
npm test            # testy jednostkowe
npm run build
npm run test:e2e    # Playwright (najpierw build); E2E_SLOW=1 uruchamia też wyścigi
node tools/bench.mjs
```

## Przegląd kodu etapu 1 (commit 620216c) – poprawione razem z etapem 2
- [x] 1. Starsza karta nie nadpisuje nowszego zapisu (test e2e „karta z tła”).
- [x] 2. Rotacja kopii chroni zapis z postępami (test „4 nowe gry”).
- [x] 3. „Przywróć kopię” najpierw zachowuje bieżący stan.
- [x] 4. Komunikat o zapisie zależy od wyniku; widoczne ostrzeżenie o drugiej karcie.
- [x] 5. Brak miejsca: nowa gra / import / przywrócenie odmawiają; nieudana migracja v1 nie gubi postępów.
- [x] 6. GPS nie gubi pierwszego skrętu (test w `tests/nav.test.ts`).
- [x] 7. HUD nad strefami dotyku (test `elementFromPoint`).
- [x] 8. Trzymany gaz działa po starcie wyścigu (test dotyku).
