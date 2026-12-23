<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import { m } from '../../../paraglide/messages.js';
  import type { Point } from '../object-shapes.ts';
  import { assetURL } from './assets.ts';
  import { indirect, stripPath, type Scene, type Lamp } from './model.ts';
  import { clamp, lightProfile } from './mounting.ts';

  // An explicit marker (including null) edits one point without changing the scene.
  let { scene, local=false, selected=$bindable(0), marker, devices, onadd, onmove, onready }: {
    scene:Scene; local?:boolean; selected?:number; marker?:Point|null;
    devices?:Snippet<[(lamp:Lamp)=>string]>;
    onadd:(p:Point)=>void; onmove:(p:Point,handle:number)=>void; onready?:(ok:boolean)=>void;
  }=$props();

  const ratio=$derived(scene.width/scene.height);
  let stage=$state<HTMLDivElement>();
  let stageWidth=$state(0);
  let drag:{id:number;handle:number;offset:Point}|null=null;
  // Keep the tap coordinates fixed while separating adjacent number badges.
  function badgeSide(lamp:Lamp) {
    if(!stage || !stageWidth)return '';
    const min=parseFloat(getComputedStyle(stage).getPropertyValue('--touch-min'));
    const neighbor=scene.lights.find(l=>l.id!==lamp.id &&
      Math.hypot(l.x-lamp.x,(l.y-lamp.y)/ratio)*stageWidth<min);
    if(!neighbor)return '';
    return lamp.x<neighbor.x || lamp.x===neighbor.x && lamp.id<neighbor.id ? 'left' : 'right';
  }
  function point(e:MouseEvent) {
    const rect=stage!.getBoundingClientRect();
    return {x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height};
  }
  function add(e:MouseEvent) {
    onadd(e.detail?point(e):{x:.5,y:.5});
    if(!e.detail && marker!==undefined) {
      void tick().then(()=>stage?.querySelector<HTMLButtonElement>('.marker')?.focus());
    }
  }
  function grab(e:PointerEvent & {currentTarget:HTMLButtonElement},node:Point,i:number,handle=0) {
    if(e.button!==0 || !e.isPrimary)return;
    selected=i;
    const p=point(e);
    drag={id:e.pointerId,handle,offset:{x:node.x-p.x,y:node.y-p.y}};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e:PointerEvent) {
    if(!drag || drag.id!==e.pointerId)return;
    const p=point(e);
    onmove({x:clamp(p.x+drag.offset.x),y:clamp(p.y+drag.offset.y)},drag.handle);
  }
  function release(e:PointerEvent) {
    if(drag?.id===e.pointerId)drag=null;
  }
  function nudge(e:KeyboardEvent,p:Point) {
    const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
    const dy=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');
    if(!dx && !dy)return;
    e.preventDefault();
    onmove({x:clamp(p.x+dx*.01),y:clamp(p.y+dy*.01)},0);
  }
</script>

{#snippet pin(p:Point,i:number,side:string,raised:boolean)}
  {#if marker}
    <span class="point" aria-hidden="true" style:left={p.x*100+'%'} style:top={p.y*100+'%'}></span>
  {/if}
  <button class="marker" data-side={side} class:raised class:above={raised && p.y>.75}
    aria-pressed={selected===i} type="button"
    style:left={marker?'clamp(var(--half), '+p.x*100+'%, 100% - var(--half))':p.x*100+'%'}
    style:top={marker?'clamp(var(--half), '+p.y*100+'%, 100% - var(--half))':p.y*100+'%'}
    aria-label={marker!==undefined?m.rimg_objects_point({count:i+1}):undefined}
    onpointerdown={e=>grab(e,p,i)} onkeydown={marker!==undefined?e=>nudge(e,p):undefined}
    onclick={()=>selected=i}>{marker?'':i+1}</button>
{/snippet}

<div class="workspace" class:single={marker!==undefined} bind:this={stage} bind:clientWidth={stageWidth}
  role="application" aria-label={m.scene_correct()} style:aspect-ratio={ratio} style:--ratio={ratio} class:assigning={!!devices}
  onpointermove={move} onpointerup={release} onpointercancel={release}>
  <img alt={m.room_background_preview()} src={assetURL(scene.master)} draggable="false"
    onload={()=>onready?.(true)} onerror={()=>onready?.(false)} />
  {#if devices}
    {@render devices(badgeSide)}
  {:else}
    <button type="button" class="tap" aria-label={marker?m.scene_mark_lamps():m.scene_tap()}
      disabled={marker===undefined && scene.lights.length>=10}
      tabindex={marker?-1:0} onclick={add}></button>
    {#if marker!==undefined}
      {#if marker}{@render pin(marker,0,'',false)}{/if}
    {:else}
      {#each scene.lights as l,i (l.id)}
        {@const path=stripPath(l)}
        {#if path && !local}
          <svg class="opening" aria-hidden="true" viewBox="0 0 1 1" preserveAspectRatio="none">
            <polyline points={path.map(p=>p.x+','+p.y).join(' ')} vector-effect="non-scaling-stroke" />
          </svg>
          {#each path as node,j}
            <button type="button" class="marker raised" class:above={node.y>.75}
              aria-pressed={selected===i} aria-label={m.demo_device_ledfridge()+' '+(i+1)+' · '+(j+1)}
              style:left={Math.max(4,Math.min(96,node.x*100))+'%'} style:top={node.y*100+'%'}
              onpointerdown={e=>grab(e,node,i,j)}
              onclick={()=>selected=i}>{i+1}·{j+1}</button>
          {/each}
        {:else if !indirect(l)}
          {@const outline=l.anchor ? l.glow??lightProfile(l,ratio) : undefined}
          {#if outline}
            <svg class="opening" aria-hidden="true" viewBox="0 0 1 1" preserveAspectRatio="none">
              <ellipse transform={`translate(${l.x} ${l.y}) matrix(1 ${outline[2]} 0 1 0 0)`} rx={outline[0]} ry={outline[1]} vector-effect="non-scaling-stroke" />
            </svg>
          {/if}
          {@render pin(l,i,badgeSide(l),!!outline)}
        {/if}
      {/each}
    {/if}
  {/if}
</div>

<style>
  button.marker {padding:var(--space-2);min-height:var(--touch-min);max-width:100%;cursor:pointer;font:inherit}
  .workspace {position:relative;width:min(100%,74dvh);margin:auto;overflow:hidden;border-radius:var(--radius-xl)}
  /* Leave room for the unassigned-point notice above the preview controls. */
  .workspace.assigning {max-width:calc((46dvh - var(--touch-min)) * var(--ratio))}
  img {width:100%;display:block;pointer-events:none}
  .opening {position:absolute;inset:0;width:100%;height:100%;pointer-events:none;fill:none;stroke:var(--color-accent-warm);stroke-width:calc(var(--space-1) / 2)}
  button.marker.raised:not(.tap) {translate:-50% var(--space-2)}
  button.marker.above:not(.tap) {translate:-50% calc(-100% - var(--space-2))}
  .tap {position:absolute;inset:0;width:100%;height:100%;background:transparent;cursor:crosshair}
  .workspace :global(button.marker) {position:absolute;translate:-50% -50%;touch-action:none;min-width:var(--touch-min);border-radius:var(--radius-full)}
  .workspace:not(.single) :global(button.marker) {background:var(--glass-face,var(--glass-fill));color:var(--glass-text);border:1px solid var(--glass-border);backdrop-filter:var(--glass-blur)}
  .workspace:not(.single) :global(button.marker[aria-pressed=true]) {background:var(--color-accent-warm);color:var(--color-text-on-accent)}
  .workspace :global(button.marker[data-side=left]) {transform:translateX(-50%)}
  .workspace :global(button.marker[data-side=right]) {transform:translateX(50%)}
  .single .tap:focus-visible,.single .marker:focus-visible {outline:calc(var(--space-1) / 2) solid var(--color-text-primary);outline-offset:calc(-1 * var(--space-1))}
  .single .marker {--half:calc(var(--touch-min) / 2);cursor:grab;background:transparent;border:0}
  .point {position:absolute;translate:-50% -50%;width:var(--space-5);aspect-ratio:1;border-radius:var(--radius-full);border:var(--space-1) solid var(--color-accent-warm);box-shadow:0 0 0 calc(var(--space-1) / 2) var(--color-surface-0);pointer-events:none}
  .single .marker:active {cursor:grabbing}
</style>
