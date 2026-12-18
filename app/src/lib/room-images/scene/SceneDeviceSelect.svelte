<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { m } from '../../../paraglide/messages.js';
  import type { Candidate } from './link.ts';

  let { devices, entityId, onlink }: {
    devices:Candidate[]; entityId:string; onlink:(id:string)=>void;
  }=$props();
  const selected = $derived(devices.find(device => device.id === entityId));
</script>

<label class="room-field" class:assigned={!!selected}>
  <svg aria-hidden="true" viewBox="0 0 24 24">
    <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19"/>
  </svg>
  <span aria-hidden="true">
    {selected?.name ?? m.rem_person_ha_none()}
    {#if selected}<small>{selected.id}</small>{/if}
  </span>
  <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m7 9 5-5 5 5M7 15l5 5 5-5"/></svg>
  <select aria-label={m.dev_device()} value={entityId} onchange={e=>onlink(e.currentTarget.value)}>
    <option value="">{m.rem_person_ha_none()}</option>
    {#each devices as d}
      <option value={d.id}>{d.name} · {d.members.length?m.room_devices()+' × '+d.members.length+' · ':''}{d.id}</option>
    {/each}
  </select>
</label>

<style>
  svg {flex:none;width:var(--text-md);fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
  .assigned svg:first-child {color:var(--color-accent-warm)}
  span {flex:auto;min-width:0;font-size:var(--text-base)}
  small {display:block;color:var(--color-text-secondary);font:var(--text-xs)/var(--leading-snug) var(--font-family);text-align:start}
  @media (forced-colors:active) {
    .room-field svg,.room-field span {display:none}
    .room-field.room-field select {opacity:1}
  }
</style>
