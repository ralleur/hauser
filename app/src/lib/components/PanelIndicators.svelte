<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import Icon from './Icon.svelte';
  import { appState } from '../state/app.svelte.ts';
  import { deviceManager } from '../state/device-manager.svelte.ts';
  import { roomContacts, roomOpenings } from '../state/commands.ts';
  import { openingsLabel } from '../state/open-label.ts';
  import { notifications } from '../state/notifications.svelte.ts';
  import { m } from '../../paraglide/messages.js';

  import { tick } from 'svelte';

  const sensorList = $props.id();
  let expanded = $state(false);
  let trigger = $state<HTMLButtonElement>();
  let panel = $state<HTMLDivElement>();
  let closeButton = $state<HTMLButtonElement>();

  function close(restoreFocus = false) {
    expanded = false;
    if (restoreFocus) trigger?.focus({ preventScroll: true });
  }
  async function toggle() {
    if (expanded) return close(true);
    expanded = true;
    await tick();
    if (expanded) closeButton?.focus({ preventScroll: true });
  }
  $effect(() => {
    if (!expanded) return;
    function outside(e: Event) {
      if (e.target instanceof Node && !panel?.contains(e.target) && !trigger?.contains(e.target)) close();
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
    }
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('focusin', outside);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('focusin', outside);
    };
  });
  const names = $derived(new Map(deviceManager.catalog.map(item => [item.entityId, item.name])));
  const openRooms = $derived(appState.rooms.map(room => ({ room, ...roomOpenings(room.id, room.windowOpen) }))
    .filter(row => row.window || row.door));
  const openLabel = $derived(openingsLabel(openRooms.filter(row => row.window).length, openRooms.filter(row => row.door).length));

  $effect(() => { if (!openRooms.length) close(); });

  let tabletUnread = $state<number | null>(null);
  $effect(() => {
    const ready = () => { tabletUnread = (window as Window & { hauserTabletUnread?: number }).hauserTabletUnread ?? 0; };
    const badge = (event: Event) => { tabletUnread = (event as CustomEvent<number>).detail; };
    if (document.documentElement.dataset.tabletShell === 'hauser') ready();
    window.addEventListener('hauser:tablet-ready', ready);
    window.addEventListener('hauser:tablet-badge', badge);
    return () => {
      window.removeEventListener('hauser:tablet-ready', ready);
      window.removeEventListener('hauser:tablet-badge', badge);
    };
  });
  const unread = $derived(tabletUnread ?? notifications.unreadCount);
</script>

{#if openRooms.length}
  <button type="button" class="standby-btn pressable openings" bind:this={trigger} onclick={toggle}
          aria-haspopup="dialog" aria-controls={sensorList} aria-expanded={expanded}
          aria-label={openLabel} title={openRooms.map(row => row.room.name).join(', ')}>
    <Icon name="i-window-open-variant" cls="icon icon-lg" />
  </button>
  {#if expanded}
  <div id={sensorList} bind:this={panel} role="dialog" aria-label={m.status_security_title()} class="security-detail">
    <div class="security-head">
      <strong>{m.status_security_title()}</strong>
      <button type="button" class="secondary-btn pressable" bind:this={closeButton} onclick={() => close(true)}>
        {m.common_close()} <Icon name="i-close" cls="icon icon-sm" />
      </button>
    </div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard scroll area) -->
    <ul tabindex="0" class="security-list" aria-label={m.status_security_title()}>
      {#each appState.rooms as room (room.id)}
        {#each ['window', 'presence'] as kind}
          {@const contacts = roomContacts(room.id, kind === 'window' ? 'window' : 'presence')}
          {#each contacts as row (row.entityId)}
            <li class="security-row">
              <span class="security-dot" class:is-open={row.open} class:is-unknown={!row.known}></span>
              <span class="security-row-label">
                <span class="security-row-name">{names.get(row.entityId) ?? row.entityId}</span>
                <small class="security-row-room">{room.name}</small>
              </span>
              <span class="security-row-state">
                {#if !row.known}{m.status_contact_unknown()}
                {:else if kind === 'presence'}{row.open ? m.status_motion_detected() : m.status_motion_idle()}
                {:else}{row.open ? m.status_contact_open() : m.status_contact_closed()}{/if}
              </span>
            </li>
          {:else}
            {#if kind === 'window' && room.windowOpen}
              <li class="security-row"><span class="security-dot is-open"></span>{room.name} · {m.room_window_open()}</li>
            {/if}
          {/each}
        {/each}
      {/each}
    </ul>
  </div>
  {/if}
{/if}
{#if unread > 0}
  <button type="button" class="standby-btn pressable notification-bell"
          aria-label={`${m.settings_section_notifications_label()} · ${unread}`}
          onclick={() => window.dispatchEvent(new Event('hauser:notifications'))}>
    <Icon name="i-bell-outline" cls="icon icon-lg" /><span class="count">{unread}</span>
  </button>
{/if}

<style>
  .openings :global(.icon) { color: var(--color-warning); }
  .notification-bell { position: relative; }
  .count {
    position: absolute;
    top: 0;
    right: 0;
    min-width: var(--text-base);
    padding-inline: var(--space-1);
    line-height: var(--text-base);
    border-radius: var(--radius-full);
    color: var(--color-text-on-accent);
    background: var(--color-accent-warm);
    font-size: var(--text-2xs);
    font-weight: var(--font-weight-bold);
    text-shadow: none;
  }
</style>
