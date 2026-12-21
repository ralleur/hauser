<script lang="ts">
  import { prefersReducedMotion, tokenDuration } from '../../motion/index.ts';
  import { m } from '../../../paraglide/messages.js';
  import { onDestroy, onMount, tick } from 'svelte';
  import { roomDirection } from '../room-direction.ts';
  import ImageScenes from '../ImageScenes.svelte';
  import { longpress } from '../../actions/longpress.ts';
  import { noteBlockedConfigAttempt } from '../../state/edit-mode.svelte.ts';
  import { roomEdit } from '../../state/overlay.svelte.ts';
  import RoomControls from '../RoomControls.svelte';
  import HeroDeviceTargets from '../HeroDeviceTargets.svelte';
  import { simulator } from '../../state/hud.svelte.ts';
  import { selection, type Selection } from '../../room-images/scene/state.svelte.ts';
  import ArtButton from '../../room-images/scene/ArtButton.svelte';
  const scenes = $state<{a: Selection | null; b: Selection | null}>({a:null,b:null});
  import RoomWindowWeather from './RoomWindowWeather.svelte';
  import Icon from '../Icon.svelte';
  import RoomLightingHint from '../RoomLightingHint.svelte';
  import RoomBar from '../RoomBar.svelte';
  import PhoneNavIcon from './PhoneNavIcon.svelte';
  import { phoneNavOrder, navTargetLabel, type PhoneNavTarget } from '../../state/phone-nav-order.svelte.ts';
  import { phoneTargetVisible } from '../../state/module-config.svelte.ts';
  import { cubicOut } from 'svelte/easing';
  import { editMode } from '../../state/edit-mode.svelte.ts';
  import { openRoomEdit, setupRoomSheet } from '../../state/overlay.svelte.ts';
  import { SHEET_SWIPE_IGNORE, sheetReleaseOffset, swipedown } from '../../actions/swipedown.ts';
  import { swipeleft } from '../../actions/swipeleft.ts';
  import { appState, type Room } from '../../state/app.svelte.ts';
  import type { HeroImageCandidate } from '../room-hero-assets.ts';
  import { roomHeroConfig, roomImageFocus } from '../../state/room-hero-config.svelte.ts';
  import { resolvePhoneHero, type PhoneHeroVariant } from '../../state/phone-home.ts';
  import { closeDeviceDetail, closeRoomClimate, deviceDetail, roomClimate } from '../../state/overlay.svelte.ts';
  import { closeSceneEdit, sceneEdit } from '../../state/scene-edit-overlay.svelte.ts';
  import { createRetryableLazyLoader } from '../../state/lazy-loader.ts';
  import { wrappedFocusIndex, type LayerCloseReason } from '../../state/phone-navigation.svelte.ts';

  let {
    room,
    onclose,
    onouteroutroend,
    onswitch,
    onnavigate,
    heroVariant,
    heroVariantFor,
  }: {
    room: Room;
    onclose: (reason: Exclude<LayerCloseReason, 'back' | 'unmount' | 'navigation' | 'selection'>) => void;
    onouteroutroend: () => void;
    /** Wisch nach links (+1: nächster Raum) oder rechts (−1: voriger Raum). */
    onnavigate: (target: PhoneNavTarget) => void;
    onswitch?: (delta: 1 | -1) => void;
    heroVariant: PhoneHeroVariant;
    /** Bildfassung eines beliebigen Raums — für die Nachbarbilder beim Wisch. */
    heroVariantFor: (roomId: string) => PhoneHeroVariant;
  } = $props();

  /* Das Raumbild ist der Hintergrund des Blatts (Owner-Wunsch 2026-09-12,
     wie Apple Home): zwei Ebenen im Wechsel. Ohne Wischrichtung (erstes Bild,
     Theme- oder Lichtwechsel) blendet das Motiv über. Beim Wisch liegen die
     Bilder der Nachbarräume schon bereit: das nächste schiebt sich vom Rand
     her mit dem Finger ins Bild, nach dem Loslassen gleiten beide zu Ende —
     nirgends ein schwarzer Grund dazwischen (Owner-Befund 2026-09-12). */
  let layerA = $state<HeroImageCandidate | null>(null);
  let layerB = $state<HeroImageCandidate | null>(null);
  let controlsHidden = $state(false);
  $effect(() => {
    if (setupRoomSheet.showImage) {
      setupRoomSheet.showImage = false;
      controlsHidden = true;
    }
  });
  let headActions = $state<HTMLDivElement>();
  let revealDevices = $state(false);
  function configureRoom() {
    if (!editMode.active) { noteBlockedConfigAttempt(true); return; }
    revealDevices = false;
    openRoomEdit(room.id, 'overview', 'sheet');
  }
  $effect(() => {
    room.id;
    controlsHidden;
    revealDevices = false;
  });
  let front = $state<'a' | 'b'>('a');
  const visibleScene = $derived(scenes[front]);
  const shownHero = $derived(front === 'a' ? layerA : layerB);
  let heroRequest = 0;
  let heroRequested = '';
  let fadeLayer = $state<'a' | 'b' | null>(null);
  let fadeTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(fadeTimer));
  const heroKey = (roomId: string, variant: PhoneHeroVariant) => {
    // The demo scene paints its own light. Swapping the night backdrop when
    // the first light comes on would unmount the dimmer under the finger.
    const backdrop = import.meta.env.VITE_DEMO === '1' && variant === 'dark-off' && selection(roomId)?.sample
      ? 'dark' : variant;
    return [roomId, backdrop, JSON.stringify(roomHeroConfig(roomId)), JSON.stringify(roomImageFocus(roomId, 'phone'))].join('|');
  };
  async function loadHero(roomId: string, variant: PhoneHeroVariant, isCurrent: () => boolean): Promise<HeroImageCandidate | null> {
    const [resolution, { loadRoomHero }, { decodeHeroImageOffThread }] = await Promise.all([
      resolvePhoneHero(import.meta.env.BASE_URL, roomId, variant, roomHeroConfig(roomId)),
      import('../room-hero-assets.ts'),
      import('../hero-image-decoder.ts'),
    ]);
    return loadRoomHero(resolution, decodeHeroImageOffThread, isCurrent);
  }
  $effect(() => {
    const key = heroKey(room.id, heroVariant);
    if (key === heroRequested) return;
    heroRequested = key;
    const current = ++heroRequest;
    void loadHero(room.id, heroVariant, () => heroRequest === current).then((candidate) => {
      if (heroRequest !== current) return;
      if (!candidate) { controlsHidden = false; return; }
      /* Ohne Wisch nur überblenden: die Ebene stand am Rand geparkt und
         würde sonst von dort hereingleiten — beim Öffnen des Blatts käme das
         Bild von rechts, während die Karte von unten kommt (Owner 2026-09-12). */
      const next = front === 'a' ? 'b' : 'a';
      clearTimeout(fadeTimer);
      fadeLayer = next;
      fadeTimer = setTimeout(() => { fadeLayer = null; }, 500);
      if (next === 'b') { layerB = candidate; front = 'b'; } else { layerA = candidate; front = 'a'; }
    }).catch(() => {
      if (heroRequest !== current) return;
      controlsHidden = false;
      layerA = null;
      layerB = null;
    });
  });

  /* Nachbarn in Kachelreihenfolge, am Ende wieder von vorn — dieselbe Reihe,
     die der Wisch in der Shell durchläuft. */
  function neighbourId(delta: 1 | -1): string | null {
    const ids = appState.rooms.map((entry) => entry.id);
    const index = ids.indexOf(room.id);
    if (index < 0 || ids.length < 2) return null;
    return ids[(index + delta + ids.length) % ids.length];
  }
  let neighbourHero = $state<{ prev: HeroImageCandidate | null; next: HeroImageCandidate | null }>({ prev: null, next: null });
  let neighbourRequest = 0;
  $effect(() => {
    const prevId = neighbourId(-1);
    const nextId = neighbourId(1);
    const current = ++neighbourRequest;
    neighbourHero = { prev: null, next: null };
    for (const [side, id] of [['prev', prevId], ['next', nextId]] as const) {
      if (!id) continue;
      void loadHero(id, heroVariantFor(id), () => neighbourRequest === current).then((candidate) => {
        if (candidate && neighbourRequest === current) neighbourHero = { ...neighbourHero, [side]: candidate };
      }).catch(() => {});
    }
  });

  /* Raumwechsel per Wisch: dieselbe Toleranz wie das Layout-Blatt auf dem
     Home (kleines Stück oder Schnipser, bis 60 Grad schief). Zwei Gesten auf
     derselben Fläche, je eine Richtung; der Inhalt folgt dem Finger, der neue
     Raum kommt dann von der Wischseite herein. */
  let dragLeft = $state(0);
  let dragRight = $state(0);
  let dragging = $state(false);
  const dragX = $derived(dragLeft + dragRight);
  /* Richtung des letzten Wechsels: der neue Raum kommt von dort herein, der
     alte geht zur Gegenseite hinaus — beide weich, beide gleichzeitig. Der
     alte liegt währenddessen absolut über dem Platz, damit nichts springt. */
  /* Inhalt und Bild folgen dem Finger (Bild langsamer, wie eine Parallaxe);
     nach dem Loslassen fliegt der alte Raum ganz hinaus und der neue über die
     volle Breite herein — ohne Deckkraft: ein halbtransparenter Zwischenstand
     würde das Glas der Karten bis zum Ende der Bewegung ausschalten
     (Owner-Befund 2026-09-12: „Frostglas kommt spät"). */
  let slideDir = $state(0);
  /* Das Bild klebt 1:1 am Finger wie die Karten (Owner-Befund 2026-09-12:
     langsamer wirkte es wie ein Nachziehen mit Ruck). */
  const HERO_DRAG = 1;
  const HERO_LAYERS: Array<'a' | 'b'> = ['a', 'b'];
  /* Hintere Bildebene: während des Zugs das Nachbarbild am Rand (Vorschau),
     nach dem Wechsel das alte Bild auf dem Weg hinaus, sonst am zuletzt
     benutzten Rand geparkt — damit es beim Zurückfedern dorthin gleitet. */
  const peekDir = $derived(dragX < 0 ? 1 : dragX > 0 ? -1 : 0);
  let parkDir = $state(1);
  let leaving = $state<{ layer: 'a' | 'b'; dir: 1 | -1; id: string } | null>(null);
  let leavingTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => { if (peekDir !== 0) parkDir = peekDir; });
  const backCandidate = $derived.by(() => {
    const stored = front === 'a' ? layerB : layerA;
    if (entering) return entering.candidate;
    if (leaving) return stored;
    if (peekDir === 1) return neighbourHero.next;
    if (peekDir === -1) return neighbourHero.prev;
    return stored;
  });
  function heroStyle(layer: 'a' | 'b'): string | undefined {
    if (front === layer) return dragX !== 0 ? `translateX(${dragX * HERO_DRAG}px)` : undefined;
    if (leaving?.layer === layer) return `translateX(${-leaving.dir * 100}%)`;
    if (entering) return `translateX(${entering.dir * 100}%)`;
    if (peekDir !== 0) return `translateX(calc(${peekDir * 100}% + ${dragX * HERO_DRAG}px))`;
    return `translateX(${parkDir * 100}%)`;
  }
  let lastTravel = 0;
  function endDrag(): void { dragLeft = 0; dragRight = 0; dragging = false; }
  let switchRequest = 0;
  let entering = $state<{id:string; dir:1|-1; candidate:HeroImageCandidate} | null>(null);
  async function switchRoom(delta: 1 | -1, picked?: string) {
    if (!onswitch && !picked) return;
    const source = room.id;
    const nextId = picked ?? neighbourId(delta);
    if (!nextId || nextId === source) return;
    const current = ++switchRequest;
    const travel = picked ? 0 : lastTravel;
    const neighbour = nextId === neighbourId(delta);
    const cached = neighbour ? (delta === 1 ? neighbourHero.next : neighbourHero.prev) : null;
    const candidate = cached ?? await loadHero(nextId, heroVariantFor(nextId), () => current === switchRequest).catch(() => null);
    if (current !== switchRequest || source !== room.id) return;
    clearTimeout(fadeTimer);
    fadeLayer = null;
    if (candidate && (picked || !cached || leaving)) {
      clearTimeout(leavingTimer);
      leaving = null;
      entering = { id: nextId, dir: delta, candidate };
      await tick();
      if (current !== switchRequest) return;
      dialog?.getBoundingClientRect();
      entering = null;
    }
    slideDir = delta;
    releaseX = travel;
    /* Der Scrollkasten springt ohne Übergang auf null zurück — die Bewegung
       tragen ab hier allein die beiden Seiten. */
    if (scrollEl) {
      scrollEl.style.transition = 'none';
      const el = scrollEl;
      requestAnimationFrame(() => { el.style.transition = ''; });
    }
    if (nextId && candidate) {
      /* Bild liegt bereit: sofort tauschen, der Lader überspringt diesen Raum. */
      heroRequested = heroKey(nextId, heroVariantFor(nextId));
      heroRequest++;
      clearTimeout(leavingTimer);
      leaving = { layer: front, dir: delta, id: source };
      if (front === 'a') { layerB = candidate; front = 'b'; } else { layerA = candidate; front = 'a'; }
      /* Danach bleibt die alte Ebene dort geparkt, wohin sie gegangen ist —
         sonst glitte sie beim Umparken einmal quer durchs Bild. */
      leavingTimer = setTimeout(() => { parkDir = -delta; leaving = null; }, 420);
    }
    if (scrollEl) scrollEl.scrollTop = 0;
    if (picked) appState.currentRoom = picked;
    else onswitch?.(delta);
  }
  $effect(() => () => clearTimeout(leavingTimer));
  /* Die Seiten setzen dort an, wo der Finger losgelassen hat: die alte
     läuft von ihrem Fingerstand hinaus, die neue beginnt direkt daneben.
     Ohne das sprängen beide erst auf ihre Ausgangslage zurück. */
  let releaseX = 0;
  /* Weg über die volle Breite des Scrollkastens, nicht nur der Seite: sonst
     bliebe am Rand ein Streifen der alten Karten stehen, bis sie abgeräumt
     werden. */
  const slideWidth = (node: HTMLElement) => scrollEl?.clientWidth ?? node.offsetWidth;
  function roomEnter(node: HTMLElement) {
    const width = slideDir * slideWidth(node);
    const start = width + releaseX;
    return {
      duration: prefersReducedMotion() || width === 0 ? 0 : 380,
      easing: cubicOut,
      css: (_t: number, u: number) => `transform:translateX(${u * start}px)`,
    };
  }
  function roomLeave(node: HTMLElement) {
    const width = slideDir * slideWidth(node);
    const start = releaseX;
    return {
      duration: prefersReducedMotion() || width === 0 ? 0 : 380,
      easing: cubicOut,
      css: (_t: number, u: number) => `position:absolute;top:var(--space-4);left:var(--space-4);right:var(--space-4);pointer-events:none;transform:translateX(${start + (-width - start) * u}px)`,
    };
  }

  let dialog: HTMLElement;
  let scrollEl = $state<HTMLElement>();
  let title = $state<HTMLHeadingElement>();
  type NestedLayerId = 'device' | 'scene' | 'climate';
  const nestedLayerLoader = createRetryableLazyLoader({
    device: () => import('../DeviceDetail.svelte'),
    scene: () => import('../SceneEdit.svelte'),
    climate: () => import('../RoomClimateOverlay.svelte'),
  });
  let nestedLayerRetries = $state<Record<NestedLayerId, number>>({ device: 0, scene: 0, climate: 0 });

  function loadNestedLayer(id: NestedLayerId, _retryVersion: number) {
    return nestedLayerLoader.load(id);
  }

  function retryNestedLayer(id: NestedLayerId): void {
    nestedLayerRetries[id] += 1;
  }

  function closeNestedLayer(id: NestedLayerId): void {
    if (id === 'device') closeDeviceDetail(true);
    else if (id === 'climate') closeRoomClimate(true);
    else closeSceneEdit(true);
  }

  /* Ausflug wie Einflug: das Blatt gleitet in derselben Zeit und mit derselben
     Kurve nach unten, ohne dabei auszubleichen — ein Blatt, das schon auf
     halbem Weg durchsichtig ist, wirkt wie ein Website-Dialog (Owner-Befund
     2026-09-14). Nach einem Wisch setzt die Bewegung dort an, wo der Finger
     losgelassen hat, statt erst nach oben zurückzuspringen. Nur der Scrim
     blendet aus. */
  function scrimExit(node: HTMLElement) {
    return {
      duration: prefersReducedMotion() ? 0 : tokenDuration(node, 'enter'),
      easing: cubicOut,
      css: (t: number) => `opacity:${t}`,
    };
  }

  function sheetExit(node: HTMLElement) {
    if (prefersReducedMotion()) return { duration: 0, css: (t: number) => `opacity:${t}` };
    const start = sheetReleaseOffset(node);
    return {
      duration: tokenDuration(node, 'enter'),
      easing: cubicOut,
      css: (t: number, u: number) => `transform:translateY(calc(${t * start}px + ${u * 100}%))`,
    };
  }

  function focusable(): HTMLElement[] {
    return dialog
      ? [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')]
          .filter(node => !node.closest('[inert]'))
      : [];
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onclose('escape');
      return;
    }
    if (event.key !== 'Tab') return;
    const targets = focusable();
    if (targets.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }
    const index = targets.indexOf(document.activeElement as HTMLElement);
    const next = wrappedFocusIndex(index, targets.length, event.shiftKey);
    if (index < 0 || (event.shiftKey && index === 0) || (!event.shiftKey && index === targets.length - 1)) {
      event.preventDefault();
      targets[next]?.focus();
    }
  }

  function scrim(event: MouseEvent) {
    if (event.target !== event.currentTarget) return;
    onclose('scrim');
  }

  function outerOutroEnd(event: CustomEvent<null>) {
    if (event.target !== event.currentTarget) return;
    onouteroutroend();
  }

  onMount(() => title?.focus({ preventScroll: true }));
  onDestroy(() => {
    // Diese Overlays können nur aus den lazy geladenen Raum-Controls geöffnet
    // werden. Ihre Zustände bleiben deshalb in derselben optionalen Closure und
    // werden beim Schließen des Room-Sheets gemeinsam aufgeräumt.
    closeDeviceDetail(true);
    closeSceneEdit(true);
    closeRoomClimate(true);
  });
</script>

{#snippet nestedLayerLoadState(id: NestedLayerId, failed: boolean)}
  <div class="light-detail is-open">
    <div class="overlay-scrim" role="presentation"></div>
    <div class="light-detail-panel overlay-panel on-image" role="dialog" aria-modal="true" aria-label={m.phone_area_loading_label()}>
      {#if failed}
        <p role="alert">{m.phone_area_failed()}</p>
        <button class="secondary-btn pressable" type="button" onclick={() => retryNestedLayer(id)}>{m.library_retry()}</button>
        <button class="secondary-btn pressable" type="button" onclick={() => closeNestedLayer(id)}>{m.common_close()}</button>
      {:else}
        <p role="status" aria-live="polite">{m.phone_area_loading()}</p>
      {/if}
    </div>
  </div>
{/snippet}

<div class="room-sheet-scrim" role="presentation" onclick={scrim} onoutroend={outerOutroEnd} out:scrimExit>
  <!-- Wischen zieht das Sheet nach unten und schließt es ab einem Viertel
       seiner Höhe — dieselbe Geste wie zum Öffnen, nur zurück. Sie gilt auf der
       ganzen Fläche, nicht nur am Kopf: solange die Liste oben steht, gehört
       die Abwärtsbewegung dem Sheet, danach wieder dem Scrollen. -->
  <div inert={sceneEdit.mode !== 'hidden' || roomEdit.mode !== 'hidden'} class="room-sheet on-image" class:has-hero={shownHero !== null} class:is-controls-hidden={controlsHidden} bind:this={dialog} role="dialog" aria-modal="true" aria-labelledby={controlsHidden ? undefined : 'room-sheet-title'} aria-label={controlsHidden ? room.name : undefined} tabindex="-1" onkeydown={onkeydown} out:sheetExit
       use:swipedown={{ onSwipe: () => onclose('close'), surface: () => dialog,
                        atTop: (t) => Boolean(t?.closest('.room-sheet-title'))
                                      || (scrollEl?.scrollTop ?? 0) <= 0,
                        ignore: SHEET_SWIPE_IGNORE + ', .quick-dim-hit, .quick-dimmer, .sheet-room-bar, .sheet-image-scenes' }}
       use:swipeleft={{ onSwipe: () => switchRoom(1), move: false, threshold: 48, angle: 60,
                        enabled: Boolean(onswitch), ignore: SHEET_SWIPE_IGNORE + ', .quick-dim-hit, .quick-dimmer, .sheet-room-bar, .sheet-image-scenes',
                        onDrag: (travel) => { dragging = true; dragLeft = travel; if (travel) lastTravel = travel; },
                        onDragEnd: endDrag }}
       use:swipeleft={{ onSwipe: () => switchRoom(-1), move: false, threshold: 48, angle: 60, direction: 'right',
                        enabled: Boolean(onswitch), ignore: SHEET_SWIPE_IGNORE + ', .quick-dim-hit, .quick-dimmer, .sheet-room-bar, .sheet-image-scenes',
                        onDrag: (travel) => { dragging = true; dragRight = travel; if (travel) lastTravel = travel; },
                        onDragEnd: endDrag }}>
    <!-- Vordere Ebene folgt dem Finger; die hintere zeigt am Rand schon das
         Nachbarbild und übernimmt nach dem Wechsel die Rolle der vorderen. -->
    {#each HERO_LAYERS as layer (layer)}
      {@const candidate = front === layer ? (layer === 'a' ? layerA : layerB) : backCandidate}
      {@const page = front === layer ? room.id : leaving?.id ?? entering?.id ?? (peekDir ? neighbourId(peekDir) : null)}
      <span class="room-sheet-hero-layer" class:is-front={front === layer} class:is-following={dragging}
            class:is-peeking={front !== layer && !leaving && (!!entering || peekDir !== 0)}
            class:is-leaving={leaving?.layer === layer}
            class:is-fading={fadeLayer === layer}
            aria-hidden="true"
            style:transform={heroStyle(layer)}
            style:--phone-room-hero={candidate ? `url("${candidate.url}")` : undefined}
            style:--phone-room-focus={candidate?.position}>
        {#if page && candidate && (roomHeroConfig(page)?.assetId || selection(page))}
          {@const focus=candidate.position.split(' ').map(value=>parseFloat(value)/100)}
          {#await import('../../room-images/scene/LiveScene.svelte') then loaded}
            <loaded.default roomId={page} phone focus={{x:focus[0],y:focus[1]}} bind:visible={scenes[layer]}/>
          {/await}
        {/if}
      </span>
    {/each}

    {#if !visibleScene && shownHero && !dragging && !leaving}
      <RoomWindowWeather roomId={room.id} position={shownHero.position} />
    {/if}

    {#if controlsHidden && shownHero && !dragging && !leaving}
      <button class="room-sheet-image-area" type="button" aria-label={m.img_device_help()} use:longpress={{ onLongPress: configureRoom }} onclick={() => { revealDevices = !revealDevices; }}></button>
      {#if !revealDevices}{#key room.id}<RoomLightingHint roomId={room.id} />{/key}{/if}
      <HeroDeviceTargets phone quickDim {headActions} onedit={configureRoom} onshow={() => { controlsHidden = false; }} position={shownHero.position} reveal={revealDevices} scene={visibleScene} />
    {/if}

    <div class="room-sheet-scroll" class:is-following={dragging} bind:this={scrollEl}
         style:transform={dragX === 0 ? undefined : `translateX(${dragX}px)`}>
      {#key room.id}
        <div in:roomEnter out:roomLeave>
          <div class="room-sheet-head" class:is-controls-hidden={controlsHidden}>
            {#if !controlsHidden}<h2 class="room-sheet-title" bind:this={title} id="room-sheet-title" tabindex="-1">{room.name}</h2>{/if}
            <div class="room-sheet-head-actions" bind:this={headActions}>
              {#if visibleScene}
                <ArtButton phone />
              {/if}
              <button class="room-sheet-more pressable" type="button"
                      data-demo-controls={import.meta.env.VITE_DEMO === '1' ? room.id : undefined}
                      aria-label={controlsHidden ? m.room_controls_show() : m.room_controls_hide()} onclick={() => { controlsHidden = !controlsHidden; if (controlsHidden && scrollEl) scrollEl.scrollTop = 0; }}>
                <Icon name={controlsHidden ? 'i-eye' : 'i-eye-off'} cls="icon icon-md" />
              </button>
              {#if !controlsHidden && editMode.active}
                <!-- Drei Punkte öffnen die Raumkonfig; geschlossen wird per Wisch oder Tipp daneben. -->
                <button class="room-sheet-more pressable" type="button" aria-label={m.room_edit_devices_label({ room: room.name })} onclick={configureRoom}>
                  <Icon name="i-dots-horizontal" cls="icon icon-md" />
                </button>
              {/if}
            </div>
          </div>
          <!-- 1:1 die Tablet-Seitenleiste: gleiche Controls, gleiche Long-Press-
               Gesten und Overlays (Geräte-Detail, Szenen-Editor) — eine Erfahrung
               aus einem Guss auf beiden Shells. -->
          {#if !controlsHidden}
            <RoomLightingHint inline roomId={room.id} />
            <RoomControls {room} stackedClimate statusStrip />
          {/if}
        </div>
      {/key}
    </div>
    {#if controlsHidden}
      {#if shownHero && !dragging && !leaving && !entering && room.id === appState.currentRoom}
        <div class="sheet-image-scenes">
          {#key room.id}<ImageScenes roomId={room.id} reveal={revealDevices} onscene={() => { revealDevices = false; }} />{/key}
        </div>
      {/if}
      <nav class="sheet-room-bar" aria-label={m.home_room_pages()}>
        <RoomBar onroom={(id) => switchRoom(roomDirection(appState.rooms, room.id, id), id)}>
          {#snippet menu(close)}
            {#each phoneNavOrder.order.filter(id => phoneTargetVisible(id)) as id (id)}
              <button type="button" class="pressable" onclick={() => { close(); onnavigate(id); }}>
                <PhoneNavIcon {id} />{navTargetLabel(id)}
              </button>
            {/each}
          {/snippet}
        </RoomBar>
      </nav>
    {/if}
    {#if import.meta.env.DEV && import.meta.env.ROOM_SCENE && simulator.active}
      {#await import('../SimulationPanel.svelte') then loaded}
        <loaded.default />
      {/await}
    {/if}
  </div>
</div>

{#if deviceDetail.mode !== 'hidden'}
  {#await loadNestedLayer('device', nestedLayerRetries.device)}
    {@render nestedLayerLoadState('device', false)}
  {:then loaded}
    {@const DeviceDetail = loaded.default}
    <DeviceDetail />
  {:catch}
    {@render nestedLayerLoadState('device', true)}
  {/await}
{/if}
{#if roomClimate.mode !== 'hidden'}
  {#await loadNestedLayer('climate', nestedLayerRetries.climate)}
    {@render nestedLayerLoadState('climate', false)}
  {:then loaded}
    {@const RoomClimateOverlay = loaded.default}
    <RoomClimateOverlay />
  {:catch}
    {@render nestedLayerLoadState('climate', true)}
  {/await}
{/if}
{#if sceneEdit.mode !== 'hidden'}
  {#await loadNestedLayer('scene', nestedLayerRetries.scene)}
    {@render nestedLayerLoadState('scene', false)}
  {:then loaded}
    {@const SceneEdit = loaded.default}
    <SceneEdit />
  {:catch}
    {@render nestedLayerLoadState('scene', true)}
  {/await}
{/if}

<style>
  .sheet-image-scenes {
    position: absolute;
    display: flex;
    justify-content: center;
    bottom: calc(var(--tablet-dock-height) + var(--space-5));
    z-index: 3;
    width: 100%;
    container-type: inline-size;
    pointer-events: none;
  }
  .sheet-image-scenes :global(.image-scenes) { pointer-events: auto; }
  .sheet-room-bar {
    position: absolute;
    display: flex;
    z-index: 3;
    bottom: var(--space-3);
    align-self: center;
    max-width: calc(100% - 2 * var(--space-3));
    min-height: calc(var(--touch-preferred) + var(--space-3));
    padding-inline: var(--space-2);
    border: 1px solid var(--pill-border);
    border-radius: var(--radius-full);
    background: var(--glass-face, var(--pill-face));
    box-shadow: var(--pill-edge);
    -webkit-backdrop-filter: var(--glass-blur);
    backdrop-filter: var(--glass-blur);
    animation: modal-enter var(--duration-enter) var(--ease-out) both;
  }
</style>
