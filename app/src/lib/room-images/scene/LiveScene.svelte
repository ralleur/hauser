<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { roomHeroConfig } from '../../state/room-hero-config.svelte.ts';
  import { followScene, liveFrame, selection, type Selection } from './state.svelte.ts';
  import { ambientState } from '../../state/ambient.svelte.ts';
  import { runtime } from '../../adapter/runtime.svelte.ts';
  import { m } from '../../../paraglide/messages.js';
  import { refreshWeather } from '../../state/weather.svelte.ts';
  import { weatherRefresh } from '../../state/weather.svelte.ts';
  import SceneView from './SceneView.svelte';

  let { roomId, focus, draft, onstyle, phone=false, failedFrame=$bindable(false), visible=$bindable(null) }:{
    onstyle?:()=>void;
    roomId:string;draft?:Record<string,import('../../state/scene-config.ts').SceneMemberState>;focus:{x:number;y:number};phone?:boolean;failedFrame?:boolean;visible?:Selection|null;
  }=$props();
  // A missing file can return without a change to the manifest (HTTP 304).
  let failed=$state.raw<Selection|null>(null);
  $effect(()=>followScene(roomId,roomHeroConfig(roomId)?.assetId,()=>{failed=null;}));
  const active=$derived(selection(roomId));
  const frame=$derived(active?liveFrame(roomId,active.scene,active.bindings,draft):null);
  const ratio=$derived(active?active.scene.width/active.scene.height:1);
  // Share the exact selection that drew the first frame with this stage's hit layer.
  function ready(ok:boolean){
    failedFrame=!ok;
    visible=ok?active:null;
    if(!ok)failed=active;
  }
  $effect(()=>{
    void active;
    return ()=>{visible=null;};
  });
  // The phone may open the room before its scene request finishes.
  $effect(()=>{if(phone&&active)void refreshWeather();});
  $effect(()=>{
    if(!phone||!visible)return;
    const timer=setInterval(()=>{if(!document.hidden)void refreshWeather();},weatherRefresh.intervalMs);
    return ()=>clearInterval(timer);
  });
</script>
{#if active && frame && failed!==active}
  {#key active}
    <div class="scene-stage" class:phone>
      <div class="hero-image-space" style:--hero-focus-x={focus.x} style:--hero-focus-y={focus.y}
        style:width={'max(100cqw, '+100*ratio+'cqh)'} style:height={'max(100cqh, '+100/ratio+'cqw)'}>
        <SceneView scene={active.scene} artMaster={active.scene.master} asset={active.assetId} design={active.design} {frame} paused={ambientState.active} onready={ready} {onstyle}
          onlayout={scene=>{if(active)visible=scene===active.scene?active:{...active,scene};}}/>
      </div>
      {#if visible && (runtime.connectionStatus!=='connected'||Object.values(frame.shades).some(s=>s.type!=='none' && s.closed===null))}
        <small>{m.studio_offline()}</small>
      {/if}
    </div>
  {/key}
{/if}
<style>
  .scene-stage {position:absolute;inset:0;container-type:size;pointer-events:none;overflow:hidden}
  .phone .hero-image-space {
    position:absolute;top:0;left:0;transform:none;
    translate:calc((100cqw - 100%) * var(--hero-focus-x)) calc((100cqh - 100%) * var(--hero-focus-y));
  }
  small {position:absolute;top:var(--space-4);left:var(--space-4);color:var(--glass-text);background:var(--glass-face);padding:var(--space-2);border-radius:var(--radius-full)}
</style>
