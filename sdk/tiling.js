// tiling.js — window tiling manager and layout persistence for LordOS.

import { createStore } from './store.js';
import { settings } from './settings.js';
import { wm, windows } from './windows.js';
import { shortcutsRev, setExtraGrabSuffix } from './shortcuts.js';
import { AVAILABLE_KEYS, DEFAULT_TILING_LAYOUTS, computeZoneRect, findZoneByKey, activeLetterGrabs, validateLayout } from './tilingmodel.js';

function loadTilingState() {
  const user = settings.get()?.tiling || {};
  const custom = {};
  if (user.customLayouts && typeof user.customLayouts === 'object') {
    for (const [id, l] of Object.entries(user.customLayouts)) {
      if (validateLayout(l)) custom[id] = l;
    }
  }
  const layouts = { ...DEFAULT_TILING_LAYOUTS, ...custom };
  const activeLayoutId = layouts[user.activeLayoutId] ? user.activeLayoutId : '3-columns';
  return {
    activeLayoutId,
    layouts,
    customIds: Object.keys(custom),
    editorOpen: false,
  };
}

export const tilingStore = createStore(loadTilingState());

function syncCompositorGrabs(state) {
  const layout = state.layouts[state.activeLayoutId] || DEFAULT_TILING_LAYOUTS['3-columns'];
  const letters = activeLetterGrabs(layout);
  setExtraGrabSuffix(letters ? `+tile-${letters}` : '');
}

syncCompositorGrabs(tilingStore.get());

function saveTilingState() {
  const current = tilingStore.get();
  const customLayouts = {};
  for (const id of current.customIds) {
    if (current.layouts[id]) customLayouts[id] = current.layouts[id];
  }
  settings.set({
    tiling: {
      activeLayoutId: current.activeLayoutId,
      customLayouts,
    },
  });
  syncCompositorGrabs(current);
  shortcutsRev.set((v) => v + 1);
}

// Select active layout
export function setActiveLayout(layoutId) {
  const state = tilingStore.get();
  if (!state.layouts[layoutId]) return;
  tilingStore.set({ ...state, activeLayoutId: layoutId });
  saveTilingState();
}

// Save or update a layout
export function saveLayout(id, layout) {
  if (!validateLayout(layout)) return;
  const state = tilingStore.get();
  const nextLayouts = { ...state.layouts, [id]: { ...layout, id } };
  const customIds = state.customIds.includes(id) ? state.customIds : [...state.customIds, id];
  tilingStore.set({ ...state, layouts: nextLayouts, customIds });
  saveTilingState();
}

// Delete a custom layout (or reset a modified default preset back to its factory defaults)
export function deleteLayout(id) {
  const state = tilingStore.get();
  const customIds = state.customIds.filter((k) => k !== id);
  const next = { ...state.layouts };
  if (DEFAULT_TILING_LAYOUTS[id]) {
    next[id] = DEFAULT_TILING_LAYOUTS[id];
  } else {
    delete next[id];
  }
  const activeLayoutId = next[state.activeLayoutId] ? state.activeLayoutId : '3-columns';
  tilingStore.set({ ...state, layouts: next, customIds, activeLayoutId });
  saveTilingState();
}

// Check whether the active layout has a zone bound to `key`
function hasActiveZoneForKey(key) {
  const state = tilingStore.get();
  const layout = state.layouts[state.activeLayoutId] || DEFAULT_TILING_LAYOUTS['3-columns'];
  return !!findZoneByKey(layout, key);
}

// Tile the focused window into the zone bound to `key` in the active layout
function tileFront(key) {
  const id = wm.focused();
  if (!id) return;
  const w = windows.get().find((x) => x.id === id);
  if (!w || w.fullscreen || w.pip) return;

  const state = tilingStore.get();
  const layout = state.layouts[state.activeLayoutId] || DEFAULT_TILING_LAYOUTS['3-columns'];
  const zone = findZoneByKey(layout, key);
  if (!zone) return;

  wm.tile(id, (area) => computeZoneRect(zone, area));
}

// Open / Close the Tiling Editor UI
export function toggleTilingEditor() {
  const state = tilingStore.get();
  tilingStore.set({ ...state, editorOpen: !state.editorOpen });
}

// Theme shortcut table entries for all available tiling keys (0-9, A-Z) and the editor toggle
export function tilingShortcuts() {
  return [
    ...AVAILABLE_KEYS.map((upper) => {
      const char = upper.toLowerCase();
      return {
        id: `tileZone_${char}`,
        keys: [`Meta+${upper}`],
        when: () => hasActiveZoneForKey(char),
        listed: () => hasActiveZoneForKey(char),
        run: () => tileFront(char),
        label: `Tile Zone ${upper}`,
        group: 'windows',
      };
    }),
    { id: 'toggleTilingEditor', keys: ['Meta+Alt+T'], run: toggleTilingEditor, label: 'Tiling Editor', group: 'windows' },
  ];
}
