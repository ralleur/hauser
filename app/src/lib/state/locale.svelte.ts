/* ============================================
   Sprachwahl (ADR-021).

   Paraglide löst die Texte beim Bauen auf; `m.*()` liest die aktive Sprache
   erst beim Aufruf. Damit ein Wechsel ohne Neuladen sichtbar wird, hält dieses
   Modul die Sprache zusätzlich als reaktiven Zustand — App.svelte hängt daran
   ein `{#key}`, das die Oberfläche einmal neu aufbaut.

   Neuladen wäre der einfachere Weg, ist im Kiosk-Betrieb aber falsch: das Panel
   hängt dauerhaft an der Wand, ein Full Reload würde Verbindung, Entity-Cache
   und laufende Overlays wegwerfen.
   ============================================ */

import { getLocale, setLocale, locales, baseLocale } from '../../paraglide/runtime.js';

export type AppLocale = (typeof locales)[number];

/* Eigenbezeichnung, nicht übersetzt: eine Sprachliste soll in der eigenen
   Sprache lesbar sein, egal welche gerade aktiv ist. */
export const LOCALE_LABELS: Readonly<Record<string, string>> = {
  de: 'Deutsch',
  en: 'English',
  fr: 'Français',
  it: 'Italiano',
  pt: 'Português',
  pl: 'Polski',
  nl: 'Nederlands',
  es: 'Español',
};

export const AVAILABLE_LOCALES: readonly AppLocale[] = locales;

function readLocale(): AppLocale {
  try {
    return getLocale();
  } catch {
    return baseLocale;
  }
}

export const localeState = $state({ current: readLocale() as AppLocale });

export function localeLabel(locale: string): string {
  return LOCALE_LABELS[locale] ?? locale;
}

/** Wechselt die Sprache, ohne das Dokument neu zu laden. */
export async function changeLocale(
  next: AppLocale,
  options: { syncDemoNames?: boolean } = {},
): Promise<void> {
  if (next === localeState.current) return;
  await setLocale(next, { reload: false });
  localeState.current = next;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next;
    /* Uhr, Datum und andere Intl-Anzeigen sollen sofort umspringen, nicht erst
       beim nächsten Tick — sie lauschen auf dieses Ereignis. */
    document.dispatchEvent(new CustomEvent('hmi:locale-changed', { detail: { locale: next } }));
  }

  // Im First-Run-Wizard existiert der produktive App-State noch nicht. Die
  // Sprachwahl muss dort persistieren, ohne ihn vor dem Config-Bootstrap zu laden.
  if (options.syncDemoNames === false) return;

  const { IS_DEMO } = await import('../demo/recording-mode.ts');
  if (!IS_DEMO) return;
  const [names, lists, demo, { appState, ROOM_SEED, ENERGY_SENSORS }, { deviceManager },
    calendar, reminders, shopping, commute, settings] = await Promise.all([
    import('../demo/demo-names.ts'), import('../demo/demo-locale.ts'), import('../demo/demo-mode.ts'),
    import('./app.svelte.ts'), import('./device-manager.svelte.ts'),
    import('./calendar.svelte.ts'), import('./reminders.svelte.ts'), import('./shopping.svelte.ts'),
    import('./commute.svelte.ts'), import('./shopping-settings.svelte.ts'),
  ]);
  // Only refresh the labels. Reapplying the initial demo state would reset climate and presence.
  names.translateDemoNames(ROOM_SEED);
  names.translateDemoNames(appState.rooms);
  names.translateDemoDevices(deviceManager.catalog);
  names.translateDemoLoads(ENERGY_SENSORS.load);
  for (const player of appState.media.players) player.name = lists.demoLabel(player.name, names.DEMO_ROOM_NAMES[player.id]);

  demo.translateDemoStores(settings.shoppingConfig.stores);
  reminders.reminders.items = demo.translateDemoReminderTitles(reminders.reminders.items);
  for (const source of [...reminders.reminders.sources, ...reminders.availableReminderLists.sources]) {
    source.name = lists.demoLabel(source.name, lists.demoListNames[source.entityId]);
  }
  for (const item of shopping.shopping.doneLog) item.title = lists.demoListTitle('todo.' + item.store, item);
  await Promise.all([
    calendar.refreshFamilyCalendar(), shopping.refreshShopping(), commute.refreshCommute(),
    calendar.availableCalendars.loaded && calendar.loadAvailableCalendars(),
  ]);
}

/** Einmalig beim Start: `lang` am Dokument spiegeln (Screenreader, Silbentrennung). */
export function initLocale(): void {
  if (typeof document !== 'undefined') document.documentElement.lang = localeState.current;
}

/* Für Intl-Formatierer: Datum, Uhrzeit und Zahlen folgen der Oberfläche.
   Ohne das bliebe die Uhr deutsch, obwohl die Texte übersetzt sind.

   Die Region kommt vom Gerät: Wer Englisch wählt und ein US-Gerät hat, sieht
   „Wednesday, September 2“ und die 12-Stunden-Uhr, mit einem britischen
   Gerät „Wednesday 2 September“. Passt keine Gerätesprache zur gewählten
   Sprache, gilt die Vorgabe je Sprache. */
const INTL_TAGS: Readonly<Record<string, string>> = {
  de: 'de-DE', en: 'en-GB', fr: 'fr-FR', it: 'it-IT', pt: 'pt-PT', pl: 'pl-PL', nl: 'nl-NL', es: 'es-ES',
};

/** Wählt das Intl-Tag zur Oberflächensprache; `candidates` sind die
    Gerätesprachen in Präferenzreihenfolge (`navigator.languages`). */
export function resolveIntlTag(locale: string, candidates: readonly string[] = []): string {
  const fallback = INTL_TAGS[locale] ?? 'de-DE';
  for (const candidate of candidates) {
    const [language, region] = String(candidate).split(/[-_]/);
    if (!region || language.toLowerCase() !== locale.toLowerCase()) continue;
    try {
      return Intl.DateTimeFormat.supportedLocalesOf([candidate])[0] ?? fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function deviceLanguages(): readonly string[] {
  /* Nur im Browser: Node kennt seit v21 ebenfalls `navigator`, dort sollen
     Tests aber die Vorgabe je Sprache sehen. */
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return [];
  try { return navigator.languages?.length ? navigator.languages : (navigator.language ? [navigator.language] : []); } catch { return []; }
}

export function intlLocale(): string {
  return resolveIntlTag(readLocale(), deviceLanguages());
}

/* Pluralkategorie der aktiven Sprache. Das Katalogformat kennt keine
   ICU-Plurale, und die Sprachen unterscheiden sich stark: Deutsch und Englisch
   haben zwei Formen, Polnisch vier (1 okno / 2–4 okna / 5+ okien / Bruchteile).
   Intl.PluralRules kennt die Regeln bereits — der Katalog hält je Kategorie
   eine Fassung, hier wird nur ausgewählt. */
export type PluralCategory = 'one' | 'two' | 'few' | 'many' | 'other';

export function pluralCategory(count: number): PluralCategory {
  try {
    return new Intl.PluralRules(intlLocale()).select(count) as PluralCategory;
  } catch {
    return count === 1 ? 'one' : 'other';
  }
}
