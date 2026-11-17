# Tiling Window Manager & Visual Layout Editor

LordOS includes an interactive **Tiling Window Manager** and **Visual Layout Editor** (`TilingEditorOverlay`) supported in both **Lord Flow (`default`)** and **Lord Classic (`classic`)** themes.

## Keyboard shortcuts

| Shortcut | Action |
| :--- | :--- |
| **`Meta + Alt + T`** (`❖⌥T`) | Open or close the visual **Tiling Layout Editor** |
| **`Meta + 0..9`** (top row or Numpad) | Tile the focused window into the matching zone (`0`–`9`) of the active layout |
| **`Meta + A..Z`** | Tile the focused window into a custom letter zone (`A`–`Z`), **only when** the active layout defines a zone for that letter |
| **`Escape`** | Close the Tiling Layout Editor |

### On-demand shortcut dispatch (`when` filter)

Zone shortcuts (`Meta + 0..9`, `Meta + A..Z`) are registered with `when: () => hasActiveZoneForKey(char)` and `listed: () => hasActiveZoneForKey(char)`:

- **No collision by default:** Any key not assigned to a zone in the currently active layout is ignored by the tiling dispatcher and passes through to the theme or base shortcuts (for example, `Meta + Space` for Spotlight, `Meta + D` for Show Desktop, `Meta + E` for Files, and `Meta + 1..9` for unallocated Taskbar items in Lord Classic).
- Only the keys actually used by the active layout are listed in **Settings → Keyboard**.

## Visual Layout Editor (`Meta + Alt + T`)

- **Interactive canvas:** Drag zones to move them (`5%` grid snap) and drag the bottom-right handle to resize them.
- **Built-in presets:**
  - **3 Columns:** `Meta + 1` (Left 1/3), `Meta + 2` (Center 1/3), `Meta + 3` (Right 1/3)
  - **4 Quarters:** `Meta + 7` (Top Left), `Meta + 9` (Top Right), `Meta + 1` (Bottom Left), `Meta + 3` (Bottom Right)
  - **Focus + Terminals:** `Meta + 1` (Main 65%), `Meta + 2` (Top Terminal 35%), `Meta + 3` (Bottom Terminal 35%)
- **Custom layouts:** Create new layouts (`+ New Layout`), rename inline (click the layout title / `✎`), add or delete zones, and switch or delete custom layouts from the horizontal scroll bar. All custom layouts are persisted in `settings.json` under `settings.tiling`.
- **System shortcut conflict detection:**
  - Keys in the selector (`0–9`, `A–Z`) are color-coded:
    - **Blue:** Assigned to the currently selected zone.
    - **Orange:** Assigned to another zone in the same layout.
    - **Red:** Already used by a system or theme shortcut (`systemShortcutConflict('Meta+' + k)`).
  - Clicking a **red** key shows a confirmation banner naming the existing system action (for example, *"Warning: Shortcut Meta + D is already used by the system (Show Desktop). Do you want to override it anyway?"*) with **Cancel** and **Yes, Override** actions.

## Architecture

- `sdk/tilingmodel.js` — Pure layout data structures (`AVAILABLE_KEYS`, `DEFAULT_TILING_LAYOUTS`), normalized-to-workArea rectangle math (`computeZoneRect`), key lookup (`findZoneByKey`), active letter grab extraction (`activeLetterGrabs`), and layout validation (`validateLayout`).
- `sdk/tiling.js` — Store (`tilingStore`), `settings.json` persistence, dynamic compositor grab synchronization (`setExtraGrabSuffix`), `tileFront()`, `hasActiveZoneForKey()`, `tilingShortcuts()`, and `toggleTilingEditor()`.
- `sdk/tilingui.jsx` — React visual overlay editor (`TilingEditorOverlay`) mounted in `<Layer name="modal">`.
- `sdk/windows.js` — `wm.tile(id, rectFn)` preserving pre-snap `restore` dimensions, respecting `minSize`, and handling `snapped: 'tile'` across displays.
- `sdk/shortcuts.js` — Numpad `0–9` keycode mapping (`71..82`), `setExtraGrabSuffix()` for dynamic compositor grabs, and `systemShortcutConflict()` helper (including Flow `appsPaste` remaps).
- `sdk/settings.js` — `tiling: null` default key in `DEFAULTS`.
- `sdk/index.js` — Public SDK exports.
- `themes/default/index.jsx` and `themes/classic/index.jsx` — Shared `tilingShortcuts()` spread and `<TilingEditorOverlay />` modal layer mount.
- `server/src/wl/keygrab.c` and `server/tests/keygrab_test.c` — Wayland compositor key grabs for `Meta + 0..9`, `Meta + KP0..KP9`, `Meta + Alt + T`, and dynamic `+tile-<letters>` suffixes.
