<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { liveFrame, type Selection } from './state.svelte.ts';
  import { tileSize } from './render.ts';
  import SceneView from './SceneView.svelte';
  let { room, active, focus, failed, suspended, onlayout }:{
    room:string;active:Selection;focus:{x:number;y:number};failed:()=>void;suspended:boolean;onlayout:(scene:Selection['scene'])=>void;
  }=$props();
  const tile=$derived(active.revision ? {room,revision:active.revision} : undefined);
  const small=$derived.by(()=>{
    const {scene,tiles}=active;
    // Older sets can point the tile at the original master. Validate its
    // actual dimensions and let the renderer reduce it to tile size.
    const scale=tiles![scene.master]===scene.master?1:Math.min(1,tileSize/Math.max(scene.width,scene.height));
    return {...scene,width:Math.round(scene.width*scale),height:Math.round(scene.height*scale),
      geometry:scene.geometry && {...scene.geometry,master:tiles![scene.master]},
      master:tiles![scene.master],lights:scene.lights.map(l=>({...l,pass:tiles![l.pass]??l.pass}))};
  });
  const frame=$derived(suspended ? null : liveFrame(room,active.scene,active.bindings));
</script>
<span class="phone-room-hero-layer is-front scene-tile" aria-hidden="true">
  <span class="hero-image-space" style:--hero-focus-x={focus.x} style:--hero-focus-y={focus.y}
    style:width={'max(100cqw, '+100*small.width/small.height+'cqh)'}
    style:height={'max(100cqh, '+100*small.height/small.width+'cqw)'}>
    <SceneView scene={small} artMaster={active.scene.master} asset={active.assetId} design={active.design} {frame} paused {tile} {onlayout} onready={ok=>{if(!ok)failed();}}/>
  </span>
</span>
<style>
  .scene-tile {container-type:size}
  /* Phone tiles mount before the panel's hero stylesheet is available. */
  .hero-image-space {
    position:absolute;top:0;left:0;transform:none;
    translate:calc((100cqw - 100%) * var(--hero-focus-x)) calc((100cqh - 100%) * var(--hero-focus-y));
  }
</style>
