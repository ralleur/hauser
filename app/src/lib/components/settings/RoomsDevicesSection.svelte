<script lang="ts">
  /* ── Zuhause · Räume & Geräte ──
     Die Struktur des Zuhauses: Räume und Geräte selbst (Setup-Assistent),
     ihre Bilder, und die Resets, die genau diese Struktur zurücknehmen.

     Der Assistent rendert die Raumliste und den Speichern-Knopf; die Karten
     darunter reicht diese Sektion als Snippet hinein, damit „Neu einlesen“
     als dritte Reset-Kachel neben den beiden lokalen Resets steht. */
  import Icon from '../Icon.svelte';
  import SettingsCardHead from './SettingsCardHead.svelte';
  import SetupWizard from '../SetupWizard.svelte';
  import RoomImageWizard from './RoomImageWizard.svelte';
  import { studioEnabled } from '../../room-images/scene/state.svelte.ts';
  import { IS_DEMO } from '../../demo/recording-mode.ts';
  import RoomImageOverview from './RoomImageOverview.svelte';
  import CentralClimateConfig from './CentralClimateConfig.svelte';
  import { ROOM_IMAGE_WIZARD_ENABLED } from '../../config/product-capabilities.ts';
  import { settingsUi, settingsValues } from '../../state/settings.svelte.ts';
  import { resetStored, isCleared, isConfirming } from '../../state/settings-actions.svelte.ts';
  import { m } from '../../../paraglide/messages.js';

  let roomImageWizardOpen = $state(false);
  /* Ruf von außen (Meldung antippen): Der Wunsch liegt bereit, bevor diese
     Seite überhaupt existiert — deshalb wird er hier verbraucht, sobald sie
     da ist. */
  $effect(() => {
    if (!settingsUi.pendingRoomImageWizard) return;
    settingsUi.pendingRoomImageWizard = false;
    roomImageWizardOpen = true;
  });
  let rescanConfirming = $state(false);

</script>

{#snippet cards({ rescan, busy = false }: { rescan?: () => void; busy?: boolean })}
  {#if ROOM_IMAGE_WIZARD_ENABLED}
    <div class="settings-group">
      <SettingsCardHead icon="i-image" tint="warm" title={m.img_overview()} sub={IS_DEMO && !studioEnabled?m.img_overview_hint():undefined} />
      <RoomImageOverview />
    </div>
  {/if}

  <div class="settings-group" data-setting-id="central-climate">
    <SettingsCardHead icon="i-thermometer" tint="warm"
                      title={m.central_climate_settings_title()} sub={m.central_climate_settings_desc()} />
    <CentralClimateConfig />
  </div>

  <div class="settings-group">
    <SettingsCardHead icon="i-restore" tint="warm"
                      title={m.sys_reset()} sub={m.sys_card_reset()} />
    <div class="rooms-tile-grid is-reset">
      <div class="rooms-tile is-compact" data-setting-id="reset-devices">
        <Icon name="i-restore" cls="icon icon-md" />
        <div class="rooms-tile-text">
          <span class="rooms-tile-title">{m.sys_device_names_icons()}</span>
          <span class="rooms-tile-sub">{m.sys_device_names_hint()}</span>
        </div>
        <button class="secondary-btn danger-btn pressable" type="button"
                onclick={() => resetStored('reset-devices', ['hmi:device-config', 'hmi:light-icon-overrides'])}>
          {isConfirming('reset-devices') ? m.sys_reset_confirm() : isCleared('reset-devices') ? m.sys_reset_done() : m.sys_reset()}
        </button>
      </div>

      <div class="rooms-tile is-compact" data-setting-id="reset-scenes">
        <Icon name="i-restore" cls="icon icon-md" />
        <div class="rooms-tile-text">
          <span class="rooms-tile-title">{m.sys_scenes()}</span>
          <span class="rooms-tile-sub">{m.sys_scenes_hint()}</span>
        </div>
        <button class="secondary-btn danger-btn pressable" type="button"
                onclick={() => resetStored('reset-scenes', ['hmi:scene-config'])}>
          {isConfirming('reset-scenes') ? m.sys_reset_confirm() : isCleared('reset-scenes') ? m.sys_reset_done() : m.sys_reset()}
        </button>
      </div>

      {#if rescan}
        <div class="rooms-tile is-compact" data-setting-id="rooms-rescan">
          <Icon name="i-restore" cls="icon icon-md" />
          <div class="rooms-tile-text">
            <span class="rooms-tile-title">{m.settings_rooms_devices_scan_label()}</span>
            <span class="rooms-tile-sub">{m.settings_rooms_devices_scan_desc()}</span>
          </div>
          <button class="secondary-btn danger-btn pressable" type="button" disabled={busy}
                  onclick={() => {
                    if (!rescanConfirming) { rescanConfirming = true; return; }
                    rescanConfirming = false;
                    rescan();
                  }}>
            {rescanConfirming ? m.sys_reset_confirm() : m.sys_reset()}
          </button>
        </div>
      {/if}
    </div>
  </div>
{/snippet}

<div data-setting-id="household-setup">
  {#if settingsValues.demoMode}
    {#if !studioEnabled}<p class="settings-empty">{m.sys_demo_no_function_ha()}</p>{/if}
    {@render cards({})}
  {:else}
    <SetupWizard mode="reconfigure" embedded after={cards} />
  {/if}
</div>

{#if ROOM_IMAGE_WIZARD_ENABLED}
  <RoomImageWizard open={roomImageWizardOpen} onclose={() => roomImageWizardOpen = false} />
{/if}

<style>
  .rooms-tile-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(calc(var(--space-8) * 6), 1fr));
    gap: var(--space-3);
    padding: 0 var(--space-4) var(--space-4);
  }
  .rooms-tile-grid.is-reset {
    grid-template-columns: repeat(auto-fit, minmax(calc(var(--space-8) * 5), 1fr));
  }

  .rooms-tile {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface-0);
  }
  .rooms-tile.is-compact { gap: var(--space-2); }
  .rooms-tile.is-compact :global(.icon) { color: var(--color-text-secondary); }

  .rooms-tile-text { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  .rooms-tile-title { font-size: var(--text-base); font-weight: var(--font-weight-semibold); }
  .rooms-tile-sub { color: var(--color-text-secondary); font-size: var(--text-sm); line-height: var(--leading-normal); }

  /* Die Karte bringt ihre eigene Fassung mit; den Rand zur Sektion setzt der
     Aufrufer — im Overlay füllt sie die Fläche. */
  .settings-group :global(.central-climate-card) {
    margin: 0 var(--space-4) var(--space-4);
  }

</style>
