// tilingmodel.js — data model, layout math and calculations for window tiling.
// Pure logic without React or DOM dependencies for full unit-testability.

export const AVAILABLE_KEYS = [
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '0',
  'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P',
  'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L',
  'Z', 'X', 'C', 'V', 'B', 'N', 'M',
];

export const DEFAULT_TILING_LAYOUTS = {
  '3-columns': {
    id: '3-columns',
    name: '3 Columns',
    zones: [
      { id: 1, key: '1', x: 0, y: 0, w: 1 / 3, h: 1 },
      { id: 2, key: '2', x: 1 / 3, y: 0, w: 1 / 3, h: 1 },
      { id: 3, key: '3', x: 2 / 3, y: 0, w: 1 / 3, h: 1 },
    ],
  },
  'quarters': {
    id: 'quarters',
    name: '4 Quarters',
    zones: [
      { id: 7, key: '7', x: 0, y: 0, w: 0.5, h: 0.5 },
      { id: 9, key: '9', x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { id: 1, key: '1', x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { id: 3, key: '3', x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
  },
  'focus-code': {
    id: 'focus-code',
    name: 'Focus + Terminals',
    zones: [
      { id: 1, key: '1', x: 0, y: 0, w: 0.65, h: 1 },
      { id: 2, key: '2', x: 0.65, y: 0, w: 0.35, h: 0.5 },
      { id: 3, key: '3', x: 0.65, y: 0.5, w: 0.35, h: 0.5 },
    ],
  },
};

// Calculate absolute pixel bounds ({ x, y, w, h }) for a normalized zone inside a workArea.
// Uses shared edge rounding (right - left, bottom - top) so adjacent zones never leave a 1px gap or overlap.
export function computeZoneRect(zone, workArea) {
  if (!zone || !workArea) return null;
  const left = Math.round(workArea.x + zone.x * workArea.w);
  const top = Math.round(workArea.y + zone.y * workArea.h);
  const right = Math.round(workArea.x + (zone.x + zone.w) * workArea.w);
  const bottom = Math.round(workArea.y + (zone.y + zone.h) * workArea.h);

  return {
    x: left,
    y: top,
    w: Math.max(160, right - left),
    h: Math.max(100, bottom - top),
  };
}

// Find a zone by trigger key (e.g. '1', 'a', 'A') within a layout.
export function findZoneByKey(layout, key) {
  if (!layout || !Array.isArray(layout.zones) || !key) return null;
  const target = String(key).trim().toLowerCase();
  return layout.zones.find((z) => String(z.key).toLowerCase() === target) || null;
}

// Extract sorted lowercase letters ('a'..'z') used by zones in `layout`, for Wayland compositor key grabs.
export function activeLetterGrabs(layout) {
  if (!layout || !Array.isArray(layout.zones)) return '';
  const set = new Set();
  for (const z of layout.zones) {
    const k = String(z.key || '').trim().toLowerCase();
    if (/^[a-z]$/.test(k)) set.add(k);
  }
  return [...set].sort().join('');
}

// Validate layout structure and zone bounds.
export function validateLayout(layout) {
  if (!layout || typeof layout.name !== 'string' || !layout.name.trim() || !Array.isArray(layout.zones)) return false;
  for (const z of layout.zones) {
    if (
      !z ||
      !Number.isFinite(z.x) || !Number.isFinite(z.y) ||
      !Number.isFinite(z.w) || !Number.isFinite(z.h) ||
      z.w <= 0 || z.h <= 0 ||
      z.x < 0 || z.y < 0 ||
      z.x + z.w > 1.001 || z.y + z.h > 1.001 ||
      !AVAILABLE_KEYS.includes(String(z.key || '').toUpperCase())
    ) {
      return false;
    }
  }
  return true;
}
