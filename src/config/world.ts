/** Stałe świata. Wszystko w metrach. X = wschód, Z = północ, Y = góra. */
export const WORLD = {
  size: 500,
  half: 250,
  roadCenters: [-200, -100, 0, 100, 200] as number[],
  roadWidth: 16, // jezdnia + chodniki
  asphalt: 10, // sama jezdnia
  sidewalk: 3,
  blockCenters: [-150, -50, 50, 150] as number[],
  blockSize: 84,
  roadY: 0.05,
  walkY: 0.09,
  streetNamesX: ['ul. Tęczowa', 'ul. Słoneczna', 'Aleja Główna', 'ul. Lipowa', 'ul. Morska'],
  streetNamesZ: ['ul. Wesoła', 'ul. Parkowa', 'Aleja Główna', 'ul. Dębowa', 'ul. Kwiatowa'],
};

export function blockCenter(i: number, j: number): { x: number; z: number } {
  return { x: WORLD.blockCenters[i], z: WORLD.blockCenters[j] };
}

/** Nazwa ulicy w danym punkcie lub null */
export function streetAt(x: number, z: number): string | null {
  const h = WORLD.roadWidth / 2;
  for (let i = 0; i < 5; i++) if (Math.abs(x - WORLD.roadCenters[i]) < h && Math.abs(z) < WORLD.half - 2) return WORLD.streetNamesX[i];
  for (let j = 0; j < 5; j++) if (Math.abs(z - WORLD.roadCenters[j]) < h && Math.abs(x) < WORLD.half - 2) return WORLD.streetNamesZ[j];
  return null;
}
