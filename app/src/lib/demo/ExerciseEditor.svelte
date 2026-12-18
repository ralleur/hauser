<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import type { Point } from '../room-images/object-shapes.ts';
  import type { Candidate } from '../room-images/scene/link.ts';
  import type { Scene } from '../room-images/scene/model.ts';
  import ScenePhoto from '../room-images/scene/ScenePhoto.svelte';
  import SceneDeviceSelect from '../room-images/scene/SceneDeviceSelect.svelte';

  let { scene, mode, marker, onmark, devices, entityId, onlink, onready }: {
    scene:Scene; mode:'mark'|'link'; marker:Point|null; onmark:(p:Point)=>void;
    devices:Candidate[]; entityId:string; onlink:(id:string)=>void;
    onready?:(ok:boolean)=>void;
  }=$props();
</script>

<ScenePhoto {scene} {marker} onadd={onmark} onmove={onmark} {onready} />
{#if mode==='link'}
  <div class="picker">
    <SceneDeviceSelect devices={devices.filter(d=>!d.cover)} {entityId} {onlink} />
  </div>
{/if}

<style>
  .picker {display:grid;grid-template-columns:minmax(0,1fr)}
</style>
