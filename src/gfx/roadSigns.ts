/**
 * Polskie znaki drogowe rysowane na canvasie – te same obrazki stoją przy ulicach (3D)
 * i pojawiają się w zadaniach z rozpoznawania znaków.
 */

export type SignKind = 'speed30' | 'crosswalk' | 'parking' | 'stop' | 'yield' | 'children' | 'busstop' | 'noentry' | 'roundabout' | 'bikepath';

export const SIGN_INFO: Record<SignKind, { code: string; name: string }> = {
  speed30: { code: 'B-33', name: 'Ograniczenie prędkości do 30' },
  crosswalk: { code: 'D-6', name: 'Przejście dla pieszych' },
  parking: { code: 'D-18', name: 'Parking' },
  stop: { code: 'B-20', name: 'Stop – zatrzymaj się' },
  yield: { code: 'A-7', name: 'Ustąp pierwszeństwa' },
  children: { code: 'A-17', name: 'Uwaga, dzieci' },
  busstop: { code: 'D-15', name: 'Przystanek autobusowy' },
  noentry: { code: 'B-2', name: 'Zakaz wjazdu' },
  roundabout: { code: 'C-12', name: 'Ruch okrężny' },
  bikepath: { code: 'C-13', name: 'Droga dla rowerów' },
};

type C = CanvasRenderingContext2D;

/** ludzik (dziecko lub pieszy) z kilku kresek */
function walker(c: C, x: number, y: number, s: number): void {
  c.beginPath();
  c.arc(x, y - 17 * s, 4.5 * s, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = 5 * s;
  c.lineCap = 'round';
  c.strokeStyle = c.fillStyle as string;
  c.beginPath();
  c.moveTo(x, y - 10 * s);
  c.lineTo(x - 1 * s, y + 2 * s);
  c.lineTo(x - 7 * s, y + 14 * s);
  c.moveTo(x - 1 * s, y + 2 * s);
  c.lineTo(x + 7 * s, y + 13 * s);
  c.moveTo(x, y - 8 * s);
  c.lineTo(x - 9 * s, y - 1 * s);
  c.moveTo(x, y - 8 * s);
  c.lineTo(x + 8 * s, y - 2 * s);
  c.stroke();
}

function polygon(c: C, pts: [number, number][], fill: string, stroke: string, lw: number): void {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.lineJoin = 'round';
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = lw;
  c.strokeStyle = stroke;
  c.stroke();
}

function circle(c: C, r: number, fill: string, stroke?: string, lw = 0): void {
  c.beginPath();
  c.arc(64, 64, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.lineWidth = lw;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

function square(c: C, fill: string): void {
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.roundRect(6, 6, 116, 116, 12);
  c.fill();
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(11, 11, 106, 106, 9);
  c.fill();
}

/** rysuje znak w kwadracie size×size z przezroczystym tłem */
export function drawRoadSign(c: C, kind: SignKind, size: number): void {
  c.save();
  c.clearRect(0, 0, size, size);
  c.scale(size / 128, size / 128);
  const RED = '#d0142c',
    BLUE = '#1551a8',
    YELLOW = '#ffcc00';
  const text = (t: string, px: number, y: number, col: string) => {
    c.fillStyle = col;
    c.font = `900 ${px}px "Trebuchet MS", Arial, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(t, 64, y);
  };
  switch (kind) {
    case 'speed30':
      circle(c, 58, '#ffffff', RED, 11);
      text('30', 58, 68, '#111111');
      break;
    case 'noentry':
      circle(c, 62, RED);
      c.fillStyle = '#ffffff';
      c.fillRect(24, 52, 80, 24);
      break;
    case 'stop': {
      const pts: [number, number][] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) * (Math.PI / 4);
        pts.push([64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62]);
      }
      polygon(c, pts, RED, '#ffffff', 5);
      text('STOP', 38, 67, '#ffffff');
      break;
    }
    case 'yield':
      polygon(c, [[8, 16], [120, 16], [64, 114]], YELLOW, RED, 12);
      break;
    case 'children':
      polygon(c, [[64, 8], [121, 112], [7, 112]], YELLOW, RED, 10);
      c.fillStyle = '#111111';
      walker(c, 52, 82, 1.15);
      walker(c, 82, 88, 0.85);
      break;
    case 'crosswalk':
      square(c, BLUE);
      polygon(c, [[64, 16], [116, 108], [12, 108]], '#ffffff', '#ffffff', 4);
      c.fillStyle = '#111111';
      walker(c, 62, 76, 1.25);
      c.fillRect(34, 98, 12, 5);
      c.fillRect(54, 98, 12, 5);
      c.fillRect(74, 98, 12, 5);
      break;
    case 'parking':
      square(c, BLUE);
      text('P', 88, 68, '#ffffff');
      break;
    case 'busstop':
      square(c, BLUE);
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.roundRect(30, 30, 68, 56, 10);
      c.fill();
      c.fillStyle = BLUE;
      c.fillRect(38, 40, 52, 20);
      c.fillStyle = '#111111';
      for (const x of [44, 84]) {
        c.beginPath();
        c.arc(x, 90, 8, 0, Math.PI * 2);
        c.fill();
      }
      text('BUS', 18, 73, BLUE);
      break;
    case 'roundabout':
      circle(c, 62, BLUE);
      c.strokeStyle = '#ffffff';
      c.fillStyle = '#ffffff';
      c.lineWidth = 11;
      for (let i = 0; i < 3; i++) {
        const a0 = (i * Math.PI * 2) / 3 + 0.4;
        c.beginPath();
        c.arc(64, 64, 32, a0, a0 + 1.35);
        c.stroke();
        const a = a0 + 1.35;
        const x = 64 + Math.cos(a) * 32,
          y = 64 + Math.sin(a) * 32;
        polygon(c, [[x + Math.cos(a) * 13, y + Math.sin(a) * 13], [x - Math.cos(a) * 13, y - Math.sin(a) * 13], [x - Math.sin(a) * 17, y + Math.cos(a) * 17]], '#ffffff', '#ffffff', 1);
      }
      break;
    case 'bikepath':
      circle(c, 62, BLUE);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 6;
      for (const x of [38, 90]) {
        c.beginPath();
        c.arc(x, 78, 17, 0, Math.PI * 2);
        c.stroke();
      }
      c.beginPath();
      c.moveTo(38, 78);
      c.lineTo(56, 52);
      c.lineTo(78, 52);
      c.lineTo(90, 78);
      c.moveTo(56, 52);
      c.lineTo(66, 78);
      c.lineTo(78, 52);
      c.moveTo(74, 40);
      c.lineTo(84, 40);
      c.stroke();
      break;
  }
  c.restore();
}

/** obrazek znaku jako data URL (np. do zadań w oknie DOM) */
export function roadSignDataUrl(kind: SignKind, size = 160): string {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  drawRoadSign(cv.getContext('2d')!, kind, size);
  return cv.toDataURL('image/png');
}
