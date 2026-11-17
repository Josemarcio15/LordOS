// tilingui.jsx — Interactive visual layout editor for LordOS tiling.
// Allows creating, dragging, resizing, and assigning keys (0-9, A-Z) to tiling zones.

import { useState, useRef, useEffect } from 'react';
import { View, Text, addListener } from '@lordos/runtime';
import { ScrollView, TextInput } from './components.jsx';
import { useStore } from './store.js';
import { pointerWorkArea } from './windows.js';
import { systemShortcutConflict } from './shortcuts.js';
import { AVAILABLE_KEYS, DEFAULT_TILING_LAYOUTS } from './tilingmodel.js';
import { tilingStore, setActiveLayout, saveLayout, deleteLayout, toggleTilingEditor } from './tiling.js';

export function TilingEditorOverlay() {
  const state = useStore(tilingStore);
  const [selectedLayoutId, setSelectedLayoutId] = useState(state.activeLayoutId);
  const [zones, setZones] = useState([]);
  const [selectedZoneId, setSelectedZoneId] = useState(null);
  const [layoutName, setLayoutName] = useState('');
  const [isEditingName, setIsEditingName] = useState(false);
  const [pendingConflict, setPendingConflict] = useState(null);

  const dragRef = useRef(null);

  // Reset to the active layout whenever the editor is opened
  useEffect(() => {
    if (state.editorOpen) {
      setSelectedLayoutId(state.activeLayoutId);
    }
  }, [state.editorOpen]);

  // Sync zones when selected layout changes
  useEffect(() => {
    const l = state.layouts[selectedLayoutId] || DEFAULT_TILING_LAYOUTS['3-columns'];
    setZones(l.zones.map((z) => ({ ...z })));
    setLayoutName(l.name);
    setIsEditingName(false);
    setSelectedZoneId(null);
    setPendingConflict(null);
  }, [selectedLayoutId, state.editorOpen]);

  // Pointer listeners for Drag (Move) and Resize
  useEffect(() => {
    if (!state.editorOpen) return;

    const onMove = (e) => {
      const d = dragRef.current;
      if (!d) return;

      const dx = (e.x - d.startX) / d.canvasW;
      const dy = (e.y - d.startY) / d.canvasH;
      const snap = (v) => Math.round(v * 20) / 20;

      setZones((prev) =>
        prev.map((z) => {
          if (z.id !== d.zoneId) return z;

          if (d.type === 'move') {
            const nextX = Math.max(0, Math.min(1 - z.w, d.orig.x + dx));
            const nextY = Math.max(0, Math.min(1 - z.h, d.orig.y + dy));
            return { ...z, x: snap(nextX), y: snap(nextY) };
          }

          if (d.type === 'resize') {
            const nextW = Math.max(0.1, Math.min(1 - z.x, d.orig.w + dx));
            const nextH = Math.max(0.1, Math.min(1 - z.y, d.orig.h + dy));
            return { ...z, w: snap(nextW), h: snap(nextH) };
          }

          return z;
        })
      );
    };

    const onUp = () => {
      dragRef.current = null;
    };

    const offMove = addListener('pointermove', onMove);
    const offUp = addListener('pointerup', onUp);
    const offKey = addListener('keydown', (e) => {
      if (e.key === 'Escape') {
        toggleTilingEditor();
      }
    });

    return () => {
      offMove();
      offUp();
      offKey();
    };
  }, [state.editorOpen]);

  if (!state.editorOpen) return null;

  const area = pointerWorkArea();
  // Dynamically compute maximum width so buttons and layouts fit without overflowing
  const canvasW = Math.min(940, area.w - 60);
  const canvasH = Math.min(380, Math.max(250, area.h - 340));

  const startDrag = (zone, e, type) => {
    e.stopPropagation?.();
    setSelectedZoneId(zone.id);
    dragRef.current = {
      zoneId: zone.id,
      type,
      startX: e.x,
      startY: e.y,
      canvasW,
      canvasH,
      orig: { x: zone.x, y: zone.y, w: zone.w, h: zone.h },
    };
  };

  const handleApply = () => {
    saveLayout(selectedLayoutId, {
      name: layoutName.trim() || 'Untitled Layout',
      zones,
    });
    setActiveLayout(selectedLayoutId);
    toggleTilingEditor();
  };

  const applyZoneKey = (keyChar) => {
    const upper = keyChar.toUpperCase();
    setZones((prev) =>
      prev.map((z) => (z.id === selectedZoneId ? { ...z, key: upper } : z))
    );
    setPendingConflict(null);
  };

  const handleSetZoneKey = (keyChar) => {
    if (!selectedZoneId) return;
    const upper = keyChar.toUpperCase();
    const currentZone = zones.find((z) => z.id === selectedZoneId);
    if (currentZone && String(currentZone.key).toUpperCase() === upper) return;

    const sysConflict = systemShortcutConflict(`Meta+${upper}`);
    if (sysConflict) {
      setPendingConflict({ key: upper, label: sysConflict.label });
      return;
    }
    applyZoneKey(upper);
  };

  const handleAddZone = () => {
    const usedKeys = new Set(zones.map((z) => String(z.key).toUpperCase()));
    const freeNoConflict = AVAILABLE_KEYS.find((k) => !usedKeys.has(k) && !systemShortcutConflict(`Meta+${k}`));
    const freeAny = AVAILABLE_KEYS.find((k) => !usedKeys.has(k));
    const key = freeNoConflict || freeAny || '1';
    const nextId = zones.reduce((max, z) => (typeof z.id === 'number' && z.id > max ? z.id : max), 0) + 1;
    const newZone = {
      id: nextId,
      key,
      x: 0.1,
      y: 0.1,
      w: 0.3,
      h: 0.4,
    };
    setZones([...zones, newZone]);
    setSelectedZoneId(newZone.id);
    setPendingConflict(null);
  };

  const handleDeleteSelectedZone = () => {
    if (!selectedZoneId) return;
    setZones(zones.filter((z) => z.id !== selectedZoneId));
    setSelectedZoneId(null);
    setPendingConflict(null);
  };

  const handleCreateNewLayout = () => {
    const newId = `custom-${Date.now()}`;
    const newL = {
      id: newId,
      name: 'My Layout',
      zones: [
        { id: 1, key: '1', x: 0, y: 0, w: 0.5, h: 1 },
        { id: 2, key: '2', x: 0.5, y: 0, w: 0.5, h: 1 },
      ],
    };
    saveLayout(newId, newL);
    setSelectedLayoutId(newId);
  };

  const handleDeleteLayout = (e, id) => {
    e.stopPropagation?.();
    const def = DEFAULT_TILING_LAYOUTS[id];
    deleteLayout(id);
    if (def) {
      if (selectedLayoutId === id) {
        setZones(def.zones.map((z) => ({ ...z })));
        setLayoutName(def.name);
        setSelectedZoneId(null);
        setPendingConflict(null);
      }
      return;
    }
    const allIds = Object.keys(state.layouts).filter((k) => k !== id);
    setSelectedLayoutId(allIds[0] || '3-columns');
  };

  const selectedZone = zones.find((z) => z.id === selectedZoneId);

  return (
    <View
      style={{
        position: 'absolute',
        left: area.x,
        top: area.y,
        width: area.w,
        height: area.h,
        backgroundColor: 'rgba(0, 0, 0, 0.88)',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
    >
      {/* Top Header: Editable Layout Title and Hints */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: canvasW,
          marginBottom: 12,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {isEditingName ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput
                value={layoutName}
                onChange={setLayoutName}
                autoFocus={true}
                onSubmit={() => setIsEditingName(false)}
                onCancel={() => setIsEditingName(false)}
                style={{
                  width: 200,
                  height: 32,
                  fontSize: 16,
                  fontWeight: '700',
                  color: '#ffffff',
                  backgroundColor: '#28282a',
                  borderRadius: 6,
                  paddingHorizontal: 8,
                }}
              />
              <View
                onClick={() => setIsEditingName(false)}
                style={{
                  paddingVertical: 5,
                  paddingHorizontal: 10,
                  backgroundColor: '#30d158',
                  borderRadius: 6,
                  cursor: 'pointer',
                }}
              >
                <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700' }}>OK</Text>
              </View>
            </View>
          ) : (
            <View
              onClick={() => setIsEditingName(true)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                paddingVertical: 5,
                paddingHorizontal: 12,
                borderRadius: 8,
                cursor: 'pointer',
              }}
            >
              <Text style={{ color: '#ffffff', fontSize: 18, fontWeight: '700' }}>
                {layoutName || 'Untitled Layout'}
              </Text>
              <Text style={{ color: '#0a84ff', fontSize: 16 }} title="Click to rename">
                ✎
              </Text>
            </View>
          )}

          <Text style={{ color: '#8e8e93', fontSize: 13, marginLeft: 8 }}>
            Drag to move • Pull corner to resize
          </Text>
        </View>
      </View>

      {/* Main Interactive Screen Canvas */}
      <View
        style={{
          width: canvasW,
          height: canvasH,
          backgroundColor: '#151517',
          borderRadius: 14,
          position: 'relative',
          borderWidth: 2,
          borderColor: '#3a3a3c',
          boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
          overflow: 'hidden',
        }}
      >
        {zones.map((zone) => {
          const isSelected = zone.id === selectedZoneId;
          return (
            <View
              key={zone.id}
              onMouseDown={(e) => startDrag(zone, e, 'move')}
              style={{
                position: 'absolute',
                left: `${zone.x * 100}%`,
                top: `${zone.y * 100}%`,
                width: `${zone.w * 100}%`,
                height: `${zone.h * 100}%`,
                backgroundColor: isSelected ? 'rgba(10, 132, 255, 0.45)' : 'rgba(10, 132, 255, 0.22)',
                borderWidth: isSelected ? 2 : 1,
                borderColor: isSelected ? '#ffffff' : '#0a84ff',
                borderRadius: 8,
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'grab',
                userSelect: 'none',
              }}
            >
              <Text style={{ color: '#ffffff', fontSize: 20, fontWeight: '800' }}>
                Meta + {zone.key}
              </Text>
              <Text style={{ color: '#d1d1d6', fontSize: 12, marginTop: 4 }}>
                {Math.round(zone.w * 100)}% × {Math.round(zone.h * 100)}%
              </Text>

              {/* Bottom-Right Resize Handle */}
              <View
                onMouseDown={(e) => startDrag(zone, e, 'resize')}
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: 0,
                  width: 24,
                  height: 24,
                  backgroundColor: isSelected ? '#ffffff' : '#0a84ff',
                  borderTopLeftRadius: 6,
                  cursor: 'se-resize',
                }}
              />
            </View>
          );
        })}
      </View>

      {/* Control Box: Zone Key Selector & Actions */}
      <View
        style={{
          flexDirection: 'column',
          gap: 10,
          marginTop: 16,
          backgroundColor: '#202022',
          paddingVertical: 12,
          paddingHorizontal: 20,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: '#2e2e30',
          alignItems: 'center',
          width: canvasW,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <Text style={{ color: selectedZone ? '#ffffff' : '#8e8e93', fontSize: 13, fontWeight: '600' }}>
            {selectedZone ? `Selected Zone Shortcut: Meta + ${selectedZone.key}` : 'Click a zone to choose its shortcut key:'}
          </Text>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View
              onClick={handleAddZone}
              style={{ paddingVertical: 5, paddingHorizontal: 12, backgroundColor: '#2c2c2e', borderRadius: 6, cursor: 'pointer' }}
            >
              <Text style={{ color: '#0a84ff', fontWeight: '600', fontSize: 12 }}>+ Add Zone</Text>
            </View>

            {selectedZoneId && (
              <View
                onClick={handleDeleteSelectedZone}
                style={{ paddingVertical: 5, paddingHorizontal: 12, backgroundColor: '#3a1c1c', borderRadius: 6, cursor: 'pointer' }}
              >
                <Text style={{ color: '#ff453a', fontWeight: '600', fontSize: 12 }}>Delete Zone</Text>
              </View>
            )}

            <View
              onClick={handleCreateNewLayout}
              style={{ paddingVertical: 5, paddingHorizontal: 12, backgroundColor: '#2c2c2e', borderRadius: 6, cursor: 'pointer' }}
            >
              <Text style={{ color: '#30d158', fontWeight: '600', fontSize: 12 }}>+ New Layout</Text>
            </View>
          </View>
        </View>

        {selectedZone && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', width: '100%', paddingTop: 4 }}>
            {AVAILABLE_KEYS.map((k) => {
              const isActive = String(selectedZone.key).toUpperCase() === k;
              const sysConflict = systemShortcutConflict(`Meta+${k}`);
              const usedInOtherZone = zones.some((z) => z.id !== selectedZone.id && String(z.key).toUpperCase() === k);
              const bgColor = isActive
                ? '#0a84ff'
                : sysConflict
                ? 'rgba(255, 69, 58, 0.28)'
                : usedInOtherZone
                ? 'rgba(255, 159, 10, 0.25)'
                : '#303032';
              const borderCol = isActive
                ? '#ffffff'
                : sysConflict
                ? '#ff453a'
                : usedInOtherZone
                ? '#ff9f0a'
                : 'transparent';
              return (
                <View
                  key={k}
                  onClick={() => handleSetZoneKey(k)}
                  title={
                    sysConflict
                      ? `In use by system: ${sysConflict.label}`
                      : usedInOtherZone
                      ? 'In use by another zone in this layout'
                      : `Meta + ${k}`
                  }
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 6,
                    backgroundColor: bgColor,
                    borderWidth: 1,
                    borderColor: borderCol,
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Text
                    style={{
                      color: isActive ? '#ffffff' : sysConflict ? '#ff6961' : '#ffffff',
                      fontWeight: '700',
                      fontSize: 13,
                    }}
                  >
                    {k}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {pendingConflict && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
              marginTop: 6,
              paddingVertical: 10,
              paddingHorizontal: 14,
              borderRadius: 8,
              backgroundColor: 'rgba(255, 69, 58, 0.16)',
              borderWidth: 1,
              borderColor: '#ff453a',
              gap: 12,
            }}
          >
            <Text style={{ color: '#ffb3ae', fontSize: 13, fontWeight: '600', flex: 1 }}>
              {`Warning: Shortcut Meta + ${pendingConflict.key} is already used by the system (${pendingConflict.label}). Do you want to override it anyway?`}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View
                onClick={() => setPendingConflict(null)}
                style={{
                  paddingVertical: 5,
                  paddingHorizontal: 12,
                  borderRadius: 6,
                  backgroundColor: '#3a3a3c',
                  cursor: 'pointer',
                }}
              >
                <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '600' }}>Cancel</Text>
              </View>
              <View
                onClick={() => applyZoneKey(pendingConflict.key)}
                style={{
                  paddingVertical: 5,
                  paddingHorizontal: 12,
                  borderRadius: 6,
                  backgroundColor: '#ff453a',
                  cursor: 'pointer',
                }}
              >
                <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700' }}>Yes, Override</Text>
              </View>
            </View>
          </View>
        )}
      </View>

      {/* Dedicated Layouts Card with Centered Horizontal Scroll */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 14,
          backgroundColor: '#18181a',
          paddingVertical: 10,
          paddingHorizontal: 16,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: '#2c2c2e',
          width: canvasW,
          boxSizing: 'border-box',
          overflow: 'hidden',
          gap: 12,
        }}
      >
        <Text style={{ color: '#8e8e93', fontSize: 13, fontWeight: '600', flexShrink: 0 }}>Layouts:</Text>

        <View style={{ flex: 1, minWidth: 0, height: 42, justifyContent: 'center' }}>
          <ScrollView
            horizontal={true}
            style={{ flex: 1 }}
            contentStyle={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              paddingVertical: 2,
            }}
          >
            {Object.entries(state.layouts).map(([id, layout]) => {
              const isSelected = selectedLayoutId === id;
              const isDefault = !!DEFAULT_TILING_LAYOUTS[id];
              const isModifiedDefault = isDefault && state.customIds?.includes(id);
              return (
                <View
                  key={id}
                  onClick={() => setSelectedLayoutId(id)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingVertical: 6,
                    paddingHorizontal: 12,
                    borderRadius: 8,
                    backgroundColor: isSelected ? '#0a84ff' : '#28282a',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: isSelected ? '700' : '400' }}>
                    {layout.name}
                  </Text>
                  {(!isDefault || isModifiedDefault) && (
                    <View
                      onClick={(e) => handleDeleteLayout(e, id)}
                      title={isModifiedDefault ? 'Reset to default layout' : 'Delete this layout'}
                      style={{
                        paddingHorizontal: 4,
                        paddingVertical: 1,
                        borderRadius: 4,
                        backgroundColor: isSelected ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.1)',
                        cursor: 'pointer',
                      }}
                    >
                      <Text style={{ color: '#ff453a', fontSize: 11, fontWeight: '800' }}>
                        {isModifiedDefault ? '↺' : '✕'}
                      </Text>
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>

      {/* Bottom Action Row: Save and Close */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'flex-end',
          width: canvasW,
          marginTop: 12,
          gap: 12,
        }}
      >
        <View
          onClick={handleApply}
          style={{
            paddingVertical: 8,
            paddingHorizontal: 24,
            borderRadius: 8,
            backgroundColor: '#30d158',
            cursor: 'pointer',
          }}
        >
          <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 13 }}>Save</Text>
        </View>

        <View
          onClick={toggleTilingEditor}
          style={{
            paddingVertical: 8,
            paddingHorizontal: 18,
            borderRadius: 8,
            backgroundColor: '#3a3a3c',
            cursor: 'pointer',
          }}
        >
          <Text style={{ color: '#ffffff', fontSize: 13 }}>Close</Text>
        </View>
      </View>
    </View>
  );
}
