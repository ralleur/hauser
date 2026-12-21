<script lang="ts">
  import '../../styles/hero-device-targets.css';
  /* ── Geräte im Bild bedienen (Owner 2026-10-19) ──
     Jedes Gerät mit einer Stelle im Raumbild (Raum konfigurieren → Geräte
     zuweisen) bekommt hier eine unsichtbare Trefferfläche: Lampen ihre
     Lichtzone; alle anderen ihre konfigurierte Gerätefläche. Ein Tipp setzt
     Rollos auf die angetippte Höhe. Halten zeigt den Regler mit Detailtaste.

     Die Ebene liegt über der freien Trefferfläche der Bühne (deren langer
     Druck öffnet die Konfiguration), aber unter den Kontrollflächen: wo die
     Karte das Bild verdeckt, gehört der Finger der Karte. Sie bildet dieselbe
     Bildfläche nach wie das Raumbild (`.hero-image-space`), damit die Stellen
     genau dort liegen, wo sie im Editor gesetzt wurden. */
  import { lampPlacement } from '../room-images/scene/model.ts';
  import type { Selection } from '../room-images/scene/state.svelte.ts';
  import { appState } from '../state/app.svelte.ts';
  import { roomHeroConfig } from '../state/room-hero-config.svelte.ts';
  import { roomImageFocus } from '../state/room-display-config.svelte.ts';
  import { roomLightPlacements } from '../state/immersion-light.svelte.ts';
  import { coverPositionAt, deviceZoneOutline, nearestDeviceZone } from '../state/device-zone-hit.ts';
  import { m } from '../../paraglide/messages.js';
  import { deviceStatus } from '../state/device-status.ts';
  import { zoneBounds, zoneClipPath } from '../state/device-zone.ts';
  import { placementRotation, placementRy } from '../state/immersion-light.ts';
  import { heroParallax } from '../state/hero-parallax.svelte.ts';
  import { imageBlind, isLamp, tapDevice } from '../state/device-tap.ts';
  import { openDeviceDetail, openRoomClimate } from '../state/overlay.svelte.ts';
  import { climateEntityId } from '../state/entities.ts';
  import { roomImageDevices } from '../state/room-image-devices.ts';
  import QuickDimmer from './QuickDimmer.svelte';
  import { deviceOperable, mergedDevice, mergedLight } from '../state/commands.ts';
  import type { CoverValue } from '../adapter/types.ts';
  import { longpress } from '../actions/longpress.ts';
  import type { Light } from '../state/app.svelte.ts';

  /* Bildsteuerung: ein Tipp (Panel) bzw. Doppeltipp (Telefon) auf eine
     freie Stelle zeigt für einen Moment Zonen, Punkte und Namen; die Dauer
     hält der Aufrufer. */
  let { reveal = false, phone = false, quickDim = false, position, headActions, onshow, onedit, scene: dynamic }: {
    scene: Selection | null;
    reveal?: boolean;
    phone?: boolean;
    quickDim?: boolean;
    headActions?: HTMLDivElement;
    onshow?: (event: MouseEvent) => void;
    onedit?: () => void;
    /** Tatsächlich gezeigter Bildausschnitt, auch beim Projekt-Fallback. */
    position?: string;
  } = $props();
  const helpId = $props.id();
  const phoneFocus = $derived((position ?? '50% 50%').split(' ').map((value) => parseFloat(value) / 100));

  const room = $derived(appState.rooms.find((candidate) => candidate.id === appState.currentRoom));
  const heroConfig = $derived(roomHeroConfig(appState.currentRoom));
  const panelFocus = $derived(roomImageFocus(appState.currentRoom, 'panel') ?? heroConfig?.focus.panel);
  const ratio=$derived(dynamic?dynamic.scene.width/dynamic.scene.height:0);
  const placements = $derived(roomLightPlacements(room?.id));
  const targets = $derived(dynamic ? [...dynamic.scene.lights,...dynamic.scene.windows].flatMap(o=>{
    const device=room?.lights.find(d=>d.entityId===dynamic?.bindings[o.id]?.entityId);
    if(!device || ('frame' in o && dynamic?.bindings[o.id]?.type==='none'))return [];
    const placement='frame' in o ? {x:o.frame[0].x,y:o.frame[0].y,radius:.03,points:o.frame}
      : lampPlacement(o);
    return [{device,placement,lamp:isLamp(device),key:o.id}];
  }) : roomImageDevices(room)
    .filter((device) => placements[device.entityId])
    .map((device) => ({ device, key:device.entityId, placement: placements[device.entityId], lamp: isLamp(device) })));

  let imageSpace=$state<HTMLDivElement>();
  let imageWidth = $state(0), imageHeight = $state(0);
  let hitLayer=$state<HTMLDivElement>();
  let pressed: { layer: HTMLDivElement; device: Light | undefined; start: PointerEvent } | undefined;
  let quick = $state.raw<{ device: Light; start: PointerEvent; value: number | null } | null>(null);
  $effect(() => {
    room?.id;
    dynamic;
    quickDim;
    quick = null;
    pressed = undefined;
  });

  function holdImage() {
    if (!room || !pressed?.device) return;
    const { device, layer, start } = pressed;
    pressed = undefined;
    if (imageBlind(device)) {
      const cover = mergedDevice(room.id, device) as CoverValue | undefined;
      const value = cover?.supportsPosition && deviceOperable(device.entityId) ? cover.measuredPosition ?? null : null;
      layer.setPointerCapture(start.pointerId);
      quick = { device, start, value };
      return;
    }
    const light = mergedLight(room.id, device.id);
    if (!quickDim || !isLamp(device) || !device.dimmable || !light || light.brightnessUnknown || !deviceOperable(device.entityId)) {
      hold(device);
      return;
    }
    layer.setPointerCapture(start.pointerId);
    quick = { device, start, value: light.on ? light.brightness : 0 };
  }
  const hitTargets = $derived(targets.map(target => ({ ...target, id: target.device.entityId,
    outline: deviceZoneOutline(target.placement, imageWidth, imageHeight) })));

  function hit(event: MouseEvent | PointerEvent) {
    if (!imageSpace || !hitLayer) return undefined;
    const rect = imageSpace.getBoundingClientRect();
    // The stage adds a small visual overscan; convert back into its local coordinates.
    const scale = rect.width / imageWidth;
    const point = { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) * imageHeight / rect.height };
    const tolerance = parseFloat(getComputedStyle(hitLayer).getPropertyValue('--device-hit-padding')) / scale;
    const target = nearestDeviceZone(hitTargets, point, tolerance);
    return target && { target, point };
  }

  let flash = $state<{ id: string; seq: number } | null>(null);

  function tap(device: Light, position?: number): void {
    if (!room) return;
    if (device.entityId === climateEntityId(room.id)) openRoomClimate(room.id);
    else tapDevice(room.id, device, 'image', position);
    flash = { id: device.entityId, seq: (flash?.seq ?? 0) + 1 };
  }
  function tapImage(event: MouseEvent): void {
    // Nach einem Touch kann der Browser den Klick schon an die neue Ebene schicken.
    if (pressed?.layer !== event.currentTarget) return;
    const { device, start } = pressed;
    pressed = undefined;
    const match = hit(event);
    if (!match || device?.entityId !== match.target.device.entityId) return;
    if (imageBlind(device) && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 10) return;
    tap(device, imageBlind(device) ? coverPositionAt(match.target.outline, match.point) : undefined);
  }
  function hold(device: Light): void {
    if (!room) return;
    if (device.entityId === climateEntityId(room.id)) openRoomClimate(room.id, 'settings');
    else openDeviceDetail(room.id, device.id);
  }
  // Ziele außerhalb des Zuschnitts dürfen beim Tabben das Bild nicht verschieben.
  function visibleTarget(node: HTMLButtonElement) {
    const observer = new IntersectionObserver(([entry]) => {
      node.inert = !entry.isIntersecting;
    });
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }

  let help = $state<HTMLDivElement>();
  $effect(() => {
    if (!help || !hitLayer || (!reveal && !headActions)) return;
    const container = help, layer = hitLayer, button = headActions;
    hitTargets;
    panelFocus;
    phoneFocus;
    const update = () => placeHelp(container, layer, button);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    if (button) observer.observe(button);
    if (reveal) for (const child of container.children) observer.observe(child);
    return () => {
      observer.disconnect();
      if (button) button.style.translate = '';
    };
  });

  // Das Auge bzw. der Rückweg hat Vorrang. Die Beschriftungen
  // sitzen möglichst nah an ihrer Kontur, außerhalb aller Trefferflächen.
  function placeHelp(container: HTMLElement, layer: HTMLElement, button?: HTMLDivElement) {
    if (button) button.style.translate = '';
    const bounds = container.getBoundingClientRect();
    const padding = parseFloat(getComputedStyle(layer).getPropertyValue('--device-hit-padding'));
    const gap = parseFloat(getComputedStyle(container).gap);
    const zones = [...layer.querySelectorAll('polygon')].map(node => node.getBoundingClientRect());
    const viewport = container.parentElement!.getBoundingClientRect();
    const visible = zones.map(r => r.right > viewport.left && r.left < viewport.right &&
      r.bottom > viewport.top && r.top < viewport.bottom);
    const blocked = zones.map(r => new DOMRect(r.left - padding, r.top - padding, r.width + 2 * padding, r.height + 2 * padding));
    const badge = document.querySelector('.demo-badge')?.getBoundingClientRect();
    if (badge) blocked.push(badge);
    for (const scenes of document.querySelectorAll('.sheet-image-scenes, .image-scenes .scene-help')) {
      if (scenes.clientHeight) blocked.push(scenes.getBoundingClientRect());
    }

    const items = reveal ? [...container.children] as HTMLElement[] : [];
    if (button) items.unshift(button);
    const sizes = items.map(node => node.getBoundingClientRect());
    let index = 0;
    for (const [i, node] of items.entries()) {
      const target = node.classList.contains('hero-device-label') ? index++ : -1;
      const zone = zones[target];
      const { width, height } = sizes[i];
      if (zone ? !visible[target] : node.classList.contains('hero-empty') && visible.some(Boolean)) {
        node.style.visibility = 'hidden';
        continue;
      }
      const x = node === button ? sizes[i].left : (zone ?? bounds).left + ((zone ?? bounds).width - width) / 2;
      const y = node === button ? sizes[i].top : zone ? zone.bottom + padding + gap
        : node.tagName === 'BUTTON' ? bounds.bottom - height : bounds.top + (bounds.height - height) / 2;
      function freeSlot(obstacles: DOMRect[]) {
        const xs = [x, ...obstacles.flatMap(r => [r.left - gap - width, r.right + gap])];
        const ys = [y, ...obstacles.flatMap(r => [r.top - gap - height, r.bottom + gap])];
        let best: DOMRect | undefined, distance = Infinity;
        for (const left of xs) for (const top of ys) {
          const rect = new DOMRect(Math.max(bounds.left, Math.min(left, bounds.right - width)),
            Math.max(bounds.top, Math.min(top, bounds.bottom - height)), width, height);
          const d = Math.hypot(rect.left - x, rect.top - y);
          if (d >= distance || obstacles.some(r => rect.left < r.right && rect.right > r.left &&
              rect.top < r.bottom && rect.bottom > r.top)) continue;
          if (!d) return rect;
          best = rect;
          distance = d;
        }
        return best;
      }
      const best = freeSlot(blocked) ?? (node === button || node.tagName === 'BUTTON' ? freeSlot(zones) : undefined);
      if (!best) {
        if (node !== button) node.style.visibility = 'hidden';
        continue;
      }
      blocked.push(best);
      if (node === button) {
        button.style.translate = (best.left - sizes[i].left) + 'px ' + (best.top - sizes[i].top) + 'px';
        continue;
      }
      node.style.left = (best.left - bounds.left) + 'px';
      node.style.top = (best.top - bounds.top) + 'px';
      node.style.visibility = 'visible';
    }
  }
</script>

{#if room}
  <!-- Beim Bildwechsel auch einen laufenden Druck auf die alte Zuordnung beenden. -->
  {#key dynamic ?? room.id}
  <div class="room-hero-targets" class:is-revealed={reveal} class:is-phone={phone} style:--hero-parallax={`${heroParallax.offsetPx}px`}>
    <div class="hero-image-space" style:width={ratio?'max(100cqw, '+100*ratio+'cqh)':undefined}
         style:height={ratio?'max(100cqh, '+100/ratio+'cqw)':undefined} bind:this={imageSpace} bind:clientWidth={imageWidth} bind:clientHeight={imageHeight}
         style:--hero-focus-x={phone ? phoneFocus[0] : panelFocus?.x ?? 0.5}
         style:--hero-focus-y={phone ? phoneFocus[1] : panelFocus?.y ?? 0.5}>
      <!-- Only the union of expanded zones accepts touches; free space keeps its gestures. -->
      <div class="hero-device-hit-layer" aria-hidden="true" bind:this={hitLayer}
           class:quick-dim-hit={quickDim || targets.some(t => imageBlind(t.device))}
           onpointerdown={(event) => {
             if (!event.isPrimary) return;
             quick = null;
             pressed = { layer: event.currentTarget, device: hit(event)?.target.device, start: event };
           }}
           use:longpress={{ onLongPress: holdImage }}
           onclick={tapImage}>
        <svg width="100%" height="100%" aria-hidden="true">
          {#each hitTargets as target (target.key)}
            <polygon class="hero-device-hit-zone" points={target.outline.map(p => `${p.x},${p.y}`).join(' ')} />
          {/each}
        </svg>
      </div>
      {#each targets as target, index (target.key)}
        {@const status = deviceStatus(target.device)}
        {@const bounds = target.placement.points ? zoneBounds(target.placement.points) : null}
        <button class="hero-device-target" class:is-lamp={target.lamp} class:is-rectangle={!!bounds} type="button"
                data-demo-source={import.meta.env.VITE_DEMO === '1' && dynamic?.sample ? target.key : undefined}
                aria-label={target.device.name} aria-describedby={status ? helpId + index : undefined}
                use:visibleTarget
                style:left={`${(bounds?.left ?? target.placement.x) * 100}%`} style:top={`${(bounds?.top ?? target.placement.y) * 100}%`}
                style:width={`${bounds ? bounds.width * 100 : target.placement.radius * 200}%`}
                style:height={bounds ? `${bounds.height * 100}%` : undefined}
                style:aspect-ratio={!bounds ? `${target.placement.radius} / ${placementRy(target.placement)}` : undefined}
                style:rotate={!bounds ? `${placementRotation(target.placement)}deg` : undefined}
                style:clip-path={target.placement.points ? zoneClipPath(target.placement.points) : undefined}
                use:longpress={{ onLongPress: () => hold(target.device) }}
                onclick={() => tap(target.device)}>
          {#if status}<span hidden id={helpId + index}>{status}</span>{/if}
          {#if bounds && target.placement.points}
            <svg class="hero-device-polygon-outline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polygon points={target.placement.points.map(p => `${(p.x - bounds.left) / bounds.width * 100},${(p.y - bounds.top) / bounds.height * 100}`).join(' ')} vector-effect="non-scaling-stroke" />
            </svg>
          {/if}
          {#if flash?.id === target.device.entityId}
            {#key flash.seq}<span class="hero-device-flash" aria-hidden="true"></span>{/key}
          {/if}
        </button>
      {/each}
    </div>
    {#if quick}
      {@const active = quick}
      <QuickDimmer {...active} {phone} onclose={() => { quick = null; }}
                   ondetail={() => { hold(active.device); quick = null; }} />
    {/if}
    <div class="hero-device-help" bind:this={help} inert={!reveal}>
        {#if onshow}
          <button type="button" class="image-control-hint pressable" onclick={onshow}>{m.room_all_devices()}</button>
        {/if}
        {#if onedit}
          <button type="button" class="image-control-hint pressable" onclick={onedit}>{m.room_edit_title()}</button>
        {/if}
        <span class="hero-empty" role="status">{targets.length ? m.img_outside() : m.img_no_devices()}</span>
        {#each targets as target (target.key)}
          {@const state = deviceStatus(target.device)}
          <span class="hero-device-label" aria-hidden="true">
            <strong>{target.device.name}</strong>
            {#if state}<span>{state}</span>{/if}
          </span>
        {/each}
    </div>
  </div>
  {/key}
{/if}
