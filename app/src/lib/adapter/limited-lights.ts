// SPDX-License-Identifier: AGPL-3.0-only
import { callService, createConnection, createLongLivedTokenAuth } from 'home-assistant-js-websocket';
import { apiRequest } from '../api/client.ts';
import type { SharedLight } from '../api/types.ts';
import { applyEntitiesDiff, type EntitiesDiff, type RawEntity } from './ha-entities.ts';

export async function pairBrowser(code: string): Promise<boolean> {
  const claimed = await apiRequest('pairingClaim', { body: { code, platform: 'web', name: 'Hauser · Web' } });
  if (!claimed.ok || !claimed.data?.token) return false;
  const session = await apiRequest('pairingWebSession', { headers: { authorization: `Bearer ${claimed.data.token}` } });
  return session.ok;
}

// Nur Same Origin. Kein Geräteverzeichnis, HA-Direktzugang, privater
// Zustandsspeicher oder Abonnement von Meldungen auf diesem Display.
export async function connectLimitedLights(
  lights: SharedLight[],
  update: (states: Record<string, string>) => void,
  status: (connected: boolean) => void,
) {
  const auth = createLongLivedTokenAuth(location.origin, 'hauser-gateway');
  const connection = await createConnection({ auth });
  const cache = new Map<string, RawEntity>();
  const ids = lights.map(light => light.entityId);
  connection.addEventListener('disconnected', () => { cache.clear(); update({}); status(false); });
  connection.addEventListener('ready', () => status(true));
  try {
    await connection.subscribeMessage<EntitiesDiff>(diff => {
      applyEntitiesDiff(cache, diff);
      update(Object.fromEntries(ids.map(id => [id, cache.get(id)?.state ?? 'unavailable'])));
    }, { type: 'subscribe_entities', entity_ids: ids }, { resubscribe: true });
    status(true);
  } catch (error) {
    connection.close();
    throw error;
  }
  return {
    close: () => connection.close(),
    async switchLight(entityId: string, on: boolean) {
      if (!connection.connected || !lights.some(light => light.entityId === entityId && light.control)) throw new Error('LIMITED_ACCESS');
      await callService(connection, 'light', on ? 'turn_on' : 'turn_off', {}, { entity_id: entityId });
    },
  };
}
