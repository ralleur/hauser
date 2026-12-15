// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
import { locales, localStorageKey, overwriteGetLocale, type Locale } from '../../paraglide/runtime.js';
import { m } from '../../paraglide/messages.js';
import { FakeBackend, type FakeBackendCatalogItem } from '../adapter/fake-backend.ts';
import { deviceStatus } from '../state/device-status.ts';
import { LIBRARY_SEED_ITEMS } from '../state/library-seed.ts';
import { DEMO_COVERS } from './demo-covers.ts';
import { applyDemoDefaultLocale, demoListTitle, resolveDemoLocale } from './demo-locale.ts';
import { translateDemoNames } from './demo-names.ts';
import { demoResponse, demoTodoSeed, translateDemoReminderTitles, translateDemoStores } from './demo-mode.ts';
import { recordingCommute, recordingEvents } from './recording-data.ts';

vi.mock('./recording-mode.ts', async (original) => ({ ...await original<typeof import('./recording-mode.ts')>(), IS_DEMO: true }));
vi.mock('../state/app.svelte.ts', () => ({ appState: {} }));
vi.mock('../adapter/runtime.svelte.ts', () => ({
  runtime: {
    connectionStatus: 'connected', reported: (id: string) => ({ on: id === 'light.on' }),
    intentStatus: () => null, reconcileEvent: () => null,
  },
}));

afterEach(() => {
  overwriteGetLocale(() => 'de');
  vi.unstubAllGlobals();
});

const samples = {
  de: ['Wohnzimmer', 'Stehlampe', 'Nachtlicht', 'An', 'Aus', 'Rollo links', 'Sonnenblende Mitte', 'Rollo rechts', 'Rollo', 'Sonnenblende', 'Alles klar', 'Wochenmarkt', 'Hafermilch', 'Pflanzen umtopfen', 'Familienfrühstück', 'Teamfrühstück', 'Köln', 'Zähfließender Verkehr', 'Nordwind'],
  en: ['Living room', 'Floor lamp', 'Night light', 'On', 'Off', 'Left blind', 'Center solar screen', 'Right blind', 'Roller blind', 'Solar screen', 'Got it', 'Farmers’ market', 'Oat milk', 'Repot the plants', 'Family breakfast', 'Team breakfast', 'Cologne', 'Slow traffic', 'North Wind'],
  fr: ['Salon', 'Lampadaire', 'Veilleuse', 'Activée', 'Désactivée', 'Store gauche', 'Store solaire central', 'Store droit', 'Store occultant', 'Store solaire', 'Compris', 'Marché de producteurs', 'Lait d’avoine', 'Rempoter les plantes', 'Petit-déjeuner en famille', 'Petit-déjeuner d’équipe', 'Cologne', 'Circulation ralentie', 'Vent du nord'],
  it: ['Soggiorno', 'Piantana', 'Luce notturna', 'Attiva', 'Disattiva', 'Tenda sinistra', 'Tenda filtrante centrale', 'Tenda destra', 'Tenda oscurante', 'Tenda filtrante', 'Capito', 'Mercato contadino', 'Latte d’avena', 'Rinvasare le piante', 'Colazione in famiglia', 'Colazione di squadra', 'Colonia', 'Traffico rallentato', 'Vento del nord'],
  pt: ['Sala', 'Candeeiro de pé', 'Luz de presença', 'Ligada', 'Desligada', 'Estore esquerdo', 'Tela solar central', 'Estore direito', 'Estore', 'Tela solar', 'Entendido', 'Mercado local', 'Bebida de aveia', 'Mudar as plantas de vaso', 'Pequeno-almoço em família', 'Pequeno-almoço de equipa', 'Colónia', 'Trânsito lento', 'Vento norte'],
  pl: ['Salon', 'Lampa stojąca', 'Lampka nocna', 'Wł.', 'Wył.', 'Lewa roleta', 'Środkowa roleta', 'Prawa roleta', 'Roleta', 'Roleta przeciwsłoneczna', 'Rozumiem', 'Targ', 'Napój owsiany', 'Przesadzić rośliny', 'Rodzinne śniadanie', 'Śniadanie zespołu', 'Kolonia', 'Spowolniony ruch', 'Północny wiatr'],
  nl: ['Woonkamer', 'Staande lamp', 'Nachtlampje', 'Aan', 'Uit', 'Linker rolgordijn', 'Middelste zonnescherm', 'Rechter rolgordijn', 'Rolgordijn', 'Zonnescherm', 'Begrepen', 'Boerenmarkt', 'Havermelk', 'Planten verpotten', 'Gezinsontbijt', 'Teamontbijt', 'Keulen', 'Langzaam rijdend verkeer', 'Noordenwind'],
  es: ['Salón', 'Lámpara de pie', 'Luz nocturna', 'Encendido', 'Apagado', 'Persiana izquierda', 'Estor solar central', 'Persiana derecha', 'Persiana', 'Estor solar', 'Entendido', 'Mercado local', 'Bebida de avena', 'Trasplantar las plantas', 'Desayuno en familia', 'Desayuno de equipo', 'Colonia', 'Tráfico lento', 'Viento del norte'],
} satisfies Record<Locale, string[]>;

describe('demo content language', () => {
  it('resolves URL, saved choice, browser languages in order and English fallback', () => {
    expect(resolveDemoLocale('pt', 'pl', ['nl-BE'])).toBe('pt');
    expect(resolveDemoLocale('invalid', 'pl', ['nl-BE'])).toBe('pl');
    expect(resolveDemoLocale(null, 'xx', ['ja-JP', 'NL_be', 'fr-FR'])).toBe('nl');
    expect(resolveDemoLocale(null, null, ['ja-JP', 'fi'])).toBe('en');
    expect(resolveDemoLocale(null, null, [])).toBe('en');
  });

  it.each(locales)('starts in %s with a regional browser preference and renders the synthetic data', async locale => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) });
    vi.stubGlobal('location', { search: '' });
    vi.stubGlobal('navigator', { languages: ['ja-JP', locale + '-CA', 'en-US'] });
    applyDemoDefaultLocale();
    expect(storage.get(localStorageKey)).toBe(locale);
    overwriteGetLocale(() => storage.get(localStorageKey) as Locale);
    const [room, lamp, night, on, off, left, center, right, roll, screen, hint, store, milk, plant, breakfast, team, city, traffic, film] = samples[locale];
    const config = await demoResponse('/api/config', 'GET')!.json();
    expect(JSON.parse(config.values['hmi:shopping-config:v1']).stores[0]).toMatchObject({ label: store, entityId: 'todo.walmart' });
    expect(demoTodoSeed()[0][1][0].title).toBe(milk);
    const reminders = await demoResponse('/api/reminders', 'GET')!.json();
    expect(reminders.items).toContainEqual(expect.objectContaining({ id: 'demo-4', title: 'Mia - ' + plant }));
    const household = await demoResponse('/api/household-config', 'GET')!.json();
    expect(household.rooms[0]).toMatchObject({ id: 'wohnzimmer', name: room });
    expect(household.rooms[0].visibleEntities).toContainEqual(expect.objectContaining({ entityId: 'light.wohnzimmer_fensterlampe', name: lamp }));
    const discovery = await demoResponse('/api/setup/discovery', 'GET')!.json();
    expect(discovery.entities).toContainEqual(expect.objectContaining({ entity_id: 'light.demo_nachtlicht_kinderzimmer', original_name: night }));
    const backend = new FakeBackend(new Map());
    const catalog: FakeBackendCatalogItem[] = [];
    backend.subscribeCatalog(items => catalog.push(...items));
    expect(Object.values(DEMO_COVERS).map(({ entityId }) => catalog.find(item => item.entityId === entityId)?.name)).toEqual([left, center, right]);
    expect([m.studio_roll(), m.studio_screen(), m.demo_hint_done()]).toEqual([roll, screen, hint]);
    const status = (entityId: string) => deviceStatus({ entityId, id: 'lamp', name: lamp, dimmable: false });
    expect([status('light.on'), status('light.off')]).toEqual([on, off]);
    const events = await backend.getCalendarEvents('calendar.familie', new Date(0), new Date('2100-01-01'));
    expect(events[0]).toMatchObject({ id: 'fake-family-1', title: breakfast });
    expect(recordingEvents('calendar.leo')[1].title).toBe('Leo · ' + team);
    const commute = recordingCommute();
    expect(commute.route!.reports[0].title).toBe(traffic + ' · A4');
    expect(commute.config.places!.start.label).toContain(city);
    expect(LIBRARY_SEED_ITEMS.find(item => item.id === 'nordwind')?.title).toBe(film);
  });

  it('switches existing rooms, devices, store labels and reminders through all locales, preserving edits and state', async () => {
    overwriteGetLocale(() => 'en');
    const lights = [
      { entityId: 'light.wohnzimmer_fensterlampe', name: 'Floor lamp' },
      { entityId: 'light.wohnzimmer_esstisch', name: 'My light' },
      { entityId: DEMO_COVERS.left.entityId, name: 'Blinds' },
      { entityId: DEMO_COVERS.middle.entityId, name: 'Center solar screen' },
      { entityId: DEMO_COVERS.right.entityId, name: 'Right blind' },
      { entityId: 'light.custom', name: 'Floor lamp' },
    ];
    const rooms = [
      { id: 'wohnzimmer', name: 'Living room', presence: false, lights },
      { id: 'bad', name: 'My room', presence: true, lights: [] },
    ];
    const stores = [{ id: 'walmart', label: 'Walmart' }, { id: 'tesco', label: 'My shop' }];
    const backend = new FakeBackend(new Map(), 0, undefined, demoTodoSeed());
    await backend.updateTodoItem('todo.walmart', 'demo-a1', true);
    await backend.addTodoItem('todo.walmart', 'Oat milk');
    await backend.renameEntity(DEMO_COVERS.right.entityId, 'Own blind');
    let tasks = [
      { id: 'hmi:family-reminders:demo-4', title: 'Mia - Repot the plants', completed: true },
      { id: 'hmi:family-reminders:demo-1', title: 'Mia - Custom text', completed: false },
      { id: 'own-task', title: 'Mia - Repot the plants', completed: false },
    ];
    for (const locale of locales) {
      overwriteGetLocale(() => locale);
      const [room, lamp, , , , left, center, right, , , , store, milk, plant] = samples[locale];
      translateDemoNames(rooms);
      expect(rooms[0]).toMatchObject({ id: 'wohnzimmer', name: room, presence: false });
      expect(rooms[1]).toMatchObject({ id: 'bad', name: 'My room', presence: true });
      expect(lights.map(item => item.name)).toEqual([lamp, 'My light', left, center, right, 'Floor lamp']);
      backend.subscribeCatalog(items => {
        expect(items.find(item => item.entityId === DEMO_COVERS.left.entityId)?.name).toBe(left);
        expect(items.find(item => item.entityId === DEMO_COVERS.right.entityId)?.name).toBe('Own blind');
      });
      translateDemoStores(stores);
      expect(stores.map(item => item.label)).toEqual([store, 'My shop']);
      const items = await backend.getReminders('todo.walmart');
      expect(items[0]).toMatchObject({ id: 'demo-a1', completed: true, title: milk });
      expect(items.at(-1)!.title).toBe('Oat milk');
      expect(demoListTitle('todo.walmart', { id: 'demo-a1', title: 'My own milk' })).toBe('My own milk');
      tasks = translateDemoReminderTitles(tasks);
      expect(tasks[0]).toMatchObject({ title: 'Mia - ' + plant, completed: true });
      expect(tasks[1].title).toBe('Mia - Custom text');
      expect(tasks[2].title).toBe('Mia - Repot the plants');
    }
  });

  it('preserves completed, edited, added and deleted reminders on later reads in another language', async () => {
    overwriteGetLocale(() => 'en');
    demoResponse('/api/reminders/demo-1/complete', 'POST');
    demoResponse('/api/reminders/demo-2', 'PATCH', JSON.stringify({ title: 'Leo - Mine', due: '2030-01-01' }));
    demoResponse('/api/reminders', 'POST', JSON.stringify({ label: 'Mia', title: 'My reminder' }));
    demoResponse('/api/reminders/demo-6', 'DELETE');
    overwriteGetLocale(() => 'fr');
    const reminders = await demoResponse('/api/reminders', 'GET')!.json();
    expect(reminders.items).toContainEqual(expect.objectContaining({ id: 'demo-1', completed: true, title: 'Mia - ' + m.demo_todo_bike_light() }));
    expect(reminders.items).toContainEqual(expect.objectContaining({ id: 'demo-2', title: 'Leo - Mine', due: '2030-01-01' }));
    expect(reminders.items).toContainEqual(expect.objectContaining({ title: 'Mia - My reminder' }));
    expect(reminders.items).not.toContainEqual(expect.objectContaining({ id: 'demo-6' }));
  });

  it('keeps every catalogue key and placeholder in sync', () => {
    const messages = import.meta.glob<Record<string, string>>('../../../messages/*.json', { eager: true, import: 'default' });
    const placeholders = (locale: Locale) => Object.fromEntries(
      Object.entries(messages[`../../../messages/${locale}.json`]).map(([key, text]) => [key, text.match(/\{\w+\}/g)?.sort() ?? []]),
    );
    const expected = placeholders('en');
    for (const locale of locales) expect(placeholders(locale)).toEqual(expected);
  });
});
