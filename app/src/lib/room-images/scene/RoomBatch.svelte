<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import { m } from '../../../paraglide/messages.js';
  import Icon from '../../components/Icon.svelte';
  import { IS_DEMO } from '../../demo/recording-mode.ts';
  import { appState } from '../../state/app.svelte.ts';
  import { roomHeroConfig } from '../../state/room-hero-config.svelte.ts';
  import { roomImageAssetUrl } from '../../components/room-hero-assets.ts';
  import { createRoomImageClient, type RoomImageAsset } from '../../state/room-image-client.ts';
  import { assignRoomImage, loadRoomImageLibrary } from '../../state/room-image-library-client.ts';
  import { activate, devicesIn, selection, publishScene } from './state.svelte.ts';
  import { bake, LocalPreview } from './client.ts';
  import { initialFrame, needsLighting, type Scene } from './model.ts';
  import { bindingIssues, overlaps } from './link.ts';
  import { assetURL, loadRenderer } from './render.ts';
  import { bindingsFor, openBindings, inspectImage, lightingDraft, type Prepared } from './prepare.ts';
  import { illustrate, remaining, matchRooms, type Illustration, type SceneStyle } from './batch.ts';
  import SceneSetup from './SceneSetup.svelte';

  let { roomId, roomIds, provider, astra=false, connected, connect, onclose, guided, busy=$bindable(false), changing=$bindable(false), localOnly=false, upgrade=false, editScene, back }:{
    upgrade?:boolean;editScene?:'light'|'devices';roomIds?:string[];
    changing?:boolean;
    back?:()=>void;
    localOnly?:boolean;
    roomId:string|null; provider:string; astra?:boolean; connected:boolean; connect:()=>void; onclose:()=>void; guided?:()=>void; busy?:boolean;
  }=$props();

  type Photo={file:File;url:string};
  interface Row {
    id:string;name:string;existing:string;sample:boolean;selected:boolean;
    photo?:Photo;generated:Illustration;asset?:RoomImageAsset;
    result?:Prepared;evening?:string;error:string;applied:boolean;
  }
  function inputs():Row[] {
    return appState.rooms.map(({id,name})=>{
      const asset=roomHeroConfig(id)?.assetId;
      const active=!localOnly && selection(id);
      const sample=!localOnly && IS_DEMO && !asset && (!active||!!active.sample)
        && ['wohnzimmer','schlafzimmer','bad','flur','kueche','kinderzimmer'].includes(id);
      const existing=active?assetURL(active.scene.master):asset?roomImageAssetUrl(asset,'light.avif'):
        sample?import.meta.env.BASE_URL+'hero/'+id+'-light.avif':'';
      return {id,name,existing,sample,selected:!!existing,generated:{},error:'',applied:false};
    });
  }
  const api=createRoomImageClient();
  let rows=$state<Row[]>(untrack(()=>inputs().filter(r=>(!localOnly || r.existing) && (!roomIds?.length || roomIds.includes(r.id)))));
  let all=$state(untrack(()=>!roomId));
  let loose=$state<Photo[]>([]);
  let fileError=$state(''), status=$state(''), working=$state(''), detail=$state('');
  let evening=$state(false), stopped=$state(false), changed=$state('');
  let review=$state(false), consent=$state(false), saving=$state(false);
  let style=$state<SceneStyle>('hauser-scene-v1');
  let picker:HTMLInputElement;
  let target='';
  let controller=new AbortController();
  const shown=$derived(rows.filter(r=>all||r.id===roomId));
  const selected=$derived(shown.filter(r=>r.selected && !r.applied && (r.photo||r.existing)));
  const todo=$derived(selected.filter(r=>!r.result));
  const ready=$derived(selected.filter(r=>r.result));
  const finished=$derived(shown.filter(r=>r.applied));
  const calls=$derived(IS_DEMO?0:todo.reduce((n,r)=>n+(r.photo?remaining(r.generated,astra):0),0));
  const consentKey=$derived([provider,astra,style,...todo.map(r=>r.photo?.url)].join('/'));
  let approval=$state('');
  const consentValid=$derived(consent && approval===consentKey);
  const canStart=$derived(!busy && !loose.length && !!todo.length && (!calls || (connected && consentValid)));
  const current=$derived(rows.find(r=>r.id===detail));
  const available=$derived(shown.filter(r=>!r.applied && !!(r.existing||r.photo)));
  const scrollUp=async()=>{
    await tick();
    picker?.closest('.room-image-wizard')?.scrollTo({top:0});
  };
  function choose(id='') {
    target=id;
    picker.click();
  }
  function assign(row:Row,photo?:Photo) {
    if(row.photo)URL.revokeObjectURL(row.photo.url);
    row.photo=photo;
    row.selected=!!photo || (!!row.existing && !row.sample);
    row.result=undefined;row.evening=undefined;
    if(row.generated.composition)URL.revokeObjectURL(row.generated.composition);
    row.generated={};
    row.error='';
    row.asset=undefined;
    consent=false;
  }
  function readFiles() {
    const files=Array.from(picker.files??[]);
    picker.value='';
    if(!files.length)return;
    const valid=files.filter(f=>(['image/jpeg','image/webp','image/png'].includes(f.type)||(IS_DEMO&&f.type==='image/avif'))&&f.size<=12*1024*1024);
    fileError=valid.length===files.length?'':files.some(f=>f.size>12*1024*1024)?m.rimg_err_size():m.rimg_err_format();
    if(!valid.length)return;
    if(!rows.some(r=>r.photo) && !loose.length)for(const r of rows)if(r.sample)r.selected=false;
    const matches=matchRooms(valid.map(f=>f.name),shown.filter(r=>!r.applied));
    valid.forEach((file,i)=>{
      const photo={file,url:URL.createObjectURL(file)};
      const id=valid.length===1 && (target||shown.length===1)?target||shown[0].id:matches[i];
      const row=shown.find(r=>r.id===id&&!r.applied);
      if(row && (!row.photo||target===id))assign(row,photo);
      else loose.push(photo);
    });
    consent=false;
    if(loose.length)void scrollUp();
  }
  function resolve(photo:Photo,id?:string) {
    const room=shown.find(r=>r.id===id);
    if(room) assign(room,photo);
    else URL.revokeObjectURL(photo.url);
    loose=loose.filter(p=>p.url!==photo.url);
  }
  // Render once per room and keep small previews instead of six live WebGL contexts.
  async function previewEvening(scene:Scene,signal:AbortSignal) {
    const host=document.createElement('div');
    const renderer=await loadRenderer(host,scene,signal,()=>{});
    try {
      const frame=initialFrame(scene,false);
      frame.day.level=12;
      for(const light of Object.values(frame.lights))light.level=100;
      renderer.draw(frame);
      const image=document.createElement('canvas');
      const scale=512/Math.max(scene.width,scene.height);
      image.width=Math.round(scene.width*scale);image.height=Math.round(scene.height*scale);
      image.getContext('2d')!.drawImage(host.querySelector('canvas')!,0,0,image.width,image.height);
      return image.toDataURL('image/jpeg',.9);
    } finally {renderer.dispose();}
  }
  async function correct(row:Row,result:Prepared) {
    busy=true;
    controller=new AbortController();
    try {
      row.evening=await previewEvening(result.scene,controller.signal);
      row.result=result;row.error='';
    } catch {row.error=m.studio_fail();}
    finally {busy=false;detail='';void scrollUp();}
  }
  async function accept(row:Row,value:Prepared) {
    if(upgrade) {
      // The single-room preview is already rendered. No gallery or second render.
      row.result=value;
      await save();
      if(row.applied)detail='';
      return;
    }
    await correct(row,value);
    if(!localOnly && !all && !row.error)await save();
  }
  onMount(()=>{ if(upgrade)void run(); });
  async function prepare(row:Row,signal:AbortSignal) {
    if(localOnly) {
      const asset=roomHeroConfig(row.id)?.assetId;
      if(!asset || row.existing!==roomImageAssetUrl(asset,'light.avif'))throw Error('assignment');
      const local=new LocalPreview(asset);
      status=m.img_manual_checking();
      try {
        let {scene,bindings}=await local.open(row.id,signal);
        if(upgrade && !editScene && (needsLighting(scene) || !local.before)) {
          const draft=lightingDraft(row.id,scene,bindings);
          if(draft.scene.lights.length) {
            scene=await local.render(draft.scene,scene,signal,i=>status=m.studio_render()+' · '+(i+1)+' / '+draft.scene.lights.length);
            bindings=draft.bindings;
          }
        }
        // A damaged active map must not hide the restore action.
        if(all)row.evening=await previewEvening(scene,signal).catch(()=>undefined);
        signal.throwIfAborted();
        row.result={scene,bindings,local,warning:false};
      } catch(error) {local.files.release();throw error;}
      return;
    }
    let source=row.photo?.file as Blob|undefined;
    if(row.photo && !IS_DEMO) {
      status=m.rimg_photo_preparing();
      source=await illustrate(api,row.photo.file,style,row.generated,signal,text=>status=text,astra);
    }
    status=m.studio_auto();
    const previous=!source?selection(row.id):null;
    const inspected=previous?{scene:previous.scene,closed:false}:row.generated.built??await inspectImage(row.id,signal,source);
    const known=source ? null : previous??selection(row.id,inspected.scene.master);
    if(upgrade && needsLighting(inspected.scene)) {
      const draft=lightingDraft(row.id,inspected.scene,known?.bindings);
      const scene=await bake(draft.scene,signal,i=>status=m.studio_render()+' · '+(i+1)+' / '+draft.scene.lights.length,known?.scene);
      row.result={scene,bindings:draft.bindings,warning:inspected.closed};
      return;
    }
    const scene=known?.scene??(row.generated.built||inspected.scene.source==='hauser'?$state.snapshot(inspected.scene):
      await bake(inspected.scene,signal,i=>status=m.studio_render()+' · '+(i+1)+' / '+inspected.scene.lights.length));
    status=m.img_manual_checking();
    row.evening=await previewEvening(scene,signal);
    signal.throwIfAborted();
    row.result={scene,bindings:bindingsFor(row.id,scene,known?.bindings,!source),warning:inspected.closed};
  }
  async function reloadRoom(row:Row) {
    busy=true;
    changed=row.id;
    row.result?.local?.files.release();
    row.result=undefined;
    row.error='';
    controller=new AbortController();
    try { await prepare(row,controller.signal); }
    catch { row.error=m.studio_fail();detail=''; }
    finally { busy=false;void scrollUp(); }
  }
  async function run() {
    if(!canStart)return;
    const batch=todo;
    busy=true;review=true;consent=false;evening=false;stopped=false;
    controller=new AbortController();
    const signal=controller.signal;
    void scrollUp();
    try {
      for(const row of batch) {
        if(signal.aborted)break;
        row.error='';working=row.id;
        try { await prepare(row,signal); }
        catch {
          if(signal.aborted)break;
          // A fast failure can skip an entire polling interval. The last
          // progress label can therefore describe an already completed image.
          const job=row.generated.job;
          const missing=job?.retry?.requiredProviderCalls===1
            ? job.kind==='variant_set'?m.rimg_manual_v_dark_off():m.rimg_variant_illustration()
            : '';
          row.error=job ? [missing,m.rimg_term_failed()].filter(Boolean).join(' · ')
            : row.generated.inspect || row.generated.variants || IS_DEMO || !row.photo ? m.studio_fail()
            : row.generated.main ? status+' · '+m.rimg_term_failed() : m.rimg_err_start();
        }
      }
    } finally {
      working='';busy=false;evening=true;stopped=signal.aborted;
      if(!all && ready.length)detail=ready[0].id;
      void scrollUp();
    }
  }
  async function save() {
    if(busy || localOnly)return;
    busy=true;saving=true;
    const batch=ready;
    status=m.rimg_assigning();
    for(const row of batch) {
      const prepared=row.result!;
      working=row.id;row.error='';
      try {
        if(overlaps(prepared.bindings,devicesIn(row.id)).size){row.error=m.studio_conflict();continue;}
        if(row.generated.variants) {
          row.asset??=await api.publishJob(row.generated.variants.jobId,true);
        }
        const commit=await publishScene(row.id,prepared.scene,prepared.bindings,controller.signal,row.asset?.assetId);
        if(row.asset) {
          const {householdEtag}=await loadRoomImageLibrary();
          await assignRoomImage(row.id,{assetId:row.asset.assetId,focus:row.asset.focus},householdEtag);
        }
        if(commit)await commit(controller.signal);
        else activate(row.id,prepared.scene,prepared.bindings,!row.photo&&row.sample,upgrade);
        row.applied=true;
      } catch {row.error=m.rimg_err_assign();}
    }
    working='';busy=false;saving=false;
    void scrollUp();
  }
  onDestroy(()=>{
    controller.abort();
    for(const r of rows){
      r.result?.local?.files.release();
      if(r.photo)URL.revokeObjectURL(r.photo.url);
      if(r.generated.composition)URL.revokeObjectURL(r.generated.composition);
    }
    for(const p of loose)URL.revokeObjectURL(p.url);
  });
</script>

<section class="room-batch">
  <input hidden type="file" accept={IS_DEMO?'image/jpeg,image/png,image/webp,image/avif':'image/jpeg,image/png,image/webp'} multiple={all} bind:this={picker} onchange={readFiles} />
  {#if upgrade && (busy || !current)}
    <div class="lighting-status">
      {#if busy}
        <p role="status">{saving?m.room_background_saving():m.scene_preparing()}</p>
        {#if !saving}<button class="text-btn" onclick={()=>controller.abort()}>{m.setup_cancel()}</button>{/if}
      {:else if finished.length}
        <h3 role="status">{m.scene_active()}</h3>
        <button class="primary-btn" onclick={onclose}>{m.rimg_done()}</button>
        {#if IS_DEMO && roomId && selection(roomId)?.upgraded}
          <button class="text-btn" onclick={()=>{activate(finished[0].id,null);onclose();}}>{m.scene_restore_previous()}</button>
        {/if}
      {:else if review}
        {#if !stopped}<p role="alert">{shown[0]?.error || m.studio_fail()}</p>{/if}
        <button class="primary-btn" disabled={!canStart} onclick={run}>{stopped?m.dev_timer_resume():m.weather_ui_retry()}</button>
      {/if}
    </div>
  {:else if current && current.result}
    {@const row=current}
    {#if !upgrade}
      <div class="line">
        <button class="secondary-btn" disabled={busy||changing} onclick={()=>{detail='';if(!all)review=false;void scrollUp();}}>{m.rimg_way_back()}</button>
        <h3>{row.name}</h3>
      </div>
    {/if}
    {#if row.generated.composition}
      <details>
        <summary>{#if current.result.warning}{m.sys_check()} · {/if} {m.rimg_before()} · {m.rimg_variant_realistic_alt()}</summary>
        <div class="grid">
          {#each [row.photo?.url,row.generated.composition,assetURL(current.result.scene.master)] as url,i}
            {@const label=[m.rimg_before(),m.rimg_variant_realistic(),m.rimg_variant_illustration()][i]}
            {@const counts=row.generated.features?.[i]}
            <figure>
              <img src={url} alt={label} />
              <figcaption>{label}<br />
              {#if counts}
                {@const previous=row.generated.features?.[i-1]}
                <small>{m.studio_pins()} {counts.lamps??'–'} · {m.rimg_object_window()} {counts.windows??'–'} ·
                  <span class:difference={previous?.objects.length && counts.objects.length && previous.objects.join()!==counts.objects.join()}>
                    {m.rimg_objects_type()} {counts.objects.length||'–'}
                  </span>
                </small>
              {/if}
              </figcaption>
            </figure>
          {/each}
        </div>
      </details>
    {/if}
    {#if upgrade && row.error}<p role="alert">{row.error}</p>{/if}
    {#if changed===row.id}<p role="status">{m.img_setup_saved()} {row.name}</p>{/if}
    {#if busy}<p role="status">{m.img_manual_checking()}</p>
    {:else}<SceneSetup roomId={row.id} roomName={row.name} prepared={current.result} single={!all} {upgrade} correct={!!editScene} start={editScene}
      onchanged={restored=>{
        if(!upgrade)void reloadRoom(row);
        else if(restored)void tick().then(onclose);
        else {row.applied=true;detail='';void scrollUp();}
      }} bind:changing
      onpreview={value=>{
        value.local?.files.release(value.scene);
        row.result=value;row.evening=undefined;
      }}
      onapply={value=>void accept(row,value)}/>{/if}
  {:else}
    {#if !review}
      <div class="line">
        {#if back}<button class="secondary-btn" onclick={back}>{m.rimg_way_back()}</button>{/if}
        <p class="grow">{localOnly?m.scene_preview_hint_local():all?m.batch_hint():m.scene_single()}</p>
        {#if !all}<button class="secondary-btn" onclick={()=>{all=true;consent=false;}}>{m.status_all_rooms()}</button>{/if}
        {#if all && !localOnly}<button class="secondary-btn" onclick={()=>choose()}><Icon name="i-image-multiple" />{m.batch_pick()}</button>{/if}
      </div>
      {#if IS_DEMO}<small>{m.batch_demo()}</small>{/if}
      {#if fileError}<p role="alert">{fileError}</p>{/if}
      {#if loose.length}
        <h3>{m.rimg_assign_title()} · {loose.length}</h3>
        {#each loose as photo (photo.url)}
          <div class="line unassigned">
            <img src={photo.url} alt="" /><span class="grow">{photo.file.name}</span>
            <select aria-label={photo.file.name} onchange={e=>resolve(photo,e.currentTarget.value)}>
              <option value="" disabled selected>{m.rimg_room()}</option>
              {#each shown.filter(r=>!r.applied&&!r.photo) as r}<option value={r.id}>{r.name}</option>{/each}
            </select>
            <button class="secondary-btn" onclick={()=>resolve(photo)}>{m.rimg_manual_remove()}</button>
          </div>
        {/each}
      {/if}
      {#if shown.length>1}
        <label class="line">
          <input type="checkbox" disabled={!available.length} checked={!!available.length && selected.length===available.length}
            indeterminate={!!selected.length && selected.length<available.length}
            onchange={e=>{for(const r of available)r.selected=e.currentTarget.checked;consent=false;}} />
          {m.status_all_rooms()} · {selected.length} / {shown.length}
        </label>
      {/if}
    {:else}
      <div class="line" role="status">
        <h3 class="grow">{m.img_manual_ready_count({ready:ready.length+finished.length,total:selected.length+finished.length})}</h3>
        {#if busy && !saving}<button class="secondary-btn" onclick={()=>controller.abort()}>{m.setup_cancel()}</button>{/if}
      </div>
      {#if busy}<progress value={saving?finished.length:ready.length+finished.length} max={selected.length+finished.length}></progress>{/if}
      {#if finished.length}<p role="status">{m.img_setup_saved()} {finished.map(r=>r.name).join(', ')}</p>{/if}
      {#if all && !busy && ready.length}
        <div class="line">
          <p class="grow">{m.img_manual_review()} {m.studio_local()}</p>
          <div class="line" role="group" aria-label={m.sys_preview()}>
            <button class="secondary-btn" aria-pressed={!evening} onclick={()=>evening=false}>{m.rimg_manual_v_light()}</button>
            <button class="secondary-btn" aria-pressed={evening} onclick={()=>evening=true}>{m.rimg_manual_v_dark()}</button>
          </div>
        </div>
      {/if}
    {/if}
    <div class="grid" class:gallery={review} class:single={!all}>
      {#each shown.filter(r=>!review||r.selected||r.applied) as row (row.id)}
        {@const preview=row.result?(review && evening && row.evening || assetURL(row.result.scene.master)):row.photo?.url||row.existing}
        <article class:chosen={row.selected} class:working={working===row.id}>
          {#if preview}
            <button class="thumbnail" type="button" disabled={busy||row.applied||(review&&!row.result)||(localOnly&&!review)}
              aria-label={row.name+' · '+(review?m.sys_preview():localOnly?m.studio_current():m.rimg_photo_other())}
              onclick={()=>{if(review){detail=row.id;void scrollUp();}else if(!localOnly)choose(row.id);}}>
              <img src={preview} alt="" />
            </button>
          {:else}
            <button class="empty" onclick={()=>choose(row.id)}><Icon name="i-camera"/>{m.rimg_photo_choose()}</button>
          {/if}
          <div class="info">
            <label class="line">
              {#if all && !review && !row.applied}
                <input type="checkbox" disabled={!preview} bind:checked={row.selected} onchange={()=>consent=false}/>
              {/if}
              <strong>{row.name}</strong>
              {#if row.applied}<small>✓ {m.batch_active()}</small>{/if}
            </label>
            {#if row.error}
              <small role="alert">{row.error}</small>
              {#if row.generated.inspect}<img src={assetURL(row.generated.inspect)} alt={m.studio_check()} />{/if}
            {/if}
            {#if working===row.id}<small role="status">{status}</small>
            {:else if !review && !row.applied}
              <small>{row.photo?.file.name??(row.sample?m.batch_example():row.existing?m.studio_current():m.img_manual_missing())}</small>
              {#if !localOnly}<div class="line">
                <button class="text-btn" onclick={()=>choose(row.id)}>{preview?m.rimg_photo_other():m.rimg_photo_choose()}</button>
                {#if row.photo}<button class="text-btn" onclick={()=>assign(row)}>{m.rimg_manual_remove()}</button>{/if}
              </div>{/if}
            {:else if row.result && !row.applied}
              {@const scene=row.result.scene}
              <small>{m.studio_pins()} {scene.lights.length} · {m.rimg_object_window()} {scene.windows.length}</small>
              {#if !scene.lights.length && !scene.windows.length}
                <small role="alert">{m.batch_empty()}</small>
              {:else if row.result.warning}
                <small role="alert">{row.generated.features?m.sys_check()+' · '+m.studio_pins()+' / '+m.rimg_object_window():m.studio_check()}</small>
              {/if}
              {@const unresolved=openBindings(row.id,row.result)}
              {@const issues=bindingIssues(scene,row.result.bindings,devicesIn(row.id))}
              {#if issues.open.length}<small role="alert">{m.scene_no_device()} · {issues.open.length}</small>{/if}
              {#if issues.missing.length}<small role="alert">{m.scene_no_point()} · {issues.missing.map(d=>d.name).join(', ')}</small>{/if}
              {#if issues.conflicts.size}<small role="alert">{m.studio_conflict()}</small>{/if}
              <button class="text-btn" disabled={busy} onclick={()=>{detail=row.id;void scrollUp();}}>
                {unresolved?m.studio_review()+' · '+unresolved:m.scene_correct()}
              </button>
            {:else if !row.applied && !row.error}<small>{stopped?m.dev_timer_resume():m.rimg_phase_queued()}</small>{/if}
          </div>
        </article>
      {/each}
    </div>
    {#if !busy}
      {#if calls && !loose.length}
        {#if !review}
          <label class="line">{m.img_style()}
            <select bind:value={style} disabled={rows.some(r=>r.generated.upload)} onchange={()=>consent=false}>
              <option value="hauser-scene-v1">Hauser</option><option value="folk-scene-v1">Folk</option>
            </select>
          </label>
        {/if}
        {#if connected}
          <label class="line consent">
            <input type="checkbox" checked={consentValid} onchange={e=>{consent=e.currentTarget.checked;approval=consentKey;}} />
            <span class="grow">
              {#if calls===1 && todo.some(r=>r.generated.job?.retry?.kind==='variant_set')}
                {m.scene_retry_dark_off({provider})}
              {:else}
                {astra?m.scene_consent({count:calls}):m.batch_consent({provider,count:calls})}
              {/if}
              {m.scene_finish({provider})}
            </span>
          </label>
        {:else}
          <button class="secondary-btn" onclick={connect}>{m.rimg_access_choose()}</button>
        {/if}
      {/if}
      <footer class="line">
        {#if !all && !review && guided && !rows.some(r=>r.photo)}<button class="text-btn" onclick={guided}>{m.rimg_step_photo()}</button>{/if}
        {#if review && selected.length}
          <button class="secondary-btn" onclick={()=>{review=false;consent=false;void scrollUp();}}>{m.rimg_way_back()}</button>
        {/if}
        {#if !review && ready.length && !todo.length}
          <button class="primary-btn" disabled={!!loose.length} onclick={()=>{review=true;if(!all)detail=ready[0].id;void scrollUp();}}>{m.sys_preview()}</button>
        {:else if !review || todo.length}
          <button class:primary-btn={!review || !ready.length} class:secondary-btn={review && !!ready.length} disabled={!canStart} onclick={run}>
            {review?(stopped?m.dev_timer_resume():m.weather_ui_retry()):all&&!localOnly&&!roomIds?.length?m.batch_create():m.sys_preview()}{all?' · '+todo.length:''}
          </button>
        {/if}
        {#if localOnly && review && ready.length}
          <button class="secondary-btn" onclick={onclose}>{m.rimg_close()}</button>
        {:else if review && ready.length}
          <button class="primary-btn" onclick={save}>{m.batch_apply()} · {ready.length}</button>
        {:else if review && finished.length}
          <button class="primary-btn" onclick={onclose}>{m.rimg_done()}</button>
        {/if}
      </footer>
    {/if}
  {/if}
</section>

<style>
  .lighting-status {display:grid;justify-items:center;gap:var(--space-3);padding-block:var(--space-6)}
  .lighting-status h3 {margin:0}
  .lighting-status .primary-btn {background:var(--color-accent-warm);color:var(--color-text-on-accent)}
  .room-batch,.info {display:grid;min-width:0;gap:var(--space-3)}
  .line {display:flex;align-items:center;gap:var(--space-2);flex-wrap:wrap}
  .grow {flex:1;min-width:min(100%,calc(var(--space-8)*4));overflow-wrap:anywhere}
  .grid {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,calc(var(--space-8)*5)),1fr));gap:var(--space-3)}
  article {display:flex;align-items:stretch;min-width:0;overflow:hidden;border-radius:var(--radius-lg);border:1px solid var(--image-workspace-border);background:var(--image-workspace-control)}
  article.working {border-color:var(--color-accent-warm)}
  article.chosen {background:var(--image-workspace-selected)}
  .info {align-content:center;gap:var(--space-1);padding:var(--space-3);overflow-wrap:anywhere}
  .thumbnail,.empty {width:36%;max-width:calc(var(--space-8)*7);min-height:calc(var(--touch-min)*3);padding:0;flex:none;position:relative;background:var(--image-workspace-control);color:inherit;cursor:pointer}
  .single {width:min(100%,calc(var(--space-8)*23));margin:auto}
  .single .thumbnail {width:55%;aspect-ratio:106/75}
  .single .empty {width:100%}
  .single .empty+.info {display:none}
  .consent {padding:var(--space-3);border:1px solid var(--image-workspace-border);border-radius:var(--radius-lg)}
  figure {margin:0}
  figcaption {margin-top:var(--space-2)}
  .gallery article {flex-direction:column}
  .gallery .thumbnail {width:100%;max-width:none;aspect-ratio:106/75;min-height:0}
  .gallery .thumbnail img {object-fit:contain}
  .gallery .info {padding-block:var(--space-2)}
  .gallery .info .line {justify-content:space-between}
  .thumbnail:disabled {opacity:1;cursor:default}
  .thumbnail img {position:absolute;inset:0;height:100%;object-fit:cover}
  .empty {display:grid;justify-items:center;align-content:center;gap:var(--space-2)}
  .text-btn {text-align:left;background:transparent;padding:0;color:inherit;font:inherit;font-size:var(--text-sm);text-decoration:underline;cursor:pointer}
  .unassigned img {width:calc(var(--space-8)*3);border-radius:var(--radius-md)}
  img,progress {display:block;width:100%}
  select {min-height:var(--touch-min);max-width:100%;background:var(--color-surface-2);color:var(--color-text-primary);border-radius:var(--radius-md);padding:var(--space-2)}
  input,progress {accent-color:var(--color-accent-warm)}
  input[type=checkbox] {width:var(--space-5);height:var(--space-5);flex:none}
  p,small {margin:0;line-height:1.45}
  small {font-size:var(--text-sm)}
  [role=alert],.difference {color:var(--color-accent-warm)}
  footer {justify-content:flex-end;position:sticky;bottom:0;background:var(--image-workspace-panel);border-radius:var(--radius-lg);padding:var(--space-2)}
  @media(max-width:760px){
    footer button.primary-btn {flex:1}
    .single article {flex-direction:column}
    .single .thumbnail {width:100%;max-width:none}
    .unassigned img {width:calc(var(--space-8)*2)}
    .unassigned .grow {min-width:0}
  }
</style>
