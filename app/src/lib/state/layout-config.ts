import { sharedStorage } from './shared-config.ts';
import { normalizeRoomsPerPage, PANEL_ROOMS_PER_PAGE_DEFAULT } from './panel-room-pages.ts';

import { m } from '../../paraglide/messages.js';
export type LayoutSlotId = 'slot-1' | 'slot-2';
export type WidthPresetId = 'compact' | 'balanced' | 'wide';
/* `fullscreen`: ein Raumbild füllt die Bühne, die Raumauswahl sitzt in der
   Kontrollfläche. `rooms`: alle Räume als Kacheln neben der Kontrollfläche,
   die dann ganz den Szenen und Geräten gehört. `image` (Bildsteuerung, Owner
   2026-10-19): nur das Raumbild, ohne Kontrollfläche; bedient wird über die
   Geräte im Bild, die Fläche kommt nur im Konfigurationsmodus. */
export type HomeViewId = 'fullscreen' | 'rooms' | 'image';

export interface LayoutSlot {
  id: LayoutSlotId;
  roomId: string | null;
}

/* Seit R4 hat nur noch Home eine Kontrollfläche: der Energie-Screen trägt
   seine Zahlen im Bild. Die frühere Energie-Breite (`energyPanelSize`) ist
   damit eine Einstellung ohne Wirkung und entfällt (R6, docs/23); ältere
   gespeicherte Stände tragen sie noch, sie wird beim Lesen verworfen. */

export interface LayoutConfig {
  version: 1;
  widthPreset: WidthPresetId;
  panelSize: number;
  roomsPerRow: number;
  /* „Alle Räume“: so viele Kachelzeilen stehen auf einmal im Bild, der Rest
     scrollt — wie am Telefon (Owner-Wunsch 2026-09-27). */
  roomsRows: number;
  /* Vollbild: höchstens so viele Räume je Seite der Raumauswahl; die Spalten
     folgen der Zahl (`ralleur/hauser#40`, Owner 2026-10-19). */
  roomsPerPageMax: number;
  /* Die Kontrollfläche blendet sich nach so vielen Sekunden ohne Berührung
     aus; die nächste Berührung holt sie zurück. */
  panelAutoHide: boolean;
  panelAutoHideSeconds: number;
  sidebar: boolean;
  homeView: HomeViewId;
  slots: LayoutSlot[];
}

export interface WidthPreset {
  id: WidthPresetId;
  label: string;
  totalPercent: number;
  slotMinPx: number;
  heroMinPx: number;
}

export interface LayoutStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const LAYOUT_CONFIG_KEY = 'hmi:home-layout:v1';

export const WIDTH_PRESETS: readonly WidthPreset[] = [
  { id: 'compact', label: m.layout_compact(), totalPercent: 34, slotMinPx: 360, heroMinPx: 516 },
  { id: 'balanced', label: m.layout_balanced(), totalPercent: 44, slotMinPx: 378, heroMinPx: 480 },
  { id: 'wide', label: m.layout_wide(), totalPercent: 56, slotMinPx: 408, heroMinPx: 420 },
];

export const DEFAULT_LAYOUT_CONFIG: LayoutConfig = {
  version: 1,
  widthPreset: 'compact',
  panelSize: 15,
  roomsPerRow: 2,
  roomsRows: 3,
  roomsPerPageMax: PANEL_ROOMS_PER_PAGE_DEFAULT,
  panelAutoHide: false,
  panelAutoHideSeconds: 30,
  sidebar: false,
  homeView: 'image',
  slots: [{ id: 'slot-1', roomId: null }],
};

export const ROOMS_ROWS_MAX = 5;
export const AUTO_HIDE_SECONDS_MIN = 5;
export const AUTO_HIDE_SECONDS_MAX = 120;

export function cloneLayoutConfig(config: LayoutConfig): LayoutConfig {
  return {
    version: 1,
    widthPreset: config.widthPreset,
    panelSize: normalizePanelSize(config.panelSize ?? panelSizeForPreset(config.widthPreset)),
    roomsPerRow: normalizeRoomsPerRow(config.roomsPerRow ?? DEFAULT_LAYOUT_CONFIG.roomsPerRow),
    roomsRows: normalizeRoomsRows(config.roomsRows),
    roomsPerPageMax: normalizeRoomsPerPage(config.roomsPerPageMax),
    panelAutoHide: config.panelAutoHide === true,
    panelAutoHideSeconds: normalizeAutoHideSeconds(config.panelAutoHideSeconds),
    sidebar: config.sidebar,
    homeView: layoutHomeView(config),
    slots: config.slots.map((slot) => ({ ...slot })),
  };
}

export function parseLayoutConfig(raw: string | null): LayoutConfig {
  if (!raw) return cloneLayoutConfig(DEFAULT_LAYOUT_CONFIG);
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return cloneLayoutConfig(DEFAULT_LAYOUT_CONFIG);
    const candidate = value as Record<string, unknown>;
    if (candidate.version !== 1 || !isWidthPreset(candidate.widthPreset) || !Array.isArray(candidate.slots)) {
      return cloneLayoutConfig(DEFAULT_LAYOUT_CONFIG);
    }
    if (candidate.slots.length < 1 || candidate.slots.length > 2) return cloneLayoutConfig(DEFAULT_LAYOUT_CONFIG);
    const slots: LayoutSlot[] = [];
    for (let index = 0; index < candidate.slots.length; index++) {
      const value = candidate.slots[index];
      const expectedId: LayoutSlotId = index === 0 ? 'slot-1' : 'slot-2';
      if (!value || typeof value !== 'object' || Array.isArray(value)) return cloneLayoutConfig(DEFAULT_LAYOUT_CONFIG);
      const slot = value as Record<string, unknown>;
      if (slot.id !== expectedId || !(slot.roomId === null || isRoomId(slot.roomId))) {
        return cloneLayoutConfig(DEFAULT_LAYOUT_CONFIG);
      }
      slots.push({ id: expectedId, roomId: slot.roomId as string | null });
    }
    return {
      version: 1,
      widthPreset: candidate.widthPreset,
      panelSize: normalizePanelSize(typeof candidate.panelSize === 'number'
        ? candidate.panelSize
        : panelSizeForPreset(candidate.widthPreset)),
      roomsPerRow: normalizeRoomsPerRow(typeof candidate.roomsPerRow === 'number'
        ? candidate.roomsPerRow
        : DEFAULT_LAYOUT_CONFIG.roomsPerRow),
      roomsRows: normalizeRoomsRows(candidate.roomsRows),
      roomsPerPageMax: normalizeRoomsPerPage(candidate.roomsPerPageMax),
      panelAutoHide: candidate.panelAutoHide === true,
      panelAutoHideSeconds: normalizeAutoHideSeconds(candidate.panelAutoHideSeconds),
      sidebar: candidate.sidebar === true,
      homeView: normalizeHomeView(candidate.homeView, candidate.sidebar === true),
      slots,
    };
  } catch {
    return cloneLayoutConfig(DEFAULT_LAYOUT_CONFIG);
  }
}

export function loadLayoutConfig(storage: LayoutStorage | undefined = browserStorage()): LayoutConfig {
  if (!storage) return cloneLayoutConfig(DEFAULT_LAYOUT_CONFIG);
  try { return parseLayoutConfig(storage.getItem(LAYOUT_CONFIG_KEY)); }
  catch { return cloneLayoutConfig(DEFAULT_LAYOUT_CONFIG); }
}

export function saveLayoutConfig(config: LayoutConfig, storage: LayoutStorage | undefined = browserStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(LAYOUT_CONFIG_KEY, JSON.stringify(parseLayoutConfig(JSON.stringify(config))));
    return true;
  } catch { return false; }
}

export function resetLayoutConfig(storage: LayoutStorage | undefined = browserStorage()): LayoutConfig {
  if (storage) try { storage.removeItem(LAYOUT_CONFIG_KEY); } catch { /* preference reset must not block UI */ }
  return cloneLayoutConfig(DEFAULT_LAYOUT_CONFIG);
}

export function addLayoutSlot(config: LayoutConfig, roomId: string | null): LayoutConfig {
  const next = cloneLayoutConfig(config);
  if (next.slots.length >= 2) return next;
  next.slots.push({ id: 'slot-2', roomId: isRoomId(roomId) ? roomId : null });
  return next;
}

export function removeSecondLayoutSlot(config: LayoutConfig): LayoutConfig {
  const next = cloneLayoutConfig(config);
  next.slots = next.slots.slice(0, 1);
  return next;
}

export function setSlotRoom(config: LayoutConfig, slotId: LayoutSlotId, roomId: string | null): LayoutConfig {
  const next = cloneLayoutConfig(config);
  const slot = next.slots.find((candidate) => candidate.id === slotId);
  if (slot) slot.roomId = isRoomId(roomId) ? roomId : null;
  return next;
}

export function setWidthPreset(config: LayoutConfig, widthPreset: WidthPresetId): LayoutConfig {
  const next = cloneLayoutConfig(config);
  if (isWidthPreset(widthPreset)) {
    next.widthPreset = widthPreset;
    next.panelSize = panelSizeForPreset(widthPreset);
  }
  return next;
}

export function panelSizeOf(config: LayoutConfig): number {
  return normalizePanelSize(config.panelSize ?? panelSizeForPreset(config.widthPreset));
}

/** Umkehrung von `widthPreset`: welche Größe ergibt diesen Anteil der Breite?
    Für das Ziehen an der Pille neben der Kontrollfläche. */
export function panelSizeForPercent(percent: number): number {
  return normalizePanelSize((percent - 28) / 0.4);
}

export function widthPreset(config: LayoutConfig): WidthPreset {
  const size = panelSizeOf(config);
  const totalPercent = 28 + size * 0.4;
  return {
    id: config.widthPreset,
    label: `${Math.round(totalPercent)} %`,
    totalPercent,
    slotMinPx: 360 + size * 0.48,
    heroMinPx: 516 - size * 0.96,
  };
}

export function setPanelSize(config: LayoutConfig, panelSize: number): LayoutConfig {
  const next = cloneLayoutConfig(config);
  const size = normalizePanelSize(panelSize);
  next.panelSize = size;
  // Das Preset benennt die Home-Breite — es steht in der Zusammenfassung der
  // Einstellungen und bleibt deshalb an ihr hängen.
  next.widthPreset = size < 28 ? 'compact' : size < 56 ? 'balanced' : 'wide';
  return next;
}

export function setRoomsPerRow(config: LayoutConfig, roomsPerRow: number): LayoutConfig {
  const next = cloneLayoutConfig(config);
  next.roomsPerRow = normalizeRoomsPerRow(roomsPerRow);
  return next;
}

export function setRoomsRows(config: LayoutConfig, roomsRows: number): LayoutConfig {
  const next = cloneLayoutConfig(config);
  next.roomsRows = normalizeRoomsRows(roomsRows);
  return next;
}

export function setRoomsPerPageMax(config: LayoutConfig, value: number): LayoutConfig {
  const next = cloneLayoutConfig(config);
  next.roomsPerPageMax = normalizeRoomsPerPage(value);
  return next;
}

export function setPanelAutoHide(config: LayoutConfig, enabled: boolean, seconds = config.panelAutoHideSeconds): LayoutConfig {
  const next = cloneLayoutConfig(config);
  next.panelAutoHide = enabled === true;
  next.panelAutoHideSeconds = normalizeAutoHideSeconds(seconds);
  return next;
}

export function setHomeView(config: LayoutConfig, homeView: HomeViewId): LayoutConfig {
  const next = cloneLayoutConfig(config);
  next.homeView = normalizeHomeView(homeView, next.sidebar);
  return next;
}

export function layoutHomeView(config: LayoutConfig): HomeViewId {
  return normalizeHomeView(config.homeView, config.sidebar);
}

export function layoutRoomsPerRow(config: LayoutConfig): number {
  return normalizeRoomsPerRow(config.roomsPerRow ?? DEFAULT_LAYOUT_CONFIG.roomsPerRow);
}

export function reconcileLayoutRooms(config: LayoutConfig, validRoomIds: readonly string[]): LayoutConfig {
  const next = cloneLayoutConfig(config);
  const valid = new Set(validRoomIds);
  const fallback = validRoomIds[0] ?? null;
  for (const slot of next.slots) {
    if (slot.roomId === null || !valid.has(slot.roomId)) slot.roomId = fallback;
  }
  return next;
}

function isWidthPreset(value: unknown): value is WidthPresetId {
  return WIDTH_PRESETS.some((preset) => preset.id === value);
}

function panelSizeForPreset(preset: WidthPresetId): number {
  if (preset === 'compact') return 15;
  if (preset === 'wide') return 70;
  return 40;
}

function normalizePanelSize(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function normalizeRoomsPerRow(value: number): number {
  return Math.min(4, Math.max(1, Math.round(value)));
}

/* Alte Stände ohne Feld, Unsinn aus Hand-Edits (Text, NaN, 1e9): der Standard
   bzw. die nächste Grenze — nie eine Zeilenzahl, bei der keine Kachel passt. */
function normalizeRoomsRows(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_LAYOUT_CONFIG.roomsRows;
  return Math.min(ROOMS_ROWS_MAX, Math.max(1, Math.round(value)));
}

function normalizeAutoHideSeconds(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_LAYOUT_CONFIG.panelAutoHideSeconds;
  return Math.min(AUTO_HIDE_SECONDS_MAX, Math.max(AUTO_HIDE_SECONDS_MIN, Math.round(value)));
}

function normalizeHomeView(value: unknown, sidebar: boolean): HomeViewId {
  if (value === 'fullscreen' && sidebar) return 'fullscreen';
  return value === 'rooms' ? 'rooms' : 'image';
}

function isRoomId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 80 && /^[a-zA-Z0-9_-]+$/.test(value);
}

function browserStorage(): LayoutStorage | undefined {
  try { if (typeof localStorage === 'undefined') return undefined; } catch { return undefined; }
  const candidate = sharedStorage as Partial<LayoutStorage>;
  if (typeof candidate.getItem !== 'function' || typeof candidate.setItem !== 'function' || typeof candidate.removeItem !== 'function') return undefined;
  return candidate as LayoutStorage;
}
