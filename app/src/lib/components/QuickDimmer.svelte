<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { tokenDuration } from '../motion/index.ts';
  import type { Light } from '../state/app.svelte.ts';
  import { deviceOperable } from '../state/commands.ts';
  import { brightnessDrag } from '../state/brightness-drag.ts';
  import { setCoverPosition } from '../state/cover-commands.ts';
  import { m } from '../../paraglide/messages.js';
  import Icon from './Icon.svelte';
  import TickScale from './TickScale.svelte';

  let { device, start, value, phone, onclose, ondetail }: {
    device: Light; start: PointerEvent; value: number | null; phone: boolean;
    onclose: () => void; ondetail: () => void;
  } = $props();

  const graceMs = 900;
  let area: HTMLDivElement;
  let slider: HTMLDivElement;
  let more: HTMLButtonElement;
  let level = $state<number>();
  let released = $state(false);
  let timeout: ReturnType<typeof setTimeout>;
  let direction = $state(-1);
  let armed = $state(false);

  onMount(() => {
    const bounds = area.getBoundingClientRect();
    const width = slider.offsetWidth, height = slider.offsetHeight;
    const distance = width / 2 + more.offsetWidth / 2 + parseFloat(getComputedStyle(area).gap);
    const x = Math.max(width / 2, Math.min(bounds.width - width / 2, start.clientX - bounds.left));
    const y = Math.max(height / 2, Math.min(bounds.height - height / 2, start.clientY - bounds.top));
    direction = x < distance + more.offsetWidth / 2 ? 1 : -1;
    slider.style.left = x - width / 2 + 'px';
    slider.style.top = y - height / 2 + 'px';
    more.style.left = x + direction * distance - more.offsetWidth / 2 + 'px';
    more.style.top = Math.max(0, Math.min(bounds.height - more.offsetHeight,
      start.clientY - bounds.top - more.offsetHeight / 2)) + 'px';
    const travel = slider.querySelector<HTMLElement>('.tickscale-track')!.offsetHeight;
    const id = device.entityId;
    const drag = device.category !== 'cover' && value !== null ? brightnessDrag(id, value) : null;

    function cancel() {
      if (!released) drag?.cancel();
      released = true;
      onclose();
    }

    function move(e: PointerEvent) {
      if (released || e.pointerId !== start.pointerId) return;
      const dx = (e.clientX - start.clientX) * direction, dy = start.clientY - e.clientY;
      armed = dx >= distance - more.offsetWidth / 2 && Math.abs(dy) < more.offsetHeight / 2;
      if (armed || (Math.abs(dy) < more.offsetHeight / 2 && dx > Math.abs(dy))) {
        level = undefined;
      } else if (value !== null && (Math.abs(dy) > more.offsetHeight / 8 || level !== undefined)) {
        level = Math.max(0, Math.min(100, Math.round(value + dy * 100 / travel)));
      }
      if (e.type !== 'pointermove') return;
      if (level === undefined) drag?.cancel();
      else drag?.move(level);
    }
    function finish(e: PointerEvent) {
      if (released || e.pointerId !== start.pointerId) return;
      if (e.type === 'pointercancel') { cancel(); return; }
      move(e);
      released = true;
      if (device.category === 'cover') {
        if (level !== undefined && level !== value && deviceOperable(id)) setCoverPosition(id, 'cover', level);
      } else {
        if (level === undefined) drag?.cancel();
        else drag?.finish(level);
      }
      if (armed) { ondetail(); return; }
      timeout = setTimeout(onclose, graceMs);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    window.addEventListener('blur', cancel);
    return () => {
      if (!released) drag?.cancel();
      clearTimeout(timeout);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      window.removeEventListener('blur', cancel);
    };
  });
</script>

<div class="quick-dimmer on-image" class:is-phone={phone} bind:this={area}
     out:fade|global={{ duration: tokenDuration(null, 'normal') }}>
  <div class="quick-scale" bind:this={slider} inert>
    <TickScale ariaLabel={device.category === 'cover' ? m.dev_position() : m.dev_brightness()}
               value={level ?? value ?? 0} disabled={value === null} min={0} max={100}
               tickCount={16} intro format={v => value === null ? '–' : Math.round(v) + '%'} onInput={() => {}} />
  </div>
  <button type="button" class="quick-more pressable" class:is-armed={armed} bind:this={more}
          aria-label={m.settings_rooms_devices_more({ name: device.name })}
          onpointerdown={() => clearTimeout(timeout)} onpointercancel={onclose}
          onpointerup={() => { timeout = setTimeout(onclose, graceMs); }}
          onclick={ondetail}>
    <Icon name="i-dots-horizontal" cls="icon icon-lg" />
  </button>
</div>

<style>
  .quick-dimmer {
    position: absolute;
    z-index: 3;
    inset: calc(var(--bar-top) + var(--space-2)) var(--space-2) calc(var(--bar-bottom) + var(--space-2));
    gap: var(--space-2);
    pointer-events: none;
  }
  .quick-dimmer.is-phone { top: var(--space-2); bottom: calc(var(--touch-preferred) + var(--space-6)); }
  .quick-scale, .quick-more {
    position: absolute;
    border-radius: var(--radius-2xl);
    background: var(--glass-face, var(--pill-face));
    color: var(--color-text-primary);
    box-shadow: var(--pill-edge);
    border: 1px solid var(--pill-border);
    -webkit-backdrop-filter: var(--glass-blur);
    backdrop-filter: var(--glass-blur);
    animation: modal-enter var(--duration-normal) var(--ease-out) both;
  }
  .quick-scale {
    padding: var(--space-3) var(--space-2);
    animation-name: quick-unfold;
  }
  @keyframes quick-unfold {
    from { opacity: 0; transform: scaleY(0.25); }
    to { opacity: 1; transform: none; }
  }
  .quick-scale :global(.tickscale.is-vertical) { flex-direction: column; align-items: center; gap: var(--space-2); }
  .quick-scale :global(.tickscale.is-vertical .tickscale-track) {
    width: var(--touch-min);
    height: calc(var(--touch-preferred) * 3);
    gap: var(--space-1);
  }
  .quick-scale :global(.tickscale.is-vertical .tickscale-value) { font-size: var(--text-md); text-align: center; }
  .quick-more {
    width: var(--touch-preferred);
    height: var(--touch-preferred);
    display: grid;
    place-items: center;
    pointer-events: auto;
    transition: color var(--duration-fast) var(--ease-out), scale var(--duration-quick) var(--ease-out);
  }
  .quick-more.is-armed { color: var(--color-accent-warm); scale: 1.1; }
</style>
