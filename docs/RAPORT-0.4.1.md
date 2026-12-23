# KUBA CITY 0.4.1 – raport: lektor w zadaniach

Gałąź: `claude/happy-hopper-xkjsxc`. Paczka: `kuba-city-0.4.1-hostinger.zip`. **Nic nie zostało opublikowane na Hostingerze, `main` bez zmian.**

## Przyczyna

Sprawdziłem stronę https://kubacity.ptstudio.pl/ (tylko odczyt): działa na niej dokładnie paczka 0.4.0, którą przygotowałem.

1. Gra czytała **wyłącznie syntezatorem mowy przeglądarki**. Obsługa nagrań MP3 była w kodzie, ale **w paczce nie było ani jednego nagrania**.
2. Na urządzeniu bez głosu w danym języku (zdarza się na Androidzie i w części przeglądarek) lektor hiszpańskiego milczał, a „Posłuchaj” i „Powtórz” nic nie robiły.
3. Komunikat „Na tym urządzeniu nie ma głosu” **chował się pod oknem lekcji**, więc wyglądało to jak zepsuty przycisk.
4. Zadania „Posłuchaj i wybierz obrazek” oraz „Posłuchaj zdania” nie miały wersji tekstowej, więc bez dźwięku można było tylko zgadywać.

Błąd odtworzyłem w przeglądarce bez głosów: syntezator nie był w ogóle wywoływany, a błędów w konsoli nie było. Z prawdziwym syntezatorem (eSpeak w Linuksie) te same przyciski grały, czyli problem zależał od urządzenia.

## Co poprawiłem

- **Nagrania w grze**: wszystkie słówka, zdania, dialogi, historyjki, polecenia zadań w mieście i komunikaty GPS po angielsku, hiszpańsku i polsku. Działają bez głosów systemowych i bez płatnych usług.
- **Dobór głosu**: naturalny głos urządzenia (np. „Natural” w Edge) → nagranie z gry → inny głos urządzenia. Gdy głos urządzenia nie wystartuje, po chwili gra nagranie i już przy nim zostaje.
- **Telefon**: dźwięk odblokowuje się pierwszym dotknięciem. Jeśli przeglądarka zablokuje autoodtwarzanie, pojawia się „👆 Dotknij 🔊 Posłuchaj”.
- **Dwa tempa**: 🔊 zwykłe i 🐢 wolne; 🔁 powtarza ostatnie odtworzenie w tym samym tempie.
- **Bez blokowania postępów**: przy zadaniach ze słuchu jest „📖 Nie słyszysz? Pokaż tekst”, a przy awarii tekst pojawia się sam. Punkty i gwiazdki są takie same.
- **Komunikaty**: stan i błąd lektora widać w oknie lekcji; dymki powiadomień są teraz nad oknami.
- **Ustawienia**: „Kto czyta” (automatycznie / nagrania / głos urządzenia) i test dźwięku EN, ES, PL w obu tempach z wynikiem ✔ / ❌.
- **Bez nakładania**: naraz mówi tylko jeden głos (przycisk > lekcja i polecenia > GPS), muzyka cichnie, GPS czeka na swoją kolej i nie urywa własnego zdania. Po wyłączeniu trasy nie czyta starych poleceń.
- Przy okazji: GPS nie czyta angielskich i hiszpańskich adresów paczek polskim głosem; w dialogach nie są już czytane imiona rozmówców („Tom: …”).

## Nagrania

- **2454 pliki MP3** (17,1 MB): 1671 w zwykłym tempie (angielski 753, hiszpański 722, polski 196) i 783 wolne – słówka i zdania z lekcji po angielsku i hiszpańsku. Po polsku 🐢 zwalnia zwykłe nagranie.
- Lista powstaje z kodu gry, a test `npm run test:speech` pilnuje, że każda wypowiedź ma nagranie.
- Głosy syntetyczne z modelu **Supertonic 3** (Supertone, licencja modelu OpenRAIL-M): angielski męski, hiszpański i polski żeński. To nie są nagrania prawdziwych lektorów. Sam model nie trafia do gry, tylko gotowe MP3. Pełnego tekstu licencji nie mogłem stąd pobrać – przed użyciem komercyjnym przeczytaj go: https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE
- Wolne wersje krótkich słów prosto z syntezy były prawie tak szybkie jak zwykłe, więc większość wolnych nagrań krótkich słów powstała przez rozciągnięcie zwykłych (bez zmiany wysokości głosu).
- **Każdy gotowy plik MP3** sprawdziłem rozpoznawaniem mowy (Whisper): 2350 z 2454 rozpoznaje dokładnie, pozostałe w co najmniej 85% (licząc słowa o tym samym brzmieniu, np. „bee” i „B”, jako zgodne).
- Kontrola wychwyciła błędy wymowy, które poprawiłem, m.in.: polskie liczby („90 metrów” brzmiało jak „10”) – nagrane słownie; hiszpańskie „lluvia” brzmiało jak „luvia” – nagrane z zapisu fonetycznego (na ekranie bez zmian); „nube” brzmiało jak „nueve”, a „chair” i „park” były niewyraźne – nagrane od nowa.

## Wyniki testów

Testy jednostkowe, przeglądarkowe i przejście z 0.4.0 – na ostatecznej wersji.

| Co sprawdzone | Wynik |
|---|---|
| Testy jednostkowe (`npm test`), m.in. czy każda wypowiedź gry ma nagranie | ✔ |
| Testy w przeglądarce (`E2E_SLOW=1 npm run test:e2e`): 16 scenariuszy, 213 sprawdzeń, w tym pełny scenariusz Taty i wyścigi | ✔ 0 błędów |
| Aktualizacja z dokładnie tej paczki 0.4.0, która jest na stronie: Kuba, Tata, Gość | ✔ postępy i ustawienia identyczne |

**Zadania językowe** (Chromium bez głosów systemowych, prawdziwe pliki z gry):

- wszystkie 13 typów zadań po angielsku i 12 po hiszpańsku oraz pytania po polsku (znaki, przepisy): 🔊, 🐢, 🔁 i „W zdaniu”,
- 8 szybkich kliknięć: gra tylko ostatnie, nic się nie nakłada; zmiana języka,
- zadania w mieście i GPS; GPS czeka na lektora i nie urywa własnych komunikatów,
- awaria dźwięku: tekst na ekranie i te same punkty; wyłączony dźwięk gry i głośność 0.

**Czy naprawdę słychać** – nagrywałem to, co przeglądarka wysyła na wirtualną kartę dźwiękową:

| Przeglądarka (wszystkie na Linuksie) | Wynik |
|---|---|
| Chromium (silnik Chrome i Edge), widok komputera i emulacja telefonu z Androidem | ✔ słychać, a rozpoznawanie mowy potwierdza treść: lekcja hiszpańskiego (samo, 🔊, 🐢, 🔁, 4× szybko), zdanie po angielsku, pytanie po polsku, testy w ustawieniach, GPS, polecenie zadania |
| WebKitGTK (silnik Safari) | ✔ słychać (treści tu nie rozpoznawałem). Przed pierwszym dotknięciem autoodtwarzanie jest blokowane i gra pokazuje „👆 Dotknij 🔊 Posłuchaj” |
| Firefox 162 | ✔ słychać (treści tu nie rozpoznawałem) |

Testy z zamockowanym syntezatorem mowy sprawdzają tylko logikę wyboru głosu. Nie są dowodem, że cokolwiek słychać.

## Do Twojej decyzji

W części zadań („Jak to będzie po…?”, obrazek, zwrot, uzupełnianie słowa, „Co powiesz?”) lektor sam od razu czyta **poprawną odpowiedź**. Tak było już w 0.4.0, tylko na wielu urządzeniach nie było tego słychać. Nie zmieniałem tego. Mogę sprawić, żeby w tych zadaniach lektor odzywał się dopiero po odpowiedzi.

## Czego nie sprawdziłem (brak sprzętu)

- **iPhone / iPad (Safari i inne przeglądarki)**: nie sprawdzone. WebKitGTK to ten sam rodzaj silnika, ale nie iOS – nie pokazuje np. wyciszenia przełącznikiem ani ograniczeń iOS.
- **Safari na Macu**: nie sprawdzone.
- **Android (Chrome)**: nie sprawdzone na telefonie – tylko emulacja ekranu i dotyku w Chromium na Linuksie.
- **Chrome i Edge na Windows / Macu**: nie sprawdzone. Naturalne głosy Edge („… Online (Natural)”) znam tylko z testu z zamockowanym syntezatorem, a taki test nie dowodzi, że coś słychać.
- **Jak to brzmi**: nie mogę słuchać. Nagrania sprawdziłem rozpoznawaniem mowy, ale przed publikacją warto, żebyś posłuchał kilku słówek na telefonie dziecka.

## Wdrożenie i kontrola (5 minut)

1. Wgraj ZIP w menedżerze plików Hostingera i rozpakuj na serwerze (to ponad 2400 małych plików). Sprawdź, czy są folder `audio/` i plik `.htaccess`. Postępy zostają – są zapisane w przeglądarce.
2. Na telefonie dziecka: Ustawienia → Wymowa i głos lektora → ▶ Test dla 🇬🇧, 🇪🇸 i 🇵🇱 (ma być ✔ i ma być słychać).
3. Lekcja hiszpańskiego: pytanie z 🔊 – słychać samo, potem 🔊, 🐢, 🔁.
4. iPhone: sprawdź z włączonym i wyłączonym trybem cichym.
