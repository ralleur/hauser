/* ============================================
   AdapterRuntime (ADR-015/017) — komponiert die vier Schichten zu einer
   laufenden Einheit: EntityStore (Server-Wahrheit) + Overlay (pending
   Intents) + CommandQueue (Dedup) hinter einem Backend. Die UI ruft nur
   `merged()` (lesen) und `dispatch()` (schreiben) — nie das Backend direkt.
   ============================================ */

import { nativeBridge } from '../native/bridge.ts';
import { m } from '../../paraglide/messages.js';
import { SvelteMap } from 'svelte/reactivity';
import { EntityStore } from './entity-store.svelte.ts';
import { LazyPlatformBackend } from './platform-backend-lazy.ts';
import '../native/bridge.ts';
import { demoSeeds } from '../demo/recording-mode.ts';
import { HaBackend, type HaTransport } from './ha-backend.ts';
import { reconcile, subsetMatch, mergePatch, COMMAND_TIMEOUT_MS, CONFIDENCE_TIMEOUT_MS } from './overlay.ts';
import { enqueue } from './command-queue.ts';
import { LIGHT_TRANSITION_SECONDS } from '../config/light-transition.ts';
import type {
  Backend, Command, Intent, IntentStatus, ReconcileEvent, ConnectionStatus, SunValue, SystemUpdate, LightValue, CoverValue,
  HaScene, NotificationHistoryEntry, PersistentNotification, PersonSource,
  StatisticsRequest,
  StatisticsResult,
} from './types.ts';
import { markOperable, markResumeOperable } from '../state/startup-marks.svelte.ts';
import { revalidateStaleQueries } from '../data/revalidation.ts';
import { ROOM_SEED, MEDIA_SEED, SUN_ENTITY } from '../state/app.svelte.ts';
import { themeFromLocalTime } from '../state/appearance-mode.ts';
import { buildEntitySeed, buildMediaSeed, LAUNDRY_ENTITIES } from '../state/entities.ts';
import { HOUSEHOLD_RUNTIME_MODEL } from '../config/household-runtime-data.ts';
import { FAKE_DISCOVERY_CATALOG } from '../state/device-config.ts';
import { fakeSeedFor } from '../state/fake-discovery-catalog.ts';
import type { CalendarEvent, CalendarSource } from '../state/calendar.ts';
import type { Reminder, ReminderSource } from '../state/reminders.ts';

/* Gemischte Sicht einer Gruppe: an, sobald ein Mitglied an ist; Stufe,
   Helligkeit und Position sind das Maximum der eingeschalteten Mitglieder;
   alles Übrige (Farbe, Presets, Fähigkeiten) kommt vom ersten eingeschalteten
   Mitglied, sonst vom ersten bekannten. `undefined`, solange kein Mitglied
   einen Wert hat. */
export function mergeGroupValues(values: readonly unknown[]): unknown {
  const known = values.filter((v): v is Record<string, unknown> => !!v && typeof v === 'object');
  if (known.length === 0) return undefined;
  const active = known.filter((v) => v.on === true);
  const merged: Record<string, unknown> = { ...(active[0] ?? known[0]), on: active.length > 0 };
  for (const key of ['brightness', 'percentage', 'position', 'tilt']) {
    const nums = (active.length ? active : known).map((v) => v[key]).filter((n): n is number => typeof n === 'number');
    if (nums.length) merged[key] = Math.max(...nums);
  }
  if (known.some(v => v.unknown)) merged.unknown = true;
  if (known.some(v => v.available === false)) merged.available = false;
  if ('supportsPosition' in merged && 'measuredPosition' in merged) {
    for (const cap of ['supportsOpen','supportsClose','supportsPosition','supportsStop','supportsTilt','supportsTiltButtons','available']) {
      merged[cap] = known.length === values.length && known.every(v => v[cap] === true);
    }
    const first = known[0].measuredPosition;
    merged.measuredPosition = known.length === values.length && known.every(v=>v.measuredPosition===first) ? first : null;
  }
  return merged;
}

type QueuedCommand = Command & { commandId?: number };

export class AdapterRuntime {
  readonly store = new EntityStore();
  #intents = new SvelteMap<string, Intent & { commandId: number }>();
  #commandSeq = 0;
  #reconciled = new SvelteMap<string, ReconcileEvent>();
  #reconcileSeq = 0;
  #queue: QueuedCommand[] = [];
  #flushScheduled = false;
  #timers = new Map<string, ReturnType<typeof setTimeout>>();
  #confidenceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  #backend!: Backend;
  #visible: string[] | null = null;
  #catalogSubscriber: ((items: unknown[]) => void) | null = null;
  #equals: (a: unknown, b: unknown) => boolean;
  #connection = $state<ConnectionStatus>('connected');
  /* Befehle, die angenommen wurden, bevor der Kanal stand (B-27 E1). Sie
     warten hier und gehen beim `connected` in einem Rutsch raus. Dedup pro
     Entität wie in der normalen Queue — der letzte Griff gewinnt. */
  #pending: QueuedCommand[] = [];
  /* Seit wann steht dieser Verbindungszustand? Die versteckte Diagnose
     (Paket 10) zeigt daraus das Verbindungsalter. */
  #connectionSince = $state(Date.now());
  /* Gerätegruppen (state/device-config): eine `group.*`-Entität steht für
     mehrere HA-Entitäten. Lesen mischt die Mitglieder, Schreiben verteilt
     denselben Befehl an alle — die Komponenten merken davon nichts. */
  #groupMembers: ((entityId: string) => readonly string[] | null) | null = null;

  // Subset-Match (ADR-017 Addendum): Teil-Patches (Media) und volle Werte
  // (Licht/Klima) reconcilen durch dieselbe Logik.
  constructor(backend: Backend, equals = subsetMatch) {
    this.#equals = equals;
    this.#bindBackend(backend);
  }

  /** Darf nur im Bootstrap vor start() genutzt werden: nach dem zentralen
      Config-Sync kann der provisorische Cache-Backendtyp ohne zweiten Runtime-
      Singleton ersetzt werden. */
  setBackend(backend: Backend): void {
    if (backend === this.#backend) return;
    this.#bindBackend(backend);
  }

  #bindBackend(backend: Backend): void {
    this.#backend = backend;
    // Subscription füllt den Store und treibt die Reconciliation (docs/02)
    backend.subscribe((id, value, stale = false) => {
      if (backend === this.#backend) this.#onUpdate(id, value, stale);
    });
    // Verbindungszustand aus dem Seam (ADR-017 Addendum): reaktiv für Banner,
    // Status-Dot und Command-Sperre.
    backend.onConnectionChange((status) => {
      if (backend !== this.#backend) return;
      if (status !== this.#connection) this.#connectionSince = Date.now();
      this.#connection = status;
      /* B-27 E1: Ab hier verwirft dispatch() keinen Command mehr — das ist der
         Moment, den docs/03 als „reagierend" begrenzt. */
      if (status === 'connected') {
        this.#flushPending();
        markOperable();
        markResumeOperable();
        /* R13 (docs/23): Leseabfragen, die vor der Verbindung leer ausgingen
           (Kalender, Erinnerungen), laufen jetzt nach — nicht erst mit dem
           nächsten Intervall in fünf Minuten. */
        void revalidateStaleQueries('connected');
      }
      /* Endgültig getrennt: die Wartenden werden nie zugestellt. Optimistische
         Zustände zurücknehmen, statt sie stehen zu lassen. */
      if (status === 'disconnected' && this.#pending.length > 0) {
        const waiting = this.#pending;
        this.#pending = [];
        for (const cmd of waiting) this.#onCommandFailed(cmd.entityId, cmd.commandId);
      }
    });
    // Service-Error (docs/02, Funktionsumfang 6): der Command wurde abgelehnt —
    // Intent sofort verwerfen statt 5 s aufs Timeout zu warten.
    backend.onCommandError?.((id, commandId) => {
      if (backend === this.#backend) this.#onCommandFailed(id, commandId);
    });
    if (this.#visible !== null) backend.setVisible?.(this.#visible);
    this.#bindCatalog(backend);
  }

  #bindCatalog(backend: Backend): void {
    const subscriber = this.#catalogSubscriber;
    if (!subscriber) return;
    backend.subscribeCatalog?.((items) => {
      if (backend === this.#backend) subscriber(items);
    });
  }

  /* Verbindungszustand (docs/02): die UI liest ihn über state/connection. */
  get connectionStatus(): ConnectionStatus {
    return this.#connection;
  }

  /** Zeitpunkt des letzten Zustandswechsels (Paket 10, Diagnose). */
  get connectionSince(): number {
    return this.#connectionSince;
  }

  /** Externe Verbindungen bewusst erst nach dem ersten Paint starten. Der
      lokale Entity-Cache wurde bereits synchron im Konstruktor eingespielt. */
  start(): void {
    this.#backend.start?.();
  }

  /** Nutzer-Retry aus dem Getrennt-Banner: sofortiger Verbindungsversuch. */
  retryConnection(): void {
    this.#backend.retry?.();
  }

  /* Selektives Abo (ADR-006): reicht die sichtbaren entity_ids an das Backend
     durch. FakeBackend ignoriert das (No-op), HaBackend resubscribed. */
  setVisible(entityIds: readonly string[]): void {
    this.#visible = entityIds.flatMap((id) => this.#membersOf(id) ?? [id]);
    this.#backend.setVisible?.(this.#visible);
  }

  setGroupResolver(resolver: ((entityId: string) => readonly string[] | null) | null): void {
    this.#groupMembers = resolver;
  }

  #membersOf(entityId: string): readonly string[] | null {
    const members = this.#groupMembers?.(entityId) ?? null;
    return members && members.length > 0 ? members : null;
  }

  subscribeCatalog(cb: (items: unknown[]) => void): void {
    this.#catalogSubscriber = cb;
    this.#bindCatalog(this.#backend);
  }

  async renameEntity(entityId: string, name: string): Promise<void> {
    if (this.#connection !== 'connected') throw new Error(m.ha_not_connected());
    if (!this.#backend.renameEntity) throw new Error(m.ha_rename_unsupported());
    await this.#backend.renameEntity(entityId, name);
  }

  async listCalendarSources(): Promise<CalendarSource[]> {
    return this.#backend.listCalendarSources?.() ?? [];
  }

  async getCalendarEvents(entityId: string, start: Date, end: Date): Promise<CalendarEvent[]> {
    return this.#backend.getCalendarEvents?.(entityId, start, end) ?? [];
  }

  /* Recorder-Statistik (R21): ohne fähiges Backend leer — dann bleibt der
     Verlauf weg, statt erfunden zu werden. */
  async getStatistics(request: StatisticsRequest): Promise<StatisticsResult> {
    return this.#backend.getStatistics?.(request) ?? {};
  }

  async getEnergyPrefs(): Promise<unknown> {
    return this.#backend.getEnergyPrefs?.() ?? null;
  }

  /* Bewohner aus Home Assistant (Paket 8). Ohne fähiges Backend leer — die
     Einstellungen zeigen dann nur den Hinweis, dass nichts zu wählen ist. */
  async listPersonSources(): Promise<PersonSource[]> {
    return this.#backend.listPersonSources?.() ?? [];
  }

  async listReminderSources(): Promise<ReminderSource[]> {
    return this.#backend.listReminderSources?.() ?? [];
  }

  async getReminders(entityId: string): Promise<Reminder[]> {
    return this.#backend.getReminders?.(entityId) ?? [];
  }

  /* Einkaufsliste: Läden sind `todo.*`-Listen. Ohne schreibfähiges Backend
     (Demo ohne HA) bleibt der Aufruf ein sprechender Fehler statt eines
     stillen No-ops — die Oberfläche rollt den optimistischen Eintrag zurück. */
  async addTodoItem(entityId: string, title: string): Promise<void> {
    if (!this.#backend.addTodoItem) throw new Error('Das aktive Backend kennt keine Listen.');
    await this.#backend.addTodoItem(entityId, title);
  }

  async updateTodoItem(entityId: string, uid: string, completed: boolean | null): Promise<void> {
    if (!this.#backend.updateTodoItem) throw new Error('Das aktive Backend kennt keine Listen.');
    await this.#backend.updateTodoItem(entityId, uid, completed);
  }

  async listSystemUpdates(): Promise<SystemUpdate[]> {
    return this.#backend.listSystemUpdates?.() ?? [];
  }

  /* ── Szenen-Import ── Nur mit einem Backend, das HA-Szenen kennt, und nur
     verbunden: der Import fährt die Szene und liest den erreichten Zustand. */
  get canImportScenes(): boolean {
    return !!this.#backend.listScenes && this.#connection === 'connected';
  }

  async listScenes(): Promise<HaScene[]> {
    return this.#backend.listScenes?.() ?? [];
  }

  async activateScene(entityId: string): Promise<void> {
    await this.#backend.activateScene?.(entityId);
  }

  async readStates(entityIds: readonly string[]): Promise<Record<string, unknown>> {
    return this.#backend.readStates?.(entityIds) ?? {};
  }

  /* ── Benachrichtigungen (B-04B): Persistent Notifications als In-App-Kanal ── */
  subscribePersistentNotifications(cb: (items: PersistentNotification[]) => void): void {
    this.#backend.subscribePersistentNotifications?.(cb);
  }

  /** true = an Home Assistant übergeben; false = Backend ohne Kanal (Demo/offline). */
  async createPersistentNotification(id: string, title: string, message: string): Promise<boolean> {
    if (!this.#backend.createPersistentNotification || this.#connection !== 'connected') return false;
    try {
      await this.#backend.createPersistentNotification(id, title, message);
      return true;
    } catch {
      return false;
    }
  }

  async dismissPersistentNotification(id: string): Promise<void> {
    await this.#backend.dismissPersistentNotification?.(id).catch(() => {});
  }

  /** null = ohne Home Assistant nicht verfügbar. */
  async getNotificationHistory(sinceMs: number): Promise<NotificationHistoryEntry[] | null> {
    if (!this.#backend.getNotificationHistory || this.#connection !== 'connected') return null;
    return this.#backend.getNotificationHistory(sinceMs);
  }

  /** Für Statusangaben zählt nur die Meldung. Ein Zielwert bleibt im Bedienelement. */
  reported(entityId: string): unknown {
    const members = this.#membersOf(entityId);
    if (members) {
      const values = members.map(id => this.reported(id));
      return values.includes(undefined) ? undefined : mergeGroupValues(values);
    }
    const state = this.store.get(entityId);
    return state?.stale ? undefined : state?.value;
  }

  /* ── Gemergte Sicht (Schicht 4) ──
     Der pending Intent überlagert NUR seine Felder (Patch-Merge); Server-
     Metadaten (media track/artist/…) fließen unverändert durch. */
  merged(entityId: string): unknown {
    const members = this.#membersOf(entityId);
    if (members) return mergeGroupValues(members.map((id) => this.merged(id)));
    const server = this.store.get(entityId)?.value;
    const intent = this.#intents.get(entityId);
    return intent ? mergePatch(server, intent.value) : server;
  }

  /* „pending"-Dot am Control, sobald der Command ins Timeout läuft (docs/02) */
  intentStatus(entityId: string): IntentStatus | null {
    const members = this.#membersOf(entityId);
    if (members) {
      const rank: Record<IntentStatus, number> = { inflight: 1, unconfirmed: 2, pending: 3 };
      let worst: IntentStatus | null = null;
      for (const id of members) {
        const status = this.#intents.get(id)?.status ?? null;
        if (status && (!worst || rank[status] > rank[worst])) worst = status;
      }
      return worst;
    }
    return this.#intents.get(entityId)?.status ?? null;
  }

  /* Contradiction-Event (docs/02): das Control liest dies reaktiv und löst
     Wobble (Toggle) bzw. Interpolation (Slider) aus. `null`, solange kein
     Widerspruch aufgetreten ist. */
  reconcileEvent(entityId: string): ReconcileEvent | null {
    const members = this.#membersOf(entityId);
    if (members) {
      let latest: ReconcileEvent | null = null;
      for (const id of members) {
        const event = this.#reconciled.get(id);
        if (event && (!latest || event.seq > latest.seq)) latest = event;
      }
      return latest;
    }
    return this.#reconciled.get(entityId) ?? null;
  }

  /* Fire-and-forget (ADR-017 Addendum): Command ohne optimistisches Feld und
     ohne Intent — media_next/prev, analog scene.turn_on. Läuft durch dieselbe
     Sende-Dedup, reconciled aber nichts. */
  send(cmd: Command): void {
    const members = this.#membersOf(cmd.entityId);
    if (members) { for (const id of members) this.send({ ...cmd, entityId: id }); return; }
    if (this.#connection === 'disconnected') return; // offline (docs/02)
    nativeBridge().haptic('impact');
    if (this.#connection !== 'connected') {
      this.#pending = enqueue(this.#pending, cmd);
      return;
    }
    this.#queue = enqueue(this.#queue, cmd);
    this.#scheduleFlush();
  }

  /* ── Dispatch: optimistischer Intent sofort, Command via Queue ──
     Der optimistische UI-Update ist mit dem gesetzten Intent bereits sichtbar
     (ADR-005). `optimistic` ist der erwartete Zielwert für die Reconciliation. */
  dispatch(cmd: Command, optimistic: unknown, haptic = true): number | undefined {
    const members = this.#membersOf(cmd.entityId);
    if (members) { for (const id of members) this.dispatch({ ...cmd, entityId: id }, optimistic, haptic); return; }
    /* Endgültig getrennt (docs/02): kein Command und kein optimistischer
       Intent, der nie bestätigt würde — die UI sperrt die Controls sichtbar.
       Während `connecting`/`reconnecting` wird dagegen angenommen: das ist der
       Zustand direkt nach dem App-Start, und dort greift der Nutzer zuerst zu
       (B-27 E1). Der Befehl wartet, bis der Kanal steht. */
    if (this.#connection === 'disconnected') return;
    this.#reconciled.delete(cmd.entityId);
    const commandId = ++this.#commandSeq;
    const queued: QueuedCommand = { ...cmd, commandId };
    this.#intents.set(cmd.entityId, {
      entityId: cmd.entityId, value: optimistic, sentAt: Date.now(), status: 'inflight', commandId,
    });
    // Dedup pro Entität (docs/02): der letzte Command überschreibt den pending
    if (haptic) nativeBridge().haptic('impact');
    if (this.#connection !== 'connected') {
      this.#pending = enqueue(this.#pending, queued);
      /* Ohne Kanal keine Uhren: Konfidenz und Timeout messen die Antwort von
         Home Assistant, nicht die Wartezeit auf die Verbindung. Sie starten in
         #flushPending, wenn der Command wirklich rausgeht. */
      this.#clearTimers(cmd.entityId);
      return;
    }
    this.#queue = enqueue(this.#queue, queued);
    this.#scheduleFlush();
    this.#startCommandTimers(cmd.entityId);
    if (import.meta.env.VITE_DEMO === '1') return commandId;
  }

  /* Wartende Befehle beim Verbindungsaufbau zustellen — in derselben
     Reihenfolge, mit denselben Uhren wie ein frischer Griff. */
  #flushPending(): void {
    if (this.#pending.length === 0) return;
    const waiting = this.#pending;
    this.#pending = [];
    for (const cmd of waiting) {
      this.#queue = enqueue(this.#queue, cmd);
      if (this.#intents.get(cmd.entityId)) this.#startCommandTimers(cmd.entityId);
    }
    this.#scheduleFlush();
  }

  #startCommandTimers(entityId: string): void {
    this.#clearTimers(entityId);
    this.#confidenceTimers.set(
      entityId,
      setTimeout(() => this.#onUnconfirmed(entityId), CONFIDENCE_TIMEOUT_MS),
    );
    this.#timers.set(entityId, setTimeout(() => this.#onTimeout(entityId), COMMAND_TIMEOUT_MS));
  }

  /* Sende-Dedup: rapide Doppelklicks innerhalb eines Ticks kollabieren zu
     einem Service-Call (kein Doppelklick-Bug, docs/02). */
  #scheduleFlush(): void {
    if (this.#flushScheduled) return;
    this.#flushScheduled = true;
    queueMicrotask(() => {
      this.#flushScheduled = false;
      const batch = this.#queue;
      this.#queue = [];
      for (const cmd of batch) {
        // Derselbe weiche Übergang für Regler, Szenen, Vorschau und Undo.
        // Der letzte Zielwert geht sofort raus; die Lampe übernimmt das Dimmen.
        const data = cmd.domain === 'light' && (cmd.service === 'turn_on' || cmd.service === 'turn_off')
          ? { transition: LIGHT_TRANSITION_SECONDS, ...cmd.data }
          : cmd.data;
        this.#backend.callService(cmd.domain, cmd.service, cmd.entityId, data, cmd.commandId);
      }
    });
  }

  #onUpdate(entityId: string, value: unknown, stale = false): void {
    if (value === undefined) this.store.delete(entityId);
    else this.store.set(entityId, value, stale);
    // Ein Zwischenstand in Fahrtrichtung ist kein Widerspruch zur Zielöffnung.
    const expected = this.#intents.get(entityId)?.value as { position?: number } | undefined;
    if (entityId.startsWith('cover.') && expected?.position != null && value) {
      const cover = value as CoverValue;
      if (cover.moving && cover.measuredPosition != null && cover.position !== expected.position &&
          (cover.moving === 'opening' ? cover.measuredPosition < expected.position : cover.measuredPosition > expected.position)) return;
    }
    this.#reconciled.delete(entityId);
    const { outcome } = reconcile([...this.#intents.values()], { entityId, value }, this.#equals);
    if (outcome === 'external') return; // fremde Änderung: nur übernehmen
    // confirmed | contradicted → Intent auflösen; bei Widerspruch springt die
    // gemergte Sicht damit auf den Server-Wert zurück (docs/02).
    /* Ein Widerspruch braucht einen Server-Wert: verschwindet das Gerät (HA lädt
       eine Integration neu), gibt es nichts, worauf die Oberfläche zurückspringen
       und wackeln könnte — Kachel, Detail und Klimakarte lasen sonst `.on` von
       nichts (Stresshaus, Unruhe 2026-09-24). Der Intent verfällt trotzdem. */
    if (outcome === 'contradicted' && value !== undefined) {
      const optimistic = this.#intents.get(entityId)?.value;
      this.#reconciled.set(entityId, { seq: ++this.#reconcileSeq, optimistic, server: value });
    }
    this.#intents.delete(entityId);
    this.#clearTimers(entityId);
  }

  /* Service-Error (docs/02): der Server hat den Command abgelehnt. Wie ein
     Widerspruch behandeln — den optimistischen Intent verwerfen (die gemergte
     Sicht springt auf den Server-Wert zurück) und das Control wackeln lassen.
     Anders als beim Widerspruch kommt kein Server-Echo; der bekannte Store-Wert
     ist die Wahrheit, auf die zurückgesprungen wird. */
  #onCommandFailed(entityId: string, commandId?: number): void {
    const intent = this.#intents.get(entityId);
    if (!intent || intent.commandId !== commandId) return; // nur den abgelehnten, noch aktuellen Wunsch verwerfen
    const server = this.store.get(entityId)?.value;
    if (server !== undefined) this.#reconciled.set(entityId, { seq: ++this.#reconcileSeq, optimistic: intent.value, server });
    this.#intents.delete(entityId);
    this.#clearTimers(entityId);
  }

  #clearTimers(entityId: string): void {
    const timeout = this.#timers.get(entityId);
    if (timeout) { clearTimeout(timeout); this.#timers.delete(entityId); }
    const confidence = this.#confidenceTimers.get(entityId);
    if (confidence) { clearTimeout(confidence); this.#confidenceTimers.delete(entityId); }
  }

  /* Konfidenz (Paket 6): nach einer Sekunde ohne State-Echo wechselt der
     Intent auf „unconfirmed" — die Controls lesen das und pulsieren einmal.
     Der optimistische Wert bleibt stehen; erst das 5-s-Timeout bringt den
     „pending"-Dot nach Vertrag. */
  #onUnconfirmed(entityId: string): void {
    this.#confidenceTimers.delete(entityId);
    const intent = this.#intents.get(entityId);
    if (intent && intent.status === 'inflight') {
      this.#intents.set(entityId, { ...intent, status: 'unconfirmed' });
    }
  }

  #onTimeout(entityId: string): void {
    // Kein Auto-Retry: State bleibt optimistisch, Status wird „pending" (docs/02).
    // In-place setzen (nicht Map ersetzen), sonst verpassen die reaktiven Leser
    // den Wechsel. Die pure Variante markTimeouts() bleibt für die Unit-Tests.
    const intent = this.#intents.get(entityId);
    if (intent && intent.status !== 'pending') {
      this.#intents.set(entityId, { ...intent, status: 'pending' });
    }
  }
}

/* ── Singleton (ADR-018: HaBackend live, FakeBackend per Flag) ──
   Seed = reale entity_ids + Fallback-Startwerte (buildEntitySeed/buildMediaSeed).
   Schichttausch nur hier: FakeBackend ↔ HaBackend hinter demselben Interface. */
export const seed = new Map<string, unknown>([
  ...buildEntitySeed(ROOM_SEED),
  ...FAKE_DISCOVERY_CATALOG.map((item) => [item.entityId, fakeSeedFor(item.domain)] as const),
  ...buildMediaSeed(MEDIA_SEED),
  // Read-only-Ambient: sun.sun-Fallback (Nacht) bis zum ersten echten Push —
  // deckt sich mit dem Default-Theme 'dark'. Energie-Sensoren haben keinen
  // Seed (installationsspezifisch, null bis konfiguriert).
  /* Startwert aus der Ortszeit statt fest „Nacht": bis echte HA-Daten
     eintreffen, ist die Uhr der beste Anhaltspunkt. Ein hart auf Nacht
     gesetzter Seed liess die Auto-Automatik nachmittags dunkel bleiben —
     und dauerhaft, wenn Home Assistant gar nicht erreichbar war. */
  ...(SUN_ENTITY
    ? [[SUN_ENTITY, { day: themeFromLocalTime() === 'light' } satisfies SunValue] as const]
    : []),
  // Laundry remains empty until Home Assistant sends a fresh raw state.
  // Demo-Build: Energie-Sensoren bekommen Startwerte, sonst zeigt der Screen
  // nur „—" (leer außerhalb der Demo).
  ...(demoSeeds.energy?.() ?? []),
  ...(demoSeeds.climate?.() ?? []),
]);

// Seed the simulated lamps themselves so their first echo keeps the displayed
// brightness. Renaming a room or changing locale must not switch lights back on.
if (demoSeeds.lights) {
  const presentation = typeof location !== 'undefined' && new URLSearchParams(location.search).get('presentation') === '1';
  for (const [entityId, value] of seed) {
    if (!entityId.startsWith('light.')) continue;
    const light = value as LightValue;
    const level = presentation ? undefined : demoSeeds.lights[entityId];
    seed.set(entityId, { ...light, on: level !== undefined, brightness: level ?? (light.brightness || 75) });
  }
  if (presentation && SUN_ENTITY) seed.set(SUN_ENTITY, { day: false } satisfies SunValue);
}

/* Basis-URL: Geräte-Override (Einstellungen → Verbindungen, localStorage) vor
   Env vor Default. Analog zu Jellyfin (jellyfin.ts) — keine Secrets hier, nur der
   Endpunkt. Ein Override greift wie der Backend-Wechsel erst nach dem Neuladen
   (Singleton entsteht beim App-Start). */
const HA_URL_KEY = 'hmi:ha-url';
/* B-08E11: Betriebsart des Live-Kanals, aus der sanitisierten Laufzeitauskunft
   `/api/ha/connection` gespiegelt. Lokal zwischengespeichert, damit der beim
   Modulimport entstehende Backend-Singleton sie synchron kennt; aufgelöst wird
   sie erst beim Verbindungsaufbau. */
const HA_TRANSPORT_KEY = 'hmi:ha-transport';

export function configuredHaTransport(
  storage?: Pick<Storage, 'getItem'>,
): HaTransport {
  try {
    const source = storage ?? (typeof localStorage === 'undefined' ? null : localStorage);
    return source?.getItem(HA_TRANSPORT_KEY) === 'gateway' ? 'gateway' : 'direct';
  } catch {
    return 'direct';
  }
}

export function rememberHaTransport(
  transport: HaTransport,
  storage?: Pick<Storage, 'setItem'>,
): void {
  try {
    const target = storage ?? (typeof localStorage === 'undefined' ? null : localStorage);
    target?.setItem(HA_TRANSPORT_KEY, transport);
  } catch { /* Der Server bleibt maßgeblich; ohne Cache wird neu gefragt. */ }
}

export function defaultHaUrl(protocol: string = typeof location === 'undefined' ? 'http:' : location.protocol): string {
  /* Eine HTTPS-PWA darf den lokalen HTTP-/WS-Endpunkt nicht laden (Mixed
     Content). Über die Cloudflare-Domain spricht der Browser HA per HTTPS/WSS
     an; im LAN bleibt der direkte Endpunkt ohne Tunnel-Umweg erhalten. */
  return protocol === 'https:' ? 'https://homeassistant.example.com' : 'http://homeassistant.local:8123';
}

export const HA_URL_DEFAULT: string =
  (import.meta.env?.VITE_HA_URL as string | undefined) ?? defaultHaUrl();

export function configuredHaUrl(storage?: Pick<Storage, 'getItem'>): string {
  try {
    const source = storage ?? (typeof localStorage === 'undefined' ? null : localStorage);
    return source?.getItem(HA_URL_KEY) ?? HA_URL_DEFAULT;
  } catch {
    return HA_URL_DEFAULT;
  }
}

/* FakeBackend für Tests/Dev: ohne `window` (Vitest), per Env `VITE_BACKEND=fake`
   oder localStorage-Flag `hmi:backend=fake` (ADR-018 §7). Sonst echtes HA. */
function useFake(): boolean {
  if (typeof window === 'undefined') return true;
  if ((import.meta.env?.VITE_BACKEND as string | undefined) === 'fake') return true;
  try { if (localStorage.getItem('hmi:backend') === 'fake') return true; } catch { /* ignore */ }
  return false;
}

/* Plattform-Weg (Plan 21, Stufe 3): die App setzt `hmi:backend=platform` und
   stellt `window.HauserNative.home` bereit — dann kommt das Zuhause aus
   Apple Home / Google Home, ohne Server. */
export function usePlatform(): boolean {
  if (typeof window === 'undefined') return false;
  try { return localStorage.getItem('hmi:backend') === 'platform' && !!window.HauserNative?.home; } catch { return false; }
}

export let backend: Backend = usePlatform()
  ? new LazyPlatformBackend(window.HauserNative!.home!)
  : useFake()
  ? new (await import('./fake-backend.ts')).FakeBackend(seed, undefined, undefined, demoSeeds.todo?.())
  : new HaBackend({
      // Erst in start() nach dem Shared-Config-Sync auflösen; der Modulimport
      // darf noch mit dem lokalen letzten Stand die Shell erzeugen.
      url: () => configuredHaUrl(),
      transport: () => configuredHaTransport(),
      entityIds: HOUSEHOLD_RUNTIME_MODEL.subscriptionEntityIds,
      seed: seed,
      laundryEntityIds: Object.values(LAUNDRY_ENTITIES)
        .flatMap((adapter) => adapter
          ? [adapter.entityId, ...(adapter.cycleMarkerEntityId ? [adapter.cycleMarkerEntityId] : [])]
          : []),
    });

export const runtime = new AdapterRuntime(backend);

/** Zentraler Config-Sync darf den beim Cache-Render provisorisch gewählten Typ
 * genau einmal vor runtime.start() korrigieren. */
export function setBackend(next: Backend): void {
  backend = next;
  runtime.setBackend(next);
  if (typeof window !== 'undefined') {
    const w = window as unknown as { __hmi?: Record<string, unknown> };
    if (w.__hmi) w.__hmi.backend = next;
  }
}

// Dev-Handle für den Smoke-Test im Preview-Browser:
//   FakeBackend: window.__hmi.backend.force(id, 'contradict'|'drop') / goOffline() / goOnline()
//   HaBackend:   window.__hmi.backend.setToken('...')  (sonst Login-Screen)
//                window.__hmi.backend.devForceDisconnect()  (Reconnect-Kette live prüfen)
if (typeof window !== 'undefined') {
  const w = window as unknown as { __hmi?: Record<string, unknown> };
  w.__hmi = { ...(w.__hmi ?? {}), runtime, backend };
}
