<script lang="ts">
  import RoomHero from '../components/RoomHero.svelte';
  import HeroDeviceTargets from '../components/HeroDeviceTargets.svelte';
  import type { Selection } from '../room-images/scene/state.svelte.ts';
  import RoomControls from '../components/RoomControls.svelte';
  import { editMode, noteBlockedConfigAttempt } from '../state/edit-mode.svelte.ts';
  import PanelRoomSelector from '../components/PanelRoomSelector.svelte';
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
  import { fade } from 'svelte/transition';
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
  let visibleScene = $state.raw<Selection | null>(null);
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

  async function zoomRoom(roomId: string | null): Promise<void> {
    if (roomId) {
      // Name the chosen source tile before taking the old transition snapshot.
      selectRoom(layoutManager.applied.slots[0].id, roomId);
      await tick();
    }
    layoutManager.setHomeView(roomId ? layoutManager.lastRoomView : 'rooms');
    await tick();
    await homeViewChange;
  }
  /* Wisch nach links auf der Kontrollfläche lässt sie aus dem Bild fliegen —
     die Bühne gehört dann ganz dem Bild bzw. den Kacheln. Im Vollbild holt
     die nächste Berührung irgendwo sie zurück; der Tipp selbst wirkt weiter.
     In „Alle Räume" startet sie ausgeblendet — beim Wechsel in die Ansicht
     und nach dem Standby — und kommt erst, wenn eine Kachel angetippt wird
     (Owner-Wunsch 2026-09-12). */
  let panelsHidden = $state(false);
  const activeRoomIds = $derived(panelsHidden ? [] : layoutManager.preview.slots.map((slot) => slotRoom(slot.roomId)?.id ?? ''));
  $effect(() => {
    panelsHidden = (roomsView || imageView) && !ambientState.active;
  });
  $effect(() => {
    if (!panelsHidden || roomsView || imageView) return;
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
    if (!panelAutoHide || layoutManager.open) return;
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
    const index = Math.max(0, rooms.findIndex((room) => room.id === appState.currentRoom));
    selectRoom(layoutManager.applied.slots[0].id, rooms[(index + delta + rooms.length) % rooms.length].id);
  }

  /* Bildsteuerung: ein kurzer Tipp auf eine Stelle ohne Gerät zeigt für
     einen Moment, was wo liegt, und den Weg zurück zur Leiste
     (ralleur/hauser#42: ohne Geräte im Bild fand man nicht mehr heraus).
     Langer Druck und Wisch zählen nicht als Tipp. */
  let revealDevices = $state(false);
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

  /* Paket 4 sah den Raumwechsel als View Transition vor. Verworfen nach
     Messung: das Hero-Bild kann daran gar nicht teilnehmen, weil sein neues
     Bild erst nach dem Dekodieren eingehängt wird — beide Schnappschüsse zeigen
     also dasselbe. Übrig blieb ein 240-ms-Auflösen der Kontrollfläche, das
     niemand sieht, bezahlt mit einem Vollbild-Schnappschuss pro Raumwechsel.
     Den Crossfade der Bühne macht weiterhin der Doppelpuffer in RoomHero. */
  function selectRoom(slotId: LayoutSlotId, roomId: string) {
    layoutManager.setAppliedRoom(slotId, roomId);
    appState.currentRoom = roomId;
    if (!roomsView) preloadNeighbours(roomId);
  }

  /* Ein erneuter Tipp auf einen sichtbaren Raum schließt die Kontrollfläche. */
  function selectRoomFromTile(roomId: string) {
    if (!panelsHidden && activeRoomIds.includes(roomId)) {
      panelsHidden = true;
      return;
    }
    selectRoom(layoutManager.applied.slots[0].id, roomId);
    panelsHidden = false;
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
     use:swipeleft={{ onSwipe: () => (imageView ? stepRoom(1) : openConfig()), move: false, ignore: '.home-panels, .image-edge-pull', threshold: 120, angle: 60 }}
     use:swipeleft={{ onSwipe: () => stepRoom(-1), move: false, direction: 'right', ignore: '.home-panels, .image-edge-pull', threshold: 120, angle: 60, enabled: imageView }}>
  {#if !roomsView}
    <RoomHero bind:visibleScene />
  {/if}

  <!-- Eigene freie Trefferfläche: sie liegt ausschließlich rechts neben den
       Kontrollflächen. Controls und Raumkacheln sind keine Nachfahren und können
       den Layout-Long-Press deshalb nicht versehentlich auslösen. -->
  <button type="button" class="hero-config-hitarea" tabindex={imageView && panelsHidden ? 0 : -1}
          aria-label={imageView ? m.img_device_help() : m.home_free_hero_area()}
          use:longpress={{ onLongPress: openConfig }} onpointerdown={onFreeDown} onpointerup={onFreeTap}
          onclick={(event) => { if (!event.detail && imageView && panelsHidden) showHelp(true); }}></button>

  {#if imageView}
    <!-- Vom linken Rand ins Bild gewischt, kommt die Leiste herein — dorthin,
         wohin sie beim Wisch nach links verschwindet. Der Rest der Bühne
         wechselt beim Wisch weiter den Raum. -->
    {#if panelsHidden}
      <div class="image-edge-pull" aria-hidden="true"
           use:swipeleft={{ onSwipe: () => { panelsHidden = false; }, move: false, direction: 'right', threshold: 60, angle: 60 }}></div>
    {/if}
  {/if}

  {#if !roomsView}
    <HeroDeviceTargets reveal={imageView && panelsHidden && revealDevices} scene={visibleScene} onshow={showDevices} />
  {/if}

  <div class="camera-popout-layer">
    {#each cameraPopouts.items as item (item.entityId)}
      {#if item.mode === 'always' || item.roomId === appState.currentRoom}
        <CameraPopout {item} />
      {/if}
    {/each}
  </div>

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

        <!-- Raumwechsel als Überblendung: alter und neuer Block liegen kurz
             übereinander (Grid-Zelle, CSS), der alte löst sich auf, der neue
             kommt weich herein — kein Sprung von einem Frame auf den nächsten. -->
        <div class="panel-controls">
          {#if selected}
            {#key selected.id}
              <div class="panel-controls-page"
                   in:fade={{ duration: prefersReducedMotion() ? 0 : 220, easing: cubicOut }}
                   out:fade={{ duration: prefersReducedMotion() ? 0 : 140, easing: cubicOut }}>
                <RoomControls room={selected} compactClimate />
              </div>
            {/key}
          {/if}
        </div>
      </aside>
    {/each}
  </div>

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
  {/if}
</div>
