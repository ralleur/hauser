/* Die iOS-Hälfte des Stresshauses: koppelt ein simuliertes iPhone und iPad an
   den Wegwerf-Server des Crawlers und startet dort den UI-Test
   `StresshausUITests` aus dem Swift-Repo (hauser-app-swift). Befunde kommen
   aus drei Quellen: den Zeilen, die der Test selbst schreibt, aus
   fehlgeschlagenen XCTest-Prüfungen und aus dem Gerätelog der App — dort meldet
   SwiftUI doppelte IDs („occurs multiple times"), das Gegenstück zu Sveltes
   each_key_duplicate, und Swift seine fatalen Fehler.

   Eigene Simulatoren („Stresshaus iPhone", „Stresshaus iPad"), damit Kopplung
   und Einstellungen nicht in die Geräte der Werkstatt laufen; danach fahren sie
   wieder herunter. */

import { execFileSync, spawn } from 'node:child_process';
import { createServer, request as httpRequest } from 'node:http';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { HOSTILE_STANDBY_LAYOUTS } from '../../src/lib/stresshaus/hostile-home.ts';

const SWIFT_REPO = process.env.HAUSER_SWIFT_REPO ?? join(homedir(), 'workspace/hauser-app-swift');
const DERIVED = process.env.STRESSHAUS_IOS_DERIVED ?? join(homedir(), 'Library/Caches/hauser-stresshaus/ios-dd');

/* Was im Gerätelog der App ein Befund ist. */
const LOG_FINDINGS = [
  /occurs multiple times within the collection/i,
  /Fatal error/,
  /Precondition failed/,
  /Index out of range/,
  /Unexpectedly found nil/,
  /keyNotFound|typeMismatch|valueNotFound|dataCorrupted/,
];

/* SwiftUI schreibt den ganzen generischen Typ in die Zeile; übrig bleiben
   sollen die doppelte ID und die Art der Elemente. */
function describeLogLine(line) {
  const duplicate = line.match(/ForEach<Array<(.+?)>, .*?the ID (.+?) occurs multiple times/);
  if (duplicate) return `SwiftUI ForEach: ID „${duplicate[2]}" doppelt (Elemente ${duplicate[1].slice(0, 80)})`;
  return line.replace(/^.*?\] /, '').slice(0, 300);
}

function simctl(args) {
  return execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8' });
}

export function simulatorTemplate(devices, typePattern) {
  for (const [runtime, list] of Object.entries(devices)) {
    const model = list.find((device) => typePattern.test(device.name) || typePattern.test(device.deviceTypeIdentifier ?? ''));
    if (model) return { runtime, model };
  }
  return null;
}

function ensureSimulator(name, typePattern) {
  const { devices } = JSON.parse(simctl(['list', 'devices', 'available', '-j']));
  for (const list of Object.values(devices)) {
    const found = list.find((d) => d.name === name);
    if (found) return found.udid;
  }
  /* Typ und Laufzeit von einem vorhandenen Gerät gleicher Art abschauen — so
     passt die Laufzeit sicher zum Typ (die Typliste kennt auch iPhone 7). */
  const template = simulatorTemplate(devices, typePattern);
  if (template) return simctl(['create', name, template.model.deviceTypeIdentifier, template.runtime]).trim();
  throw new Error(`Kein Simulator als Vorlage für ${name}`);
}

function buildForTesting(log) {
  mkdirSync(DERIVED, { recursive: true });
  execFileSync('xcodegen', ['generate'], { cwd: SWIFT_REPO, stdio: 'ignore' });
  log('iOS: baue App und Stresshaus-Test …');
  execFileSync('xcodebuild', [
    'build-for-testing', '-project', 'Hauser.xcodeproj', '-scheme', 'Stresshaus',
    '-destination', 'generic/platform=iOS Simulator', '-derivedDataPath', DERIVED,
    'CODE_SIGNING_ALLOWED=NO',
  ], { cwd: SWIFT_REPO, stdio: 'ignore', maxBuffer: 1 << 28 });
  const products = join(DERIVED, 'Build/Products');
  const xctestrun = readdirSync(products).find((f) => f.startsWith('Stresshaus') && f.endsWith('.xctestrun'));
  if (!xctestrun) throw new Error('xctestrun fehlt nach dem Bau');
  return join(products, xctestrun);
}

/* Durchleiter zwischen App und Server: jede Anfrage der App, die der Server
   ablehnt (≥ 400), ist ein Befund — falsche Form, fehlender ETag, fehlende
   Freigabe. Die Schnittstellen der App waren aus dem Servercode abgeleitet und
   nie gegen einen echten Server geprüft (Gegenprobe 2026-09-24: Modulschalter
   und Raumbild-Zuweisung scheiterten immer). */
const EXPECTED_REFUSALS = [
  [404, /^\/api\/app\/hero/],            // kein eigenes Raumbild — die App nimmt das Motiv
  [404, /^\/(assets|hero)\//],
  [503, /^\/api\/shopping\/notion/],      // Notion nicht eingerichtet
  [409, /^\/api\/household-modules\/media/], // Media ohne Mediaplayer
  [404, /^\/hermes\//],                    // KI-Anpassung ist in der öffentlichen Fassung aus; die App zeigt „nicht verfügbar"
  [503, /^\/api\/camera_proxy/],           // Kamera in HA nicht erreichbar — das Stresshaus hat solche
  [502, /^\/api\/camera_proxy/],
];

export function startProxy(apiOrigin, onRefusal, unrest = false) {
  const target = new URL(apiOrigin);
  const server = createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0];
    const forward = (retry = false) => {
      const upstream = httpRequest({ hostname: target.hostname, port: target.port, path: req.url, method: req.method, headers: req.headers }, (answer) => {
        if (answer.statusCode >= 400 && !EXPECTED_REFUSALS.some(([code, re]) => code === answer.statusCode && re.test(path))) {
          const chunks = [];
          answer.on('data', (c) => chunks.push(c));
          answer.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8');
            /* Unruhe erzeugt absichtlich HA-Ausfälle. Seit P17 heißen sie
               503 HA_UNAVAILABLE statt 502 HA_ERROR (Stresshaus #42).
               Andere 503 und jeder Ausfall ohne Unruhe bleiben Befunde. */
            if (unrest && answer.statusCode === 503 && path.startsWith('/api/app/')) {
              try { if (JSON.parse(raw).code === 'HA_UNAVAILABLE') return; } catch { /* keine bekannte Antwort */ }
            }
            const body = raw.slice(0, 160).replace(/\s+/g, ' ');
            /* Gerätekennungen zusammenfassen: dieselbe Ablehnung für zwanzig Kameras ist ein Befund. */
            const shape = path.replace(/\/[a-z_]+\.[a-z0-9_]+/g, '/<entity>').replace(/\/[0-9a-f-]{16,}/g, '/<id>');
            onRefusal(`${answer.statusCode} ${req.method} ${shape} — ${body}`);
          });
        }
        res.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(res);
      });
      upstream.on('error', (error) => {
        if (res.destroyed) return;
        if (res.headersSent) { res.destroy(error); return; }
        /* Ein beim Lesen zurückgesetzter Socket darf einmal neu verbinden.
           Schreibende Anfragen niemals wiederholen: der Befehl könnte bereits wirken. */
        if (!retry && ['GET', 'HEAD'].includes(req.method) && error.code === 'ECONNRESET') {
          forward(true);
          return;
        }
        onRefusal(`503 ${req.method} ${path} — HAUSER_UPSTREAM_UNAVAILABLE (${error.code ?? 'TRANSPORT_ERROR'})`);
        res.writeHead(503, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, code: 'HAUSER_UPSTREAM_UNAVAILABLE', message: 'Der Hauser-Testserver ist nicht erreichbar.' }));
      });
      if (retry) upstream.end(); else req.pipe(upstream);
    };
    forward();
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => server.close(),
  })));
}

async function pair(apiOrigin, lanOrigin = apiOrigin) {
  const headers = { 'Content-Type': 'application/json', Origin: apiOrigin };
  const start = await (await fetch(`${apiOrigin}/api/pairing/start`, {
    method: 'POST', headers, body: JSON.stringify({ lan: apiOrigin }),
  })).json();
  if (!start.ok) throw new Error(`Kopplung: ${start.code}`);
  const claim = await (await fetch(`${apiOrigin}/api/pairing/claim`, {
    method: 'POST', headers, body: JSON.stringify({ code: start.code, name: 'Stresshaus', platform: 'ios' }),
  })).json();
  if (!claim.ok) throw new Error(`Kopplung: ${claim.code}`);
  const pairing = { lan: lanOrigin, remote: null, token: claim.token, deviceId: claim.deviceId, name: claim.name, person: null };
  return Buffer.from(JSON.stringify(pairing)).toString('base64');
}

/* Kennung der gebauten App aus ihrer Info.plist — so steht sie nicht im Code. */
function appBundleId() {
  const products = join(DERIVED, 'Build/Products');
  const dir = readdirSync(products).find((f) => f.endsWith('-iphonesimulator'));
  if (!dir) return null;
  const app = readdirSync(join(products, dir)).find((f) => f.endsWith('.app') && !/Runner|Stresshaus/i.test(f));
  if (!app) return null;
  try {
    return execFileSync('plutil', ['-extract', 'CFBundleIdentifier', 'raw', join(products, dir, app, 'Info.plist')], { encoding: 'utf8' }).trim() || null;
  } catch { return null; }
}

async function runDevice(options) {
  const { udid } = options;
  // XCTest lässt in InternalDaemon/tmp/Attachments Bildschirmaufnahmen zurück
  // (448 GB auf dem Stresshaus-iPad). Befunde stehen separat im Laufbericht.
  try { simctl(['shutdown', udid]); } catch { /* schon aus */ }
  simctl(['erase', udid]);
  try {
    await runDeviceTest(options);
  } finally {
    try { simctl(['shutdown', udid]); } catch { /* schon aus */ }
    simctl(['erase', udid]);
  }
}

function runDeviceTest({ udid, label, xctestrun, env, record, setStep, coverage, bundleId }) {
  return new Promise((resolve, reject) => {
    try { simctl(['boot', udid]); } catch { /* läuft schon */ }
    /* Jeder Lauf mit frisch installierter App: der Simulator bleibt stehen, und mit ihm Fehlerbuch,
       Ansicht und umgelegte Schalter des letzten Laufs — alte Serverfehler kamen so als neue Befunde
       zurück (#41), und der Start fand das Panel in einer fremden Ansicht (#25). */
    try { simctl(['bootstatus', udid, '-b']); if (bundleId) simctl(['uninstall', udid, bundleId]); } catch { /* nicht installiert */ }
    const logStream = spawn('xcrun', ['simctl', 'spawn', udid, 'log', 'stream', '--style', 'compact', '--predicate', 'process == "hauser"'], { stdio: ['ignore', 'pipe', 'ignore'] });
    let current = `${label}: Start`;
    logStream.stdout.on('data', (chunk) => {
      for (const line of String(chunk).split('\n')) {
        if (LOG_FINDINGS.some((re) => re.test(line))) {
          setStep(current);
          record('iOS-Log', describeLogLine(line));
        }
      }
    });
    const test = spawn('xcodebuild', [
      'test-without-building', '-xctestrun', xctestrun, '-destination', `id=${udid}`,
    ], { env: { ...process.env, ...Object.fromEntries(Object.entries(env).map(([k, v]) => [`TEST_RUNNER_${k}`, v])) } });
    let buffer = '';
    const onLine = (line) => {
      const stepLine = line.match(/STRESSHAUS-SCHRITT (.*)$/);
      if (stepLine) { current = stepLine[1]; setStep(stepLine[1]); return; }
      const finding = line.match(/STRESSHAUS-BEFUND \[(.*?)\] (.*)$/);
      const cover = line.match(/STRESSHAUS-ABDECKUNG (.*)$/);
      const failure = line.match(/error: -\[.*\] : (.*)$/);
      if (finding) { current = finding[1]; setStep(finding[1]); record('iOS', finding[2]); }
      else if (cover) { const key = `${label} ${cover[1]}`; coverage[key] = (coverage[key] ?? 0) + 1; }
      else if (failure) { setStep(current); record('iOS-Test', failure[1]); }
    };
    const feed = (chunk) => {
      buffer += String(chunk);
      const lines = buffer.split('\n');
      buffer = lines.pop();
      lines.forEach(onLine);
    };
    test.stdout.on('data', feed);
    test.stderr.on('data', feed);
    test.on('error', (error) => { logStream.kill('SIGTERM'); reject(error); });
    test.on('close', () => {
      if (buffer) onLine(buffer);
      logStream.kill('SIGTERM');
      try { simctl(['shutdown', udid]); } catch { /* schon aus */ }
      resolve();
    });
  });
}

export async function crawlIos({ apiOrigin, record, setStep, coverage, tileLimit, seed = null, operate = false, unrest = false, log = console.log }) {
  if (!existsSync(join(SWIFT_REPO, 'project.yml'))) {
    record('iOS', `Swift-Repo fehlt unter ${SWIFT_REPO}`);
    return;
  }
  const xctestrun = buildForTesting(log);
  const bundleId = appBundleId();
  let current = 'iOS: Start';
  const proxy = await startProxy(apiOrigin, (line) => { setStep(current); record('iOS-Server', line); }, unrest);
  const pairing = await pair(apiOrigin, proxy.origin);
  const household = await (await fetch(`${apiOrigin}/api/household-config`, { headers: { Origin: apiOrigin } })).json();
  const rooms = (household.rooms ?? []).map((room) => room.id).join(',');
  const env = {
    STRESSHAUS_PAIRING: pairing,
    STRESSHAUS_ROOMS: rooms,
    ...(Number.isFinite(tileLimit) ? { STRESSHAUS_TILE_LIMIT: String(tileLimit) } : {}),
    ...(seed === null ? {} : { STRESSHAUS_SEED: String(seed) }),
    ...(operate ? { STRESSHAUS_BEDIENEN: '1' } : {}),
    /* Ruhebild anpassen (R63): derselbe fremde Stand wie im Web, per Startargument in die App (Base64, damit
       Anführungszeichen den Argumentweg überstehen); die Startzahl wählt den Fall. */
    STRESSHAUS_STANDBY_LAYOUT: Buffer.from(HOSTILE_STANDBY_LAYOUTS[Math.abs(seed ?? 1) % HOSTILE_STANDBY_LAYOUTS.length].raw).toString('base64'),
  };
  const devices = [
    { label: 'iPhone', udid: ensureSimulator('Stresshaus iPhone', /^iPhone \d+$/) },
    { label: 'iPad', udid: ensureSimulator('Stresshaus iPad', /^iPad/) },
  ];
  for (const device of devices) {
    log(`iOS: ${device.label} …`);
    await runDevice({ ...device, xctestrun, env, record, setStep: (value) => { current = value; setStep(value); }, coverage, bundleId });
  }
  proxy.close();
}
