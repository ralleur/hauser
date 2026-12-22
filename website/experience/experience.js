// SPDX-License-Identifier: AGPL-3.0-only
import { scenes, narrative } from './tour.js?v=rooms-6';
import { copy } from './copy.js?v=rooms-6';
import { createExample } from './example.js?v=rooms-5';

const $ = id => document.getElementById(id);
const frame = $('home'), sheet = $('sheet'), stage = $('stage');
const mobile = matchMedia('(max-width: 767px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const device = () => mobile.matches ? 'mobile' : 'desktop';
const languageKey = 'hauser-website-language';
const languages = Object.keys(copy).sort((a, b) => copy[a].name.localeCompare(copy[b].name));
const selectors = [$('language'), $('sheet-language')];
const requested = new URLSearchParams(location.search).get('lang');
let locale = initialLocale();
const t = () => copy[locale];
const n = () => narrative[locale];
const send = (type, data = {}) => frame.contentWindow?.postMessage({ source: 'hauser-story', type, device: device(), locale, ...data }, location.origin);

let mode = 'welcome', scene = scenes[0], ready = false, phase = 0, request = 0;
let loading = false, failed = false, lamp = null, lastConfirmed = null;
let loadTimer, sceneTimer, autoStart = true, direct = false;
let fromExample = false, localePending = false, devicePending = false;
let example = null;
const installHashes = ['#install', '#setup', '#beta', '#app'];

// Enabled only on the hosted tour after the counter service is available.
const stats = $('demo-stats'), consent = $('count-steps');
const counted = new Set();
let sharing = false;
if (document.body.hasAttribute('data-demo-counts') && location.origin === 'https://hauserhome.app' &&
    window.top === window && !navigator.globalPrivacyControl && navigator.doNotTrack !== '1') {
  stats.hidden = false;
  consent.checked = false;
  consent.addEventListener('change', () => {
    sharing = consent.checked;
    if (sharing && !loading && !failed && scene.room) countStep('demo');
  });
}

function countStep(step) {
  if (!sharing || counted.has(step)) return;
  counted.add(step);
  const youtube = /^https:\/\/(?:[a-z0-9-]+\.)*(?:youtube\.com|youtu\.be)\//i.test(document.referrer);
  void fetch('https://hauser-feedback.imhauser.workers.dev/v1/demo', {
    method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    body: (youtube ? 'yt.' : 'other.') + step, keepalive: true,
  }).catch(() => { /* An unavailable counter must never interrupt the tour. */ });
}

function initialLocale() {
  if (languages.includes(requested)) return requested;
  if (/^\/de\/(?:index\.html)?$/.test(location.pathname)) return 'de';
  try {
    const saved = localStorage.getItem(languageKey);
    if (languages.includes(saved)) return saved;
  } catch { /* Browser preferences still work with blocked storage. */ }
  const preferences = navigator.languages?.length ? navigator.languages : [navigator.language];
  return preferences.map(tag => tag?.split('-')[0].toLowerCase()).find(code => languages.includes(code)) || 'en';
}

function updateLanguageUrl(explicit) {
  const url = new URL(location.href);
  if (explicit) {
    try { localStorage.setItem(languageKey, locale); } catch { /* Keep the explicit URL. */ }
  }
  if (explicit || !['en', 'de'].includes(locale)) url.searchParams.set('lang', locale);
  if (/^\/(?:de\/)?(?:index\.html)?$/.test(url.pathname)) url.pathname = locale === 'de' ? '/de/' : '/';
  if (url.href !== location.href) history.replaceState(history.state, '', url);
  const canonical = document.querySelector('link[rel=canonical]');
  if (canonical) canonical.href = 'https://hauserhome.app/' + (locale === 'de' ? 'de/' : '');
}

// Keep the same iframe, including its simulated states, across the breakpoint.
// Only the two wall views use a scaled panel on a phone.
function fitDemo() {
  const panel = !mobile.matches || (mode === 'story' && scene.panel);
  let width = stage.clientWidth, height = stage.clientHeight, scale = 1;
  if (!width || !height) return;
  if (panel) {
    const css = getComputedStyle(document.documentElement);
    const token = name => parseFloat(css.getPropertyValue('--story-panel-' + name));
    const aspect = Math.min(token('aspect'), Math.max(token('min-aspect'), width / height));
    const available = Math.min(width, height * aspect);
    width = Math.max(token('width'), available);
    height = width / aspect;
    scale = available / width;
  }
  Object.assign(frame.style, { width: width + 'px', height: height + 'px', transform: 'translate(-50%, -50%) scale(' + scale + ')' });
}
new ResizeObserver(fitDemo).observe(stage);

function renderLoading() {
  $('loading-phase').textContent = failed ? n().unavailable : n().phases[phase];
  $('loading-progress').value = phase;
  $('loading-slow-text').textContent = failed ? '' : n().slow;
  $('enter').textContent = failed ? t().retry : t().enter;
  $('enter').hidden = direct && !ready && !failed;
  $('skip').hidden = !ready;
  $('loading').hidden = ready;
  document.body.toggleAttribute('data-direct', direct && !ready);
}

function describeScene() {
  const [, title, text = ''] = n()[scene.id];
  if (failed || loading) return [failed ? n().error : n().loading, ''];
  if (!scene.room) return [title, text];
  const words = n().lamp;
  if (!lamp || lamp.phase === 'idle') return [lastConfirmed ? words.again : title, ''];
  if (lamp.phase !== 'confirmed') return [words[lamp.phase], ''];
  const name = (lamp.locale === locale && lamp.name?.trim()) || words.light;
  const result = !lamp.on ? words.off : lamp.kind === 'dim' ? words.changed : words.on;
  return [result.replace('{lamp}', () => name), lamp.on && lamp.dimmable && lamp.kind === 'toggle' ? words.hold : ''];
}

function renderGuide() {
  const guided = mode === 'story' && lamp?.here !== false;
  $('guide').hidden = !guided;
  $('mode').hidden = mode === 'welcome' || guided;
  $('mode').textContent = '← ' + n().resume;
  if (!guided) return;
  const [title, text] = describeScene();
  const chapter = mobile.matches && scene.panel ? n().panel : n()[scene.id][0];
  $('chapter-kicker').textContent = t().demo + ' · ' + chapter;
  if ($('chapter-title').textContent !== title) $('chapter-title').textContent = title;
  $('chapter-text').textContent = text;
  $('chapter-text').hidden = !text;
  $('example').hidden = !scene.room || !lastConfirmed;
  $('example').disabled = loading || lamp?.phase === 'pending';
  $('example-question').textContent = n().example;
  $('example-action').textContent = n().preview + ' →';
  $('more').hidden = scene.id !== 'quiet' || loading || failed;
  $('chapters').value = scene.id;
  $('retry-scene').hidden = !failed && lamp?.phase !== 'unavailable';
}

function localize() {
  document.documentElement.lang = locale;
  document.title = t().title;
  document.querySelector('meta[name=description]').content = t().description;
  document.querySelectorAll('[data-copy]').forEach(el => { el.innerHTML = t()[el.dataset.copy]; });
  document.querySelectorAll('[data-label]').forEach(el => { el.setAttribute('aria-label', t()[el.dataset.label]); });
  for (const select of selectors) {
    select.value = locale;
    select.previousElementSibling.textContent = locale.toUpperCase();
  }
  frame.title = t().frame;
  $('chapters').replaceChildren(...scenes.map(({ id }) => new Option(n()[id][0], id)), new Option(t().explore, 'explore'));
  $('chapters').setAttribute('aria-label', n().chapters);
  renderLoading();
  renderGuide();
  example?.setLocale(locale);
  if (sheet.open) renderSheet(sheet.dataset.view);
}

function setMode(next) {
  const previous = document.activeElement;
  clearTimeout(sceneTimer);
  mode = document.body.dataset.mode = next;
  $('welcome').hidden = mode !== 'welcome';
  frame.inert = mode === 'welcome' || loading || failed;
  frame.tabIndex = frame.inert ? -1 : 0;
  renderGuide();
  fitDemo();
  if (previous?.closest('[hidden]')) {
    if (mode === 'story') $('chapter-title').focus({ preventScroll: true });
    if (mode === 'explore') $('mode').focus({ preventScroll: true });
  }
}

function present(id) {
  if (!ready) {
    direct = true;
    renderLoading();
    return;
  }
  autoStart = direct = false;
  scene = scenes.find(item => item.id === id);
  document.body.dataset.scene = scene.id;
  loading = true;
  failed = false;
  lamp = null;
  if (id !== 'illustration') clearEntryHash();
  setMode('story');
  send('scene', { id, requestId: ++request });
  sceneTimer = setTimeout(() => finishScene(false), 25000);
}

function finishScene(ok) {
  clearTimeout(sceneTimer);
  loading = false;
  failed = !ok;
  if (!ok) ++request;
  frame.inert = !ok;
  frame.tabIndex = ok ? 0 : -1;
  if (ok && scene.room) countStep('demo');
  renderGuide();
}

function explore() {
  ++request;
  loading = failed = false;
  lamp = null;
  clearEntryHash();
  setMode('explore');
  send('explore');
}

function loadDemo() {
  ready = failed = loading = false;
  lamp = lastConfirmed = null;
  ++request;
  phase = 0;
  scene = scenes[0];
  setMode('welcome');
  $('loading-slow').hidden = true;
  renderLoading();
  clearTimeout(loadTimer);
  loadTimer = setTimeout(() => { $('loading-slow').hidden = false; }, 25000);
  const url = new URL(frame.dataset.demoSrc, location.href);
  url.searchParams.set('device', device());
  url.searchParams.set('lang', locale);
  // Reassigning the same #image URL only navigates within the failed document.
  if (frame.src === url.href) frame.contentWindow.location.reload();
  else frame.src = url.href;
}

function renderSheet(kind) {
  const c = t();
  const body = $('sheet-content');
  const panel = $('example-panel');
  panel.hidden = kind !== 'example';
  body.hidden = !panel.hidden;
  sheet.setAttribute('aria-labelledby', panel.hidden ? 'sheet-title' : 'example-title');
  if (kind === 'example') {
    // Keep the frame connected while the visitor chooses a system or a language.
    example ??= createExample(panel, {
      locale, demoSrc: frame.dataset.demoSrc,
      lightId: scene.room === 'wohnzimmer' && lastConfirmed?.room === scene.room ? lastConfirmed.lightId : '',
      showInstall: () => showSheet('get'), close: closeSheet,
      onReady: () => countStep('photo'),
    });
  } else if (kind === 'about') {
    body.innerHTML = `<h2 id="sheet-title">${c.aboutTitle}</h2><p>${c.aboutText}</p>
      <div class="photo-pair">${$('comparison').innerHTML}</div><p>${c.imageOptions}</p>
      <div class="sheet-links"><a href="https://github.com/ralleur/hauser" target="_blank" rel="noopener">${c.source}</a>
      <a href="/docs/using/room-images/" target="_blank" rel="noopener">${c.docs}</a></div>
      <p class="smallprint">${c.credits}</p>`;
  } else if (kind === 'get') {
    body.innerHTML = `${fromExample ? `<button class="detail-link" data-system="example">← ${n().backExample}</button>` : ''}
      <h2 id="sheet-title">${c.choose}</h2>
      <div class="system-choice"><button class="primary" data-system="ha">Home Assistant →</button>
      <button class="primary" data-system="apple">Apple Home →</button></div>`;
  } else {
    const ha = kind === 'ha';
    body.innerHTML = `<button class="detail-link" data-system="get">← ${c.back}</button>
      <h2 id="sheet-title">${ha ? 'Home Assistant' : 'Apple Home'}</h2>
      ${ha ? `<section class="sheet-section"><h3>${c.ha}</h3><p>${c.haText}</p>
        <a class="primary" data-install href="/docs/getting-started/home-assistant-app/" target="_blank" rel="noopener">${c.haCta}</a>
        <div class="sheet-links"><a data-install href="/docs/getting-started/docker-compose/" target="_blank" rel="noopener">${c.docker}</a></div></section>` : ''}
      <section class="sheet-section"><h3>${c.apple}</h3><p>${ha ? c.pairedText : c.appleText}</p>
        <a class="primary" data-install href="https://testflight.apple.com/join/WPcA1eE1" target="_blank" rel="noopener">${c.appleCta}</a>
        <div class="sheet-links"><a href="/docs/integrations/companion-app/" target="_blank" rel="noopener">${c.iosGuide}</a></div></section>
      ${ha ? `<section class="sheet-section"><h3>${c.android}</h3><p>${c.androidText}</p>
        <a class="primary" data-install href="/downloads/hauser-android-1.0.0-beta.5.apk" download>${c.androidCta}</a>
        <div class="sheet-links"><a href="${locale === 'de' ? '/de/android/' : '/android/'}">${c.androidGuide}</a></div></section>` : ''}
      <p class="smallprint">${c.beta}</p>`;
  }
}

function showSheet(kind, navigate = true) {
  if (navigate && sheet.open && sheet.dataset.view === kind) return;
  autoStart = false;
  if (navigate && !sheet.open) fromExample = kind === 'example';
  // Keep the embedded app's own room history intact while a dialog is open.
  if (navigate && ready && !loading && (!sheet.open || history.state?.sheetDepth)) {
    const sheetDepth = (history.state?.sheetDepth || 0) + 1;
    history.pushState({ sheetDepth, kind, fromExample }, '');
  }
  sheet.dataset.view = kind;
  renderSheet(kind);
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  $('close-sheet').focus();
}

function closeSheet() {
  if (history.state?.sheetDepth) history.go(-history.state.sheetDepth);
  else sheet.close();
}

function clearEntryHash() {
  const url = new URL(location.href);
  if (url.hash !== '#try' && !installHashes.includes(url.hash)) return;
  url.hash = '';
  history.replaceState(history.state, '', url);
}

function startWhenReady() {
  if (!ready || mode !== 'welcome' || sheet.open || document.hidden) return;
  if (direct || (autoStart && !reducedMotion.matches && document.activeElement === document.body)) present('illustration');
}

function followEntryLink() {
  if (installHashes.includes(location.hash)) showSheet('get');
  if (location.hash === '#try') {
    if (sheet.open) sheet.close();
    lastConfirmed = null;
    direct = true;
    if (!ready && failed) loadDemo();
    else present('illustration');
  }
}

window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== frame.contentWindow || event.data?.source !== 'hauser-demo') return;
  const data = event.data;
  if (data.type === 'loading' && !ready && data.phase >= phase) {
    phase = data.phase;
    renderLoading();
  }
  if (data.type === 'load-error' && !ready) {
    failed = true;
    clearTimeout(loadTimer);
    $('loading-slow').hidden = true;
    renderLoading();
  }
  if (data.type === 'ready' && !ready) {
    ready = true;
    failed = false;
    // The visitor may have switched while the iframe was still starting.
    if (new URL(frame.src).searchParams.get('lang') !== locale) send('locale');
    clearTimeout(loadTimer);
    renderLoading();
    startWhenReady();
  }
  if (mode !== 'story' || data.requestId !== request) return;
  if (loading && (data.type === 'scene-ready' || data.type === 'scene-error')) finishScene(data.type === 'scene-ready');
  if (data.type !== 'lamp' || !scene.room || typeof data.here !== 'boolean') return;
  if (!['idle', 'pending', 'confirmed', 'failed', 'unavailable'].includes(data.phase)) return;
  // Keep the last confirmed guide and its button steady until the final echo.
  if (data.phase === 'pending' && data.kind === 'dim') return;
  if (data.here && data.room !== scene.room) {
    const current = scenes.find(item => item.room && item.room === data.room);
    if (!current) return;
    scene = current;
    document.body.dataset.scene = scene.id;
    clearEntryHash();
  }
  if (data.here && data.phase === 'confirmed') {
    if (!data.lightId || typeof data.on !== 'boolean' || !['toggle', 'dim'].includes(data.kind)) return;
    lastConfirmed = { room: data.room, lightId: data.lightId };
    countStep('lamp');
  }
  lamp = { ...data, locale };
  renderGuide();
});

$('enter').addEventListener('click', () => failed ? loadDemo() : present('illustration'));
$('skip').addEventListener('click', explore);
$('mode').addEventListener('click', () => present(scene.id));
$('retry-scene').addEventListener('click', () => present(scene.id));
$('chapters').addEventListener('change', () => $('chapters').value === 'explore' ? explore() : present($('chapters').value));
$('more').addEventListener('click', event => { if (event.target.dataset.scene) present(event.target.dataset.scene); });
$('brand').addEventListener('click', () => {
  ++request;
  autoStart = direct = false;
  lastConfirmed = lamp = null;
  scene = scenes[0];
  if (ready) loading = failed = false;
  clearEntryHash();
  renderLoading();
  setMode('welcome');
});
$('example').addEventListener('click', () => showSheet('example'));
$('get').addEventListener('click', () => showSheet('get'));
$('about').addEventListener('click', () => showSheet('about'));
$('close-sheet').addEventListener('click', closeSheet);
sheet.addEventListener('cancel', event => {
  event.preventDefault();
  closeSheet();
});
sheet.addEventListener('close', () => {
  example?.destroy();
  example = null;
  if (installHashes.includes(location.hash)) clearEntryHash();
  if (devicePending && mode !== 'welcome') adaptDevice();
  else if (localePending && ready) send('locale');
  localePending = devicePending = false;
  startWhenReady();
});
window.addEventListener('popstate', event => {
  if (event.state?.sheetDepth) {
    fromExample = event.state.fromExample && !!lastConfirmed;
    showSheet(event.state.kind === 'example' && !lastConfirmed ? 'get' : event.state.kind, false);
  } else if (sheet.open) sheet.close();
  if (localePending) updateLanguageUrl(true);
});
window.addEventListener('hashchange', () => {
  if (!history.state?.sheetDepth) followEntryLink();
});
sheet.addEventListener('click', event => {
  const destination = event.target.dataset.system;
  if (destination === 'ha' || destination === 'apple') countStep('system');
  if (event.target.closest('a[data-install]')) countStep('install');
  if (destination) {
    if (history.state?.sheetDepth > 1 && (destination === 'get' || destination === 'example')) history.back();
    else showSheet(destination);
  }
  if (event.target === sheet) {
    const r = sheet.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeSheet();
  }
});
for (const select of selectors) {
  for (const code of languages) {
    const option = new Option(copy[code].name, code);
    option.lang = code;
    select.add(option);
  }
  select.parentElement.hidden = false;
  select.addEventListener('change', () => {
    locale = select.value;
    updateLanguageUrl(true);
    localize();
    if (sheet.open) localePending = true;
    else if (ready) send('locale');
  });
}
function adaptDevice() {
  if (mode === 'explore') send('explore');
  if (mode === 'story') present(scene.id);
  fitDemo();
}
document.addEventListener('visibilitychange', startWhenReady);
mobile.addEventListener('change', () => {
  if (sheet.open) devicePending = true;
  else adaptDevice();
});
$('reload-demo').addEventListener('click', loadDemo);
updateLanguageUrl(languages.includes(requested));
localize();
loadDemo();
followEntryLink();
