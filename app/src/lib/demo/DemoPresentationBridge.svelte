<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  /* Only the same-origin presentation directs this demo. All light changes
     come from the normal image controls and their simulated confirmations. */
  import { onMount, tick } from 'svelte';
  import { appState } from '../state/app.svelte.ts';
  import { dimming } from '../state/immersion-light.svelte.ts';
  import { nav, showScreen, endTransition } from '../state/nav.svelte.ts';
  import { layoutManager } from '../state/layout-manager.svelte.ts';
  import { setAppearanceMode } from '../state/theme.svelte.ts';
  import { isLocale } from '../../paraglide/runtime.js';
  import { changeLocale, localeState } from '../state/locale.svelte.ts';
  import { setUiModePreference } from '../state/ui-mode.svelte.ts';
  import { requestAmbientPreview, ambientState } from '../state/ambient.svelte.ts';
  import { setAmbientCityMap } from '../state/settings.svelte.ts';
  import { ensureAmbientMapStatus } from '../state/ambient-map.svelte.ts';
  import { closeDeviceDetail, closeRoomEdit, closeCentralClimateEdit, closeRoomClimate, setupRoomSheet } from '../state/overlay.svelte.ts';
  import { selection } from '../room-images/scene/state.svelte.ts';
  import { runtime } from '../adapter/runtime.svelte.ts';
  import { deviceOperable } from '../state/commands.ts';
  import { commuteView, refreshCommute } from '../state/commute.svelte.ts';
  import { clockNow, setClockPreview } from '../state/clock.svelte.ts';
  import { demoSeeds } from './recording-mode.ts';
  import { watchLampActions, type LampAction, type PresentationLamp } from './presentation-lamp.ts';
  import type { LightValue } from '../adapter/types.ts';

  const tell = (type: string, data: Record<string, unknown> = {}) => window.parent.postMessage({ source: 'hauser-demo', type, ...data }, location.origin);
  let activeRequest = $state<number | null>(null);
  let action = $state.raw<LampAction | null>(null);
  let restoringRoom = $state<string | null>(null);
  // Follow the app's own room switcher without replaying the scene.
  const selectedRoom = $derived(restoringRoom ?? appState.currentRoom ?? '');
  const tour = $derived(activeRequest === null ? null : { room: selectedRoom, requestId: activeRequest });
  let hintId = $state('');
  let confirmed = $state(false);
  const here = $derived(!!tour && nav.screen === 'home' && !ambientState.active &&
    (tour.room === 'wohnzimmer' || tour.room === 'kinderzimmer'));
  const lamps = $derived.by((): PresentationLamp[] => {
    if (!tour || !here) return [];
    const room = appState.rooms.find(room => room.id === tour?.room);
    const image = selection(tour.room);
    if (!room || !image?.sample) return [];
    return image.scene.lights.flatMap(({ id }) => {
      const entityId = image.bindings[id]?.entityId;
      const device = room.lights.find(device => device.entityId === entityId);
      if (!entityId || !device || (device.category ?? 'light') !== 'light' || !deviceOperable(entityId)) return [];
      const report = runtime.reported(entityId) as LightValue;
      return [{ lightId: id, entityId, name: device.name, on: report.on,
        dimmable: !!device.dimmable && !report.brightnessUnknown,
        brightness: report.brightnessUnknown ? undefined : report.brightness }];
    });
  });

  $effect(() => {
    if (!tour || !here) return;
    const watcher = watchLampActions(
      entityId => lamps.find(lamp => lamp.entityId === entityId),
      next => {
        action = next;
        if (next.phase === 'confirmed') confirmed = true;
      },
    );
    demoSeeds.presentationLamp = watcher;
    return () => {
      delete demoSeeds.presentationLamp;
      watcher.cancel();
      action = null;
      confirmed = false;
    };
  });

  // Use the existing drawing's hit layer. A button can be mounted outside
  // the phone crop, behind a tile or under an open detail sheet.
  function visibleButton(available: PresentationLamp[]) {
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('.hero-device-target.is-lamp[data-demo-source]')];
    for (const lamp of available) {
      const button = buttons.find(button => button.dataset.demoSource === lamp.lightId);
      if (!button || button.inert) continue;
      const rect = button.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      if (hit?.closest('.hero-device-hit-layer')?.parentElement === button.parentElement) return button;
    }
  }

  $effect(() => {
    if (!tour || !here || confirmed) return;
    let button: HTMLButtonElement | undefined;
    let delayed = false;
    function update() {
      const available = action
        ? lamps.filter(lamp => lamp.lightId === action?.lightId && lamp.entityId === action.entityId)
        : [...lamps].sort((a, b) => Number(a.on) - Number(b.on));
      const next = visibleButton(available);
      if (next !== button) button?.removeAttribute('data-lamp-hint');
      button = next;
      hintId = button?.dataset.demoSource ?? '';
      button?.toggleAttribute('data-lamp-hint', delayed);
    }
    // Keep the original delay and marker while waiting for an echo or retry.
    // Only the target follows the latest control and its availability.
    $effect(update);
    const timer = window.setTimeout(() => { delayed = true; update(); }, 4000);
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['inert'] });
    window.addEventListener('resize', update);
    document.addEventListener('transitionend', update);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener('resize', update);
      document.removeEventListener('transitionend', update);
      button?.removeAttribute('data-lamp-hint');
      hintId = '';
    };
  });

  let lastMessage = '';
  $effect(() => {
    if (!tour || restoringRoom) return;
    // The slider already shows live values. Describe the result once the drag ends.
    if (here && action && dimming.has(action.entityId)) return;
    const lamp = !here ? undefined : action
      ? lamps.find(lamp => lamp.entityId === action?.entityId && lamp.lightId === action.lightId)
      : lamps.find(lamp => lamp.lightId === hintId) ?? lamps.find(lamp => !lamp.on) ?? lamps[0];
    // A later scene may change the result. It cannot replay the last gesture.
    if (action?.phase === 'confirmed' && (lamp?.on !== action.on || lamp.brightness !== action.brightness)) {
      action = null;
      return;
    }
    const message = {
      ...tour, here, phase: !here ? 'idle' : action?.phase ?? (lamp ? 'idle' : 'unavailable'),
      lightId: lamp?.lightId ?? '', name: lamp?.name ?? '', dimmable: lamp?.dimmable ?? false,
      on: lamp?.on ?? false, brightness: lamp?.brightness, kind: action?.kind,
    };
    const key = JSON.stringify(message);
    if (key !== lastMessage) tell('lamp', message);
    lastMessage = key;
  });

  onMount(() => {
    const root = document.documentElement;
    const mobile = () => root.dataset.presentationDevice === 'mobile';
    root.dataset.presentation = 'guided';
    root.dataset.presentationDevice = new URLSearchParams(location.search).get('device') === 'mobile' ? 'mobile' : 'desktop';
    const initialCommute = commuteView.mode;
    // The sample route's timestamp must follow the same morning as the wall clock.
    demoSeeds.clock = clockNow;
    let controller = new AbortController();
    function cancel() {
      controller.abort(); controller = new AbortController();
      activeRequest = null; restoringRoom = null; lastMessage = '';
    }
    function alive(signal: AbortSignal) { if (signal.aborted) throw new DOMException('Scene cancelled', 'AbortError'); }
    function waitFor(find: () => Element | null | undefined, signal: AbortSignal): Promise<Element> {
      return new Promise((resolve, reject) => {
        const done = (element?: Element, error?: Error) => { clearInterval(timer); clearTimeout(timeout); signal.removeEventListener('abort', abort); error ? reject(error) : resolve(element!); };
        const check = () => { const element = find(); if (element) done(element); };
        const abort = () => done(undefined, new DOMException('Scene cancelled', 'AbortError'));
        const timer = window.setInterval(check, 60);
        const timeout = window.setTimeout(() => done(undefined, new Error('Scene did not become visible')), 20000);
        signal.addEventListener('abort', abort, { once: true });
        if (signal.aborted) abort(); else check();
      });
    }
    function wake() {
      if (!ambientState.active) return;
      const ambient = document.querySelector<HTMLElement>('.ambient.is-on');
      for (const type of ['pointerdown', 'pointerup']) ambient?.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: innerWidth / 2, clientY: innerHeight / 2, pointerId: 1 }));
    }
    async function present(id: string, requestId: number, signal: AbortSignal) {
      root.dataset.presentationScene = id;
      const morning = id === 'commute';
      const wall = morning || id === 'quiet';
      const panel = !mobile() || wall;
      const room = id === 'child' ? 'kinderzimmer' : 'wohnzimmer';
      const date = new Date(); date.setHours(morning ? 7 : 19, morning ? 24 : 42, 0, 0);
      setClockPreview(date);
      setAppearanceMode(id === 'energy' ? 'fixed-light' : 'fixed-dark');
      wake();
      await waitFor(() => !ambientState.active ? document.body : null, signal);
      alive(signal);
      closeDeviceDetail(true); closeRoomEdit(true); closeCentralClimateEdit(true); closeRoomClimate(true);
      if (panel || id === 'energy') document.querySelector<HTMLElement>('.room-sheet-scrim')?.click();
      layoutManager.finishHide(); endTransition();
      if (id !== 'energy') {
        layoutManager.setHomeView('image'); layoutManager.setAppliedRoom('slot-1', room);
      }
      appState.currentRoom = id === 'energy' ? null : room;
      setUiModePreference(panel ? 'panel' : 'phone');
      showScreen(id === 'energy' ? 'energy' : 'home');
      await tick(); alive(signal);
      await waitFor(() => document.querySelector(panel ? '[data-shell="panel"]' : '[data-shell="phone"]'), signal);
      alive(signal);

      if (wall) {
        // Choose the preview before it opens so standby never flashes the route.
        commuteView.mode = morning;
        setAmbientCityMap(true); void ensureAmbientMapStatus({ immediate: true });
        await refreshCommute(); alive(signal); requestAmbientPreview();
        await waitFor(() => document.querySelector(morning
          ? '.ambient.is-on.has-commute .commute-traffic-detail.is-drawn'
          : '.ambient.is-on:not(.has-commute) .ambient-content'), signal);
      } else if (id === 'energy') {
        await waitFor(() => document.querySelector('.energy-stage, .phone-energy'), signal);
      } else {
        if (!panel) {
          const card = await waitFor(() => document.querySelector('.room-sheet, .phone-room-card[data-room-id="' + room + '"]'), signal);
          alive(signal);
          if (!document.querySelector('.room-sheet')) (card as HTMLElement).click();
          // The loading placeholder is also a .room-sheet. Only the mounted
          // room controls can switch to the interactive picture.
          const toggle = await waitFor(() => document.querySelector('.room-sheet [data-demo-controls="' + room + '"]'), signal);
          alive(signal);
          if (!toggle.closest('.room-sheet.is-controls-hidden')) (toggle as HTMLButtonElement).click();
        }
        await waitFor(() => {
          const renderer = document.querySelector('.scene-stage .scene.ready [data-renderer]');
          const image = selection(room);
          if (!renderer || !image?.sample) return;
          const devices = appState.rooms.find(item => item.id === room)?.lights;
          const bound = image.scene.lights.filter(({ id }) =>
            devices?.some(device => device.entityId === image.bindings[id]?.entityId));
          // A room without fixtures can still be displayed and reported as unavailable.
          if (!bound.length) return renderer;
          return [...document.querySelectorAll<HTMLElement>('.hero-device-target.is-lamp[data-demo-source]')]
            .find(button => bound.some(({ id }) => id === button.dataset.demoSource));
        }, signal);
        alive(signal);
        activeRequest = requestId;
      }
      await tick(); alive(signal);
    }
    async function receive(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== window.parent || event.data?.source !== 'hauser-story') return;
      const data = event.data;
      if (data.type === 'locale' && isLocale(data.locale) && data.locale !== localeState.current) {
        const sheet = mobile() && document.querySelector('.room-sheet');
        const room = sheet && appState.currentRoom;
        if (!sheet || !room) return changeLocale(data.locale);
        const imageOnly = sheet.classList.contains('is-controls-hidden');
        const signal = controller.signal;
        // Closing the sheet pops its history entry. Finish that traversal
        // before opening the same room in the new shell or it closes immediately.
        const closed = new Promise<void>(resolve => {
          if (!history.state) return resolve();
          const done = () => {
            clearTimeout(timeout);
            window.removeEventListener('popstate', done);
            signal.removeEventListener('abort', done);
            resolve();
          };
          // Same upper bound as the phone shell's modal release for missing events.
          const timeout = window.setTimeout(done, 300);
          signal.addEventListener('abort', done, { once: true });
          window.addEventListener('popstate', done, { once: true });
        });
        restoringRoom = room;
        try {
          sheet.closest<HTMLElement>('.room-sheet-scrim')?.click();
          await Promise.all([closed, changeLocale(data.locale)]);
          if (signal.aborted || !mobile() || appState.currentRoom) return;
          appState.currentRoom = room;
          setupRoomSheet.showImage = imageOnly;
          setupRoomSheet.open = true;
        } finally {
          if (!signal.aborted) restoringRoom = null;
        }
      }
      if (data.type === 'explore') {
        cancel();
        root.dataset.presentation = 'explore';
        root.dataset.presentationDevice = data.device;
        delete root.dataset.presentationScene;
        setClockPreview(null);
        wake();
        commuteView.mode = initialCommute;
        setUiModePreference(mobile() ? 'phone' : 'panel');
        if (isLocale(data.locale)) await changeLocale(data.locale);
      }
      if (data.type === 'scene' && ['illustration', 'child', 'commute', 'energy', 'quiet'].includes(data.id)) {
        cancel(); const signal = controller.signal;
        root.dataset.presentation = 'guided';
        root.dataset.presentationDevice = data.device;
        try {
          if (isLocale(data.locale)) await changeLocale(data.locale);
          alive(signal);
          await present(data.id, data.requestId, signal);
          tell('scene-ready', { requestId: data.requestId });
        } catch {
          if (!signal.aborted) tell('scene-error', { requestId: data.requestId });
        }
      }
    }
    window.addEventListener('message', receive);
    tell('loading', { phase: 3 });
    const signal = controller.signal;
    void (async () => {
      await present('illustration', 0, signal);
      tell('loading', { phase: 4 });
      await document.fonts.ready; alive(signal);
      tell('ready');
    })().catch(() => { if (!signal.aborted) tell('load-error'); });
    return () => {
      cancel(); setClockPreview(null);
      delete demoSeeds.clock;
      delete root.dataset.presentation; delete root.dataset.presentationDevice; delete root.dataset.presentationScene;
      window.removeEventListener('message', receive);
    };
  });
</script>
<style>
  :global(html[data-presentation="guided"] .hero-device-target[data-lamp-hint]::after) {
    opacity: 1;
    border-style: solid;
    background: transparent;
    box-shadow: var(--pill-edge), 0 0 var(--space-3) var(--color-accent-warm);
  }
  @media (prefers-reduced-motion: reduce) {
    :global(html[data-presentation="guided"] .hero-device-target::after) { transition: none; }
  }
  :global(html[data-presentation="guided"][data-presentation-scene="commute"] .ambient-status),
  :global(html[data-presentation="guided"][data-presentation-scene="commute"] .ambient-greeting),
  :global(html[data-presentation="guided"][data-presentation-scene="commute"] .ambient-shopping),
  :global(html[data-presentation="guided"][data-presentation-scene="commute"] .ambient-postits),
  :global(html[data-presentation="guided"][data-presentation-scene="commute"] .ambient-week) { display: none; }
  :global(html[data-presentation-device="mobile"] .room-sheet-title) { font-size: clamp(var(--text-lg), 8vw, var(--text-xl)); overflow-wrap: normal; }
  :global(html[data-presentation="guided"] .status-bar),
  :global(html[data-presentation="guided"] .standby-fab) { visibility: hidden; pointer-events: none; }
</style>
