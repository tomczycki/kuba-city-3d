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
  /** limity czasu medali (s): złoty, srebrny, brązowy */
  medals: [number, number, number];
  /** nagroda w monetach (złoto, srebro, brąz) – przy pierwszym zdobyciu danego medalu */
  prizes: [number, number, number];
}

export const RACES: RaceDef[] = [
  { id: 'r1', name: 'Mała pętla', icon: '🏁', color: '#51cf66', desc: 'Krótki, łatwy tor wokół Placu Centralnego.', pts: [[0, 0], [100, 0], [100, 100], [0, 100]], medals: [34, 46, 65], prizes: [150, 90, 50] },
  { id: 'r2', name: 'Wielka pętla', icon: '🏎️', color: '#fcc419', desc: 'Dookoła Śródmieścia – więcej zakrętów!', pts: [[-100, -100], [100, -100], [100, 100], [-100, 100]], medals: [64, 82, 115], prizes: [250, 150, 80] },
  { id: 'r3', name: 'Miejski zygzak', icon: '🔥', color: '#ff6b6b', desc: 'Długa trasa przez całe miasto dla prawdziwych mistrzów.', pts: [[-200, -200], [-200, 0], [-100, 0], [-100, 100], [100, 100], [100, -100], [0, -100], [0, -200]], medals: [105, 135, 190], prizes: [400, 250, 120] },
];

export const MEDALS = [
  { name: 'Złoty', icon: '🥇' },
  { name: 'Srebrny', icon: '🥈' },
  { name: 'Brązowy', icon: '🥉' },
];
