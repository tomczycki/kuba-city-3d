# Changelog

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
