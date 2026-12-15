<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { m } from '../../paraglide/messages.js';
  import type { SharedLight } from '../api/types.ts';
  import { connectLimitedLights, pairBrowser } from '../adapter/limited-lights.ts';
  import { clock } from '../state/clock.svelte.ts';
  import { standbyDisplay } from '../state/ambient.svelte.ts';

  let { lights }: { lights: SharedLight[] | null } = $props();
  let code = $state('');
  let busy = $state(false);
  let failed = $state(false);
  let connected = $state<boolean | null>(null);
  let standby = $state(standbyDisplay.shared);
  let states = $state<Record<string, string>>({});
  let pending = $state<Record<string, string>>({});
  let connection: Awaited<ReturnType<typeof connectLimitedLights>> | undefined;

  onMount(() => {
    if (!lights?.length) return;
    let disposed = false;
    void connectLimitedLights(lights, next => { states = next; }, ready => {
      connected = ready;
      if (!ready && !disposed) window.dispatchEvent(new Event('hauser:gateway-disconnected'));
    })
      .then(client => { if (disposed) client.close(); else connection = client; })
      .catch(() => { connected = false; });
    return () => { disposed = true; connection?.close(); };
  });

  function background() {
    if (document.hidden && lights) standby = true;
  }

  async function pair(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    if (await pairBrowser(code.trim().toUpperCase())) location.reload();
    else { failed = true; busy = false; }
  }

  async function toggle(id: string) {
    if (!connection || !connected || pending[id] || standby || document.hidden || !navigator.onLine) return;
    const on = states[id] === 'off';
    failed = false;
    pending[id] = on ? 'on' : 'off';
    try { await connection.switchLight(id, on); }
    catch { failed = true; }
    finally { delete pending[id]; }
  }
</script>

<svelte:document onvisibilitychange={background} />
<main>
  {#if lights && standby}
    <button class="clock" type="button" onclick={() => standby = false}>
      {clock.time}
      {#if standbyDisplay.date}<small>{clock.date}</small>{/if}
    </button>
  {:else}
  <div class="display">
    <h1>Hauser</h1>
    {#if lights === null}
      <p>{m.panel_access_enter()}</p>
      <form onsubmit={pair}>
        <label>{m.panel_access_code()}
          <input bind:value={code} maxlength="8" autocapitalize="characters" autocomplete="one-time-code" />
        </label>
        <button type="submit" disabled={busy || code.trim().length !== 8}>{m.sys_app_pairing_done()}</button>
      </form>
    {:else}
      {#each connected ? lights : [] as light (light.entityId)}
        {@const state = pending[light.entityId] ?? states[light.entityId]}
        <button type="button" class="light" disabled={!connected || !light.control || !!pending[light.entityId] || !['on', 'off'].includes(state)}
          aria-pressed={state === 'on'} onclick={() => void toggle(light.entityId)}>
          <span><small>{light.roomName}</small>{light.name}</span>
          <span>{state === 'on' ? m.dev_on() : state === 'off' ? m.dev_off() : m.media_unavailable()}
            {#if !light.control}<small>{m.panel_access_read()}</small>{/if}
          </span>
        </button>
      {/each}
      {#if connected === false || !lights.length}
        <p role="status">{m.phone_lights_unavailable()}</p>
        <button type="button" onclick={() => location.reload()}>{m.shell_retry()}</button>
      {/if}
      <button type="button" onclick={() => standby = true}>{m.sys_standby()}</button>
    {/if}
    {#if failed}<p role="alert">{lights ? m.panel_access_error() : m.sys_app_pairing_error()}</p>{/if}
  </div>
  {/if}
</main>

<style>
  main { display: grid; place-items: center; min-height: 100dvh; padding: var(--space-5); }
  .display, form, label { display: grid; gap: var(--space-3); }
  .display { width: min(100%, 32rem); }
  h1 { font-size: var(--text-2xl); }
  button, input {
    color: var(--color-text-primary); font: inherit; min-height: var(--touch-preferred);
    background: var(--glass-face); backdrop-filter: var(--glass-blur);
    border: 1px solid var(--glass-border); border-radius: var(--radius-xl);
    padding: var(--space-4); box-shadow: var(--elevation-overlay-shadow);
  }
  button:enabled { cursor: pointer; }
  button:enabled:active { background: var(--color-surface-3); }
  button.clock {
    position: fixed; inset: 0; border: 0; box-shadow: none; background: var(--color-surface-0);
    font-size: min(calc(var(--text-4xl) * 2), 20vmin); font-variant-numeric: tabular-nums;
    font-weight: var(--font-weight-semibold); letter-spacing: var(--tracking-tightest);
  }
  .clock small { font-size: var(--text-xl); }
  input { text-transform: uppercase; letter-spacing: var(--tracking-caps); }
  .light { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); text-align: left; }
  .light[aria-pressed=true] { border-color: var(--color-accent-warm); }
  .light span:last-child { text-align: right; }
  small { display: block; color: var(--color-text-secondary); }
  [role=alert] { color: var(--color-error); }
</style>
