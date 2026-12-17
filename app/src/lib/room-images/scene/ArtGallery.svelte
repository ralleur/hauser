<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { bodyPortal } from '../../actions/body-portal.ts';
  import Icon from '../../components/Icon.svelte';
  import { m } from '../../../paraglide/messages.js';
  import { assetURL } from './render.ts';
  import ArtProgress from './ArtProgress.svelte';
  import ArtGeneration from './ArtGeneration.svelte';
  import { art, artNames as names, artAsset, catalogue, designURL, saveLoop, type ArtStyle } from './art.svelte.ts';

  let { offered, assets, canCreate, scoped=false, master, heading=m.art_gallery(), onclose }:{
    offered:ArtStyle[];assets:string[];canCreate:boolean;scoped?:boolean;master?:string;heading?:string;onclose:()=>void;
  }=$props();
  let gallery:HTMLDialogElement;
  let draft=$state<ArtStyle[]>(untrack(()=>{
    const enabled=offered.filter(id=>art.loop.includes(id));
    return enabled.length?enabled:['comic'];
  }));
  onMount(()=>gallery.showModal());
  function toggle(id:ArtStyle){
    if(!draft.includes(id))draft.push(id);
    else if(draft.length>1)draft=draft.filter(style=>style!==id);
  }
  function preview(node:HTMLImageElement,id:ArtStyle) {
    const controller=new AbortController();
    let url:string|undefined;
    const example=master && id==='comic' ? assetURL(master) : artAsset('art-preview'+id+'.png');
    const urlForStyle=master && id!=='comic'
      ?catalogue.assets.some(r=>r.assetId===assets[0] && r.ready.includes(id))?designURL(assets[0],id,true):artAsset('art-'+id+'-'+master+'-tile.webp')
      :example;
    void fetch(urlForStyle,{signal:controller.signal})
      .then(response=>response.ok?response.blob():undefined)
      .then(blob=>{
        if(blob&&!controller.signal.aborted)node.src=url=URL.createObjectURL(blob);
      }).catch(()=>{ /* The labelled toggle remains available offline. */ });
    return {destroy(){controller.abort();if(url)URL.revokeObjectURL(url);}};
  }
</script>

  <dialog class="art-gallery" use:bodyPortal bind:this={gallery} aria-label={heading}
    onclose={onclose} onkeydown={e=>e.stopPropagation()}
    onclick={e=>{if(e.target===gallery)gallery?.close();}}>
    {#if draft.length}
      <div class="gallery-body" class:scoped>
        <header>
          <h2>{heading}</h2>
          <button type="button" class="dismiss" aria-label={m.common_close()} onclick={()=>gallery?.close()}>
            <Icon name="i-close" cls="icon icon-md" />
          </button>
        </header>
        <ArtProgress asset={scoped && assets.length===1?assets[0]:undefined} />
        {#if offered.length>1}
        <p aria-live="polite">{draft.length===1?m.art_minimum():m.art_gallery_hint()}</p>
        <div class="prints">
          {#each offered as id (id)}
            {@const selected=draft.includes(id)}
            <button type="button" class="print" aria-pressed={selected} data-print={id}
              disabled={draft.length===1 && selected} onclick={()=>toggle(id)}>
              <span class="picture">
                <img use:preview={id} alt="" />
                <span class="mark">{#if selected}<Icon name="i-check" cls="icon icon-sm" />{/if}</span>
              </span>
              <span>{names[id]()}</span>
            </button>
          {/each}
        </div>
        {/if}
        {#if canCreate}<ArtGeneration {assets} {scoped} showProgress={false} expanded={offered.length<2} oncreated={scoped?()=>gallery?.close():undefined} />{/if}
        {#if offered.length>1 || !scoped}
        <button type="button" class="done" onclick={()=>{if(offered.length>1)saveLoop(draft,offered);gallery?.close();}}>
          {m.standby_edit_done()}
        </button>
        {/if}
      </div>
    {/if}
  </dialog>

<style>
  .art-gallery {
    --selection:var(--art-key,var(--color-accent-warm));
    width:min(calc(100vw - var(--space-6)),calc(var(--space-8) * 9));
    max-height:calc(100dvh - var(--space-6));padding:0;margin:auto;overscroll-behavior:contain;
    border:1px solid var(--overlay-border);border-radius:var(--radius-2xl);color:var(--color-text-primary);
    background:var(--color-surface-1);box-shadow:var(--elevation-overlay-shadow);text-align:left;
  }
  .art-gallery:has(.scoped) {width:min(calc(100vw - var(--space-6)),calc(var(--space-8) * 11))}
  .art-gallery::backdrop {background:var(--overlay-scrim);backdrop-filter:blur(var(--space-2))}
  .gallery-body {padding:var(--space-4);font-size:var(--text-sm);white-space:normal;line-height:1.3}
  header {display:flex;align-items:center;justify-content:space-between}
  h2 {margin:0;font-size:var(--text-lg);font-weight:var(--font-weight-semibold)}
  p {margin:var(--space-1) 0 var(--space-4);font-size:var(--text-xs);color:var(--color-text-secondary)}
  .art-gallery button {background:none;border:0;padding:0;color:inherit;font:inherit;cursor:pointer}
  .art-gallery .dismiss {display:grid;place-items:center;min-width:var(--touch-min);min-height:var(--touch-min)}
  .prints {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--space-3) var(--space-2)}
  .art-gallery .print {display:grid;align-content:start;gap:var(--space-1);font-size:var(--text-xs);overflow-wrap:anywhere}
  .art-gallery .print:disabled {cursor:default;opacity:1}
  .picture {position:relative;display:block;aspect-ratio:1.65;overflow:hidden;border-radius:var(--radius-lg);background:var(--color-surface-3)}
  .picture img {display:block;width:100%;height:100%;object-fit:cover}
  .mark {position:absolute;top:var(--space-2);right:var(--space-2);display:grid;place-items:center;
    width:var(--space-5);height:var(--space-5);background:var(--overlay-scrim);border-radius:var(--radius-full);
    border:1px solid var(--glass-text);color:var(--color-text-on-accent)}
  [aria-pressed="true"] .mark {background:var(--selection);border-color:var(--selection)}
  [aria-pressed="false"] img {opacity:.55}
  .art-gallery .done {display:block;margin:var(--space-4) auto 0;min-height:var(--touch-min);
    width:100%;font-weight:var(--font-weight-semibold);color:var(--color-text-on-accent);
    background:var(--selection);border-radius:var(--radius-full)}
  @media (max-width:480px) {
    .gallery-body {padding:var(--space-3)}
    .art-gallery .print {font-size:var(--text-2xs)}
    .picture {aspect-ratio:1.25}
    .mark {top:var(--space-1);right:var(--space-1);width:var(--icon-md);height:var(--icon-md)}
  }
</style>
