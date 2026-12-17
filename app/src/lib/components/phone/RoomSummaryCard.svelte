<script module lang="ts">
  let scenes = $state.raw<typeof import('../../room-images/scene/state.svelte.ts')>();
  // An import() on every return would paint an empty grid before the tiles.
  let sceneTile: typeof import('../../room-images/scene/SceneTile.svelte') | undefined;
  function loadTap() {
    return import('./room-card-tap.ts').catch(() => undefined);
  }
  function loadTile() {
    return sceneTile ?? import('../../room-images/scene/SceneTile.svelte').then(module => sceneTile = module);
  }
</script>

<script lang="ts">
  import type { Scene } from '../../room-images/scene/model.ts';
  import { longpress } from '../../actions/longpress.ts';
  import { untrack, type Snippet } from 'svelte';
  import { fmtTemp } from '../../format.ts';
  import { iconAssetUrlFromId } from '../../state/icon-path.ts';
  import { whenEditable } from '../../state/edit-mode.svelte.ts';
  import { m } from '../../../paraglide/messages.js';
  import type { HeroImageCandidate } from '../room-hero-assets.ts';
  import { openRoomEdit } from '../../state/overlay.svelte.ts';
  import { roomHeroConfig, roomImageFocus } from '../../state/room-hero-config.svelte.ts';
  import {
    accessibleRoomSummary,
    resolvePhoneHero,
    type PhoneHeroVariant,
    type PhoneRoomSummary,
  } from '../../state/phone-home.ts';

  let {
    summary,
    active = false,
    initiallyVisible = false,
    suspended = false,
    heroVariant,
    onopen,
    transitionName,
    weather,
  }: {
    summary: PhoneRoomSummary;
    active?: boolean;
    initiallyVisible?: boolean;
    suspended?: boolean;
    heroVariant: PhoneHeroVariant;
    onopen: (summary: PhoneRoomSummary, trigger: HTMLButtonElement) => void;
    transitionName?: string;
    weather?: Snippet<[string, HeroImageCandidate | null]>;
  } = $props();

  /* Doppelpuffer wie auf der grossen Buehne: das neue Bild kommt in die
     hintere Ebene, danach tauscht nur die Deckkraft. Ein Wechsel ist damit
     eine Ueberblendung statt eines Umschlags. */
  let layerA = $state<HeroImageCandidate | null>(null);
  let layerB = $state<HeroImageCandidate | null>(null);
  let front = $state<'a' | 'b'>('a');
  const shownHero = $derived(front === 'a' ? layerA : layerB);
  let card:HTMLButtonElement;
  // When the whole grid fits, attach warm tiles before the first paint.
  // A scrolling grid still waits for actual intersections.
  let visible=$state(untrack(()=>initiallyVisible&&!document.hidden)), resolved=$state(false), failed=$state('');
  // A light update replaces the summaries of every card. Only a change of
  // room, assignment or scene should replace the prepared image buffers.
  const roomId=$derived(summary.id);
  const hero=$derived(roomHeroConfig(roomId));
  const assetId=$derived(hero?.assetId);
  const activeScene=$derived(visible ? scenes?.selection(roomId) : null);
  let paintedTile:{revision:string|undefined;scene:Scene}|undefined;
  const tile=$derived(activeScene?.tiles && activeScene.revision!==failed ? activeScene : null);
  $effect(()=>{
    if(suspended)return;
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting&&!document.hidden;});
    const update=()=>{visible=false;observer.disconnect();if(!document.hidden)observer.observe(card);};
    document.addEventListener('visibilitychange',update);
    observer.observe(card);
    return ()=>{observer.disconnect();document.removeEventListener('visibilitychange',update);};
  });
  $effect(()=>{
    if(suspended||!visible)return;
    resolved=false;
    const room=roomId, asset=assetId;
    if(!asset && import.meta.env.VITE_DEMO!=='1' && !import.meta.env.ROOM_SCENE) {
      resolved=true;
      return;
    }
    // Keep the renderer's state, weather and settings out of the phone shell.
    const api=scenes;
    if(!api) {
      let disposed=false;
      void import('../../room-images/scene/state.svelte.ts').then(module=>{scenes=module;})
        .catch(()=>{if(!disposed)resolved=true;});
      return ()=>{disposed=true;};
    }
    const follow=()=>api.followScene(room,asset,()=>{resolved=true;failed='';});
    if(!untrack(()=>tile))return follow();
    // Warm tiles already have their live state. Start revision checks after
    // the first paint instead of opening all six requests during the switch.
    let stop:(()=>void)|undefined, timer:ReturnType<typeof setTimeout>|undefined;
    const raf=requestAnimationFrame(()=>{timer=setTimeout(()=>{stop=follow();},0);});
    return ()=>{cancelAnimationFrame(raf);clearTimeout(timer);stop?.();};
  });
  // Load hit testing with the first interaction, not with every phone start.
  async function tapCard(event: MouseEvent) {
    if (event.detail && (tile || shownHero)) {
      const room = roomId, displayed = tile, hero = shownHero;
      const painted = displayed && paintedTile?.revision === displayed.revision ? paintedTile?.scene : undefined;
      const handler = await loadTap();
      if (!card?.isConnected || suspended || roomId !== room) return;
      if (handler && tile === displayed && (tile || shownHero === hero) &&
        handler.tapRoomLamp(event, card, room, displayed, painted, hero)) return;
    }
    onopen(summary, card);
  }

  let request = 0;
  let requested = '';

  /* Nachdimmen: geht im Raum das letzte Licht aus, sinkt die Kachel ueber
     `--duration-dusk` in die unbeleuchtete Fassung, statt umzuklappen. Der
     umgekehrte Weg bleibt kurz — Licht an ist ein Schaltvorgang. Die Klasse
     raeumt sich selbst wieder ab, damit ein spaeterer Wechsel wieder im
     normalen Tempo laeuft. */
  const DIM_RESET_MS = 1300;
  let dimming = $state(false);
  let dimmingTimer: ReturnType<typeof setTimeout> | undefined;
  let lastVariant: PhoneHeroVariant | null = null;

  $effect(() => {
    if(suspended || !visible || tile || !resolved)return;
    const key = JSON.stringify([
      summary.id,
      heroVariant,
      roomHeroConfig(summary.id),
      roomImageFocus(summary.id, 'phone'),
    ]);
    if (key === requested) return;
    requested = key;
    const currentRequest = ++request;
    const dimNow = heroVariant === 'dark-off' && lastVariant === 'dark';
    lastVariant = heroVariant;

    void import('../hero-image-decoder.ts').then(({ loadDecodedRoomHero }) => (
      loadDecodedRoomHero(resolvePhoneHero(
        import.meta.env.BASE_URL,
        summary.id,
        heroVariant,
        roomHeroConfig(summary.id),
      ), () => request === currentRequest)
    )).then((candidate) => {
      if (!candidate || request !== currentRequest) return;
      clearTimeout(dimmingTimer);
      dimming = dimNow;
      if (dimNow) dimmingTimer = setTimeout(() => { dimming = false; }, DIM_RESET_MS);
      if (front === 'a') {
        layerB = candidate;
        front = 'b';
      } else {
        layerA = candidate;
        front = 'a';
      }
    }).catch(() => {
      if (request !== currentRequest) return;
      layerA = null;
      layerB = null;
    });
  });

  $effect(() => () => clearTimeout(dimmingTimer));
</script>

<button
  bind:this={card}
  class="phone-room-card pressable"
  data-room-id={summary.id}
  class:is-active={active}
  class:has-hero={!!tile || shownHero !== null}
  class:is-dimming={dimming}
  type="button"
  aria-label={accessibleRoomSummary(summary)}
  aria-pressed={active}
  use:longpress={{ onLongPress: whenEditable(() => openRoomEdit(summary.id)) }}
  onpointerdown={loadTap}
  onclick={tapCard}
>
  <span class="phone-room-morph-image" style:view-transition-name={transitionName} aria-hidden="true">
  {#if tile}
    {#await loadTile() then loaded}
      <loaded.default room={roomId} active={tile} {suspended} focus={roomImageFocus(roomId,'phone')??hero?.focus.phone??{x:0.5,y:0.5}}
        onlayout={scene=>{paintedTile={revision:tile?.revision,scene};}} failed={()=>{failed=tile?.revision??'';}} />
    {/await}
  {:else}
  <span class="phone-room-hero-layer" class:is-front={front === 'a'} aria-hidden="true"
        style:--phone-room-hero={layerA ? `url("${layerA.url}")` : undefined}
        style:--phone-room-focus={layerA?.position}>
    {@render weather?.(summary.id, layerA)}
  </span>
  <span class="phone-room-hero-layer" class:is-front={front === 'b'} aria-hidden="true"
        style:--phone-room-hero={layerB ? `url("${layerB.url}")` : undefined}
        style:--phone-room-focus={layerB?.position}>
    {@render weather?.(summary.id, layerB)}
  </span>
  {/if}
  </span>
  {#if summary.camera}
    <span class="phone-room-camera" aria-hidden="true"><span class="icon tabler-icon-mask" style={`--icon-url:url("${iconAssetUrlFromId('i-video')}")`}></span></span>
  {/if}
  <span class="phone-room-card-info">
    <!-- Status steht über dem Namen: der Raumname bleibt so in jeder Kachel auf
         derselben Höhe, egal ob es etwas zu melden gibt. Die Zeile bleibt
         stehen, damit der Anwesenheitspunkt per CSS auf- und abtauchen kann
         statt umzuspringen; leer ist sie unsichtbar. -->
    <span class="phone-room-facts">
      <span class="phone-room-presence" class:is-on={summary.presence} aria-hidden="true"></span>
      {#if summary.temperature !== null}
        <span class="phone-room-fact phone-room-temp num">{fmtTemp(summary.temperature)}°</span>
      {/if}
      {#if summary.lightsOn > 0}
        <span class="phone-room-fact">
          <span class="phone-room-fact-dot" aria-hidden="true"></span>{m.phone_room_lights_on({ count: summary.lightsOn })}
        </span>
      {/if}
      {#if summary.windowOpen}
        <span class="phone-room-fact is-warning">
          <span class="phone-room-fact-dot" aria-hidden="true"></span>{m.phone_room_window_open()}
        </span>
      {/if}
      {#if summary.doorOpen}
        <span class="phone-room-fact is-warning">
          <span class="phone-room-fact-dot" aria-hidden="true"></span>{m.phone_room_door_open()}
        </span>
      {/if}
    </span>
    <strong class="phone-room-card-name" title={summary.name}>{summary.name}</strong>
  </span>
</button>
