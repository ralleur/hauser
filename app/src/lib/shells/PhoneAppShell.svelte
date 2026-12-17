<script module lang="ts">
  export const shellKind = 'hmi-shell:phone' as const;
</script>

<script lang="ts">
  import '../../styles/phone-shell.css';
  /* Kartenstil-Attribut an der Wurzel — mit der Shell, nicht vor dem ersten Bild. */
  import '../state/card-style.svelte.ts';
  import '../../styles/room-tiles.css';
  import '../../styles/demo.css';
  import { onMount, tick, type Component } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import type { TransitionConfig } from 'svelte/transition';
  import { slideFade, tokenDuration } from '../motion/index.ts';
  import PhoneBottomNav from '../components/phone/PhoneBottomNav.svelte';
  import ScreenBoundary from '../components/ScreenBoundary.svelte';
  import PhoneHomeFeed from '../components/phone/PhoneHomeFeed.svelte';
  import { appState } from '../state/app.svelte.ts';
  import { mergedClimate, mergedLight, roomOpenings, roomPresence, roomTileTemperature } from '../state/commands.ts';
  import { connection, retryConnection } from '../state/connection.svelte.ts';
  import { applyPwaUpdate, pwaUpdatePrompt } from '../state/pwa-update-prompt.svelte.ts';
  import {
    phoneHeroVariantForRoom,
    projectPhoneRooms,
    reconcilePhoneRoomLayer,
    resolvePhoneHero,
    validPhoneRoom,
    type PhoneHeroVariant,
    type PhoneRoomLayer,
    type PhoneRoomSummary,
  } from '../state/phone-home.ts';
  import { endTransition, nav, normalizeScreen, projectPhoneTarget, showScreen, SCREENS } from '../state/nav.svelte.ts';
  import { isNativeApp, NAVIGATE_EVENT, type NavigateDetail } from '../native/bridge.ts';
  import { mediaAreaLabel, navTargetForScreen, phoneNavOrder, type PhoneNavTarget } from '../state/phone-nav-order.svelte.ts';
  import {
    centralClimateEdit, closeCentralClimateEdit, closePhoneActionEdit, closeRoomEdit,
    phoneActionEdit, roomEdit, setupRoomSheet,
  } from '../state/overlay.svelte.ts';
  import {
    createPhoneModalLifecycle,
    createPhoneLayerController,
    initialMediaTarget,
    observePhoneBackgroundReturn,
    rememberMediaTarget,
    restorePhoneFocus,
    type LayerChangeReason,
    type MediaRootTarget,
    type PhoneLayerController,
  } from '../state/phone-navigation.svelte.ts';
  import { createLatestPhoneLoader, createPhoneLayerLoader, createPhoneSystemLoader } from '../state/phone-lazy-loader.ts';
  import { whenIdle } from '../state/idle-prewarm.ts';
  import { shellLifecycle } from '../state/shell-lifecycle-instance.ts';
  import { undoOffer } from '../state/undo.svelte.ts';
  import { clockZoom, diagnostics } from '../state/hidden-gestures.svelte.ts';

  import { m } from '../../paraglide/messages.js';
  const conn = $derived(connection());
  const target = $derived(projectPhoneTarget(nav.screen));
  const systemActive = $derived(target.area === 'more' && target.subtarget === 'system');
  const activeTarget = $derived(navTargetForScreen(nav.screen));
  const activeMain = $derived(phoneNavOrder.order.slice(0, 3).includes(activeTarget) ? activeTarget : 'more');
  /* Eine Benennung für Panel und Phone (Paket 3, docs/20): Jeder Bereich
     heißt hier wie sein Tab im gemeinsamen Nav-Katalog — kein zweiter Satz
     Namen, der in anderen Sprachen ohnehin fehlen würde. */
  const targetName = $derived(
    target.area === 'media'
      ? (target.subtarget === 'audio' ? m.nav_media() : m.nav_library())
      : target.area === 'more'
        ? {
            energy: m.nav_energy(), shopping: m.nav_shopping(), reminders: m.nav_reminders(),
            ablage: m.nav_files(), system: m.nav_system(),
          }[target.subtarget]
        : target.area === 'calendar' ? m.nav_calendar() : m.nav_home(),
  );
  const roomSummaries = $derived(projectPhoneRooms(appState.rooms, {
    temperature: roomTileTemperature,
    light: mergedLight,
    climate: mergedClimate,
    windowOpen: (roomId, fallback) => roomOpenings(roomId, fallback).window,
    doorOpen: (roomId) => roomOpenings(roomId).door,
    presence: roomPresence,
  }));
  const selectedRoom = $derived(validPhoneRoom(appState.rooms, appState.currentRoom));
  /* Bildfassung für das Raumblatt: dieselbe wie auf der Kachel des Raums. */
  function sheetHeroVariantFor(roomId: string | null): PhoneHeroVariant {
    const base: PhoneHeroVariant = appState.heroSun
      ? (appState.heroSun.day ? 'light' : 'dark')
      : appState.theme;
    const summary = roomSummaries.find((candidate) => candidate.id === roomId);
    return summary ? phoneHeroVariantForRoom(summary, base, appState.heroEvening) : base;
  }
  const sheetHeroVariant = $derived(sheetHeroVariantFor(appState.currentRoom));
  type PhoneFeatureId = 'calendar' | 'media' | 'library-detail' | 'library' | 'energy'
    | 'shopping' | 'reminders' | 'ablage' | 'room' | 'room-edit' | 'central-climate'
    | 'phone-action';
  type PhoneScreenFeatureId = Exclude<PhoneFeatureId,
    'room' | 'room-edit' | 'central-climate' | 'phone-action'>;
  type PhoneFeatureModule = { default: Component<any> };
  const PHONE_SCREEN_LOADERS: Record<PhoneScreenFeatureId, () => Promise<PhoneFeatureModule>> = {
    calendar: () => import('../components/phone/PhoneCalendar.svelte'),
    media: () => import('../screens/MediaScreen.svelte'),
    'library-detail': () => import('../screens/LibraryDetailScreen.svelte'),
    library: () => import('../screens/LibraryScreen.svelte'),
    energy: () => import('../components/phone/PhoneEnergy.svelte'),
    shopping: () => import('../components/phone/PhoneShopping.svelte'),
    reminders: () => import('../components/phone/PhoneReminders.svelte'),
    ablage: () => import('../components/AblageScreen.svelte'),
  };
  const phoneScreenLoader = createLatestPhoneLoader(PHONE_SCREEN_LOADERS);
  const phoneFeatureLoader = createLatestPhoneLoader<'room' | 'room-edit' | 'central-climate' | 'phone-action', PhoneFeatureModule>({
    room: () => import('../components/phone/RoomControlSheet.svelte'),
    'room-edit': () => import('../components/RoomEdit.svelte'),
    'central-climate': () => import('../components/CentralClimateEdit.svelte'),
    'phone-action': () => import('../components/PhoneActionEdit.svelte'),
  });
  const featureStyleLoader = createLatestPhoneLoader({
    styles: () => import('../../styles/app.css'),
  });
  const phoneLayerLoader = createPhoneLayerLoader();
  const phoneSystemLoader = createPhoneSystemLoader();
  let MoreSheetComponent = $state<Component<any> | null>(null);
  let SystemScreenComponent = $state<Component<any> | null>(null);
  let moreLoadFailed = $state(false);
  let systemLoadFailed = $state(false);
  let systemLoading = $state(false);
  let featureStylesReady = $state(false);
  let featureStylesFailed = $state(false);
  let phoneFeatureRetries = $state({} as Partial<Record<PhoneFeatureId, number>>);
  let PhoneScreenComponent = $state<Component<any> | null>(null);
  let phoneScreenFailed = $state(false);
  let SceneEditComponent = $state<Component<any> | null>(null);
  const sceneEditorLoader = createLatestPhoneLoader({
    scene: () => import('../components/SceneEdit.svelte'),
  });
  let sceneEditorLoadFailed = $state(false);
  let sceneEditorRequested = $state(false);
  let sceneEditorLabel = $state('');

  function closeRequestedSceneEditor(): void {
    sceneEditorRequested = false;
    void import('../state/scene-edit-overlay.svelte.ts').then(({ closeSceneEdit }) => closeSceneEdit(true));
  }

  function ensureSceneEditor(): void {
    if (SceneEditComponent) return;
    ensureFeatureStyles();
    sceneEditorLoadFailed = false;
    void sceneEditorLoader.load('scene', (loaded) => {
      SceneEditComponent = loaded.default;
    }).catch(() => { sceneEditorLoadFailed = true; });
  }
  /* Rückgängig-Streifen (Paket 6): erst laden, wenn es etwas zurückzunehmen
     gibt — der Startpfad bleibt unberührt. */
  let UndoToastComponent = $state<Component<any> | null>(null);
  /* Versteckte Gesten (Paket 10): beide Ansichten kommen erst, wenn die Geste
     sie ruft — der Startpfad kennt nur die zwei Schalter. */
  let ClockZoomComponent = $state<Component<any> | null>(null);
  let DiagnosticsComponent = $state<Component<any> | null>(null);
  $effect(() => {
    if (!clockZoom.active || ClockZoomComponent) return;
    void import('../components/ClockZoom.svelte')
      .then((loaded) => { ClockZoomComponent = loaded.default; })
      .catch(() => { /* versteckte Geste: ein Fehlschlag bleibt folgenlos */ });
  });
  $effect(() => {
    if (!diagnostics.active || DiagnosticsComponent) return;
    void import('../components/DiagnosticsOverlay.svelte')
      .then((loaded) => { DiagnosticsComponent = loaded.default; })
      .catch(() => { /* versteckte Geste: ein Fehlschlag bleibt folgenlos */ });
  });
  $effect(() => {
    if (!undoOffer.active || UndoToastComponent) return;
    void import('../components/UndoToast.svelte')
      .then((loaded) => { UndoToastComponent = loaded.default; })
      .catch(() => { /* ohne Streifen bleibt der Eingriff trotzdem gefahren */ });
  });
  const activePhoneScreenId = $derived.by<PhoneScreenFeatureId | null>(() => {
    if (target.area === 'calendar') return 'calendar';
    if (target.area === 'media') {
      if (target.subtarget === 'audio') return 'media';
      return nav.screen === 'library-detail' ? 'library-detail' : 'library';
    }
    if (target.area !== 'more' || target.subtarget === 'system') return null;
    return target.subtarget;
  });

  function ensureFeatureStyles(): void {
    if (featureStylesReady || featureStylesFailed) return;
    void featureStyleLoader.load('styles', () => {
      featureStylesReady = true;
    }).catch(() => {
      featureStylesFailed = true;
    });
  }

  function retryFeatureStyles(): void {
    featureStylesFailed = false;
    ensureFeatureStyles();
  }

  function loadPhoneFeature(
    id: 'room' | 'room-edit' | 'central-climate' | 'phone-action',
    _retryVersion: number,
  ): Promise<PhoneFeatureModule> {
    return phoneFeatureLoader.loadValue(id);
  }

  function retryPhoneFeature(id: PhoneFeatureId): void {
    phoneFeatureRetries[id] = (phoneFeatureRetries[id] ?? 0) + 1;
  }

  function requestPhoneScreen(id: PhoneScreenFeatureId): void {
    phoneScreenFailed = false;
    void phoneScreenLoader.load(id, (loaded) => {
      PhoneScreenComponent = loaded.default;
    }).catch(() => {
      if (activePhoneScreenId === id) phoneScreenFailed = true;
    });
  }

  function retryPhoneScreen(): void {
    if (activePhoneScreenId) requestPhoneScreen(activePhoneScreenId);
  }

  function retryMoreResources(): void {
    if (featureStylesFailed) retryFeatureStyles();
    if (moreLoadFailed) ensureMoreSheet();
  }

  let phoneScreenDirection = $state<1 | -1>(1);

  /* Screenwechsel: Fade plus Versatz in Wischrichtung aus dem Motion-System;
     der alte Screen weicht in dieselbe Richtung (negierter Versatz). */
  function phoneScreenEnter(node: Element): TransitionConfig {
    return slideFade(node, { direction: phoneScreenDirection });
  }

  function phoneScreenExit(node: Element): TransitionConfig {
    return slideFade(node, { direction: -phoneScreenDirection });
  }

  function phoneContentTransition(node: Element): TransitionConfig {
    return {
      duration: tokenDuration(node, 'normal'),
      easing: cubicOut,
      css: (t) => `opacity:${t}`,
    };
  }

  let activeLayer = $state<PhoneRoomLayer | null>(null);
  let requestedLayer: PhoneRoomLayer = 'more';
  const moreOpen = $derived(activeLayer === 'more');
  const roomOpen = $derived(activeLayer === 'room');
  let modalBlocking = $state(false);
  let outroGeneration = $state(0);
  const hasMediaScreen = SCREENS.some(({ id }) => id === 'media');
  const hasLibraryScreen = SCREENS.some(({ id }) => id === 'library');
  let lastMediaTarget = $state<MediaRootTarget>(initialMediaTarget(SCREENS));
  let moreButton = $state<HTMLButtonElement>();
  let titleAnchor = $state<HTMLHeadingElement>();
  let focusTrigger: HTMLButtonElement | null = null;
  let layer = $state<PhoneLayerController | null>(null);
  let initialRoomReconciled = $state(false);
  let restoreFocusAfterOutro = false;
  let restoreFocusToTitle = false;
  let modalReleaseTimer: ReturnType<typeof setTimeout> | undefined;
  const modalLifecycle = createPhoneModalLifecycle(() => {
    modalBlocking = false;
    if (!restoreFocusAfterOutro) return;
    restoreFocusAfterOutro = false;
    const trigger = restoreFocusToTitle ? null : focusTrigger ?? moreButton ?? null;
    restoreFocusToTitle = false;
    void tick().then(() => restorePhoneFocus(trigger, titleAnchor ?? null));
  });

  function ensureMoreSheet(): void {
    moreLoadFailed = false;
    void phoneLayerLoader.load('more', (loaded) => {
      MoreSheetComponent = loaded.default;
    }).catch(() => {
      if (moreOpen) moreLoadFailed = true;
    });
  }

  function ensureSystemScreen(): void {
    if (SystemScreenComponent || systemLoading) return;
    systemLoadFailed = false;
    systemLoading = true;
    void phoneSystemLoader.load('system', (loaded) => {
      SystemScreenComponent = loaded.default;
    }).catch(() => {
      if (systemActive) systemLoadFailed = true;
    }).finally(() => {
      systemLoading = false;
    });
  }

  $effect(() => {
    if (!systemActive) {
      phoneSystemLoader.cancel();
      systemLoadFailed = false;
      return;
    }
    if (!SystemScreenComponent && !systemLoadFailed && !systemLoading) ensureSystemScreen();
  });

  $effect(() => {
    const id = activePhoneScreenId;
    const stylesReady = featureStylesReady;
    phoneScreenLoader.cancel();
    PhoneScreenComponent = null;
    phoneScreenFailed = false;
    if (id && stylesReady) requestPhoneScreen(id);
  });

  $effect(() => {
    lastMediaTarget = rememberMediaTarget(lastMediaTarget, nav.screen);
  });

  $effect(() => {
    if (target.area !== 'home' || activeLayer !== null
      || roomEdit.mode !== 'hidden' || centralClimateEdit.mode !== 'hidden'
      || phoneActionEdit.mode !== 'hidden') {
      ensureFeatureStyles();
    }
  });

  $effect(() => {
    const controller = layer;
    if (!controller) return;
    const action = reconcilePhoneRoomLayer(
      appState.rooms,
      appState.currentRoom,
      activeLayer,
      controller.isOpen(),
      initialRoomReconciled,
    );
    if (!initialRoomReconciled) initialRoomReconciled = true;
    if (action === 'open-current') {
      focusTrigger = null;
      openLayer('room');
    } else if (action === 'clear-stale') {
      appState.currentRoom = null;
    } else if (action === 'close-missing') {
      focusTrigger = null;
      controller.close('navigation');
    }
  });

  function handleLayerChange(open: boolean, reason: LayerChangeReason) {
    if (open) {
      clearTimeout(modalReleaseTimer);
      activeLayer = requestedLayer;
      if (requestedLayer === 'more' && !MoreSheetComponent) ensureMoreSheet();
      modalLifecycle.open();
      modalBlocking = true;
      restoreFocusAfterOutro = false;
      restoreFocusToTitle = false;
      return;
    }
    const closingLayer = activeLayer;
    activeLayer = null;
    if (closingLayer === 'more') {
      phoneLayerLoader.cancel();
      moreLoadFailed = false;
    }
    if (closingLayer === 'room' && focusTrigger === null) restoreFocusToTitle = true;
    if (closingLayer === 'room' && reason !== 'unmount') appState.currentRoom = null;
    const closingGeneration = modalLifecycle.beginClose();
    if (closingGeneration !== null) {
      outroGeneration = closingGeneration;
      // Lazy #await-Sheets liefern auf einzelnen Browsern kein verlässliches
      // Component-Outro-Event. Nach der maximalen Overlay-Dauer muss die
      // Inert-Sperre deshalb fail-safe fallen (Token --duration-enter = 300 ms,
      // so lang fliegen die Sheets aus).
      clearTimeout(modalReleaseTimer);
      modalReleaseTimer = setTimeout(() => handleOuterOutroEnd(), 300);
    }
    if (reason === 'unmount') {
      restoreFocusAfterOutro = false;
      modalLifecycle.destroy();
      modalBlocking = false;
      return;
    }
    restoreFocusAfterOutro = true;
  }

  function handleOuterOutroEnd() {
    clearTimeout(modalReleaseTimer);
    modalLifecycle.finishOutro(outroGeneration);
  }

  function closeLayer(reason: 'escape' | 'scrim' | 'close' | 'toggle' | 'selection' | 'navigation') {
    layer?.close(reason);
  }

  function openLayer(kind: PhoneRoomLayer) {
    requestedLayer = kind;
    if (layer?.isOpen()) {
      if (activeLayer === kind) return;
      layer.close('navigation');
    }
    layer?.open();
  }

  $effect(() => {
    if (layer && setupRoomSheet.open) {
      setupRoomSheet.open = false;
      openLayer('room');
    }
  });

  function openRoom(summary: PhoneRoomSummary, trigger: HTMLButtonElement) {
    const room = validPhoneRoom(appState.rooms, summary.id);
    if (!room) return;
    appState.currentRoom = room.id;
    setupRoomSheet.showImage = true;
    focusTrigger = trigger;
    openLayer('room');
    preloadNeighbourHeroes(room.id);
  }

  /* Wisch im Raumblatt: der Nachbarraum in Kachelreihenfolge, am Ende wieder
     von vorn. Das Blatt bleibt offen, nur der Raum wechselt. */
  function switchRoom(delta: 1 | -1): void {
    const ids = appState.rooms.map((room) => room.id);
    const index = ids.indexOf(appState.currentRoom ?? '');
    if (index < 0 || ids.length < 2) return;
    const next = ids[(index + delta + ids.length) % ids.length];
    appState.currentRoom = next;
    preloadNeighbourHeroes(next);
  }

  /* Paket 5 (docs/20): Nach dem Antippen liegen die Hero-Bilder der beiden
     Nachbarräume im Cache — die nächste Kachel öffnet ohne Ladepause. */
  function preloadNeighbourHeroes(roomId: string): void {
    void import('../components/hero-preload.ts').then(async ({ neighbourRoomIds, preloadHeroes }) => {
      const { roomHeroConfig } = await import('../state/room-hero-config.svelte.ts');
      const ids = neighbourRoomIds(appState.rooms.map((room) => room.id), roomId);
      preloadHeroes(ids.map((id) => resolvePhoneHero(
        import.meta.env.BASE_URL, id, sheetHeroVariantFor(id), roomHeroConfig(id),
      )));
    }).catch(() => { /* ohne Vorladen weiter */ });
  }

  function selectMain(target: PhoneNavTarget | 'more', trigger: HTMLButtonElement) {
    if (target === 'more') {
      focusTrigger = trigger;
      if (moreOpen) closeLayer('toggle');
      else openLayer('more');
      return;
    }
    if (activeLayer) closeLayer('navigation');
    navigatePhoneScreen(target === 'media' ? lastMediaTarget : target);
  }

  function selectMore(target: PhoneNavTarget) {
    closeLayer('selection');
    navigatePhoneScreen(target === 'media' ? lastMediaTarget : target);
  }

  function phoneScreenRank(screen: typeof nav.screen): number {
    const navTarget = navTargetForScreen(screen);
    const targetIndex = phoneNavOrder.order.indexOf(navTarget);
    const mediaDepth = navTarget === 'media' && screen !== 'media' ? 1 : 0;
    return Math.max(targetIndex, 0) * 2 + mediaDepth;
  }

  function navigatePhoneScreen(screen: typeof nav.screen): void {
    const currentRank = phoneScreenRank(nav.screen);
    const nextRank = phoneScreenRank(screen);
    if (nextRank !== currentRank) phoneScreenDirection = nextRank < currentRank ? -1 : 1;
    showScreen(screen);
  }

  function returnHome(): void {
    closeLayer('navigation');
    appState.currentRoom = null;
    closeRoomEdit(true);
    closeCentralClimateEdit(true);
    closePhoneActionEdit(true);
    if (sceneEditorRequested) closeRequestedSceneEditor();
    endTransition();
    navigatePhoneScreen('home');
  }

  onMount(() => {
    if (import.meta.env.DEV && import.meta.env.ROOM_SCENE && import.meta.env.VITE_DEMO==='1'
        && import.meta.env.VITE_BACKEND==='fake' && new URLSearchParams(location.search).has('werkstatt')) {
      void tick().then(()=>{
        if(nav.screen!=='home')return;
        const requested=new URLSearchParams(location.search).get('raum');
        const room=validPhoneRoom(appState.rooms,requested)??validPhoneRoom(appState.rooms,'wohnzimmer');
        if(room) {
          appState.currentRoom=room.id;
          openLayer('room');
        }
      });
    }
    const handleSceneEditOpen = (event: Event) => {
      sceneEditorRequested = true;
      sceneEditorLabel = (event as CustomEvent<{ label: string }>).detail.label;
      ensureSceneEditor();
    };
    window.addEventListener('hauser:scene-edit-open', handleSceneEditOpen);
    /* Companion-App (Plan 21, Stufe 4): Navigation von außen (Widget, Push)
       und der Widget-Schnappschuss — beides nur, wenn die Native-Brücke da ist. */
    const handleNavigate = (event: Event) => {
      const detail = (event as CustomEvent<NavigateDetail>).detail ?? {};
      if (detail.screen) showScreen(normalizeScreen(detail.screen));
    };
    window.addEventListener(NAVIGATE_EVENT, handleNavigate);
    let stopSnapshots: (() => void) | null = null;
    if (isNativeApp()) {
      void import('../state/widget-snapshot.ts').then((module) => { stopSnapshots = module.startWidgetSnapshots(); });
    }
    const browser = {
      get state() { return history.state; },
      pushState: (data: unknown, unused?: string, url?: string | URL | null) => history.pushState(data, unused ?? '', url),
      back: () => history.back(),
      addEventListener: (_type: 'popstate', listener: (event: PopStateEvent) => void) => window.addEventListener('popstate', listener),
      removeEventListener: (_type: 'popstate', listener: (event: PopStateEvent) => void) => window.removeEventListener('popstate', listener),
    };
    layer = createPhoneLayerController(browser, handleLayerChange);
    const stopBackgroundReturn = observePhoneBackgroundReturn(document, window, returnHome);
    const unregister = shellLifecycle.register(() => layer?.destroy());
    /* Paket 5 (docs/20): Bibliothek und Notizen kommen nach dem Home-Screen am
       häufigsten dran. Im Leerlauf — also nach dem ersten Bild — liegen ihre
       Chunks samt Snapshot bereit, der Tabwechsel zeigt dann kein Skelett. */
    const cancelPrewarm = whenIdle(() => {
      void phoneScreenLoader.loadValue('library').catch(() => {});
      void phoneScreenLoader.loadValue('calendar').catch(() => {});
    });
    return () => {
      window.removeEventListener('hauser:scene-edit-open', handleSceneEditOpen);
      window.removeEventListener(NAVIGATE_EVENT, handleNavigate);
      stopBackgroundReturn();
      stopSnapshots?.();
      cancelPrewarm();
      unregister();
      clearTimeout(modalReleaseTimer);
      phoneLayerLoader.cancel();
      phoneSystemLoader.cancel();
      layer?.destroy();
      layer = null;
    };
  });
</script>

{#snippet phoneScreenState()}
  {#if PhoneScreenComponent}
    <div class="phone-screen-content" in:phoneContentTransition>
      <ScreenBoundary><PhoneScreenComponent phone bind:titleAnchor /></ScreenBoundary>
    </div>
  {:else}
    <main class="phone-skeleton" aria-labelledby="phone-target-title">
      <section>
        <p class="phone-skeleton-label">Phone</p>
        <h1 bind:this={titleAnchor} id="phone-target-title" tabindex="-1">{targetName}</h1>
        {#if phoneScreenFailed}
          <p role="alert">{m.shell_load_failed()}</p>
          <button class="secondary-btn pressable" type="button" onclick={retryPhoneScreen}>{m.shell_retry()}</button>
        {:else}
          <p role="status" aria-live="polite">{m.shell_loading()}</p>
        {/if}
      </section>
    </main>
  {/if}
{/snippet}

{#snippet phoneLayerLoading(kind: 'more' | 'room', label: string)}
  <div class={`${kind}-sheet-scrim`} role="presentation">
    <div class={`${kind}-sheet`} role="dialog" aria-modal="true" aria-label={label}>
      <p role="status" aria-live="polite">{m.shell_loading()}</p>
    </div>
  </div>
{/snippet}

{#snippet phoneLayerError(kind: 'more' | 'room', label: string, retry: () => void, close: () => void)}
  <div class={`${kind}-sheet-scrim`} role="presentation">
    <div class={`${kind}-sheet`} role="dialog" aria-modal="true" aria-label={label}>
      <p role="alert">{m.shell_load_failed()}</p>
      <button class="secondary-btn pressable" type="button" onclick={retry}>{m.shell_retry()}</button>
      <button class="secondary-btn pressable" type="button" onclick={close}>{m.common_close()}</button>
    </div>
  </div>
{/snippet}

<div class="phone-shell" data-shell="phone" class:is-disconnected={conn.banner !== null}>
  <!-- Getrennt: eine kleine Marke über der Bühne statt einer Leiste, die den
       Inhalt nach unten schiebt. Sie ist selbst der Weg zurück (R2). -->
  {#if conn.banner !== null}
    <button class="phone-conn-chip" type="button" aria-live="polite"
            aria-label={`${conn.banner} — ${m.conn_retry()}`} onclick={retryConnection}>
      <span class="dot {conn.dot}"></span>{conn.banner}
    </button>
  {/if}
  <div class="phone-content-frame">
    {#key nav.screen}
      <div class="phone-screen-transition" in:phoneScreenEnter out:phoneScreenExit onoutroend={endTransition}>
        {#if target.area === 'home'}
          <ScreenBoundary><PhoneHomeFeed rooms={roomSummaries} currentRoom={roomOpen ? appState.currentRoom : null} online={conn.online} onopen={openRoom} bind:titleAnchor /></ScreenBoundary>
        {:else if featureStylesReady && activePhoneScreenId}
          {#if target.area === 'media'}
            <div class="phone-media-area">
              {#if nav.screen !== 'library-detail'}
                <nav class="phone-media-switcher" aria-label={mediaAreaLabel()}>
                  {#if hasMediaScreen}<button class="pressable" class:is-active={target.subtarget === 'audio'} type="button" aria-current={target.subtarget === 'audio' ? 'page' : undefined} onclick={() => navigatePhoneScreen('media')}>{m.nav_media()}</button>{/if}
                  {#if hasLibraryScreen}<button class="pressable" class:is-active={target.subtarget === 'library'} type="button" aria-current={target.subtarget === 'library' ? 'page' : undefined} onclick={() => navigatePhoneScreen('library')}>{m.nav_library()}</button>{/if}
                </nav>
              {/if}
              {@render phoneScreenState()}
            </div>
          {:else}
            {@render phoneScreenState()}
          {/if}
        {:else if featureStylesReady && target.area === 'more' && target.subtarget === 'system'}
          {#if SystemScreenComponent}
            <div class="phone-screen-content" in:phoneContentTransition>
              <ScreenBoundary><SystemScreenComponent phone bind:titleAnchor /></ScreenBoundary>
            </div>
          {:else}
            <main class="phone-skeleton" aria-labelledby="phone-target-title">
              <section>
                <p class="phone-skeleton-label">Phone</p>
                <h1 bind:this={titleAnchor} id="phone-target-title" tabindex="-1">{m.nav_system()}</h1>
                {#if systemLoadFailed}
                  <p role="alert">{m.shell_load_failed()}</p>
                  <button class="secondary-btn pressable" type="button" onclick={ensureSystemScreen}>{m.shell_retry()}</button>
                {:else}
                  <p role="status" aria-live="polite">{m.shell_loading()}</p>
                {/if}
              </section>
            </main>
          {/if}
        {:else}
          <main class="phone-skeleton" aria-labelledby="phone-target-title">
            <section>
              <p class="phone-skeleton-label">Phone</p>
              <h1 bind:this={titleAnchor} id="phone-target-title" tabindex="-1">{targetName}</h1>
              {#if featureStylesFailed}
                <p role="alert">{m.shell_load_failed()}</p>
                <button class="secondary-btn pressable" type="button" onclick={retryFeatureStyles}>{m.shell_retry()}</button>
              {:else}
                <p role="status" aria-live="polite">{m.phone_view_preparing()}</p>
              {/if}
            </section>
          </main>
        {/if}
      </div>
    {/key}
  </div>
  <div class="phone-navigation-frame">
    <PhoneBottomNav active={activeMain} {moreOpen} onselect={selectMain} bind:moreButton />
  </div>
  <!-- B-27 C: Ein wartender Service Worker wird angeboten, nicht erzwungen.
       Bewusst nicht modal und ohne Scrim: ohne Tap laeuft die alte Fassung
       stoerungsfrei weiter. Auf dem Kiosk erscheint der Hinweis nicht — dort
       aktiviert das Ambient-/Hidden-Gate unveraendert von selbst. -->
  {#if pwaUpdatePrompt.pending}
    <button class="phone-update-hint pressable" type="button" onclick={applyPwaUpdate}>
      <span class="phone-update-hint-text">{m.pwa_update_ready()}</span>
      <span class="phone-update-hint-action">{m.pwa_update_apply()}</span>
    </button>
  {/if}
  {#if moreOpen}
    {#if featureStylesReady && MoreSheetComponent}
      <ScreenBoundary><MoreSheetComponent current={nav.screen} onclose={closeLayer} onselect={selectMore} onouteroutroend={handleOuterOutroEnd} /></ScreenBoundary>
    {:else}
      {#if featureStylesFailed || moreLoadFailed}
        {@render phoneLayerError('more', 'Mehr', retryMoreResources, () => closeLayer('close'))}
      {:else}
        {@render phoneLayerLoading('more', 'Mehr')}
      {/if}
    {/if}
  {/if}
  {#if roomOpen && selectedRoom}
    {#if featureStylesReady}
      {#await loadPhoneFeature('room', phoneFeatureRetries.room ?? 0)}
        {@render phoneLayerLoading('room', 'Raumsteuerung')}
      {:then loaded}
        {@const RoomControlSheet = loaded.default}
        <ScreenBoundary><RoomControlSheet room={selectedRoom} heroVariant={sheetHeroVariant} heroVariantFor={sheetHeroVariantFor} onclose={closeLayer} onouteroutroend={handleOuterOutroEnd} onswitch={switchRoom} onnavigate={selectMore} /></ScreenBoundary>
      {:catch}
        {@render phoneLayerError('room', 'Raumsteuerung', () => retryPhoneFeature('room'), () => closeLayer('close'))}
      {/await}
    {:else}
      {#if featureStylesFailed}
        {@render phoneLayerError('room', 'Raumsteuerung', retryFeatureStyles, () => closeLayer('close'))}
      {:else}
        {@render phoneLayerLoading('room', 'Raumsteuerung')}
      {/if}
    {/if}
  {/if}
  {#if roomEdit.mode !== 'hidden'}
    {#if featureStylesReady}
      {#await loadPhoneFeature('room-edit', phoneFeatureRetries['room-edit'] ?? 0)}
        {@render phoneLayerLoading('room', 'Raum bearbeiten')}
      {:then loaded}
        {@const RoomEdit = loaded.default}
        <RoomEdit />
      {:catch}
        {@render phoneLayerError('room', 'Raum bearbeiten', () => retryPhoneFeature('room-edit'), () => closeRoomEdit(true))}
      {/await}
    {:else}
      {#if featureStylesFailed}
        {@render phoneLayerError('room', 'Raum bearbeiten', retryFeatureStyles, () => closeRoomEdit(true))}
      {:else}
        {@render phoneLayerLoading('room', 'Raum bearbeiten')}
      {/if}
    {/if}
  {/if}
  {#if phoneActionEdit.mode !== 'hidden'}
    {#if featureStylesReady}
      {#await loadPhoneFeature('phone-action', phoneFeatureRetries['phone-action'] ?? 0)}
        {@render phoneLayerLoading('room', 'Schnellzugriff')}
      {:then loaded}
        {@const PhoneActionEdit = loaded.default}
        <PhoneActionEdit />
      {:catch}
        {@render phoneLayerError('room', 'Schnellzugriff', () => retryPhoneFeature('phone-action'), () => closePhoneActionEdit(true))}
      {/await}
    {:else}
      {#if featureStylesFailed}
        {@render phoneLayerError('room', 'Schnellzugriff', retryFeatureStyles, () => closePhoneActionEdit(true))}
      {:else}
        {@render phoneLayerLoading('room', 'Schnellzugriff')}
      {/if}
    {/if}
  {/if}
  {#if centralClimateEdit.mode !== 'hidden'}
    {#if featureStylesReady}
      {#await loadPhoneFeature('central-climate', phoneFeatureRetries['central-climate'] ?? 0)}
        {@render phoneLayerLoading('room', 'Zentrale Klimasteuerung')}
      {:then loaded}
        {@const CentralClimateEdit = loaded.default}
        <CentralClimateEdit />
      {:catch}
        {@render phoneLayerError('room', 'Zentrale Klimasteuerung', () => retryPhoneFeature('central-climate'), () => closeCentralClimateEdit(true))}
      {/await}
    {:else}
      {#if featureStylesFailed}
        {@render phoneLayerError('room', 'Zentrale Klimasteuerung', retryFeatureStyles, () => closeCentralClimateEdit(true))}
      {:else}
        {@render phoneLayerLoading('room', 'Zentrale Klimasteuerung')}
      {/if}
    {/if}
  {/if}
  <!-- Nur wenn kein Raum-Sheet offen ist: das bringt den Szenen-Editor selbst mit. -->
  {#if !roomOpen && featureStylesReady && SceneEditComponent}
    <SceneEditComponent />
  {:else if !roomOpen && sceneEditorRequested}
    {#if sceneEditorLoadFailed || featureStylesFailed}
      {@render phoneLayerError('room', sceneEditorLabel, () => { if (featureStylesFailed) retryFeatureStyles(); ensureSceneEditor(); }, closeRequestedSceneEditor)}
    {:else}
      {@render phoneLayerLoading('room', sceneEditorLabel)}
    {/if}
  {/if}
  {#if UndoToastComponent}<UndoToastComponent />{/if}
{#if ClockZoomComponent && clockZoom.active}<ClockZoomComponent />{/if}
{#if DiagnosticsComponent && diagnostics.active}<DiagnosticsComponent />{/if}
</div>
