// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMMAND_TIMEOUT_MS } from '../adapter/overlay.ts';
import type { LightValue } from '../adapter/types.ts';
import { watchLampActions, type LampAction, type PresentationLamp } from './presentation-lamp.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('guided demo lamp confirmations', () => {
  it('uses the single-device paths and actual fake echoes, including reverse order, dim and switch-off', async () => {
    vi.stubEnv('VITE_DEMO', '1');
    const { runtime, setBackend } = await import('../adapter/runtime.svelte.ts');
    const { FakeBackend } = await import('../adapter/fake-backend.ts');
    const { appState } = await import('../state/app.svelte.ts');
    const { tapDevice } = await import('../state/device-tap.ts');
    const { setBrightness } = await import('../state/commands.ts');
    const { demoSeeds } = await import('./recording-mode.ts');
    const room = appState.rooms.find(room => room.id === 'wohnzimmer')!;
    const floor = room.lights.find(device => device.entityId === 'light.wohnzimmer_fensterlampe')!;
    const tv = room.lights.find(device => device.entityId === 'light.wohnzimmer_tv')!;
    const ids = new Map([[floor.entityId, 'read'], [tv.entityId, 'tv']]);
    const fake = new FakeBackend(new Map([...ids.keys()].map(id => [id, { on: false, brightness: 75 }])), 40, []);
    setBackend(fake);
    vi.useFakeTimers();
    const results: LampAction[] = [];
    demoSeeds.presentationLamp = watchLampActions(entityId => {
      const lightId = ids.get(entityId);
      if (!lightId) return;
      return { entityId, lightId, name: lightId, dimmable: true, ...runtime.reported(entityId) as LightValue };
    }, action => results.push(action));
    try {
      for (const [first, second] of [[floor, tv], [tv, floor]]) {
        tapDevice(room.id, first, 'image');
        expect(results.at(-1)).toMatchObject({ phase: 'pending', lightId: ids.get(first.entityId) });
        expect(runtime.reported(first.entityId)).toMatchObject({ on: false });
        await vi.advanceTimersByTimeAsync(40);
        expect(results.at(-1)).toMatchObject({ phase: 'confirmed', on: true, lightId: ids.get(first.entityId) });
        tapDevice(room.id, second, 'tile');
        await vi.advanceTimersByTimeAsync(40);
        expect(results.at(-1)).toMatchObject({ phase: 'confirmed', on: true, lightId: ids.get(second.entityId) });
        tapDevice(room.id, first, 'image');
        await vi.advanceTimersByTimeAsync(40);
        expect(results.at(-1)).toMatchObject({ phase: 'confirmed', on: false, lightId: ids.get(first.entityId) });
        expect(runtime.reported(second.entityId)).toMatchObject({ on: true });
        setBrightness(room.id, second.id, 38);
        await vi.advanceTimersByTimeAsync(40);
        expect(results.at(-1)).toMatchObject({ phase: 'confirmed', kind: 'dim', brightness: 38 });
        tapDevice(room.id, second, 'tile');
        await vi.advanceTimersByTimeAsync(40);
      }
      const count = results.length;
      // A scene uses the same service but does not signal a manual action.
      runtime.dispatch({ domain: 'light', entityId: floor.entityId, service: 'turn_on', data: {}, queuedAt: Date.now() }, { on: true });
      await vi.advanceTimersByTimeAsync(40);
      expect(results).toHaveLength(count);
      fake.force(floor.entityId, 'contradict');
      tapDevice(room.id, floor, 'image');
      await vi.advanceTimersByTimeAsync(40);
      expect(results.at(-1)?.phase).toBe('failed');
      fake.force(floor.entityId, 'drop');
      tapDevice(room.id, floor, 'image');
      await vi.advanceTimersByTimeAsync(COMMAND_TIMEOUT_MS);
      expect(results.at(-1)?.phase).toBe('failed');
    } finally {
      demoSeeds.presentationLamp.cancel();
      delete demoSeeds.presentationLamp;
    }
  });

  it('ignores initial state, unbound devices, unchanged dimming, unrelated or late echoes and cancelled requests', () => {
    vi.useFakeTimers();
    const lamp: PresentationLamp = { entityId: 'light.night', lightId: 'night', name: 'Night light', on: true, dimmable: true, brightness: 55 };
    const results: LampAction[] = [];
    const watcher = watchLampActions(id => id === lamp.entityId ? lamp : undefined, action => results.push(action));
    const before = { on: false, brightness: 55 };
    watcher.echo(lamp.entityId, 1, before);
    watcher.command('cover.left', 2, true);
    watcher.command('light.unbound', 3, true);
    watcher.command(lamp.entityId, 4, true, 55);
    expect(results).toEqual([]);
    watcher.command(lamp.entityId, 5, false);
    watcher.command(lamp.entityId, 6, true);
    watcher.echo(lamp.entityId, 5, before);
    watcher.echo('light.other', 6, before);
    expect(results.map(action => action.phase)).toEqual(['pending', 'pending']);
    watcher.echo(lamp.entityId, 6, before);
    expect(results.at(-1)).toMatchObject({ phase: 'confirmed', lightId: 'night', on: true });
    watcher.command(lamp.entityId, 7, false);
    watcher.cancel();
    lamp.on = false;
    watcher.echo(lamp.entityId, 7, { ...before, on: true });
    vi.advanceTimersByTime(COMMAND_TIMEOUT_MS);
    expect(results).toHaveLength(4);
  });
});
