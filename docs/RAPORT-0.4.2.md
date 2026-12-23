# KUBA CITY 0.4.2 – raport: nauka i sprawdzian

Gałąź: `claude/happy-hopper-xkjsxc`. Paczka: `kuba-city-0.4.2-hostinger.zip`. **Nic nie zostało opublikowane na Hostingerze, `main` bez zmian.** Na stronie nadal działa 0.4.0. Wersja jest zamknięta i gotowa do wdrożenia.

## Twoje 9 punktów

1. **Lektor nie zdradza odpowiedzi.** Przed odpowiedzią czyta tylko to, co i tak jest w pytaniu (zadania ze słuchu, „Co to znaczy?”, polecenia, zdania). W „Jak to będzie po…?”, przy obrazku, zwrocie, luce, sytuacji i układaniu zdania zamiast przycisków jest **🔒 po odpowiedzi**. Poprawiłem też podpowiedzi, które zdradzały całe słowo (np. „Zwrot zaczyna się od: Hello!”, „Krowa robi muu”).
2. **Po dobrej odpowiedzi** lektor czyta słowo albo całe zdanie (w luce i układance – pełne zdanie), a na ekranie jest tłumaczenie. Można słuchać dalej (🔊 🐢 🔁 💬); „Dalej ▶” przechodzi dalej albo okno robi to samo po chwili.
3. **Po 1. błędzie** – druga próba i podpowiedź. **Po 2. błędzie** – poprawna odpowiedź na ekranie (podświetlona) i w lektorze: po angielsku lub hiszpańsku, a gdy odpowiedzią jest polskie tłumaczenie, także po polsku. Dziecko dotyka jej i idzie dalej. Tak samo w pytaniach o znaki i przepisy (po polsku).
4. **Zadania ze słuchu** – bez zmian: 🔊 i 🐢 dowolnie wiele razy, 🔁, „Pokaż tekst”. W zadaniach w mieście doszedł przycisk 🐢 obok 🔊.
5. **Dwa tryby** w szkołach angielskiego i hiszpańskiego:
   - **📖 Poznaj słówka** – 6 kart z obrazkiem, tłumaczeniem i wymową (lektor czyta od razu). Łatwy: 6 słówek; Średni: 4 słówka i 2 zwroty lub polecenia; Trudny: 3 słówka i 3 zdania; Mistrz: 2 słówka, 2 zdania i 2 sytuacje.
   - **🎯 Sprawdź się** – zwykła lekcja z gwiazdkami; po nauce pyta o właśnie poznane karty.
6. **Inteligentne powtórki.** Błąd zapamiętuje słówko (lub zwrot, zdanie) jako trudne. W następnych lekcjach takie rzeczy zajmują do połowy pytań, aż kilka razy pójdą od razu dobrze; w trybie nauki też są pierwsze. Liczą się też pomyłki w „Zbieraniu słówek” w parku. Po lekcji widać „🔁 To przećwiczymy następnym razem”.
7. **Osobno dla Kuby, Taty i Gościa** – w zapisie profilu (także eksport i import). Dotychczasowe zapisy zostają, postępy słówek zaczynają się od zera.
8. **Bez karania.** Pozytywne komunikaty, łagodny dźwięk zamiast „brzęczyka”, szare zamiast czerwonych złych odpowiedzi. **Zmiana w monetach:** za ukończoną lekcję zawsze jest pełna nagroda, a komplet od razu daje premię 20% (wcześniej błędy zmniejszały nagrodę, nawet o połowę). Tak samo błędy w zbieraniu słówek i w rachunkach kuriera nie zabierają już monet. Te zasady zostają. Dotyczą lekcji i zadań z nauką (słówka, rachunki kuriera, pytania w taxi). Gry za kierownicą (egzamin na prawo jazdy, parking) nadal oceniają błędy jazdy, tak jak wcześniej; po więcej niż dwóch błędach egzamin trzeba powtórzyć (bez monet).
9. **Angielski i hiszpański** mają jedną wspólną logikę: te same typy zadań na każdym poziomie i te same słówka. Polecenia („Siéntate.” itd.) są teraz także po hiszpańsku.

W **rozmowach i opowiadaniach** tekst można odsłuchać przed odpowiedzią (przycisk). To czytanie ze zrozumieniem, więc odpowiedź wynika z tekstu widocznego na ekranie; sam lektor od razu nie czyta.

## Nagrania

- **Wszystkie 2454 dotychczasowe nagrania zostały bez zmian** (sprawdzone w git).
- Doszły **423 nowe**: hiszpańskie polecenia, poprawne odpowiedzi w rozmowach i opowiadaniach oraz polskie odpowiedzi czytane po 2 błędach. Razem **2877 plików MP3 (19,4 MB)**, te same głosy syntetyczne (Supertonic 3).
- Każdy nowy plik sprawdziłem rozpoznawaniem mowy. 10 z 2877 rozpoznaje poniżej 85%: cztery „km/h” (treść dobra, tylko inaczej zapisana) i krótkie polskie słowa albo zwroty. Warto posłuchać: **lew, motyl, palec, spać** (czytane tylko po dwóch błędach).

## Wyniki testów

Testy przeglądarkowe: Chromium bez okna i bez głosów systemowych, z prawdziwymi plikami z gry.

| Co sprawdzone | Wynik |
|---|---|
| Testy jednostkowe (`npm test`), w tym nowe: lektor nie zdradza odpowiedzi, EN i ES takie same, powtórki, profile, brak kar | ✔ |
| Testy w przeglądarce, wszystkie 17 scenariuszy (także wolne: scenariusz Taty, wyścigi), 241 sprawdzeń | ✔ 0 błędów* |
| Aktualizacja z paczki 0.4.0, która jest na stronie: Kuba, Tata, Gość | ✔ postępy i ustawienia identyczne |
| Paczka ZIP rozpakowana do pustego katalogu: lekcja, karta nauki, 🔒 przed odpowiedzią, test dźwięku EN/ES/PL | ✔ |
| Droga powrotna: 0.4.2 → 0.4.0 → 0.4.2 (Kuba, Tata, Gość) | ✔ postępy i słówka do powtórki zachowane |
| Paczka ZIP porównana z budowaniem od zera z zapisanej wersji kodu | ✔ 2885 plików identycznych |

\* Dwa scenariusze trzeba było poprawić w samych testach (błędy wyczucia czasu w teście, nie w grze): test lektora klikał drugi raz zaliczoną odpowiedź, gdy okno się zamykało, a test nauki liczył do pierwszej karty słowo z poprzedniej lekcji, które jeszcze brzmiało. Po pełnym przebiegu dodałem też przycisk ✖ na karcie nauki. Oba scenariusze powtórzyłem po poprawkach; scenariusz nauki przeszedł dwa razy z rzędu.

**Czy naprawdę słychać** – nagrałem to, co przeglądarka wysyła na wirtualną kartę dźwiękową, i sprawdziłem rozpoznawaniem mowy (Chromium na Linuksie, widok komputera i emulacja telefonu z Androidem):

| Krok | Co słychać |
|---|---|
| Karta w trybie nauki, potem 🐢 | słówko, np. „rana” |
| „Co to znaczy?” przed odpowiedzią | słówko z pytania („negro”) |
| 1. błąd | tylko krótki dźwięk, bez lektora |
| 2. błąd | „negro”, potem „czarny” |
| Dobra odpowiedź | „negro” |
| „Jak to będzie po hiszpańsku?” przed odpowiedzią | **cisza**; po odpowiedzi „mochila” |
| Luka po angielsku przed odpowiedzią | **cisza**; po odpowiedzi całe zdanie „A fish lives in water.” |

## Czego nie sprawdziłem (brak sprzętu)

- **iPhone / iPad, Safari na Macu, Chrome/Edge na Windows i Macu, prawdziwy telefon z Androidem** – nie sprawdzone. Test dźwięku to Chromium na Linuksie (także z emulacją telefonu).
- **Jak to brzmi i czy dziecko zrozumie ekrany** – nie mogę słuchać; warto zagrać jedną lekcję z Kubą przed publikacją.

## Wdrożenie na Hostingerze (ok. 10 minut)

1. **Kopia obecnej gry.** W menedżerze plików Hostingera otwórz folder gry (ten z `index.html`). Przenieś `index.html`, `.htaccess`, `assets/` i `audio/` do nowego podfolderu, np. `kopia-0.4.0` (innych plików, jeśli tam są, nie ruszaj). Dla pewności możesz też wyeksportować zapisy: Ustawienia → ⬇️ Eksport do pliku (każdy profil na swoim urządzeniu).
2. **Wgranie.** Wgraj `kuba-city-0.4.2-hostinger.zip` do folderu gry i rozpakuj **bezpośrednio w nim**, nie do nowego podfolderu. Plików jest prawie 2900, więc to chwilę potrwa.
3. **Kontrola plików.** W folderze gry mają być `index.html`, `.htaccess`, `assets/` i `audio/`.
4. **Czy to 0.4.2.** Otwórz https://kubacity.ptstudio.pl/ i podejdź do szkoły hiszpańskiego: w oknie ma być „📖 Poznaj słówka”.
5. **Telefon dziecka.** Ustawienia → Wymowa i głos lektora → ▶ Test dla 🇬🇧, 🇪🇸 i 🇵🇱. Potem „Sprawdź się”: przy „Jak to będzie po hiszpańsku?” przed odpowiedzią ma być 🔒, po dwóch błędach lektor czyta rozwiązanie.

**Powrót do poprzedniej wersji:** usuń nowe `index.html`, `.htaccess`, `assets/` i `audio/`, a te z folderu `kopia-0.4.0` przenieś z powrotem. Postępy dzieci zostają.

**Przed wersją 0.5:** na telefonie i tablecie dzieci włącz Ustawienia → 📈 Pokaż licznik FPS i zapisz, ile pokazuje w mieście i w aucie. To będzie punkt odniesienia dla płynności nowej grafiki.
