import './style.css';
import { Game } from './core/game';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const game = new Game();
(window as unknown as { __game: Game['debug'] }).__game = game.debug;
game.init(canvas).catch((e) => {
  console.error(e);
  const t = document.getElementById('loadText');
  if (t) t.textContent = 'Ups! Nie udało się uruchomić gry: ' + (e instanceof Error ? e.message : String(e));
});
