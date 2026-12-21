/* ============================================
   Demo-Modus — statischer Build ohne Companion-Server (docs/12).

   Der Build mit `VITE_DEMO=1` läuft gegen den FakeBackend und wird als
   statische Seite ausgeliefert. Damit fehlen die Endpunkte aus `server.mjs`.
   Statt jedes State-Modul um einen Demo-Zweig zu erweitern, wird `fetch`
   einmalig um die `/api/*`-Pfade herum abgefangen: die Aufrufer bleiben
   unverändert, und der Produktionspfad ist nicht betroffen — bei `VITE_DEMO`
   ungleich `1` wird hier nichts installiert.

   Die Ablage (Paperless) ist bewusst NICHT Teil der Demo: ein
   PIN-geschützter Dokumentenzugriff gehört nicht in eine öffentliche
   Vorführung, auch nicht mit erfundenen Inhalten.
   ============================================ */

import { m } from '../../paraglide/messages.js';
import {
  applyDemoDefaultLocale, demoLabel, demoListItems, demoListTitle, demoStores, type DemoMessage,
} from './demo-locale.ts';
import { applyDemoNames, demoClimateSeed, DEMO_ROOM_NAMES, DEMO_ENTITY_NAMES, DEMO_LOAD_NAMES } from './demo-names.ts';
import { DEMO_COVERS, DEMO_MOTORS } from './demo-covers.ts';
import demoHouseholdConfig from '../../../config/households/current-v1.json';
import { HOUSEHOLD_SCHEMA_VERSION } from '../config/household-config-schema.ts';
import { IS_DEMO, RECORDING_DEMO, demoSeeds } from './recording-mode.ts';
import { RECORDING_PEOPLE, RECORDING_HOME, recordingCommute } from './recording-data.ts';

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

const nowIso = () => new Date().toISOString();

const demoShoppingConfig = () => ({
  version: 1,
  stores: demoStores.map(store => ({
    id: store.id, label: store.label(), categories: [], entityId: 'todo.' + store.id,
  })),
});

export function translateDemoStores(stores: { id: string; label: string }[]): void {
  for (const store of stores) {
    const sample = demoStores.find(item => item.id === store.id);
    if (sample) store.label = demoLabel(store.label, sample.label, sample.previous);
  }
}

export const DEMO_REMINDER_PERSONS = RECORDING_DEMO ? RECORDING_PEOPLE : [
  { id: 'mia', label: 'Mia', color: 'gruen' },
  { id: 'leo', label: 'Leo', color: 'gelb' },
  { id: 'beide', label: null, color: 'gelbgruen' },
];

/* Klima, Temperatur und Kamera heißen in jedem Raum gleich — über die Rolle
   statt über je eine Entity-ID. */
const DEMO_ROLE_NAMES: Readonly<Record<string, () => string>> = {
  climate: m.demo_device_climate,
  temperature: m.demo_device_temperature,
  camera: m.demo_device_camera,
};

function publicDemoHouseholdConfig() {
  return {
    ...demoHouseholdConfig,
    rooms: demoHouseholdConfig.rooms.map((room) => ({
      ...room,
      name: DEMO_ROOM_NAMES[room.id]?.() ?? room.name,
      visibleEntities: [
        ...room.visibleEntities,
        ...(room.id === 'kinderzimmer' ? [
          { id: 'nachtlicht', name: m.demo_device_nachtlicht(), entityId: 'light.demo_nachtlicht_kinderzimmer', role: 'light' },
          { id: 'deckenlampe', name: m.demo_device_deckenlampe(), entityId: 'light.demo_deckenlampe_kinderzimmer', role: 'light' },
        ] : []),
        ...(room.id === 'flur' ? [
          { id: 'flurlicht', name: m.demo_device_deckenlampe(), entityId: 'light.flur_deckenlicht', role: 'light' },
          { id: 'spiegel-led', name: m.demo_mirror_led(), entityId: 'light.demo_spiegel_led', role: 'light' },
          { id: 'kommode', name: m.demo_table_lamp(), entityId: 'light.demo_flurlampe', role: 'light' },
        ] : []),
      ].map((entity) => ({
        ...entity,
        name: (DEMO_ENTITY_NAMES[entity.entityId] ?? DEMO_ROLE_NAMES[entity.role])?.() ?? entity.name,
      })),
    })),
    mediaTargets: demoHouseholdConfig.mediaTargets.map(target => ({
      ...target, name: DEMO_ROOM_NAMES[target.roomId]?.() ?? target.name,
    })),
    navigation: demoHouseholdConfig.navigation.filter((item) => item.target.id !== 'songs'),
    enabledModules: demoHouseholdConfig.enabledModules.filter((id) => id !== 'songs'),
    /* Die Demo hat Sonne auf dem Dach. Der Haushalt, aus dem sie stammt, hat
       keinen Erzeugungszähler; die Demo zeigt trotzdem alle drei Zettel im
       Bild — Sonne, Haus und Netz — und eine Tageskurve mit Glocke und
       Plateau (FakeBackend.getStatistics). Die Werte tragen ihre Erfindung
       im Namen; die Demo ist ohnehin simuliert. */
    energy: demoHouseholdConfig.energy ? {
      ...demoHouseholdConfig.energy,
      sensors: {
        ...demoHouseholdConfig.energy.sensors,
        consumptionPower: demoHouseholdConfig.energy.sensors.consumptionPower.map(load => ({
          ...load,
          name: DEMO_LOAD_NAMES[load.id]?.() ?? load.name,
          ...(load.group && { group: m.demo_load_switches() }),
        })),
        productionPower: DEMO_PV_POWER_ENTITY,
        batteryLevel: DEMO_BATTERY_LEVEL_ENTITY,
        batteryPower: DEMO_BATTERY_POWER_ENTITY,
      },
      kpis: {
        ...demoHouseholdConfig.energy.kpis,
        producedToday: DEMO_PRODUCED_TODAY_ENTITY,
        fedInToday: DEMO_FED_IN_TODAY_ENTITY,
        drawnToday: DEMO_DRAWN_TODAY_ENTITY,
      },
    } : demoHouseholdConfig.energy,
  };
}

const DEMO_PV_POWER_ENTITY = 'sensor.demo_pv_power';
const DEMO_PRODUCED_TODAY_ENTITY = 'sensor.demo_pv_heute';
const DEMO_FED_IN_TODAY_ENTITY = 'sensor.demo_einspeisung_heute';
const DEMO_DRAWN_TODAY_ENTITY = 'sensor.demo_netzbezug_heute';
const DEMO_BATTERY_LEVEL_ENTITY = 'sensor.demo_akku_ladestand';
const DEMO_BATTERY_POWER_ENTITY = 'sensor.demo_akku_leistung';

/* Das Personen-Präfix ist Zuordnung, kein Text: es steuert Sektion und
   Post-it-Farbe und wird vor der Anzeige entfernt (reminders.ts). Deshalb
   steht es hier und nicht im Katalog. */
function reminderTitle(person: string, title: DemoMessage): DemoMessage {
  return (_, options) => `${person} - ${title({}, options)}`;
}

const reminderTitles: Record<string, DemoMessage> = {
  'demo-1': reminderTitle('Mia', m.demo_todo_bike_light),
  'demo-2': reminderTitle('Leo', m.demo_todo_filter),
  'demo-3': reminderTitle('Beide', m.demo_todo_garage),
  'demo-4': reminderTitle('Mia', m.demo_todo_plants),
  'demo-5': reminderTitle('Leo', m.demo_todo_window),
  'demo-6': reminderTitle('Beide', m.demo_todo_cellar),
  ...(RECORDING_DEMO && {
    'demo-7': reminderTitle('Emma', m.demo_todo_plants),
    'demo-8': reminderTitle('Emma', m.demo_todo_bike_light),
  }),
};

function demoReminder(id: string, title: string, due: string | null = null) {
  return {
    id, title, completed: id === 'demo-6', due, description: null, priority: null,
    created: nowIso(), edited: nowIso(), source: 'hmi',
  };
}

let sessionReminders: ReturnType<typeof demoReminder>[] | undefined;
const editedTitles = new Set<string>();
let nextReminder = 0;

/** Only the sample text can change. IDs, people, due dates and history survive a switch. */
export function translateDemoReminderTitles<T extends { id: string; title: string }>(items: readonly T[]): T[] {
  return items.map(item => {
    const id = item.id.replace(/^hmi:family-reminders:/, '');
    const [source, uid] = id.split(':');
    if (uid) return { ...item, title: demoListTitle(source, { id: uid, title: item.title }) };
    if (editedTitles.has(id)) return item;
    return { ...item, title: demoLabel(item.title, reminderTitles[id]) };
  });
}

function demoReminders(path: string, method: string, body?: string): Response {
  sessionReminders ??= Object.entries(reminderTitles).map(([id, message]) => demoReminder(id, message()));
  if (method === 'GET') return json({ version: 1, updatedAt: nowIso(), items: translateDemoReminderTitles(sessionReminders) });
  const [, id, action] = path.slice('/api/reminders'.length).split('/');
  const item = sessionReminders.find(entry => entry.id === id);
  const input = body ? JSON.parse(body) : {};
  if (method === 'POST' && !id && typeof input.title === 'string') {
    const label = input.label ?? input.who;
    const title = input.title.startsWith(label + ' - ') ? input.title : `${label} - ${input.title}`;
    sessionReminders.push(demoReminder(`own-${++nextReminder}`, title, input.due ?? null));
  } else if (item && method === 'DELETE') {
    sessionReminders = sessionReminders.filter(entry => entry !== item);
  } else if (item && method === 'POST' && action === 'complete') {
    item.completed = true;
    item.edited = nowIso();
  } else if (item && method === 'PATCH' && typeof input.title === 'string') {
    item.title = input.title;
    item.due = input.due ?? null;
    item.edited = nowIso();
    editedTitles.add(id);
  }
  return json({ ok: true });
}

export function demoTodoSeed(): [string, { id: string; title: string; due: null; completed: boolean; description: null }[]][] {
  if (!IS_DEMO) return [];
  return demoStores.map(store => {
    const entityId = 'todo.' + store.id;
    return [entityId, Object.entries(demoListItems[entityId]).map(([id, message]) => ({
      id, title: message(), due: null, completed: id === 'demo-a3', description: null,
    }))];
  });
}

/* Der Songs-Screen erzeugt Musik über einen lokalen Generator-Dienst. In der
   Demo bleibt die Bibliothek leer — der Screen zeigt dann seinen eigenen
   Leerzustand, was ehrlicher ist als vorgetäuschte Wiedergabe. */
const demoSongs = () => ({ songs: [] });

export function demoResponse(path: string, method: string, body?: string): Response | null {
  if (path === '/api/weather') {
    const now = new Date();
    const offset = -now.getTimezoneOffset() * 60;
    const local = (hours: number) => new Date(now.getTime() + (hours * 3600 + offset) * 1000).toISOString();
    const temperatures = [17, 18, 18, 19, 19, 18, 17, 16, 15, 15, 14, 14, 13];
    return json({
      source: 'Demo', utc_offset_seconds: offset,
      current: { temperature_2m: 18, weather_code: 1, wind_speed_10m: 8, precipitation: 0, relative_humidity_2m: 62 },
      hourly: { time: temperatures.map((_, i) => local(i - 1).slice(0, 13) + ':00'),
        temperature_2m: temperatures, weather_code: temperatures.map(() => 1) },
      daily: { time: Array.from({ length: 7 }, (_, i) => local(24 * i).slice(0, 10)),
        weather_code: [1, 2, 61, 2, 0, 1, 2], temperature_2m_max: [19, 20, 17, 18, 21, 22, 20],
        temperature_2m_min: [10, 12, 11, 9, 10, 13, 12] },
    });
  }
  if (path === '/api/commute' || path === '/api/admin/commute/preview') return json(recordingCommute(demoSeeds.clock?.()));
  if (path === '/api/admin/commute') {
    const status = recordingCommute();
    return json({ config: status.config, routes: [{ id: status.config.entryId, name: status.route!.name }], home: RECORDING_HOME });
  }
  if (path === '/api/admin/commute/route') {
    const status = recordingCommute();
    return json({ ...status.config.places, name: status.route!.name });
  }
  if (path === '/api/hotel-mode/status') return json({ enabled: false });
  if (path === '/api/health') {
    return method === 'GET'
      ? json({ ok: true, status: 'ready', schemaVersion: HOUSEHOLD_SCHEMA_VERSION }, 200, { 'cache-control': 'no-store' })
      : json({ code: 'METHOD_NOT_ALLOWED' }, 405, { allow: 'GET', 'cache-control': 'no-store' });
  }
  if (path === '/api/household-config-mode') {
    return method === 'GET'
      ? json({ mode: 'active' }, 200, { 'x-hmi-household-config-mode': 'active', 'cache-control': 'no-store' })
      : json({ code: 'METHOD_NOT_ALLOWED' }, 405, { 'x-hmi-household-config-mode': 'active', 'cache-control': 'no-store' });
  }
  /* Betriebsart: im Add-on entfaellt die Zugangsdatenfrage. Genau diesen Weg
     zeigt die Demo, weil ihn die meisten Nutzer gehen werden. */
  if (path === '/api/ha/connection') {
    return json({
      ok: true, mode: 'supervisor', credentialsRequired: false,
      available: true, gatewayPath: '/api/websocket',
    }, 200, { 'cache-control': 'no-store' });
  }
  if (path === '/api/setup/discovery') {
    return json(demoDiscoverySnapshot(), 200, { 'cache-control': 'no-store' });
  }
  /* Der Abschluss bestaetigt, schreibt aber nichts: die Demo hat keinen
     Server, und ein vorgetaeuschter Erfolg mit echtem Schreibversuch waere
     schlimmer als gar keiner. */
  if (path === '/api/setup/activate') {
    return method === 'POST'
      ? json({ ok: true }, 200, { 'cache-control': 'no-store' })
      : json({ code: 'METHOD_NOT_ALLOWED' }, 405, { allow: 'POST', 'cache-control': 'no-store' });
  }
  /* Ortssuche mit festen Treffern: die Demo hat keinen Server und darf
     Nominatim nicht belasten. Gezeigt wird, wie die Auswahl sich anfuehlt. */
  if (path === '/api/admin/ambient-map/search') {
    return json({
      results: [
        { label: `Dortmund, ${m.demo_location_nrw()}`, latitude: 51.5142, longitude: 7.4653 },
        { label: m.demo_location_marseille(), latitude: 43.2965, longitude: 5.3698 },
        { label: `${m.demo_location_cologne()}, ${m.demo_location_nrw()}`, latitude: 50.9375, longitude: 6.9603 },
      ],
    }, 200, { 'cache-control': 'no-store' });
  }
  if (path === '/api/admin/ambient-map/location' || path === '/api/admin/ambient-map/regenerate') {
    return method === 'POST'
      ? json({ state: 'queued' }, 202, { 'cache-control': 'no-store' })
      : json({ code: 'METHOD_NOT_ALLOWED' }, 405, { allow: 'POST', 'cache-control': 'no-store' });
  }
  /* Der Stadtplan der Demo ist Köln (Owner-Wunsch 2026-09-14): dieselbe
     Karte, die auch die Website im Standby zeigt — 5 km um den Dom, aus
     OpenStreetMap-Daten mit derselben Maschine gezeichnet wie im Haus. */
  if (path === '/api/ambient-map' || path === '/api/admin/ambient-map') {
    return json({
      version: 1, state: 'ready', radiusMetres: 5000,
      asset: {
        /* Unter ihrem echten Inhalts-Hash, damit sie die Allowlist des
           Clients passiert. Ein Fantasiepfad wuerde stillschweigend
           verworfen und der Standby bliebe ohne Karte. */
        url: '/assets/ambient-maps/e4b655e9dcae7ceae387d4dcb36c03eda6f6bc5afc3b4a487bbb79780aac0614.svg',
        etag: '"e4b655e9dcae7ceae387d4dcb36c03eda6f6bc5afc3b4a487bbb79780aac0614"',
        byteLength: 606883,
      },
      ...(path === '/api/admin/ambient-map' ? { source: 'home_assistant' } : {}),
    }, 200, { 'cache-control': 'no-store' });
  }

  if (path === '/api/household-config') {
    return method === 'GET'
      ? json(publicDemoHouseholdConfig(), 200, { 'x-hmi-household-config-mode': 'active', 'cache-control': 'no-store' })
      : json({ code: 'METHOD_NOT_ALLOWED' }, 405, { 'x-hmi-household-config-mode': 'active', 'cache-control': 'no-store' });
  }
  /* Die Ambient-Texte entstehen normalerweise über einen lokalen LLM-Dienst.
     In der Demo gibt es den nicht — hier wird bewusst der vorhandene
     Fallback-Pfad ausgelöst statt eine LLM-Antwort vorzutäuschen. Ohne diese
     Abkürzung liefe der Aufruf in wiederholte 404er. */
  if (path.startsWith('/ambient-llm')) {
    return json({ error: m.demo_no_llm() }, 503);
  }
  if (path.startsWith('/api/ablage')) {
    return json({ error: m.demo_no_files() }, 403);
  }
  if (path.startsWith('/api/config')) {
    return method === 'GET'
      ? json({ values: {
          'hmi:backend': 'fake',
          'hmi:shopping-config:v1': JSON.stringify(demoShoppingConfig()),
          'hmi:reminder-persons:v1': JSON.stringify(DEMO_REMINDER_PERSONS),
          ...(!RECORDING_DEMO && { 'hmi:calendar-selected': JSON.stringify(['calendar.familie']) }),
        } })
      : json({ ok: true });
  }
  if (path.startsWith('/api/reminders')) return demoReminders(path, method, body);
  if (path.startsWith('/api/songs')) {
    return method === 'GET' ? json(demoSongs()) : json({ ok: true });
  }
  return null;
}

/* Deep-Link in einen Screen: `#library`, `#energy`, … Erlaubt es, aus der
   Landing Page gezielt in einen Screen zu verlinken, statt Besucher selbst
   suchen zu lassen. Nur in der Demo — die Kiosk-App kennt keine URL-Navigation. */
const DEEP_LINK_SCREENS = new Set([
  'home', 'energy', 'calendar', 'notes', 'media', 'library', 'system',
]);

/* Startwerte für die Energie-Sensoren. Ohne sie zeigt der Energie-Screen in der
   Demo überall „—", obwohl die erfasste Last eine Kernfunktion ist. Erzeugung
   und Netzbezug bleiben bewusst leer: die Referenzinstallation hat weder PV noch
   Netzzähler, und genau dieser Leerzustand ist dokumentiertes Verhalten. */
const DEMO_LOAD_WATTS: Readonly<Record<string, number>> = {
  'sensor.strom_leiste_kanal_1_power': 34,
  'sensor.strom_leiste_kanal_2_power': 12,
  'sensor.waschmaschine_strom_power': 412,
  'sensor.strom_schreibtisch_links_power': 87,
  'sensor.strom_bad_klein_power': 3,
  'sensor.strom_schlafzimmer_tuer_power': 6,
  'sensor.strom_wohnzimmer_regal_power': 19,
  'sensor.strom_couch_lang_power': 41,
  'sensor.strom_glastuer_power': 8,
  'sensor.strom_spuele_power': 15,
  'sensor.strom_kinderzimmer_tuer_power': 5,
  'sensor.strom_zigbee_steckdose_power': 63,
  'sensor.strom_trockner_power': 268,
  'sensor.strom_kaffeemaschine_power': 2,
  'sensor.strom_server_power': 24,
};

/* Derselbe Sonnentag wie in FakeBackend.getStatistics: Glocke für das Dach,
   Plateau mit Abendspitze für die Last. Die Zähler des Tages sind das
   Integral bis jetzt, damit „heute erzeugt" abends nicht null ist und
   morgens nicht schon den ganzen Tag trägt. */
export function demoSolarDay(hour: number): { pvWatts: number; loadWatts: number } {
  const sun = Math.max(0, Math.sin(((hour - 6) / 13) * Math.PI));
  return {
    pvWatts: 4200 * sun,
    loadWatts: 320 + 900 * Math.max(0, Math.sin(((hour - 5) / 16) * Math.PI)) + (hour > 18 && hour < 23 ? 700 : 0),
  };
}

export function demoEnergyToday(now: Date): { pvWatts: number; producedKwh: number; consumedKwh: number; fedInKwh: number; drawnKwh: number } {
  const hourNow = now.getHours() + now.getMinutes() / 60;
  let produced = 0;
  let consumed = 0;
  let fedIn = 0;
  let drawn = 0;
  const step = 5 / 60;
  for (let hour = 0; hour < hourNow; hour += step) {
    const { pvWatts, loadWatts } = demoSolarDay(hour);
    produced += pvWatts * step;
    consumed += loadWatts * step;
    fedIn += Math.max(0, pvWatts - loadWatts) * step;
    drawn += Math.max(0, loadWatts - pvWatts) * step;
  }
  const kwh = (wh: number) => Math.round(wh / 100) / 10;
  return {
    pvWatts: Math.round(demoSolarDay(hourNow).pvWatts),
    producedKwh: kwh(produced),
    consumedKwh: kwh(consumed),
    fedInKwh: kwh(fedIn),
    drawnKwh: kwh(drawn),
  };
}

/* Der Hausakku der Demo (20 kWh): tagsüber nimmt er den Überschuss bis 1,5 kW auf,
   abends deckt er die Last, bis er bei 15 % stehen bleibt. Leistung wie im
   HA-Energie-Dashboard: positiv entlädt, negativ lädt. */
export function demoBattery(now: Date, loadNowWatts: number): { level: number; watts: number } {
  const hourNow = now.getHours() + now.getMinutes() / 60;
  const capacityWh = 20000;
  let stored = 0.1 * capacityWh;
  let watts = 0;
  const step = 5 / 60;
  for (let hour = 0; hour <= hourNow; hour += step) {
    const { pvWatts, loadWatts } = demoSolarDay(hour);
    const surplus = pvWatts - loadWatts;
    watts = surplus > 0
      ? -Math.min(1500, surplus, (capacityWh - stored) / step)
      : Math.min(-surplus, 2500, Math.max(0, stored - 0.15 * capacityWh) / step);
    stored -= watts * step;
  }
  /* Jetzt folgt der Akku der Last, die die Demo zeigt — sonst lüde er
     sichtbar aus dem Netz. */
  const { pvWatts } = demoSolarDay(hourNow);
  const surplus = pvWatts - loadNowWatts;
  watts = surplus > 0
    ? -Math.min(1500, surplus, capacityWh - stored)
    : Math.min(-surplus, 2500, Math.max(0, stored - 0.15 * capacityWh));
  return { level: Math.round((stored / capacityWh) * 100), watts: Math.round(watts) };
}

export function demoEnergySeed(now = new Date()): [string, unknown][] {
  if (!IS_DEMO) return [];
  const entries: [string, unknown][] = Object.entries(DEMO_LOAD_WATTS)
    .map(([id, value]) => [id, { value, unit: 'W' }]);
  const today = demoEnergyToday(now);
  entries.push([DEMO_PV_POWER_ENTITY, { value: today.pvWatts, unit: 'W' }]);
  entries.push(['sensor.hmi_erfasste_last_taeglich', { value: today.consumedKwh, unit: 'kWh' }]);
  entries.push([DEMO_PRODUCED_TODAY_ENTITY, { value: today.producedKwh, unit: 'kWh' }]);
  entries.push([DEMO_FED_IN_TODAY_ENTITY, { value: today.fedInKwh, unit: 'kWh' }]);
  entries.push([DEMO_DRAWN_TODAY_ENTITY, { value: today.drawnKwh, unit: 'kWh' }]);
  const battery = demoBattery(now, Object.values(DEMO_LOAD_WATTS).reduce((sum, watts) => sum + watts, 0));
  entries.push([DEMO_BATTERY_LEVEL_ENTITY, { value: battery.level, unit: '%' }]);
  entries.push([DEMO_BATTERY_POWER_ENTITY, { value: battery.watts, unit: 'W' }]);
  return entries;
}

/* Wird vor dem Mount ausgeführt, deshalb wird der Startscreen direkt gesetzt
   statt über showScreen() — ein Übergang beim allerersten Rendern wäre falsch. */
export function applyDemoDeepLink(setScreen: (screen: string) => void): void {
  if (!IS_DEMO || typeof location === 'undefined') return;
  const target = location.hash.replace(/^#/, '').trim().toLowerCase();
  if (DEEP_LINK_SCREENS.has(target)) setScreen(target);
}

/** Installiert den Demo-Shim. No-op außerhalb des Demo-Builds. */

/* ── Einrichtungsassistent in der Demo ──
   Der Assistent ist die erste Minute, die ein Nutzer mit Hauser verbringt —
   und bisher liess er sich nirgends ansehen, ohne eine echte Anlage
   umzukonfigurieren. Hier antwortet die Demo auf genau die Aufrufe des
   Assistenten, sodass der Weg vollstaendig begehbar ist, ohne dass ein Byte
   den Browser verlaesst.

   Die Momentaufnahme wird NICHT erfunden, sondern aus derselben
   Haushaltskonfiguration abgeleitet, die die Demo ohnehin zeigt: jeder Raum
   wird ein Bereich, jede sichtbare Entitaet ein Registrierungseintrag samt
   Zustand. Der Scan findet damit genau das wieder, was die Demo danach
   darstellt — kein Auseinanderlaufen zwischen Versprechen und Ergebnis.

   Bewusst `supervisor`: so sehen Nutzer des Home-Assistant-Add-ons den
   Assistenten, also ohne Zugangsdatenfrage. */
function demoDiscoverySnapshot() {
  const config = publicDemoHouseholdConfig();
  const areas = config.rooms.map((room) => ({ area_id: room.id, name: room.name }));
  const entities: Array<Record<string, unknown>> = [];
  const states: Array<Record<string, unknown>> = [];
  for (const room of config.rooms) {
    for (const entity of room.visibleEntities) {
      entities.push({
        entity_id: entity.entityId,
        area_id: room.id,
        device_id: null,
        original_name: entity.name,
        disabled_by: null,
        hidden_by: null,
      });
      states.push({ entity_id: entity.entityId, attributes: { friendly_name: entity.name } });
    }
  }
  return { areas, devices: [], entities, states };
}

/* Der Deckenventilator der Demo. Die Haushaltskonfiguration kennt nur Lampen,
   Schalter und Sauger als Kacheln; alles andere kommt über die Gerätesichtbarkeit
   ins Zimmer, die sonst jemand im Gerätemanager setzt. Die Demo belegt sie
   einmal vor, damit der Ventilator aus dem Fake-Katalog im Schlafzimmer hängt
   und seine Steuerung (Stufe, Modus, Schwenken, Drehrichtung) zu sehen ist.
   Wer in der Demo selbst Geräte umsortiert, behält seinen Stand: vorbelegt
   wird nur, solange noch nichts gespeichert ist. */
const DEMO_FAN_ENTITY = 'fan.demo_ventilator_wohnzimmer';
/* Nur das klassische Bild hat eine manuelle Fensterzone. Die dynamische
   Szene liefert die Konturen der drei Scheiben selbst. */
const DEMO_COVER_ENTITY = DEMO_COVERS.left.entityId;
/* Der Schlüssel aus state/device-config.ts, hier als Text: ein Import zöge den
   Gerätemanager samt Katalog in den Startpfad, den der Cutover-Test klein
   hält. Der Test in demo-mode.test.ts hält beide Fassungen zusammen. */
export const DEMO_DEVICE_CONFIG_KEY = 'hmi:device-config:v1';
/* Die Lampen der Demo sitzen auf den gezeichneten Lampen ihrer Raumbilder
   (Owner 2026-10-24): Eine ausgeschaltete Lampe liegt blass im Bild, ein Tipp
   auf sie bringt Licht und Farbe zurück. Koordinaten relativ zum Bild, Zonen
   wie im Editor „Geräte zuweisen“; das Rollo folgt dem linken hohen Fenster.
   Auch hier als Text, damit der Startpfad klein bleibt (Test hält es zusammen). */
export const DEMO_LIGHT_PLACEMENT_KEY = 'hmi:immersion-light:v1';
const DEMO_LIGHT_PLACEMENTS = {
  wohnzimmer: {
    'light.wohnzimmer_kugellampen': { x: 0.457, y: 0.2033, radius: 0.0192, ry: 0.020 },
    'light.wohnzimmer_esstisch': { x: 0.891, y: 0.148, radius: 0.0535, ry: 0.010, rotation: -6 },
    'light.wohnzimmer_fensterlampe': { x: 0.652, y: 0.304, radius: 0.017, ry: 0.010, rotation: 23 },
    'light.wohnzimmer_tv': { x: 0.479, y: 0.399, radius: 0.0105, ry: 0.0085 },
    [DEMO_COVER_ENTITY]: { x: 0.2655, y: 0.3395, radius: 0.041, points: [
      { x: 0.225, y: 0.202 }, { x: 0.300, y: 0.208 },
      { x: 0.306, y: 0.468 }, { x: 0.232, y: 0.477 },
    ] },
  },
  schlafzimmer: {
    'light.schlafzimmer_bett': { x: 0.658, y: 0.475, radius: 0.018, ry: 0.017 },
  },
  bad: {
    'light.bad_spiegel': { x: 0.059, y: 0.067, radius: 0.045, ry: 0.051 },
  },
  kueche: {
    'light.kueche_ledleiste': { x: 0.9, y: 0.314, radius: 0.105, ry: 0.012 },
  },
};

/* Die Projektseite zeigt die Bildsteuerung und verlinkt das Bild auf
   `demo/#image` (Owner 2026-10-25): Dort öffnet die Demo gleich im Wohnzimmer in
   der Bildsteuerung, ohne Begrüßung im Standby — wer auf die Lampe im Bild
   tippen wollte, tippt jetzt auf die echte. Die bisherige Anordnung wird
   gemerkt und beim nächsten Aufruf ohne Sprungmarke zurückgelegt, damit
   „Open the demo“ wieder wie gewohnt beginnt. Text statt layout-config.ts,
   damit der Startpfad klein bleibt. */
const DEMO_LAYOUT_KEY = 'hmi:home-layout:v1';
const DEMO_LAYOUT_BEFORE_IMAGE_KEY = 'hmi:demo-layout-before-image';
export const DEMO_IMAGE_HASH = 'image';

export function applyDemoImageLink(
  hash: string,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
  session: Pick<Storage, 'setItem'> | null,
): void {
  const before = storage.getItem(DEMO_LAYOUT_BEFORE_IMAGE_KEY);
  if (hash.replace(/^#/, '').trim().toLowerCase() !== DEMO_IMAGE_HASH) {
    if (before === null) return;
    if (before === '') storage.removeItem(DEMO_LAYOUT_KEY);
    else storage.setItem(DEMO_LAYOUT_KEY, before);
    storage.removeItem(DEMO_LAYOUT_BEFORE_IMAGE_KEY);
    return;
  }
  const current = storage.getItem(DEMO_LAYOUT_KEY);
  if (before === null) storage.setItem(DEMO_LAYOUT_BEFORE_IMAGE_KEY, current ?? '');
  let layout: Record<string, unknown> = {};
  try { layout = JSON.parse(current ?? '{}') ?? {}; } catch { /* kaputt: neu anlegen */ }
  if (typeof layout !== 'object' || Array.isArray(layout)) layout = {};
  /* Eine Fläche genügt: Die Bildsteuerung zeigt keine Kontrollfläche. */
  storage.setItem(DEMO_LAYOUT_KEY, JSON.stringify({
    widthPreset: 'compact', ...layout, version: 1, homeView: 'image',
    slots: [{ id: 'slot-1', roomId: 'wohnzimmer' }],
  }));
  try { session?.setItem('hmi:demo-greeted', '1'); } catch { /* dann eben mit Begrüßung */ }
}

/* Bis 0.48.1 reichten die Zonen weit über die gezeichneten Lampen hinaus; der
   Schleier einer ausgeschalteten Lampe lag dann als grauer Fleck daneben
   (Owner 2026-10-25). Wer die Demo damals geöffnet hat, trägt diese
   Vorbelegung noch im Speicher. Liegt sie dort unverändert, wird sie durch die
   engen Zonen ersetzt; selbst gesetzte Stellen bleiben. */
const DEMO_LIGHT_PLACEMENTS_0_48 = {
  wohnzimmer: {
    'light.wohnzimmer_kugellampen': { x: 0.457, y: 0.199, radius: 0.03 },
    'light.wohnzimmer_esstisch': { x: 0.889, y: 0.14, radius: 0.062, ry: 0.052 },
    'light.wohnzimmer_fensterlampe': { x: 0.653, y: 0.298, radius: 0.032, ry: 0.022, rotation: -18 },
    'light.wohnzimmer_tv': { x: 0.479, y: 0.398, radius: 0.024 },
    [DEMO_COVER_ENTITY]: { x: 0.36, y: 0.3, radius: 0.16 },
  },
  schlafzimmer: {
    'light.schlafzimmer_bett': { x: 0.658, y: 0.475, radius: 0.034, ry: 0.04 },
  },
  bad: {
    'light.bad_spiegel': { x: 0.058, y: 0.062, radius: 0.058, ry: 0.05 },
  },
  kueche: {
    'light.kueche_ledleiste': { x: 0.9, y: 0.328, radius: 0.105, ry: 0.03 },
  },
};

/* Zwischenstand mit korrigiertem Esstisch/Fenster, vor den Kugellampen. */
const DEMO_LIGHT_PLACEMENTS_SHADE_WINDOW = {
  ...DEMO_LIGHT_PLACEMENTS,
  wohnzimmer: {
    ...DEMO_LIGHT_PLACEMENTS.wohnzimmer,
    'light.wohnzimmer_kugellampen': { x: 0.4575, y: 0.199, radius: 0.022 },
    'light.wohnzimmer_tv': { x: 0.476, y: 0.398, radius: 0.013 },
  },
};

/* Vor der Fenster-/Schirmkorrektur ausgelieferte Vorbelegung. Historische
   Geometrie festhalten, damit auch gespeicherte Demo-Besuche korrigiert werden. */
const DEMO_LIGHT_PLACEMENTS_0_51 = {
  ...DEMO_LIGHT_PLACEMENTS_SHADE_WINDOW,
  wohnzimmer: {
    ...DEMO_LIGHT_PLACEMENTS_SHADE_WINDOW.wohnzimmer,
    'light.wohnzimmer_esstisch': { x: 0.894, y: 0.119, radius: 0.058, ry: 0.034 },
    [DEMO_COVER_ENTITY]: { x: 0.36, y: 0.3, radius: 0.16 },
  },
};

/* Previously shipped seed: migrate it only while it is still untouched. */
const DEMO_LIGHT_PLACEMENTS_0_49 = {
  ...DEMO_LIGHT_PLACEMENTS_0_51,
  wohnzimmer: { ...DEMO_LIGHT_PLACEMENTS_0_51.wohnzimmer, 'light.wohnzimmer_fensterlampe': { x: 0.648, y: 0.293, radius: 0.025, ry: 0.016, rotation: -18 } },
};

export function installDemoDevices(storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): void {
  if (!IS_DEMO || !storage) return;
  try {
    const stored = storage.getItem(DEMO_LIGHT_PLACEMENT_KEY);
    if (stored === null || [DEMO_LIGHT_PLACEMENTS_0_48, DEMO_LIGHT_PLACEMENTS_0_49, DEMO_LIGHT_PLACEMENTS_0_51, DEMO_LIGHT_PLACEMENTS_SHADE_WINDOW]
      .some(rooms => stored === JSON.stringify({ version: 1, rooms }))) {
      storage.setItem(DEMO_LIGHT_PLACEMENT_KEY, JSON.stringify({ version: 1, rooms: DEMO_LIGHT_PLACEMENTS }));
    }
  } catch { /* ohne Speicher keine Vorbelegung, die Demo läuft trotzdem */ }
  try {
    const stored = storage.getItem(DEMO_DEVICE_CONFIG_KEY);
    const config = stored === null ? {
      version: 1,
      devices: { [DEMO_FAN_ENTITY]: { visible: true, roomId: 'schlafzimmer' } },
      order: {},
    } : JSON.parse(stored);
    // Older visits have only the left motor. Preserve names, fabrics,
    // visibility and order, including a deliberately empty configuration.
    if (config?.version !== 1 || !(config.devices?.[DEMO_COVER_ENTITY] || config.devices?.[DEMO_FAN_ENTITY])) return;
    let added = false;
    for (const { entityId, roomId } of DEMO_MOTORS) {
      if (Object.hasOwn(config.devices, entityId)) continue;
      config.devices[entityId] = { visible: true, roomId };
      added = true;
    }
    if (added) storage.setItem(DEMO_DEVICE_CONFIG_KEY, JSON.stringify(config));
  } catch { /* ohne Speicher keine Vorbelegung, die Demo läuft trotzdem */ }
}

export function installDemoApi(): void {
  if (!IS_DEMO || typeof globalThis.fetch !== 'function') return;
  demoSeeds.applyNames = applyDemoNames;
  demoSeeds.climate = demoClimateSeed;
  Object.assign(demoSeeds, { energy: demoEnergySeed, todo: demoTodoSeed, people: DEMO_REMINDER_PERSONS });
  demoSeeds.lights = {
    'light.wohnzimmer_esstisch': 68, 'light.wohnzimmer_tv': 42,
    'light.schlafzimmer_bett': 68, 'light.kueche_ledleiste': 78,
    'light.demo_nachtlicht_kinderzimmer': 55, 'light.demo_flurlampe': 65, 'light.demo_spiegel_led': 72, 'light.bad_spiegel': 66,
  };
  installDemoDevices();
  try {
    applyDemoImageLink(location.hash, localStorage, sessionStorage);
  } catch { /* ohne Speicher startet die Demo wie immer */ }

  const original = globalThis.fetch.bind(globalThis);

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    let path: string;
    try {
      path = new URL(url, globalThis.location?.href ?? 'http://localhost').pathname;
    } catch {
      return original(input as RequestInfo, init);
    }

    if (new URL(url, globalThis.location?.href ?? 'http://localhost').origin !== globalThis.location?.origin) return original(input as RequestInfo, init);
    const response = demoResponse(path, method, typeof init?.body === 'string' ? init.body : undefined);
    // Unknown routes must never reach a household hosted at the same origin.
    // Only the local development workshop connects to its test server.
    if (!response && (RECORDING_DEMO || import.meta.env.PROD) && (path.startsWith('/api/') || path.startsWith('/ambient-llm'))) {
      return json({ error: m.sys_demo_no_function() }, 403);
    }
    return response ?? original(input as RequestInfo, init);
  };

  resetDemoState();
  if (!RECORDING_DEMO) applyDemoDefaultLocale();
  document.documentElement.setAttribute('data-demo', 'true');
  if (!RECORDING_DEMO) addDemoBadge();
}

/* Jeder Demo-Besuch startet gleich: gespeicherter Zustand aus einer früheren
   Sitzung würde sich sonst mit dem frischen Fake-Zustand überlagern (z. B.
   Benachrichtigungen zu weiterhin laufenden Geräten). */
function resetDemoState(): void {
  try {
    localStorage.removeItem('hmi:notifications:v1');
    localStorage.removeItem('hmi:shopping-cache');
    localStorage.removeItem('hmi:shopping-done-log.v1');
  } catch { /* Storage nicht verfügbar — dann gibt es auch nichts zu räumen */ }
}

/* Dauerhafte Kennzeichnung: simulierte Daten, kein echtes Zuhause. */
function addDemoBadge(): void {
  if (typeof document === 'undefined' || document.querySelector('.demo-badge')) return;
  const badge = document.createElement('div');
  badge.className = 'demo-badge';
  badge.textContent = m.demo_badge();
  document.addEventListener('hmi:locale-changed', () => { badge.textContent = m.demo_badge(); });
  document.body.append(badge);
}
