import { m } from '../../paraglide/messages.js';
import { iconForDevice, sensorIconFor } from './light-icons.ts';
import type { LightSeed, RoomSeed, Room } from './app.svelte.ts';
import { sharedStorage } from './shared-config.ts';
import { HEATING_PLANT_NAME } from '../config/heating-plant.ts';
import {
  MANAGED_DOMAINS,
  type EntityCatalogItem,
  type ManagedDomain,
} from './fake-discovery-catalog.ts';

export {
  FAKE_DISCOVERY_CATALOG,
  FAKE_FAN_SEED,
  fakeSeedFor,
  MANAGED_DOMAINS,
  type EntityCatalogItem,
  type ManagedDomain,
} from './fake-discovery-catalog.ts';

/* Verwaltbare HA-Domänen: alles, was über die RoomEdit-Suche in einen Raum
   gelegt werden kann. Die Overlay-/Kachel-Semantik hängt an der KATEGORIE
   (categoryOf), nicht an der Domäne — neue Domänen brauchen hier nur einen
   Eintrag + eine Kategorie-Zuordnung. */
/* Overlay-/Kachel-Kategorien: light = volles Licht-Detail, switch = Ein/Aus
   (auch siren/remote), fan = Stufe/Modus/Oszillation/Richtung, temp = Solltemp+
   Modi, info = read-only Wert/Zustand, media = Play/Pause+Lautstärke, cover/
   valve = Auf/Zu/Stopp+Position, vacuum = Start/Pause/Basis+Saugstufe, lock =
   Ver-/Entriegeln, humidifier = Zielfeuchte+Modus, water_heater = Solltemp+
   Betriebsart, mower = Mähen/Pause/Andocken, alarm = Scharfschaltung, number =
   Wert, select = Option, button = Druck (R28). */
export type DeviceCategory =
  | 'light' | 'switch' | 'fan' | 'temp' | 'info' | 'media' | 'camera'
  | 'cover' | 'valve' | 'vacuum' | 'lock' | 'humidifier' | 'water_heater' | 'mower' | 'alarm'
  | 'number' | 'select' | 'button' | 'timer';

/* Anzeige-Label je Kategorie (RoomEdit-Vorschläge, a11y) — übersetzt. */
export const CATEGORY_LABELS: Record<DeviceCategory, string> = {
  get light() { return m.cat_light(); },
  get switch() { return m.cat_switch(); },
  get fan() { return m.cat_fan(); },
  get temp() { return m.cat_temp(); },
  get info() { return m.cat_info(); },
  get media() { return m.cat_media(); },
  get camera() { return m.cat_camera(); },
  get cover() { return m.cat_cover(); },
  get valve() { return m.cat_valve(); },
  get vacuum() { return m.cat_vacuum(); },
  get lock() { return m.cat_lock(); },
  get humidifier() { return m.cat_humidifier(); },
  get water_heater() { return m.cat_water_heater(); },
  get mower() { return m.cat_mower(); },
  get alarm() { return m.cat_alarm(); },
  get number() { return m.cat_number(); },
  get select() { return m.cat_select(); },
  get button() { return m.cat_button(); },
  get timer() { return m.cat_timer(); },
};

export function categoryOf(domain: ManagedDomain): DeviceCategory {
  switch (domain) {
    case 'light': return 'light';
    case 'fan': return 'fan';
    case 'switch': case 'input_boolean': case 'siren': case 'remote': return 'switch';
    case 'cover': return 'cover';
    case 'valve': return 'valve';
    case 'vacuum': return 'vacuum';
    case 'lock': return 'lock';
    case 'humidifier': return 'humidifier';
    case 'water_heater': return 'water_heater';
    case 'lawn_mower': return 'mower';
    case 'alarm_control_panel': return 'alarm';
    case 'number': case 'input_number': return 'number';
    case 'select': case 'input_select': return 'select';
    case 'button': case 'input_button': return 'button';
    case 'timer': return 'timer';
    case 'climate': return 'temp';
    case 'sensor': case 'binary_sensor': return 'info';
    case 'media_player': return 'media';
    case 'camera': return 'camera';
  }
}

export interface ManagedDevice {
  id: string;
  entityId: string;
  domain: ManagedDomain;
  category: DeviceCategory;
  name: string;
  dimmable: boolean;
  colorTemp?: boolean;
  color?: boolean;
  colorTempMin?: number;
  colorTempMax?: number;
  /** Anzeige-Metadaten der info-Kategorie (sensor/binary_sensor) */
  unit?: string | null;
  deviceClass?: string | null;
  icon?: string;
  /** Sensor-Kacheln zeigen standardmäßig nur den Wert; `true` blendet den
      Namen dazu (Owner-Entscheidung 2026-09-11). */
  showName?: boolean;
  /** Zählt für die Glühbirne der Raumübersicht (Wahl aus Einrichtung bzw. Override). */
  countsAsLight?: boolean;
  /** Rollo-Kachel: ohne Angabe groß mit Tasten, sonst alte Ansicht oder kompakt (Owner 2026-10-19). */
  coverTile?: StoredCoverTileMode;
}

/* Zählt das Gerät für die Glühbirne eines Raums? Die ausdrückliche Wahl
   (Einrichtung oder eigene) gilt; ohne sie zählen nur Lampen. Panel und
   Widget zählten bisher auch Steckdosen, offene Rollos und Saugroboter mit,
   das Telefon nur Lampen — die Glühbirne leuchtete in Räumen, in denen alles
   aus war (`ralleur/hauser#32`). Eine Regel für alle Oberflächen, auch für
   bestehende Haushalte. Explizit als Licht konfigurierte Relais zählen
   weiterhin mit; Lampen selbst sind immer eingeschlossen. */
export function countsForBulb(device: { countsAsLight?: boolean; domain?: string; entityId?: string }): boolean {
  const domain = device.domain ?? device.entityId?.split('.')[0];
  // Lampen zählen immer; frühere Overlay-Schalter dürfen sie nicht unsichtbar machen.
  if (domain === 'light') return true;
  if (typeof device.countsAsLight === 'boolean') return device.countsAsLight;
  return !domain || domain === 'light';
}

export interface DeviceOverride {
  visible?: boolean;
  roomId?: string;
  /** Lokaler Anzeigename; ändert nicht den friendly_name in Home Assistant. */
  name?: string;
  /** Sensor-Kachel: Name neben dem Wert zeigen. */
  showName?: boolean;
  /** Eigene Wahl für die Glühbirne; schlägt die Vorgabe aus der Einrichtung. */
  countsAsLight?: boolean;
  /** Rollo-Kachel: alte Ansicht oder kompakt mit Tasten; ohne Angabe groß mit Tasten. */
  coverTile?: StoredCoverTileMode;
  coverConfirm?: true;
  coverFabric?: 'roll' | 'screen';
}

/* Gerätegruppe (Owner-Wunsch 2026-09-13): mehrere Lampen, Ventilatoren,
   Steckdosen oder Jalousien werden als EIN Gerät bedient — jeder Griff geht
   an alle Mitglieder mit demselben Wert (adapter/runtime verteilt). Die
   Gruppe nimmt im Raum den Platz des Geräts ein, aus dem sie angelegt wurde
   (`origin`); das Gerät selbst wird ausgeblendet, bis die Gruppe aufgelöst
   wird. Ihre entity_id trägt das Präfix `group.` und existiert nur lokal. */
export type GroupCategory = 'light' | 'fan' | 'switch' | 'cover';
export const GROUPABLE_CATEGORIES: readonly DeviceCategory[] = ['light', 'fan', 'switch', 'cover'];

export interface DeviceGroup {
  id: string;
  name: string;
  category: GroupCategory;
  members: string[];
  roomId: string;
  origin: string;
}

export interface DeviceConfig {
  version: 1;
  devices: Record<string, DeviceOverride>;
  order: Record<string, string[]>;
  groups: Record<string, DeviceGroup>;
}

export const GROUP_PREFIX = 'group.';

export function isGroupEntityId(entityId: string): boolean {
  return entityId.startsWith(GROUP_PREFIX);
}

/** Alles, was in der Reihenfolge eines Raums stehen darf: HA-Geräte und Gruppen. */
function isOrderableEntityId(entityId: string): boolean {
  return isManagedEntityId(entityId) || isGroupEntityId(entityId);
}

export function isGroupableCategory(category: DeviceCategory | undefined): category is GroupCategory {
  return !!category && GROUPABLE_CATEGORIES.includes(category);
}

export interface DeviceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const DEVICE_CONFIG_KEY = 'hmi:device-config:v1';

export const EMPTY_DEVICE_CONFIG: DeviceConfig = { version: 1, devices: {}, order: {}, groups: {} };

export function cloneDeviceConfig(config: DeviceConfig): DeviceConfig {
  return {
    version: 1,
    devices: Object.fromEntries(Object.entries(config.devices).map(([id, v]) => [id, { ...v }])),
    order: Object.fromEntries(Object.entries(config.order).map(([room, ids]) => [room, [...ids]])),
    groups: Object.fromEntries(Object.entries(config.groups ?? {}).map(([id, g]) => [id, { ...g, members: [...g.members] }])),
  };
}

export function parseDeviceConfig(raw: string | null): DeviceConfig {
  if (!raw) return cloneDeviceConfig(EMPTY_DEVICE_CONFIG);
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return cloneDeviceConfig(EMPTY_DEVICE_CONFIG);
    const obj = parsed as { version?: unknown; devices?: unknown; order?: unknown; groups?: unknown };
    if (obj.version !== 1) return cloneDeviceConfig(EMPTY_DEVICE_CONFIG);
    const devices: Record<string, DeviceOverride> = {};
    if (obj.devices && typeof obj.devices === 'object' && !Array.isArray(obj.devices)) {
      for (const [entityId, value] of Object.entries(obj.devices as Record<string, unknown>)) {
        if ((!isManagedEntityId(entityId) && !isGroupEntityId(entityId)) || !value || typeof value !== 'object') continue;
        const v = value as Record<string, unknown>;
        const o: DeviceOverride = {};
        if (typeof v.visible === 'boolean') o.visible = v.visible;
        if (typeof v.roomId === 'string') o.roomId = v.roomId;
        const name = typeof v.name === 'string' ? normalizeDeviceName(v.name) : null;
        if (name) o.name = name;
        if (v.showName === true) o.showName = true;
        if (typeof v.countsAsLight === 'boolean') o.countsAsLight = v.countsAsLight;
        if (v.coverTile === 'plain' || v.coverTile === 'compact') o.coverTile = v.coverTile;
        if (v.coverConfirm === true) o.coverConfirm = true;
        if (v.coverFabric === 'roll' || v.coverFabric === 'screen') o.coverFabric = v.coverFabric;
        devices[entityId] = o;
      }
    }
    const order: Record<string, string[]> = {};
    if (obj.order && typeof obj.order === 'object' && !Array.isArray(obj.order)) {
      for (const [roomId, ids] of Object.entries(obj.order as Record<string, unknown>)) {
        if (typeof roomId !== 'string' || !Array.isArray(ids)) continue;
        order[roomId] = ids.filter((id): id is string => typeof id === 'string' && isOrderableEntityId(id));
      }
    }
    const groups: Record<string, DeviceGroup> = {};
    if (obj.groups && typeof obj.groups === 'object' && !Array.isArray(obj.groups)) {
      for (const [id, value] of Object.entries(obj.groups as Record<string, unknown>)) {
        if (!isGroupEntityId(id) || !value || typeof value !== 'object') continue;
        const g = value as Record<string, unknown>;
        if (!isGroupableCategory(g.category as DeviceCategory) || typeof g.roomId !== 'string' || typeof g.origin !== 'string') continue;
        const members = Array.isArray(g.members) ? g.members.filter((m): m is string => typeof m === 'string' && isManagedEntityId(m)) : [];
        if (members.length < 2) continue;
        const name = typeof g.name === 'string' ? normalizeDeviceName(g.name) : null;
        groups[id] = { id, name: name ?? '', category: g.category as GroupCategory, members, roomId: g.roomId, origin: g.origin };
      }
    }
    return { version: 1, devices, order, groups };
  } catch {
    return cloneDeviceConfig(EMPTY_DEVICE_CONFIG);
  }
}

export function loadDeviceConfig(storage: DeviceStorage | undefined = browserStorage()): DeviceConfig {
  if (!storage) return cloneDeviceConfig(EMPTY_DEVICE_CONFIG);
  return parseDeviceConfig(storage.getItem(DEVICE_CONFIG_KEY));
}

export function saveDeviceConfig(config: DeviceConfig, storage: DeviceStorage | undefined = browserStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(DEVICE_CONFIG_KEY, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}

export function resetDeviceConfig(storage: DeviceStorage | undefined = browserStorage()): DeviceConfig {
  if (storage) {
    try { storage.removeItem(DEVICE_CONFIG_KEY); } catch { /* ignore */ }
  }
  return cloneDeviceConfig(EMPTY_DEVICE_CONFIG);
}

export function seedCatalog(rooms: readonly RoomSeed[]): EntityCatalogItem[] {
  return rooms.flatMap((room) => [
    ...room.lights.map((light) => ({
      entityId: light.entityId,
      domain: 'light' as const,
      name: light.name,
      area: room.id,
      capabilities: seedCapabilities(light),
    })),
    ...(room.cameraEntityId ? [{
      entityId: room.cameraEntityId,
      domain: 'camera' as const,
      name: 'Kamera',
      area: room.id,
      capabilities: {},
    }] : []),
  ]);
}

export function mergeCatalog(seed: readonly EntityCatalogItem[], discovered: readonly EntityCatalogItem[]): EntityCatalogItem[] {
  const map = new Map<string, EntityCatalogItem>();
  // Demo-Geräte NICHT hart einspeisen: sie kommen ausschließlich über
  // FakeBackend.subscribeCatalog (fake-only). Sonst leckten sie in den
  // echten HA-Katalog und „Anzeigen" erzeugte Kacheln für nicht existierende
  // Entities, die sich nicht schalten lassen.
  for (const item of [...seed, ...discovered]) {
    if (!isManagedEntityId(item.entityId)) continue;
    const prev = map.get(item.entityId);
    map.set(item.entityId, {
      ...prev,
      ...item,
      capabilities: { ...(prev?.capabilities ?? {}), ...(item.capabilities ?? {}) },
    });
  }
  return [...map.values()];
}

/** Ein Raum zur Laufzeit; `climateEntityId` nur, wenn ein hinzugefügtes Thermostat sein Klima ist. */
export type RuntimeRoom = Room & { climateEntityId?: string };

export function buildRuntimeRooms(
  rooms: readonly RoomSeed[],
  catalog: readonly EntityCatalogItem[],
  config: DeviceConfig,
): RuntimeRoom[] {
  const roomIds = new Set(rooms.map((r) => r.id));
  const seedByEntity = new Map<string, { roomId: string; light?: LightSeed }>();
  for (const room of rooms) for (const light of room.lights) seedByEntity.set(light.entityId, { roomId: room.id, light });
  for (const room of rooms) if (room.cameraEntityId) seedByEntity.set(room.cameraEntityId, { roomId: room.id });
  const catalogById = new Map(catalog.map((item) => [item.entityId, item]));

  const byRoom = new Map<string, ManagedDevice[]>();
  for (const room of rooms) byRoom.set(room.id, []);
  /* Ein Thermostat, das jemand einem Raum ohne Klima hinzufügt (oder das dem
     HA-Bereich folgt), ist dessen Klima — Kachel, Soll-Temperatur, zentrale
     Steuerung —, nicht eine weitere Gerätekachel. Vorher blieb es „nur eine
     Entität" (Postfach 2026-09-27); die iOS-App machte es schon so. */
  const climateByRoom = new Map<string, string>();
  const configuredClimate = new Set(rooms.filter((room) => room.climateEntityId).map((room) => room.id));

  for (const item of catalog) {
    const seed = seedByEntity.get(item.entityId);
    const override = config.devices[item.entityId];
    const seedVisible = !!seed;
    const visible = override?.visible ?? seedVisible;
    if (!visible) continue;
    const suggestedRoom = seed?.roomId ?? roomIdForArea(item.area, rooms) ?? rooms[0]?.id;
    const roomId = override?.roomId && roomIds.has(override.roomId) ? override.roomId : suggestedRoom;
    if (!roomId) continue;
    if (item.domain === 'climate' && !seed && !configuredClimate.has(roomId) && !climateByRoom.has(roomId)
      && !HEATING_PLANT_NAME.test(`${item.entityId} ${override?.name ?? item.name}`)) {
      climateByRoom.set(roomId, item.entityId);
      continue;
    }
    byRoom.get(roomId)?.push(toManagedDevice(item, seed?.light, override?.name, override?.showName, override?.countsAsLight, override?.coverTile));
  }

  for (const group of Object.values(config.groups ?? {})) {
    if (!roomIds.has(group.roomId)) continue;
    const members = group.members.map((id) => catalogById.get(id)).filter((item): item is EntityCatalogItem => !!item);
    if (members.length === 0) continue;
    byRoom.get(group.roomId)?.push(toGroupDevice(group, members));
  }

  return rooms.map((room) => {
    const devices = byRoom.get(room.id) ?? [];
    return {
      id: room.id,
      name: room.name,
      presence: room.presence,
      windowOpen: room.windowOpen,
      lights: uniqueDeviceIds(sortDevices(devices, config.order[room.id], catalogById)),
      ...(climateByRoom.has(room.id) ? { climateEntityId: climateByRoom.get(room.id) } : {}),
    };
  });
}

/* Die Kachel-Id lässt die Domain weg: `switch.flur` und `light.flur` (HA-Helfer
   „Schalter als Licht") oder `media_player.tv` und `remote.tv` bekommen beide
   `flur` bzw. `tv`. Im selben Raum scheiterte die Startseite dann an
   each_key_duplicate, und Detail und Schalten trafen das falsche Gerät. Das
   zweite Gerät trägt deshalb seine volle entity_id — die kennt keinen Punkt-
   losen Doppelgänger. */
function uniqueDeviceIds(devices: ManagedDevice[]): ManagedDevice[] {
  const seen = new Set<string>();
  return devices.map((device) => {
    const id = seen.has(device.id) ? device.entityId : device.id;
    seen.add(id);
    return id === device.id ? device : { ...device, id };
  });
}

/* ── Gruppen ── */
export function groupDomain(category: GroupCategory): ManagedDomain {
  return category;
}

/* Die Gruppe kann, was ALLE Mitglieder können: eine nicht dimmbare Lampe in
   der Gruppe nimmt der Gruppe die Helligkeit — sonst bekämen einige Lampen
   einen Befehl, den sie nicht verstehen. */
function toGroupDevice(group: DeviceGroup, members: readonly EntityCatalogItem[]): ManagedDevice {
  const caps = members.map((item) => item.capabilities ?? {});
  const mins = caps.map((c) => c.colorTempMin).filter((n): n is number => typeof n === 'number');
  const maxs = caps.map((c) => c.colorTempMax).filter((n): n is number => typeof n === 'number');
  const light = group.category === 'light';
  return {
    id: stableDeviceId(group.id),
    entityId: group.id,
    domain: groupDomain(group.category),
    category: group.category,
    name: group.name || members[0]?.name || '',
    dimmable: light && caps.every((c) => !!c.dimmable),
    colorTemp: light && caps.every((c) => !!c.colorTemp),
    color: light && caps.every((c) => !!c.color),
    colorTempMin: mins.length ? Math.max(...mins) : undefined,
    colorTempMax: maxs.length ? Math.min(...maxs) : undefined,
    icon: iconForDevice(group.id, group.category, undefined),
  };
}

export function newGroupId(existing: Readonly<Record<string, unknown>>): string {
  let n = 1;
  while (existing[`${GROUP_PREFIX}hauser_${n}`]) n++;
  return `${GROUP_PREFIX}hauser_${n}`;
}

/* Legt die Gruppe an und setzt sie an die Stelle des Ursprungsgeräts; das
   Ursprungsgerät verschwindet aus dem Raum. `currentOrder` ist die angezeigte
   Reihenfolge (siehe setRoomOrder). */
export function createGroup(config: DeviceConfig, group: DeviceGroup, currentOrder: readonly string[]): DeviceConfig {
  let next = cloneDeviceConfig(config);
  next.groups[group.id] = { ...group, members: [...group.members] };
  next = setDeviceVisibility(next, group.origin, false);
  const order = currentOrder.includes(group.origin)
    ? currentOrder.map((id) => (id === group.origin ? group.id : id))
    : [...currentOrder, group.id];
  return setRoomOrder(next, group.roomId, order);
}

export function updateGroup(config: DeviceConfig, id: string, patch: Partial<Pick<DeviceGroup, 'name' | 'members'>>): DeviceConfig {
  const next = cloneDeviceConfig(config);
  const group = next.groups[id];
  if (!group) return next;
  if (patch.name !== undefined) group.name = normalizeDeviceName(patch.name) ?? group.name;
  if (patch.members) group.members = [...patch.members];
  return next;
}

/* Auflösen: das Ursprungsgerät kommt an die Stelle der Gruppe zurück. */
export function dissolveGroup(config: DeviceConfig, id: string): DeviceConfig {
  let next = cloneDeviceConfig(config);
  const group = next.groups[id];
  if (!group) return next;
  delete next.groups[id];
  next = setDeviceVisibility(next, group.origin, true, group.roomId);
  const order = (next.order[group.roomId] ?? []).filter((eid) => eid !== group.origin);
  next.order[group.roomId] = order.includes(id) ? order.map((eid) => (eid === id ? group.origin : eid)) : [...order, group.origin];
  for (const [rid, ids] of Object.entries(next.order)) if (rid !== group.roomId) removeFromArray(ids, id);
  return next;
}

export function setDeviceVisibility(config: DeviceConfig, entityId: string, visible: boolean, roomId?: string): DeviceConfig {
  const next = cloneDeviceConfig(config);
  next.devices[entityId] = { ...(next.devices[entityId] ?? {}), visible };
  if (roomId) next.devices[entityId].roomId = roomId;
  if (!visible) {
    for (const ids of Object.values(next.order)) removeFromArray(ids, entityId);
  }
  return next;
}

export function setDeviceName(config: DeviceConfig, entityId: string, name: string | null): DeviceConfig {
  const next = cloneDeviceConfig(config);
  if (!isManagedEntityId(entityId)) return next;
  const normalized = normalizeDeviceName(name);
  const override = { ...(next.devices[entityId] ?? {}) };
  if (normalized) override.name = normalized;
  else delete override.name;
  if (Object.keys(override).length) next.devices[entityId] = override;
  else delete next.devices[entityId];
  return next;
}

/* Sensor-Kachel: nur mit `true` wird der Name gezeigt; `false` löscht den
   Eintrag wieder, damit die Vorgabe (nur Wert) keinen Speicherplatz kostet. */
export function setDeviceNameVisibility(config: DeviceConfig, entityId: string, showName: boolean): DeviceConfig {
  const next = cloneDeviceConfig(config);
  if (!isManagedEntityId(entityId)) return next;
  const override = { ...(next.devices[entityId] ?? {}) };
  if (showName) override.showName = true;
  else delete override.showName;
  if (Object.keys(override).length) next.devices[entityId] = override;
  else delete next.devices[entityId];
  return next;
}

export function setDeviceCountsAsLight(config: DeviceConfig, entityId: string, counts: boolean): DeviceConfig {
  const next = cloneDeviceConfig(config);
  if (isManagedEntityId(entityId)) next.devices[entityId] = { ...(next.devices[entityId] ?? {}), countsAsLight: counts };
  return next;
}

/* Rollo-Kachel (Owner 2026-10-19): drei Ansichten, der Knopf im Detail
   schaltet reihum. Groß mit Tasten ist der Standard und wird nicht
   gespeichert. */
export type CoverTileMode = 'plain' | 'large' | 'compact';
export type StoredCoverTileMode = Exclude<CoverTileMode, 'large'>;
export const COVER_TILE_MODES: readonly CoverTileMode[] = ['plain', 'large', 'compact'];

export function nextCoverTileMode(mode: CoverTileMode | undefined): CoverTileMode {
  const index = COVER_TILE_MODES.indexOf(mode ?? 'large');
  return COVER_TILE_MODES[(index + 1) % COVER_TILE_MODES.length];
}

export function setDeviceCoverTile(config: DeviceConfig, entityId: string, mode: CoverTileMode): DeviceConfig {
  const next = cloneDeviceConfig(config);
  if (!isManagedEntityId(entityId)) return next;
  const override = { ...(next.devices[entityId] ?? {}) };
  if (mode === 'large') delete override.coverTile;
  else override.coverTile = mode;
  next.devices[entityId] = override;
  return next;
}

export function assignDeviceRoom(config: DeviceConfig, entityId: string, roomId: string): DeviceConfig {
  const next = cloneDeviceConfig(config);
  next.devices[entityId] = { ...(next.devices[entityId] ?? {}), visible: true, roomId };
  for (const [rid, ids] of Object.entries(next.order)) {
    if (rid !== roomId) removeFromArray(ids, entityId);
  }
  if (!next.order[roomId]) next.order[roomId] = [];
  if (!next.order[roomId].includes(entityId)) next.order[roomId].push(entityId);
  return next;
}

/* Ersetzt die Order eines Raums komplett durch die angezeigte Reihenfolge.
   Nötig, weil config.order oft nur ein Teil-Ranking ist (Seed-Geräte ohne
   Override fehlen darin) — punktuelle Moves auf einem Teil-Ranking würden
   das Gerät sonst an den Anfang/das Ende springen lassen statt eine Position. */
export function setRoomOrder(config: DeviceConfig, roomId: string, entityIds: readonly string[]): DeviceConfig {
  const next = cloneDeviceConfig(config);
  next.order[roomId] = entityIds.filter(isOrderableEntityId);
  return next;
}

export function reorderDevice(config: DeviceConfig, roomId: string, entityId: string, beforeEntityId: string | null): DeviceConfig {
  const next = cloneDeviceConfig(config);
  const ids = [...(next.order[roomId] ?? [])];
  removeFromArray(ids, entityId);
  if (beforeEntityId && ids.includes(beforeEntityId)) ids.splice(ids.indexOf(beforeEntityId), 0, entityId);
  else ids.push(entityId);
  next.order[roomId] = ids;
  return next;
}

export function isManagedEntityId(entityId: string): boolean {
  return domainOf(entityId) !== null;
}

export function domainOf(entityId: string): ManagedDomain | null {
  const dot = entityId.indexOf('.');
  if (dot <= 0) return null;
  const domain = entityId.slice(0, dot);
  return (MANAGED_DOMAINS as readonly string[]).includes(domain) ? (domain as ManagedDomain) : null;
}

function toManagedDevice(item: EntityCatalogItem, seed?: LightSeed, nameOverride?: string, showName?: boolean, counts = seed?.countsAsLight, coverTile?: StoredCoverTileMode): ManagedDevice {
  const domain = item.domain;
  const category = categoryOf(domain);
  const capabilities = item.capabilities ?? {};
  return {
    id: stableDeviceId(item.entityId),
    entityId: item.entityId,
    domain,
    category,
    name: nameOverride ?? item.name,
    dimmable: domain === 'light' ? (capabilities.dimmable ?? seed?.dimmable ?? false) : false,
    colorTemp: domain === 'light' ? (capabilities.colorTemp ?? seed?.colorTemp) : false,
    color: domain === 'light' ? (capabilities.color ?? seed?.color) : false,
    colorTempMin: capabilities.colorTempMin,
    colorTempMax: capabilities.colorTempMax,
    unit: item.unit,
    deviceClass: item.deviceClass,
    icon: iconForDevice(item.entityId, category, seed?.icon ?? (category === 'info' ? sensorIconFor(item) : undefined)),
    ...(showName ? { showName: true } : {}),
    ...(counts === undefined ? {} : { countsAsLight: counts }),
    ...(coverTile ? { coverTile } : {}),
  };
}

function seedCapabilities(light: LightSeed): EntityCatalogItem['capabilities'] {
  return {
    dimmable: light.dimmable,
    colorTemp: !!light.colorTemp,
    color: !!light.color,
  };
}

function sortDevices(devices: ManagedDevice[], order: readonly string[] | undefined, catalogById: Map<string, EntityCatalogItem>): ManagedDevice[] {
  void catalogById;
  const rank = new Map((order ?? []).map((id, i) => [id, i]));
  return devices.map((device, index) => ({ device, index })).sort((a, b) => {
    const ar = rank.get(a.device.entityId);
    const br = rank.get(b.device.entityId);
    if (ar !== undefined || br !== undefined) return (ar ?? 9999) - (br ?? 9999) || a.index - b.index;
    return a.index - b.index;
  }).map((entry) => entry.device);
}

/** Kachel-Id (Room.lights[].id) zu einer entity_id — auch für Gruppen. */
export function deviceIdOf(entityId: string): string {
  return stableDeviceId(entityId);
}

function stableDeviceId(entityId: string): string {
  return entityId.replace(/^[^.]+\./, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
}

/* Raum zu einem HA-Bereich. Die Einrichtung nennt den Raum wie den Bereich
   und bildet die Id per NFKD („Küche" → `kuche`), ältere Stände schrieben
   `kueche` — der Name trägt deshalb zuerst, die Id-Formen danach (R43). */
export function roomIdForArea(area: string | null | undefined, rooms: readonly { id: string; name: string }[]): string | null {
  if (!area) return null;
  const wanted = area.trim().toLowerCase();
  if (!wanted) return null;
  const byName = rooms.find((room) => room.name.trim().toLowerCase() === wanted);
  if (byName) return byName.id;
  const ids = new Set(rooms.map((room) => room.id));
  const nfkd = area.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (nfkd && ids.has(nfkd)) return nfkd;
  const transliterated = wanted.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss') // i18n-ignore: Transliteration, keine Anzeige
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (transliterated && ids.has(transliterated)) return transliterated;
  return normalizeRoomId(area, ids);
}

function normalizeRoomId(area: string | null | undefined, roomIds: Set<string>): string | null {
  if (!area) return null;
  const normalized = area.toLowerCase().replace('ü', 'ue').replace(/[^a-z0-9_-]+/g, '_'); // i18n-ignore: Transliteration, keine Anzeige
  if (roomIds.has(normalized)) return normalized;
  return [...roomIds].find((id) => id === area || id.toLowerCase() === area.toLowerCase()) ?? null;
}

function normalizeDeviceName(name: string | null): string | null {
  if (name === null) return null;
  const normalized = name.trim().replace(/\s+/g, ' ').slice(0, 80).trim();
  return normalized || null;
}

function removeFromArray(values: string[], value: string): void {
  const idx = values.indexOf(value);
  if (idx >= 0) values.splice(idx, 1);
}

function browserStorage(): DeviceStorage | undefined {
  try { if (typeof localStorage === 'undefined') return undefined; } catch { return undefined; }
  const candidate = sharedStorage as Partial<DeviceStorage>;
  if (typeof candidate.getItem !== 'function' || typeof candidate.setItem !== 'function' || typeof candidate.removeItem !== 'function') {
    return undefined;
  }
  return candidate as DeviceStorage;
}
