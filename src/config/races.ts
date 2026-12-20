/**
 * Wyścigi na czas: tory po skrzyżowaniach miasta (ulice są na x,z ∈ {-200,-100,0,100,200}).
 * Aby dodać tor: dopisz wpis. Punkty to kolejne skrzyżowania; start = pierwszy, meta = powrót do startu.
 */
export interface RaceDef {
  id: string;
  name: string;
  icon: string;
  color: string;
  desc: string;
  /** punkty toru (pierwszy = start) */
  pts: [number, number][];
  /** limity czasu medali (s): złoty, srebrny, brązowy. Skalibrowane botem jadącym Kubą Mini (najwolniejsze auto, czasy gry 29,7 / 55,3 / 84,5 s): złoto ≈ 1,2×, srebro ≈ 1,6×, brąz ≈ 2,3× czasu bota. */
  medals: [number, number, number];
  /** nagroda w monetach (złoto, srebro, brąz) – przy pierwszym zdobyciu danego medalu */
  prizes: [number, number, number];
}

export const RACES: RaceDef[] = [
  { id: 'r1', name: 'Mała pętla', icon: '🏁', color: '#51cf66', desc: 'Krótki, łatwy tor wokół Placu Centralnego.', pts: [[0, 0], [100, 0], [100, 100], [0, 100]], medals: [36, 48, 68], prizes: [150, 90, 50] },
  { id: 'r2', name: 'Wielka pętla', icon: '🏎️', color: '#fcc419', desc: 'Dookoła Śródmieścia – więcej zakrętów!', pts: [[-100, -100], [100, -100], [100, 100], [-100, 100]], medals: [66, 88, 127], prizes: [250, 150, 80] },
  { id: 'r3', name: 'Miejski zygzak', icon: '🔥', color: '#ff6b6b', desc: 'Długa trasa przez całe miasto dla prawdziwych mistrzów.', pts: [[-200, -200], [-200, 0], [-100, 0], [-100, 100], [100, 100], [100, -100], [0, -100], [0, -200]], medals: [101, 135, 194], prizes: [400, 250, 120] },
];

export const MEDALS = [
  { name: 'Złoty', icon: '🥇' },
  { name: 'Srebrny', icon: '🥈' },
  { name: 'Brązowy', icon: '🥉' },
];
