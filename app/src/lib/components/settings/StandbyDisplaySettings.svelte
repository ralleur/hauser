<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { untrack } from 'svelte';
  import '../../../styles/settings.css';
  import { m } from '../../../paraglide/messages.js';
  import { saveDisplay, standbyDisplay, type StandbyDisplay } from '../../state/ambient.svelte.ts';
  import SharedStandby from '../SharedStandby.svelte';
  import SettingsCardHead from './SettingsCardHead.svelte';

  let { pending = $bindable(false) }: { pending?: boolean } = $props();
  let draft = $state<StandbyDisplay>(untrack(() => ({ ...standbyDisplay })));
  let preview = $state(false);
  let failed = $state(false);
  const changed = $derived(draft.shared !== standbyDisplay.shared || draft.date !== standbyDisplay.date || draft.sun !== standbyDisplay.sun);
  $effect(() => { pending = changed; return () => { pending = false; }; });

  function cancel() {
    preview = failed = false;
    draft = { ...standbyDisplay };
  }
  function save() {
    failed = !saveDisplay(draft);
    if (!failed) preview = false;
  }
  function showPrivate(node: HTMLDialogElement) {
    node.showModal();
    // Eine bewusst geöffnete private Vorschau nicht im Standby stehen lassen.
    const timer = setTimeout(cancel, 45_000);
    return { destroy: () => { clearTimeout(timer); node.close(); } };
  }
</script>

<svelte:document onvisibilitychange={() => { if (document.hidden && preview) cancel(); }} />
<div class="settings-group" data-setting-id="standby-display">
  <SettingsCardHead icon="i-sleep" tint="cool" title={m.standby_display()} sub={m.standby_display_hint()} />
  <div class="settings-seg">
    {#each [false, true] as shared}
      <button class="settings-seg-btn pressable" type="button" class:is-active={draft.shared === shared}
              aria-pressed={draft.shared === shared} onclick={() => {
                if (draft.shared !== shared) draft = shared === standbyDisplay.shared
                  ? { ...standbyDisplay } : { shared, date: false, sun: false };
              }}>{shared ? m.standby_shared() : m.standby_private()}</button>
    {/each}
  </div>
  {#if draft.shared}
    <div class="settings-row">
      <div class="settings-row-text">
        <span class="settings-row-label">{m.standby_base()}</span>
        <span class="settings-row-sub">{m.standby_shared_hint()}</span>
      </div>
    </div>
    {#each ['date', 'sun'] as key}
      {@const label = key === 'date' ? m.standby_date() : m.standby_sun()}
      <div class="settings-row">
        <span class="settings-row-text settings-row-label">{label}</span>
        <button class="settings-switch pressable" type="button" role="switch" aria-label={label}
                aria-checked={key === 'date' ? draft.date : draft.sun}
                onclick={() => { if (key === 'date') draft.date = !draft.date; else draft.sun = !draft.sun; }}>
          <span class="settings-switch-knob"></span>
        </button>
      </div>
    {/each}
  {/if}
  {#if draft.shared || changed}
    <div class="settings-row">
      <span class="settings-row-text settings-row-label">{draft.shared ? m.standby_screen() : m.standby_private_hint()}</span>
      <div class="settings-row-actions">
        {#if changed}<button class="secondary-btn pressable" type="button" onclick={cancel}>{m.setup_cancel()}</button>{/if}
        <button class="secondary-btn pressable" type="button" onclick={() => { preview = true; }}>{m.sys_preview()}</button>
      </div>
    </div>
  {/if}
</div>

{#snippet controls()}
  <div class="preview-actions">
    {#if failed}<span role="alert">{m.settings_notifications_error_save()}</span>{/if}
    <button class="secondary-btn pressable" type="button" onclick={() => { preview = failed = false; }}>{m.player_back()}</button>
    {#if changed}
      <button class="secondary-btn pressable" type="button" onclick={cancel}>{m.setup_cancel()}</button>
      <button class="primary-btn pressable" type="button" onclick={save}>{m.rem_edit_save()}</button>
    {/if}
  </div>
{/snippet}

{#if preview}
  {#if draft.shared}
    <SharedStandby display={draft} close={() => { preview = false; }} {controls} />
  {:else}
    <dialog use:showPrivate aria-label={m.sys_preview()} oncancel={cancel}>
      {#await import('../AmbientLayer.svelte')}
        <p role="status">{m.shell_loading()}</p>
      {:then layer}
        <div inert><layer.default privatePreview /></div>
        {@render controls()}
      {:catch}
        <button class="secondary-btn pressable" type="button" onclick={cancel}>{m.setup_cancel()}</button>
        <p role="alert">{m.shell_load_failed()}</p>
      {/await}
    </dialog>
  {/if}
{/if}

<style>
  :global(.setup-shell) :is(.primary-btn, .secondary-btn) {
    font: inherit;
    min-height: var(--touch-min);
    padding: 0 var(--space-4);
    border-radius: var(--radius-lg);
    border: 1px solid var(--color-border);
    color: var(--color-text-primary);
    background: var(--color-surface-2);
  }
  :global(.setup-shell) .primary-btn {
    background: var(--color-surface-inverse);
    color: var(--color-text-on-inverse);
  }
  :global(.setup-shell) .settings-group :global(.tabler-icon-mask) {
    width: var(--icon-md);
    height: var(--icon-md);
    background: currentColor;
    mask: var(--icon-url) center / contain no-repeat;
  }
  .settings-seg { padding: var(--space-3) var(--space-4); }
  dialog {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    max-height: none;
    padding: 0;
    margin: 0;
    border: 0;
    background: var(--color-surface-0);
  }
  .preview-actions {
    position: absolute;
    bottom: max(var(--space-4), env(safe-area-inset-bottom));
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    gap: var(--space-2);
    padding: var(--space-2);
    border-radius: var(--radius-full);
    background: var(--color-surface-1);
    color: var(--color-text-primary);
    flex-wrap: wrap;
    justify-content: center;
    width: max-content;
    max-width: 100%;
  }
  [inert] { isolation: isolate; }
</style>
