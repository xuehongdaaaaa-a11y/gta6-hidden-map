// Exact coordinate projection matching Open GTA 6 Map (CC BY 4.0):
// https://github.com/fbritoferreira/gta6/blob/main/src/coords.ts
export const WORLD = 8192;
export const OFFSET = 3072;
export const TILES = { minX: 160, minY: 160, maxX: 832, maxY: 800 };
export const ZOOM_SHIFT = Math.log2(WORLD / 512); // 4

export const toMapZoom = (leafletZoom: number) => leafletZoom + ZOOM_SHIFT;
export const toLeafletZoom = (mapZoom: number) => mapZoom - ZOOM_SHIFT;

export interface LngLatPoint {
  lng: number;
  lat: number;
}

export function unitsToLngLat(x: number, y: number): LngLatPoint {
  const mx = (x + OFFSET) / WORLD;
  const my = (y + OFFSET) / WORLD;
  return {
    lng: mx * 360 - 180,
    lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180) / Math.PI,
  };
}

export function lngLatToUnits({ lng, lat }: LngLatPoint): { x: number; y: number } {
  const mx = (lng + 180) / 360;
  const s = Math.sin((lat * Math.PI) / 180);
  const my = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
  return {
    x: mx * WORLD - OFFSET,
    y: my * WORLD - OFFSET,
  };
}

export function tilePath(style: string, z: number, x: number, y: number): string {
  const f = z - 5;
  const shift = (OFFSET / 1024) * 4 * 2 ** f;
  const tx = x - shift;
  const ty = y - shift;
  return `${f < 0 ? "tiles-low" : "tiles"}/${style}/${f}/${f},${ty},${tx}.webp`;
}

export function unitsBoundsToLngLat(
  points: Array<[number, number]>,
  padRatio = 0.04,
): [[number, number], [number, number]] {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const dx = (maxX - minX) * padRatio;
  const dy = (maxY - minY) * padRatio;
  const sw = unitsToLngLat(minX - dx, maxY + dy);
  const ne = unitsToLngLat(maxX + dx, minY - dy);
  return [
    [sw.lng, sw.lat],
    [ne.lng, ne.lat],
  ];
}
