<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  /* Only the same-origin presentation directs this demo. All light changes
     come from the normal image controls and their simulated confirmations. */
  import { onMount, tick } from 'svelte';
  import { appState } from '../state/app.svelte.ts';
  import { showScreen, endTransition } from '../state/nav.svelte.ts';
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
  import { commuteView, refreshCommute } from '../state/commute.svelte.ts';
  import { clockNow, setClockPreview } from '../state/clock.svelte.ts';
  import { demoSeeds } from './recording-mode.ts';
  import type { LightValue } from '../adapter/types.ts';

  const tell = (type: string, data: Record<string, unknown> = {}) => window.parent.postMessage({ source: 'hauser-demo', type, ...data }, location.origin);
  let lamp = $state<{ entityId: string; room: string; requestId: number } | null>(null);
  $effect(() => {
    if (!lamp) return;
    const value = runtime.reported(lamp.entityId) as LightValue | undefined;
    const here = appState.currentRoom === lamp.room;
    const on = value?.on === true;
    document.documentElement.toggleAttribute('data-lamp-hint', here && !on);
    tell('lamp', { requestId: lamp.requestId, here, on });
    return () => document.documentElement.removeAttribute('data-lamp-hint');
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
    function cancel() { controller.abort(); controller = new AbortController(); lamp = null; }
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
          const toggle = await waitFor(() => document.querySelector('.room-sheet .room-sheet-more'), signal);
          alive(signal);
          if (!toggle.closest('.room-sheet.is-controls-hidden')) (toggle as HTMLButtonElement).click();
        }
        // Only a rendered, bound source is a cue. No independent tour hitbox.
        const source = id === 'child' ? 'ceiling' : 'tv';
        await waitFor(() => document.querySelector('.scene-stage .scene.ready [data-renderer]')
          && document.querySelector('.hero-device-target[data-demo-source="' + source + '"]'), signal);
        alive(signal);
        const entityId = selection(room)?.bindings[source]?.entityId;
        if (!entityId) throw new Error('Missing demo lamp');
        lamp = { entityId, room, requestId };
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
        sheet.closest<HTMLElement>('.room-sheet-scrim')?.click();
        await Promise.all([closed, changeLocale(data.locale)]);
        if (signal.aborted || !mobile() || appState.currentRoom) return;
        appState.currentRoom = room;
        setupRoomSheet.showImage = imageOnly;
        setupRoomSheet.open = true;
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
  :global(html[data-lamp-hint][data-presentation-scene="illustration"] [data-demo-source="tv"]::after),
  :global(html[data-lamp-hint][data-presentation-scene="child"] [data-demo-source="ceiling"]::after) {
    opacity: 1;
    border-style: solid;
    background: transparent;
    box-shadow: var(--pill-edge), 0 0 var(--space-3) var(--color-accent-warm);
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
