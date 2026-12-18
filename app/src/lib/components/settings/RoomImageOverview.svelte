<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { untrack } from 'svelte';
  import ArtProgress from '../../room-images/scene/ArtProgress.svelte';
  import { artActivity, artNames, artProgress, catalogue, loadDesigns, pictureMode, readyStyles, refreshDesigns, styles } from '../../room-images/scene/art.svelte.ts';
  import ArtGallery from '../../room-images/scene/ArtGallery.svelte';
  import WorkshopPictureMode from './WorkshopPictureMode.svelte';
  import Icon from '../Icon.svelte';
  import { m } from '../../../paraglide/messages.js';
  import { appState } from '../../state/app.svelte.ts';
  import { IS_DEMO } from '../../demo/recording-mode.ts';
  import { EXTERIOR_HERO_ID } from '../../config/household-config.ts';
  import { roomHeroConfig } from '../../state/room-hero-config.svelte.ts';
  import { normalizeHeroRoom, roomImageAssetUrl } from '../room-hero-assets.ts';
  import { energyAssetUrl } from '../energy-hero-assets.ts';
  import RoomImageEditorDialog from './RoomImageEditorDialog.svelte';
  import RoomImageLibrary from './RoomImageLibrary.svelte';
  import RoomLightScale from './RoomLightScale.svelte';
  import RoomImageWizard from './RoomImageWizard.svelte';
  import { needsLighting } from '../../room-images/scene/model.ts';
  import { canPreviewRoom, followScene, selection, studioEnabled } from '../../room-images/scene/state.svelte.ts';
  import { assetURL } from '../../room-images/scene/render.ts';
  const workshop=studioEnabled && IS_DEMO;
  const guided=workshop || !IS_DEMO;
  let upgradeRoom=$state('');
  let batchOpen=$state(false);
  let setupRooms=$state<string[]>([]);
  let artRooms=$state<string[]>([]);
  import { exploreDesigns } from '../../room-images/scene/upgrade.svelte.ts';
  let selected = $state<string | null>(null);
  let libraryOpen = $state(false);
  const targets = $derived([...appState.rooms.map(room => ({ id: room.id, name: room.name })), { id: EXTERIOR_HERO_ID, name: m.img_exterior() }]);
  const target = $derived(targets.find(room => room.id === selected));
  $effect(()=>{
    if(!guided)return;
    const subscriptions=appState.rooms.map(({id})=>followScene(id,roomHeroConfig(id)?.assetId));
    const masters=workshop?appState.rooms.map(r=>selection(r.id)?.scene.master):[];
    untrack(()=>{
      void refreshDesigns();
      for(const master of masters)if(master)void loadDesigns(master);
    });
    return ()=>subscriptions.forEach(stop=>stop?.());
  });
  const runStatus=$derived(artProgress());
  const rooms=$derived(guided?appState.rooms.map(({id,name})=>{
    const scene=selection(id)?.scene;
    const master=scene?.master;
    const assetId=workshop?master:roomHeroConfig(id)?.assetId;
    const asset=catalogue.assets.find(r=>r.assetId===assetId);
    const count=master?readyStyles(master,assetId).length:0;
    const missing=!scene && !roomHeroConfig(id);
    const upgrade=!missing && canPreviewRoom(id) && needsLighting(scene);
    const pending=!!asset?.pending.length;
    const create=!!scene && !upgrade && !!catalogue.provider && !!asset && !pending && count<styles.length;
    const progress=asset?.progress;
    const label=missing?m.design_missing():upgrade?m.scene_setup_missing():
      pending && artActivity.stale?m.pictures_interrupted():
      pending && progress?.active?artNames[progress.active]()+' · '+(progress.phase==='drawing'?m.pictures_drawing():progress.phase==='saving'?m.pictures_saving():m.pictures_prepared()):
      pending?progress?m.pictures_queued():m.pictures_pending():
      asset?.failed.length?m.pictures_failed({count:asset.failed.length})+' · '+asset.failed.map(id=>artNames[id]()).join(', '):count>1?m.pictures_ready({count}):
      create?m.pictures_missing():m.pictures_set();
    return {id,name,assetId,missing,upgrade,create,label,count,progress,failed:!!asset?.failed.length};
  }):[]);
  const missing=$derived(rooms.filter(r=>r.missing));
  const upgrades=$derived(rooms.filter(r=>r.upgrade));
  const creations=$derived(rooms.filter(r=>r.create));
  const next=$derived(missing.length?missing:upgrades.length?upgrades:creations);
  const action=$derived.by(()=>{
    const count=next.length;
    if(!count)return '';
    const room=next[0].name;
    if(missing.length)return count===rooms.length?m.pictures_setup():count===1?m.pictures_setup_one({room}):m.pictures_setup_many({count});
    if(upgrades.length)return count===1?m.pictures_upgrade_one({room}):m.pictures_upgrade({count});
    return count===1?m.pictures_style_one({room}):m.pictures_styles({count});
  });
  function run(rows:typeof rooms) {
    if(rows[0].missing){
      setupRooms=rows.map(row=>row.id);
      batchOpen=true;
    }else if(rows[0].upgrade){
      if(rows.length===1)upgradeRoom=rows[0].id;
      else exploreDesigns();
    }else artRooms=[...new Set(rows.flatMap(row=>row.assetId?[row.assetId]:[]))];
  }
  function nextRoom(){
    setupRooms=setupRooms.slice(1).filter(id=>!roomHeroConfig(id));
    batchOpen=setupRooms.length>0;
    void refreshDesigns();
  }
  function status(id: string) {
    if(guided)return rooms.find(row=>row.id===id)?.label??(roomHeroConfig(id)?m.pictures_set():m.room_background_default());
    if (id !== EXTERIOR_HERO_ID && canPreviewRoom(id))
      return needsLighting(selection(id)?.scene) ? m.scene_setup_missing() : m.scene_setup_complete();
    return roomHeroConfig(id) ? m.room_background_custom() : m.room_background_default();
  }
  function preview(id: string): string {
    const scene=studioEnabled && selection(id)?.scene;
    if(scene)return assetURL(scene.master);
    const hero = roomHeroConfig(id);
    return hero ? roomImageAssetUrl(hero.assetId, 'light.avif') : fallback(id);
  }
  function fallback(id: string): string { return id === EXTERIOR_HERO_ID ? energyAssetUrl({ baseUrl: import.meta.env.BASE_URL, sun: { day: true }, fallbackTheme: 'light' }) : `${import.meta.env.BASE_URL}hero/${normalizeHeroRoom(id)}-light.avif`; }
</script>
{#if guided}
  <div class="workshop-head" data-setting-id="room-image-wizard">
    <WorkshopPictureMode />
    <ArtProgress overview />
    {#if action}
      <button class="primary-btn pressable next-action" type="button" onclick={()=>run(next)}>
        <Icon name={missing.length?'i-image':upgrades.length?'i-lightbulb':'i-palette-outline'} cls="icon icon-md" />{action}
      </button>
    {/if}
  </div>
  {#if artRooms.length}
    <ArtGallery scoped offered={[]} assets={artRooms} canCreate={!!catalogue.provider}
      heading={artRooms.length===1?m.pictures_style_one({room:rooms.find(row=>row.assetId===artRooms[0])?.name??''}):m.art_create()}
      onclose={()=>artRooms=[]} />
  {/if}
{/if}
{#if upgradeRoom}
  <RoomImageWizard open roomId={upgradeRoom} upgrade batch initialWay="manual" onclose={()=>upgradeRoom=''} />
{:else if batchOpen && workshop}
  <RoomImageWizard open batch initialWay="auto" roomIds={setupRooms} onclose={()=>batchOpen=false}/>
{:else if batchOpen && setupRooms.length}
  {#key setupRooms[0]}
    <RoomImageWizard open roomId={setupRooms[0]} singlePhoto initialWay={pictureMode()?'auto':'manual'}
      onassigned={nextRoom} onclose={()=>batchOpen=false}/>
  {/key}
{/if}
<RoomLightScale />
<div class="image-overview" class:workshop={guided} data-setting-id={guided?undefined:'room-image-wizard'}>
  {#each targets as room}
    {@const row=rooms.find(item=>item.id===room.id)}
    {@const quick=row && (row.missing||row.upgrade||row.create && (row.failed || row.count<2))}
    <div class="target-wrap">
    <button class="image-target pressable"  type="button" aria-label={`${room.name} · ${room.id === EXTERIOR_HERO_ID ? m.img_edit() : m.img_and_style()} · ${status(room.id)}`} onclick={() => selected = room.id}>
      <img src={preview(room.id)} alt="" loading="lazy" onerror={event=>{
        const image=event.currentTarget as HTMLImageElement;
        const url=new URL(fallback(room.id),location.href).href;
        if(image.src!==url)image.src=url;
      }} />
      <span>
        <strong>{room.name}</strong>
        <small class:failed={row?.failed}>{status(room.id)}</small>
        {#if row?.progress && runStatus.pending}
          {@const p=row.progress}
          <span class="room-progress" class:working={!!p.active} class:finished={p.ready===p.total}>
            <span class="track" aria-hidden="true"><span style:width={100*p.ready/p.total+'%'}></span></span>
            <span aria-label={m.pictures_progress({ready:p.ready,total:p.total})}>{p.ready}/{p.total}</span>
          </span>
        {/if}
      </span>
      {#if !quick}<Icon name="i-chevron-right" cls="icon icon-sm" />{/if}
    </button>
    {#if row && quick}
      <button class="quick pressable" type="button" onclick={()=>run([row])}
        aria-label={row.create?m.pictures_style_one({room:row.name}):m.pictures_setup_one({room:row.name})}>
        {row.failed?m.weather_ui_retry():row.create?m.pictures_create():m.scene_setup_now()}
      </button>
    {/if}
    </div>
  {/each}
</div>
<div class="image-library-entry" data-setting-id="room-image-library"><button class="secondary-btn pressable" type="button" onclick={() => libraryOpen = true}>{m.img_library_manage()}</button></div>
{#if target}<RoomImageEditorDialog roomId={target.id} name={target.name} onclose={() => selected = null} />{/if}
{#if libraryOpen}<RoomImageLibrary open onclose={() => libraryOpen = false} />{/if}
<style>
  .workshop-head {display:grid;gap:var(--space-3);padding:0 var(--space-4) var(--space-4)}
  .workshop-head .next-action {display:flex;align-items:center;justify-content:center;gap:var(--space-2);min-height:var(--touch-min);
    padding:var(--space-2) var(--space-3);border-radius:var(--radius-lg);font-weight:var(--font-weight-semibold);white-space:normal;
    background:var(--color-text-primary);color:var(--color-surface-1)}
  .target-wrap {display:flex;min-width:0}
  .target-wrap .image-target {flex:1;min-width:0}
  .workshop .target-wrap {background:var(--color-surface-2);border:1px solid var(--color-border);border-radius:var(--radius-lg);align-items:stretch}
  .workshop .image-target {border:none;background:none;gap:var(--space-3);padding:var(--space-3)}
  .workshop .image-target>span {flex:1;overflow-wrap:anywhere;gap:var(--space-1)}
  .room-progress {display:flex;align-items:center;gap:var(--space-2);font-size:var(--text-xs);font-variant-numeric:tabular-nums}
  .track {display:flex;flex:1;background:var(--color-border);height:var(--space-1);border-radius:var(--radius-full);overflow:hidden}
  .track span {background:var(--color-accent-warm);transition:width var(--duration-enter)}
  .finished .track span {background:var(--color-success)}
  .workshop .failed {color:var(--color-error)}
  .workshop .quick {align-self:center;cursor:pointer;background:var(--color-surface-1);color:var(--color-text-primary);border:1px solid var(--color-border);border-radius:var(--radius-full);min-height:var(--touch-min);margin-right:var(--space-3);padding:var(--space-2) var(--space-3);font-size:var(--text-sm)}
  .image-overview.workshop {grid-template-columns:repeat(auto-fit,minmax(min(100%,calc(var(--space-8) * 5 + var(--space-5))),1fr))}
  .workshop .image-target img {width:clamp(var(--space-8),26%,calc(var(--space-8)*2));height:auto;aspect-ratio:1.55;flex-shrink:0}
  .image-overview { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(var(--space-8) * 7)), 1fr)); gap: var(--space-3); padding: 0 var(--space-4); }
  .image-target { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-2); border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface-2); color: var(--color-text-primary); font: inherit; text-align: left; cursor: pointer; }
  img { width: calc(var(--space-8) * 2); aspect-ratio: 1; border-radius: var(--radius-md); object-fit: cover; }
  .image-target > span:first-of-type { display: grid; gap: var(--space-1); flex: 1; }
  small { color: var(--color-text-secondary); font-size: var(--text-sm); }
  .image-library-entry { padding: var(--space-4); }
</style>
