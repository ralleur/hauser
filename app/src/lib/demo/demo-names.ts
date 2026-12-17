// SPDX-License-Identifier: AGPL-3.0-only
import { m } from '../../paraglide/messages.js';
import demoHouseholdConfig from '../../../config/households/current-v1.json';
import { IS_DEMO } from './recording-mode.ts';
import { demoDiscoveryNames, demoLabel, type DemoMessage } from './demo-locale.ts';
import { DEMO_COVERS, DEMO_MOTORS } from './demo-covers.ts';

export const DEMO_ROOM_NAMES: Record<string, DemoMessage> = {
  wohnzimmer: m.demo_room_wohnzimmer, kinderzimmer: m.demo_room_kinderzimmer,
  schlafzimmer: m.demo_room_schlafzimmer, bad: m.demo_room_bad,
  kueche: m.demo_room_kueche, flur: m.demo_room_flur,
};

export const DEMO_ENTITY_NAMES: Record<string, DemoMessage> = {
  ...demoDiscoveryNames,
  ...Object.fromEntries(DEMO_MOTORS.map(cover => [cover.entityId, cover.label])),
  'light.wohnzimmer_kugellampen': m.demo_device_kugellampen,
  'light.wohnzimmer_esstisch': m.demo_device_esstisch,
  'light.wohnzimmer_tv': m.demo_device_kugel_tv,
  'light.wohnzimmer_fensterlampe': m.demo_device_kugel_fenster,
  'light.schlafzimmer_bett': m.demo_device_bett,
  'light.bad_spiegel': m.demo_device_spiegel,
  'light.kueche_ledleiste': m.demo_cabinet_strip,
  'light.flur_deckenlicht': m.demo_device_deckenlampe,
  'light.demo_spiegel_led': m.demo_mirror_led,
  'light.demo_flurlampe': m.demo_table_lamp,
  'light.schlafzimmer_schreibtisch': m.demo_device_deckenlampe,
  'light.demo_nachtlicht_kinderzimmer': m.demo_device_nachtlicht,
  'light.demo_deckenlampe_kinderzimmer': m.demo_device_deckenlampe,
};

export const DEMO_LOAD_NAMES: Record<string, DemoMessage> = {
  load_1: m.demo_load_channel_one, load_2: m.demo_load_channel_two,
  load_3: m.settings_laundry_washer, load_4: m.demo_load_desk, load_5: m.demo_load_bath,
  load_6: m.demo_load_bedroom, load_7: m.demo_load_shelf, load_8: m.demo_load_sofa,
  load_9: m.demo_load_glass, load_10: m.demo_load_sink, load_11: m.demo_load_jamie,
  load_12: m.demo_load_zigbee, load_13: m.settings_laundry_dryer, load_14: m.demo_load_coffee,
};

type Device = { entityId: string; name: string };
type DemoRoom = { id: string; name: string; presence: boolean; lights: Device[] };

export function translateDemoDevices(devices: Device[]): void {
  if (!IS_DEMO) return;
  for (const device of devices) {
    const { entityId, name } = device;
    const message = DEMO_ENTITY_NAMES[entityId];
    // Older builds stored these overrides rather than deriving them from the catalogue.
    if (entityId === DEMO_COVERS.left.entityId && ['Rollo Wohnzimmer', 'Rollo', 'Blinds'].includes(name)) {
      device.name = message();
    } else {
      const previous = entityId === 'fan.demo_ventilator_wohnzimmer' ? 'Ventilator Wohnzimmer'
        : entityId === 'light.wohnzimmer_fensterlampe' ? 'Kugellampe Fenster' : undefined;
      device.name = demoLabel(name, message, previous);
    }
  }
}

/** Update only known seeds. Presence, climate and all reported device values stay untouched. */
export function translateDemoNames(rooms: DemoRoom[]): void {
  if (!IS_DEMO) return;
  for (const room of rooms) {
    room.name = demoLabel(room.name, DEMO_ROOM_NAMES[room.id]);
    translateDemoDevices(room.lights);
  }
}

export function translateDemoLoads(loads: readonly { entityId: string; label: string; group?: string }[]): void {
  if (!IS_DEMO) return;
  for (const load of loads) {
    const sample = demoHouseholdConfig.energy.sensors.consumptionPower.find(entry => entry.entityId === load.entityId);
    if (!sample) continue;
    load.label = demoLabel(load.label, DEMO_LOAD_NAMES[sample.id], sample.name);
    if (load.group && sample.group) load.group = demoLabel(load.group, m.demo_load_switches, sample.group);
  }
}

export function applyDemoNames(rooms: DemoRoom[]): void {
  if (!IS_DEMO) return;
  translateDemoNames(rooms);
  const present = new Set(['wohnzimmer', 'kueche']);
  const climate: Readonly<Record<string, { target: number; current: number }>> = {
    wohnzimmer: { target: 21, current: 23.5 },
    schlafzimmer: { target: 18, current: 22.5 },
    bad: { target: 21, current: 22 },
  };
  const store = (window as unknown as {
    __hmi?: { runtime?: { store?: {
      get: (entityId: string) => { value?: unknown } | undefined;
      set: (entityId: string, value: unknown) => void;
    } } };
  }).__hmi?.runtime?.store;
  const merge = (entityId: string, value: Record<string, unknown>) => {
    const current = store?.get(entityId)?.value;
    store?.set(entityId, {
      ...(current && typeof current === 'object' && !Array.isArray(current) ? current : {}),
      ...value,
    });
  };

  for (const item of rooms) {
    item.presence = present.has(item.id);

    const configured = demoHouseholdConfig.rooms.find(({ id }) => id === item.id);
    const climateEntity = configured?.visibleEntities.find(({ role }) => role === 'climate');
    if (climateEntity && climate[item.id]) {
      merge(climateEntity.entityId, { ...climate[item.id], hvac: 'heat' });
    }
  }
}
