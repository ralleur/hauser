<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { longpress } from '../actions/longpress.ts';
  import { openSceneEdit } from '../state/scene-edit-overlay.svelte.ts';
  import { editMode, noteBlockedConfigAttempt } from '../state/edit-mode.svelte.ts';
  import Icon from './Icon.svelte';
  import { appState } from '../state/app.svelte.ts';
  import { connection } from '../state/connection.svelte.ts';
  import { applySceneWithUndo, isSceneActive, sceneMembers, scenes } from '../state/scene-manager.svelte.ts';
  import { m } from '../../paraglide/messages.js';

  let { roomId, reveal, onscene }: { roomId: string; reveal: boolean; onscene: () => void } = $props();
  const menuId = $props.id();
  let menu = $state<HTMLElement>();
  const room = $derived(appState.rooms.find(r => r.id === roomId));
  const options = $derived(scenes(roomId).filter(scene => sceneMembers(roomId, scene.id).length > 0));
  const more = $derived(options.length > 3);
  const direct = $derived(more ? options.slice(0, 2) : options);
  const title = $derived(`${m.scene_scenes()} · ${room?.name}`);
  const icons: Record<string, string> = { gemuetlich: 'i-floor-lamp-outline', hell: 'i-weather-sunny', aus: 'i-moon' };

  function edit(id: string) {
    if (!room || room.id !== appState.currentRoom) return;
    menu?.hidePopover();
    if (!editMode.active) { noteBlockedConfigAttempt(true); return; }
    onscene();
    openSceneEdit(roomId, id);
  }

  function activate(id: string) {
    if (!room || room.id !== appState.currentRoom || !connection().online) return;
    menu?.hidePopover();
    onscene();
    applySceneWithUndo(room.id, id, room.name);
  }
</script>

{#if room && options.length}
  <div class="image-scenes" class:reveal role="group" aria-label={title}>
    <div class="scene-help" aria-hidden="true">
      <span class="caption">{title}</span>
      <div class="names">
        {#each direct as scene (scene.id)}<span>{scene.label}</span>{/each}
        {#if more}<span>{m.nav_more()}</span>{/if}
      </div>
    </div>
    {#each direct as scene, index (scene.id)}
      <button type="button" class="scene-key pressable" aria-label={scene.label} title={scene.label}
              aria-pressed={isSceneActive(roomId, scene.id)} disabled={!connection().online}
              use:longpress={{ onLongPress: () => edit(scene.id) }} onclick={() => activate(scene.id)}>
        {#if icons[scene.id]}
          <Icon name={icons[scene.id]} cls="icon icon-lg" />
        {:else}
          <Icon name="i-creation" cls="icon icon-md" />
          {#if options.filter(s => !icons[s.id]).length > 1}<small>{index + 1}</small>{/if}
        {/if}
        <span class="key-label">{scene.label}</span>
      </button>
    {/each}
    {#if more}
      <button type="button" class="scene-key pressable" aria-label={m.nav_more()} popovertarget={menuId} onclick={onscene}>
        <Icon name="i-dots-horizontal" cls="icon icon-lg" />
        <span class="key-label">{m.nav_more()}</span>
      </button>
      <div id={menuId} popover="auto" class="scene-menu" bind:this={menu}>
        <strong>{title}</strong>
        {#each options as scene (scene.id)}
          <button type="button" class="pressable" aria-pressed={isSceneActive(roomId, scene.id)}
                  disabled={!connection().online} use:longpress={{ onLongPress: () => edit(scene.id) }} onclick={() => activate(scene.id)}>{scene.label}</button>
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .image-scenes {
    --key: var(--touch-preferred);
    --gap: var(--space-5);
    display: flex;
    position: relative;
    padding: 0 var(--space-1) var(--space-4);
    gap: var(--gap);
  }
  .key-label {
    transition: opacity var(--duration-enter) var(--ease-in-out);
    position: absolute;
    top: calc(100% + var(--space-1));
    max-width: calc(var(--key) + var(--gap) - var(--space-1));
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: var(--text-2xs);
    line-height: var(--leading-tight);
    font-weight: var(--font-weight-medium);
    text-shadow: 0 1px var(--space-1) var(--color-surface-0);
  }
  @media(min-width:769px) { .reveal .key-label { opacity: 0; } }
  @media(max-width:768px) { .image-scenes .scene-help { display:none; } }
  .scene-key[aria-pressed=true]::after {
    content: '✓';
    position: absolute;
    bottom: 0;
    right: 0;
    font-size: var(--text-2xs);
    line-height: var(--space-4);
    width: var(--space-4);
    color: var(--color-surface-0);
    background: var(--color-accent-warm);
    border-radius: var(--radius-full);

  }
  .scene-key {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--key);
    height: var(--key);
    border-radius: var(--radius-full);
    background: var(--glass-face, var(--pill-face));
    -webkit-backdrop-filter: var(--glass-blur);
    backdrop-filter: var(--glass-blur);
    border: 1px solid var(--pill-border);
    box-shadow: var(--pill-edge);
    color: var(--color-text-primary);
  }
  .scene-key[aria-pressed=true] {
    color: var(--color-accent-warm);
    border-color: currentColor;
    background: color-mix(in srgb, currentColor 16%, var(--pill-face));
  }
  button:disabled { opacity: .5; }
  .scene-key::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    outline: 1px solid var(--glass-border);
    outline-offset: 1px;
    pointer-events: none;
    opacity: 0;
    transition: opacity var(--duration-enter) var(--ease-in-out);
  }
  .reveal .scene-key::before { opacity: 1; }
  .scene-help {
    position: absolute;
    bottom: calc(100% + var(--space-2));
    right: 0;
    width: 100%;
    pointer-events: none;
    text-align: center;
    display: grid;
    justify-items: end;
    gap: var(--space-2);
    opacity: 0;
    transition: opacity var(--duration-enter) var(--ease-in-out);
  }
  .reveal .scene-help, .image-scenes:has(:focus-visible) .scene-help { opacity: 1; }
  .names {
    width: 100%;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: var(--key);
    align-items: end;
    justify-items: center;
    gap: var(--gap);
  }
  .scene-help span {
    background: var(--notification-face);
    color: var(--glass-text);
    font-size: var(--text-sm);
    font-weight: var(--font-weight-medium);
    line-height: var(--leading-snug);
    width: max-content;
    max-width: calc(var(--key) + var(--gap) - var(--space-1));
    overflow-wrap: anywhere;
    padding: var(--space-1);
    border-radius: var(--radius-md);
  }
  .names span:first-child {
    justify-self: end;
    max-width: calc(2 * var(--key));
    margin-right: calc(var(--gap) / -2);
  }
  .scene-help .caption { max-width: min(100cqw, var(--tablet-device-width)); padding-inline: var(--space-2); }
  .scene-help:has(.names span:nth-child(3)) { justify-items: center; }
  .scene-help .names { min-width: 0; }
  .scene-menu {
    position: fixed;
    inset: auto var(--space-4) var(--bar-bottom) auto;
    margin: 0;
    min-width: calc(4 * var(--touch-preferred));
    max-width: min(90vw, var(--tablet-device-width));
    max-height: calc(100dvh - var(--bar-bottom) - var(--bar-top));
    overflow: auto;
    overflow-wrap: anywhere;
    padding: var(--space-3);
    background: var(--glass-face, var(--pill-face));
    -webkit-backdrop-filter: var(--glass-blur);
    backdrop-filter: var(--glass-blur);
    border: 1px solid var(--pill-border);
    border-radius: var(--radius-2xl);
    box-shadow: var(--pill-edge);
    color: var(--color-text-primary);
  }
  .scene-menu button { width: 100%; text-align: start; padding-inline: var(--space-2); min-height: var(--touch-min); }
  .scene-menu [aria-pressed=true] { color: var(--color-accent-warm); }
  @container (max-width: 199px) {
    .image-scenes { --key: var(--touch-preferred); --gap: var(--space-2); }
    .scene-help span { font-size: var(--text-xs); }
  }
  @container (max-width: 164px) {
    .image-scenes { --key: var(--touch-min); --gap: var(--space-1); }
  }
</style>
