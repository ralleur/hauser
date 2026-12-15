<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { m } from '../../paraglide/messages.js';
  import { clock } from '../state/clock.svelte.ts';
  import { intlLocale } from '../state/locale.svelte.ts';
  import { outdoor, weatherView } from '../state/weather.svelte.ts';
  import { weatherConditionIcon } from '../state/weather.ts';
  import { fmtTemp } from '../format.ts';
  import type { StandbyDisplay } from '../state/ambient.svelte.ts';
  import Icon from './Icon.svelte';

  // Derselbe undurchsichtige Dialog für Vorschau und Standby. Auch bereits
  // geöffnete Dialoge und Meldungen bleiben unter der Ruhefläche.
  let { display, close, controls }: {
    display: StandbyDisplay;
    close: () => void;
    controls?: Snippet;
  } = $props();
  let dialog: HTMLDialogElement;
  onMount(() => {
    dialog.showModal();
    return () => dialog.close();
  });

  function time(ms: number | null | undefined): string {
    if (ms == null) return '—';
    const offset = weatherView.details?.offsetSeconds;
    return new Date(ms + (offset ?? 0) * 1000).toLocaleTimeString(intlLocale(), {
      hour: '2-digit', minute: '2-digit', timeZone: offset == null ? undefined : 'UTC',
    });
  }
</script>

<dialog bind:this={dialog!} class="shared-standby" aria-label={controls ? m.sys_preview() : m.sys_standby()}
        oncancel={(event) => { event.preventDefault(); close(); }}>
  <button type="button" class="standby-face" onclick={close}>
    <span class="time">{clock.time}</span>
    {#if display.date}<span class="date">{clock.date}</span>{/if}
    <span class="weather">
      {#if outdoor.temp !== null}
        <Icon name={weatherConditionIcon(outdoor.condition)} cls="standby-icon" />
        {fmtTemp(outdoor.temp)}°
      {:else}
        {m.weather_ui_weather_unavailable()}
      {/if}
    </span>
    {#if display.sun}
      <span class="sun">
        <span title={m.weather_ui_sunrise()}><Icon name="i-weather-sunset-up" cls="standby-icon" />{time(outdoor.sunrise)}</span>
        <span title={m.weather_ui_sunset()}><Icon name="i-weather-sunset-down" cls="standby-icon" />{time(outdoor.sunset)}</span>
      </span>
    {/if}
  </button>
  {@render controls?.()}
</dialog>

<style>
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
  .standby-face {
    width: 100%;
    height: 100%;
    padding: var(--space-4);
    border: 0;
    background: transparent;
    color: var(--color-text-secondary);
    font-family: var(--font-family);
    font-variant-numeric: tabular-nums;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-4);
    cursor: pointer;
  }
  .standby-face:focus:not(:focus-visible) { outline: none; }
  .time {
    font-size: min(calc(var(--text-4xl) * 2), 20vmin);
    color: var(--color-text-primary);
    line-height: var(--leading-hero);
    font-weight: var(--font-weight-semibold);
    letter-spacing: var(--tracking-tightest);
  }
  .date { font-size: var(--text-xl); font-weight: var(--font-weight-medium); }
  .weather, .sun, .sun > span { display: flex; align-items: center; gap: var(--space-2); }
  .weather { font-size: var(--text-lg); }
  .sun { gap: var(--space-5); font-size: var(--text-md); }
  :global(.standby-icon) {
    display: inline-block;
    width: 1em;
    height: 1em;
    background-color: currentColor;
    mask: var(--icon-url) center / contain no-repeat;
  }
</style>
