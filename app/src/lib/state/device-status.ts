// SPDX-License-Identifier: AGPL-3.0-only
import { m } from '../../paraglide/messages.js';
import { runtime } from '../adapter/runtime.svelte.ts';
import type { CoverValue, LightValue } from '../adapter/types.ts';
import type { Light } from './app.svelte.ts';
import { coverStateLabel } from './device-labels.ts';

/** Eine Meldung für Bild, Kachel und Detail. Der optimistische Schalter bleibt separat. */
export function deviceStatus(device: Light): string | null {
  const kind = device.category ?? 'light';
  if (kind !== 'light' && kind !== 'switch' && kind !== 'cover') return null;
  const id = device.entityId;
  const value = runtime.reported(id) as CoverValue | LightValue | undefined;
  let label: string;
  if (runtime.connectionStatus === 'disconnected') label = m.media_unavailable();
  else if (!value || value.unknown || typeof value.on !== 'boolean')
    label = kind === 'cover' ? m.dev_position_unknown() : m.dev_unknown();
  else if (value.available === false) label = m.media_unavailable();
  else if (kind === 'cover') {
    const cover = value as CoverValue;
    const position = cover.measuredPosition;
    label = coverStateLabel(cover.on, cover.moving) + ' · ' +
      (position != null && Number.isFinite(position) ? Math.round(position) + ' %' : m.dev_position_unknown());
  } else {
    label = value.on ? m.dev_on_short() : m.dev_off_short();
    if (value.on && device.dimmable && 'brightness' in value && !value.brightnessUnknown && Number.isFinite(value.brightness))
      label += ' · ' + Math.round(value.brightness) + ' %';
  }
  const status = runtime.intentStatus(id);
  const note = status === 'pending' ? m.dev_timeout() : status ? m.dev_waiting()
    : runtime.reconcileEvent(id) ? m.dev_contradicted() : null;
  return note ? label + ' · ' + note : label;
}
