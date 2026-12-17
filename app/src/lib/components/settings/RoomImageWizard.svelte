<script lang="ts">
  const sceneWizard = import.meta.env.DEV && import.meta.env.ROOM_SCENE;
  let studioRoom=$state('');
  let studioOriginal=$state<File|null>(null);
  let studioStyle=$state<'hauser-room-v1'|'hauser-scene-v1'|'folk-scene-v1'>(sceneWizard?'hauser-scene-v1':'hauser-room-v1');
  import { bodyPortal } from '../../actions/body-portal.ts';
  import ImageWorkspaceBackground from './ImageWorkspaceBackground.svelte';
  import { nativeBridge } from '../../native/bridge.ts';
  import { onDestroy, tick } from 'svelte';
  import '../../../styles/room-images.css';
  import { m } from '../../../paraglide/messages.js';
  import RoomImageAccess from './RoomImageAccess.svelte';
  import RoomImageManual from './RoomImageManual.svelte';
  import Icon from '../Icon.svelte';
  import { createRoomImageClient, RoomImageClientError, type RoomImageFocus, type RoomImageMimeType, type RoomImageUpload } from '../../state/room-image-client.ts';
  import { createRoomImageWizardController, type RoomImageWizardState } from '../../state/room-image-wizard-state.ts';
  import { getRoomImageAccess, type RoomImageAccessStatus } from '../../state/room-image-access.ts';
  import { appState } from '../../state/app.svelte.ts';
  import { roomHeroConfig } from '../../state/room-hero-config.svelte.ts';
  import { EXTERIOR_HERO_ID } from '../../config/household-config.ts';
  import { IS_DEMO } from '../../demo/recording-mode.ts';
  import { assignRoomImage, loadRoomImageLibrary } from '../../state/room-image-library-client.ts';
  import { setRoomImageStage } from '../../state/room-image-activity.svelte.ts';
  import {
    initialRoomImageFocus,
    projectRoomImageCrop,
    roomImagePhaseLabel,
    viewForRoomImageJob,
    type RoomImageWizardView,
  } from './room-image-wizard-ui.ts';

  /* `roomId` kommt aus dem Raum-Overlay: Wer den Assistenten dort öffnet, hat
     den Raum längst gewählt — dann steht er hier schon in der Auswahl. */
  let { open, roomId = null, roomIds, editScene, singlePhoto=false, batch = false, upgrade = false, chooseOnOpen = false, initialWay = null, onclose, onassigned }:
    { open: boolean; editScene?:'light'|'devices'; singlePhoto?:boolean; roomIds?:string[]; batch?: boolean; upgrade?: boolean; roomId?: string | null; chooseOnOpen?: boolean; initialWay?: 'auto' | 'manual' | null; onclose: () => void; onassigned?: () => void } = $props();

  const controller = createRoomImageWizardController({ api: createRoomImageClient() });
  let wizardState = $state<RoomImageWizardState>(controller.state());
  let view = $state<RoomImageWizardView>('upload');
  let dialog = $state<HTMLElement>();
  let previouslyFocused: HTMLElement | null = null;
  let fileInput = $state<HTMLInputElement>();
  let captureInput = $state<HTMLInputElement>();
  let file: File | null = $state(null);
  let objectUrl = $state<string | null>(null);
  let upload = $state<RoomImageUpload | null>(null);
  let uploadBusy = $state(false);
  let localError = $state<string | null>(null);
  let zoom = $state(1);
  let centerX = $state(0.5);
  let centerY = $state(0.5);
  /* Der Bildausschnitt bleibt mittig: die Perspektivkorrektur veraendert das
     Motiv ohnehin, wer etwas anderes will, macht ein neues Foto. */
  const focus: RoomImageFocus = initialRoomImageFocus();
  /* Beispielbilder aus dem Projekt: sie zeigen im leeren Zustand, worauf der
     Assistent hinauslaeuft, und liegen in jedem Build unter public/. */
  const ASSET_BASE = import.meta.env.BASE_URL;
  const candidateCount = 1 as const; // 1 Stilvariante + Komposition = 2 Kandidaten

  let consentConfirmed = $state(false);
  let selectedCandidateId = $state<string | null>(null);
  let finalCostConfirmed = $state(false);
  let finishingConfirmed = $state(false);
  let retryConfirmed = $state(false);
  let fullscreenUrl = $state<string | null>(null);
  /* Das Ziel überlebt Schließen und Neuladen (R14b-Nachtrag): Die Erzeugung
     dauert Minuten, der Dialog wird zwischendurch zugemacht, und der Auftrag
     kehrt über die Wiederaufnahme zurück — das Ziel muss mitkommen, sonst
     hängt das fertige Set am Ende nirgends. Owner-Befund 2026-09-07. */
  const TARGET_KEY = 'hmi:room-image-target';
  function restoreTarget(): string {
    try { return localStorage.getItem(TARGET_KEY) ?? ''; } catch { return ''; }
  }
  function forgetTarget(): void {
    try { localStorage.removeItem(TARGET_KEY); } catch { /* best-effort */ }
  }
  let assignRoomId = $state('');
  $effect(() => {
    try {
      if (assignRoomId) localStorage.setItem(TARGET_KEY, assignRoomId);
      else localStorage.removeItem(TARGET_KEY);
    } catch { /* best-effort */ }
  });
  let assignBusy = $state(false);
  let assignError = $state<string | null>(null);
  let assignNotice = $state<string | null>(null);
  let wasOpen = false;

  /* Demo: statt eines eigenen Uploads stehen mitgelieferte Beispielfotos zur
     Wahl. Ab dem Zuschnitt ist der Ablauf identisch zum echten Assistenten. */
  let demoSources = $state<{ id: string; label: string; url: string }[]>([]);
  let demoSourceId = $state<string | null>(null);
  if (IS_DEMO) {
    void import('../../demo/demo-room-images.ts').then((demo) => {
      demoSources = demo.demoRoomImageSources();
    });
  }

  const unsubscribe = controller.subscribe((next) => {
    wizardState = next;
    if (next.job) view = viewForRoomImageJob(next.job);
  });

  const cropProjection = $derived(upload ? projectRoomImageCrop(upload.width, upload.height, { zoom, centerX, centerY }) : null);
  const currentPreview = $derived(IS_DEMO ? objectUrl : (wizardState.sourcePreviewUrl ?? objectUrl));
  const capabilityEnabled = $derived(wizardState.capability.public?.enabled === true);
  const busy = $derived(uploadBusy || wizardState.lifecycle === 'loading');
  /* Das Haus von außen ist ein Ziel wie ein Raum (R14): dasselbe Set, dieselbe
     Zuweisung, es landet nur auf dem Energie-Screen statt in einem Raum. */
  const roomOptions = $derived([
    ...appState.rooms.map((room) => ({ id: room.id, name: room.name })),
    { id: EXTERIOR_HERO_ID, name: m.rimg_target_exterior() },
  ]);
  /* Der OpenAI-Zugang ist nur beim ersten Mal ein eigener Schritt. Steht er,
     bleibt im Kopf nur ein Chip, ueber den man ihn wieder aufklappen kann. */
  let accessStatus = $state<RoomImageAccessStatus | null>(null);
  let accessOpen = $state(false);
  let accessLoaded = false;
  /* Der Weg (R55): Wer selbst zeichnet, braucht keinen Zugang — die Wahl
     überlebt das Schließen, bis sie im Kopf über „Weg ändern" fällt. */
  import { pictureAccess, setPictureAccess, useManualPictures, refreshDesigns } from '../../room-images/scene/art.svelte.ts';
  let way = $state<'auto' | 'manual'>(pictureAccess.manual ? 'manual' : 'auto');
  function chooseWay(next: 'auto' | 'manual') {
    way = next;
    accessOpen = false;
    useManualPictures(next==='manual');
  }
  const manualWay = $derived(way === 'manual');
  let batchBusy=$state(false);
  let sceneChanging=$state(false);
  let guided=$state(false);
  let localPreview=$state(false);
  const canPreview=$derived(!IS_DEMO && assignRoomId!==EXTERIOR_HERO_ID && !!roomHeroConfig(assignRoomId));
  const batchMode=$derived(localPreview || (sceneWizard && batch && !guided && !manualWay && roomId!==EXTERIOR_HERO_ID));
  const provider=$derived(accessStatus?.mode==='cloudflare'?'Cloudflare':'OpenAI');
  /* „Konfiguriert" heißt nicht „gültig" (R15, docs/23): Eine abgelaufene
     Anmeldung liegt als Datei vor wie eine frische. Zählte sie hier weiter,
     verschwände der Zugang hinter dem Chip und der nächste Lauf liefe in
     dieselbe Ablehnung. Also gilt nur, was auch trägt. */
  const accessConfigured = $derived(IS_DEMO
    || (accessStatus?.configured === true && accessStatus.valid !== false));
  const showAccess = $derived(!IS_DEMO && (accessOpen || !accessConfigured));
  /* Auf dem Tablet direkt aufnehmen; am Desktop ignoriert der Browser capture
     ohnehin, deshalb dort nur die Dateiauswahl. */
  const canCapture = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

  /* Der Prompt folgt der erprobten Vorlage und wertet diese Felder nicht aus;
     der Contract verlangt sie weiterhin. */
  const roomImageFixedAdjustments = () => ({
    declutter: 'light' as const,
    tone: 'neutral' as const,
    preserveFeatures: ['windows' as const, 'doors' as const, 'built_ins' as const],
  });

  $effect(() => {
    if (open && !wasOpen) {
      previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      resetLocalDraft();
      if (initialWay) way = initialWay;
      if (onassigned) studioStyle = 'hauser-room-v1';
      if (chooseOnOpen && !IS_DEMO && initialWay !== 'manual') { way = 'auto'; accessOpen = true; }
      localPreview=upgrade || (batch && manualWay && !IS_DEMO);
      if(!manualWay) {
        void Promise.all([controller.loadCapability(), controller.loadCapabilityDetails()]);
        if (!IS_DEMO) void loadAccess();
      }
      guided=false;
      if (!batchMode && !manualWay && !onassigned) void controller.resume();
      void tick().then(() => dialog?.focus());
    } else if (!open && wasOpen) {
      controller.close();
      fullscreenUrl = null;
      void tick().then(() => previouslyFocused?.focus());
    }
    wasOpen = open;
  });

  onDestroy(() => {
    unsubscribe();
    controller.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    previouslyFocused?.focus();
  });

  async function loadAccess() {
    try {
      accessStatus = await getRoomImageAccess();
    } catch {
      accessStatus = { configured: false, mode: null, source: null, valid: null };
    }
  }

  function resetLocalDraft() {
    demoSourceId = null;
    file = null;
    upload = null;
    uploadBusy = false;
    localError = null;
    zoom = 1;
    centerX = 0.5;
    centerY = 0.5;
    consentConfirmed = false;
    accessOpen = false;
    accessLoaded = false;
    selectedCandidateId = null;
    finalCostConfirmed = false;
    finishingConfirmed = false;
    retryConfirmed = false;
    assignRoomId = roomId ?? restoreTarget();
    assignBusy = false;
    assignError = null;
    assignNotice = null;
    view = wizardState.job ? viewForRoomImageJob(wizardState.job) : 'upload';
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }

  function requestClose() {
    if(batchBusy || sceneChanging)return;
    studioRoom='';studioOriginal=null;
    onclose();
  }

  function closeOnScrim(event: MouseEvent) {
    if (event.target === event.currentTarget) requestClose();
  }

  function onKeydown(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === 'Escape') {
      event.stopImmediatePropagation();
      event.preventDefault();
      if (fullscreenUrl) fullscreenUrl = null;
      else requestClose();
      return;
    }
    if (event.key !== 'Tab' || !dialog) return;
    const focusable = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable.at(-1)!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function chooseFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const selected = input.files?.[0] ?? null;
    input.value = '';
    await useSelectedFile(selected);
  }

  /* Companion-App: geführte Aufnahme im Querformat mit Overlay und
     Wasserwaage — liefert ein JPEG, das denselben Weg geht wie eine Datei. */
  const guidedCamera = nativeBridge().camera;
  const roomName = $derived(appState.rooms.find((room) => room.id === assignRoomId)?.name ?? '');
  async function captureGuided() {
    if (!guidedCamera || uploadBusy || !capabilityEnabled) return;
    const photo = await guidedCamera.captureRoom(
      roomName,
      [m.rimg_guide_hint_door(), m.rimg_guide_hint_height(), m.rimg_guide_hint_edges()],
      { rotate: m.rimg_guide_rotate(), cancel: m.rimg_guide_cancel() },
    );
    if (!photo) return;
    const bytes = Uint8Array.from(atob(photo), (c) => c.charCodeAt(0));
    await useSelectedFile(new File([bytes], `${roomName || 'raum'}.jpg`, { type: 'image/jpeg' }));
  }

  async function useSelectedFile(selected: File | null) {
    if (!selected || uploadBusy || !capabilityEnabled) return;
    consentConfirmed=false;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type)) {
      localError = m.rimg_err_format();
      return;
    }
    if (selected.size > 12 * 1024 * 1024) {
      localError = m.rimg_err_size();
      return;
    }
    uploadBusy = true;
    localError = null;
    try {
      if (upload) await controller.deleteUpload(upload.uploadId);
      upload = await controller.upload(selected, selected.type as RoomImageMimeType);
      file = selected;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = URL.createObjectURL(selected);
      zoom = 1;
      centerX = 0.5;
      centerY = 0.5;
    } catch (error) {
      localError = error instanceof RoomImageClientError ? error.message : m.rimg_err_prepare();
    } finally {
      uploadBusy = false;
    }
  }

  async function chooseDemoSource(source: { id: string; label: string; url: string }) {
    if (uploadBusy) return;
    uploadBusy = true;
    localError = null;
    try {
      const demo = await import('../../demo/demo-room-images.ts');
      demo.selectDemoRoomImageSource(source.id);
      const blob = await (await fetch(source.url)).blob();
      const selected = new File([blob], `${source.id}.webp`, { type: 'image/webp' });
      if (upload) await controller.deleteUpload(upload.uploadId);
      upload = await controller.upload(selected, 'image/webp');
      file = selected;
      demoSourceId = source.id;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = URL.createObjectURL(selected);
      zoom = 1;
      centerX = 0.5;
      centerY = 0.5;
    } catch (error) {
      localError = error instanceof RoomImageClientError ? error.message : m.rimg_err_prepare();
    } finally {
      uploadBusy = false;
    }
  }

  async function startMainJob() {
    if (!upload || !consentConfirmed || busy || !capabilityEnabled) return;
    if (!cropProjection) {
      localError = m.rimg_err_crop();
      return;
    }
    localError = null;
    consentConfirmed = false;
    try {
      await controller.createMainJob({
        kind: 'main_candidates',
        uploadId: upload.uploadId,
        crop: cropProjection.crop,
        canonicalCropPixels: cropProjection.canonicalCropPixels,
        focus,
        /* Das Haus von außen bekommt sein eigenes Rezept (R14b): ein Hausfoto
           durch das Raumrezept ergab ein Zimmer. */
        stylePreset: assignRoomId === EXTERIOR_HERO_ID ? 'hauser-exterior-v1' : studioStyle,
        adjustments: roomImageFixedAdjustments(),
        candidateCount,
        noticeVersion: 'room-image-v1',
        costConfirmed: true,
        confirmedProviderCalls: 2,
      });
      /* Sofort, nicht erst beim nächsten Durchgang des Wächters: Wer den
         Assistenten schließt, soll das drehende Zeichen schon vorfinden. */
      setRoomImageStage('set');
    } catch {
      localError = m.rimg_err_start();
    }
  }

  // The composition preview stays visible for comparison. For a dynamic set
  // only the styled result may supply the master, contours and light maps.
  const sceneWizardActive=$derived(sceneWizard && !manualWay && studioStyle.endsWith('-scene-v1') && assignRoomId!==EXTERIOR_HERO_ID);
  $effect(()=>{
    const job=wizardState.job;
    if(sceneWizardActive && job?.kind==='main_candidates' && job.status==='succeeded') {
      // The demo job returns just the prepared illustration.
      selectedCandidateId=(job.candidates[1] ?? (IS_DEMO ? job.candidates[0] : null))?.candidateId ?? null;
    }
  });
  async function startFinalJob() {
    const job = wizardState.job;
    if (!job || job.kind !== 'main_candidates' || job.status !== 'succeeded' || !selectedCandidateId || !finalCostConfirmed || busy || !capabilityEnabled) return;
    finalCostConfirmed = false;
    await controller.createFinalJob({
      kind: 'variant_set',
      parentJobId: job.jobId,
      candidateId: selectedCandidateId,
      focus,
      noticeVersion: 'room-image-v1',
      costConfirmed: true,
      confirmedProviderCalls: 2,
    });
    setRoomImageStage('set');
  }

  async function retryJob() {
    if (!retryConfirmed || busy) return;
    retryConfirmed = false;
    await controller.retry();
  }

  async function discardJob() {
    await controller.discard();
    resetLocalDraft();
  }

  /* Punkt 4+5: optional zuweisen, danach den Wizard vollstaendig zuruecksetzen,
     damit direkt ein neues Bildset erstellt werden kann. */
  /* Übernehmen ist der letzte Schritt: veröffentlichen, dem gewählten Raum
     zuweisen, schließen. Der frühere Abschlussbildschirm mit erneuter
     Raumwahl entfällt — der Raum steht seit dem ersten Schritt fest. Nur wenn
     die Zuweisung scheitert, bleibt der Assistent offen und zeigt es. */
  async function acceptSet() {
    if (busy || !capabilityEnabled || (!IS_DEMO && !finishingConfirmed)) return;
    finishingConfirmed = false;
    const asset = await controller.publish(true);
    if (!asset) return;
    await finishWizard(asset);
  }

  async function finishWizard(asset: { assetId: string; focus: RoomImageFocus } | null) {
    if (assignBusy) return;
    if (asset && assignRoomId) {
      assignBusy = true;
      assignError = null;
      try {
        const library = await loadRoomImageLibrary();
        await assignRoomImage(assignRoomId, { assetId: asset.assetId, focus: asset.focus }, library.householdEtag);
        assignNotice = m.rimg_assigned();
      } catch {
        assignError = m.rimg_err_assign();
        assignBusy = false;
        return;
      }
      assignBusy = false;
    }
    if (sceneWizardActive && asset && assignRoomId) {
      studioOriginal=file;
      studioRoom=assignRoomId;
      studioStyle='hauser-scene-v1';
    }
    controller.forget();
    forgetTarget();
    resetLocalDraft();
    view = 'upload';
    if (asset && onassigned) onassigned();
    else if (!studioRoom) requestClose();
  }

</script>

<svelte:window onkeydown={onKeydown} />
{#if open}
  <div use:bodyPortal class="room-image-wizard-layer image-workspace-layer on-image" role="presentation" onclick={closeOnScrim}>
    <ImageWorkspaceBackground roomId={roomId ?? assignRoomId} />
    <div class="room-image-wizard" class:is-upgrade={upgrade} role="dialog" aria-modal="true" aria-labelledby="room-image-wizard-title" tabindex="-1" bind:this={dialog}>
      <header class="room-image-wizard-head" class:is-manual={manualWay}>
        <div>
          <span class="caps-label">{upgrade ? m.scene_new_light() : batchMode ? m.img_manual_title() : manualWay ? m.img_use_photo() : m.rimg_eyebrow()}</span>
          <h2 id="room-image-wizard-title">{upgrade ? roomOptions.find(option=>option.id===roomId)?.name : localPreview?m.scene_try_local():batchMode ? (roomId?roomOptions.find(option=>option.id===roomId)?.name:roomIds?.length?m.pictures_setup():m.batch_create()) : manualWay ? (roomOptions.find(option => option.id === assignRoomId)?.name ?? m.img_manual_title()) : m.rimg_title()}</h2>
          {#if !manualWay && !batchMode}<p>{m.rimg_subtitle()}</p>{/if}
        </div>
        <div class="room-image-head-actions">
          {#if !localPreview && !manualWay && !IS_DEMO && accessConfigured}
            <button class="room-image-access-chip pressable" type="button" disabled={batchBusy} aria-expanded={accessOpen} onclick={() => accessOpen = !accessOpen}>
              <span aria-hidden="true"></span>
              {accessStatus?.mode === 'api_key' ? m.rimg_access_api_key() : accessStatus?.mode === 'cloudflare' ? m.rimg_access_cloudflare() : m.rimg_access_chatgpt_plan()} · {m.img_provider_change()}
            </button>
          {/if}
          <button class="dialog-close pressable" type="button" aria-label={m.rimg_close_dialog()} disabled={batchBusy||sceneChanging} onclick={requestClose}>×</button>
        </div>
      </header>

      {#if import.meta.env.DEV && import.meta.env.ROOM_SCENE && studioRoom}
        {#await import('../../room-images/scene/SceneSetup.svelte') then loaded}
          <loaded.default roomId={studioRoom} original={studioOriginal} analyzeCurrent />
        {/await}
      {:else}
      {#if IS_DEMO && !manualWay && !batchMode}
        <p class="room-image-alert" role="status">{m.demo_rimg_notice()}</p>
      {:else if !localPreview && !manualWay && showAccess && (!batchMode || accessOpen)}
        <RoomImageAccess chooseOnOpen={chooseOnOpen} onmanual={() => chooseWay('manual')} onclose={() => accessOpen = false} onchange={(status) => {
          /* Schließen nur, wenn sich etwas getan hat: neu verbunden oder der
             Weg gewechselt. Beim bloßen Aufklappen lädt die Karte den Stand
             nach — der ist dann schon „verbunden" und darf sie nicht gleich
             wieder zuklappen. */
          const wasReady = accessStatus?.configured === true && accessStatus.valid !== false;
          const wasMode = accessStatus?.mode ?? null;
          if(accessStatus?.mode!==status.mode)consentConfirmed=finalCostConfirmed=finishingConfirmed=retryConfirmed=false;
          accessStatus = status;
          setPictureAccess(status);
          if(status.configured && status.valid!==false && (!wasReady || wasMode!==status.mode))useManualPictures(false);
          void refreshDesigns();
          if (accessLoaded && status.configured && status.valid !== false && (!wasReady || wasMode !== status.mode)) accessOpen = false;
          accessLoaded = true;
          void Promise.all([controller.loadCapability(), controller.loadCapabilityDetails()]);
        }} />
      {/if}

      {#if !manualWay && !batchMode && wizardState.capability.error}
        <p class="room-image-alert is-error" role="alert">{wizardState.capability.error.message}</p>
      {:else if !manualWay && !batchMode && wizardState.capability.public?.imageCapability === 'disabled'}
        <p class="room-image-alert" role="status">{m.rimg_cap_disabled()}</p>
      {/if}

      {#if !manualWay && wizardState.lifecycle === 'error' && wizardState.error && view !== 'upload'}
        <p class="room-image-alert is-error" role="alert">{wizardState.error.message}</p>
      {/if}

      {#if !localPreview && canPreview && (manualWay || view==='upload' && !upload)}
        <button class="secondary-btn pressable" type="button" disabled={batchBusy||busy} onclick={()=>{accessOpen=false;localPreview=true;}}>{m.scene_try_local()}</button>
      {/if}
      {#if localPreview}
        {#await import('../../room-images/scene/RoomBatch.svelte') then loaded}
          <loaded.default roomId={roomId || (batch?null:assignRoomId)} bind:busy={batchBusy} bind:changing={sceneChanging} {upgrade} {editScene} localOnly={!IS_DEMO} onclose={requestClose}
            back={!upgrade && (roomId || !batch) ? ()=>localPreview=false : undefined}
            connected={false} provider="" connect={()=>{}}/>
        {/await}
      {:else if manualWay}
        {#if assignRoomId}
          <RoomImageManual {singlePhoto} roomId={assignRoomId} onapplied={onassigned ?? requestClose} />
        {:else}
          <div class="room-image-final-confirm">
            <label>{m.rimg_room()}
              <select bind:value={assignRoomId}>
                <option value="">{m.rimg_assign_none()}</option>
                {#each roomOptions as room (room.id)}
                  <option value={room.id}>{room.name}</option>
                {/each}
              </select>
            </label>
          </div>
        {/if}
      {:else if import.meta.env.DEV && import.meta.env.ROOM_SCENE && batchMode}
        {#if accessOpen}
          <button class="secondary-btn" onclick={()=>accessOpen=false}>{m.rimg_access_back()}</button>
        {/if}
        <div hidden={accessOpen}>
          {#await import('../../room-images/scene/RoomBatch.svelte')}
            <p role="status">{m.shell_loading()}</p>
          {:then loaded}
            <loaded.default {roomId} {roomIds} bind:busy={batchBusy} onclose={requestClose}
              connected={accessConfigured && capabilityEnabled} astra={accessStatus?.mode==='chatgpt'}
              {provider}
              connect={()=>{accessOpen=true;dialog?.scrollTo({top:0});}}
              guided={roomId?()=>{guided=true;void controller.resume();}:undefined}/>
          {:catch}
            <p role="alert">{m.studio_fail()}</p>
          {/await}
        </div>
      {:else if !accessConfigured}
        <p class="room-image-alert" role="status">{m.rimg_need_access()}</p>
      {:else if accessOpen}
        <footer class="room-image-wizard-actions">
          <button class="secondary-btn pressable" type="button" onclick={() => accessOpen = false}>{m.rimg_access_back()}</button>
        </footer>
      {:else if view === 'upload'}
        <div class="room-image-wizard-grid">
          <section class="room-image-wizard-main room-image-hero" class:is-split={!IS_DEMO}>
            <div class="room-image-hero-copy">
              <h3><span class="room-image-step" aria-hidden="true">1</span>{m.rimg_step_photo()}</h3>
              {#if sceneWizard && !onassigned && assignRoomId !== EXTERIOR_HERO_ID}
                <label>{m.img_style()}
                  <select bind:value={studioStyle}>
                    <option value="hauser-scene-v1">Hauser · {m.studio_pins()}</option>
                    <option value="folk-scene-v1">Folk · {m.studio_pins()}</option>
                    <option value="hauser-room-v1">Hauser · {m.studio_disable()}</option>
                  </select>
                </label>
              {/if}
              {#if IS_DEMO}
                <p>{m.demo_rimg_pick_hint()}</p>
                <div class="room-image-demo-sources" role="group" aria-label={m.demo_rimg_pick()}>
                  {#each demoSources as source (source.id)}
                    <button class="room-image-demo-source pressable" type="button" class:is-active={demoSourceId === source.id}
                            disabled={uploadBusy} onclick={() => chooseDemoSource(source)}>
                      <img src={source.url} alt="" loading="lazy" />
                      <span>{source.label}</span>
                    </button>
                  {/each}
                </div>
              {:else}
                <p>{m.rimg_photo_hint()}</p>
                <input hidden bind:this={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onchange={chooseFile} />
                <div class="room-image-pick">
                  <button class="primary-btn pressable" type="button" disabled={uploadBusy || !capabilityEnabled} onclick={() => fileInput?.click()}>
                    <Icon name="i-tray-arrow-up" cls="icon icon-sm" />
                    {uploadBusy ? m.rimg_photo_preparing() : file ? m.rimg_photo_other() : m.rimg_photo_choose()}
                  </button>
                  {#if guidedCamera}
                    <button class="secondary-btn pressable" type="button" disabled={uploadBusy || !capabilityEnabled} onclick={() => void captureGuided()}>
                      <Icon name="i-camera-outline" cls="icon icon-sm" />
                      {m.rimg_guided_capture()}
                    </button>
                  {:else if canCapture}
                    <input hidden bind:this={captureInput} type="file" accept="image/*" capture="environment" onchange={chooseFile} />
                    <button class="secondary-btn pressable" type="button" disabled={uploadBusy || !capabilityEnabled} onclick={() => captureInput?.click()}>
                      <Icon name="i-camera-outline" cls="icon icon-sm" />
                      {m.rimg_photo_capture()}
                    </button>
                  {/if}
                </div>
              {/if}
              <p class="room-image-nav-hint">
                <Icon name="i-lightbulb-on-outline" cls="icon icon-sm" />
                <span>{m.rimg_nav_hint()}</span>
              </p>
            </div>

            {#if !IS_DEMO}
              <button class="room-image-dropzone pressable" type="button" class:has-photo={Boolean(upload && objectUrl)}
                      disabled={uploadBusy || !capabilityEnabled}
                      aria-label={upload ? m.rimg_photo_other() : m.rimg_photo_choose()} onclick={() => fileInput?.click()}
                      style:background-image={upload && objectUrl ? `url("${objectUrl}")` : `url("${ASSET_BASE}hero/schlafzimmer-light.avif")`}>
                {#if !upload}
                  <span class="room-image-crop-guide" aria-hidden="true"><span>{m.rimg_nav_guide()}</span></span>
                  <span class="room-image-dropzone-mark" aria-hidden="true"><Icon name="i-cloud-upload-outline" cls="icon icon-md" /></span>
                {/if}
              </button>
            {/if}
          </section>

          <aside class="room-image-wizard-side">
            <h3>{m.rimg_flow_title()}</h3>
            <ol class="room-image-flow">
              <li><span aria-hidden="true">1</span>{m.rimg_photo_choose()}</li>
              <li><span aria-hidden="true">2</span>{m.rimg_candidates_title()}</li>
              <li><span aria-hidden="true">3</span>{m.rimg_review_title()}</li>
            </ol>
            <!-- Der Raum wird vorne gewählt, nicht am Ende: Danach läuft alles
                 durch, das fertige Set hängt sofort im Raum. Ohne Auswahl
                 landet es nur in der Bibliothek. -->
            {#if !roomId}
            <label class="room-image-target">
              <span>{m.rimg_assign_title()}</span>
              <select bind:value={assignRoomId}>
                <option value="">{m.rimg_assign_none()}</option>
                {#each roomOptions as room (room.id)}
                  <option value={room.id}>{room.name}</option>
                {/each}
              </select>
            </label>
            {:else}<p class="room-image-target"><strong>{roomOptions.find(room => room.id === roomId)?.name}</strong></p>{/if}
            <div class="room-image-consent">
              <label class="room-image-check"><input type="checkbox" disabled={!upload || uploadBusy} bind:checked={consentConfirmed} />
                <span>{m.scene_send_main({provider})}</span>
              </label>
            </div>
          </aside>
        </div>
        {#if !upload}
          <section class="room-image-teaser">
            <figure>
              <img src={`${ASSET_BASE}wizard/before.webp`} alt="" loading="lazy" />
              <figcaption>{m.rimg_before()}</figcaption>
            </figure>
            <span class="room-image-teaser-arrow" aria-hidden="true"><Icon name="i-arrow-right" cls="icon icon-sm" /></span>
            <figure>
              <img src={`${ASSET_BASE}wizard/after.webp`} alt="" loading="lazy" />
              <figcaption>{m.rimg_after()}</figcaption>
            </figure>
            <p><strong>{m.rimg_teaser_title()}</strong><span>{m.rimg_teaser_sub()}</span></p>
          </section>
        {/if}
        {#if localError}<p class="room-image-alert is-error" role="alert">{localError}</p>{/if}
        {#if wizardState.lifecycle === 'error' && wizardState.error}
          <p class="room-image-alert is-error" role="alert">{wizardState.error.message}</p>
        {/if}
        <footer class="room-image-wizard-actions">
          <button class="secondary-btn pressable" type="button" onclick={requestClose}>{m.rimg_close()}</button>
          <button class="primary-btn pressable" type="button" disabled={!upload || !consentConfirmed || busy || !capabilityEnabled} onclick={startMainJob}>
            {m.rimg_start()}
            <Icon name="i-creation" cls="icon icon-sm" />
          </button>
        </footer>

      {:else if wizardState.job}
        {@const job = wizardState.job}
        {#if view === 'job-progress'}
          <section class="room-image-progress" aria-live="polite">
            <span class="room-image-progress-mark" aria-hidden="true"></span>
            <h3>{roomImagePhaseLabel(job)}</h3>
            <p>{m.rimg_job_background()}</p>
            <footer class="room-image-wizard-actions">
              <button class="secondary-btn pressable" type="button" onclick={requestClose}>{m.rimg_run_background()}</button>
              {#if job.cancellable}<button class="secondary-btn danger-btn pressable" type="button" onclick={() => controller.cancel()}>{m.rimg_cancel_job()}</button>{/if}
            </footer>
          </section>

        {:else if view === 'candidates'}
          <section>
            <h3>{m.rimg_candidates_title()}</h3>
            <p>{m.rimg_candidates_hint()}</p>
            <div class="room-image-compare">
              {#if currentPreview}
                <figure><button type="button" onclick={() => fullscreenUrl = currentPreview}><img src={currentPreview} alt={m.rimg_before_alt()} /></button><figcaption>{m.rimg_before()}</figcaption></figure>
              {/if}
              {#each job.candidates as candidate, index (candidate.candidateId)}
                {@const composition = index === 0 && !(sceneWizardActive && IS_DEMO && job.candidates.length === 1)}
                <figure class:is-selected={selectedCandidateId === candidate.candidateId}>
                  <button type="button" onclick={() => {if(sceneWizardActive && composition) fullscreenUrl=candidate.previewUrl; else {finalCostConfirmed=false;selectedCandidateId=candidate.candidateId;}}}><img src={candidate.previewUrl} alt={composition ? m.rimg_variant_realistic_alt() : m.rimg_variant_illustration_alt()} /></button>
                  <figcaption><label><input type="radio" disabled={sceneWizardActive && composition} name="room-image-candidate" checked={selectedCandidateId === candidate.candidateId} onchange={() => {finalCostConfirmed=false;selectedCandidateId = candidate.candidateId;}} /> {composition ? m.rimg_variant_realistic() : m.rimg_variant_illustration()}</label></figcaption>
                </figure>
              {/each}
            </div>
            <div class="room-image-final-confirm">
              <h3>{m.rimg_night_title()}</h3>
              <p>{m.rimg_night_hint()}</p>
              <label class="room-image-check"><input type="checkbox" disabled={!selectedCandidateId} bind:checked={finalCostConfirmed} />
                <span>{m.scene_send_night({provider})}</span>
              </label>
            </div>
            <footer class="room-image-wizard-actions">
              <button class="secondary-btn pressable" type="button" onclick={() => controller.cancel()}>{m.rimg_discard_variants()}</button>
              <button class="primary-btn pressable" type="button" disabled={!selectedCandidateId || !finalCostConfirmed || busy || !capabilityEnabled} onclick={startFinalJob}>{m.rimg_create_set()}</button>
            </footer>
          </section>

        {:else if view === 'set-review' && job.temporaryVariants}
          <section>
            <h3>{m.rimg_review_title()}</h3>
            <p>{m.rimg_review_hint()}</p>
            <div class="room-image-set-grid">
              {#each [[m.rimg_variant_light(), job.temporaryVariants.light], [m.rimg_variant_dark_on(), job.temporaryVariants.dark], [m.rimg_variant_dark_off(), job.temporaryVariants.darkOff]] as variant (variant[0])}
                <figure><button type="button" onclick={() => fullscreenUrl = variant[1]}><img src={variant[1]} alt={variant[0]} /></button><figcaption>{variant[0]}</figcaption></figure>
              {/each}
            </div>
            {#if !IS_DEMO}
              <label class="room-image-check"><input type="checkbox" bind:checked={finishingConfirmed} />
                <span>{m.scene_finish({provider})}</span>
              </label>
            {/if}
            <footer class="room-image-wizard-actions">
              <button class="secondary-btn danger-btn pressable" type="button" onclick={() => controller.cancel()}>{m.rimg_reject_set()}</button>
              <button class="primary-btn pressable" type="button" disabled={busy || !capabilityEnabled || (!IS_DEMO && !finishingConfirmed)} onclick={acceptSet}>{m.rimg_accept_set()}</button>
            </footer>
          </section>

        {:else if view === 'done' && job.asset}
          <!-- Nach dem Übernehmen schließt der Assistent von selbst; diese
               Karte erscheint nur, wenn die Zuweisung nicht durchging. Das Set
               liegt dann bereits in der Bibliothek — verloren ist nichts. -->
          <section class="room-image-done">
            <h3>{m.rimg_saved_title()}</h3>
            <div class="room-image-set-grid">
              {#each [[m.rimg_variant_light(), job.asset.variants.light], [m.rimg_variant_dark_on(), job.asset.variants.dark], [m.rimg_variant_dark_off(), job.asset.variants.darkOff]] as variant (variant[0])}
                <figure><button type="button" onclick={() => fullscreenUrl = variant[1]}><img src={variant[1]} alt={variant[0]} /></button><figcaption>{variant[0]}</figcaption></figure>
              {/each}
            </div>
            {#if assignError}<p class="room-image-alert is-error" role="alert">{assignError}</p>{/if}
            <div class="room-image-final-confirm">
              <label>{m.rimg_room()}
                <select bind:value={assignRoomId} disabled={assignBusy || !!roomId}>
                  <option value="">{m.rimg_assign_none()}</option>
                  {#each roomOptions as room (room.id)}
                    <option value={room.id}>{room.name}</option>
                  {/each}
                </select>
              </label>
            </div>
            <footer class="room-image-wizard-actions">
              <button class="primary-btn pressable" type="button" disabled={assignBusy}
                      onclick={() => finishWizard(job.asset)}>
                {assignBusy ? m.rimg_assigning() : assignRoomId ? m.rimg_assign_and_done() : m.rimg_done()}
              </button>
            </footer>
          </section>

        {:else}
          <section class="room-image-terminal">
            <h3>{job.status === 'cancelled' ? m.rimg_term_cancelled() : job.status === 'expired' ? m.rimg_term_expired() : m.rimg_term_failed()}</h3>
            {#if job.error}<p class="room-image-alert is-error" role="alert">{job.error.message}</p>{/if}
            {#if job.retryable && job.retry}
              <p>{m.rimg_retry_hint({ count: job.retry.requiredProviderCalls })}</p>
              <label class="room-image-check"><input type="checkbox" bind:checked={retryConfirmed} /> <span>{m.rimg_retry_confirm()}</span></label>
            {/if}
            <footer class="room-image-wizard-actions">
              {#if job.discardable}<button class="secondary-btn pressable" type="button" onclick={discardJob}>{m.rimg_discard_temp()}</button>{/if}
              {#if job.retryable}<button class="primary-btn pressable" type="button" disabled={!retryConfirmed || busy || !capabilityEnabled} onclick={retryJob}>{m.rimg_retry()}</button>{/if}
              <button class="secondary-btn pressable" type="button" onclick={requestClose}>{m.rimg_close()}</button>
            </footer>
          </section>
        {/if}
      {:else if wizardState.lifecycle === 'loading'}
        <p class="room-image-alert" role="status">{m.rimg_checking_previous()}</p>
      {/if}
      {/if}
    </div>
  </div>

  {#if fullscreenUrl}
    <div class="room-image-fullscreen" role="dialog" aria-modal="true" aria-label={m.rimg_fullscreen_label()}>
      <button type="button" aria-label={m.rimg_fullscreen_close()} onclick={() => fullscreenUrl = null}>×</button>
      <img src={fullscreenUrl} alt={m.rimg_fullscreen_alt()} />
    </div>
  {/if}
{/if}
