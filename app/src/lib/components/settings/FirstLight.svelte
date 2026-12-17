<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { deviceStatus } from '../../state/device-status.ts';
  import { m } from '../../../paraglide/messages.js';
  import { runtime } from '../../adapter/runtime.svelte.ts';
  import type { LightValue } from '../../adapter/types.ts';
  import type { Light } from '../../state/app.svelte.ts';
  import { deviceOperable } from '../../state/commands.ts';
  import { toggleDevice } from '../../state/device-commands.ts';
  import { setLightPlacement } from '../../state/immersion-light.svelte.ts';
  import { setRoomImageFocus } from '../../state/room-display-config.svelte.ts';
  import { uiMode } from '../../state/ui-mode.svelte.ts';
  import RoomImageManual from './RoomImageManual.svelte';
  import RoomImageWizard from './RoomImageWizard.svelte';

  let { roomId, lamp, imageUrl, onhandover, oncancel }: {
    roomId: string; lamp: Light; imageUrl: string; onhandover: () => void; oncancel: () => void;
  } = $props();

  let step = $state<'picture' | 'photo' | 'mark' | 'preview' | 'test'>('picture');
  let provider = $state(false);
  let point = $state({ x: 0.5, y: 0.5 });
  let loaded = $state('');
  let failed = $state(false);
  let expected = $state<boolean | null>(null);
  const phone = $derived(uiMode.effective === 'phone');
  let aspect = $state(1);
  const reported = $derived(runtime.reported(lamp.entityId) as LightValue | undefined);
  const pending = $derived(runtime.intentStatus(lamp.entityId));
  const ready = $derived(deviceOperable(lamp.entityId) && !pending);
  const confirmed = $derived(expected !== null && ready && reported?.on === expected && !runtime.reconcileEvent(lamp.entityId));

  // Measure the actual surface below the editor, including the phone's safe area.
  $effect(() => {
    if (step !== 'preview' && step !== 'test') return;
    const surface = document.querySelector(phone ? '.room-sheet' : '.home-stage') ?? document.documentElement;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.height) aspect = entry.contentRect.width / entry.contentRect.height;
    });
    observer.observe(surface);
    return () => observer.disconnect();
  });

  function mark() {
    provider = false;
    failed = false;
    step = 'mark';
  }
  function place(event: MouseEvent) {
    const rect = (event.currentTarget as HTMLElement).querySelector('img')!.getBoundingClientRect();
    const relative = (position: number, start: number, length: number) =>
      event.detail ? Math.min(1, Math.max(0, (position - start) / length)) : 0.5;
    point = { x: relative(event.clientX, rect.left, rect.width), y: relative(event.clientY, rect.top, rect.height) };
    step = 'preview';
  }
  function save() {
    setLightPlacement(roomId, lamp.entityId, { ...point, radius: 0.035 });
    setRoomImageFocus(roomId, 'phone', point);
    setRoomImageFocus(roomId, 'panel', point);
    expected = null;
    step = 'test';
  }
  function test() {
    if (step !== 'test' || !ready || !reported) return;
    expected = !reported.on;
    toggleDevice(lamp);
  }
</script>

<div class="first-light">
  <strong>{lamp.name}</strong>
  {#if step === 'picture'}
    <strong>{m.first_light_illustration()}</strong>
    <p>{m.first_light_provider()}</p>
    <button class="primary-btn" type="button" onclick={() => provider = true}>{m.img_illustrate()}</button>
    <details>
      <summary>{m.img_use_photo()}</summary>
      <button class="motif" type="button" onclick={mark}>
        <img src={imageUrl} alt="" />
        <span>{m.room_background_default()}</span>
      </button>
      <button class="secondary-btn" type="button" onclick={() => step = 'photo'}>{m.room_background_choose()}</button>
      <small>{m.first_light_server()}</small>
    </details>
  {:else if step === 'photo'}
    <RoomImageManual {roomId} singlePhoto onapplied={mark} />
    <button class="secondary-btn" type="button" onclick={() => step = 'picture'}>{m.rimg_way_back()}</button>
  {:else if step === 'mark'}
    <p>{m.first_light_place()}</p>
    <button type="button" class="motif" disabled={failed || loaded !== imageUrl} aria-label={m.room_set_position()} onclick={place}>
      <img src={imageUrl} alt="" onload={() => loaded = imageUrl} onerror={() => failed = true} />
    </button>
    {#if failed}<p role="alert">{m.rimg_lib_err_load()}</p>{/if}
  {:else}
    <p>{step === 'preview' ? m.first_light_preview() : m.first_light_test()}</p>
    <button class="crop" style:aspect-ratio={aspect} style:--aspect={aspect} type="button" disabled={step === 'test'}
            aria-label={m.room_set_position()} onclick={place}>
      <span class="room-hero-targets" class:is-phone={phone}>
        <span class="hero-image-space" style:--hero-focus-x={point.x} style:--hero-focus-y={point.y}>
          <img src={imageUrl} alt="" />
          <span class="marker" style:left={point.x * 100 + '%'} style:top={point.y * 100 + '%'}></span>
        </span>
      </span>
    </button>
    {#if step === 'preview'}
      <button class="primary-btn" type="button" onclick={save}>{m.first_light_save()}</button>
    {:else}
      <strong role="status">{lamp.name} · {deviceStatus(lamp)}{confirmed ? ' · ' + m.first_light_confirmed() : ''}</strong>
      {#if confirmed}
        <p>{m.first_light_share()}</p>
        <button class="primary-btn" type="button" onclick={onhandover}>{m.first_light_handover()}</button>
      {:else}
        <button class="primary-btn" type="button" disabled={!ready} onclick={test}>
          {lamp.name} · {reported?.on ? m.settings_hotel_action_turn_off() : m.settings_hotel_action_turn_on()}
        </button>
      {/if}
    {/if}
    {#if !confirmed && !pending}
      <button class="secondary-btn" type="button" onclick={mark}>{m.first_light_correct()}</button>
    {/if}
  {/if}
  <button class="secondary-btn" type="button" onclick={oncancel}>{step === 'test' ? m.room_controls_show() : m.setup_cancel()}</button>
</div>

{#if provider}
  <RoomImageWizard open {roomId} initialWay="auto" onassigned={mark} onclose={() => provider = false} />
{/if}

<style>
  .first-light { display: grid; gap: var(--space-3); width: min(100%, calc(var(--space-8) * 16)); margin-inline: auto; overflow-wrap: anywhere; }
  p, small { margin: 0; color: var(--color-text-secondary); line-height: var(--leading-relaxed); }
  summary { cursor: pointer; min-height: var(--touch-min); display: flex; align-items: center; }
  summary::before { content: '+'; margin-inline-end: var(--space-2); }
  details[open] summary::before { content: '−'; }
  details[open] { display:grid; gap:var(--space-3); }
  .motif, .crop { position: relative; display: block; border: 0; padding: 0; border-radius: var(--radius-lg); overflow: hidden; background: var(--color-surface-2); color: inherit; font: inherit; cursor: crosshair; }
  .motif span { display: block; padding: var(--space-3); cursor: pointer; }
  .motif img { display: block; width: 100%; }
  .first-light .crop { width: min(100%, calc(40dvh * var(--aspect))); justify-self: center; opacity: 1; }
  .crop img { display: block; width: 100%; height: 100%; }
  .marker { position: absolute; translate: -50% -50%; width: var(--space-5); aspect-ratio: 1; border-radius: var(--radius-full); background: var(--color-accent-warm); border: var(--space-1) solid var(--color-surface-0); box-shadow: var(--elevation-overlay-shadow); }
</style>
