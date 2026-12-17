<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import '../../../styles/room-images.css';
  import { onMount, onDestroy, tick, untrack } from 'svelte';
  import { m } from '../../../paraglide/messages.js';
  import { appState } from '../../state/app.svelte.ts';
  import { editMode, noteBlockedConfigAttempt } from '../../state/edit-mode.svelte.ts';
  import { roomHeroConfig } from '../../state/room-hero-config.svelte.ts';
  import { roomImageAssetUrl } from '../../components/room-hero-assets.ts';
  import { IS_DEMO } from '../../demo/recording-mode.ts';
  import { activate, canPreviewRoom, devicesIn, publishScene, selection } from './state.svelte.ts';
  import { bake, LocalPreview } from './client.ts';
  import { needsLighting } from './model.ts';
  import { bindingIssues } from './link.ts';
  import { inspectImage, lightingDraft, type Prepared } from './prepare.ts';
  import ArtGeneration from './ArtGeneration.svelte';
  import { catalogue, refreshDesigns, readyStyles, loadDesigns, art, artAsset, artNames, designURL, styles, useRoomDefault, type ArtStyle } from './art.svelte.ts';
  import { upgrade, exploreDesigns } from './upgrade.svelte.ts';
  import SceneSetup from './SceneSetup.svelte';
  import Icon from '../../components/Icon.svelte';

  // This component outlives navigation while minimized. Only confirmed
  // room revisions survive closing the assistant or reloading the app.
  class Room {
    readonly id:string;
    readonly name:string;
    asset=$state<string>();
    selected=$state(false);
    status=$state<'new'|'missing'|'review'|'active'|'ready'|'failed'|'done'>('new');
    reviewed=false;
    draft?:Prepared;
    commit?: (signal:AbortSignal)=>Promise<void>|void;
    constructor(id:string,name:string){
      this.id=id;this.name=name;
      this.asset=roomHeroConfig(id)?.assetId;
      this.status=!this.asset && !(IS_DEMO&&canPreviewRoom(id))?'missing':
        !needsLighting(selection(id)?.scene)?'active':'new';
      this.selected=this.status==='new';
    }
    release(){
      this.draft?.local?.files.release();
      this.draft=undefined;
      this.reviewed=false;
      this.commit=undefined;
    }
  }
  const rooms=untrack(()=>appState.rooms.map(r=>new Room(r.id,r.name)));
  let current=$state<Room>();
  let add=$state<Room>();
  let phase=$state<'select'|'preview'|'prepare'|'review'|'activate'|'done'>('select');
  let style=$state<ArtStyle>('comic');
  let checkedStyle:ArtStyle='comic';
  let working=$state(''),completed=$state(0),total=$state(0);
  let busy=$state(false),changing=$state(false);
  let task=new AbortController();
  const selected=$derived(rooms.filter(r=>r.selected && r.status!=='done' && r.status!=='active' && r.status!=='missing'));
  const ready=$derived(selected.filter(r=>r.status==='ready'));
  const done=$derived(rooms.filter(r=>r.status==='done'));
  const failed=$derived(rooms.filter(r=>r.status==='failed'));
  const startRoom=untrack(()=>rooms.find(r=>r.id===upgrade.room));
  let first=!!startRoom;
  let connecting=$state(false);
  let dialog=$state<HTMLDialogElement>();

  function status(row:Room) {
    switch(row.status){
      case 'missing':return m.design_missing();
      case 'new':return row.reviewed ? m.studio_review() : canPreviewRoom(row.id) ? m.scene_setup_missing() : m.studio_current();
      case 'review':return row.draft?.scene.lights.length?m.studio_review():m.scene_mark_lamps();
      case 'ready':return m.img_manual_ready();
      case 'failed':return m.studio_fail();
      default:return m.batch_active();
    }
  }
  function show(node:HTMLDialogElement){node.showModal();}
  function close(){
    if(changing || phase==='activate')return;
    if(busy){upgrade.minimized=true;return;}
    upgrade.open=false;
  }
  function go(next:typeof phase){
    phase=next;
    void tick().then(()=>{dialog?.scrollTo({top:0});dialog?.querySelector('h2')?.focus({preventScroll:true});});
  }
  onMount(()=>{
    if(IS_DEMO){
      for(const row of rooms){
        const scene=selection(row.id)?.scene;
        if(scene)void loadDesigns(scene.master);
      }
    }else void refreshDesigns();
    if(startRoom)void preview(startRoom);
  });
  const targets=$derived(current?[current]:selected);
  const available=$derived(styles.filter(id=>id==='comic'||(targets.length && targets.every(row=>
    readyStyles(selection(row.id)?.scene.master??'',IS_DEMO?undefined:row.asset).includes(id)))));
  $effect(()=>{if(!available.includes(style))style='comic';});
  onDestroy(()=>{task.abort();for(const row of rooms)row.release();});

  async function draftFor(row:Room,signal:AbortSignal) {
    if(row.draft)return row.draft;
    const local=IS_DEMO?undefined:new LocalPreview(row.asset!);
    try {
      const current=local?await local.open(row.id,signal):selection(row.id);
      if(current && !needsLighting(current.scene) && (!local || local.before)){
        row.status='active';row.selected=false;
        local?.files.release();
        return;
      }
      const input=current?.scene??(await inspectImage(row.id,signal)).scene;
      const draft=lightingDraft(row.id,input,current?.bindings);
      const scene=local ? draft.scene.lights.length ? await local.render(draft.scene,input,signal,()=>{}) : draft.scene :
        await bake(draft.scene,signal,()=>{},current?.scene);
      signal.throwIfAborted();
      row.draft={scene,bindings:draft.bindings,local,warning:false};
      return row.draft;
    } catch(error){local?.files.release();throw error;}
  }

  async function preview(row:Room){
    if(busy)return;
    if(row.status==='failed'){row.release();row.status='new';}
    current=row;
    busy=true;task=new AbortController();
    go('preview');
    try {
      if(!await draftFor(row,task.signal)){
        current=undefined;
        go('select');
      }
    } catch {row.status='failed';}
    finally{busy=false;}
  }
  function accept(row:Room,value:Prepared){
    row.draft=value;
    row.reviewed=true;
    row.selected=true;
    row.status='new';
    row.commit=undefined;
    current=undefined;
    if(first){first=false;go('select');}
    else void prepare();
  }
  async function check(row:Room,signal:AbortSignal){
    const value=await draftFor(row,signal);
    if(!value)return;
    const {scene,bindings,local}=value;
    const issues=bindingIssues(scene,bindings,devicesIn(row.id));
    if(!scene.lights.length || (!row.reviewed && issues.missing.length) || issues.conflicts.size || issues.open.some(o=>!('frame' in o) || bindings[o.id]?.type!=='none')){
      row.status='review';return;
    }
    if(local && style!=='comic'){
      const image=await fetch(designURL(local.assetId,style,true),{signal});
      if(!image.ok)throw Error('design');
      (await createImageBitmap(await image.blob())).close();
    }
    const commit=local?await publishScene(row.id,scene,bindings,signal,local.assetId,local,style):
      ()=>activate(row.id,scene,bindings,!!selection(row.id)?.sample,true);
    if(!commit)throw Error('assignment');
    row.commit=commit;
    row.status='ready';
  }
  async function prepare(){
    if(busy)return;
    first=false;
    const batch=selected.slice();
    if(checkedStyle!==style){
      for(const row of rooms)if(row.status==='ready'){row.commit=undefined;row.status='new';}
      checkedStyle=style;
    }
    completed=0;total=batch.length;busy=true;
    task=new AbortController();
    const {signal}=task;
    go('prepare');
    for(const row of batch){
      if(signal.aborted)break;
      working=row.name;
      try{
        if(row.status==='failed')row.release();
        if(!row.commit)await check(row,signal);
      } catch {
        if(signal.aborted)break;
        row.status='failed';
      }
      completed++;
    }
    busy=false;working='';
    go(signal.aborted?'select':'review');
  }
  async function apply(){
    if(!editMode.active){noteBlockedConfigAttempt(true);return;}
    const batch=ready.slice();
    if(!batch.length || busy || style!==checkedStyle)return;
    completed=0;total=batch.length;busy=true;
    go('activate');
    for(const row of batch){
      if(!editMode.active || task.signal.aborted)break;
      working=row.name;
      try{
        await row.commit!(task.signal);
        row.status='done';row.selected=false;
      } catch {row.status='failed';}
      row.release();completed++;
    }
    if(done.length){
      if(IS_DEMO){art.chosen=true;art.id=style;}
      else useRoomDefault();
    }
    busy=false;working='';
    go('done');
  }
  function added(row:Room){
    add=undefined;
    const asset=roomHeroConfig(row.id)?.assetId;
    if(asset){row.asset=asset;row.status='new';row.selected=true;}
  }
</script>

{#if add}
  {@const row=add}
  {#await import('../../components/settings/RoomImageWizard.svelte') then loaded}
    <loaded.default open roomId={row.id} initialWay="manual" onclose={()=>added(row)} />
  {/await}
{:else if upgrade.minimized}
  <button class="resume on-image" type="button" aria-live="polite" onclick={()=>exploreDesigns()}>
    <Icon name="i-palette-outline" cls="icon icon-sm" />
    {busy?working || m.scene_preparing():phase==='review'&&ready.length?m.design_ready():m.design_review()}
    {#if busy && total} · {completed} / {total}{/if}
  </button>
{:else}
  <dialog class="image-workspace-layer on-image" aria-labelledby="design-title" bind:this={dialog} use:show
    oncancel={e=>{e.preventDefault();close();}} onkeydown={e=>e.stopPropagation()}>
    <div class="room-image-wizard">
      <header class="room-image-wizard-head">
        <div>
          <span class="caps-label">{m.design_title()}</span>
          <h2 tabindex="-1" id="design-title">{phase==='preview'?current?.name:phase==='select'?m.design_rooms():
            phase==='prepare'?m.design_prepare():phase==='activate'?m.room_background_saving():
            phase==='done'&&done.length?m.img_setup_saved():m.design_review()}</h2>
        </div>
        <button class="dialog-close pressable" aria-label={busy?m.rimg_run_background():m.common_close()}
          disabled={changing||phase==='activate'} onclick={close}>{busy?'−':'×'}</button>
      </header>
      {#if busy}
        <section class="progress" role="status">
          {#if phase==='preview'}<p>{m.scene_preparing()}</p>
          {:else}
            <strong>{working} · {completed} / {total}</strong>
            <progress value={completed} max={total}></progress>
          {/if}
          {#if phase!=='activate'}
            <p>{m.design_working()}</p>
            <button class="primary-btn" onclick={close}>{m.rimg_run_background()}</button>
            <button class="text-btn" onclick={()=>{task.abort();if(phase==='preview')upgrade.open=false;}}>{m.setup_cancel()}</button>
          {/if}
        </section>
      {:else}
        {#if phase==='select'||phase==='preview'}
          <div class="intro">
            <p>{available.length>1?m.design_intro():m.design_light_only()}</p>
            {#if available.length>1}
            <label><img alt="" src={artAsset('art-preview'+style+'.png')} />
              <select aria-label={m.art_gallery()} bind:value={style}>
                {#each available as id}<option value={id}>{artNames[id]()}</option>{/each}
              </select>
            </label>
            {/if}
          </div>
          {#if phase==='select' && !IS_DEMO}
            {#if catalogue.provider}
              <ArtGeneration assets={targets.flatMap(row=>row.asset?[row.asset]:[])} />
            {:else}
              <details bind:open={connecting}>
                <summary>{m.first_light_illustration()}</summary>
                {#if connecting}
                  {#await import('../../components/settings/RoomImageAccess.svelte') then loaded}
                    <loaded.default onchange={access=>{
                      if(access.configured && access.valid!==false && access.mode!=='cloudflare')void refreshDesigns();
                    }} />
                  {/await}
                {/if}
              </details>
            {/if}
          {/if}
        {/if}
        {#if phase==='preview' && current}
          {@const row=current}
          {#if row.draft}
            <SceneSetup roomId={row.id} roomName={row.name} prepared={row.draft} single upgrade previewStyle={style}
              bind:changing onapply={value=>accept(row,value)} onchanged={()=>{upgrade.open=false;}} />
          {:else}
            <p role="alert">{m.studio_fail()}</p>
            <button class="primary-btn" onclick={()=>preview(row)}>{m.weather_ui_retry()}</button>
          {/if}
          <button class="text-btn" disabled={changing} onclick={()=>{first=false;current=undefined;go('select');}}>{m.design_rooms()}</button>
        {:else}
          {#if phase==='review'}
            <p role="status">{m.img_manual_ready_count({ready:ready.length,total:selected.length})} · {artNames[style]()}</p>
            <p>{m.design_confirm()}</p>
          {:else if phase==='done'}
            {#if done.length}<p role="status">{done.map(r=>r.name).join(' · ')}</p>{#if !IS_DEMO && catalogue.provider || available.length>1}<p>{m.design_palette()}</p>{/if}{/if}
            {#if failed.length}<p role="alert">{m.rimg_err_assign()} · {failed.map(r=>r.name).join(' · ')}</p>{/if}
          {/if}
          {#if phase!=='done'}
            <section class="list">
              {#each rooms.filter(r=>phase==='select'||r.selected) as row (row.id)}
                <div class="item">
                  <label>
                    {#if phase==='select'||row.status==='ready'}
                      <input type="checkbox" bind:checked={row.selected} disabled={['active','missing','done'].includes(row.status)} />
                    {/if}
                    {#if row.asset}
                      <img alt="" src={phase==='review' && row.status==='ready' && style!=='comic' && !IS_DEMO?
                        designURL(row.asset,style,true):roomImageAssetUrl(row.asset,'light.avif')} />
                    {/if}
                    <span><strong>{row.name}</strong><small>{status(row)}</small></span>
                  </label>
                  {#if row.status==='missing' && !IS_DEMO}
                    <button class="text-btn" onclick={()=>add=row}>{m.design_add()}</button>
                  {:else if !['active','missing','done'].includes(row.status)}
                    <button class="text-btn" onclick={()=>preview(row)}>{row.status==='failed'?m.weather_ui_retry():row.status==='review'?m.img_adjust():m.sys_preview()}</button>
                  {/if}
                </div>
              {/each}
            </section>
          {/if}
          <footer>
            {#if phase==='done'}
              {#if failed.length || selected.length}<button class="text-btn" onclick={()=>go('select')}>{m.design_rooms()}</button>{/if}
              <button class="primary-btn" onclick={close}>{m.rimg_done()}</button>
            {:else if phase==='review'}
              <button class="text-btn" onclick={()=>go('select')}>{m.rimg_way_back()}</button>
              {#if ready.length}<button class="primary-btn" onclick={apply}>{m.batch_apply()} · {ready.length}</button>{/if}
            {:else}
              <button class="text-btn" onclick={close}>{m.design_later()}</button>
              <button class="primary-btn" disabled={!selected.length} onclick={prepare}>{m.design_prepare()} · {selected.length}</button>
            {/if}
          </footer>
        {/if}
      {/if}
    </div>
  </dialog>
{/if}

<style>
  dialog {margin:auto;box-sizing:border-box;max-height:100dvh;width:min(100vw,calc(var(--space-8) * 28));max-width:100vw;border:none;border-radius:var(--radius-2xl);overscroll-behavior:contain}
  dialog::backdrop {background:var(--overlay-scrim);backdrop-filter:var(--glass-blur)}
  h2:focus {outline:none}
  p {color:var(--image-workspace-secondary);line-height:1.45;margin:var(--space-2) 0}
  .intro,.intro label,.item,.item label,footer,.resume {display:flex;align-items:center;gap:var(--space-3)}
  .intro,.item {justify-content:space-between}
  .intro {flex-wrap:wrap;margin-bottom:var(--space-3)}
  .room-image-wizard {box-sizing:border-box}
  .intro p {flex:1 1 calc(var(--space-8) * 8)}
  .intro label {max-width:100%}
  summary {cursor:pointer;padding-block:var(--space-3);color:var(--color-accent-warm)}
  select {min-width:0;min-height:var(--touch-min);border-radius:var(--radius-md);background:var(--image-workspace-control);color:inherit;padding-inline:var(--space-2)}
  .list {display:grid;gap:var(--space-2);margin-block:var(--space-4)}
  .item {padding:var(--space-2) var(--space-3);border-radius:var(--radius-lg);background:var(--image-workspace-control)}
  .item label {flex:1;min-width:0;overflow-wrap:anywhere;min-height:var(--touch-min)}
  .item input {accent-color:var(--color-accent-warm);width:var(--space-4);height:var(--space-4);flex-shrink:0}
  .item small {display:block;color:var(--image-workspace-secondary)}
  img {width:calc(var(--space-8)*2);aspect-ratio:1.45;object-fit:cover;border-radius:var(--radius-md)}
  footer {position:sticky;bottom:0;justify-content:flex-end;flex-wrap:wrap;background:var(--image-workspace-panel);padding-block:var(--space-3)}
  .room-image-wizard .primary-btn {color:var(--color-text-on-accent);background:var(--color-accent-warm);font-weight:var(--font-weight-semibold)}
  .progress {display:grid;justify-items:center;gap:var(--space-3);padding:var(--space-5)}
  progress {width:100%;accent-color:var(--color-accent-warm)}
  .resume {position:fixed;top:calc(var(--bar-top,var(--touch-preferred)) + var(--space-5) + env(safe-area-inset-top));
    left:50%;transform:translateX(-50%);z-index:var(--z-overlay,100);
    max-width:calc(100vw - var(--space-8));min-height:var(--touch-min);padding:var(--space-2) var(--space-4);border:1px solid var(--pill-border);
    border-radius:var(--radius-full);background:var(--glass-face,var(--glass-fill));color:var(--glass-text);backdrop-filter:var(--glass-blur);box-shadow:var(--pill-edge)}
  @media(max-width:760px){dialog {border-radius:var(--radius-none)}.item img {width:var(--touch-min)}.item {gap:var(--space-2)}}
</style>
