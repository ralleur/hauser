// SPDX-License-Identifier: AGPL-3.0-only
// Eine Freigabe benennt Raum UND Einzellicht. Lesbar sind die beiden
// Anzeigenamen und der Schaltzustand. Schalten ist eine eigene Entscheidung.
const LIGHT_ID = /^light\.[a-z0-9_]+$/;
const STATES = new Set(['on', 'off', 'unavailable', 'unknown']);
const individual = (attributes) => attributes && typeof attributes === 'object'
  && !Array.isArray(attributes) && !('entity_id' in attributes)
  && !('group_members' in attributes) && !('members' in attributes);
const empty = (data) => data === undefined || (data && typeof data === 'object'
  && !Array.isArray(data) && !Object.keys(data).length);

export function createLimitedAccess({ household, devices, service }) {
  // Auch eine alte Kopplung gilt nur, solange die Zuordnung im Haushalt stimmt.
  function project(grants) {
    if (!Array.isArray(grants) || !grants.length || grants.length > 60) return [];
    const read = household.read();
    if (!read.ok) return [];
    let config;
    try { config = JSON.parse(read.body); } catch { return []; }
    if (config?.hotelMode?.enabled || !Array.isArray(config?.rooms)) return [];
    const selected = new Map();
    for (const grant of grants) {
      if (typeof grant?.entityId !== 'string' || !LIGHT_ID.test(grant.entityId)
          || typeof grant.roomId !== 'string' || typeof grant.control !== 'boolean'
          || selected.has(grant.entityId)) return [];
      const room = config.rooms.find((entry) => entry?.id === grant.roomId);
      const light = room?.visibleEntities?.find((item) => item?.entityId === grant.entityId && item.role === 'light');
      if (typeof room?.name !== 'string' || typeof light?.name !== 'string') continue;
      selected.set(light.entityId, {
        roomId: room.id, roomName: room.name, entityId: light.entityId, name: light.name, control: grant.control,
      });
    }
    return [...selected.values()];
  }

  async function readLight(entityId) {
    const value = await service.lightState(entityId);
    if (!individual(value?.attributes) || !STATES.has(value?.state)) return null;
    return { entity_id: entityId, state: value.state, attributes: {} };
  }

  return {
    async validate(grants) {
      const lights = project(grants);
      if (!lights.length || lights.length !== grants.length) return null;
      const states = await Promise.all(lights.map(({ entityId }) => readLight(entityId)));
      if (states.some((s) => !s || !['on', 'off'].includes(s.state))) return null;
      return lights.map(({ roomId, entityId, control }) => ({ roomId, entityId, control }));
    },
    session(id) {
      const lights = () => project(devices.lightsFor(id));
      return {
        lights,
        async states(ids) {
          const selected = lights().filter((light) => !ids || ids.includes(light.entityId));
          const states = await Promise.all(selected.map(({ entityId }) => readLight(entityId)));
          const current = new Set(lights().map((light) => light.entityId));
          return states.filter((state) => state && current.has(state.entity_id));
        },
        async command(payload) {
          if (payload?.domain !== 'light' || !['turn_on', 'turn_off'].includes(payload.service)
              || !empty(payload.data) || Object.keys(payload).some((key) => !['domain', 'service', 'entityId', 'data'].includes(key))) return false;
          const { entityId, service: action } = payload;
          const allowed = () => lights().some((light) => light.entityId === entityId && light.control);
          if (!allowed()) return false;
          // Ein vormals einzelnes Licht kann in HA inzwischen eine Gruppe sein.
          const current = await readLight(entityId);
          if (!['on', 'off'].includes(current?.state) || !allowed()) return false;
          await service.command({ domain: 'light', service: action, entityId, data: {} });
          return true;
        },
      };
    },
  };
}

// Nur die freigegebenen IDs werden abonniert. Auch das erste HA-Diff, spätere
// Deltas und gebündelte Antworten werden neu aufgebaut. Keine Durchleitung
// unbekannter Antworten, Fehlertexte, Kontexte oder Attributwerte.
export function createLimitedChannel(access, send, upstream, close) {
  const subscriptions = new Map();
  let lastId = 0;
  function result(id, success, value = null) {
    send(success ? { type: 'result', id, success, result: value }
      : { type: 'result', id, success, error: { code: 'unauthorized', message: 'Limited access' } });
  }
  async function request(message) {
    const { type, id } = message;
    if (!Number.isSafeInteger(id) || id <= lastId) return close();
    lastId = id;
    try {
      if (type === 'supported_features') return result(id, true);
      if (type === 'ping') return send({ type: 'pong', id });
      if (type === 'get_states') return result(id, true, await access.states());
      if (type === 'call_service') {
        if (Object.keys(message).some((key) => !['id', 'type', 'domain', 'service', 'target', 'service_data'].includes(key))
            || !message.target || Object.keys(message.target).length !== 1) return result(id, false);
        return result(id, await access.command({
          domain: message.domain, service: message.service, entityId: message.target.entity_id, data: message.service_data,
        }));
      }
      if (type === 'unsubscribe_events' && subscriptions.delete(message.subscription)) {
        upstream({ type, id, subscription: message.subscription });
        return result(id, true);
      }
      if (type !== 'subscribe_entities' && !(type === 'subscribe_events' && message.event_type === 'state_changed')) {
        return result(id, false);
      }
      const ids = access.lights().map((light) => light.entityId).filter((entityId) =>
        message.entity_ids === undefined || (Array.isArray(message.entity_ids) && message.entity_ids.includes(entityId)));
      if (!ids.length || subscriptions.size >= 8) return result(id, false);
      subscriptions.set(id, { type, ids, states: new Map() });
      // Auch state_changed wird aus dem selektiven Abo erzeugt.
      upstream({ id, type: 'subscribe_entities', entity_ids: ids });
    } catch { result(id, false); }
  }
  function receive(frame) {
    const { id } = frame;
    const sub = subscriptions.get(id);
    if (!sub) return;
    if (frame.type === 'result') {
      if (frame.success !== true) subscriptions.delete(id);
      return result(id, frame.success === true);
    }
    if (frame.type !== 'event' || !frame.event) return;
    const allowed = new Set(access.lights().map((item) => item.entityId));
    const { a, c, r } = frame.event;
    for (const key of sub.ids) {
      const previous = sub.states.get(key);
      const added = a?.[key];
      const plus = c?.[key]?.['+'];
      const value = added ?? plus;
      const removed = Array.isArray(r) ? r.includes(key) : Object.hasOwn(r ?? {}, key);
      if (!allowed.has(key) || removed || (value && !individual(value.a ?? {}))) {
        if (sub.states.delete(key) && sub.type === 'subscribe_entities') send({ type: 'event', id, event: { r: [key] } });
        continue;
      }
      if (!STATES.has(value?.s) || (!added && !previous)) continue;
      const state = value.s;
      sub.states.set(key, state);
      if (sub.type === 'subscribe_entities') {
        const event = added ? { a: { [key]: { s: state, a: {} } } } : { c: { [key]: { '+': { s: state } } } };
        send({ type: 'event', id, event });
      } else if (previous && state !== previous) {
        const data = { entity_id: key, old_state: { entity_id: key, state: previous }, new_state: { entity_id: key, state } };
        send({ type: 'event', id, event: { event_type: 'state_changed', data } });
      }
    }
  }
  return { request, receive };
}
