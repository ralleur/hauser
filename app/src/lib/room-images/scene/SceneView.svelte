<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import type { Scene, Frame } from './model.ts';
  import { loadRenderer, type TileKey } from './render.ts';
  import { glass } from './glass.ts';
  import { settingsValues } from '../../state/settings.svelte.ts';
  import { art, artPlayer, printedScene, readyStyles, type ArtStyle } from './art.svelte.ts';
  let { scene, frame, onready, onlayout, children, tile, artMaster, asset, design, previewStyle, onstyle, paused=false }: {
    asset?:string; design?:ArtStyle; previewStyle?:ArtStyle; onstyle?:(ok:boolean)=>void;
    artMaster?:string; onlayout?:(scene:Scene)=>void;
    scene:Scene; frame:Frame|null; tile?:TileKey; paused?:boolean; onready?:(ok:boolean)=>void; children?:Snippet;
  }=$props();
  let host:HTMLDivElement, overlay:HTMLCanvasElement;
  let ready=$state(false);
  let painter=$state.raw<Awaited<ReturnType<typeof loadRenderer>>>();
  let paint=$state.raw<ReturnType<typeof glass>>();
  function report(ok:boolean) {
    ready=ok;
    onready?.(ok);
    if(ok && painter && painter.scene!==scene)onlayout?.(painter.scene);
  }
  $effect(()=>{
    const current=scene;
    const ctrl=new AbortController();
    const fail=()=>{
      if(ctrl.signal.aborted)return;
      ctrl.abort(); painter?.dispose(); painter=undefined; paint=undefined; report(false);
    };
    void loadRenderer(host,current,ctrl.signal,fail,tile).then(result=>{
      if(ctrl.signal.aborted){result.dispose();return;}
      painter=result;
      const restored=(host.firstElementChild as HTMLElement).dataset.art as ArtStyle|undefined;
      paint=glass(overlay,result.scene,result.field,restored);
    }).catch(fail);
    return ()=>{ctrl.abort();painter?.dispose();painter=undefined;paint=undefined;ready=false;};
  });
  let suspended=false;
  let player=$state.raw<ReturnType<typeof artPlayer>>();
  const showing=$derived(Boolean(frame));
  $effect(()=>{
    if(artMaster && painter && paint && ready && showing){
      const renderer=painter, windows=paint, original=renderer.scene;
      const active=artPlayer(host,artMaster,!!tile,renderer.original,({image,mask,lamps,guard,layout,blinds},duration,id)=>{
        const shown=printedScene(original,layout);
        const stroke=windows.restyle(id,shown,duration?mask:undefined,guard,blinds,lamps);
        renderer.replace(image,mask,duration,id,stroke,windows.foreground,shown);
        onlayout?.(shown);
      },asset,!!untrack(()=>previewStyle));
      player=active;
      return ()=>{active.dispose();player=undefined;};
    }
  });
  $effect(()=>{
    if(!player)return;
    const requested=previewStyle??(!art.chosen && design && art.loop.includes(design)?design:art.id);
    const target=readyStyles(artMaster!,asset).includes(requested)?requested:'comic';
    let live=true;
    void untrack(()=>player!.select(target)).then(ok=>{if(live)onstyle?.(!!ok && target===requested);});
    return ()=>{live=false;};
  });
  $effect(()=>{
    if(!painter || !paint)return;
    // Keep the last pixels while the room covers the grid. Reconcile any
    // change before showing the tile again, including its window overlay.
    if(!frame){suspended=true;return;}
    const current=$state.snapshot(frame);
    // Scale only the private render frame. The simulated and real dimmers keep their values.
    const scale=settingsValues.roomLightScale/100;
    if(scale!==1)for(const lamp of Object.values(current.lights))lamp.level*=scale;
    const renderer=painter, windows=paint, drawGlass=windows.draw;
    const first=suspended||!untrack(()=>ready);
    suspended=false;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const motion=(!paused||!!tile)&&!reduced.matches&&!document.hidden;
    let settling=false;
    function draw() {
      try {
        renderer.draw(current,windows.change(current,!first&&motion));
        settling=drawGlass(current,0,!first&&motion);
        if(first)report(true);
        return true;
      } catch {report(false);return false;}
    }
    const weather=!paused && (current.wholeImagePrecipitation || current.sky!=='clear' && scene.windows.some(w=>{
      const s=current.shades[w.id]; return s.type!=='roll'||s.closed!==100;
    }));
    let raf=0,last=0;
    function tick(now:number) {
      if(settling||now-last>=33) {settling=drawGlass(current,Math.min(.07,(now-last)/1000));last=now;}
      if(weather||settling)raf=requestAnimationFrame(tick);
    }
    function resume() {
      cancelAnimationFrame(raf);
      if(!document.hidden&&!reduced.matches){last=performance.now();raf=requestAnimationFrame(tick);}
      else {windows.change(current,false);drawGlass(current,0,false);}
    }
    function start(){
      if(!draw()||(!weather&&!settling))return;
      document.addEventListener('visibilitychange',resume);
      reduced.addEventListener('change',resume);
      if(motion)resume();
    }
    // A tile should still yield to the optimistic device update.
    const pending=tile&&!first?setTimeout(start,0):undefined;
    if(pending===undefined)start();
    return ()=>{
      clearTimeout(pending);cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange',resume);
      reduced.removeEventListener('change',resume);
    };
  });
</script>
<div class="scene" class:ready>
  <div bind:this={host}></div>
  <canvas bind:this={overlay} aria-hidden="true"></canvas>
  {#if ready}{@render children?.()}{/if}
</div>
<style>
  .scene,.scene > div,.scene :global(canvas) {position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
  .scene:not(.ready) {visibility:hidden}
</style>
