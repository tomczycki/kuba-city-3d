# Nagrania MP3 (native speaker) – opcjonalne

Gra potrafi odtwarzać wcześniej przygotowane nagrania zamiast syntezatora mowy przeglądarki.

1. `npm run audio:phrases` – wypisuje wszystkie frazy z grą (kolumny: nazwa pliku, tekst).
2. Nagraj / wygeneruj własne MP3 (np. nagranie lektora, własne narzędzie offline) i zapisz je pod
   podanymi nazwami w `public/audio/en/` lub `public/audio/es/` (np. `public/audio/en/dog.mp3`).
3. `npm run audio:manifest` – tworzy `public/audio/manifest.json` z listą dostępnych nagrań.
4. `npm run build` i wgraj całość na hosting.

Jeśli dla frazy nie ma nagrania, gra używa najlepszego głosu przeglądarki. W ustawieniach można wyłączyć nagrania MP3.
Pliki muszą pochodzić z własnych nagrań lub mieć odpowiednią licencję. Nie zapisuj w nich kluczy ani danych osobowych.
