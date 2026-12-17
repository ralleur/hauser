<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import './art-controls.css';
  import { longpress } from '../../actions/longpress.ts';
  import Icon from '../../components/Icon.svelte';
  import { m } from '../../../paraglide/messages.js';
  import ArtGallery from './ArtGallery.svelte';
  import { artProgress, catalogue, displayedStages, displayedStyles, refreshDesigns, art, artNames as names, nextStyle, stages, type ArtStyle } from './art.svelte.ts';

  let {phone=false}:{phone?:boolean}=$props();
  const available=$derived(displayedStyles());
  const assets=$derived(displayedStages().flatMap(s=>s.asset?[s.asset]:[]));
  const canCreate=$derived(catalogue.provider && catalogue.assets.some(r=>assets.includes(r.assetId)));
  const label=$derived(names[art.drawn]());
  const run=$derived(artProgress());
  const progress=$derived(run.pending && run.total?m.pictures_progress({ready:run.ready,total:run.total}):'');
  const action=$derived(available.length<2?m.art_create():m.art_cycle({style:label,next:names[nextStyle(art.drawn,available)]()}));
  const hint=$derived(progress?action+' · '+m.pictures_pending()+' · '+progress:action);
  // Bind the furniture of the page to the successful reveal, including
  // restored preferences. Leaving the illustrated rooms restores glass.
  $effect(()=>{
    const root=document.documentElement;
    const id=stages.size?art.drawn:'comic';
    root.dataset.artSkin=id;
    return () => { delete root.dataset.artSkin; };
  });

  let offered=$state<ArtStyle[]>([]);
  function openGallery(){
    if(assets.length)void refreshDesigns();
    offered=available.slice();
  }
  let taps=$state(0);
  function cycle(){
    if(available.length<2){openGallery();return;}
    art.failed=false;
    art.chosen=true;
    art.id=nextStyle(art.drawn,available);
    taps++;
  }
</script>

{#if stages.size && (available.length>1 || canCreate)}
  <button type="button" class="art-button pressable" class:standby-btn={!phone} class:room-sheet-more={phone}
    aria-label={hint} title={hint} data-art-style={art.drawn} onclick={cycle}
    aria-haspopup="dialog" use:longpress={{onLongPress:openGallery}}
    onkeydown={e=>{if(e.key==='ArrowDown'){e.preventDefault();openGallery();}}}>
    <Icon name="i-palette-outline" cls="icon icon-md" />
    {#if progress}<span class="work-count" aria-hidden="true">{run.ready}/{run.total}</span>{/if}
    {#if taps || art.failed}
      {#key taps+Number(art.failed)}
        <span class="on-image" aria-live="polite">{art.failed?m.img_style_unavailable():label}</span>
      {/key}
    {/if}
  </button>
  {#if offered.length}
    <ArtGallery {offered} {assets} canCreate={!!canCreate} onclose={()=>offered=[]} />
  {/if}
{/if}

<style>
  .art-button {position:relative}
  .art-button .work-count {position:absolute;bottom:0;right:0;pointer-events:none;white-space:nowrap;line-height:var(--leading-normal);
    border-radius:var(--radius-full);background:var(--color-accent-warm);color:var(--color-text-on-accent);padding-inline:var(--space-1);
    font-size:var(--text-2xs);font-weight:var(--font-weight-semibold);font-variant-numeric:tabular-nums}
  .art-button span.on-image {
    position:absolute;top:calc(100% + var(--space-1));right:0;pointer-events:none;
    color:var(--glass-text);background:var(--glass-face);backdrop-filter:var(--glass-blur);
    box-shadow:var(--pill-edge);border:1px solid var(--pill-border);border-radius:var(--radius-full);
    font-size:var(--text-sm);white-space:nowrap;padding:var(--space-2) var(--space-4);
    animation:caption var(--duration-dusk) var(--ease-out) forwards;
  }
  @keyframes caption {0%,75% {opacity:1} 100% {opacity:0}}
  @media (prefers-reduced-motion:reduce) {.art-button span.on-image {display:none}}
</style>
