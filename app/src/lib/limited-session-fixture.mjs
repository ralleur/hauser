// SPDX-License-Identifier: AGPL-3.0-only
// Lokale Prüfanlage für P5.2 und den Geräteversuch P5.3. Beide Listener
// binden ausschließlich Loopback. Keine Adressen oder Daten aus dem Haushalt.
import http from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocketServer } from 'ws';
import { createHmiServer, createHaWebSocketGateway } from '../../server.mjs';
import { createAppCommandService } from '../../server/app-commands.mjs';

async function listen(server, port = 0) {
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  return 'http://127.0.0.1:' + server.address().port;
}

export async function createPanelFixture({ staticRoot, mode = 'supervisor' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'hauser-panel-'));
  const configPath = join(root, 'config.json');
  const householdConfigPath = join(root, 'household.json');
  const pairingDevicesPath = join(root, 'devices.json');
  const household = JSON.parse(readFileSync(new URL('../../config/examples/neutral-small.json', import.meta.url), 'utf8'));
  const [den, entry] = household.rooms;
  den.visibleEntities.push(
    { id: 'desk', role: 'light', name: 'Desk', entityId: 'light.desk' },
    { id: 'group', role: 'light', name: 'PRIVATE-GROUP', entityId: 'light.group' });
  entry.name = 'PRIVATE-ROOM';
  entry.visibleEntities.push({ id: 'entry', role: 'light', name: 'PRIVATE-LAMP', entityId: 'light.entry' });
  writeFileSync(householdConfigPath, JSON.stringify(household));
  writeFileSync(configPath, JSON.stringify({ 'hmi:remote-url': 'http://PRIVATE-CONFIG.invalid' }));
  if (!staticRoot) {
    staticRoot = join(root, 'dist');
    mkdirSync(staticRoot);
    writeFileSync(join(staticRoot, 'index.html'), '<!doctype html><title>Fixture</title>');
  }
  const lamp = (entity_id, state, attributes = {}) => ({ entity_id, state, attributes, context: { user_id: 'PRIVATE-CONTEXT' } });
  const states = {
    'light.den_main': lamp('light.den_main', 'off', { friendly_name: 'PRIVATE-TITLE', entity_picture: 'PRIVATE-IMAGE' }),
    'light.desk': lamp('light.desk', 'on'),
    'light.group': lamp('light.group', 'off', { entity_id: ['light.entry', 'light.den_main'] }),
    'light.entry': lamp('light.entry', 'off', { friendly_name: 'PRIVATE-LAMP' }),
    'camera.entry': lamp('camera.entry', 'idle', { entity_picture: 'PRIVATE-CAMERA' }),
    'calendar.home': lamp('calendar.home', 'on', { message: 'PRIVATE-EVENT' }),
    'person.resident': lamp('person.resident', 'home', { friendly_name: 'PRIVATE-PERSON' }),
    'todo.home': lamp('todo.home', '1', { friendly_name: 'PRIVATE-LIST' }),
    'persistent_notification.fixture': lamp('persistent_notification.fixture', 'on', { title: 'PRIVATE-NOTICE' }),
  };
  const sent = [], commands = [], reads = [];
  const ha = http.createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json');
    const path = req.url;
    if (path === '/api/states') return res.end(JSON.stringify(Object.values(states)));
    if (path.startsWith('/api/states/')) {
      const entity = path.slice('/api/states/'.length);
      reads.push(entity);
      if (!states[entity]) { res.writeHead(404); return res.end('{"message":"PRIVATE-ERROR"}'); }
      return res.end(JSON.stringify(states[entity]));
    }
    if (path.startsWith('/api/services/')) {
      let body = '';
      for await (const chunk of req) body += chunk;
      const data = JSON.parse(body);
      commands.push({ path, data });
      const id = data.entity_id;
      if (states[id]) {
        states[id].state = path.endsWith('turn_on') ? 'on' : 'off';
        broadcast({ c: {
          [id]: { '+': { s: states[id].state, a: { message: 'PRIVATE-TITLE' } }, '-': { a: ['PRIVATE-ATTRIBUTE'] } },
          'light.entry': { '+': { s: 'on', a: { message: 'PRIVATE-ROOM' } } },
        }, r: ['camera.entry'] });
      }
      return res.end(JSON.stringify(Object.values(states)));
    }
    res.writeHead(404);
    res.end('{}');
  });
  const upstream = new WebSocketServer({ server: ha });
  function broadcast(event) {
    for (const ws of upstream.clients) {
      for (const id of ws.ids) ws.send(JSON.stringify([{ id, type: 'event', event, context: 'PRIVATE-CONTEXT' }]));
    }
  }
  upstream.on('connection', ws => {
    ws.ids = [];
    ws.send(JSON.stringify({ type: 'auth_required', ha_version: '2026.8.1' }));
    ws.on('message', raw => {
      const message = JSON.parse(raw.toString());
      const { id, type } = message;
      if (type === 'auth') return ws.send(JSON.stringify({ type: 'auth_ok', ha_version: '2026.8.1' }));
      sent.push(message);
      const ack = { id, type: 'result', success: true, result: Object.values(states) };
      if (type === 'subscribe_entities') {
        ws.ids.push(id);
        const a = Object.fromEntries(Object.entries(states).map(([key, item]) =>
          [key, { s: item.state, a: item.attributes, c: item.context }]));
        ws.send(JSON.stringify([ack, { id, type: 'event', event: { a } },
          { id: 777, type: 'event', event: { notifications: [{ title: 'PRIVATE-NOTICE' }] } }]));
      } else ws.send(JSON.stringify(ack));
    });
  });
  const baseUrl = await listen(ha);
  const createServer = () => createHmiServer('', {
    configPath, householdConfigPath, pairingDevicesPath, staticRoot,
    householdConfigMode: 'active', householdConfigMigrationResult: { ok: true, status: 'current' },
    paperlessPin: '', paperlessToken: '', requiredWritableDirs: [], allowedOrigins: new Set(),
    errorBookPath: join(root, 'errors.json'), notificationRulesPath: join(root, 'notifications.json'),
    familyDataPath: join(root, 'family.json'), momentsStatePath: join(root, 'moments.json'),
    roomImageCredentialPath: join(root, 'image.json'), roomImageProviderCredential: '',
    roomImageAssetRoot: join(root, 'images'), roomImageUploadRoot: join(root, 'uploads'),
    ambientMapConfigPath: join(root, 'maps/config.json'), ambientMapAssetDirectory: join(root, 'maps/assets'),
    tunnel: { start() {}, close() {}, url: () => null }, haConnectionMode: mode,
    haSupervisorClientFactory: () => ({ available: true, close() {} }),
    appCommandService: createAppCommandService({ resolveAccess: () => ({ baseUrl, token: 'fixture' }) }),
    haGatewayFactory: options => createHaWebSocketGateway({
      ...options, env: { SUPERVISOR_TOKEN: 'fixture' }, upstreamUrl: baseUrl.replace('http:', 'ws:'),
    }),
  });
  let server = createServer();
  const url = await listen(server);
  async function stopServer() {
    for (const ws of upstream.clients) ws.terminate();
    await new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    });
  }
  return {
    url, root, household, householdConfigPath, pairingDevicesPath, sent, commands, reads, states, broadcast,
    get server() { return server; },
    async restart() {
      await stopServer();
      server = createServer();
      await listen(server, Number(new URL(url).port));
    },
    async stop() {
      await stopServer();
      upstream.close();
      await new Promise(resolve => ha.close(resolve));
    },
  };
}
