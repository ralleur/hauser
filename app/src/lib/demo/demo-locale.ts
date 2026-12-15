// SPDX-License-Identifier: AGPL-3.0-only
import { m } from '../../paraglide/messages.js';
import {
  baseLocale, locales, localStorageKey, overwriteGetLocale, overwriteSetLocale, toLocale, type Locale,
} from '../../paraglide/runtime.js';

export function resolveDemoLocale(requested: string | null, saved: string | null, languages: readonly string[]): Locale {
  const choice = toLocale(requested) ?? toLocale(saved);
  if (choice) return choice;
  for (const language of languages) {
    const locale = toLocale(language.split(/[-_]/)[0]);
    if (locale) return locale;
  }
  return baseLocale;
}

/** Run before the first catalogue lookup, including the badge and the setup wizard. */
export function applyDemoDefaultLocale(): void {
  let saved: string | null = null;
  try { saved = localStorage.getItem(localStorageKey); } catch { /* private browsing */ }
  let locale = resolveDemoLocale(new URLSearchParams(location.search).get('lang'), saved,
    navigator.languages?.length ? navigator.languages : [navigator.language]);
  try {
    localStorage.setItem(localStorageKey, locale);
  } catch {
    // Keep an embedded tour operable even when the frame has no storage access.
    overwriteGetLocale(() => locale);
    overwriteSetLocale(next => { locale = next; });
  }
}

export type DemoMessage = (inputs?: {}, options?: { locale?: Locale }) => string;

/** A seed ID alone does not prove that the visitor left the original text intact. */
export function demoLabel(current: string, message: DemoMessage | undefined, previous?: string): string {
  if (!message) return current;
  return current === previous || locales.some(locale => message({}, { locale }) === current)
    ? message() : current;
}

// Never translate an entity ID. Older builds used the names of retail chains.
export const demoStores = [
  { id: 'walmart', label: m.demo_store_market, previous: 'Walmart' },
  { id: 'carrefour', label: m.demo_store_deli, previous: 'Carrefour' },
  { id: 'tesco', label: m.demo_store_drugstore, previous: 'Tesco' },
] as const;

export const demoListNames: Record<string, DemoMessage> = {
  'todo.einkaufsliste': m.nav_shopping,
  'todo.haushalt': m.quick_household,
  ...Object.fromEntries(demoStores.map(store => ['todo.' + store.id, store.label])),
};

export const demoListItems: Record<string, Record<string, DemoMessage>> = {
  'todo.walmart': { 'demo-a1': m.demo_shop_oat_milk, 'demo-a2': m.demo_shop_tomatoes, 'demo-a3': m.demo_shop_bread },
  'todo.carrefour': { 'demo-r1': m.demo_shop_coffee, 'demo-r2': m.demo_shop_parmesan, 'demo-r3': m.demo_shop_olive_oil },
  'todo.tesco': { 'demo-d1': m.demo_shop_toothpaste, 'demo-d2': m.demo_shop_detergent },
  'todo.einkaufsliste': { 'fake-r-1': m.demo_shop_milk_butter, 'fake-r-2': m.demo_shop_gift, 'fake-r-3': m.demo_shop_batteries },
  'todo.haushalt': { 'fake-r-4': m.demo_todo_bill, 'fake-r-5': m.demo_todo_water },
};

export function demoListTitle(source: string, item: { id: string; title: string }): string {
  return demoLabel(item.title, demoListItems[source]?.[item.id]);
}

export const demoDiscoveryNames: Record<string, DemoMessage> = {
  'fan.demo_ventilator_wohnzimmer': m.demo_device_fan,
  'vacuum.demo_staubsauger': m.cat_vacuum,
  'lock.demo_haustuer': m.demo_device_front_door,
  'humidifier.demo_befeuchter_schlafzimmer': m.cat_humidifier,
  'water_heater.demo_warmwasser': m.cat_water_heater,
  'valve.demo_gartenwasser': m.demo_device_garden,
  'lawn_mower.demo_maehroboter': m.cat_mower,
  'alarm_control_panel.demo_alarmanlage': m.cat_alarm,
  'input_number.demo_nachtabsenkung': m.demo_device_setback,
  'input_select.demo_hausmodus': m.demo_device_mode,
  'input_button.demo_klingel': m.demo_device_doorbell,
  'switch.steckdose_wohnzimmer_regal': m.demo_device_socket,
  'light.flur_deckenlicht': m.demo_device_hall_light,
  'light.demo_stehlampe': m.demo_device_kugel_fenster,
  'sensor.demo_aussentemperatur': m.weather_source_temperature,
  'climate.demo_buero': m.demo_device_office,
};
