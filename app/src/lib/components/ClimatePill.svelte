<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import Icon from './Icon.svelte';
  import { longpress } from '../actions/longpress.ts';
  import { fmtTemp } from '../format.ts';
  import { openCentralClimateEdit } from '../state/overlay.svelte.ts';
  import { centralClimateConfig, centralRoomIncluded } from '../state/climate-central-config.svelte.ts';
  import { appState } from '../state/app.svelte.ts';
  import { mergedClimate, roomTemperature, roomHumidity, roomCo2 } from '../state/commands.ts';
  import { editMode, whenEditable } from '../state/edit-mode.svelte.ts';
  import { centralClimate } from '../state/climate-central.svelte.ts';
  import { m } from '../../paraglide/messages.js';

  /* Ohne Verbindung nimmt niemand die Commands an: die Tasten sind dann
     gesperrt, nicht nur ausgegraut. */
  let { label, coolerLabel, warmerLabel, online = true }: {
    label: string; coolerLabel: string; warmerLabel: string; online?: boolean;
  } = $props();
  const controlled = $derived(appState.rooms.filter(r => mergedClimate(r.id) && centralRoomIncluded(r.id)));
  const scope = $derived(centralClimateConfig.customEntityId ? m.central_climate_source()
    : controlled.length === 1 ? controlled[0].name : controlled.length === appState.rooms.filter(r => mergedClimate(r.id)).length
      ? m.status_all_rooms() : controlled.map(r => r.name).join(', '));
  let details = $state<HTMLElement>();
  let open = $state(false);

  function degrees(value: number | null): string {
    return value === null ? '—' : fmtTemp(value) + '°';
  }

  function difference(actual: number | null, target: number | null): number | null {
    if (actual === null || target === null) return null;
    // Dieselbe Genauigkeit wie die beiden angezeigten Temperaturen.
    return (Math.round(actual * 10) - Math.round(target * 10)) / 10;
  }
</script>

<div class="climate-dock" aria-label={label}>
  <button class="cd-key cd-key-down pressable" type="button" disabled={!online} aria-label={coolerLabel}
          onclick={() => centralClimate.step(-0.5)}><Icon name="i-minus" cls="icon cd-step-icon" /></button>

  <!-- Long-Press öffnet die zentrale Klimasteuerung. Er hängt an der Lesezone,
       nicht an der ganzen Pille: auf den Schritt-Tasten würde ein längerer
       Druck sonst die Konfiguration öffnen statt zu schalten. Das Overlay-Modul
       wird schon beim Aufsetzen des Fingers geholt (dieselbe Datei wie in den
       Shells, also derselbe Chunk), damit es nach den 400 ms sofort steht. -->
  <button type="button" class="cd-readout pressable" aria-label={label}
       use:longpress={{ onLongPress: whenEditable(openCentralClimateEdit) }}
       aria-expanded={open} aria-haspopup="dialog" onclick={() => details?.togglePopover()}>
    <span class="cd-value num" class:is-mixed={!centralClimate.isSynced}>{fmtTemp(centralClimate.value)}°</span>
    <span class="cd-current">{scope}</span>
  </button>
  <div class="climate-info" popover="auto" bind:this={details} role="dialog" aria-label={m.room_climate_overview()}
       ontoggle={(event) => open = event.currentTarget.matches(':popover-open')}>
    <header>
      <strong>{m.room_climate_overview()}</strong>
      {#if editMode.active}
        <button class="pressable" type="button" aria-label={m.player_settings()} title={m.central_climate_settings_title()}
                onclick={() => { details?.hidePopover(); whenEditable(openCentralClimateEdit)(); }}>
          <Icon name="i-tune" cls="icon icon-md" />
        </button>
      {/if}
      <button class="pressable" type="button" aria-label={m.common_close()} onclick={() => details?.hidePopover()}>
        <Icon name="i-close" cls="icon icon-md" />
      </button>
    </header>
    <div class="central-control">
      <span>{scope}</span>
      <div class="stepper">
        <button type="button" class="pressable" disabled={!online} aria-label={coolerLabel} onclick={() => centralClimate.step(-0.5)}>
          <Icon name="i-minus" cls="icon icon-md" />
        </button>
        <strong class="num" aria-live="polite"><span class="sr-only">{m.climate_tile_target()} </span>{degrees(centralClimate.value)}</strong>
        <button type="button" class="pressable" disabled={!online} aria-label={warmerLabel} onclick={() => centralClimate.step(0.5)}>
          <Icon name="i-plus" cls="icon icon-md" />
        </button>
      </div>
      {#if centralClimate.currentValue !== null}
        <small>{m.climate_current()} {degrees(centralClimate.currentValue)}</small>
      {/if}
    </div>
    {#if open}
      <div role="table" aria-label={m.status_all_rooms()} class="temperatures">
        <div role="row" class="room-line columns">
          <span role="columnheader">{m.media_room()}</span>
          <span role="columnheader">{m.climate_tile_current()}</span>
          <span role="columnheader">{m.climate_tile_target()}</span>
          <span role="columnheader" title="{m.climate_tile_current()} − {m.climate_tile_target()}">{m.room_climate_difference()}</span>
        </div>
        <div role="rowgroup" class="room-list">
          {#each appState.rooms as room (room.id)}
            {@const actual = roomTemperature(room.id)}
            {@const climate = mergedClimate(room.id)}
            {@const target = climate && !climate.targetUnknown ? climate.target : null}
            {@const delta = difference(actual, target)}
            {@const humidity = roomHumidity(room.id)}
            {@const co2 = roomCo2(room.id)}
            <div role="row" class="room-line">
              <div role="rowheader">
                {room.name}
                {#if humidity !== null || co2 !== null}
                  <small>
                    {#if humidity !== null}<span><span class="sr-only">{m.room_display_humidity()} </span>{Math.round(humidity)} %</span>{/if}
                    {#if co2 !== null}<span>CO₂ {Math.round(co2)} ppm</span>{/if}
                  </small>
                {/if}
              </div>
              <div role="cell"><strong>{degrees(actual)}</strong></div>
              <span role="cell">{degrees(target)}</span>
              <span role="cell" class:warm={delta !== null && delta > 0} class:cool={delta !== null && delta < 0}>
                {delta === null ? '—' : (delta > 0 ? '+' : delta < 0 ? '−' : '') + degrees(Math.abs(delta))}
              </span>
            </div>
          {/each}
        </div>
      </div>
    {/if}
  </div>

  <button class="cd-key cd-key-up pressable" type="button" disabled={!online} aria-label={warmerLabel}
          onclick={() => centralClimate.step(0.5)}><Icon name="i-plus" cls="icon cd-step-icon" /></button>
</div>

<style>
  .cd-readout { min-height:var(--touch-min); color:inherit; }
  .cd-readout .cd-current { display:block; max-width:calc(2 * var(--touch-preferred)); text-overflow:ellipsis; overflow:hidden; }
  .climate-info:popover-open {
    --offset: calc(var(--bar-bottom, var(--tablet-bar-bottom)) + var(--space-3) + env(safe-area-inset-bottom));
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    box-sizing: border-box;
    inset: auto auto var(--offset) var(--space-3);
    margin: 0;
    width: min(var(--tablet-content-width), 100dvw - var(--space-5));
    max-height: calc(100dvh - var(--offset) - var(--space-3) - env(safe-area-inset-top));
    padding: var(--space-3) var(--space-4) var(--space-4);
    background: var(--notification-face);
    -webkit-backdrop-filter: var(--glass-blur, blur(var(--glass-blur-radius)));
    backdrop-filter: var(--glass-blur, blur(var(--glass-blur-radius)));
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-2xl);
    color: var(--glass-text);
    box-shadow: var(--elevation-overlay-shadow);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    line-height: var(--leading-tight);
    white-space: normal;
    overscroll-behavior: contain;
  }
  .climate-info header, .stepper {
    display: flex;
    align-items: center;
    font-size: var(--text-md);
  }
  .climate-info header strong { margin-inline-end: auto; }
  .climate-info strong { font-weight: var(--font-weight-semibold); }
  .climate-info button {
    display: grid;
    place-items: center;
    width: var(--touch-min);
    height: var(--touch-min);
    color: inherit;
    border-radius: var(--radius-full);
  }
  .central-control {
    display: grid;
    justify-items: center;
    text-align: center;
    padding: var(--space-3);
    background: color-mix(in srgb, var(--glass-text) 12%, transparent);
    border-radius: var(--radius-xl);
    font-weight: var(--font-weight-medium);
    overflow-wrap: anywhere;
  }
  .stepper { gap: var(--space-3); font-size: var(--text-xl); }
  .sr-only { position: absolute; clip-path: inset(50%); white-space: nowrap; }
  .climate-info small { font-size: var(--text-xs); }
  .climate-info small, .columns, .room-line span[role=cell] { color: var(--glass-text-secondary); }
  .temperatures {
    display: flex;
    flex-direction: column;
    min-height: calc(var(--touch-min) + var(--space-5));
    gap: var(--space-1);
  }
  .room-list {
    overflow-y: auto;
    overscroll-behavior: contain;
    max-height: calc(6 * var(--touch-preferred));
  }
  .room-line {
    display: grid;
    grid-template-columns: minmax(0, 1fr) repeat(2, var(--touch-preferred)) var(--space-8);
    align-items: center;
    gap: var(--space-2);
    text-align: right;
    font-weight: var(--font-weight-medium);
  }
  .room-line > :first-child { text-align: left; overflow-wrap: anywhere; }
  .columns { font-size: var(--text-2xs); }
  .room-list .room-line { min-height: var(--touch-preferred); padding-block: var(--space-1); }
  .room-line small {
    display: flex;
    flex-wrap: wrap;
    column-gap: var(--space-3);
    margin-top: var(--space-1);
    font-size: var(--text-2xs);
    font-weight: var(--font-weight-normal);
  }
  .room-line small span { white-space: nowrap; }
  .room-line span[role=cell].warm { color: color-mix(in srgb, var(--color-accent-warm) 60%, var(--glass-text)); }
  .room-line span[role=cell].cool { color: color-mix(in srgb, var(--color-accent-cool) 55%, var(--glass-text)); }
  @media (max-width: 380px) {
    .room-line { gap: var(--space-1); }
    .climate-info:popover-open { padding-inline: var(--space-3); }
  }
</style>
