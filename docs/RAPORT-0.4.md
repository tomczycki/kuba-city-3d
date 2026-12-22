# KUBA CITY 0.4 – raport

Gałąź: `claude/happy-hopper-xkjsxc`. **Nic nie zostało opublikowane na Hostingerze, `main` bez zmian.**

## Zanim opublikujesz (ważne)

1. **W repozytorium nie ma commita `79e3502`** ani części funkcji opisanych w zadaniu jako istniejące (profile, sterowanie dotykowe, przewracane latarnie). Wersja na https://kubacity.ptstudio.pl/ mogła powstać z nowszych, lokalnych zmian. Nie porównałem jej, bo sieć tej sesji blokuje tę domenę. Jeśli masz te zmiany na komputerze, wypchnij je na osobną gałąź przed publikacją – inaczej nowa paczka może nadpisać działające funkcje.
2. **Format zapisów opublikowanej wersji nie jest znany.** Nowa gra nie usuwa cudzych danych z przeglądarki, a nieczytelny zapis pod swoim kluczem odkłada na bok (`.uszkodzony`). Postępy nie znikną, ale mogą nie być widoczne, dopóki nie dopiszę do nich przejścia.

## Co się zmieniło

- **GPS:** dotknięcie misji od razu włącza trasę i zamyka mapę; ciągła fioletowa linia na jezdni i chodnikach z szewronami, strzałki przed skrętami, pinezka nad celem, odległości, „Zawróć”, przeliczanie, głos po polsku, anulowanie; autem i pieszo aż do drzwi.
- **Grafika:** nowe drzewa, tekstury asfaltu, chodników i trawy, cienie kontaktowe i miękkie, odbicia w lakierze i szybach, niebo z chmurami, mgła; przystanki, hydranty, kosze, znaki, klomby, place zabaw, parkingi.
- **Dzień i noc:** pełny cykl w 30 minut, latarnie, reflektory, okna; opcja „Zawsze dzień”.
- **Auta i kolizje:** nowe prowadzenie (inne dla każdego auta), hamulec ręczny, zawieszenie, krawężniki, STOP i cofanie, ślady opon, dźwięk silnika; przewracane latarnie, znaki i kosze z „Napraw miasto”.
- **Postać:** nowe animacje, kamera przy ścianach, drzewach i cofaniu, wybór koszulki, spodni, butów i czapki.
- **Miasto:** auta AI (pasy, światła, ustępowanie) i piesi, których nie da się potrącić; natężenie: wyłączony, mały, średni, duży.
- **Zadania i sklep:** kurier, taksówka, skarby, parkowanie, szkoła jazdy, zbieranie słówek EN/ES, zakupy i reszta, znaki drogowe, wyzwania dnia, sklep za monety z gry. Szkoły mają więcej treści: 209 słówek na język, nowe zdania, dialogi i historyjki oraz 9 nowych typów zadań z matematyki.
- **Telefon i tablet:** osobne sterowanie pieszo i w aucie, kilka palców naraz, bez przewijania i zoomu, pion i poziom.
- **Profile i zapisy:** Kuba, Tata, Gość, opcjonalny PIN, „Zapisz i wyjdź”, eksport i import do pliku, kopie zapasowe, migracja starego zapisu do profilu Kuby.

## Zrzuty przed i po

Zrzuty z przeglądarki z programowym renderowaniem (bez karty graficznej), na tej samej maszynie, ustawienie „wysoka”.

**Pieszo (laptop)**
![Pieszo przed i po](raport-0.4/przed-po-pieszo.jpg)

**W aucie (laptop)**
![W aucie przed i po](raport-0.4/przed-po-auto.jpg)

**GPS przed skrętem (laptop)**
![GPS przed skrętem](raport-0.4/przed-po-gps-skret.jpg)

**Trasa widziana z góry**
![Trasa z góry](raport-0.4/przed-po-gps-z-gory.jpg)

**Wybór szkoły na mapie (telefon poziomo)**
![Mapa na telefonie](raport-0.4/przed-po-mapa-telefon.jpg)

**Telefon pionowo: start i GPS**
![Start w pionie](raport-0.4/przed-po-start-pion.jpg)
![GPS w pionie](raport-0.4/przed-po-gps-pion.jpg)

**Tablet i komputer**
![Tablet](raport-0.4/przed-po-tablet.jpg)
![Komputer](raport-0.4/przed-po-komputer.jpg)

**Nowości**
| Noc | Pieszo z GPS (telefon) |
|---|---|
| ![Noc](raport-0.4/noc.jpg) | ![GPS pieszo](raport-0.4/gps-pieszo-telefon.jpg) |
| **Zakupy i reszta** | **Znaki drogowe** |
| ![Zakupy](raport-0.4/sklep-zadanie.jpg) | ![Znaki](raport-0.4/znaki.jpg) |
| **Wygląd postaci** | **Ruch uliczny** |
| ![Wygląd](raport-0.4/wyglad.jpg) | ![Ruch](raport-0.4/ruch.jpg) |

## Wyniki testów

- `npm run typecheck` i `npm run build`: bez błędów.
- `npm test` (generatory zadań, uszkodzenia, nawigacja, grafika, ruch, zadania): wszystkie przeszły.
- Testy przeglądarkowe: 14 scenariuszy, także bot wyścigowy i scenariusz Taty, bez błędów strony. W ostatnim pełnym przebiegu nie przeszło jedno sprawdzenie (wysokość kamery przy cofaniu): test czekał stałe 2,5 s, a kamera podnosi się płynnie klatka po klatce. Test czeka teraz na efekt (próg bez zmian) i ten scenariusz przechodzi.

Scenariusz Taty (telefon poziomo 844×390, bez teleportacji): wybór profilu Tata → wejście do auta → mapa → szkoła hiszpańskiego → linia na jezdni → przejazd trasą → celowy zły skręt → przeliczenie → dojazd i dojście pieszo → 6 pytań na 3 gwiazdki → zapis → odświeżenie → postępy wróciły, zapis Kuby bez zmian.

## Wydajność

Liczba wywołań rysowania nie zależy od sprzętu. Czasy (skrypty i cała klatka, w milisekundach) pochodzą z serwera z **programowym** renderowaniem i służą wyłącznie do porównania obu wersji; **nie są FPS-em telefonu ani komputera**.

| Widok | rys. pieszo | rys. w aucie | rys. z GPS | skrypty pieszo | skrypty w aucie | klatka pieszo | klatka w aucie |
|---|---|---|---|---|---|---|---|
| komputer 1920×1080 | 119 → 239 | 175 → 258 | 179 → 267 | 5,1 → 8,0 | 5,6 → 7,9 | 334 → 342 | 436 → 416 |
| laptop 1366×768 | 119 → 237 | 175 → 255 | 179 → 266 | 6,0 → 6,8 | 5,5 → 6,7 | 208 → 199 | 257 → 243 |
| tablet 1024×768 | 113 → 220 | 161 → 245 | 165 → 257 | 4,9 → 7,6 | 4,8 → 6,8 | 160 → 159 | 201 → 197 |
| telefon poziomo 844×390 | 120 → 244 | 183 → 267 | 187 → 281 | 5,0 → 7,9 | 6,2 → 7,4 | 212 → 217 | 273 → 261 |
| telefon pionowo 390×844 | 89 → 191 | 109 → 206 | 111 → 216 | 5,6 → 6,9 | 6,8 → 7,2 | 228 → 206 | 282 → 273 |

Wywołań rysowania jest więcej niż w 0.3 (w kadrze jest więcej rzeczy: ruch, piesi, detale). To główne ryzyko na słabym telefonie. Na niskiej grafice jest ich ok. 155 zamiast ok. 230. Gra w trybie automatycznym sama obniża rozdzielczość, a potem jakość, gdy klatki są zbyt wolne.

W ostatnim etapie usunąłem zbędną pracę silnika w każdej klatce (ustawianie ekspozycji obrazu unieważniało wszystkie materiały), co skróciło czas skryptów o ok. 40% (z ok. 12 do ok. 7 ms na tej maszynie; w 0.3 było ok. 5,5 ms).

Rozmiar plików gry (w nawiasie po kompresji, tak jak przez sieć):

| Plik | 0.3 | 0.4 |
|---|---|---|
| silnik Babylon.js | 7,5 MB (1,6 MB) | 2,2 MB (0,5 MB) |
| kod gry | 0,2 MB (0,1 MB) | 0,5 MB (0,2 MB) |
| fizyka Rapier | 4,3 MB (1,6 MB) | 4,3 MB (1,6 MB) |
| **razem** | **12,1 MB (3,4 MB)** | **7,1 MB (2,3 MB)** |

## Pozostałe błędy i ograniczenia

- Nieznana zawartość wersji opublikowanej (patrz początek raportu).
- Cel 60 FPS na komputerze i 30 FPS na telefonie **nie został sprawdzony na prawdziwym sprzęcie**.
- Postać stojąca na dachu auta nie jedzie razem z nim.
- Głos nawigacji i wymowa zależą od głosów zainstalowanych w urządzeniu; bez polskiego głosu nawigacja milczy.
- Zapisy są tylko w przeglądarce: wyczyszczenie danych strony je usuwa (rób eksport). PIN chroni przed przypadkową zmianą, nie jest zabezpieczeniem przed kimś, kto zna przeglądarkę.

## Do sprawdzenia na prawdziwym telefonie i tablecie

1. FPS: Ustawienia → Gra → licznik FPS; w trybie „Automatyczna” powinno być co najmniej 30 po minucie jazdy.
2. Kilka palców naraz: gaz + skręt + ręczny; gałka + obrót kamery.
3. Wycięcie ekranu i dolny pasek w poziomie; obrócenie telefonu w trakcie gry.
4. Brak przypadkowego przewijania i zoomu (Safari na iPhonie i Chrome na Androidzie).
5. Dźwięk, głos nawigacji i wymowa angielska i hiszpańska po pierwszym dotknięciu.
6. Eksport zapisu do pliku i import na drugim urządzeniu.
7. Nagrzewanie i bateria po 15 minutach.

## Wdrożenie i kopia zapasowa

**Przed wdrożeniem**
1. Rozstrzygnij sprawę brakującego commita (początek raportu).
2. Hostinger → hPanel → Pliki → Menedżer plików → folder strony `kubacity.ptstudio.pl`. Włącz pokazywanie ukrytych plików, zaznacz wszystko (także `.htaccess`), skompresuj i **pobierz archiwum** na komputer. To jest kopia do powrotu.
3. Jeśli opublikowana wersja ma eksport zapisu, zrób go na urządzeniach Kuby i Taty. Tak czy inaczej nie czyść danych przeglądarki.

**Wdrożenie**
1. Weź paczkę `kuba-city-0.4.0-hostinger.zip` (albo artefakt `KubaCity-Hostinger` z zakładki Actions na GitHubie).
2. W Menedżerze plików usuń stare `index.html` i folder `assets/`, prześlij ZIP do folderu strony i wybierz „Wypakuj” (pliki mają trafić bezpośrednio do folderu strony, nie do podfolderu).
3. Jeśli w folderze był już własny `.htaccess` (np. przekierowanie na HTTPS), porównaj go z nowym przed nadpisaniem.
4. Otwórz stronę i sprawdź: profile, postępy, mapę i GPS.

**Powrót do poprzedniej wersji:** usuń wgrane pliki i wypakuj archiwum z kroku 2.
