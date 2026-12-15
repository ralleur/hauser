<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import type { Scene, Frame } from './model.ts';
  import { loadRenderer, type TileKey } from './render.ts';
  import { glass } from './glass.ts';
  let { scene, frame, onready, children, tile, paused=false }: {
    scene:Scene; frame:Frame|null; tile?:TileKey; paused?:boolean; onready?:(ok:boolean)=>void; children?:Snippet;
  }=$props();
  let host:HTMLDivElement, overlay:HTMLCanvasElement;
  let ready=$state(false);
  let painter=$state.raw<Awaited<ReturnType<typeof loadRenderer>>>();
  let paint=$state.raw<ReturnType<typeof glass>>();
  function report(ok:boolean) { ready=ok; onready?.(ok); }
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
      paint=glass(overlay,current,result.field);
    }).catch(fail);
    return ()=>{ctrl.abort();painter?.dispose();painter=undefined;paint=undefined;ready=false;};
  });
  let suspended=false;
  $effect(()=>{
    if(!painter || !paint)return;
    // Keep the last pixels while the room covers the grid. Reconcile any
    // change before showing the tile again, including its window overlay.
    if(!frame){suspended=true;return;}
    const current=$state.snapshot(frame);
    const renderer=painter, drawGlass=paint;
    const first=suspended||!untrack(()=>ready);
    suspended=false;
    let settling=false;
    function draw() {
      try {
        renderer.draw(current);
        settling=drawGlass(current,0,!first&&!paused);
        if(first)report(true);
        return true;
      } catch {report(false);return false;}
    }
    // Let the state update finish before mixing a live tile. Waiting for the
    // display's next frame here delayed switching after idle on the tablet.
    if(tile&&!first) {
      const pending=setTimeout(draw,0);
      return ()=>clearTimeout(pending);
    }
    if(!draw()||paused)return;
    const weather=current.sky!=='clear'&&scene.windows.some(w=>{
      const s=current.shades[w.id]; return s.type!=='roll'||s.closed!==100;
    });
    if(!weather&&!settling)return;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let raf=0,last=0;
    function tick(now:number) {
      if(now-last>=33) {settling=drawGlass(current,Math.min(.07,(now-last)/1000));last=now;}
      if(weather||settling)raf=requestAnimationFrame(tick);
    }
    function resume() {
      cancelAnimationFrame(raf);
      if(!document.hidden&&!reduced.matches){last=performance.now();raf=requestAnimationFrame(tick);}
    }
    document.addEventListener('visibilitychange',resume);
    reduced.addEventListener('change',resume);
    resume();
    return ()=>{cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',resume);reduced.removeEventListener('change',resume);};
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
