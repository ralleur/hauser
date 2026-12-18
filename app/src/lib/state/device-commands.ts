/* SPDX-License-Identifier: AGPL-3.0-only */
import { runtime } from '../adapter/runtime.svelte.ts';
import { demoSeeds } from '../demo/recording-mode.ts';
import type { AlarmValue, LockValue, SwitchValue, TimerValue, VacuumValue } from '../adapter/types.ts';
import type { Light } from './app.svelte.ts';
import { toggleCover } from './cover-commands.ts';

export function toggleDevice(device: Light): void {
  const domain = device.domain || 'light';
  const entityId = device.entityId;
  /* Die Kachel trägt ihr HA-Ziel bereits. Unter Unruhe kann ihre alte
     Raumzuordnung noch ausblenden, während das Gerät schon umgezogen ist
     (Stresshaus #44/#45). Wie bei Schaltern das konkrete Ziel verwenden. */
  // Domänen mit eigenem Service-Satz (R28): der Tap auf die Kachel ist die
  // Hauptaktion, die Detail-Ebene kennt den Rest.
  if (domain === 'cover' || domain === 'valve') return toggleCover(entityId, domain);
  if (domain === 'vacuum') {
    const cur = runtime.merged(entityId) as VacuumValue | undefined;
    return vacuumCommand(entityId, cur?.on ? 'return_to_base' : 'start');
  }
  if (domain === 'lawn_mower') {
    const cur = runtime.merged(entityId) as { on?: boolean } | undefined;
    return mowerCommand(entityId, cur?.on ? 'dock' : 'start_mowing');
  }
  if (domain === 'lock') {
    const cur = runtime.merged(entityId) as LockValue | undefined;
    return lockCommand(entityId, cur?.locked ? 'unlock' : 'lock');
  }
  if (domain === 'button' || domain === 'input_button') return pressButton(entityId, domain);
  const cur = runtime.merged(entityId) as SwitchValue | undefined;
  const next: SwitchValue = { on: !cur?.on };
  const commandId = runtime.dispatch(
    { entityId, domain, service: next.on ? 'turn_on' : 'turn_off', data: {}, queuedAt: Date.now() },
    next,
  );
  if (import.meta.env.VITE_DEMO === '1' && domain === 'light' && commandId !== undefined)
    demoSeeds.presentationLamp?.command(entityId, commandId, next.on);
}

/* ── Staubsauger (R28) ── */
export type VacuumAction = 'start' | 'pause' | 'stop' | 'return_to_base' | 'locate';
export function vacuumCommand(entityId: string, action: VacuumAction): void {
  const patch: Partial<VacuumValue> = action === 'start' ? { on: true, state: 'cleaning' }
    : action === 'pause' ? { state: 'paused' }
    : action === 'stop' ? { on: false }
    : action === 'return_to_base' ? { state: 'returning' }
    : {};
  runtime.dispatch({ entityId, domain: 'vacuum', service: action, data: {}, queuedAt: Date.now() }, patch);
}
export function setVacuumFanSpeed(entityId: string, fanSpeed: string): void {
  runtime.dispatch(
    { entityId, domain: 'vacuum', service: 'set_fan_speed', data: { fan_speed: fanSpeed }, queuedAt: Date.now() },
    { fanSpeed },
  );
}

/* ── Schloss (R28): `open` ist der Türöffner, kein Dauerzustand. ── */
export function lockCommand(entityId: string, action: 'lock' | 'unlock' | 'open'): void {
  const patch: Partial<LockValue> = action === 'lock' ? { locked: true }
    : action === 'unlock' ? { locked: false }
    : {};
  runtime.dispatch({ entityId, domain: 'lock', service: action, data: {}, queuedAt: Date.now() }, patch);
}

/* ── Befeuchter (R28) ── */
export function setHumidifierTarget(entityId: string, pct: number): void {
  const humidity = Math.round(pct);
  runtime.dispatch(
    { entityId, domain: 'humidifier', service: 'set_humidity', data: { humidity }, queuedAt: Date.now() },
    { target: humidity },
  );
}
export function setHumidifierMode(entityId: string, mode: string): void {
  runtime.dispatch(
    { entityId, domain: 'humidifier', service: 'set_mode', data: { mode }, queuedAt: Date.now() },
    { mode },
  );
}

/* ── Warmwasser (R28) ── */
export function setWaterHeaterTarget(entityId: string, value: number): void {
  const temperature = Math.round(value * 2) / 2;
  runtime.dispatch(
    { entityId, domain: 'water_heater', service: 'set_temperature', data: { temperature }, queuedAt: Date.now() },
    { target: temperature },
  );
}
export function setWaterHeaterMode(entityId: string, mode: string): void {
  runtime.dispatch(
    { entityId, domain: 'water_heater', service: 'set_operation_mode', data: { operation_mode: mode }, queuedAt: Date.now() },
    { mode, on: mode !== 'off' },
  );
}
export function setWaterHeaterOn(entityId: string, on: boolean): void {
  runtime.dispatch(
    { entityId, domain: 'water_heater', service: on ? 'turn_on' : 'turn_off', data: {}, queuedAt: Date.now() },
    { on },
  );
}

/* ── Mähroboter (R28) ── */
export function mowerCommand(entityId: string, action: 'start_mowing' | 'pause' | 'dock'): void {
  const patch = action === 'start_mowing' ? { on: true, state: 'mowing' }
    : action === 'pause' ? { state: 'paused' }
    : { on: false };
  runtime.dispatch({ entityId, domain: 'lawn_mower', service: action, data: {}, queuedAt: Date.now() }, patch);
}

/* ── Alarmanlage (R28): der Code geht mit, wenn das Gerät einen verlangt. ── */
export type AlarmAction = 'disarm' | 'arm_home' | 'arm_away' | 'arm_night' | 'arm_vacation' | 'arm_custom_bypass';
export function alarmCommand(entityId: string, action: AlarmAction, code: string | null): void {
  const target = action === 'disarm' ? 'disarmed' : `armed_${action.slice(4)}`;
  const patch: Partial<AlarmValue> = { state: target };
  runtime.dispatch(
    { entityId, domain: 'alarm_control_panel', service: `alarm_${action}`, data: code ? { code } : {}, queuedAt: Date.now() },
    patch,
  );
}

/* ── Zahl, Auswahl, Taster (R28) ── */
export function setNumberValue(entityId: string, domain: 'number' | 'input_number', value: number): void {
  runtime.dispatch(
    { entityId, domain, service: 'set_value', data: { value }, queuedAt: Date.now() },
    { value },
  );
}
export function selectOption(entityId: string, domain: 'select' | 'input_select', option: string): void {
  runtime.dispatch(
    { entityId, domain, service: 'select_option', data: { option }, queuedAt: Date.now() },
    { option },
  );
}
export function pressButton(entityId: string, domain: 'button' | 'input_button'): void {
  runtime.dispatch({ entityId, domain, service: 'press', data: {}, queuedAt: Date.now() }, {});
}

export function timerCommand(entityId: string, service: 'start' | 'cancel', durationMinutes?: number): void {
  const state = service === 'start' ? 'active' : 'idle';
  const data = service === 'start' && durationMinutes !== undefined ? { duration: durationMinutes * 60 } : {};
  runtime.dispatch({ entityId, domain: 'timer', service, data, queuedAt: Date.now() }, { state } satisfies Partial<TimerValue>);
}
