// SPDX-License-Identifier: AGPL-3.0-only
import { COMMAND_TIMEOUT_MS } from '../adapter/overlay.ts';
import type { LightValue } from '../adapter/types.ts';

export interface PresentationLamp {
  entityId: string;
  lightId: string;
  name: string;
  on: boolean;
  dimmable: boolean;
  brightness?: number;
}

export interface LampAction {
  entityId: string;
  lightId: string;
  kind: 'toggle' | 'dim';
  phase: 'pending' | 'confirmed' | 'failed';
  on: boolean;
  brightness?: number;
}

// One observer per active room request. Only an explicit control starts a
// pending action. A scene or an old echo cannot complete another command.
export function watchLampActions(
  read: (entityId: string) => PresentationLamp | undefined,
  publish: (action: LampAction) => void,
) {
  let pending: (LampAction & { commandId: number }) | undefined;
  let timeout: ReturnType<typeof setTimeout>;

  function cancel() {
    clearTimeout(timeout);
    pending = undefined;
  }

  function finish(confirmed?: PresentationLamp) {
    if (!pending) return;
    const action = pending;
    cancel();
    publish({ ...action, phase: confirmed ? 'confirmed' : 'failed', brightness: confirmed?.brightness });
  }

  return {
    cancel,
    command(entityId: string, commandId: number, on: boolean, brightness?: number) {
      const lamp = read(entityId);
      if (!lamp) return;
      if (brightness !== undefined && (!lamp.dimmable ||
        (lamp.on && lamp.brightness === brightness && pending?.entityId !== entityId))) return;
      cancel();
      pending = { entityId, lightId: lamp.lightId, commandId, on, brightness,
        kind: brightness === undefined ? 'toggle' : 'dim', phase: 'pending' };
      publish(pending);
      timeout = setTimeout(finish, COMMAND_TIMEOUT_MS);
    },
    echo(entityId: string, commandId: number, before: LightValue) {
      if (!pending || pending.commandId !== commandId || pending.entityId !== entityId) return;
      // The simulated backend has already pushed this echo to the store.
      // Verify its live report and the change from its previous actual state.
      const lamp = read(entityId);
      const matches = lamp && lamp.lightId === pending.lightId && lamp.on === pending.on &&
        (pending.kind === 'toggle' ? before.on !== lamp.on :
          lamp.dimmable && lamp.brightness === pending.brightness &&
          (before.on ? before.brightness : 0) !== lamp.brightness);
      finish(matches ? lamp : undefined);
    },
  };
}
