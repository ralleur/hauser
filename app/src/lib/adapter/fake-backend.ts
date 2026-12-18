import { m } from '../../paraglide/messages.js';
import { demoDiscoveryNames, demoListNames, demoListTitle } from '../demo/demo-locale.ts';
import { DEMO_MOTORS } from '../demo/demo-covers.ts';
import { demoSeeds, IS_DEMO, RECORDING_DEMO } from '../demo/recording-mode.ts';
/* ============================================
   FakeBackend (ADR-017) — Schicht-1-Attrappe hinter dem Backend-Interface.
   Hält die Fake-Wahrheit intern und echot Commands als State-Updates zurück,
   nach kurzer Verzögerung (Latenz-Simulation). Test-Hooks erzwingen pro
   Entität Widerspruch oder Drop — erst damit werden die Reconciliation-Zweige
   aus docs/02 im Browser sichtbar (nicht nur im Unit-Test).
   Später ersetzt HaBackend genau diese Klasse; das Interface bleibt.
   ============================================ */

import type {
  AlarmValue, Backend, ButtonValue, ConnectionStatus, CoverValue, FanValue, HumidifierValue, LightValue, ClimateValue,
  LockValue, MediaValue, MowerValue, NumberValue, PersistentNotification, SelectValue, SwitchValue, VacuumValue,
  WaterHeaterValue,
  StatisticsBucket,
  StatisticsRequest,
  StatisticsResult,
} from './types.ts';
import {
  FAKE_DISCOVERY_CATALOG,
  FAKE_COVER_SEED,
  type EntityCatalogItem,
} from '../state/fake-discovery-catalog.ts';
import { rgbToHex } from './ha-entities.ts';
import type { CalendarEvent, CalendarSource } from '../state/calendar.ts';
import type { Reminder, ReminderSource } from '../state/reminders.ts';

type ForceMode = 'contradict' | 'drop';

export type FakeBackendCatalogItem = EntityCatalogItem;

function cloneCatalog(items: readonly EntityCatalogItem[]): EntityCatalogItem[] {
  return items.map((item) => ({
    ...item,
    ...(item.capabilities ? { capabilities: { ...item.capabilities } } : {}),
  }));
}

export class FakeBackend implements Backend {
  #truth: Map<string, unknown>;
  #push: ((entityId: string, value: unknown) => void) | null = null;
  #latencyMs: number;
  #forced = new Map<string, ForceMode>();
  #coverFrames = new Map<string, number>();
  #todo = new Map<string, Reminder[]>();
  #todoSequence = 0;
  #status: ConnectionStatus = 'connected';
  #connCb: ((status: ConnectionStatus) => void) | null = null;
  #catalogCb: ((items: EntityCatalogItem[]) => void) | null = null;
  #catalog: EntityCatalogItem[];
  #sampleNames = new Map<string, () => string>();
  #persistent = new Map<string, PersistentNotification>();
  #persistentCb: ((items: PersistentNotification[]) => void) | null = null;

  constructor(
    seed: Map<string, unknown>,
    latencyMs = 40,
    catalog: readonly EntityCatalogItem[] = FAKE_DISCOVERY_CATALOG,
    todoSeed: Iterable<[string, Reminder[]]> = [],
  ) {
    this.#truth = new Map(seed);
    this.#latencyMs = latencyMs;
    this.#catalog = cloneCatalog(catalog);
    if (IS_DEMO && catalog === FAKE_DISCOVERY_CATALOG) {
      this.#sampleNames = new Map(Object.entries(demoDiscoveryNames));
      this.#sampleNames.set('light.demo_spiegel_led', m.demo_mirror_led);
      this.#catalog.push({
        entityId: 'light.demo_spiegel_led', name: m.demo_mirror_led(), domain: 'light', area: 'flur',
        capabilities: { dimmable: true, colorTemp: false, color: false },
      });
      for (const { entityId, label, position, roomId } of DEMO_MOTORS) {
        this.#sampleNames.set(entityId, label);
        if (!this.#catalog.some(item => item.entityId === entityId)) {
          this.#catalog.push({ entityId, name: label(), domain: 'cover', area: roomId });
        }
        this.#truth.set(entityId, {
          ...FAKE_COVER_SEED, on: position > 0, position, measuredPosition: position,
        } satisfies CoverValue);
      }
    }
    for (const [entityId, items] of todoSeed) this.#todo.set(entityId, structuredClone(items));
  }

  subscribe(onUpdate: (entityId: string, value: unknown) => void): void {
    this.#push = onUpdate;
    // Initial-State (Entity-Cache-Äquivalent): der Store startet gefüllt,
    // kein Stale-Moment beim ersten Screen (ADR-006).
    for (const [id, value] of this.#truth) onUpdate(id, structuredClone(value));
  }

  subscribeCatalog(cb: (items: EntityCatalogItem[]) => void): void {
    this.#catalogCb = cb;
    cb(this.#catalogSnapshot());
  }

  #catalogSnapshot(): EntityCatalogItem[] {
    const items = cloneCatalog(this.#catalog);
    for (const item of items) item.name = this.#sampleNames.get(item.entityId)?.() ?? item.name;
    return items;
  }

  /* Persistent Notifications wie in Home Assistant: der Server hält sie, der
     Client spiegelt sie. Ohne diesen Seam liefe der Testversand in der Demo
     über einen Ersatzpfad und wiche vom echten Verhalten ab. */
  subscribePersistentNotifications(cb: (items: PersistentNotification[]) => void): void {
    this.#persistentCb = cb;
    cb([...this.#persistent.values()]);
  }

  async createPersistentNotification(id: string, title: string, message: string): Promise<void> {
    this.#persistent.set(id, { id, title, message, createdAt: Date.now() });
    this.#persistentCb?.([...this.#persistent.values()]);
  }

  async dismissPersistentNotification(id: string): Promise<void> {
    this.#persistent.delete(id);
    this.#persistentCb?.([...this.#persistent.values()]);
  }

  async renameEntity(entityId: string, name: string): Promise<void> {
    const normalized = name.trim().replace(/\s+/g, ' ');
    if (!normalized) throw new Error(IS_DEMO ? m.ha_device_name_empty() : 'Der Gerätename darf nicht leer sein.');
    const item = this.#catalog.find((entry) => entry.entityId === entityId);
    this.#sampleNames.delete(entityId);
    if (item) item.name = normalized;
    this.#catalogCb?.(this.#catalogSnapshot());
  }

  async listCalendarSources(): Promise<CalendarSource[]> {
    if (RECORDING_DEMO) return (await import('../demo/recording-data.ts')).recordingCalendars();
    return [{ entityId: 'calendar.familie', name: IS_DEMO ? m.demo_calendar_family() : 'Familie', color: '#67a4ff' }];
  }

  /* Recorder-Statistik (R21) für die Demo: ein glaubwürdiger Sonnentag als
     Mittelwerte, Tageszuwächse für die Zähler. Erkennbar erfunden, weil die
     Demo ohnehin simuliert; im echten Haus kommt es vom Recorder. */
  async getStatistics(request: StatisticsRequest): Promise<StatisticsResult> {
    const result: StatisticsResult = {};
    const stepMs = request.period === '5minute' ? 5 * 60_000 : request.period === 'hour' ? 3_600_000
      : request.period === 'day' ? 86_400_000 : 30 * 86_400_000;
    const end = (request.end ?? new Date()).getTime();
    const from = Math.max(request.start.getTime(), end - 400 * stepMs);
    /* Jede Kennung bekommt ihren Teil desselben Tages: das Dach die Glocke,
       Einspeisung und Netzbezug die Differenz, der Tageszähler die ganze
       Last — und die einzelnen Lastsensoren teilen sich die Last, damit ihre
       Summe die Kurve ergibt statt ihres Vielfachen. */
    const isPv = (id: string) => /pv|solar|erzeug|produc/i.test(id);
    const isFedIn = (id: string) => /einspeis|fed_?in/i.test(id);
    const isDrawn = (id: string) => /netzbezug|drawn/i.test(id);
    const isTotalLoad = (id: string) => /taeglich|consumed/i.test(id);
    const loadShare = request.statisticIds.filter((id) => !isPv(id) && !isFedIn(id) && !isDrawn(id) && !isTotalLoad(id)).length || 1;
    for (const id of request.statisticIds) {
      const buckets: StatisticsBucket[] = [];
      for (let start = from; start < end; start += stepMs) {
        const hour = new Date(start).getHours() + new Date(start).getMinutes() / 60;
        const sun = Math.max(0, Math.sin(((hour - 6) / 13) * Math.PI));
        const pv = 4200 * sun;
        const load = 320 + 900 * Math.max(0, Math.sin(((hour - 5) / 16) * Math.PI)) + (hour > 18 && hour < 23 ? 700 : 0);
        const mean = isPv(id) ? pv
          : isFedIn(id) ? Math.max(0, pv - load)
          : isDrawn(id) ? Math.max(0, load - pv)
          : isTotalLoad(id) ? load
          : load / loadShare;
        buckets.push({ start, end: start + stepMs, mean, change: mean * (stepMs / 3_600_000) / 1000, sum: null });
      }
      result[id] = buckets;
    }
    return result;
  }

  async getCalendarEvents(entityId: string, start: Date, end: Date): Promise<CalendarEvent[]> {
    if (RECORDING_DEMO) return (await import('../demo/recording-data.ts')).recordingEvents(entityId).filter(item => new Date(item.start) < end && new Date(item.end) > start);
    if (entityId !== 'calendar.familie') return [];
    // An „heute" verankert (nicht am Fenster-Start), damit der aktuelle Tag im
    // Monatsraster und in der Ambient-Zeile stets belegt ist — offset in Tagen.
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    const at = (offset: number, hour: number, minute = 0) => {
      const value = new Date(day);
      value.setDate(value.getDate() + offset);
      value.setHours(hour, minute, 0, 0);
      return value.toISOString();
    };
    return [
      { id: 'fake-family-1', title: m.demo_calendar_breakfast(), start: at(0, 9), end: at(0, 10, 30), allDay: false, location: m.phone_home(), description: null },
      // Laufender + anstehender Termin heute, damit die Ambient-Hero-Zeile
      // („Jetzt …") im Dev tagsüber sichtbar ist
      { id: 'fake-family-4', title: m.demo_calendar_grandparents(), start: at(0, 11), end: at(0, 21), allDay: false, location: null, description: null },
      { id: 'fake-family-5', title: m.demo_calendar_water_polo(), start: at(0, 19, 30), end: at(0, 21), allDay: false, location: m.demo_location_pool(), description: null },
      { id: 'fake-family-2', title: m.demo_calendar_day(), start: at(1, 0), end: at(2, 0), allDay: true, location: null, description: null },
      { id: 'fake-family-3', title: m.demo_calendar_playground(), start: at(2, 15, 30), end: at(2, 17), allDay: false, location: m.demo_location_park(), description: null },
      // Über mehrere Wochen gestreut, damit sich das Monatsraster hoch- und
      // runterscrollen lässt und dabei Termine trägt.
      { id: 'fake-family-6', title: m.demo_calendar_parents(), start: at(-4, 19), end: at(-4, 20, 30), allDay: false, location: m.demo_location_daycare(), description: null },
      { id: 'fake-family-7', title: m.demo_calendar_birthday(), start: at(-9, 0), end: at(-8, 0), allDay: true, location: null, description: null },
      { id: 'fake-family-8', title: m.demo_calendar_dentist(), start: at(5, 8, 30), end: at(5, 9, 15), allDay: false, location: null, description: null },
      { id: 'fake-family-9', title: m.demo_calendar_swimming(), start: at(7, 16), end: at(7, 17), allDay: false, location: m.demo_location_pool(), description: null },
      { id: 'fake-family-10', title: m.demo_calendar_lake(), start: at(11, 0), end: at(13, 0), allDay: true, location: m.demo_location_lake(), description: null },
      { id: 'fake-family-11', title: m.demo_calendar_concert(), start: at(16, 20), end: at(16, 22, 30), allDay: false, location: m.demo_location_concert(), description: null },
      { id: 'fake-family-12', title: m.demo_calendar_holiday(), start: at(23, 0), end: at(38, 0), allDay: true, location: null, description: null },
    ].filter((item) => new Date(item.start) < end && new Date(item.end) > start);
  }

  async listReminderSources(): Promise<ReminderSource[]> {
    return [
      { entityId: 'todo.einkaufsliste', name: m.nav_shopping(), color: '#f6c945' },
      { entityId: 'todo.haushalt', name: m.quick_household(), color: '#7ec98f' },
      /* Zusätzlich alles, was als Startwert mitgegeben wurde (Demo-Läden). */
      ...[...this.#todo.keys()]
        .filter((entityId) => entityId !== 'todo.einkaufsliste' && entityId !== 'todo.haushalt')
        .map((entityId) => ({ entityId, name: demoListNames[entityId]?.() ?? entityId.slice('todo.'.length), color: null })),
    ];
  }

  /* Listen sind in der Demo veränderlich: die Einkaufsliste schreibt über
     addTodoItem/updateTodoItem in dieselben Einträge. */
  async getReminders(entityId: string): Promise<Reminder[]> {
    const items = structuredClone(this.#todoItems(entityId)).map((item) => ({ ...item, hasUniqueTodoUid: true }));
    return IS_DEMO ? items.map(item => ({ ...item, title: demoListTitle(entityId, item) })) : items;
  }

  async addTodoItem(entityId: string, title: string): Promise<void> {
    this.#todoItems(entityId).push({
      id: `fake-todo-${++this.#todoSequence}`, title, due: null, completed: false, description: null,
    });
  }

  async updateTodoItem(entityId: string, uid: string, completed: boolean | null): Promise<void> {
    const items = this.#todoItems(entityId);
    const index = items.findIndex((entry) => entry.id === uid);
    if (index < 0) return;
    if (completed === null) items.splice(index, 1);
    else items[index].completed = completed;
  }

  #todoItems(entityId: string): Reminder[] {
    const existing = this.#todo.get(entityId);
    if (existing) return existing;
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    const due = (offset: number, hour = 0, minute = 0) => {
      const value = new Date(day);
      value.setDate(value.getDate() + offset);
      value.setHours(hour, minute, 0, 0);
      return value.toISOString();
    };
    const seeded: Reminder[] = entityId === 'todo.einkaufsliste'
      ? [
        { id: 'fake-r-1', title: m.demo_shop_milk_butter(), due: null, completed: false, description: null },
        { id: 'fake-r-2', title: m.demo_shop_gift(), due: due(2, 18), completed: false, description: null },
        { id: 'fake-r-3', title: m.demo_shop_batteries(), due: null, completed: true, description: null },
      ]
      : entityId === 'todo.haushalt'
        ? [
          { id: 'fake-r-4', title: m.demo_todo_bill(), due: due(-1, 12), completed: false, description: null },
          { id: 'fake-r-5', title: m.demo_todo_water(), due: due(0, 19), completed: false, description: null },
        ]
        : [];
    this.#todo.set(entityId, seeded);
    return seeded;
  }

  onConnectionChange(cb: (status: ConnectionStatus) => void): void {
    this.#connCb = cb;
    cb(this.#status); // initial
  }

  callService(domain: string, service: string, entityId: string, data: Record<string, unknown>, commandId?: number): void {
    if (this.#status !== 'connected') return; // offline: Server unerreichbar (docs/02)
    const forced = this.#forced.get(entityId);
    if (forced === 'drop') return; // kein Echo → 5-s-Timeout → „pending" (docs/02)

    const next = this.#apply(domain, service, entityId, data, forced === 'contradict');
    if (next === undefined) return;
    if (IS_DEMO && domain === 'cover' && !service.endsWith('_tilt') && service !== 'set_cover_tilt_position') {
      const current = this.#truth.get(entityId) as CoverValue;
      const pending = this.#coverFrames.get(entityId);
      if (pending !== undefined) {
        cancelAnimationFrame(pending);
        this.#coverFrames.delete(entityId);
      }
      if (current?.measuredPosition != null && !forced) {
        const from = current.measuredPosition;
        const target = service === 'stop_cover' ? from : (next as CoverValue).position;
        this.#moveCover(entityId, from, target);
        return;
      }
    }
    const before = import.meta.env.VITE_DEMO === '1' && domain === 'light' ? this.#truth.get(entityId) as LightValue | undefined : undefined;
    this.#truth.set(entityId, next);
    // Asynchrones Echo: die UI hat den optimistischen State längst gezeigt
    setTimeout(() => {
      this.#push?.(entityId, structuredClone(next));
      if (import.meta.env.VITE_DEMO === '1' && before && commandId !== undefined)
        demoSeeds.presentationLamp?.echo(entityId, commandId, before);
    }, this.#latencyMs);
  }

  // The target acknowledges the command. Only the simulated motor reports
  // intermediate measurements, just like current_position on a real cover.
  #moveCover(entityId: string, from: number, target: number): void {
    const distance = target - from;
    const duration = Math.abs(distance) * 24; // 2.4 s for a complete traversal
    const start = performance.now();
    const tick = (now: number) => {
      const progress = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
      const value: CoverValue = {
        ...this.#truth.get(entityId) as CoverValue,
        on: target > 0, position: target,
        measuredPosition: progress === 1 ? target : from + distance * progress,
        moving: progress === 1 ? null : distance > 0 ? 'opening' : 'closing',
      };
      this.#truth.set(entityId, value);
      this.#push?.(entityId, value);
      if (progress < 1) this.#coverFrames.set(entityId, requestAnimationFrame(tick));
      else this.#coverFrames.delete(entityId);
    };
    tick(start);
  }

  /* ── Test-Hooks (nur Dev; window.__hmi.backend) ── */
  force(entityId: string, mode: ForceMode): void { this.#forced.set(entityId, mode); }
  clearForce(entityId: string): void { this.#forced.delete(entityId); }

  /* Verbindungsabriss/-aufbau simulieren (docs/02 Offline/Reconnect). goOnline
     spielt reconnecting → connected und pusht die Wahrheit erneut (Re-Subscribe +
     Abgleich); der Backoff selbst ist Sache des HaBackend. */
  goOffline(): void { this.#setStatus('disconnected'); }
  goOnline(): void {
    if (this.#status === 'connected') return;
    this.#setStatus('reconnecting');
    setTimeout(() => {
      this.#setStatus('connected');
      for (const [id, value] of this.#truth) this.#push?.(id, structuredClone(value));
    }, 600);
  }

  #setStatus(status: ConnectionStatus): void {
    this.#status = status;
    this.#connCb?.(status);
  }

  /* Standard-HA-Semantik: der Server berechnet den Folgezustand aus dem
     Service-Call (docs/04 „Wichtige Services"). */
  #apply(domain: string, service: string, entityId: string, data: Record<string, unknown>, contradict: boolean): unknown {
    const cur = this.#truth.get(entityId);
    if (domain === 'light') {
      const v = { ...(cur as LightValue) };
      if (service === 'turn_off') v.on = false;
      else if (service === 'turn_on') {
        v.on = true;
        if (typeof data.brightness_pct === 'number') v.brightness = data.brightness_pct;
        // Farbtemperatur ↔ Farbe schließen sich aus (HA-color_mode).
        if (typeof data.color_temp_kelvin === 'number') { v.colorTemp = data.color_temp_kelvin; v.color = null; }
        if (Array.isArray(data.rgb_color)) v.color = rgbToHex(data.rgb_color as number[]);
      } else if (service === 'toggle') v.on = !v.on;
      if (v.on && v.brightness === 0 && data.brightness_pct === undefined) v.brightness = 75;
      // Widerspruch am zum Command passenden Feld (docs/02): Dimm-/Temp-/Farb-
      // Commands widersprechen ihrem Wert (Korrektur), ein Schalt-Command dem
      // on-Zustand (Toggle-Wobble).
      if (contradict) {
        if (typeof data.brightness_pct === 'number') v.brightness = Math.max(0, Math.min(100, v.brightness - 15));
        else if (typeof data.color_temp_kelvin === 'number') v.colorTemp = Math.max(2000, (v.colorTemp ?? 4000) - 800);
        else if (Array.isArray(data.rgb_color)) v.color = '#888888';
        else v.on = !v.on;
      }
      return v;
    }
    if (domain === 'fan') {
      const v = { ...(cur as FanValue) };
      if (service === 'turn_off') v.on = false;
      else if (service === 'turn_on' || (service === 'toggle' && !v.on)) {
        v.on = true;
        if (typeof data.percentage === 'number') v.percentage = data.percentage;
        if (typeof data.preset_mode === 'string') v.presetMode = data.preset_mode;
        // Wie HA: ein Ventilator, der ohne Stufe eingeschaltet wird, dreht —
        // sonst stünde „an" neben 0 %.
        if (v.percentage === 0) v.percentage = 100;
      } else if (service === 'toggle') v.on = false;
      else if (service === 'set_percentage' && typeof data.percentage === 'number') {
        v.percentage = data.percentage;
        v.on = data.percentage > 0;
      } else if (service === 'set_preset_mode' && typeof data.preset_mode === 'string') {
        v.presetMode = data.preset_mode;
        v.on = true;
      } else if (service === 'oscillate' && typeof data.oscillating === 'boolean') {
        v.oscillating = data.oscillating;
      } else if (service === 'set_direction' && typeof data.direction === 'string') {
        v.direction = data.direction as FanValue['direction'];
      }
      // Widerspruch am zum Command passenden Feld (docs/02), analog Licht.
      if (contradict) {
        if (service === 'set_percentage') v.percentage = Math.max(0, Math.min(100, v.percentage - 20));
        else if (service === 'oscillate') v.oscillating = !v.oscillating;
        else if (service === 'set_direction') v.direction = v.direction === 'forward' ? 'reverse' : 'forward';
        else if (service === 'set_preset_mode') v.presetMode = v.presetModes[0] ?? null;
        else v.on = !v.on;
      }
      return v;
    }
    if (domain === 'switch' || domain === 'input_boolean' || domain === 'siren' || domain === 'remote') {
      const v = { ...(cur as SwitchValue) };
      const wasOn = v.on;
      if (service === 'turn_off') v.on = false;
      else if (service === 'turn_on') v.on = true;
      else if (service === 'toggle') v.on = !v.on;
      if (contradict) v.on = !v.on;
      if (v.on !== wasOn) v.changedAt = Date.now();
      return v;
    }
    if (domain === 'vacuum') {
      const v = { ...(cur as VacuumValue) };
      if (service === 'start') { v.state = 'cleaning'; v.on = true; }
      else if (service === 'pause') { v.state = 'paused'; v.on = false; }
      else if (service === 'stop') { v.state = 'idle'; v.on = false; }
      else if (service === 'return_to_base') { v.state = 'docked'; v.on = false; }
      else if (service === 'set_fan_speed' && typeof data.fan_speed === 'string') v.fanSpeed = data.fan_speed;
      if (contradict) {
        if (service === 'set_fan_speed') v.fanSpeed = v.fanSpeeds[0] ?? null;
        else { v.state = 'error'; v.on = false; }
      }
      return v;
    }
    if (domain === 'cover' || domain === 'valve') {
      const v = { ...(cur as CoverValue) };
      if (service === 'open_cover' || service === 'open_valve') { v.on = true; v.position = 100; v.moving = null; }
      else if (service === 'close_cover' || service === 'close_valve') { v.on = false; v.position = 0; v.moving = null; }
      else if (service === 'stop_cover' || service === 'stop_valve') v.moving = null;
      else if (service === 'open_cover_tilt') v.tilt = 100;
      else if (service === 'close_cover_tilt') v.tilt = 0;
      else if ((service === 'set_cover_position' || service === 'set_valve_position') && typeof data.position === 'number') {
        v.position = data.position;
        v.on = data.position > 0;
      } else if (service === 'set_cover_tilt_position' && typeof data.tilt_position === 'number') v.tilt = data.tilt_position;
      else if (service === 'toggle') { v.on = !v.on; v.position = v.on ? 100 : 0; }
      if (contradict) {
        if (service === 'set_cover_tilt_position') v.tilt = Math.max(0, v.tilt - 25);
        else if (service.startsWith('set_')) { v.position = Math.max(0, v.position - 25); v.on = v.position > 0; }
        else { v.on = !v.on; v.position = v.on ? 100 : 0; }
      }
      if (domain === 'cover' && !this.#coverFrames.has(entityId)) v.measuredPosition = v.position;
      return v;
    }
    if (domain === 'lock') {
      const v = { ...(cur as LockValue) };
      if (service === 'lock') { v.locked = true; v.state = 'locked'; }
      else if (service === 'unlock') { v.locked = false; v.state = 'unlocked'; }
      else if (service === 'open') { v.locked = false; v.state = 'open'; }
      if (contradict) { v.state = 'jammed'; v.locked = !v.locked; }
      return v;
    }
    if (domain === 'humidifier') {
      const v = { ...(cur as HumidifierValue) };
      if (service === 'turn_on') v.on = true;
      else if (service === 'turn_off') v.on = false;
      else if (service === 'toggle') v.on = !v.on;
      else if (service === 'set_humidity' && typeof data.humidity === 'number') v.target = data.humidity;
      else if (service === 'set_mode' && typeof data.mode === 'string') v.mode = data.mode;
      if (contradict) {
        if (service === 'set_humidity') v.target = Math.max(v.minHumidity, v.target - 10);
        else if (service === 'set_mode') v.mode = v.modes[0] ?? null;
        else v.on = !v.on;
      }
      return v;
    }
    if (domain === 'water_heater') {
      const v = { ...(cur as WaterHeaterValue) };
      if (service === 'turn_on') { v.on = true; if (v.mode === 'off') v.mode = v.modes.find((mode) => mode !== 'off') ?? null; }
      else if (service === 'turn_off') { v.on = false; if (v.modes.includes('off')) v.mode = 'off'; }
      else if (service === 'set_temperature' && typeof data.temperature === 'number') v.target = data.temperature;
      else if (service === 'set_operation_mode' && typeof data.operation_mode === 'string') {
        v.mode = data.operation_mode;
        v.on = data.operation_mode !== 'off';
      }
      if (contradict) {
        if (service === 'set_temperature') v.target = Math.max(v.minTemp, v.target - 5);
        else if (service === 'set_operation_mode') v.mode = v.modes[0] ?? null;
        else v.on = !v.on;
      }
      return v;
    }
    if (domain === 'lawn_mower') {
      const v = { ...(cur as MowerValue) };
      if (service === 'start_mowing') { v.state = 'mowing'; v.on = true; }
      else if (service === 'pause') { v.state = 'paused'; v.on = false; }
      else if (service === 'dock') { v.state = 'docked'; v.on = false; }
      if (contradict) { v.state = 'error'; v.on = false; }
      return v;
    }
    if (domain === 'alarm_control_panel') {
      const v = { ...(cur as AlarmValue) };
      if (service === 'alarm_disarm') v.state = 'disarmed';
      else if (service.startsWith('alarm_arm_')) v.state = `armed_${service.slice('alarm_arm_'.length)}`;
      if (contradict) v.state = 'disarmed';
      return v;
    }
    if (domain === 'number' || domain === 'input_number') {
      const v = { ...(cur as NumberValue) };
      if (service === 'set_value' && typeof data.value === 'number') v.value = Math.min(v.max, Math.max(v.min, data.value));
      if (contradict) v.value = v.min;
      return v;
    }
    if (domain === 'select' || domain === 'input_select') {
      const v = { ...(cur as SelectValue) };
      if (service === 'select_option' && typeof data.option === 'string' && v.options.includes(data.option)) v.option = data.option;
      if (contradict) v.option = v.options[0] ?? null;
      return v;
    }
    if (domain === 'button' || domain === 'input_button') {
      const v = { ...(cur as ButtonValue) };
      if (service === 'press') v.pressedAt = Date.now();
      return v;
    }
    if (domain === 'climate') {
      const v = { ...(cur as ClimateValue) };
      if (service === 'set_temperature' && typeof data.temperature === 'number') v.target = data.temperature;
      if (service === 'set_hvac_mode' && typeof data.hvac_mode === 'string') v.hvac = data.hvac_mode as ClimateValue['hvac'];
      if (service === 'set_fan_mode' && typeof data.fan_mode === 'string') v.fanMode = data.fan_mode;
      if (service === 'set_preset_mode' && typeof data.preset_mode === 'string') v.presetMode = data.preset_mode;
      if (service === 'set_swing_mode' && typeof data.swing_mode === 'string') v.swingMode = data.swing_mode;
      if (contradict) v.target = Math.min(26, v.target + 1);
      return v;
    }
    if (domain === 'media_player') {
      const v = { ...(cur as MediaValue) };
      if (service === 'media_play_pause') v.playing = !v.playing;
      else if (service === 'media_play') v.playing = true;
      else if (service === 'media_pause') v.playing = false;
      else if (service === 'select_source' && typeof data.source === 'string') v.source = data.source;
      else if (service === 'volume_set' && typeof data.volume_level === 'number') {
        v.volume = Math.round(data.volume_level * 100);
      } else if (service === 'play_media') {
        // Der „Server" löst media_content_id auf die Metadaten auf (docs/04): der Client
        // rät nur die optimistischen Felder (playing/source), Titel kommt von hier.
        const isRadio = data.media_content_type !== 'playlist';
        v.playing = true;
        v.source = isRadio ? 'Radio' : 'Spotify';
        v.track = String(data.media_content_id ?? '');
        v.artist = isRadio ? 'Internetradio' : 'Playlist';
        v.duration = isRadio ? 0 : 2760; // Radio: Live-Stream ohne Fortschritt
      }
      // media_next_track/media_previous_track: fire-and-forget, kein State-Change.
      if (contradict) {
        if (service === 'volume_set') v.volume = v.volume > 50 ? v.volume - 20 : v.volume + 20;
        else v.playing = !v.playing; // Play/Pause bzw. play_media: Server meldet Gegenteil
      }
      return v;
    }
    return cur;
  }
}
