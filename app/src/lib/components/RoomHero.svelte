<script module lang="ts">
  /* Das zuletzt gezeigte Bild überlebt das Abbauen des Home-Screens (Owner-
     Befund 2026-09-12): Wer von einem anderen Screen zurückkommt, sah die
     Bühne sonst für einen Moment weiß, weil das Bild erst wieder im Worker
     dekodiert wurde. Stimmt der Schlüssel beim Aufbau, liegt das Bild sofort
     in der vorderen Ebene — der Browser hat es noch, ein neuer Durchlauf
     bringt nichts als die Lücke. */
  let lastShown: { key: string; candidate: import('./room-hero-assets.ts').HeroImageCandidate } | null = null;
</script>

<script lang="ts">
  /* One carousel page. Only variants within this room crossfade.
     A page reports readiness after decoding the image or drawing the scene. */
  import { appState } from '../state/app.svelte.ts';
  import RoomWindowWeather from './RoomWindowWeather.svelte';
  import type { LightValue } from '../adapter/types.ts';
  import { mergedDevice, roomHeroLightsOff } from '../state/commands.ts';
  import { imageLight, roomLightPlacements } from '../state/immersion-light.svelte.ts';
  import { zoneBounds, zoneClipPath } from '../state/device-zone.ts';
  import { placementRotation, placementRy } from '../state/immersion-light.ts';
  import { roomHeroConfig } from '../state/room-hero-config.svelte.ts';
  import { fadeOffLamps, roomImageFocus } from '../state/room-display-config.svelte.ts';
  import { inDuskBand } from '../state/dusk.ts';
  import { heroParallax } from '../state/hero-parallax.svelte.ts';
  import { simulation } from '../state/simulation.svelte.ts';
  import { settingsValues } from '../state/settings.svelte.ts';
  import {
    loadRoomHero,
    resolveRoomHero,
    type HeroImageCandidate,
  } from './room-hero-assets.ts';
  import { decodeHeroImageOffThread } from './hero-image-decoder.ts';
  import { outdoor, refreshWeather } from '../state/weather.svelte.ts';
  import { resolvedWeatherCondition } from '../state/hero-weather.ts';
  import {
    loadRoomRegionsOnce, roomHasOvercast, roomRegions,
  } from '../state/room-regions.svelte.ts';
  import type { RoomImageRegion } from '../state/room-image-library-client.ts';
  import { onDestroy, untrack, type Component } from 'svelte';

  import { selection, type Selection } from '../room-images/scene/state.svelte.ts';
  let { roomId, offset, following, primary, onframe }: {
    roomId: string; offset: string; following: boolean; primary: boolean;
    onframe: (id: string, scene: Selection | null | undefined) => void;
  } = $props();
  let visibleScene = $state.raw<Selection | null>(null);
  let failed = $state(false);
  let decoded = $state(false);
  $effect(() => {
    const scene = visibleScene;
    if (scene || (decoded && (failed || !selection(roomId)))) untrack(() => onframe(roomId, scene));
  });
  onDestroy(() => onframe(roomId, undefined));
  const base = import.meta.env.BASE_URL;
  /* Spiegelt `--duration-dusk` mit etwas Luft: nur zum Abräumen der Klasse. */
  const SOFT_SWAP_RESET_MS = 1300;

  // Herozuweisungen leben getrennt von den Device-Manager-Raumobjekten. Diese
  // bleiben ausschließlich für Licht-/Immersionsdaten zuständig.
  const room = $derived(appState.rooms.find((candidate) => candidate.id === roomId));
  const heroConfig = $derived(roomHeroConfig(roomId));
  const focus = $derived(roomImageFocus(roomId, 'panel') ?? heroConfig?.focus.panel ?? { x: 0.5, y: 0.5 });
  const placements = $derived(roomLightPlacements(room?.id));
  /* Lichtschein und Schleier gehören nur Lampen; andere Geräte im Bild sind
     ein Punkt zum Antippen (HeroDeviceTargets). */
  const assignedLights = $derived((room?.lights ?? [])
    .filter((light) => placements[light.entityId] && (light.category ?? 'light') === 'light'));
  const renderedLights = $derived(assignedLights.map((device) => {
    const value = imageLight(device.entityId, mergedDevice(room?.id ?? '', device) as LightValue | undefined);
    return { device, placement: placements[device.entityId], value };
  }));
  const allAssignedLightsOff = $derived(simulation.lightsOff ?? roomHeroLightsOff(room));
  const showImmersion = $derived(!allAssignedLightsOff);
  /* „Lampe im Bild aus“ (R67, Owner 2026-10-19, abgenommen 2026-10-24): Das
     Raumbild zeigt die Lampen tagsüber immer und nachts brennend, sobald eine
     im Raum an ist. Eine ausgeschaltete Lampe mit Position bekommt deshalb
     eine entsättigte, blasse Zone; geht sie an, blendet sie weich weg. Zeigt
     die Bühne nachts ohnehin die unbeleuchtete Fassung, wäre die Zone doppelt
     — dann keine. */
  const nightImage = $derived(appState.heroSun ? !appState.heroSun.day : appState.theme === 'dark');
  const lampShades = $derived(room && fadeOffLamps(room.id) && !(nightImage && allAssignedLightsOff)
    ? renderedLights.map((light) => ({ ...light, off: simulation.lightsOff ?? light.value?.on !== true }))
    : []);
  /* Trübes Wetter (Paket 13): Hat das Bildset eine trübe Fassung, zeigt die
     Bühne sie bei Regen und Schnee statt des Sonnenbildes — dann trägt sie das
     Wetter im Fenster, und beides zusammen ergibt einen Blick nach draußen.

     Bei bloßer Bewölkung bleibt bewusst das helle Bild stehen (Owner-
     Entscheidung 2026-09-06). Die graue Wirklichkeit sieht man ohnehin aus dem
     Fenster; Hauser noch einmal grau dazuzustellen gewinnt nichts. Der Raum in
     schönem Licht ist dann die bessere Antwort. */
  const dullOutside = $derived.by(() => {
    const condition = resolvedWeatherCondition(
      simulation.weather,
      typeof location === 'undefined' ? '' : location.search,
      outdoor.condition,
    );
    return condition === 'rainy' || condition === 'snowy';
  });
  const overcast = $derived(dullOutside && roomHasOvercast(roomId));

  const targetHero = $derived(resolveRoomHero({
    target: 'panel',
    baseUrl: base,
    roomId,
    config: heroConfig,
    focus,
    sun: appState.heroSun,
    fallbackTheme: appState.theme,
    allAssignedLightsOff,
    overcast,
  }));

  /* ── Dämmerung (Paket 4) ──
     Innerhalb des Bandes um den Horizont existieren beide Tageszustände
     gleichzeitig: das dominante Bild trägt der Doppelpuffer wie bisher, das
     Gegenstück liegt als eigene Ebene darüber und wird direkt vom Sonnenstand
     ausgeblendet. Außerhalb des Bandes gibt es diese Ebene nicht — dann
     dekodiert die Bühne genau ein Bild, wie vor Paket 4. */
  const dusk = $derived(appState.heroDusk);
  const duskActive = $derived(inDuskBand(dusk));
  const dayDominant = $derived(appState.heroSun?.day ?? appState.theme === 'light');
  const counterHero = $derived(duskActive
    ? resolveRoomHero({
      target: 'panel',
      baseUrl: base,
      roomId,
      config: heroConfig,
      focus,
      sun: { day: !dayDominant },
      fallbackTheme: appState.theme,
      allAssignedLightsOff,
    })
    : null);
  /* Deckkraft des Gegenstücks, damit die Summe beider Ebenen über das ganze
     Band hinweg ein volles Bild ergibt. */
  const counterOpacity = $derived(dayDominant ? 1 - dusk : dusk);

  // Doppelpuffer: die dekodierte Zielauflösung wird in die hintere Ebene gelegt,
  // dann tauscht ausschließlich die Opacity-Klasse die Sichtbarkeit.
  let layerA = $state<HeroImageCandidate | null>(null);
  let layerB = $state<HeroImageCandidate | null>(null);
  let layerARoom = $state<string | null>(null);
  let layerBRoom = $state<string | null>(null);
  let front = $state<'a' | 'b'>('a');
  let request = 0;
  let requested = '';
  let counterLayer = $state<HeroImageCandidate | null>(null);
  let counterRequest = 0;
  let counterRequested = '';

  // Nur das letzte ausgeschaltete Licht dimmt langsam nach.
  let softSwap = $state(false);
  let softSwapTimer: ReturnType<typeof setTimeout> | undefined;
  let lastVariant: string | null = null;

  function resolutionKey(resolution: { userCandidate: HeroImageCandidate | null; projectFallback: HeroImageCandidate | null }): string {
    return [
      resolution.userCandidate?.url,
      resolution.userCandidate?.position,
      resolution.projectFallback?.url,
    ].join('|');
  }

  /* Wiederaufbau mit bekanntem Bild: sofort vorne, ohne Dekodieren und ohne
     Einblenden — genau der Stand, den der Screen beim Verlassen hatte. */
  {
    // svelte-ignore state_referenced_locally
    const initial = targetHero;
    const initialKey = resolutionKey(initial);
    if (lastShown && lastShown.key === initialKey) {
      layerA = lastShown.candidate;
      layerARoom = untrack(() => roomId);
      requested = initialKey;
      lastVariant = initial.variant;
      decoded = true;
    }
  }

  $effect(() => {
    const resolution = targetHero;
    const decodedRoom = roomId;
    const key = resolutionKey(resolution);
    if (key === requested) return;
    requested = key;
    const currentRequest = ++request;
    const softNow = resolution.variant === 'dark-off' && lastVariant === 'dark';
    lastVariant = resolution.variant;

    void loadRoomHero(resolution, decodeHeroImageOffThread, () => request === currentRequest).then((candidate) => {
      if (request !== currentRequest) return;
      decoded = true;
      if (!candidate) return;
      lastShown = { key, candidate };
      clearTimeout(softSwapTimer);
      softSwap = softNow;
      if (softNow) softSwapTimer = setTimeout(() => { softSwap = false; }, SOFT_SWAP_RESET_MS);
      if (front === 'a') {
        layerB = candidate;
        layerBRoom = decodedRoom;
        front = 'b';
      } else {
        layerA = candidate;
        layerARoom = decodedRoom;
        front = 'a';
      }
    });
  });

  /* Die Dämmerungsebene lädt nur im Band und verschwindet mit ihm — und über
     denselben Worker wie die Hauptebene (Paket 5), sonst dekodierte
     ausgerechnet das zweite Vollbild wieder auf dem Hauptthread. */
  $effect(() => {
    const resolution = counterHero;
    if (!resolution) {
      counterRequested = '';
      counterLayer = null;
      return;
    }
    const key = resolutionKey(resolution);
    if (key === counterRequested) return;
    counterRequested = key;
    const currentRequest = ++counterRequest;

    void loadRoomHero(resolution, decodeHeroImageOffThread, () => counterRequest === currentRequest).then((candidate) => {
      if (counterRequest !== currentRequest) return;
      counterLayer = candidate;
    });
  });

  /* ── Wetter im Fenster (Paket 13) ──
     Über dem Raumbild zieht Wetter nur dort, wo das Bildset ein Fenster
     kennt — sonst gar nicht. Der Schleier bleibt dem Standby vorbehalten:
     hier geht es um den Blick nach draußen, nicht um die Stimmung im Raum.
     Die Polygone kommen aus dem Katalog, die Schicht selbst erst bei Bedarf. */
  /* Ein Bild von draußen (Garten, Terrasse) bekommt das Wetter übers ganze
     Bild — ein Ausschnitt ohne Rand statt der Fenster. */
  /* Die Bibliothek trägt beides: die Fenster und die Frage, ob es eine trübe
     Fassung gibt. Sie wird einmal geholt, unabhängig vom Standby-Schalter. */
  $effect(() => {
    void loadRoomRegionsOnce();
    void refreshWeather();
  });

  /* Erkannte Flächen einblenden (Paket 13): nur auf Wunsch aus dem Simulator,
     deshalb erst dann geladen. Ohne Erkennung bleibt die Bühne unberührt. */
  const overlayRegions = $derived(simulation.regions ? roomRegions(roomId) : []);
  let RegionOverlay = $state<Component<{ regions: readonly RoomImageRegion[] }> | null>(null);
  $effect(() => {
    if (overlayRegions.length === 0 || RegionOverlay) return;
    void import('./RegionOverlay.svelte')
      .then((loaded) => { RegionOverlay = loaded.default; })
      .catch(() => { /* Werkstatt-Werkzeug: fehlt es, fehlt nur die Einblendung */ });
  });

  $effect(() => () => clearTimeout(softSwapTimer));
</script>

<div class="room-hero" data-room={roomId} class:primary class:following class:initial={!layerA || !layerB} style:translate={offset} class:has-hero={front === 'a' ? layerA !== null : layerB !== null} class:is-soft-swap={softSwap} aria-hidden="true"
     style:--hero-parallax={`${heroParallax.offsetPx}px`}>
  {#if room && (heroConfig?.assetId || selection(room.id))}
    {#await import('../room-images/scene/LiveScene.svelte') then loaded}
      <loaded.default roomId={room.id} {focus} bind:visible={visibleScene} bind:failedFrame={failed} />
    {/await}
  {/if}
  {#if !visibleScene}
  <div class="hero-layer" data-image-room={layerARoom} class:is-front={front === 'a'}
       style:background-image={layerA ? `url("${layerA.url}")` : undefined}
       style:background-position={layerA?.position}>
    {#if layerA}<RoomWindowWeather roomId={layerARoom} position={layerA.position} />{/if}
  </div>
  <div class="hero-layer" data-image-room={layerBRoom} class:is-front={front === 'b'}
       style:background-image={layerB ? `url("${layerB.url}")` : undefined}
       style:background-position={layerB?.position}>
    {#if layerB}<RoomWindowWeather roomId={layerBRoom} position={layerB.position} />{/if}
  </div>
  {#if counterLayer}
    <div class="hero-layer is-dusk"
         style:opacity={counterOpacity}
         style:background-image={`url("${counterLayer.url}")`}
         style:background-position={counterLayer.position}></div>
  {/if}
  {#if lampShades.length > 0}
    <div class="hero-image-space"
         style:--hero-focus-x={focus.x}
         style:--hero-focus-y={focus.y}>
      {#each lampShades as light (light.device.entityId)}
        {@const bounds = light.placement.points ? zoneBounds(light.placement.points) : null}
        <span class="lamp-off-shade" class:is-off={light.off} class:is-rectangle={!!bounds}
              style:left={`${(bounds?.left ?? light.placement.x) * 100}%`} style:top={`${(bounds?.top ?? light.placement.y) * 100}%`}
              style:width={`${bounds ? bounds.width * 100 : light.placement.radius * 200}%`}
              style:height={bounds ? `${bounds.height * 100}%` : undefined}
              style:aspect-ratio={!bounds ? `${light.placement.radius} / ${placementRy(light.placement)}` : undefined}
              style:rotate={!bounds ? `${placementRotation(light.placement)}deg` : undefined}
              style:clip-path={light.placement.points ? zoneClipPath(light.placement.points) : undefined}></span>
      {/each}
    </div>
  {/if}
  <!-- Alles, was in Bildkoordinaten liegt (Fenster, Flächen), gehört in diesen
       Rahmen: Er bildet exakt die Fläche nach, die das Raumbild nach dem
       `cover`-Zuschnitt einnimmt. Über der ganzen Bühne gezeichnet, säßen die
       Polygone dort, wo das Bild gerade abgeschnitten ist. -->
  {#if RegionOverlay && overlayRegions.length > 0}
    <div class="hero-image-space"
         style:--hero-focus-x={focus.x}
         style:--hero-focus-y={focus.y}>
      {#if RegionOverlay && overlayRegions.length > 0}
        <RegionOverlay regions={overlayRegions} />
      {/if}
    </div>
  {/if}
  <!-- Je Licht eine eigene SVG-Ebene (Owner-Paket Glass Lite, 2026-09-13):
       die Deckkraft eines <circle> in einem gemeinsamen SVG kann der Browser
       nicht im Compositor blenden, er rastert beim Nachdimmen das ganze
       Vollbild mit allen Verläufen in jedem Frame neu. Ein SVG-Wurzelelement
       je Licht blendet dagegen als Ebene. Geometrie und Verläufe sind dieselben. -->
  <div class="immersion-light-layer" class:is-visible={showImmersion} class:is-day={!nightImage}
       style:--room-light-scale={settingsValues.roomLightScale / 100}>
    <div class="hero-image-space" style:--hero-focus-x={focus.x} style:--hero-focus-y={focus.y}>
    {#each renderedLights as light, index (light.device.entityId)}
      <svg class="immersion-light" class:is-on={light.value?.on === true}
           viewBox="0 0 3392 2400" preserveAspectRatio="none"
           style:--light-opacity={(light.value?.brightness ?? 100) / 100}>
        <defs>
          <radialGradient id={`immersion-light-${roomId}-${index}`}>
            <stop offset="0" stop-color={light.value?.color ?? 'var(--light-temp-warm)'} stop-opacity="var(--lamp-glow-center-opacity)" />
            <stop offset="0.35" stop-color={light.value?.color ?? 'var(--light-temp-warm)'} stop-opacity="var(--lamp-glow-halo-opacity)" />
            <stop offset="1" stop-color={light.value?.color ?? 'var(--light-temp-warm)'} stop-opacity="0" />
          </radialGradient>
        </defs>
        {#if light.placement.points}
          <polygon points={light.placement.points.map(p => `${p.x * 3392},${p.y * 2400}`).join(' ')} fill={`url(#immersion-light-${roomId}-${index})`} />
        {:else}
        <ellipse
          cx={light.placement.x * 3392}
          cy={light.placement.y * 2400}
          rx={light.placement.radius * 3392}
          ry={placementRy(light.placement) * 3392}
          transform={`rotate(${placementRotation(light.placement)} ${light.placement.x * 3392} ${light.placement.y * 2400})`}
          fill={`url(#immersion-light-${roomId}-${index})`}
        />
        {/if}
      </svg>
    {/each}
    </div>
  </div>
  {/if}
</div>
