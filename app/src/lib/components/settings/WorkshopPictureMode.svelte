<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { m } from '../../../paraglide/messages.js';
  import { onMount } from 'svelte';
  import { artAsset, pictureAccess, pictureMode, refreshDesigns, refreshPictureAccess, setPictureAccess, useManualPictures } from '../../room-images/scene/art.svelte.ts';
  import { studioEnabled } from '../../room-images/scene/state.svelte.ts';
  import type { RoomImageAccessStatus } from '../../state/room-image-access.ts';
  import RoomImageAccess from './RoomImageAccess.svelte';
  import Icon from '../Icon.svelte';

  let managing=$state(false);
  let checking=$state(false);
  const mode=$derived(pictureMode());
  const connected=$derived(!!mode);
  const expired=$derived(!pictureAccess.manual && pictureAccess.status?.valid===false);
  const title=$derived(mode==='chatgpt'?m.pictures_connected():mode==='api_key'?m.rimg_access_api_key():
    mode==='cloudflare'?m.rimg_access_cloudflare():expired?m.rimg_access_expired():m.pictures_manual());
  onMount(()=>{void refreshPictureAccess();});
  function changed(status:RoomImageAccessStatus) {
    const previous=pictureAccess.status;
    setPictureAccess(status);
    if(status.configured && status.valid!==false && (!previous?.configured || previous.valid===false || previous.mode!==status.mode)){
      useManualPictures(false);
      managing=false;
    }
    void refreshDesigns();
  }
  async function connect(){
    checking=true;
    if(studioEnabled)await refreshDesigns();
    else await refreshPictureAccess();
    checking=false;
    if(studioEnabled?pictureAccess.provider==='chatgpt':pictureAccess.status?.configured && pictureAccess.status.valid!==false){
      useManualPictures(false);
      managing=false;
      void refreshDesigns();
    }else managing=true;
  }
</script>

<section class="picture-mode" aria-label={m.img_provider()}>
  {#if pictureAccess.loaded}
    <div class="summary">
      <div>
        <strong><span class:connected></span>{title}</strong>
        {#if mode==='chatgpt'}<p>{m.pictures_active_hint()}</p>
        {:else if !connected}<p>{pictureAccess.error?m.rimg_access_err_load():expired?m.rimg_access_expired_hint():m.pictures_manual_hint()}</p>{/if}
      </div>
      {#if connected}
        <button type="button" class="secondary-btn pressable" aria-expanded={managing} onclick={()=>managing=!managing}>
          {m.pictures_manage()}<Icon name={managing?'i-chevron-up':'i-chevron-down'} cls="icon icon-sm" />
        </button>
      {/if}
    </div>
    {#if !connected && !managing}
      <div class="example">
        <div class="pair">
          <img src={artAsset('art-previewcomic.png')} alt={m.rimg_before()} />
          <Icon name="i-chevron-right" cls="icon icon-sm" />
          <img src={artAsset('art-previewcanvas.png')} alt={m.rimg_after()} />
        </div>
        <div>
          {#if !pictureAccess.manual || !pictureAccess.status?.configured || pictureAccess.status.mode==='chatgpt'}<p>{m.pictures_active_hint()}</p>{/if}
          <button type="button" class="secondary-btn pressable" disabled={checking} onclick={connect}>
            {checking?m.shell_loading():pictureAccess.manual && pictureAccess.status?.mode==='api_key'?m.rimg_access_api_key():pictureAccess.manual && pictureAccess.status?.mode==='cloudflare'?m.rimg_access_cloudflare():m.pictures_connect()}
          </button>
        </div>
      </div>
    {/if}
    {#if managing}
      <div class="manage">
        {#if connected}
          <p>{m.pictures_device()}</p>
          <button type="button" class="secondary-btn pressable" onclick={()=>{useManualPictures(true);managing=false;}}>{m.pictures_switch()}</button>
        {:else if studioEnabled}
          <p role="status">{m.pictures_offline()}</p>
          <button type="button" class="secondary-btn pressable" onclick={()=>managing=false}>{m.rimg_way_back()}</button>
        {/if}
      </div>
      {#if !studioEnabled}
        <RoomImageAccess onchange={changed} onclose={()=>managing=false} onmanual={()=>{useManualPictures(true);managing=false;}} />
        {#if !connected}<button type="button" class="secondary-btn pressable" onclick={()=>managing=false}>{m.rimg_way_back()}</button>{/if}
      {/if}
    {/if}
  {:else}
    <p role="status">{m.shell_loading()}</p>
  {/if}
</section>

<style>
  .picture-mode {display:grid;gap:var(--space-3);padding:var(--space-4);border-radius:var(--radius-xl);background:var(--color-surface-2)}
  .summary,.example,.manage {display:flex;align-items:center;justify-content:space-between;gap:var(--space-3);flex-wrap:wrap}
  .summary>div,.example>div:last-child,.manage p {flex:1 1 calc(var(--space-8) * 4);min-width:0}
  strong {display:flex;align-items:center;gap:var(--space-2);font-weight:var(--font-weight-semibold);font-size:var(--text-base)}
  strong span {background:var(--color-text-secondary);width:var(--space-2);height:var(--space-2);border-radius:var(--radius-full)}
  strong span.connected {background:var(--color-success)}
  p {margin:var(--space-1) 0 0;color:var(--color-text-secondary);font-size:var(--text-sm);line-height:var(--leading-normal)}
  .picture-mode button {display:inline-flex;min-height:var(--touch-min);gap:var(--space-2);align-items:center;justify-content:center;white-space:normal;
    padding:var(--space-2) var(--space-3);border-radius:var(--radius-lg);font-weight:var(--font-weight-semibold);
    border:1px solid var(--color-border);background:var(--color-surface-1);color:var(--color-text-primary)}
  .example button {margin-top:var(--space-2);color:var(--color-text-primary);border-color:var(--color-accent-warm)}
  .pair {display:flex;gap:var(--space-1);align-items:center;max-width:100%}
  .pair img {min-width:0;width:calc(var(--space-8) * 2);border-radius:var(--radius-md);aspect-ratio:1.55;object-fit:cover}
</style>
