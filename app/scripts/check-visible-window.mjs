// SPDX-License-Identifier: AGPL-3.0-only
// Run from a scratch directory with a local Playwright installation.
// HAUSER_PLAYWRIGHT=/path/to/playwright node .../check-visible-window.mjs nachher webkit alle
// nachher/ contains Vite output (HAUSER_EXPERIENCE_PREVIEW=1 VITE_BACKEND=fake VITE_DEMO=0).
// Only local files and synthetic data are served. No public host, device or household API.
import { createRequire } from 'node:module';
import { readFileSync as file, writeFileSync as save, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { webkit, chromium } = require(process.env.HAUSER_PLAYWRIGHT ?? 'playwright');
const [stage = 'nachher', engine = 'webkit', mode = 'alle', output = '.'] = process.argv.slice(2);
const before = stage === 'vorher';
if (!['webkit', 'chrome'].includes(engine) || !['alle', 'matrix', 'fenster', 'post', 'klein'].includes(mode))
  throw new Error('test:window <Build> <webkit|chrome> <alle|matrix|fenster|post|klein> [Ausgabe]');
if (!existsSync(resolve(stage, 'index.html'))) throw new Error('Lokaler Testbuild fehlt. Siehe app/README.md.');
for (const path of ['protokoll', 'beleg'])
  mkdirSync(resolve(output, path), { recursive: true });
const base = 'https://hauser.invalid/';
const home = resolve(stage);
const br = engine === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'] });
const names = ['Atelier', 'Lesezimmer im zweiten Obergeschoss mit Wintergarten', 'Kücheninsel', 'Galerie', 'Bibliothek', 'Werkraum', 'Diele', 'Flur', 'Terrasse', 'Balkon', 'Hobbyzimmer', 'Musikraum', 'Speicher', 'Gartenhaus'];
const tag = (before ? 'vorher' : 'nachher') + '-' + engine;

function fixture(contacts = 28) {
  const modules = ['home', 'notes', 'system'];
  const rooms = names.map((name, i) => ({ name, id: 'saal' + i, hero: null, visibleEntities: [{ id: 'lampe', entityId: 'light.saal' + i, role: 'light', name: 'Wandlicht' }] }));
  for (let j = 0; j < contacts; j++)
    rooms[j % rooms.length].visibleEntities.push({ id: 'kontakt' + j, entityId: 'binary_sensor.kontakt_' + j, role: 'window', name: j === 1 ? 'Fensterkontakt am langen Galeriegeländer gegenüber vom Gartenzugang' : 'Fensterflügel ' + (j + 1) });
  return { schemaVersion: 4, enabledModules: modules, energy: null, mediaTargets: [], globalEntities: { sun: null, vacationMode: null, homeOffScript: null, laundry: { washer: null, dryer: null } }, navigation: modules.map((id, order) => ({ id, name: ['Home', 'Notizen', 'System'][order], order, target: { type: 'module', id } })), rooms };
}

async function open(w, h, { pwa = true, legacy = false, contacts = 28, visible = 0, safe = [0, 0, 0, 0], columns = 2, rows = 3 } = {}) {
  const ctx = await br.newContext({ locale: 'de-DE', viewport: { width: w, height: h }, isMobile: w < 1300 || pwa, hasTouch: true, deviceScaleFactor: 1, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const data = fixture(contacts);
  const settings = { version: 1, widthPreset: 'compact', panelSize: 15, roomsPerRow: columns, roomsRows: rows, slots: [{ id: 'slot-1', roomId: null }], homeView: 'rooms', sidebar: false };
  const api = { '/api/pairing/session': { mode: 'private' }, '/api/health': { status: 'ready', ok: true, schemaVersion: 4 }, '/api/household-config-mode': { mode: 'active' }, '/api/household-config': data, '/api/hotel-mode/status': { enabled: false }, '/api/config': { values: { 'hmi:backend': 'fake', 'hmi:library': 'fake', 'hmi:home-layout:v1': JSON.stringify(settings) } } };
  const unexpected = [], errors = [];
  await ctx.addInitScript(({ settings, legacy, pwa, visible }) => {
    localStorage.setItem('PARAGLIDE_LOCALE', 'de');
    localStorage.setItem('hmi:home-layout:v1', JSON.stringify(settings));
    Object.defineProperty(navigator, 'standalone', { value: pwa });
    if (visible)
      Object.defineProperty(visualViewport, 'height', { configurable: true, value: visible });
    if (legacy) {
      // Model an engine with no native hiding or activation semantics for popover.
      for (const key of ['showPopover', 'hidePopover', 'togglePopover', 'popover'])
        delete HTMLElement.prototype[key];
      new MutationObserver(() => { document.querySelectorAll('.security-detail[popover]').forEach(n => n.removeAttribute('popover')); }).observe(document, { subtree: true, childList: true });
    }
  }, { settings, legacy, pwa, visible });
  await ctx.routeWebSocket('**/*', ws => { unexpected.push('socket'); ws.close(); });
  await ctx.route('**/*', r => {
    const q = r.request(), u = new URL(q.url()), path = u.pathname;
    if (u.protocol === 'blob:' || u.protocol === 'data:')
      return r.continue();
    if (u.origin + '/' !== base) {
      unexpected.push('external');
      return r.abort();
    }
    if (path.startsWith('/api/')) {
      if (q.method() !== 'GET')
        unexpected.push(q.method() + ' ' + path);
      return r.fulfill({ status: api[path] ? 200 : 404, headers: { 'x-hmi-household-config-mode': 'active' }, json: api[path] ?? {} });
    }
    const f = resolve(home, path === '/' ? 'index.html' : '.' + path);
    if (!f.startsWith(home + '/') || !existsSync(f))
      return r.fulfill({ status: 404, body: '' });
    if (path.endsWith('.css') && safe.some(Boolean)) {
      // Substitute only values returned by the browser's env() for safe-area tests.
      let css = file(f, 'utf8');
      for (const [i, side] of ['top', 'right', 'bottom', 'left'].entries())
        css = css.replace(new RegExp('env\\(safe-area-inset-' + side + '(?:,[^)]*)?\\)', 'g'), safe[i] + 'px');
      return r.fulfill({ body: css, contentType: 'text/css' });
    }
    return r.fulfill({ path: f });
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(7500);
  p.on('pageerror', e => { errors.push(e.name); console.log(e.message.slice(0, 130)); });
  const wait = ms => p.waitForTimeout(ms);
  const shot = async (label) => p.screenshot({ path: resolve(output, 'beleg', tag + '-' + label + '.png'), ...(visible ? { clip: { x: 0, y: 0, width: w, height: visible } } : {}) });
  await p.goto(base, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-shell=panel], [data-shell=phone]').catch(async (e) => { console.log((await p.locator('body').innerText()).slice(0, 340)); throw e; });
  await wait(550);
  await p.evaluate(rooms => {
    const { runtime, backend } = window.__hmi;
    if (typeof backend.force !== 'function')
      throw Error('Missing local backend');
    const catalog = rooms.flatMap(r => r.visibleEntities.map(e => ({ entityId: e.entityId, name: e.name, area: r.id, deviceClass: e.role === 'window' ? 'window' : undefined, domain: e.entityId.split('.')[0] })));
    const seed = new Map(catalog.map((e, i) => [e.entityId, { on: e.domain === 'binary_sensor' && i % 3 === 1 }]));
    const source = new backend.constructor(seed, 0, catalog);
    source.callService = () => { throw Error('Real command disallowed'); };
    runtime.setBackend(source);
    window.inject = (id, on) => { seed.set(id, { on }); runtime.setBackend(new backend.constructor(seed, 0, catalog)); };
    window.notify = (id) => backend.createPersistentNotification('hauser_' + id, 'Testmeldung ' + id, 'Test im lokalen Haushalt');
  }, data.rooms);
  await wait(500);
  const metric = () => p.evaluate(() => {
    function rect(el) { if (!el)
      return null; const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height, b.bottom].map(v => Math.round(v)); }
    const g = document.querySelector('.home-room-grid:not([inert]),.phone-room-feed');
    const q = s => rect(document.querySelector(s));
    return { size: [innerWidth, innerHeight], view: visualViewport.height, root: [document.documentElement.scrollWidth, document.documentElement.scrollHeight, scrollY], shell: document.querySelector('[data-shell]')?.dataset.shell,
      app: q('.app,.phone-shell'), top: q('.status-bar,.phone-home-feed > div:first-of-type'), nav: q('.tab-nav,.phone-bottom-nav'), g: rect(g), tile: rect(g?.firstElementChild), count: g?.children.length, scroll: g?.scrollHeight, icon: q('.openings'), pop: q('.security-detail'), rows: document.querySelectorAll('.security-row').length };
  });
  return { p, ctx, wait, shot, metric, errors, unexpected };
}
const checks = [];

function record(test, meta = {}) {
  console.log(test, JSON.stringify(meta));
  checks.push({ test, ...meta });
  save(resolve(output, 'protokoll', tag + '-' + mode + '.json'), JSON.stringify(checks, null, 2));
}

function bounds(b, W, H, min = 0) {
  assert(b && b[0] >= -.5 && b[1] >= -.5 && b[2] >= min && b[3] >= min && b[0] + b[2] <= W + .5 && b[4] <= H + .5, JSON.stringify({ b, W, H, min }));
}

async function control(p, selector, W, H, min = 44) {
  const boxes = await p.locator(selector).evaluateAll(els => els.filter(b => b.getClientRects().length && getComputedStyle(b).visibility === 'visible').map(el => {
    const r = el.getBoundingClientRect();
    return { hit: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)), rect: [r.x, r.y, r.width, r.height, r.bottom], label: el.getAttribute('aria-label') || el.className };
  }));
  assert(boxes.length, selector);
  for (const b of boxes) {
    bounds(b.rect, W, H, min);
    assert(b.hit, JSON.stringify(b));
  }
  return boxes.length;
}

async function layout(t, W, H, top = 0, bottom = 0) {
  const { p, metric } = t;
  const info = await metric(), panel = info.shell === 'panel';
  assert.equal(info.root[0], W);
  assert(info.root[1] <= info.size[1] + 1 && info.root[2] === 0, JSON.stringify(info));
  assert.equal(info.app[3], H);
  bounds(info.top, W, H);
  bounds(info.nav, W, H);
  assert(info.nav[4] <= H - bottom + 1, JSON.stringify(info));
  const n = await control(p, panel ? '.tab-nav button.tab' : '.phone-bottom-nav button', W, H);
  const m = await control(p, panel ? '.status-bar button:not(.security-detail button)' : '.phone-home-feed > div:first-of-type button', W, H);
  if (panel) {
    const b = await p.locator('.mode-toggle').first().boundingBox();
    assert(b.y >= top - .5, JSON.stringify(b));
  }
  if (info.tile) {
    assert(info.tile[3] >= 96 && info.tile[2] >= 110, JSON.stringify(info));
    assert.equal(info.count, names.length);
  }
  const overflow = await p.evaluate(() => [...document.querySelectorAll('.app,.phone-shell,.tab-bar,.tab-nav,.status-bar,.home-room-grid:not([inert]),.phone-home-feed,.phone-room-feed,.phone-bottom-nav')].filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.className));
  assert.deepEqual(overflow, []);
  assert.deepEqual(t.errors, []);
  assert.deepEqual(t.unexpected, []);
  return { shell: info.shell, viewport: [W, H], top: info.top, nav: info.nav, buttons: [m, n], tile: info.tile?.slice(2, 4) };
}

async function inspectPanel(t, H, N) {
  const { p, wait } = t;
  const W = p.viewportSize().width;
  await p.locator('.openings').tap();
  await wait(190);
  const pop = await p.locator('.security-detail').boundingBox();
  assert(pop && pop.y >= 48 && pop.y + pop.height <= H - 74, JSON.stringify(pop));
  assert.equal(await p.locator('.security-row').count(), N);
  const title = p.locator('.security-head button');
  assert.equal(await title.evaluate(b => b === document.activeElement), true);
  await control(p, '.security-head button', W, H);
  const first = await title.boundingBox();
  const scroll = await p.locator('.security-list').evaluate(n => { n.scrollTop = n.scrollHeight; return [n.scrollTop, n.scrollWidth - n.clientWidth, n.lastElementChild.getBoundingClientRect().bottom, n.getBoundingClientRect().bottom]; });
  assert(scroll[1] <= 1 && scroll[2] <= scroll[3] + 1, JSON.stringify(scroll));
  if (N > 20)
    assert(scroll[0] > 0);
  assert.deepEqual(await title.boundingBox(), first);
  return { pop, rows: N, scroll: Math.round(scroll[0]) };
}

async function scrollRooms(t, w, h) {
  const { p, wait } = t;
  const head = await p.locator('.phone-home-feed > div:first-of-type').boundingBox();
  const scroll = await p.locator('.phone-home-scroll').evaluate(n => {
    const last = n.querySelector('.phone-room-card:last-child');
    last.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = last.getBoundingClientRect(), box = n.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return [n.scrollTop, last.contains(hit), box.height, box.bottom, document.querySelector('.phone-bottom-nav').getBoundingClientRect().top, n.scrollWidth - n.clientWidth];
  });
  assert(scroll[0] > 0 && scroll[1] && scroll[2] >= 44 && scroll[3] <= scroll[4] && scroll[5] <= 1, JSON.stringify(scroll));
  assert.deepEqual(await p.locator('.phone-home-feed > div:first-of-type').boundingBox(), head);
  await control(p, '.phone-bottom-nav button', w, h);
  await p.locator('.phone-home-scroll').evaluate(n => n.scrollTop = 0);
  await wait(80);
  return scroll;
}

async function smallPost() {
  const t = await open(390, 844, { pwa: false }), { p, wait, shot } = t;
  await p.evaluate(async () => { for (let i = 0; i < 28; i++)
    await window.notify('post_' + i); });
  await p.waitForSelector('.notification-fold');
  for (const [w, h] of [[390, 844], [507, 348], [360, 740]]) {
    await p.setViewportSize({ width: w, height: h });
    await wait(550);
    const report = await layout(t, w, h);
    await control(p, '.notification-controls button', w, h);
    await shot('Post-' + w + 'x' + h);
    const inbox = p.locator('.notification-inbox-button');
    const fold = p.locator('.notification-fold');
    await fold.tap();
    await wait(240);
    assert.equal(await fold.getAttribute('aria-expanded'), 'false');
    report.lastRoom = await scrollRooms(t, w, h);
    await inbox.tap();
    await p.waitForSelector('.notification-inbox[open]');
    await wait(140);
    await control(p, '.notification-inbox header button', w, h);
    await p.locator('.notification-inbox-list').evaluate(n => n.scrollTop = n.scrollHeight);
    await shot('Eingang-' + w + 'x' + h);
    await p.locator('.notification-inbox header button').tap();
    await wait(220);
    assert.equal(await fold.getAttribute('aria-expanded'), 'false');
    await fold.tap();
    await wait(190);
    assert.equal(await fold.getAttribute('aria-expanded'), 'true');
    record('Meldungen ' + w + '×' + h, report);
  }
  assert.deepEqual(t.errors, []);
  assert.deepEqual(t.unexpected, []);
  await t.ctx.close();
}

async function matrix() {
  const sizes = [[1024, 768], [768, 1024], [1080, 810], [810, 1080], [1194, 834], [834, 1194], [1366, 1024], [1024, 1366], [507, 768], [507, 348], [1024, 340], [1280, 720], [1440, 900], [1280, 800], [390, 844], [360, 740], [1024, 768]];
  const t = await open(1024, 768, { pwa: false }), { p, wait, shot } = t;
  for (const [w, h] of sizes) {
    await p.setViewportSize({ width: w, height: h });
    await wait(535);
    const report = await layout(t, w, h);
    assert.equal(await p.locator('.security-detail').count(), 0);
    if ([768, 507, 1194, 390, 1280, 1024].includes(w))
      await shot('App-' + w + 'x' + h);
    if (report.shell === 'panel') {
      report.panel = await inspectPanel(t, h, 28);
      if (w === 1194 || h === 340)
        await shot('Liste-' + w + 'x' + h);
      await p.locator('.security-head button').tap();
      await wait(110);
      assert.equal(await p.locator('.security-detail').count(), 0);
      const snap = await p.evaluate(() => {
        const grid = document.querySelector('.home-room-grid:not([inert])');
        const root = document.scrollingElement;
        grid.scrollTop = grid.scrollHeight;
        root.scrollTop = 200;
        const last = grid.lastElementChild.getBoundingClientRect();
        return [root.scrollTop, grid.scrollTop, last.bottom, document.querySelector('.tab-nav').getBoundingClientRect().top];
      });
      assert.equal(snap[0], 0);
      assert(snap[1] > 0 && snap[2] <= snap[3], JSON.stringify(snap));
      await p.locator('.home-room-grid:not([inert])').evaluate(n => n.scrollTop = 0);
    }
    if (report.shell === 'phone') {
      report.lastRoom = await scrollRooms(t, w, h);
    }
    record('Resize ' + w + '×' + h, report);
  }
  await t.ctx.close();
}

async function chromeModes() {
  for (const opt of [{ pwa: true, legacy: true, visible: 712 }, { pwa: true, safe: [24, 0, 20, 0] }, { pwa: false, visible: 654 }, { pwa: true, safe: [27, 26, 21, 26], columns: 4, rows: 5 }]) {
    const t = await open(1024, 768, opt), { p, wait, shot } = t;
    const safe = opt.safe ?? [opt.pwa ? 24 : 0, 0, 0, 0], H = opt.visible || 768;
    const label = opt.legacy ? 'alt' : opt.visible ? 'browser' : opt.columns ? 'safe' : 'pwa';
    if (before) {
      await shot(label + '-initial');
      if (!opt.legacy)
        await p.locator('.openings').tap();
      await wait(180);
      await shot(label + '-offen');
      record(label, await t.metric());
      await t.ctx.close();
      continue;
    }
    const report = await layout(t, 1024, H, safe[0], safe[2]);
    assert.equal(await p.locator('.security-detail').count(), 0);
    await shot(label + '-initial');
    report.panel = await inspectPanel(t, H, 28);
    await p.locator('.security-list').evaluate(n => n.scrollTop = 0);
    await wait(100);
    await shot(label + '-offen');
    await p.keyboard.press('Escape');
    await wait(120);
    assert(await p.locator('.openings').evaluate(el => el === document.activeElement));
    await p.keyboard.press('Enter');
    await wait(110);
    await p.locator('.security-head button').tap();
    await p.evaluate(() => window.inject('binary_sensor.kontakt_1', true));
    await wait(130);
    assert.equal(await p.locator('.security-detail').count(), 0);
    await p.locator('.openings').tap();
    await wait(100);
    await p.mouse.click(10, Math.floor(H / 2));
    await wait(120);
    assert.equal(await p.locator('.security-detail').count(), 0);
    await shot(label + '-zu');
    if (opt.visible) {
      for (const h of [510, 755, 602, 768]) {
        await p.evaluate(value => { Object.defineProperty(visualViewport, 'height', { value, configurable: true }); visualViewport.dispatchEvent(new Event('resize')); }, h);
        await wait(260);
        await layout(t, 1024, h, safe[0]);
      }
    }
    await p.locator('.tab[data-nav=notes]').tap();
    await wait(520);
    await p.locator('.tab[data-nav=home]').tap();
    await wait(640);
    assert.equal(await p.locator('.security-detail').count(), 0);
    assert.deepEqual(t.errors, []);
    assert.deepEqual(t.unexpected, []);
    record(label, report);
    await t.ctx.close();
  }
}

async function notifications() {
  for (const n of [0, 1, 28]) {
    const t = await open(1024, 768, { pwa: false, contacts: n }), { p, wait, shot } = t;
    assert.equal(await p.locator('.openings').count(), n ? 1 : 0);
    assert.equal(await p.locator('.notification-bell').count(), 0);
    if (n) {
      await inspectPanel(t, 768, n);
      await p.locator('.openings').tap();
      await wait(120);
      assert.equal(await p.locator('.security-detail').count(), 0);
      await p.evaluate(async (n) => { for (let i = 0; i < n; i++)
        await window.notify('post_' + i); }, n);
      await p.waitForSelector('.notification-bell');
      assert.equal((await p.locator('.notification-bell').innerText()).trim(), String(n));
      assert.equal(await p.locator('.notification-layer').count(), 0);
      await p.locator('.notification-bell').tap();
      await p.waitForSelector('.notification-inbox[open]');
      assert.equal(await p.locator('.notification-inbox article').count(), n);
      await p.locator('.notification-inbox-list').evaluate(el => el.scrollTop = el.scrollHeight);
      await wait(260);
      await control(p, '.notification-inbox header button', 1024, 768);
      await shot('Posteingang-' + n);
      await p.locator('.notification-inbox header button').tap();
      await wait(220);
      assert.equal(await p.locator('.notification-inbox').count(), 0);
      if (n === 28) {
        await p.evaluate(() => window.notify('test_safety'));
        await wait(350);
        const fold = p.locator('.notification-fold');
        assert.equal(await p.locator('.notification-stack .is-critical').count(), 1);
        await fold.tap();
        await wait(200);
        assert.equal(await fold.getAttribute('aria-expanded'), 'false');
        await p.evaluate(() => window.notify('normal'));
        await p.setViewportSize({ width: 768, height: 1024 });
        await wait(500);
        assert.equal(await fold.getAttribute('aria-expanded'), 'false');
        await p.locator('.tab[data-nav=notes]').tap();
        await wait(530);
        await p.locator('.tab[data-nav=home]').tap();
        await wait(550);
        assert.equal(await fold.getAttribute('aria-expanded'), 'false');
        await p.evaluate(() => window.notify('test_safety'));
        await wait(400);
        assert.equal(await fold.getAttribute('aria-expanded'), 'true');
        await shot('Warnung');
        await p.locator('.openings').tap();
        await wait(120);
        await control(p, '.security-head button', 768, 1024);
        await p.keyboard.press('Escape');
        await wait(120);
        await fold.tap();
        await wait(140);
        await fold.tap();
        await wait(160);
        assert.equal(await fold.getAttribute('aria-expanded'), 'true');
      }
    }
    assert.deepEqual(t.errors, []);
    assert.deepEqual(t.unexpected, []);
    record('Kontakte und Posteingang', { count: n });
    await t.ctx.close();
  }
}

try {
  if (!before && (mode === 'alle' || mode === 'klein'))
    await smallPost();
  if (mode === 'alle' || mode === 'fenster')
    await chromeModes();
  if (!before && (mode === 'alle' || mode === 'matrix'))
    await matrix();
  if (!before && (mode === 'alle' || mode === 'post'))
    await notifications();
}
finally {
  await br.close();
}
