<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { m } from '../../../paraglide/messages.js';
  import { settingsValues, setRoomLightScale } from '../../state/settings.svelte.ts';
</script>

<div class="room-light-scale">
  <label>
    <span>{m.scene_light_scale()} <strong>{settingsValues.roomLightScale} %</strong></span>
    <input type="range" min="0" max="200" step="5" value={settingsValues.roomLightScale}
      aria-label={m.scene_light_scale()} aria-valuetext={settingsValues.roomLightScale+' %'}
      oninput={event=>setRoomLightScale(event.currentTarget.valueAsNumber)} />
  </label>
  <button type="button" class="text-btn" disabled={settingsValues.roomLightScale===100}
    onclick={()=>setRoomLightScale(100)}>{m.sys_reset()}</button>
  <small>{m.scene_light_scale_hint()}</small>
</div>

<style>
  .room-light-scale {
    display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;
    column-gap:var(--space-3);padding-block:var(--space-3);
  }
  label {display:grid;min-width:0;gap:var(--space-1)}
  span {display:flex;justify-content:space-between;gap:var(--space-2);align-items:baseline}
  strong {white-space:nowrap;font-variant-numeric:tabular-nums}
  input {width:100%;margin:0;min-width:0;min-height:var(--touch-min)}
  small {grid-column:1 / -1;color:var(--color-text-secondary);font-size:var(--text-sm)}
</style>
