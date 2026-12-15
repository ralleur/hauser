/* REST-Zugang für Widgets und Kurzbefehle (Plan 21, Stufe 4).

   Widgets und App Intents laufen ohne WebSocket: sie schalten über
   `POST /api/app/command` und lesen Zustände über `GET /api/app/states`.
   Beides spricht mit Home Assistant über dessen REST-API mit den Zugangs-
   daten, die dieser Server ohnehin hält — der HA-Token verlässt den Host
   nie. Zugelassen sind nur gekoppelte Geräte oder eine freigegebene Origin. */
import { jsonResponse, readSmallJson, requestOriginAllowed } from './shared.mjs';

const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;
const SERVICE_NAME = /^[a-z_]+$/;
const MAX_STATE_IDS = 60;

export function createAppCommandService({ resolveAccess, fetchImpl = fetch, timeoutMs = 8_000 }) {
  async function haFetch(path, init = {}) {
    const access = resolveAccess();
    if (!access) throw Object.assign(new Error('Home Assistant ist nicht verbunden.'), { code: 'HA_UNAVAILABLE', status: 503 });
    const base = access.baseUrl.replace(/\/+$/, '');
    let response;
    try {
      response = await fetchImpl(`${base}/api/${path}`, {
        ...init,
        headers: { authorization: `Bearer ${access.token}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw Object.assign(new Error('Home Assistant antwortet nicht.'), { code: 'HA_UNAVAILABLE', status: 503 });
    }
    if (!response.ok) {
      /* HAs Antwort einordnen statt alles zu 502 zu machen (Stresshaus #23): überlastet oder im
         Neustart ist ein Zustand (503), eine abgelehnte Eingabe (Temperatur außerhalb des Bereichs,
         Dienst unbekannt) sagt HA mit 4xx samt Grund — nur der Rest ist ein Fehler in HA. */
      const reason = await response.json().then((body) => typeof body?.message === 'string' ? body.message.slice(0, 200) : '', () => '');
      if (response.status === 502 || response.status === 503 || response.status === 504) {
        throw Object.assign(new Error('Home Assistant ist gerade nicht erreichbar.'), { code: 'HA_UNAVAILABLE', status: 503 });
      }
      if (response.status >= 400 && response.status < 500) {
        throw Object.assign(new Error(reason || `Home Assistant lehnt ab (${response.status}).`), { code: 'HA_REJECTED', status: 422 });
      }
      throw Object.assign(new Error(reason || `Home Assistant antwortet mit ${response.status}.`), { code: 'HA_ERROR', status: 502 });
    }
    return response;
  }

  async function haJson(path, init) {
    const response = await haFetch(path, init);
    try {
      return await response.json();
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw Object.assign(new Error('Home Assistant liefert eine ungültige Antwort.'), { code: 'HA_ERROR', status: 502 });
      }
      throw Object.assign(new Error('Home Assistant antwortet nicht.'), { code: 'HA_UNAVAILABLE', status: 503 });
    }
  }

  return {
    // Eine begrenzte Sitzung fragt auch intern nur das konkrete Licht ab.
    async lightState(entityId) {
      const state = await haJson(`states/${encodeURIComponent(entityId)}`);
      return state?.entity_id === entityId ? state : null;
    },
    async command({ domain, service, entityId, data }) {
      if (domain === 'persistent_notification' && service === 'dismiss' && entityId === '') {
        if (typeof data?.notification_id !== 'string' || !data.notification_id.startsWith('hauser_') || data.notification_id.length > 200) {
          throw Object.assign(new Error('Invalid notification.'), { code: 'COMMAND_INVALID', status: 400 });
        }
        await haFetch('services/persistent_notification/dismiss', { method: 'POST', body: JSON.stringify({ notification_id: data.notification_id }) });
        return;
      }
      if (!ENTITY_ID.test(entityId) || !SERVICE_NAME.test(domain) || !SERVICE_NAME.test(service)) {
        throw Object.assign(new Error('Ungültiger Befehl.'), { code: 'COMMAND_INVALID', status: 400 });
      }
      /* Ein Eintrag mit doppelter uid trägt für die App einen Zähler (siehe todo); an HA geht die echte uid. */
      const payload = domain === 'todo' && typeof data?.item === 'string'
        ? { ...data, item: data.item.replace(/#hauser-\d+$/, '') }
        : data;
      await haFetch(`services/${domain}/${service}`, { method: 'POST', body: JSON.stringify({ entity_id: entityId, ...(payload ?? {}) }) });
    },
    async music() {
      const all = await haJson('states');
      return (Array.isArray(all) ? all : [])
        .filter((s) => typeof s?.entity_id === 'string' && s.entity_id.startsWith('media_player.') && typeof s.attributes?.mass_player_type === 'string')
        .map((s) => ({ entityId: s.entity_id, state: s.state ?? null, attributes: s.attributes, changedAt: s.last_changed ?? null }));
    },
    /** `todo.*`-Listen für die App: ohne Entität die Listen selbst, mit Entität deren Einträge.
        Die App hat keinen WebSocket; `todo.get_items` liefert die Einträge als Service-Antwort. */
    async todo(entityId) {
      if (!entityId) {
        const all = await haJson('states');
        return {
          lists: (Array.isArray(all) ? all : [])
            .filter((s) => typeof s?.entity_id === 'string' && s.entity_id.startsWith('todo.'))
            .map((s) => ({ entityId: s.entity_id, name: s.attributes?.friendly_name ?? s.entity_id.slice(5) })),
        };
      }
      if (!ENTITY_ID.test(entityId) || !entityId.startsWith('todo.')) {
        throw Object.assign(new Error('Ungültige Liste.'), { code: 'COMMAND_INVALID', status: 400 });
      }
      const payload = await haJson('services/todo/get_items?return_response', { method: 'POST', body: JSON.stringify({ entity_id: entityId }) });
      const items = payload?.service_response?.[entityId]?.items;
      /* Zwei Einträge mit derselben uid (CalDAV kann das) bekämen in der App
         dieselbe ID — SwiftUI verwirft dann Zeilen. Der zweite trägt einen
         Zähler, wie in der Web-App (ha-backend.ts, uniqueReminderIds). */
      const seen = new Map();
      return {
        items: (Array.isArray(items) ? items : [])
          .filter((item) => typeof item?.uid === 'string' && typeof item?.summary === 'string')
          .map((item) => {
            const count = seen.get(item.uid) ?? 0;
            seen.set(item.uid, count + 1);
            return { id: count ? `${item.uid}#hauser-${count + 1}` : item.uid, title: item.summary, checked: item.status === 'completed' };
          }),
      };
    },
    /** Bewohner aus Home Assistant (`person.*`) für die Personen-Kopplung. */
    async persons() {
      const all = await haJson('states');
      return (Array.isArray(all) ? all : [])
        .filter((s) => typeof s?.entity_id === 'string' && s.entity_id.startsWith('person.'))
        .map((s) => ({ entityId: s.entity_id, name: s.attributes?.friendly_name ?? s.entity_id.slice(7), state: s.state ?? null }));
    },
    async states(ids) {
      const wanted = ids.filter((id) => ENTITY_ID.test(id)).slice(0, MAX_STATE_IDS);
      const all = await haJson('states');
      const byId = new Map(Array.isArray(all) ? all.map((s) => [s.entity_id, s]) : []);
      return wanted.map((id) => {
        const state = byId.get(id);
        return state
          ? { entityId: id, state: state.state, attributes: state.attributes ?? {}, changedAt: state.last_changed ?? null }
          : { entityId: id, state: null, attributes: {}, changedAt: null };
      });
    },
  };
}

function fail(res, error) {
  jsonResponse(res, error?.status ?? 500, { ok: false, code: typeof error?.code === 'string' ? error.code : 'APP_COMMAND_FAILED', message: error?.message ?? 'Fehler.' });
}

export async function serveAppCommands(req, res, { service, allowedOrigins, limited = null }) {
  const url = new URL(req.url || '/', 'http://hauser.local');
  if (!req.hauserDevice && !requestOriginAllowed(req, allowedOrigins)) {
    return jsonResponse(res, 403, { ok: false, code: 'APP_ORIGIN_FORBIDDEN', message: 'Nur gekoppelte Geräte oder eine freigegebene Origin.' });
  }
  if (limited) {
    const deny = () => jsonResponse(res, 403, { ok: false, code: 'LIMITED_ACCESS' });
    const unavailable = () => jsonResponse(res, 503, { ok: false, code: 'HA_UNAVAILABLE' });
    if (url.pathname === '/api/app/command' && req.method === 'POST') {
      return readSmallJson(req, res, async (payload) => {
        try {
          if (!await limited.command(payload)) return deny();
          jsonResponse(res, 200, { ok: true });
        } catch { unavailable(); }
      });
    }
    if (url.pathname === '/api/app/states' && req.method === 'GET' && !url.searchParams.has('source')) {
      try {
        const ids = (url.searchParams.get('ids') ?? '').split(',');
        const states = await limited.states(ids);
        jsonResponse(res, 200, { ok: true, states: states.map(({ entity_id, state }) =>
          ({ entityId: entity_id, state, attributes: {}, changedAt: null })) });
      } catch { unavailable(); }
      return;
    }
    return deny();
  }
  if (url.pathname === '/api/app/command' && req.method === 'POST') {
    return readSmallJson(req, res, async (payload) => {
      try {
        await service.command({
          domain: String(payload?.domain ?? ''),
          service: String(payload?.service ?? ''),
          entityId: String(payload?.entityId ?? ''),
          data: payload?.data && typeof payload.data === 'object' ? payload.data : {},
        });
        jsonResponse(res, 200, { ok: true });
      } catch (error) { fail(res, error); }
    });
  }
  if (url.pathname === '/api/app/todo' && req.method === 'GET') {
    try {
      jsonResponse(res, 200, { ok: true, ...(await service.todo(String(url.searchParams.get('entity') ?? ''))) }, { 'cache-control': 'no-store' });
    } catch (error) { fail(res, error); }
    return;
  }
  if (url.pathname === '/api/app/persons' && req.method === 'GET') {
    try {
      jsonResponse(res, 200, { ok: true, persons: await service.persons() }, { 'cache-control': 'no-store' });
    } catch (error) { fail(res, error); }
    return;
  }
  if (url.pathname === '/api/app/states' && req.method === 'GET') {
    const ids = String(url.searchParams.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    try {
      jsonResponse(res, 200, { ok: true, states: url.searchParams.get('source') === 'music-assistant' ? await service.music() : await service.states(ids) }, { 'cache-control': 'no-store' });
    } catch (error) { fail(res, error); }
    return;
  }
  jsonResponse(res, 404, { ok: false, code: 'APP_ROUTE_NOT_FOUND', message: 'Die App-Route wurde nicht gefunden.' });
}
