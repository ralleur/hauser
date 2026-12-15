// SPDX-License-Identifier: AGPL-3.0-only
import { scenes, narrative, photoSeconds } from './tour.js?v=rooms-2';
import { copy } from './copy.js?v=rooms-2';

const $ = id => document.getElementById(id);
const frame = $('home'), sheet = $('sheet'), stage = $('stage');
const mobile = matchMedia('(max-width: 767px)');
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
let loading = false, failed = false, lampOn = false, inRoom = true;
let openingTimer, loadTimer, sceneTimer, queued = null;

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
  $('enter').textContent = failed ? t().retry : queued ? n().loading : t().enter;
}

function renderGuide() {
  const [chapter, title, text, onTitle, onText] = n()[scene.id];
  const index = scenes.indexOf(scene);
  $('chapter-kicker').textContent = t().demo + ' · ' + (mobile.matches && scene.panel ? n().panel : chapter);
  $('chapter-title').textContent = !inRoom ? chapter : lampOn ? onTitle : title;
  $('chapter-text').textContent = !inRoom ? n().away : lampOn ? onText : text;
  $('more').hidden = scene.id !== 'quiet';
  $('chapters').value = scene.id;
  $('chapter-number').textContent = String(index + 1).padStart(2, '0');
  $('mode').textContent = mode === 'explore' ? n().resume : t().explore;
  $('next').hidden = !scene.next && !failed;
  $('next').disabled = loading;
  $('next').textContent = failed ? t().retry : scene.next ? n()[scene.next][0] + ' →' : '';
  $('next').classList.toggle('highlight', lampOn || !scene.lamp);
  $('playback-status').textContent = mode === 'explore' ? '' : failed ? n().error : loading ? n().loading : '';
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
  $('chapters').replaceChildren(...scenes.map(({ id }) => new Option(n()[id][0], id)));
  $('chapters').setAttribute('aria-label', n().chapters);
  renderLoading();
  renderGuide();
  if (sheet.open) renderSheet(sheet.dataset.view);
}

function setMode(next) {
  clearTimeout(openingTimer);
  clearTimeout(sceneTimer);
  mode = document.body.dataset.mode = next;
  $('welcome').hidden = mode !== 'welcome';
  $('guide').hidden = mode !== 'story';
  $('controls').hidden = mode === 'welcome';
  frame.inert = mode === 'welcome' || loading;
  frame.tabIndex = frame.inert ? -1 : 0;
  renderGuide();
  fitDemo();
}

function present(id) {
  if (!ready) {
    queued = id;
    renderLoading();
    return;
  }
  scene = scenes.find(item => item.id === id);
  document.body.dataset.scene = scene.id;
  loading = true;
  failed = lampOn = false;
  inRoom = true;
  setMode('story');
  send('scene', { id, requestId: ++request });
  sceneTimer = setTimeout(() => finishScene(false), 25000);
}

function finishScene(ok) {
  clearTimeout(sceneTimer);
  loading = false;
  failed = !ok;
  frame.inert = false;
  frame.tabIndex = 0;
  renderGuide();
}

function explore() {
  ++request;
  loading = failed = false;
  setMode('explore');
  send('explore');
}

function loadDemo() {
  ready = failed = loading = false;
  queued = null;
  phase = request = 0;
  scene = scenes[0];
  setMode('welcome');
  $('loading').hidden = false;
  $('loading-slow').hidden = $('skip').disabled = true;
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
  const body = $('sheet-body');
  if (kind === 'about') {
    body.innerHTML = `<h2 id="sheet-title">${c.aboutTitle}</h2><p>${c.aboutText}</p>
      <div class="photo-pair">${$('comparison').innerHTML}</div><p>${c.imageOptions}</p>
      <div class="sheet-links"><a href="https://github.com/ralleur/hauser" target="_blank" rel="noopener">${c.source}</a>
      <a href="/docs/using/room-images/" target="_blank" rel="noopener">${c.docs}</a></div>
      <p class="smallprint">${c.credits}</p>`;
  } else if (kind === 'get') {
    body.innerHTML = `<h2 id="sheet-title">${c.choose}</h2>
      <div class="system-choice"><button class="primary" data-system="ha">Home Assistant →</button>
      <button class="primary" data-system="apple">Apple Home →</button></div>`;
  } else {
    const ha = kind === 'ha';
    body.innerHTML = `<button class="detail-link" data-system="get">← ${c.back}</button>
      <h2 id="sheet-title">${ha ? 'Home Assistant' : 'Apple Home'}</h2>
      ${ha ? `<section class="sheet-section"><h3>${c.ha}</h3><p>${c.haText}</p>
        <a class="primary" href="/docs/getting-started/home-assistant-app/" target="_blank" rel="noopener">${c.haCta}</a>
        <div class="sheet-links"><a href="/docs/getting-started/docker-compose/" target="_blank" rel="noopener">${c.docker}</a></div></section>` : ''}
      <section class="sheet-section"><h3>${c.apple}</h3><p>${ha ? c.pairedText : c.appleText}</p>
        <a class="primary" href="https://testflight.apple.com/join/WPcA1eE1" target="_blank" rel="noopener">${c.appleCta}</a>
        <div class="sheet-links"><a href="/docs/integrations/companion-app/" target="_blank" rel="noopener">${c.iosGuide}</a></div></section>
      ${ha ? `<section class="sheet-section"><h3>${c.android}</h3><p>${c.androidText}</p>
        <a class="primary" href="/downloads/hauser-android-1.0.0-beta.4.apk" download>${c.androidCta}</a>
        <div class="sheet-links"><a href="${locale === 'de' ? '/de/android/' : '/android/'}">${c.androidGuide}</a></div></section>` : ''}
      <p class="smallprint">${c.beta}</p>`;
  }
}

function showSheet(kind) {
  clearTimeout(openingTimer);
  sheet.dataset.view = kind;
  renderSheet(kind);
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  $('close-sheet').focus();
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
    queued = null;
    clearTimeout(loadTimer);
    renderLoading();
  }
  if (data.type === 'ready' && !ready) {
    ready = true;
    // The visitor may have switched while the iframe was still starting.
    if (new URL(frame.src).searchParams.get('lang') !== locale) send('locale');
    clearTimeout(loadTimer);
    $('loading').hidden = true;
    $('skip').disabled = false;
    $('enter').textContent = t().enter;
    if (!sheet.open && !document.hidden) {
      if (queued) present(queued);
      else openingTimer = setTimeout(() => present('illustration'), photoSeconds * 1000);
    }
    queued = null;
  }
  if (mode !== 'story' || data.requestId !== request) return;
  if (data.type === 'scene-ready' || data.type === 'scene-error') finishScene(data.type === 'scene-ready');
  if (data.type === 'lamp') {
    lampOn = data.on;
    inRoom = data.here;
    renderGuide();
  }
});

$('enter').addEventListener('click', () => failed ? loadDemo() : present('illustration'));
$('skip').addEventListener('click', explore);
$('mode').addEventListener('click', () => mode === 'explore' ? present(scene.id) : explore());
$('next').addEventListener('click', () => present(failed ? scene.id : scene.next));
$('chapters').addEventListener('change', () => present($('chapters').value));
$('more').addEventListener('click', event => { if (event.target.dataset.scene) present(event.target.dataset.scene); });
$('brand').addEventListener('click', () => {
  ++request;
  queued = null;
  if (ready) { loading = failed = false; renderLoading(); }
  setMode('welcome');
});
$('get').addEventListener('click', () => showSheet('get'));
$('about').addEventListener('click', () => showSheet('about'));
$('close-sheet').addEventListener('click', () => sheet.close());
sheet.addEventListener('click', event => {
  if (event.target.dataset.system) showSheet(event.target.dataset.system);
  if (event.target === sheet) {
    const r = sheet.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) sheet.close();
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
    if (ready) send('locale');
  });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(openingTimer); });
mobile.addEventListener('change', () => {
  if (mode === 'explore') send('explore');
  if (mode === 'story') present(scene.id);
  fitDemo();
});
$('reload-demo').addEventListener('click', loadDemo);
updateLanguageUrl(languages.includes(requested));
localize();
loadDemo();
if (['#install', '#setup', '#beta', '#app'].includes(location.hash)) showSheet('get');
if (location.hash === '#try') present('illustration');
