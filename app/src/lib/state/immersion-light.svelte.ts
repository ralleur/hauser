import { SvelteMap } from 'svelte/reactivity';
import type { Spring } from 'svelte/motion';
import type { LightValue } from '../adapter/types.ts';
import {
  loadImmersionLightConfig,
  saveImmersionLightConfig,
  type ImmersionLightPlacement,
} from './immersion-light.ts';

export const immersionLight = $state({
  config: loadImmersionLightConfig(),
});

// Keep the room in sync with the finger even while earlier device reports arrive.
export const dimming = new SvelteMap<string, Spring<number>>();
export function imageLight(entityId: string, value: LightValue | undefined) {
  const preview = dimming.get(entityId);
  if (!preview || !value || value.available === false || value.unknown) return value;
  const brightness = Math.min(100, Math.max(0, preview.current));
  return { ...value, on: brightness > 0, brightness };
}

export function rehydrateImmersionLight(): void {
  immersionLight.config = loadImmersionLightConfig();
}

export function roomLightPlacements(roomId: string | null | undefined): Record<string, ImmersionLightPlacement> {
  return roomId ? immersionLight.config.rooms[roomId] ?? {} : {};
}

export function setLightPlacement(roomId: string, entityId: string, placement: ImmersionLightPlacement): void {
  immersionLight.config = {
    version: 1,
    rooms: {
      ...immersionLight.config.rooms,
      [roomId]: {
        ...(immersionLight.config.rooms[roomId] ?? {}),
        [entityId]: placement,
      },
    },
  };
  saveImmersionLightConfig(immersionLight.config);
}

export function removeLightPlacement(roomId: string, entityId: string): void {
  const room = { ...(immersionLight.config.rooms[roomId] ?? {}) };
  delete room[entityId];
  const rooms = { ...immersionLight.config.rooms };
  if (Object.keys(room).length) rooms[roomId] = room;
  else delete rooms[roomId];
  immersionLight.config = { version: 1, rooms };
  saveImmersionLightConfig(immersionLight.config);
}
