<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import '../../styles/picture-editor.css';
  import { appState } from '../state/app.svelte.ts';
  import { roomImageFocus } from '../state/room-display-config.svelte.ts';
  import { roomHeroConfig } from '../state/room-hero-config.svelte.ts';
  import { roomLightPlacements } from '../state/immersion-light.svelte.ts';
  import type { SceneMemberState } from '../state/scene-config.ts';
  import { lampPlacement } from '../room-images/scene/model.ts';
  import { selection, type Selection } from '../room-images/scene/state.svelte.ts';
  import LiveScene from '../room-images/scene/LiveScene.svelte';
  import { resolveRoomHero } from './room-hero-assets.ts';
  import { m } from '../../paraglide/messages.js';

  let { roomId, draft }: { roomId:string; draft?:Record<string,SceneMemberState> } = $props();
  const phone = !!document.querySelector('[data-shell="phone"]');
  const target = phone ? 'phone' : 'panel';
  const config = $derived(roomHeroConfig(roomId));
  const focus = $derived(roomImageFocus(roomId, target) ?? config?.focus[target] ?? { x:.5, y:.5 });
  const image = $derived(resolveRoomHero({
    baseUrl:import.meta.env.BASE_URL, roomId, config, focus,
    ...(phone ? {target:'phone', variant: (appState.heroSun?.day ?? appState.theme === 'light') ? 'light' : 'dark'} as const
      : {target:'panel', sun:appState.heroSun, fallbackTheme:appState.theme} as const)
  }));
  let visible = $state.raw<Selection|null>(null);
  let failedFrame = $state(false);
  let styled = $state<string>();
  // Leave the current room showing through until the editor has the correct
  // room, lighting and artwork. A classic picture is only a real fallback.
  const scene = $derived(selection(roomId));
  const pending = $derived(scene && !failedFrame && (!visible || styled !== scene.scene.master));
  const ratio = $derived(visible ? visible.scene.width / visible.scene.height : 106 / 75);
  let width = $state(0), height = $state(0);
  function coordinate(point:number, size:number, viewport:number, anchor:number) {
    const scale = phone ? 1 : 1.02;
    return (viewport-size)*anchor + size*(.5+(point-.5)*scale);
  }
  const markers = $derived(visible ? visible.scene.lights.map(light => ({
    id: visible?.bindings[light.id]?.entityId, point:lampPlacement(light)
  })) : Object.entries(roomLightPlacements(roomId)).map(([id,point])=>({id,point})));
</script>

<div class="editor-picture" class:pending={!!pending} bind:clientWidth={width} bind:clientHeight={height} aria-hidden="true">
  {#if !visible && !pending}
    {#each [image.projectFallback,image.userCandidate] as item}
      {#if item}<div class="fallback" style:background-image={'url("' + item.url + '")'} style:background-position={item.position}></div>{/if}
    {/each}
  {/if}
  <LiveScene {roomId} {phone} {focus} {draft} bind:visible bind:failedFrame onstyle={() => styled = scene?.scene.master} />
  {#if draft && !pending}
    <div class="marks">
      {#each markers as {id,point}}
        {@const value = id && draft[id]}
        {@const x = point && coordinate(point.x, Math.max(width,height*ratio), width, focus.x)}
        {@const y = point && coordinate(point.y, Math.max(height,width/ratio), height, focus.y)}
        {#if value && point && x>=0 && x<=width && y>=0 && y<=height}
          <span class:lit={value.on} class:glow={!visible && value.on}
            style:--x={x+'px'} style:--y={y+'px'}
            style:--level={(value.brightness ?? 100)/100} style:--tint={value.color ?? 'var(--color-accent-warm)'}>
            {value.on ? value.brightness != null ? Math.round(value.brightness)+' %' : m.dev_on() : m.dev_off()}
          </span>
        {/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  .editor-picture, .fallback {position:absolute;inset:0;pointer-events:none;overflow:hidden}
  .editor-picture {container-type:size;background:var(--color-surface-0)}
  .editor-picture.pending {visibility:hidden;background:transparent}
  .fallback {background-size:cover}
  .marks {position:absolute;inset:0}
  span {position:absolute;translate:-50% -50%;white-space:nowrap;
    left:clamp(var(--touch-min),var(--x),calc(100% - var(--touch-min)));
    top:clamp(var(--space-5),var(--y),calc(100% - var(--space-5)));padding:var(--space-1) var(--space-3);border:var(--story-rule) solid var(--glass-border);
    border-radius:var(--radius-full);background:var(--glass-fill);color:var(--glass-text);backdrop-filter:var(--glass-blur);font-size:var(--text-xs)}
  span.lit {border-color:var(--color-accent-warm)}
  span.glow {box-shadow:0 0 calc(var(--space-8) * var(--level)) calc(var(--space-4) * var(--level)) var(--tint)}
</style>
