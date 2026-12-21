<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script module lang="ts">
  export type RoomImageEditorPage = 'overview' | 'change' | 'setup' | 'style' | 'correct' | 'devices';
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { onMount } from 'svelte';
  import { IS_DEMO } from '../../demo/recording-mode.ts';
  import { appState } from '../../state/app.svelte.ts';
  import { catalogue, loadDesigns, pictureMode, readyStyles, refreshPictureAccess, styles } from '../../room-images/scene/art.svelte.ts';
  import ArtProgress from '../../room-images/scene/ArtProgress.svelte';
  import ArtGallery from '../../room-images/scene/ArtGallery.svelte';
  import { m } from '../../../paraglide/messages.js';
  import Icon from '../Icon.svelte';
  import { activate, canPreviewRoom, followScene, selection, studioEnabled } from '../../room-images/scene/state.svelte.ts';
  import { needsLighting } from '../../room-images/scene/model.ts';
  import { assetURL } from '../../room-images/scene/render.ts';
  import RoomImageWizard from './RoomImageWizard.svelte';
  import RoomImageLibrary from './RoomImageLibrary.svelte';
  import RoomImageSetup from './RoomImageSetup.svelte';
  import { exploreDesigns } from '../../room-images/scene/upgrade.svelte.ts';
  import { EXTERIOR_HERO_ID } from '../../config/household-config.ts';
  import { normalizeHeroRoom, roomImageAssetUrl } from '../room-hero-assets.ts';
  import { energyAssetUrl } from '../energy-hero-assets.ts';
  import { roomHeroConfig } from '../../state/room-hero-config.svelte.ts';
  import { removeRoomBackground } from '../../state/room-background-client.ts';
  import { openRoomEdit } from '../../state/overlay.svelte.ts';
  import { showScreen } from '../../state/nav.svelte.ts';
  import { energyImageUi } from '../../state/energy-marks.svelte.ts';

  let { roomId, deviceShortcut = false, ondevices, onarrange, onleave, initialAction = null, page = $bindable('overview'), nested = false }: {
    roomId: string; deviceShortcut?: boolean; ondevices?: () => void; onarrange?: () => void; onleave?: () => void;
    initialAction?: 'generate' | 'manual' | 'library' | null; page?: RoomImageEditorPage; nested?: boolean;
  } = $props();
  let wizardOpen = $state(false);
  let manual = $state(false);
  let libraryOpen = $state(false);
  let busy = $state(false);
  let message = $state<string | null>(null);
  let error = $state(false);
  let restoreConfirm = $state(false);
  const exterior = $derived(roomId === EXTERIOR_HERO_ID);
  const title = $derived(exterior ? m.room_background() : m.img_and_style());
  const changeTitle = $derived(exterior ? m.img_change() : m.img_adjust());
  const config = $derived(roomHeroConfig(roomId));
  $effect(()=>{
    if(!exterior)return followScene(roomId,config?.assetId);
  });
  const active=$derived(!exterior?selection(roomId):null);
  let upgradeOpen=$state(false);
  const localWorkshop=$derived(studioEnabled && import.meta.env.VITE_DEMO==='1');
  const guided=$derived(localWorkshop || !IS_DEMO);
  onMount(()=>{void refreshPictureAccess();});
  let editScene=$state<'light'|'devices'>();
  function adjust(section:'light'|'devices'){
    if(localWorkshop)page=section==='light'?'correct':'devices';
    else {editScene=section;upgradeOpen=true;}
  }
  onMount(() => { if (deviceShortcut) adjust('devices'); });
  let gallery=$state(false);
  const master=$derived(active?.scene.master);
  const assetId=$derived(localWorkshop?master:config?.assetId);
  const available=$derived(master?readyStyles(master,assetId):[]);
  const asset=$derived(catalogue.assets.find(row=>row.assetId===assetId));
  const canCreate=$derived(!!catalogue.provider && !!asset && asset.ready.length+asset.pending.length<styles.length-1);
  const roomName=$derived(appState.rooms.find(room=>room.id===roomId)?.name??roomId);
  $effect(()=>{
    const id=master, key=assetId;
    if(guided && id && key)untrack(()=>void loadDesigns(id,key));
  });
  const previewUrl = $derived(active?assetURL(active.scene.master):config ? roomImageAssetUrl(config.assetId, 'light.avif') : defaultUrl());
  function defaultUrl(): string {
    return exterior ? energyAssetUrl({ baseUrl: import.meta.env.BASE_URL, sun: { day: true }, fallbackTheme: 'light' })
      : `${import.meta.env.BASE_URL}hero/${normalizeHeroRoom(roomId)}-light.avif`;
  }
  $effect(() => {
    if (!initialAction) return;
    page = 'change';
    if (initialAction === 'library') libraryOpen = true;
    else { manual = initialAction === 'manual'; wizardOpen = true; }
  });
  function generate(external: boolean) { manual = external; wizardOpen = true; }
  function setup() {
    if (exterior) page = 'setup';
    else if (ondevices) ondevices();
    else { onleave?.(); openRoomEdit(roomId, 'immersion'); }
  }
  function arrange() {
    if (onarrange) onarrange();
    else { energyImageUi.arrangeRequested = true; onleave?.(); showScreen('energy'); }
  }
  async function restore() {
    if (!restoreConfirm) { restoreConfirm = true; return; }
    busy = true; message = null; error = false;
    try { await removeRoomBackground(roomId); message = m.room_background_restored(); restoreConfirm = false; }
    catch (failure) { error = true; message = failure instanceof Error ? failure.message : m.room_background_failed(); }
    finally { busy = false; }
  }
</script>

<section class="image-editor" aria-label={title}>
  {#if import.meta.env.DEV && import.meta.env.ROOM_SCENE && active && (page==='correct'||page==='devices')}
    {#if !nested}<button class="image-back pressable" onclick={()=>page='overview'}><Icon name="i-chevron-left" cls="icon icon-sm" />{title}</button>{/if}
    <h3>{localWorkshop?page==='devices'?m.room_assign_lamps():m.pictures_lights():m.scene_correct()}</h3>
    {#await import('../../room-images/scene/SceneSetup.svelte') then loaded}
      <loaded.default {roomId} correct start={page==='devices'?'devices':'light'} oncancel={()=>page='overview'} />
    {/await}
  {:else}
  {#if page !== 'overview'}
    {#if !nested}<button class="image-back pressable" type="button" onclick={() => page = 'overview'}><Icon name="i-chevron-left" cls="icon icon-sm" />{title}</button>{/if}
    <h3>{page === 'change' ? changeTitle : page === 'style' ? m.img_style() : m.img_setup()}</h3>
  {/if}
  {#if page === 'overview' && guided}
    <div class="workshop-editor">
      <figure class="image-preview">
        <img src={previewUrl} alt={m.room_background_preview()} onerror={event=>{
          const image=event.currentTarget as HTMLImageElement;
          const url=new URL(defaultUrl(),location.href).href;
          if(image.src!==url)image.src=url;
        }} />
      </figure>
      <div class="image-entries">
        {#if asset?.pending.length}<ArtProgress asset={asset.assetId} />{/if}
        {#snippet entry(icon:string,label:string,action:()=>void)}
          <button type="button" class="image-entry pressable" onclick={action}>
            <Icon name={icon} cls="icon icon-md" /><strong>{label}</strong><Icon name="i-chevron-right" cls="icon icon-sm" />
          </button>
        {/snippet}
        {#if pictureMode() && (!exterior || !localWorkshop)}
          {@render entry('i-image',m.pictures_new(),()=>generate(false))}
        {/if}
        {#if !localWorkshop || exterior || !pictureMode()}
          {@render entry('i-image',m.rimg_manual_upload(),()=>generate(true))}
        {/if}
        {#if !exterior}
          {#if needsLighting(active?.scene) && canPreviewRoom(roomId)}
            {@render entry('i-lightbulb',m.scene_setup_now(),()=>upgradeOpen=true)}
          {:else if available.length>1 || canCreate}
            {@render entry('i-palette-outline',available.length>1?m.pictures_gallery():m.art_create(),()=>gallery=true)}
          {/if}
          {#if active}
            {@render entry('i-lightbulb',m.pictures_lights(),()=>adjust('light'))}
            {@render entry('i-cursor-default-click',m.room_assign_lamps(),()=>adjust('devices'))}
          {/if}
          {#if !localWorkshop || !active}
            {@render entry('i-cursor-default-click',m.img_setup(),setup)}
          {/if}
        {:else}
          {@render entry('i-cursor-default-click',m.img_setup(),setup)}
        {/if}
        {@render entry('i-image-multiple',m.pictures_library(),()=>libraryOpen=true)}
        {#if !localWorkshop && active && !needsLighting(active.scene)}
          {@render entry('i-restore',m.scene_try_local(),()=>upgradeOpen=true)}
        {:else if localWorkshop && active?.upgraded}
          {@render entry('i-restore',m.scene_restore_previous(),()=>activate(roomId,null))}
        {/if}
      </div>
    </div>
    {#if gallery && master && assetId}
      <ArtGallery scoped {master} offered={available} assets={[assetId]} {canCreate}
        heading={available.length>1?roomName+' · '+m.art_gallery():m.pictures_style_one({room:roomName})} onclose={()=>gallery=false}/>
    {/if}
  {:else if page === 'overview'}
    <div class="image-entries">
      <button class="image-entry pressable" type="button" onclick={() => page = 'change'}><Icon name="i-image" cls="icon icon-md" /><span><strong>{changeTitle}</strong><small>{m.img_change_hint()}</small></span><Icon name="i-chevron-right" cls="icon icon-md" /></button>
      {#if !exterior && canPreviewRoom(roomId) && (!localWorkshop || needsLighting(active?.scene))}
        <button class="image-entry pressable" type="button" onclick={()=>upgradeOpen=true}>
          <Icon name="i-lightbulb" cls="icon icon-md" />
          <span><strong>{needsLighting(active?.scene)?m.scene_setup_now():m.scene_try_local()}</strong><small>{needsLighting(active?.scene)?m.scene_setup_missing():m.scene_upgrade_hint()}</small></span>
          <Icon name="i-chevron-right" cls="icon icon-md" />
        </button>
      {/if}
      {#if localWorkshop && active?.upgraded}
        <button class="image-entry pressable" type="button" onclick={()=>activate(roomId,null)}>
          <Icon name="i-restore" cls="icon icon-md" /><strong>{m.scene_restore_previous()}</strong>
        </button>
      {/if}
      {#if studioEnabled && active}
        <button class="image-entry pressable" type="button" onclick={()=>page='correct'}><Icon name="i-cursor-default-click" cls="icon icon-md" /><span><strong>{m.scene_correct()}</strong><small>{m.studio_pins()} · {m.rimg_object_window()} · {m.room_devices()}</small></span><Icon name="i-chevron-right" cls="icon icon-md" /></button>
      {:else}
        <button class="image-entry pressable" type="button" onclick={setup}><Icon name="i-cursor-default-click" cls="icon icon-md" /><span><strong>{m.img_setup()}</strong><small>{m.img_setup_hint()}</small></span><Icon name="i-chevron-right" cls="icon icon-md" /></button>
      {/if}
      {#if !exterior}<button class="image-entry pressable" type="button" onclick={() => page = 'style'}><Icon name="i-palette-outline" cls="icon icon-md" /><span><strong>{m.img_style()}</strong><small>{m.img_style_hint()}</small></span><Icon name="i-chevron-right" cls="icon icon-md" /></button>{/if}
    </div>
  {:else if page === 'change'}
    <div class="image-choices">
      <button type="button" class="image-choice pressable" onclick={() => generate(false)}><Icon name="i-auto-fix" cls="icon icon-md" /><strong>{m.img_illustrate()}</strong><span>{m.img_illustrate_hint()}</span></button>
      <button type="button" class="image-choice pressable" onclick={() => generate(true)}><Icon name="i-image" cls="icon icon-md" /><strong>{m.img_use_photo()}</strong><span>{m.img_use_photo_hint()}</span></button>
      <button type="button" class="image-choice pressable" onclick={() => libraryOpen = true}><Icon name="i-image-multiple" cls="icon icon-md" /><strong>{m.img_from_library()}</strong><span>{m.img_from_library_hint()}</span></button>
    </div>
    <p class="image-hint">{m.img_keep_current()}</p>
  {:else if page === 'setup'}
    <RoomImageSetup {roomId} onarrange={arrange} />
  {:else if !exterior}
    <p class="image-hint">{m.design_light_only()}</p>
    <button class="primary-btn pressable" onclick={()=>exploreDesigns(canPreviewRoom(roomId)?roomId:'')}>{m.design_discover()}</button>
  {/if}

  {#if page === 'overview'}
    {#if !guided}<figure class="image-preview"><img src={previewUrl} alt={m.room_background_preview()} onerror={(event) => { const image = event.currentTarget as HTMLImageElement; const fallback = new URL(defaultUrl(), location.href).href; if (image.src !== fallback) image.src = fallback; }} /><figcaption>{!exterior && canPreviewRoom(roomId) ? needsLighting(active?.scene) ? m.scene_setup_missing() : m.scene_setup_complete() : config ? m.room_background_custom() : m.room_background_default()}</figcaption></figure>{/if}
    {#if config}<button class="image-back pressable" type="button" disabled={busy} onclick={restore}>{restoreConfirm ? m.img_restore_confirm() : m.room_background_restore()}</button>{/if}
  {/if}
  {#if busy}<p role="status">{m.room_background_saving_hint()}</p>{:else if message}<p class:is-error={error} role="status">{message}</p>{/if}
  {/if}
</section>
{#if upgradeOpen}<RoomImageWizard open {roomId} upgrade batch {editScene} initialWay="manual" onclose={() => {upgradeOpen=false;editScene=undefined;}} />{/if}
{#if wizardOpen}<RoomImageWizard open {roomId} singlePhoto={manual && (localWorkshop || (!config && !exterior))} batch={!manual && !exterior} initialWay={manual ? 'manual' : 'auto'} onclose={() => wizardOpen = false} />{/if}
{#if libraryOpen}<RoomImageLibrary open targetRoomId={roomId} onclose={() => libraryOpen = false} onassigned={() => libraryOpen = false} />{/if}

<style>
  .workshop-editor {display:grid;gap:var(--space-4);grid-template-columns:repeat(auto-fit,minmax(min(100%,calc(var(--space-8) * 5)),1fr));align-items:start}
  .workshop-editor .image-preview img {max-height:calc(var(--space-8) * 5);object-fit:contain;background:none}
  .workshop-editor .image-entries {gap:var(--space-2)}
  .workshop-editor .image-entry {padding:var(--space-3);min-height:var(--touch-min)}
  .workshop-editor .image-entry strong {flex:1}
  .image-editor { display: grid; gap: var(--space-4); color: var(--color-text-primary); }
  h3 { margin: 0; font-size: var(--text-lg); }
  .image-entries { display: grid; gap: var(--space-3); }
  .image-entry { display: flex; gap: var(--space-3); align-items: center; width: 100%; padding: var(--space-4); border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface-2); color: var(--color-text-primary); font: inherit; text-align: left; cursor: pointer; }
  .image-entry > span { display: grid; gap: var(--space-1); flex: 1; }
  .image-choices { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(var(--space-8) * 4)), 1fr)); gap: var(--space-3); }
  .image-choice { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-3); padding: var(--space-4); border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface-2); color: var(--color-text-primary); font: inherit; text-align: left; cursor: pointer; }
  .image-choice:first-child { border-color: var(--color-accent-warm); }
  .image-choice span, .image-hint, small { color: var(--color-text-secondary); font-size: var(--text-sm); }
  .image-back { display: inline-flex; gap: var(--space-2); align-items: center; justify-self: start; min-height: var(--touch-min); border: 0; background: none; color: var(--color-text-primary); font: inherit; cursor: pointer; }
  .image-preview { margin: 0 auto; max-width: calc(var(--space-8) * 15); overflow: hidden; border-radius: var(--radius-lg); background: var(--color-surface-2); }
  .image-preview img { display: block; width: 100%; max-height: 40dvh; object-fit: contain; }
  figcaption { padding: var(--space-2) var(--space-3); font-size: var(--text-sm); }
  .image-hint { margin: 0; }
  .is-error { color: var(--color-error); }
</style>
