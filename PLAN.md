# KUBA CITY 0.4 – plan i stan prac

Ten plik pozwala wznowić pracę po przerwie. Aktualizowany po każdym etapie.
Gałąź robocza: `claude/happy-hopper-xkjsxc`. **Nie łączyć z `main`, nie publikować na Hostingerze** bez zgody.

## Ważne ustalenia (przeczytaj przed integracją i publikacją)

1. **Brak commita `79e3502`** w zdalnym repozytorium (sprawdzone po `git fetch`: tylko `main` = `13d4752`
   i gałąź robocza). Kod w repo nie ma też funkcji, o których mowa w zadaniu (profile Kuba/Tata/Gość,
   sterowanie dotykowe, przewracane latarnie). Wygląda na to, że wersja na Hostingerze powstała z nowszych,
   lokalnych zmian spoza repo. **Przed publikacją trzeba je dołączyć albo świadomie porzucić** – nowa paczka
   nie może po cichu nadpisać działających funkcji.
2. **Zapisy z opublikowanej wersji** – ich format nie jest znany z repo. Migracja nigdy nie usuwa obcych
   kluczy `localStorage`; po uzyskaniu dostępu do strony trzeba sprawdzić jej klucze i dopisać adapter.
3. Sieć sesji blokuje `kubacity.ptstudio.pl` – porównanie z publikacją po udostępnieniu domeny.

## Etapy i stan

| Etap | Zakres | Stan |
|---|---|---|
| 0 | Analiza kodu, pomiary i zrzuty „przed” (`tools/bench.mjs`) | ✅ |
| 1 | GPS, sterowanie mobilne, profile i zapisy | ✅ (testy e2e: gps, touch, profiles, core) |
| 2 | Grafika, oświetlenie, dzień i noc, wydajność, 4 poziomy jakości | ⬜ |
| 3 | Fizyka aut, kolizje i niszczone obiekty, animacje, kamera, wygląd postaci | ⬜ |
| 4 | Ruch uliczny i piesi | ⬜ |
| 5 | Nowe misje, wyzwania dzienne, sklep i personalizacja | ⬜ |
| 6 | Testy całości (5 rozdzielczości, scenariusz Taty), README, CHANGELOG, paczka ZIP, raport | ⬜ |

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
- Warstwa dotykowa: pieszo joystick (względem kamery) + Skok/Bieg/Akcja; w aucie kierowanie ◀ ▶ + Gaz/Hamulec/
  Ręczny/Wysiądź. Pointer Events (kilka palców naraz), obrót kamery palcem po ekranie, bez przewijania i zoomu,
  `env(safe-area-inset-*)`, układy pion i poziom.

### Profile i zapisy (Etap 1)
- `src/core/save.ts`: profile `kuba`, `tata`, `gosc`; klucz `kubacity3d.profile.<id>.v2`, kopie `.bak`
  (początek sesji), `.przed-nowa-gra`, `.przed-importem`; indeks `kubacity3d.profiles.v1` (ostatni profil,
  PIN-y jako sól + skrót).
- Migracja `kubacity3d.save.v1` → profil Kuby (tylko gdy Kuba nie ma zapisu); stary klucz zostaje
  nienaruszony. „Nowa gra” zapisuje pusty stan (nie usuwa klucza, żeby migracja nie wróciła).
- Zmiana profilu i „Zapisz i wyjdź” przez przeładowanie strony. Druga karta z tym samym profilem blokuje
  zapis w starej karcie (zdarzenie `storage`).
- Ustawienia → Zapis gry: eksport/import JSON, przywracanie kopii, PIN; `src/ui/profiles.ts`.
- Dla nowych pól w `SaveData` wystarczy dopisać je do `defaultSave()` (scalanie zachowuje nieznane pola).
  Zmiana znaczenia istniejącego pola → nowa wersja `v` i migracja w `upgrade()`.

### Etapy 2–5 (skrót)
- Instancing drzew/latarni (potrzebny też do przewracania), proceduralne tekstury, cienie kontaktowe,
  mapa otoczenia dla lakieru, cykl 30 min (lub stały dzień), ustawienia: auto/niska/średnia/wysoka
  z histerezą i dynamiczną rozdzielczością.
- Obiekty niszczone (latarnie, znaki, kosze) z przywracaniem „Napraw miasto”.
- Ruch: auta AI na grafie pasów (światła, omijanie gracza), piesi na chodnikach; natężenie 0/mało/średnio/dużo.
- Misje: paczki, taxi, skarby, parkowanie, szkoła jazdy, znaki drogowe, zbieranie EN/ES, sklep; wyzwania
  dzienne bez kar; sklep za monety (bez płatności i reklam).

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

## Jak sprawdzać

```bash
npm run typecheck
npm test            # testy jednostkowe
npm run build
npm run test:e2e    # Playwright (najpierw build); E2E_SLOW=1 uruchamia też wyścigi
node tools/bench.mjs
```
