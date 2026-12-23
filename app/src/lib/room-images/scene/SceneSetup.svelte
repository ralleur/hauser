<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import '../../../styles/room-setup-controls.css';
  import type { ArtStyle } from './art.svelte.ts';
  import { onMount, untrack } from 'svelte';
  import { m } from '../../../paraglide/messages.js';
  import Icon from '../../components/Icon.svelte';
  import { bindingsFor, inspectImage, objectName as name, type Prepared } from './prepare.ts';
  import { runtime } from '../../adapter/runtime.svelte.ts';
  import type { CoverValue,LightValue } from '../../adapter/types.ts';
  import { coverStateLabel } from '../../state/device-labels.ts';
  import { initialFrame, type Bindings, type Scene } from './model.ts';
  import { bindingIssues } from './link.ts';
  import { activate, devicesIn, liveFrame, selection, publishScene, restoreScene } from './state.svelte.ts';
  import { roomImageAssetUrl } from '../../components/room-hero-assets.ts';
  import { analyze, bake } from './client.ts';
  import { assetURL } from './render.ts';
  import SceneEditor from './SceneEditor.svelte';
  import SceneView from './SceneView.svelte';
  import RoomLightScale from '../../components/settings/RoomLightScale.svelte';

  let { roomId, roomName, upgrade=false, previewStyle, analyzeCurrent=false, original=null, prepared, onapply, onpreview, onchanged, changing=$bindable(false), single=false, correct=false, start='light', oncancel }: {
    roomName?:string; upgrade?:boolean; previewStyle?:ArtStyle; onchanged?:(restored:boolean)=>void; changing?:boolean;
    onpreview?:(value:Prepared)=>void;
    start?:'light'|'devices';oncancel?:()=>void;
    roomId:string;analyzeCurrent?:boolean;original?:File|null;prepared?:Prepared;single?:boolean;correct?:boolean;onapply?:(value:Prepared)=>void;
  }=$props();
  let comparison=$state.raw<{before:Scene;master:string}>();
  let scene=$state.raw<Scene>();
  let draft=$state.raw<Scene>();
  let bindings=$state<Bindings>({});
  let editing=$state(false),failed=$state(false),ready=$state(false),saved=$state(false);
  let progress=$state(''),timing=$state(''),warning=$state(false);
  let editor=$state<'light'|'devices'>(untrack(()=>start));
  let view=$state<'day'|'off'|'on'|'live'>('live');
  let solo=$state('');
  const local=$derived(prepared?.local);
  let confirm=$state.raw<((signal:AbortSignal)=>Promise<void>|void)>();
  let restoring=$state(false), closed=$state(0);
  let confirmation=$state<HTMLDivElement>();
  let painted=$state<ArtStyle>();
  let paintFailed=$state(false);
  let workshopReview=$state(false);
  const activation=$derived(upgrade && (workshopReview || (!!confirm && !restoring)));
  function focusStep(node:HTMLElement) {
    node.closest('.room-image-wizard')?.scrollTo({top:0});
    node.focus({preventScroll:true});
  }
  $effect(()=>{if(confirm)confirmation?.scrollIntoView({block:'nearest'});});
  let draftBindings=$state.raw<Bindings>();
  const modes={day:m.rimg_manual_v_light,off:m.rimg_manual_v_dark_off,on:m.rimg_manual_v_dark,live:m.studio_live};
  function preview(s:Scene,links=bindings) {
    if(view==='live')return liveFrame(roomId,s,links);
    const frame=initialFrame(s,false);
    frame.sky='clear';
    frame.day.level=view==='day'?100:12;
    if(view==='on'){
      const live=liveFrame(roomId,s,links);
      for(const id of Object.keys(frame.lights))
        if(!solo || links[id]?.entityId===solo)frame.lights[id]={...live.lights[id],level:100};
    }
    for(const [id,shade] of Object.entries(frame.shades)) {
      shade.type=links[id]?.type??'none';
      shade.closed=closed;
    }
    return frame;
  }
  let controller=new AbortController();
  const devices=$derived(devicesIn(roomId));
  const active=$derived(selection(roomId));
  const localWorker=location.hostname==='127.0.0.1' || !!document.querySelector('meta[name=hauser-local-scene]');
  const issues=$derived(scene && bindingIssues(scene,bindings,devices));
  const conflicts=$derived(issues?.conflicts);
  const linked=$derived(devices.filter(d=>!d.cover && scene?.lights.some(l=>bindings[l.id]?.entityId===d.id)));
  const assigned=$derived(!!scene && !!scene.lights.length && !conflicts?.size &&
    scene.lights.every(l=>devices.some(d=>!d.cover && d.id===bindings[l.id]?.entityId)) &&
    scene.windows.every(w=>bindings[w.id]?.type==='none' ? !bindings[w.id]?.entityId :
      devices.some(d=>d.cover && d.id===bindings[w.id]?.entityId)));
  const canActivate=$derived(assigned && !!scene && (!local?.before || JSON.stringify(scene)!==JSON.stringify(local.before.scene) ||
      [...scene.lights,...scene.windows].some(o=>bindings[o.id]?.entityId!==local.before?.bindings[o.id]?.entityId ||
        bindings[o.id]?.type!==local.before?.bindings[o.id]?.type)));
  function show(next:Scene) {
    const old=draftBindings??(scene?.master===next.master?$state.snapshot(bindings):$state.snapshot(prepared?.bindings));
    draftBindings=undefined;
    const map=bindingsFor(roomId,next,old,false,!!local);
    solo='';
    ready=false;painted=undefined;failed=false;saved=false;bindings=map;draft=undefined;
    scene=next;
  }
  async function job(action:(signal:AbortSignal)=>Promise<void>) {
    controller.abort();controller=new AbortController();
    const signal=controller.signal;
    failed=false;timing='';progress=m.shell_loading();
    try { await action(signal); }
    catch {if(!signal.aborted)failed=true;}
    finally {if(!signal.aborted)progress='';}
  }
  async function render(next:Scene,signal:AbortSignal) {
    if(editing)view='on';
    draft=next;editing=false;ready=false;
    const start=performance.now();
    const step=(n:number)=>progress=m.studio_render()+' · '+(n+1)+' / '+next.lights.length;
    const complete=local ? await local.render(next,scene!,signal,step) : await bake(next,signal,step,scene);
    signal.throwIfAborted();
    timing+=(timing?' · ':'')+m.studio_render()+' '+Math.round(performance.now()-start)+' ms';
    show(complete);
  }
  function process(file?:Blob) {
    draft=undefined;draftBindings=undefined;comparison=undefined;warning=false;
    void job(async signal=>{
      progress=m.studio_auto();
      const result=await inspectImage(roomId,signal,file,analyzeCurrent);
      timing=m.studio_auto()+' '+result.ms+' ms';
      warning=result.closed;
      if(!file)await compareOriginal(result.scene,signal);
      const known=selection(roomId,result.scene.master);
      if(known)show(known.scene);
      else if(result.scene.source==='hauser')show(result.scene);
      else await render(result.scene,signal);
    });
  }
  async function compareOriginal(master:Scene,signal:AbortSignal) {
    if(!original)return;
    // The perspective may have changed. Never reuse original coordinates.
    try {
      const input=await analyze(original,signal);
      timing+=(timing?' · ':'')+m.rimg_before()+' '+input.ms+' ms';
      comparison={before:input.scene,master:master.master};
    } catch {
      signal.throwIfAborted();
      warning=true;
    }
  }
  async function persist(value:Scene|null) {
    await job(async signal=>{
      const commit=await publishScene(roomId,value,bindings,signal);
      if(commit)await commit(signal);
      else activate(roomId,value,bindings);
      saved=!!value;
    });
  }
  function preflight() {
    if(!ready || !(canActivate || previewStyle && assigned) || !scene || progress)return;
    if(previewStyle){save();return;}
    if(!local) { workshopReview=upgrade;return; }
    const source=local, next=scene;
    void job(async signal=>{
      confirm=await publishScene(roomId,next,$state.snapshot(bindings),signal,source.assetId,source);
    });
  }
  function commitChange() {
    const action=confirm;
    if(!action || changing || (!restoring && !canActivate))return;
    changing=true;
    confirm=undefined;
    void job(async signal=>{
      try {
        await action(signal);
        onchanged?.(restoring);
      } finally {changing=false;restoring=false;}
    });
  }
  function save() {
    if(!ready||!scene||conflicts?.size||draft||progress)return;
    if(onapply){onapply({scene,bindings:$state.snapshot(bindings),warning,local});return;}
    if(local)return;
    void persist(scene);
  }
  function cancel() {controller.abort();progress='';}
  function feedback(id:string,cover:boolean) {
    const v=runtime.merged(id) as CoverValue & LightValue|undefined;
    if(!v||runtime.connectionStatus!=='connected'||v.available===false)return m.studio_offline();
    if(cover) return coverStateLabel(v.on,v.moving)+(v.measuredPosition!=null?' · '+v.measuredPosition+' %':'');
    return v.on?(v.brightness??100)+' %':m.dev_off_short();
  }
  onMount(()=>{
    if(prepared) {
      warning=prepared.warning;
      show($state.snapshot(prepared.scene));
      // Without a marked source the two preview panes would be identical.
      if(upgrade && !prepared.scene.lights.length)editing=true;
      view='on';
    } else if(active && !analyzeCurrent)show(active.scene);
    else process();
    if(correct && active)editing=true;
    return ()=>controller.abort();
  });
</script>

<section class="scene-setup room-setup" class:upgrade>
  {#if local && !editing && !progress}
    {#if confirm && !activation}
      <div class="confirmation" bind:this={confirmation} role="group" aria-label={roomName}>
        <strong>{roomName} · {restoring?m.scene_restore_previous():m.studio_save()}</strong>
        <small>{restoring?m.scene_restore_hint():m.scene_confirm_hint()}</small>
        <div class="line">
          <button class="secondary-btn" onclick={()=>{confirm=undefined;restoring=false;}}>{m.setup_cancel()}</button>
          <button class="primary-btn" disabled={!restoring&&!canActivate} onclick={commitChange}>{restoring?m.scene_restore_previous():m.studio_save()}</button>
        </div>
      </div>
    {:else if !upgrade && local.canRestore}
      <button class="secondary-btn" onclick={()=>{
        const source=local!;
        restoring=true;
        confirm=signal=>restoreScene(roomId,source,signal);
      }}>{m.scene_restore_previous()}</button>
    {/if}
  {/if}
  {#if editing && (draft||scene)}
    <SceneEditor scene={(draft??scene)!} {roomId} local={!!local} bindings={draftBindings??bindings} start={editor}
      apply={(s,b)=>{draftBindings=b;void job(signal=>render(s,signal));}} close={()=>{if(oncancel)oncancel();else {editing=false;draft=undefined;draftBindings=undefined;failed=false;}}} />
  {:else if scene && !draft && !(upgrade && restoring)}
    {#if upgrade}
      <div class="line step-head">
        {#key activation}
          <h3 tabindex="-1" use:focusStep>{#if !previewStyle}<span>{activation?2:1} / 2</span>{/if} {activation?m.scene_activate():m.sys_preview()}</h3>
        {/key}
        {#if !activation && scene.lights.length}
          <select aria-label={m.sys_preview()} disabled={!!progress} value={solo||view} onchange={event=>{
            const value=event.currentTarget.value;
            solo=value in modes?'':value;
            view=solo?'on':value as keyof typeof modes;
          }}>
            {#each Object.entries(modes).filter(([key])=>!local || key!=='live') as [key,title]}
              <option value={key}>{title()}</option>
            {/each}
            {#if !conflicts?.size && linked.length>1}
              <optgroup label={m.studio_pins()}>
                {#each linked as d}<option value={d.id}>{d.name}</option>{/each}
              </optgroup>
            {/if}
          </select>
        {/if}
      </div>
    {:else}
      <div class="line preview-modes room-group" role="group" aria-label={m.sys_preview()}>
        {#each Object.entries(modes).filter(([key])=>!local || key!=='live') as [key,title]}
          <button class="secondary-btn" aria-pressed={view===key&&!solo} onclick={()=>{solo='';view=key as keyof typeof modes;}}>{title()}</button>
        {/each}
      </div>
    {/if}
    <div class:pair={!!local || upgrade} class:activation style:--ratio={scene.width/scene.height}>
    {#if (local || upgrade) && !activation}
      <div class="picture">
        <strong>{m.studio_current()}</strong>
        <div class="preview" style:aspect-ratio={scene.width/scene.height}>
          {#if local?.before}
            <SceneView scene={local.before.scene} frame={preview(local.before.scene,local.before.bindings)} />
          {:else if !local && active}
            <SceneView scene={active.scene} frame={preview(active.scene,active.bindings)} />
          {:else if local}
            <img src={roomImageAssetUrl(local.assetId,view==='day'?'light.avif':view==='off'?'dark-off.avif':'dark.avif')} alt={m.studio_current()} />
          {:else}
            <img src={import.meta.env.BASE_URL+'hero/'+roomId+'-'+(view==='day'?'light':view==='off'?'dark-off':'dark')+'.avif'} alt={m.studio_current()} />
          {/if}
        </div>
      </div>
    {/if}
    <div class="picture">
    {#if upgrade}
      {#if !activation}<strong>{m.scene_new_light()}</strong>{/if}
    {:else if local}<strong>{m.scene_draft()}</strong>{/if}
    <div class="preview" style:aspect-ratio={scene.width/scene.height}>
      {#key scene}
        <SceneView {scene} frame={preview(scene)} {previewStyle} asset={local?.assetId}
          artMaster={previewStyle?scene.master:undefined}
          onstyle={ok=>{painted=ok?previewStyle:undefined;paintFailed=!ok;}} onready={ok=>{
          ready=ok;failed=!ok;
          if(ok && local && scene)onpreview?.({scene,bindings:$state.snapshot(bindings),warning,local});
        }} />
      {/key}
    </div>
    </div>
    </div>
    {#if !activation && scene.lights.length}<RoomLightScale />{/if}
    {#if local && !activation && view!=='live' && scene.windows.some(w=>bindings[w.id]?.type!=='none')}
      <label class="line">{m.studio_shades()}
        <input type="range" min="0" max="100" bind:value={closed} />{closed} %
      </label>
    {/if}
    {#if upgrade}
      {#if activation}
        {#if linked.length}<strong class="lamp-names">{linked.map(d=>d.name).join(' · ')}</strong>{/if}
        <p>{m.scene_confirm_hint()}</p>
      {:else}
        <small>{m.scene_upgrade_hint()}</small>
        {#if previewStyle && painted!==previewStyle}
          <small role="status">{paintFailed?m.img_style_unavailable():m.shell_loading()}</small>
        {/if}
        {#if warning}<small class="warning">{m.studio_check()}</small>{/if}
        {#if issues?.missing.length}<small class="warning">{m.scene_no_point()} · {issues.missing.map(d=>d.name).join(', ')}</small>{/if}
        {#if conflicts?.size}
          <p role="alert">{m.studio_conflict()} {devices.filter(d=>conflicts?.has(d.id)).map(d=>d.name).join(', ')}</p>
        {:else if !assigned && scene.lights.length}
          <small class="warning">{m.scene_no_device()} · {issues?.open.map(o=>name(o.id,'frame' in o?scene!.windows.indexOf(o):scene!.lights.indexOf(o),'frame' in o)).join(', ')}</small>
        {/if}
      {/if}
    {:else if !correct}<small>{m.studio_local()}</small>{/if}
    {#if !upgrade && !conflicts?.size}
      <div class="line preview-modes room-group">
        {#each linked as d}
          <button class="secondary-btn" aria-pressed={solo===d.id} onclick={()=>{solo=d.id;view='on';}}>{d.name}</button>
        {/each}
      </div>
    {/if}
  {/if}
    {#if progress}<p role="status">{progress} {#if !changing}<button onclick={cancel}>{m.setup_cancel()}</button>{/if}</p>{/if}
    {#if failed}<p role="alert">{m.studio_fail()}</p>{/if}
    {#if upgrade && !editing && !restoring && scene && !progress}
      <footer class="line step-actions">
        {#if activation}
          <button class="text-btn" onclick={()=>{confirm=undefined;workshopReview=false;}}>{m.rimg_way_back()}</button>
          <button class="primary-btn" disabled={!ready||!canActivate} onclick={()=>local?commitChange():save()}>{m.studio_save()}</button>
        {:else if draft}
          <button class="text-btn" onclick={()=>{editor='light';editing=true;}}>{m.img_adjust()}</button>
          <button class="primary-btn" onclick={()=>job(signal=>render(draft!,signal))}>{m.weather_ui_retry()}</button>
        {:else}
          {#if local?.canRestore}
            <button class="text-btn" onclick={()=>{
              const source=local!;
              restoring=true;
              confirm=signal=>restoreScene(roomId,source,signal);
            }}>{m.scene_restore_previous()}</button>
          {/if}
          <button class:primary-btn={!canActivate} class:text-btn={canActivate}
            onclick={()=>{editor=scene!.lights.length&&!assigned?'devices':'light';editing=true;}}>
            {!scene.lights.length?m.scene_mark_lamps():!assigned?m.room_assign_lamps():m.img_adjust()}
          </button>
          {#if canActivate || previewStyle && assigned}
            <button class="primary-btn" disabled={!ready||!!previewStyle && painted!==previewStyle} onclick={preflight}>{previewStyle?m.abl_next():m.scene_continue()}</button>
          {/if}
        {/if}
      </footer>
    {:else if !upgrade && !editing && !confirm}
      <section class="config">
        <div class="line">
          {#if localWorker && !prepared && !correct}
          <label class="file secondary-btn"><Icon name="i-camera"/>{m.studio_photo()}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={!!progress}
            onchange={e=>{const f=e.currentTarget.files?.[0];if(f)process(f);e.currentTarget.value='';}}/></label>
          <button class="secondary-btn" disabled={!!progress} onclick={()=>process()}>{m.studio_current()}</button>
          {/if}
          {#if (local||correct||localWorker) && (draft||scene)}<button class="secondary-btn" disabled={!!progress} onclick={()=>{editor='light';editing=true;}}>{m.scene_correct()}</button>{/if}
          {#if draft && !progress}<button onclick={()=>job(signal=>render(draft!,signal))}>{m.studio_render()}</button>{/if}
        </div>
        {#if timing && !prepared && !correct}<p>{timing}</p>{/if}
        {#if comparison && scene && comparison.master===scene.master}
          {@const before=comparison.before}
          <div class="cards comparison">
            {#each [before,scene] as image,i}
              {@const title=i?m.rimg_variant_illustration():m.rimg_before()}
              <article>
                <strong>{title}</strong>
                <img alt={title} src={assetURL(image.master)} />
                <div class="line">
                  <span class:warning={before.lights.length!==scene.lights.length}>{m.studio_pins()} {image.source==='local'&&!image.lights.length?'–':image.lights.length}</span>
                  <span class:warning={before.windows.length!==scene.windows.length}>{m.rimg_object_window()} {image.source==='local'&&!image.windows.length?'–':image.windows.length}</span>
                </div>
              </article>
            {/each}
          </div>
        {/if}
        {#if warning && !prepared}<p class:warning>{m.studio_check()}</p>{/if}
        {#if scene && !draft && !progress}
          {@const objects=[...scene.lights,...scene.windows]}
          {@const open=issues?.open??[]}
          {#if issues?.missing.length}
            <small class="warning">{m.scene_no_point()} · {issues.missing.map(d=>d.name).join(', ')}</small>
          {/if}
          {#if open.length}
            <div class="line">
              <button class="secondary-btn" onclick={()=>{editor='devices';editing=true;}}>{m.studio_review()} · {open.length}</button>
              <small class="warning">{m.scene_no_device()} · {open.map(o=>name(o.id,'frame' in o?scene!.windows.indexOf(o):scene!.lights.indexOf(o),'frame' in o)).join(', ')}</small>
            </div>
          {:else if objects.length}
            <button class="secondary-btn" onclick={()=>{editor='devices';editing=true;}}>{m.studio_review()}</button>
          {/if}
          {#if objects.some(o=>bindings[o.id]?.entityId)}
            <details>
              <summary>{m.room_devices()} · {new Set(Object.values(bindings).map(b=>b.entityId).filter(Boolean)).size}</summary>
              {#each objects as o (o.id)}
                {@const id=bindings[o.id]?.entityId}
                {@const device=devices.find(d=>d.id===id)}
                {#if device}
                  <div class="line mapping">
                    <strong>{name(o.id,'frame' in o?scene.windows.indexOf(o):scene.lights.indexOf(o),'frame' in o)}</strong>
                    <span>{device.name} · {id}</span>
                    <small>{feedback(id,'frame' in o)}</small>
                  </div>
                {/if}
              {/each}
            </details>
          {/if}
          {#if conflicts?.size}<p role="alert">{m.studio_conflict()} {devices.filter(d=>conflicts?.has(d.id)).map(d=>d.name).join(', ')}</p>{/if}
          <div class="line">
            {#if local}
              <button class="primary-btn" disabled={!ready||!canActivate} onclick={preflight}>{m.scene_check_draft()}</button>
            {:else}
              <button class="primary-btn" disabled={!ready||!!conflicts?.size||saved} onclick={save}>{correct?m.settings_rooms_devices_save():prepared&&!single?m.rimg_done():m.studio_save()}</button>
            {/if}
            {#if saved}<span role="status">{m.img_setup_saved()}</span>{/if}
          </div>
        {/if}
        {#if active && !prepared && !correct}
          <div class="line">
            <button class="secondary-btn" onclick={()=>void persist(null)}>{m.studio_disable()}</button>
          </div>
        {/if}
      </section>
    {/if}
</section>
<style>
  .scene-setup,.config {display:grid;gap:var(--space-4);min-width:0;grid-template-columns:minmax(0,1fr)}
  .preview {position:relative;width:min(100%,65dvh);margin:auto;overflow:hidden;border-radius:var(--radius-xl)}
  .preview img {height:100%;object-fit:contain}
  .pair {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,calc(var(--space-8)*6)),1fr));gap:var(--space-3)}
  .picture,.confirmation {display:grid;gap:var(--space-2);min-width:0;text-align:center}
  .confirmation {background:var(--image-workspace-selected);border-radius:var(--radius-lg);justify-items:center}
  .line,.comparison {display:flex;align-items:center;gap:var(--space-2);flex-wrap:wrap}
  .step-head {justify-content:space-between}
  .step-head h3,.upgrade p {margin:0}
  .step-head h3 {display:flex;align-items:center;gap:var(--space-3);font:var(--font-weight-normal) var(--text-xl)/var(--leading-tight) var(--font-family-display)}
  .step-head h3 span {color:var(--color-accent-warm);font:var(--font-weight-semibold) var(--text-sm) var(--font-family);white-space:nowrap}
  .step-head select {max-width:100%;min-height:var(--touch-min);width:auto;border:var(--story-rule) solid var(--glass-border);border-radius:var(--radius-full);font:inherit;padding-inline:var(--space-3);background:var(--glass-face,var(--pill-face));color:var(--color-text-primary)}
  .picture > strong {font-size:var(--text-sm);color:var(--color-text-secondary);font-weight:var(--font-weight-medium)}
  .confirmation {text-wrap:balance;gap:var(--space-3);padding:var(--space-5)}
  .confirmation strong {font:var(--text-lg)/var(--leading-tight) var(--font-family-display)}
  .upgrade .pair {align-items:center}
  .upgrade .preview {width:min(100%,calc(46dvh * var(--ratio)))}
  .upgrade .picture {align-content:center}
  .upgrade p,.lamp-names {text-align:center;overflow-wrap:anywhere}
  .step-actions,.scene-setup > :global(.editor-actions) {
    position:sticky;bottom:0;z-index:1;justify-content:flex-end;
    padding:var(--space-2);background:var(--glass-face,var(--pill-face));border:var(--story-rule) solid var(--pill-border);
    box-shadow:var(--pill-edge);border-radius:var(--radius-2xl);backdrop-filter:var(--glass-blur);-webkit-backdrop-filter:var(--glass-blur);
  }
  .step-actions .text-btn {padding-inline:var(--space-3);color:var(--image-workspace-secondary);cursor:pointer}
  .step-actions .primary-btn {min-height:var(--touch-preferred);padding-inline:var(--space-5)}
  @media(max-width:760px) {
    .upgrade .pair:not(.activation) .preview {width:min(100%,calc(25dvh * var(--ratio)))}
    .step-actions .primary-btn {flex:1}
    .step-actions .text-btn {padding-inline:var(--space-1)}
  }
  .mapping strong {flex:1}
  .preview-modes {justify-content:center}
  .preview-modes:empty {display:none}
  summary {cursor:pointer}
  .mapping {padding-block:var(--space-1);overflow-wrap:anywhere}
  small {text-align:center;color:var(--color-text-secondary)}
  .file {position:relative;cursor:pointer}
  .file input {position:absolute;inset:0;width:100%;opacity:0}
  article {flex:1;min-width:0}
  img {width:100%}
  .warning,[role=alert] {color:var(--color-accent-warm)}
</style>
