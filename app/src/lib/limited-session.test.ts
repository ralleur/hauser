// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error Native Node ESM fixture.
import { createPanelFixture } from './limited-session-fixture.mjs';
// @ts-expect-error Native Node server.
import { createDeviceStore } from '../../server/pairing.mjs';
// @ts-expect-error Native Node socket.
import { WebSocket as Socket } from 'ws';
// @ts-expect-error Native Node fs.
import { rmSync, writeFileSync } from 'node:fs';
import { connectLimitedLights, pairBrowser } from './adapter/limited-lights.ts';

const light = { roomId: 'den', entityId: 'light.den_main', control: true };
const readOnly = { roomId: 'den', entityId: 'light.desk', control: false };
const command = { domain: 'light', service: 'turn_on', entityId: light.entityId, data: {} };
const auth = (token: string) => ({ authorization: 'Bearer ' + token });
const sockets: any[] = [];
let fixture: any;
const rawFetch = globalThis.fetch;

afterEach(async () => {
  vi.unstubAllGlobals();
  for (const ws of sockets.splice(0)) ws.terminate();
  if (fixture) {
    await fixture.stop();
    rmSync(fixture.root, { recursive: true, force: true });
    fixture = null;
  }
});

async function request(path: string, headers = {}, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
  return rawFetch(fixture.url + path, { method, headers: { origin: fixture.url, 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body) });
}
async function post(path: string, headers = {}, body: unknown = {}) {
  const response = await request(path, headers, body);
  expect(response.status, path).toBe(200);
  return response.json();
}
async function start() {
  fixture = await createPanelFixture();
  const offer = await post('/api/pairing/start');
  const device = await post('/api/pairing/claim', {}, { code: offer.code, name: 'Private' });
  return auth(device.token);
}
async function activate(headers = {}) {
  const response = await request('/api/pairing/limited', headers, { lights: [light, readOnly], protectLan: true });
  expect(response.status).toBe(200);
  const { code, limited } = await response.json();
  expect(limited).toBe(true);
  return { code, owner: { cookie: response.headers.get('set-cookie')?.split(';')[0] ?? '' } };
}
async function claim() {
  const { code } = await activate();
  const device = await post('/api/pairing/claim', {}, { code, limited: false, person: 'person.resident', platform: 'ios' });
  expect(device.limited).toBe(true);
  return auth(device.token);
}
function connect(headers = {}) {
  const socket = new Socket(fixture.url.replace('http:', 'ws:') + '/api/websocket', { headers: { origin: fixture.url, ...headers } });
  sockets.push(socket);
  const frames: any[] = [];
  const send = (message: unknown) => socket.send(JSON.stringify(message));
  socket.on('error', () => {});
  socket.on('open', () => send({ type: 'auth', access_token: 'fixture' }));
  socket.on('message', (raw: any) => frames.push(JSON.parse(raw.toString())));
  return { socket, frames, send };
}
async function ready(headers = {}) {
  const client = connect(headers);
  await vi.waitFor(() => expect(client.frames.some(f => f.type === 'auth_ok')).toBe(true));
  return client;
}

describe('Supervisor · begrenztes Display', () => {
  it.each(['verbunden', 'offline'])('widerruft das Display (%s) bis über den Neustart, ohne den privaten Zugang zu sperren', async phase => {
    const phone = await start();
    const { code } = await activate(phone);
    const device = await post('/api/pairing/claim', {}, { code, platform: 'web' });
    const exchange = await request('/api/pairing/web-session', auth(device.token), {});
    const panel = { cookie: exchange.headers.get('set-cookie')?.split(';')[0] };
    const privateSocket = await ready(phone);
    const { socket, send, frames } = await ready(panel);
    send({ type: 'subscribe_entities', id: 1 });
    await vi.waitFor(() => expect(frames.some(f => f.type === 'event')).toBe(true));
    const count = frames.length;
    if (phase === 'offline') {
      socket.close();
      await vi.waitFor(() => expect(socket.readyState).toBe(Socket.CLOSED));
    }
    expect((await request('/api/pairing/devices/' + device.deviceId, phone, undefined, 'DELETE')).status).toBe(200);
    // Auch ein stiller Socket muss ohne ein weiteres Ereignis schließen.
    await vi.waitFor(() => expect(socket.readyState).toBe(Socket.CLOSED));
    expect(privateSocket.socket.readyState).toBe(Socket.OPEN);
    fixture.broadcast({ c: { [light.entityId]: { '+': { s: 'on' } } } });
    for (const restart of [false, true]) {
      if (restart) await fixture.restart();
      for (const access of [panel, auth(device.token), {}]) {
        expect(await (await request('/api/pairing/session', access)).json()).toEqual({ mode: 'pair' });
        expect((await request('/api/app/states?ids=' + light.entityId, access)).status).toBe(401);
        expect((await request('/api/app/command', access, command)).status).toBe(401);
        expect((await request('/api/household-config', access)).status).toBe(401);
        const next = connect(access);
        await vi.waitFor(() => expect(next.socket.readyState).toBe(Socket.CLOSED));
        expect(next.frames).toEqual([]);
      }
      expect((await request('/api/pairing/devices', phone)).status).toBe(200);
      expect((await request('/api/household-config', phone)).status).toBe(200);
    }
    expect(frames.length).toBe(count);
    expect(fixture.commands).toEqual([]);
    await post('/api/app/command', phone, { ...command, entityId: 'light.entry' });
    expect(fixture.commands).toEqual([{ path: '/api/services/light/turn_on', data: { entity_id: 'light.entry' } }]);
    await activate(phone);
  });

  it('stellt nur nach Bestätigung um, schließt das bisher offene LAN und erhält den Einrichter sowie das private Gerät', async () => {
    const phone = await start();
    const previous = await post('/api/pairing/start');
    const before = await ready();
    const privateSocket = await ready(phone);
    const webView = await request('/api/pairing/web-session', phone, {});
    expect(webView.headers.get('set-cookie')?.includes('Max-Age')).toBe(false);
    expect((await request('/api/pairing/limited', {}, { lights: [light] })).status).toBe(409);
    expect((await request('/api/pairing/limited', { origin: 'https://other.invalid' }, { lights: [light], protectLan: true })).status).toBe(403);
    expect((await request('/api/household-config')).status).toBe(200);
    const { owner } = await activate();
    expect(!!owner.cookie).toBe(true);
    await vi.waitFor(() => expect(before.socket.readyState).toBe(Socket.CLOSED));
    const anonymous = connect();
    await vi.waitFor(() => expect(anonymous.socket.readyState).toBe(Socket.CLOSED));
    expect(anonymous.frames).toEqual([]);
    expect((await request('/api/pairing/claim', {}, { code: previous.code })).status).toBe(404);
    for (const headers of [{}, auth('invalid'), { cookie: 'hmi:shared-standby=0; hauser_edit_pin=1234' }]) {
      expect((await request('/api/household-config', headers)).status).toBe(401);
      expect((await request('/api/app/command', headers, command)).status).toBe(401);
      expect((await request('/api/pairing/start', headers, {})).status).toBe(401);
      expect((await request('/api/pairing/limited', headers, { lights: [light], protectLan: true })).status).toBe(401);
    }
    expect(fixture.commands).toHaveLength(0);
    expect(await (await request('/api/pairing/session')).json()).toEqual({ mode: 'pair' });
    for (const headers of [owner, phone, { cookie: webView.headers.get('set-cookie')?.split(';')[0] }]) {
      expect(await (await request('/api/household-config', headers)).text()).toContain('PRIVATE-ROOM');
      expect((await request('/api/pairing/devices', headers)).status).toBe(200);
      expect((await post('/api/pairing/start', headers)).code.length).toBe(8);
    }
    const ownerSocket = await ready(owner);
    for (const ws of [ownerSocket, privateSocket]) {
      ws.send({ id: 2, type: 'get_states' });
      await vi.waitFor(() => expect(JSON.stringify(ws.frames)).toContain('PRIVATE-TITLE'));
    }
    await post('/api/app/command', phone, { ...command, entityId: 'light.entry' });
    expect(fixture.commands).toEqual([{ path: '/api/services/light/turn_on', data: { entity_id: 'light.entry' } }]);
    const persisted = createDeviceStore(fixture.pairingDevicesPath);
    expect(persisted.requirePairing).toBe(true);
    expect(persisted.authenticate(owner.cookie.split('=')[1])?.limited).toBe(false);
  });

  it('beschränkt die Freigabe auf echte Einzellichter des gewählten Raums und den Supervisor', async () => {
    const phone = await start();
    for (const grant of [{ ...light, roomId: 'entry' }, { ...light, entityId: 'camera.entry' },
      { ...light, entityId: 'light.group' }, { ...light, entityId: 'scene.house' }, { ...light, control: 'false' }]) {
      expect((await request('/api/pairing/limited', phone, { lights: [grant], protectLan: true })).status).toBe(400);
    }
    expect((await request('/api/household-config')).status).toBe(200);
    const { code } = await activate(phone);
    expect((await request('/api/household-config', phone)).status).toBe(200);
    expect((await request('/api/household-config')).status).toBe(401);
    expect((await post('/api/pairing/claim', {}, { code })).limited).toBe(true);
  });

  it('öffnet keinen begrenzten Zugang im Direktbetrieb', async () => {
    fixture = await createPanelFixture({ mode: 'direct' });
    expect((await request('/api/pairing/limited', {}, { lights: [light], protectLan: true })).status).toBe(403);
    expect((await request('/api/household-config')).status).toBe(200);
  });

  it('liefert per HTTP ausschließlich die gewählten Namen und Schaltzustände, sperrt Listen, Bilder und Nebenwege', async () => {
    await start();
    const panel = await claim();
    const session = await (await request('/api/pairing/session', panel)).json();
    expect(session).toEqual({ mode: 'limited', lights: [
      { ...light, roomName: 'Den', name: 'Main light' }, { ...readOnly, roomName: 'Den', name: 'Desk' },
    ] });
    fixture.reads.length = 0;
    const mixed = await request('/api/app/states?ids=light.den_main,light.entry,camera.entry,calendar.home,light.desk', panel);
    expect(await mixed.json()).toEqual({ ok: true, states: [
      { entityId: 'light.den_main', state: 'off', attributes: {}, changedAt: null },
      { entityId: 'light.desk', state: 'on', attributes: {}, changedAt: null },
    ] });
    expect(fixture.reads).toEqual(['light.den_main', 'light.desk']);
    for (const path of ['/api/household-config', '/api/household-config-mode', '/api/config', '/api/setup/discovery', '/api/backup',
      '/api/app/states?source=music-assistant', '/api/app/persons', '/api/app/todo', '/api/reminders', '/api/moments',
      '/api/shopping', '/api/calendars', '/api/notifications/rules', '/api/camera_proxy/camera.entry', '/api/camera_proxy_stream/camera.entry',
      '/api/hls/stream', '/api/app/manifest', '/api/app/hero/den/light', '/api/room-image-assets', '/api/room-images/scenes/den',
      '/api/room-image-assets/test/maps/abc', '/assets/room-images/test/light.avif', '/assets/room-images%2Ftest%2Flight.avif',
      '/hero/scene-private.avif', '/api/ambient-map', '/api/hotel-mode/entities', '/api/pairing/devices', '/api/errors', '/hermes/health']) {
      const result = await request(path, panel);
      expect(result.status, path).toBe(403);
      expect(await result.text()).not.toContain('PRIVATE');
    }
    expect((await request('/api/config', panel, {}, 'PUT')).status).toBe(403);
    expect((await request('/api/pairing/start', panel, {})).status).toBe(403);
    expect((await request('/api/pairing/limited', panel, { lights: [light] })).status).toBe(403);
    expect((await request('/api/pairing/devices/fixture', panel, undefined, 'DELETE')).status).toBe(403);
  });

  it('prüft direkte REST-Befehle, fremde Ziele, Gruppenumwandlung, Szenen und Änderungen der Raumzuordnung', async () => {
    await start();
    const panel = await claim();
    for (const change of [{ entityId: 'light.entry' }, { entityId: readOnly.entityId }, { entityId: 'light.group' },
      { entityId: ['light.den_main', 'light.entry'] }, { entityId: 'scene.house', domain: 'scene' }, { entityId: 'group.all' },
      { domain: 'homeassistant' }, { service: 'toggle' }, { data: { entity_id: 'light.entry' } }, { data: { area_id: 'entry' } },
      { data: { brightness: 230 } }, { target: { entity_id: 'light.entry' } }]) {
      expect((await request('/api/app/command', panel, { ...command, ...change })).status).toBe(403);
    }
    await post('/api/app/command', panel, command);
    expect(fixture.states[light.entityId].state).toBe('on');
    fixture.states[light.entityId].attributes.entity_id = ['light.entry'];
    expect((await request('/api/app/command', panel, command)).status).toBe(403);
    delete fixture.states[light.entityId].attributes.entity_id;
    fixture.household.rooms[0].visibleEntities = [];
    writeFileSync(fixture.householdConfigPath, JSON.stringify(fixture.household));
    expect((await request('/api/app/command', panel, command)).status).toBe(403);
    expect(fixture.commands).toEqual([{ path: '/api/services/light/turn_on', data: { entity_id: light.entityId } }]);
  });

  it('filtert WebSocket-Erstzustand, gebündelte Ereignisse und Deltas, blockiert private Dienste und steuert nur das erlaubte Licht', async () => {
    await start();
    const panel = await claim();
    const { frames, send } = await ready(panel);
    send({ id: 1, type: 'get_states' });
    send({ id: 2, type: 'subscribe_entities', entity_ids: ['light.den_main', 'light.entry', 'camera.entry'] });
    send({ id: 3, type: 'subscribe_events', event_type: 'state_changed' });
    await vi.waitFor(() => expect(frames.some(f => f.id === 1)).toBe(true));
    await vi.waitFor(() => expect(frames.some(f => f.id === 2 && f.type === 'event')).toBe(true));
    expect(frames.find(f => f.id === 1)?.result.map((item: any) => item.entity_id)).toEqual([light.entityId, readOnly.entityId]);
    expect(frames.find(f => f.id === 2 && f.type === 'event')?.event).toEqual({ a: { 'light.den_main': { s: 'off', a: {} } } });
    const good = { type: 'call_service', domain: 'light', service: 'turn_on', target: { entity_id: light.entityId } };
    const denied = [
      { ...good, target: { entity_id: 'light.entry' } }, { ...good, target: { entity_id: readOnly.entityId } },
      { ...good, target: { entity_id: ['light.den_main', 'light.entry'] } }, { ...good, target: { area_id: 'den' } },
      { ...good, target: { entity_id: 'light.group' } }, { ...good, domain: 'scene', target: { entity_id: 'scene.house' } },
      { ...good, service_data: { entity_id: 'light.entry' } }, { ...good, service_data: { brightness: 255 } },
      { type: 'subscribe_events' }, { type: 'subscribe_events', event_type: 'call_service' },
      { type: 'get_config' }, { type: 'config/entity_registry/list' }, { type: 'config/area_registry/list' },
      { type: 'camera/stream' }, { type: 'persistent_notification/subscribe' }, { type: 'todo/item/list' }, { type: 'logbook/get_events' },
    ];
    denied.forEach((value, i) => send({ ...value, id: 4 + i }));
    await vi.waitFor(() => expect(frames.filter(f => f.success === false)).toHaveLength(denied.length));
    expect(fixture.commands).toEqual([]);
    expect(fixture.sent.map((item: any) => item.type)).toEqual(['subscribe_entities', 'subscribe_entities']);
    expect(fixture.sent[0].entity_ids).toEqual([light.entityId]);
    send({ ...good, id: 99 });
    await vi.waitFor(() => expect(frames.some(f => f.id === 99 && f.success)).toBe(true));
    await vi.waitFor(() => expect(frames.some(f => f.id === 2 && f.event?.c?.[light.entityId]?.['+']?.s === 'on')).toBe(true));
    await vi.waitFor(() => expect(frames.some(f => f.id === 3 && f.event?.data?.new_state?.state === 'on')).toBe(true));
    expect(JSON.stringify(frames)).not.toMatch(/PRIVATE|light\.entry|camera\.entry|calendar\.home|todo\.home/);
    expect(fixture.commands).toEqual([{ path: '/api/services/light/turn_on', data: { entity_id: light.entityId } }]);
  });

  it('koppelt den Webadapter über ein HttpOnly-Cookie und erhält den bestätigten Schaltzustand', async () => {
    await start();
    const { code } = await activate();
    let cookie = '';
    vi.stubGlobal('location', { origin: fixture.url });
    vi.stubGlobal('fetch', async (path: string, options: RequestInit) => {
      const response = await rawFetch(fixture.url + path, { ...options, headers: { ...options.headers, origin: fixture.url } });
      const value = response.headers.get('set-cookie');
      if (value?.includes('HttpOnly') && value.includes('SameSite=Strict')) cookie = value.split(';')[0];
      return response;
    });
    expect(await pairBrowser(code)).toBe(true);
    expect(!!cookie).toBe(true);
    const { lights } = await (await request('/api/pairing/session', { cookie })).json();
    vi.stubGlobal('WebSocket', class extends Socket {
      constructor(url: string) { super(url, { headers: { cookie, origin: fixture.url } }); sockets.push(this); }
    });
    let states: Record<string, string> = {};
    const adapter = await connectLimitedLights(lights, next => { states = next; }, () => {});
    try {
      await vi.waitFor(() => expect(states[light.entityId]).toBe('off'));
      await expect(adapter.switchLight(readOnly.entityId, true)).rejects.toThrow('LIMITED_ACCESS');
      await adapter.switchLight(light.entityId, true);
      await vi.waitFor(() => expect(states[light.entityId]).toBe('on'));
      expect(fixture.commands).toHaveLength(1);
    } finally { adapter.close(); }
  });
});
