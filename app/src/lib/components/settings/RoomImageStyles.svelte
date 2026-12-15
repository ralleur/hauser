<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { tick } from 'svelte';
  import { m } from '../../../paraglide/messages.js';

  type RoomImageStyle = {
    id: string;
    name: string;
    previewUrl: string;
    prompt: string;
  };

  let { styles = [], onregenerate }: {
    styles?: readonly RoomImageStyle[];
    onregenerate?: (style: RoomImageStyle) => void;
  } = $props();
  let selected = $state<RoomImageStyle | null>(null);
  let dialog: HTMLDialogElement;
  const id = $props.id();

  async function select(style: RoomImageStyle) {
    selected = style;
    await tick();
    dialog.showModal();
  }
</script>

{#if styles.length === 0}
  <p class="style-note">{m.img_style_empty()}</p>
{:else}
  <div class="style-grid">
    {#each styles as style (style.id)}
      <button class="style-card pressable" type="button" aria-haspopup="dialog" onclick={() => select(style)}>
        <img src={style.previewUrl} alt="" loading="lazy" />
        <span>{style.name}</span>
      </button>
    {/each}
  </div>
{/if}

<dialog class="style-confirm" bind:this={dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-detail`} onclose={() => selected = null}>
  <form method="dialog">
    <h3 id={`${id}-title`}>{m.img_style_confirm_title()}</h3>
    <p id={`${id}-detail`}>{m.img_style_confirm_detail({ style: selected?.name ?? '' })}</p>
    {#if !onregenerate}<p class="style-note">{m.img_style_unavailable()}</p>{/if}
    <div class="style-actions">
      <button class="secondary-btn pressable" type="submit">{m.rimg_objects_cancel()}</button>
      <button class="primary-btn pressable" type="submit" disabled={!onregenerate} onclick={() => { if (selected) onregenerate?.(selected); }}>{m.img_style_regenerate()}</button>
    </div>
  </form>
</dialog>

<style>
  .style-note { margin: 0; color: var(--color-text-secondary); }
  .style-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--space-8) * 2)), 1fr));
    gap: var(--space-3);
  }
  .style-card {
    min-width: 0;
    overflow: hidden;
    padding: 0;
    border: 1px solid var(--overlay-border);
    border-radius: var(--radius-lg);
    background: var(--overlay-control-background);
    color: var(--color-text-primary);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .style-card img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; background: var(--color-surface-2); }
  .style-card span { display: block; padding: var(--space-2) var(--space-3); overflow-wrap: anywhere; }
  .style-confirm {
    box-sizing: border-box;
    width: min(calc(100% - var(--space-6)), calc(var(--space-8) * 7));
    padding: var(--space-5);
    border: 1px solid var(--overlay-border);
    border-radius: var(--radius-2xl);
    background: var(--overlay-panel-background);
    color: var(--color-text-primary);
    box-shadow: var(--elevation-overlay-shadow);
  }
  .style-confirm::backdrop { background: var(--overlay-scrim); }
  .style-confirm form { display: grid; gap: var(--space-3); }
  .style-confirm h3, .style-confirm p { margin: 0; }
  .style-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-2); }
</style>
