<script lang="ts">
  import RoomHero from '../components/RoomHero.svelte';
  import HeroDeviceTargets from '../components/HeroDeviceTargets.svelte';
  import type { Selection } from '../room-images/scene/state.svelte.ts';
  import RoomControls from '../components/RoomControls.svelte';
  import { editMode, noteBlockedConfigAttempt } from '../state/edit-mode.svelte.ts';
  import PanelRoomSelector from '../components/PanelRoomSelector.svelte';
  import RoomLightingHint from '../components/RoomLightingHint.svelte';
  import RoomImageOnboarding from '../components/RoomImageOnboarding.svelte';
  import CameraPopout from '../components/CameraPopout.svelte';
  import { appState } from '../state/app.svelte.ts';
  import { roomHeroLightsOff } from '../state/commands.ts';
  import { simulation } from '../state/simulation.svelte.ts';
  import { resolveRoomHero } from '../components/room-hero-assets.ts';
  import { roomHeroConfig } from '../state/room-hero-config.svelte.ts';
  import { longpress } from '../actions/longpress.ts';
  import { swipeleft } from '../actions/swipeleft.ts';
  import { roomZoom } from '../actions/room-zoom.ts';
  import { fly } from 'svelte/transition';
  import { SvelteMap } from 'svelte/reactivity';
  import { roomDirection } from '../components/room-direction.ts';
  import { cubicOut } from 'svelte/easing';
  import { prefersReducedMotion, tokenDuration, withViewTransition } from '../motion/index.ts';
  import { tick, untrack } from 'svelte';
  import { ambientState, standbyDisplay } from '../state/ambient.svelte.ts';
  import { layoutManager } from '../state/layout-manager.svelte.ts';
  import { layoutHomeView, layoutRoomsPerRow, widthPreset, type HomeViewId, type LayoutSlotId } from '../state/layout-config.ts';
  import { cameraPopouts } from '../state/camera-popouts.svelte.ts';
  import { deviceDetail, openRoomEdit, roomEdit } from '../state/overlay.svelte.ts';
  import { currentMoment, initMoments } from '../state/moments.svelte.ts';
  import type { Component } from 'svelte';

  import { m } from '../../paraglide/messages.js';
  layoutManager.reconcileRooms(appState.rooms.map((room) => room.id));
  if (!appState.currentRoom) {
    appState.currentRoom = layoutManager.applied.slots[0]?.roomId ?? appState.rooms[0]?.id ?? null;
  }

  const preset = $derived(widthPreset(layoutManager.preview));
  const roomsPerRow = $derived(layoutRoomsPerRow(layoutManager.preview));
  /* R30: „Alle Räume" tauscht Bild und Raumauswahl gegen ein Kachelraster;
     die Kontrollfläche gehört dann ganz den Szenen und Geräten. Das Raster
     kommt erst, wenn die Ansicht gewählt ist — im Vollbild bleibt der
     Startpfad unverändert. */
  let renderedHomeView = $state<HomeViewId>(untrack(() => layoutHomeView(layoutManager.preview)));
  let viewChanging = $state(false);
  let stageEl: HTMLDivElement | undefined = $state();
  let viewRequest = 0;
  let homeViewChange: Promise<void> = Promise.resolve();
  const requestedHomeView = $derived(layoutHomeView(layoutManager.preview));
  const roomsView = $derived(renderedHomeView === 'rooms');
  /* Bildsteuerung (Owner 2026-10-19): nur das Raumbild, die Kontrollfläche
     bleibt draußen; bedient wird über die Geräte im Bild. Ein Wisch wechselt
     den Raum, langer Druck öffnet die Konfiguration. */
  const imageView = $derived(renderedHomeView === 'image');
  let { onview, revealDevices = $bindable(false) }: {
    onview: (image: boolean, room: string | null) => void;
    revealDevices?: boolean;
  } = $props();
  // Keep the entire outgoing room alive until the incoming room has a frame.
  const frames = new SvelteMap<string, Selection | null>();
  function frame(id: string, scene: Selection | null | undefined) {
    if (scene === undefined) frames.delete(id);
    else frames.set(id, scene);
  }
  let displayed = $state(untrack(() => appState.currentRoom));
  let dragLeft = $state(0), dragRight = $state(0);
  let swipeDir = $state<1 | -1 | null>(null);
  let moving = $state(false);
  const drag = $derived(imageView && appState.rooms.length > 1 && !moving && displayed === appState.currentRoom
    && !prefersReducedMotion() ? dragLeft + dragRight : 0);
  function neighbour(id: string, delta: number) {
    const rooms = appState.rooms;
    const i = rooms.findIndex(r => r.id === id);
    return rooms[(i + delta + rooms.length) % rooms.length]?.id;
  }
  const peer = $derived(displayed !== appState.currentRoom ? appState.currentRoom
    : displayed && drag ? neighbour(displayed, drag < 0 ? 1 : -1) : null);
  const direction = $derived(drag ? (drag < 0 ? 1 : -1) : swipeDir ??
    (displayed && peer ? roomDirection(appState.rooms, displayed, peer) : 1));
  const pages = $derived([displayed, peer].filter((id): id is string => !!id));
  const travel = $derived(peer && frames.has(peer) ? drag : 0);
  function endDrag() { dragLeft = dragRight = 0; }
  $effect(() => {
    const id = appState.currentRoom;
    if (!displayed || !id || roomsView || viewChanging || prefersReducedMotion()) {
      displayed = id;
      moving = false;
      swipeDir = null;
      return;
    }
    if (id === displayed) { moving = false; swipeDir = null; return; }
    if (!frames.has(id)) { moving = false; return; }
    // Establish the starting transform even when decoding hits the cache.
    stageEl?.getBoundingClientRect();
    moving = true;
    const timer = setTimeout(() => {
      displayed = id;
      moving = false;
      swipeDir = null;
    }, tokenDuration(stageEl ?? null, 'enter'));
    return () => clearTimeout(timer);
  });
  let HomeRoomGrid = $state<Component<{
    rooms: typeof appState.rooms;
    activeIds: readonly string[];
    suspended: boolean;
    roomsPerRow: number;
    rows: number;
    onselect: (roomId: string) => void;
  }> | null>(null);
  $effect(() => {
    if (!roomsView || HomeRoomGrid) return;
    void import('../components/HomeRoomGrid.svelte')
      .then((module) => { HomeRoomGrid = module.default; })
      .catch(() => { /* ohne Kacheln weiter */ });
  });
  $effect(() => {
    const next = requestedHomeView;
    const request = ++viewRequest;
    if (next === untrack(() => renderedHomeView)) return;
    untrack(() => { homeViewChange = changeHomeView(next, request); });
  });

  async function changeHomeView(next: HomeViewId, request: number): Promise<void> {
    if (next === 'rooms' && !HomeRoomGrid) {
      const module = await import('../components/HomeRoomGrid.svelte');
      if (request !== viewRequest) return;
      HomeRoomGrid = module.default;
    }
    viewChanging = 'startViewTransition' in document && !prefersReducedMotion();
    await withViewTransition(async () => {
      if (request !== viewRequest) return;
      stageEl?.querySelector('[data-room-zoom-preview]')?.remove();
      renderedHomeView = next;
      await tick();
      if (!viewChanging) return;
      // Capture the decoded tile, including its finished image crossfade.
      const card = next === 'rooms'
        ? stageEl?.querySelector<HTMLElement>('[data-room-id="' + CSS.escape(appState.currentRoom ?? '') + '"]')
        : stageEl?.querySelector<HTMLElement>(':scope > .room-hero');
      if (next === 'rooms') card?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      const deadline = performance.now() + tokenDuration(stageEl ?? null, 'enter') * 2;
      while (card && !card.classList.contains('has-hero') && performance.now() < deadline && request === viewRequest) {
        // Rendering (including animation frames) pauses during snapshot updates.
        await new Promise<void>((resolve) => setTimeout(resolve, tokenDuration(stageEl ?? null, 'fast')));
      }
    });
    if (request === viewRequest) viewChanging = false;
  }

  async function zoomRoom(roomId: string | null, view: HomeViewId = layoutManager.lastRoomView): Promise<void> {
    if (roomId) {
      // Name the chosen source tile before taking the old transition snapshot.
      selectRoom(layoutManager.applied.slots[0].id, roomId);
      await tick();
    }
    layoutManager.setHomeView(roomId ? view : 'rooms');
    await tick();
    await homeViewChange;
  }
  const sidebar = $derived(layoutManager.applied.sidebar);
  let panelsHidden = $state(false);
  const activeRoomIds = $derived(panelsHidden ? [] : layoutManager.preview.slots.map((slot) => slotRoom(slot.roomId)?.id ?? ''));
  $effect(() => {
    panelsHidden = !sidebar || roomsView || imageView;
  });
  $effect(() => {
    if (!sidebar || !panelsHidden || roomsView || imageView) return;
    const show = () => { panelsHidden = false; };
    window.addEventListener('pointerdown', show, { capture: true });
    return () => window.removeEventListener('pointerdown', show, { capture: true });
  });
  /* Automatisch ausblenden (Layout-Menü, Owner-Wunsch 2026-09-27): nach der
     eingestellten Zeit ohne Berührung, Maus oder Taste fliegt die Fläche
     hinaus wie beim Wisch. Solange das Layout-Menü offen ist, bleibt sie —
     dort wird gerade an ihr gedreht. */
  $effect(() => {
    const { panelAutoHide, panelAutoHideSeconds } = layoutManager.applied;
    if (!sidebar || !panelAutoHide || layoutManager.open) return;
    const delay = panelAutoHideSeconds * 1000;
    const hide = () => { panelsHidden = true; };
    let timer = setTimeout(hide, delay);
    const restart = () => { clearTimeout(timer); timer = setTimeout(hide, delay); };
    const events = ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const;
    for (const type of events) window.addEventListener(type, restart, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      for (const type of events) window.removeEventListener(type, restart, { capture: true });
    };
  });

  const layoutStyle = $derived(
    `--layout-total:${preset.totalPercent}%;--slot-min:${preset.slotMinPx}px;--hero-min:${preset.heroMinPx}px;--slot-count:${layoutManager.preview.slots.length}`,
  );

  /* Ein Konfigurationsmodus (Owner 2026-10-19): langer Druck auf den
     Hintergrund und der Wisch nach links öffnen den Raum-Konfigurationsmodus
     des gezeigten Raums. Dort stehen auch Breite, Ansicht und Raster, die
     früher in der Leiste von rechts lagen. Im Bedienen-Modus zählt es als
     Versuch; in der Bildsteuerung erklärt schon der erste den Weg übers h,
     damit der Weg zur Freigabe erkennbar bleibt. */
  function openConfig(): void {
    if (!editMode.active) { noteBlockedConfigAttempt(imageView); return; }
    const roomId = appState.currentRoom ?? appState.rooms[0]?.id;
    if (roomId) openRoomEdit(roomId);
  }

  function stepRoom(delta: 1 | -1): void {
    const rooms = appState.rooms;
    if (rooms.length < 2) return;
    swipeDir = delta;
    const index = Math.max(0, rooms.findIndex((room) => room.id === appState.currentRoom));
    selectRoom(layoutManager.applied.slots[0].id, rooms[(index + delta + rooms.length) % rooms.length].id);
  }

  /* Bildsteuerung: ein kurzer Tipp auf eine Stelle ohne Gerät zeigt für
     einen Moment, was wo liegt, und den Weg zurück zur Leiste
     (ralleur/hauser#42: ohne Geräte im Bild fand man nicht mehr heraus).
     Langer Druck und Wisch zählen nicht als Tipp. */
  // No scene command while the incoming picture is still loading or sliding.
  $effect(() => onview(imageView, imageView && panelsHidden && !peer && !viewChanging ? displayed ?? null : null));
  let revealTimer: ReturnType<typeof setTimeout> | undefined;
  let freeDown = { at: 0, x: 0, y: 0 };
  function onFreeDown(event: PointerEvent): void {
    freeDown = { at: event.timeStamp, x: event.clientX, y: event.clientY };
  }
  function onFreeTap(event: PointerEvent): void {
    if (!imageView || !panelsHidden) return;
    if (event.timeStamp - freeDown.at > 350 || Math.hypot(event.clientX - freeDown.x, event.clientY - freeDown.y) > 12) return;
    showHelp();
  }
  function showHelp(keyboard = false): void {
    revealDevices = true;
    if (keyboard) void tick().then(() => stageEl?.querySelector<HTMLButtonElement>('.image-control-hint')?.focus({ preventScroll: true }));
    clearTimeout(revealTimer);
    revealTimer = setTimeout(() => {
      const focused = stageEl?.querySelector('.image-control-hint:focus-visible');
      if (focused) focused.addEventListener('blur', () => { revealDevices = false; }, { once: true });
      else revealDevices = false;
    }, 4000);
  }
  $effect(() => {
    appState.currentRoom;
    panelsHidden;
    imageView;
    revealDevices = false;
    return () => clearTimeout(revealTimer);
  });

  async function showDevices(event: MouseEvent) {
    panelsHidden = false;
    if (event.detail === 0) {
      await tick();
      const panels = stageEl?.querySelector('.home-panels');
      const first = panels?.querySelector<HTMLButtonElement>('.light-tile button, button.light-tile') ?? panels?.querySelector('button');
      first?.focus({ preventScroll: true });
    }
  }

  function slotRoom(roomId: string | null) {
    return appState.rooms.find((room) => room.id === roomId) ?? appState.rooms[0];
  }

  function selectRoom(slotId: LayoutSlotId, roomId: string) {
    layoutManager.setAppliedRoom(slotId, roomId);
    appState.currentRoom = roomId;
    if (!roomsView) preloadNeighbours(roomId);
  }

  function selectRoomFromTile(roomId: string) {
    void zoomRoom(roomId, 'image');
  }

  /* Paket 5 (docs/20): Die Hero-Bilder der Nachbarräume liegen nach dem
     Antippen im Cache — der nächste Wechsel zeigt sie ohne Dekodierpause. */
  function preloadNeighbours(roomId: string): void {
    void import('../components/hero-preload.ts').then(({ neighbourRoomIds, preloadHeroes }) => {
      const ids = neighbourRoomIds(appState.rooms.map((room) => room.id), roomId);
      preloadHeroes(ids.map((id) => resolveRoomHero({
        target: 'panel',
        baseUrl: import.meta.env.BASE_URL,
        roomId: id,
        config: roomHeroConfig(id),
        sun: appState.heroSun,
        fallbackTheme: appState.theme,
        allAssignedLightsOff: simulation.lightsOff ?? roomHeroLightsOff(slotRoom(id)),
      })));
    }).catch(() => { /* ohne Vorladen weiter */ });
  }

  /* Kalendermomente: der Baustein kommt erst, wenn der Server einen Moment
     meldet — an normalen Tagen wird er nie geladen. Während einer Bedienung
     (Gerätedetail, Raum bearbeiten) bleibt er weg. */
  initMoments();
  let MomentCelebration = $state<Component | null>(null);
  const momentVisible = $derived(!standbyDisplay.shared && currentMoment() !== null
    && deviceDetail.mode === 'hidden' && roomEdit.mode === 'hidden');
  $effect(() => {
    if (!momentVisible || MomentCelebration) return;
    void import('../components/MomentCelebration.svelte')
      .then((module) => { MomentCelebration = module.default; })
      .catch(() => { /* ohne Konfetti weiter */ });
  });
</script>

<!-- Wisch von rechts nach links irgendwo auf der Bühne öffnet den Raum-
     Konfigurationsmodus (früher das Layout-Menü, Owner 2026-10-19); in der
     Bildsteuerung wechselt er stattdessen den Raum. Die Kontrollfläche behält
     ihre eigene Geste. -->
<div class="home-stage" data-home-view={renderedHomeView} class:has-two-slots={layoutManager.preview.slots.length === 2}
     class:is-rooms-view={roomsView} class:is-view-changing={viewChanging} style={layoutStyle} bind:this={stageEl}
     use:roomZoom={{ enabled: !viewChanging && !layoutManager.open && deviceDetail.mode === 'hidden' && roomEdit.mode === 'hidden' && !ambientState.active, roomsView, onZoom: zoomRoom }}
     use:swipeleft={{ onSwipe: () => (imageView ? stepRoom(1) : openConfig()), move: false, ignore: '.home-panels, .image-edge-pull, .quick-dim-hit, .quick-dimmer', threshold: 120, angle: 60, onDrag: x => { dragLeft = x; }, onDragEnd: endDrag }}
     use:swipeleft={{ onSwipe: () => stepRoom(-1), move: false, direction: 'right', ignore: '.home-panels, .image-edge-pull, .quick-dim-hit, .quick-dimmer', threshold: 120, angle: 60, enabled: imageView, onDrag: x => { dragRight = x; }, onDragEnd: endDrag }}>
  {#if !roomsView}
    {#each pages as id (id)}
      {@const side = id === displayed ? (moving ? -direction : 0) : (moving ? 0 : direction)}
      <RoomHero roomId={id} primary={id === displayed} following={!!drag}
                offset={`calc(${side * 100}% + ${travel}px)`} onframe={frame} />
    {/each}
  {/if}

  <!-- Eigene freie Trefferfläche: sie liegt ausschließlich rechts neben den
       Kontrollflächen. Controls und Raumkacheln sind keine Nachfahren und können
       den Layout-Long-Press deshalb nicht versehentlich auslösen. -->
  <button type="button" class="hero-config-hitarea" tabindex={imageView && panelsHidden ? 0 : -1}
          aria-label={imageView ? m.img_panel_help() : m.home_free_hero_area()}
          use:longpress={{ onLongPress: openConfig }} onpointerdown={onFreeDown} onpointerup={onFreeTap}
          onclick={(event) => { if (!event.detail && imageView && panelsHidden) showHelp(true); }}></button>

  {#if imageView && sidebar}
    <!-- Vom linken Rand ins Bild gewischt, kommt die Leiste herein — dorthin,
         wohin sie beim Wisch nach links verschwindet. Der Rest der Bühne
         wechselt beim Wisch weiter den Raum. -->
    {#if panelsHidden}
      <div class="image-edge-pull" aria-hidden="true"
           use:swipeleft={{ onSwipe: () => { panelsHidden = false; }, move: false, direction: 'right', threshold: 60, angle: 60 }}></div>
    {/if}
  {/if}

  {#if !roomsView && displayed && !peer}
    <HeroDeviceTargets reveal={imageView && panelsHidden && revealDevices} scene={frames.get(displayed) ?? null} quickDim={imageView} onshow={sidebar ? showDevices : undefined} />
  {/if}

  <div class="camera-popout-layer">
    {#each cameraPopouts.items as item (item.entityId)}
      {#if item.mode === 'always' || item.roomId === appState.currentRoom}
        <CameraPopout {item} />
      {/if}
    {/each}
  </div>

  {#if sidebar}
  <div class="home-panels" inert={panelsHidden} class:is-hidden={panelsHidden} aria-label={m.home_control_surfaces()}
       use:swipeleft={{ onSwipe: () => { panelsHidden = true; }, angle: 55, enabled: !panelsHidden }}>
    {#each layoutManager.preview.slots as slot, index (slot.id)}
      {@const selected = slotRoom(slot.roomId)}
      <aside class="home-panel on-image" aria-label={m.home_control_surface({ number: index + 1 })}>
        {#if roomsView}
          {#if selected}
            <header class="panel-head">
              <h2 class="panel-title">{selected.name}</h2>
            </header>
          {/if}
        {:else}
          <PanelRoomSelector
            rooms={appState.rooms}
            selectedId={selected?.id ?? null}
            maxPerPage={layoutManager.preview.roomsPerPageMax}
            onselect={(roomId) => selectRoom(slot.id, roomId)}
          />
        {/if}

        <div class="panel-controls">
          {#if selected}
            {#key selected.id}
              <div class="panel-controls-page"
                   in:fly={{ x: direction * 100 + '%', opacity: 1, duration: tokenDuration(stageEl ?? null, 'enter'), easing: cubicOut }}
                   out:fly={{ x: -direction * 100 + '%', opacity: 1, duration: tokenDuration(stageEl ?? null, 'enter'), easing: cubicOut }}>
                <RoomControls room={selected} compactClimate />
              </div>
            {/key}
          {/if}
        </div>
      </aside>
    {/each}
  </div>

  {/if}

  {#if HomeRoomGrid}
    <HomeRoomGrid rooms={appState.rooms} activeIds={activeRoomIds} {roomsPerRow} suspended={!roomsView}
                  rows={layoutManager.preview.roomsRows} onselect={selectRoomFromTile} />
  {/if}

  {#if MomentCelebration && momentVisible}
    <MomentCelebration />
  {/if}

  <!-- Die Onboarding-Karte wirbt für ein eigenes Bühnenbild — ohne Bühne
       (Alle Räume) hat sie nichts, worauf sie zeigen könnte. -->
  {#if !roomsView}
    <RoomImageOnboarding />
    {#if displayed && !peer && !revealDevices}
      {#key displayed}<RoomLightingHint roomId={displayed} />{/key}
    {/if}
  {/if}
</div>
