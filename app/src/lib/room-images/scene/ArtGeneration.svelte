<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import ArtProgress from './ArtProgress.svelte';
  import { untrack } from 'svelte';
  import { m } from '../../../paraglide/messages.js';
  import { appState } from '../../state/app.svelte.ts';
  import { artAsset, artNames, catalogue, generateDesigns, styles, type ArtStyle } from './art.svelte.ts';

  let { assets=[], expanded=false, scoped=false, showProgress=true, oncreated }:{showProgress?:boolean;assets?:string[]; expanded?:boolean; scoped?:boolean; oncreated?:()=>void}=$props();
  const rooms=$derived(catalogue.assets.filter(row=>(!scoped||assets.includes(row.assetId)) && appState.rooms.some(room=>room.id===row.roomId)));
  let open=$state(untrack(()=>expanded));
  let targets=$state<string[]>(untrack(()=>assets.slice()));
  let chosen=$state<ArtStyle[]>([]);
  let submitting=$state(false), error=$state(false);
  const selected=$derived(rooms.filter(row=>targets.includes(row.assetId)));
  const missing=$derived(styles.filter(id=>id!=='comic' && selected.some(row=>!row.ready.includes(id) && !row.pending.includes(id))));
  const picks=$derived(chosen.filter(id=>missing.includes(id)));
  const count=$derived(selected.reduce((n,row)=>n+picks.filter(id=>!row.ready.includes(id) && !row.pending.includes(id)).length,0));
  const provider=$derived(catalogue.provider==='chatgpt'?'ChatGPT':'OpenAI');
  async function submit(){
    if(submitting || !count)return;
    submitting=true;error=false;
    try {
      await generateDesigns(selected,picks);
      chosen=[];open=false;oncreated?.();
    } catch {error=true;}
    finally {submitting=false;}
  }
</script>

{#if showProgress}<ArtProgress />{/if}
{#if error || rooms.some(row=>row.failed.length)}<p role="alert">{m.art_error()}</p>{/if}
{#if catalogue.provider && rooms.some(row=>row.ready.length+row.pending.length<styles.length-1)}
  {#if !open}
    <button class="entry" type="button" onclick={()=>{open=true;targets=assets.slice();}}>{m.art_create()}</button>
  {:else}
    <fieldset disabled={submitting} class:scoped>
      {#if !scoped}<legend>{m.art_create()}</legend>{/if}
      {#if !scoped || rooms.length>1}
      <div class="rooms">
        {#each rooms as row (row.assetId)}
          <label><input type="checkbox" bind:group={targets} value={row.assetId} />
            {appState.rooms.find(room=>room.id===row.roomId)?.name}</label>
        {/each}
      </div>
      {/if}
      <div class="options">
        {#each missing as id (id)}
          <label><img alt="" src={artAsset('art-preview'+id+'.png')} />
            <span><input type="checkbox" bind:group={chosen} value={id} /> {artNames[id]()}</span></label>
        {/each}
      </div>
      {#if count}<p>{m.art_consent({provider,count})}</p>{/if}
      <button class="confirm" type="button" disabled={!count} onclick={submit}>{m.art_create()} · {count}</button>
      {#if !expanded}<button class="entry" type="button" onclick={()=>open=false}>{m.rimg_way_back()}</button>{/if}
    </fieldset>
  {/if}
{/if}

<style>
  fieldset {border:0;padding:0;min-width:0;margin:var(--space-3) 0}
  .scoped .options {grid-template-columns:repeat(auto-fit,minmax(min(100%,calc(var(--space-8) * 2)),1fr))}
  .scoped .options label {gap:var(--space-1);padding:var(--space-1);border:1px solid transparent;border-radius:var(--radius-lg)}
  .scoped .options label:has(input:checked) {border-color:var(--color-accent-warm);background:var(--color-surface-2)}
  .scoped img {border-radius:var(--radius-md)}
  .scoped .options span {font-size:var(--text-xs)}
  legend {font-weight:var(--font-weight-semibold)}
  p {color:var(--color-text-secondary);font-size:var(--text-sm);line-height:var(--leading-relaxed);margin:var(--space-2) 0}
  .rooms {display:flex;flex-wrap:wrap;column-gap:var(--space-3)}
  label,span {display:flex;gap:var(--space-1);align-items:center;cursor:pointer;font-size:var(--text-sm);overflow-wrap:anywhere}
  .rooms label {min-height:var(--touch-min)}
  .options {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,calc(var(--space-8) * 3)),1fr));gap:var(--space-2)}
  .options label {flex-direction:column;align-items:flex-start}
  img {width:100%;aspect-ratio:1.75;object-fit:cover;border-radius:var(--radius-md)}
  input {accent-color:var(--color-accent-warm)}
  button {min-height:var(--touch-min);width:100%;border:0;cursor:pointer;border-radius:var(--radius-full);font:inherit;margin-top:var(--space-2)}
  .entry {background:var(--color-surface-2);color:inherit}
  .confirm {background:var(--color-accent-warm);color:var(--color-text-on-accent);font-weight:var(--font-weight-semibold)}
  .confirm:disabled {opacity:.5}
</style>
