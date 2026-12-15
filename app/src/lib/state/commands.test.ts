import { pressRemoteKey, remoteEntityFor } from './remote-keys.ts';
import { describe, expect, it, vi } from 'vitest';
import { runtime } from '../adapter/runtime.svelte.ts';
import { mergePatch } from '../adapter/overlay.ts';
import { coverCommand, setCoverPosition } from './cover-commands.ts';
import { timerCommand, toggleDevice } from './device-commands.ts';
import { haToValue } from '../adapter/ha-entities.ts';
import type { Light } from './app.svelte.ts';
import { parseDeviceConfig } from './device-config.ts';
import { deviceManager } from './device-manager.svelte.ts';
import { phoneActionConfig, togglePhoneAction } from './phone-action.svelte.ts';
import { HOSTILE_LIGHT_TAPS } from '../stresshaus/hostile-home.ts';
import {
  mergedLight,
  setColor,
  setColorTemp,
  hexToRgb,
  shouldConfirmHomeOff,
  toggleVacationMode,
  vacationModeActive,
} from './commands.ts';

it('erkennt aktive und pausierte HA-Timer und startet oder bricht sie über den Timer-Dienst ab', () => {
  const entityId = 'timer.bad';
  const end = '2026-11-29T21:00:00+00:00';
  expect(haToValue(entityId, { state: 'active', attributes: { finishes_at: end, duration: '0:05:00' } }))
    .toEqual({ state: 'active', finishesAt: Date.parse(end), remaining: '0:05:00' });
  expect(haToValue(entityId, { state: 'paused', attributes: { remaining: '0:02:00' } }))
    .toEqual({ state: 'paused', finishesAt: null, remaining: '0:02:00' });
  const dispatch = vi.spyOn(runtime, 'dispatch').mockImplementation(() => {});
  try {
    timerCommand(entityId, 'start');
    timerCommand(entityId, 'start', 7);
    timerCommand(entityId, 'cancel');
    expect(dispatch.mock.calls.map(([command, optimistic]) => [command.domain, command.service, command.data, optimistic])).toEqual([
      ['timer', 'start', {}, { state: 'active' }],
      ['timer', 'start', { duration: 420 }, { state: 'active' }],
      ['timer', 'cancel', {}, { state: 'idle' }],
    ]);
  } finally {
    dispatch.mockRestore();
  }
});

describe('Bewegungsbestätigung für Rollos und Fenster', () => {
  it('wartet bei geschützten Fahrbefehlen auf Zustimmung und sendet Stopp direkt', async () => {
    const entityId = 'cover.dachfenster';
    const groupId = 'group.dachfenster';
    const position = haToValue(entityId,{
      state:'open',attributes:{current_position:60,supported_features:15},
    });
    const connection = vi.spyOn(runtime, 'connectionStatus', 'get').mockReturnValue('connected');
    const merged = vi.spyOn(runtime, 'merged').mockReturnValue(position);
    const reported = vi.spyOn(runtime, 'reported').mockReturnValue(position);
    const config = deviceManager.config;
    const phoneActionEntity = phoneActionConfig.entityId;
    phoneActionConfig.entityId = entityId;
    deviceManager.config = parseDeviceConfig(JSON.stringify({
      version: 1,
      devices: { [entityId]: { coverConfirm: true } },
      groups: { [groupId]: { category: 'cover', roomId: 'bad', origin: entityId, members: [entityId, 'cover.rollo'] } },
    }));
    const confirm = vi.fn().mockReturnValue(false);
    vi.stubGlobal('window', { confirm });
    const dispatch = vi.spyOn(runtime, 'dispatch').mockImplementation(() => {});
    try {
      coverCommand(entityId, 'cover', 'open');
      setCoverPosition(groupId, 'cover', 45);
      togglePhoneAction();
      await vi.dynamicImportSettled();
      expect(confirm).toHaveBeenCalledTimes(3);
      expect(dispatch).not.toHaveBeenCalled();

      coverCommand(entityId, 'cover', 'stop');
      coverCommand('cover.freies_rollo', 'cover', 'close');
      expect(confirm).toHaveBeenCalledTimes(3);

      confirm.mockReturnValue(true);
      setCoverPosition(entityId, 'cover', 45);
      expect(dispatch.mock.calls.map(([command]) => command.service)).toEqual([
        'stop_cover', 'close_cover', 'set_cover_position',
      ]);
    } finally {
      dispatch.mockRestore();
      vi.unstubAllGlobals();
      merged.mockRestore();
      reported.mockRestore();
      connection.mockRestore();
      deviceManager.config = config;
      phoneActionConfig.entityId = phoneActionEntity;
    }
  });
});

describe('Stresshaus #44/#45: Lampenkachel während einer neuen Raumzuordnung', () => {
  it.each(HOSTILE_LIGHT_TAPS)('$roomId: schaltet das HA-Ziel der noch sichtbaren Kachel', ({ id, entityId }) => {
    const before = { on: false, brightness: 63, colorTemp: 3000, color: null };
    const merged = vi.spyOn(runtime, 'merged').mockReturnValue(before);
    const dispatch = vi.spyOn(runtime, 'dispatch').mockImplementation(() => {});
    try {
      toggleDevice({ id, entityId, domain: 'light' } as Light);
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({ entityId, domain: 'light', service: 'turn_on' }),
        expect.objectContaining({ on: true }),
      );
      expect(mergePatch(before, dispatch.mock.calls[0][1])).toEqual({ ...before, on: true });
    } finally { dispatch.mockRestore(); merged.mockRestore(); }
  });
});

describe('Light detail commands', () => {
  it('hexToRgb wandelt #rrggbb in HA rgb_color um', () => {
    expect(hexToRgb('#1a2b3c')).toEqual([26, 43, 60]);
    expect(hexToRgb('ff8000')).toEqual([255, 128, 0]);
  });

  it('setColorTemp dispatcht Kelvin und wechselt zurück in den Weißmodus', () => {
    setColor('wohnzimmer', 'kugellampen', '#ff0000');
    setColorTemp('wohnzimmer', 'kugellampen', 4200);

    expect(mergedLight('wohnzimmer', 'kugellampen')).toMatchObject({
      on: true,
      colorTemp: 4200,
      color: null,
    });
  });

  it('setColor dispatcht rgb_color als Farbmodus und schaltet das Licht ein', () => {
    setColor('wohnzimmer', 'kugellampen', '#1a2b3c');

    expect(mergedLight('wohnzimmer', 'kugellampen')).toMatchObject({
      on: true,
      color: '#1a2b3c',
    });
  });
});

describe('Mobiler Aus-Button', () => {
  it('fragt nur vor der konfigurierten lokalen Uhrzeit nach', () => {
    expect(shouldConfirmHomeOff(new Date(2026, 0, 1, 21, 59), '22:00')).toBe(true);
    expect(shouldConfirmHomeOff(new Date(2026, 0, 1, 22, 0), '22:00')).toBe(false);
    expect(shouldConfirmHomeOff(new Date(2026, 0, 1, 12, 0), null)).toBe(false);
  });
});

describe('Mobiler Urlaubsmodus', () => {
  it('schaltet den zentralen Modus in beide Richtungen', () => {
    const dispatch = vi.spyOn(runtime, 'dispatch');

    expect(vacationModeActive()).toBe(false);
    toggleVacationMode();
    expect(vacationModeActive()).toBe(true);
    expect(dispatch).toHaveBeenLastCalledWith(
      expect.objectContaining({ domain: 'switch', service: 'turn_on' }),
      { on: true },
    );

    toggleVacationMode();
    expect(vacationModeActive()).toBe(false);
    expect(dispatch).toHaveBeenLastCalledWith(
      expect.objectContaining({ domain: 'switch', service: 'turn_off' }),
      { on: false },
    );

    dispatch.mockRestore();
  });
});

describe('Fernbedienung eines Fernsehers', () => {
  it('findet das remote-Geschwister eines Medienspielers und sonst nichts', () => {
    const known = [{ entityId: 'media_player.apple_tv' }, { entityId: 'remote.apple_tv' }, { entityId: 'remote.soundbar_x' }];
    expect(remoteEntityFor('media_player.apple_tv', known)).toBe('remote.apple_tv');
    expect(remoteEntityFor('media_player.soundbar', known)).toBeNull();
    expect(remoteEntityFor('remote.apple_tv', known)).toBeNull();
  });

  it('schickt „Zurück" als menu, alles andere unverändert', () => {
    const dispatch = vi.spyOn(runtime, 'dispatch').mockImplementation(() => {});
    pressRemoteKey('remote.apple_tv', 'back');
    pressRemoteKey('remote.apple_tv', 'select');
    expect(dispatch.mock.calls.map(([cmd]) => [cmd.domain, cmd.service, cmd.data])).toEqual([
      ['remote', 'send_command', { command: 'menu' }],
      ['remote', 'send_command', { command: 'select' }],
    ]);
    dispatch.mockRestore();
  });
});

it('unbekannte, offline oder reine Auf/Zu-Geräte erhalten keine Positions- oder Stoppbefehle',()=>{
  const id='cover.test_position';
  const connection=vi.spyOn(runtime,'connectionStatus','get').mockReturnValue('connected');
  const reported=vi.spyOn(runtime,'reported');
  const dispatch=vi.spyOn(runtime,'dispatch').mockImplementation(()=>{});
  try {
    for(const v of [undefined,haToValue(id,{state:'unavailable',attributes:{supported_features:15}}),
      haToValue(id,{state:'open',attributes:{current_position:40,supported_features:3}})]) {
      reported.mockReturnValue(v);
      setCoverPosition(id,'cover',70);
      coverCommand(id,'cover','stop');
    }
    expect(dispatch).not.toHaveBeenCalled();
    coverCommand(id,'cover','close');
    expect(dispatch).toHaveBeenCalledTimes(1);
    connection.mockReturnValue('disconnected');
    coverCommand(id,'cover','close');
    expect(dispatch).toHaveBeenCalledTimes(1);
  } finally {connection.mockRestore();reported.mockRestore();dispatch.mockRestore();}
});
