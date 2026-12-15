/* SPDX-License-Identifier: AGPL-3.0-only */
import { m } from '../../paraglide/messages.js';
import { appState } from './app.svelte.ts';
import { runtime } from '../adapter/runtime.svelte.ts';
import type { CoverValue } from '../adapter/types.ts';
import { cloneDeviceConfig } from './device-config.ts';
import { deviceManager, updateConfig } from './device-manager.svelte.ts';

function confirmCoverMovement(entityId: string, service: string, target?: number): boolean {
  const name = appState.rooms.flatMap((room) => room.lights).find((device) => device.entityId === entityId)?.name ?? entityId;
  const action = service.startsWith('open_') ? m.dev_open() : m.dev_close();
  const label = service === 'set_cover_position' ? `${m.dev_position()} ${target} %`
    : service === 'set_cover_tilt_position' ? `${m.dev_tilt()} ${target} %`
    : service.endsWith('_tilt') ? `${m.dev_tilt()} – ${action}` : action;
  return window.confirm(`${name}\n${label}?`);
}

/* ── Rollo/Jalousie und Ventil (R28) ──
   Auf/Zu/Stopp sind Fahrbefehle: optimistisch wird nur die Richtung
   angenommen, die Endlage meldet das Gerät. */
export function toggleCover(entityId: string, domain: 'cover' | 'valve'): void {
  const current = runtime.merged(entityId) as CoverValue | undefined;
  const action = current?.moving && current.supportsStop ? 'stop' : current?.on ? 'close' : 'open';
  coverCommand(entityId, domain, action);
}

function dispatchCoverCommand(
  entityId: string,
  domain: 'cover' | 'valve',
  service: string,
  data: { position?: number; tilt_position?: number },
  patch: Partial<CoverValue>,
): void {
  const { devices, groups } = deviceManager.config;
  if (domain === 'cover') {
    const current = runtime.reported(entityId) as CoverValue | undefined;
    if (runtime.connectionStatus !== 'connected' || !current || current.available === false) return;
    if ((service === 'set_cover_position' && (!current.supportsPosition || current.measuredPosition == null))
        || (service === 'open_cover' && !current.supportsOpen)
        || (service === 'close_cover' && !current.supportsClose)
        || (service === 'stop_cover' && !current.supportsStop)
        || (service === 'set_cover_tilt_position' && (!current.supportsTilt || current.tiltUnknown))
        || (service.endsWith('_tilt') && !current.supportsTiltButtons)) return;
  }
  if (domain === 'cover' && service !== 'stop_cover'
      && (devices[entityId]?.coverConfirm || groups[entityId]?.members.some((id) => devices[id]?.coverConfirm))
      && !confirmCoverMovement(entityId, service, data.position ?? data.tilt_position)) return;
  runtime.dispatch({ entityId, domain, service, data, queuedAt: Date.now() }, patch);
}

export function coverCommand(entityId: string, domain: 'cover' | 'valve', action: 'open' | 'close' | 'stop'): void {
  const noun = domain === 'cover' ? 'cover' : 'valve';
  const service = `${action}_${noun}`;
  // Nur die Richtung wird angenommen; ob das Gerät „opening" meldet oder
  // gleich „open", entscheidet es selbst — sonst bliebe der Intent hängen.
  const patch: Partial<CoverValue> = action === 'stop' ? {} : { on: action === 'open' };
  dispatchCoverCommand(entityId, domain, service, {}, patch);
}
export function setCoverPosition(entityId: string, domain: 'cover' | 'valve', pct: number): void {
  if (!Number.isFinite(pct)) return;
  const position = Math.min(100, Math.max(0, Math.round(pct)));
  const service = domain === 'cover' ? 'set_cover_position' : 'set_valve_position';
  dispatchCoverCommand(entityId, domain, service, { position }, { position, on: position > 0 });
}
export function setCoverTilt(entityId: string, pct: number): void {
  const tilt_position = Math.min(100, Math.max(0, Math.round(pct)));
  dispatchCoverCommand(entityId, 'cover', 'set_cover_tilt_position', { tilt_position }, { tilt: tilt_position });
}

/* Lamellen, die nur auf- und zugehen (ohne Neigungswert). */
export function coverTiltCommand(entityId: string, action: 'open' | 'close'): void {
  dispatchCoverCommand(entityId, 'cover', `${action}_cover_tilt`, {}, { tilt: action === 'open' ? 100 : 0 });
}

export function setCoverFabric(entityId: string, fabric: 'roll' | 'screen'): void {
  const config = cloneDeviceConfig(deviceManager.config);
  const entry = config.devices[entityId] ?? {};
  entry.coverFabric = fabric;
  config.devices[entityId] = entry;
  updateConfig(config);
}
