<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { m } from '../../paraglide/messages.js';
  import { needsLighting } from '../room-images/scene/model.ts';
  import { canPreviewRoom, selection } from '../room-images/scene/state.svelte.ts';
  import { upgrade } from '../room-images/scene/upgrade.svelte.ts';

  import { editMode, noteBlockedConfigAttempt } from '../state/edit-mode.svelte.ts';
  import { roomHeroConfig } from '../state/room-hero-config.svelte.ts';
  import Icon from './Icon.svelte';

  let { roomId, inline = false }: { roomId: string; inline?: boolean } = $props();
  const legacy = $derived(canPreviewRoom(roomId) && needsLighting(selection(roomId)?.scene));
  const invitation = $derived('hmi:room-designs:later:' + roomId + ':' +
    (roomHeroConfig(roomId)?.assetId ?? selection(roomId)?.scene.master ?? 'project'));
  let open = $state(false);
  let dismissed = $state('');
  const later = $derived.by(() => {
    if (dismissed === invitation) return true;
    try { return localStorage.getItem(invitation) === 'seen'; } catch { return false; }
  });
  function dismiss() {
    dismissed = invitation;
    try { localStorage.setItem(invitation, 'seen'); } catch { /* session only */ }
  }
  function setup() {
    if (!editMode.active) { noteBlockedConfigAttempt(true); return; }
    open = true;
  }
</script>

{#if legacy && !later && !upgrade.open && !open}
  <aside class="lighting-hint on-image" class:inline>
    <button type="button" class="pressable" onclick={setup}>
      <Icon name="i-image" cls="icon icon-sm" />
      <span>{m.scene_setup_missing()}<strong>{m.scene_setup_now()} ›</strong></span>
    </button>
    <button type="button" class="pressable" aria-label={m.design_later()} title={m.design_later()} onclick={dismiss}>
      <Icon name="i-close" cls="icon icon-sm" />
    </button>
  </aside>
{/if}

{#if open}
  {#await import('./settings/RoomImageWizard.svelte') then loaded}
    <loaded.default open {roomId} upgrade batch initialWay="manual" onclose={()=>open=false} />
  {/await}
{/if}

<style>
  button span { text-align: start; padding-block: var(--space-1); }
  button strong { display: block; }
  .lighting-hint {
    position: absolute;
    z-index: 3;
    right: var(--space-4);
    bottom: calc(var(--bar-bottom, var(--tablet-bar-bottom)) + var(--space-4));
    display: flex;
    align-items: center;
    max-width: calc(100% - var(--space-8));
    padding-inline-start: var(--space-3);
    background: var(--glass-face, var(--glass-fill));
    color: var(--glass-text);
    border: 1px solid var(--pill-border);
    border-radius: var(--radius-full);
    box-shadow: var(--pill-edge);
    -webkit-backdrop-filter: var(--glass-blur);
    backdrop-filter: var(--glass-blur);
  }
  .lighting-hint.inline {
    position: static;
    width: fit-content;
    margin-block-end: var(--space-3);
  }
  @media (min-width: 769px) {
    :global(:root:has(.demo-badge)) .lighting-hint {
      bottom: calc(var(--bar-bottom, var(--tablet-bar-bottom)) + var(--touch-min) + var(--space-3));
    }
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    min-height: var(--touch-min);
    min-width: var(--touch-min);
    font-size: var(--text-sm);
    color: inherit;
    border: none;
    background: none;
  }
</style>
