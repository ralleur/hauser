<script lang="ts">
  import { editMode } from '../state/edit-mode.svelte.ts';
  import EditorPicture from './EditorPicture.svelte';
  import { untrack } from 'svelte';
  import Icon from './Icon.svelte';
  import { dragreorder } from '../actions/dragreorder.ts';
  import TickScale from './TickScale.svelte';
  import { appState, COLOR_TEMP_MIN, COLOR_TEMP_MAX } from '../state/app.svelte.ts';
  import { runtime } from '../adapter/runtime.svelte.ts';
  import type { HaScene } from '../adapter/types.ts';
  import { deviceManager } from '../state/device-manager.svelte.ts';
  import { LIGHT_COLOR_SWATCHES, tempTint } from '../state/light-presets.ts';
  import {
    sceneEdit, closeSceneEdit, finishSceneEditClose,
    sceneMembers, sceneDefaults, sceneCustomized,
    addToScene, removeFromScene, resetScene,
    memberCapabilities, memberState, memberTarget, setMemberState,
    saveSceneDraft, lightGroupMembers,
    scenes, sceneDefOf, createScene, renameScene, removeScene, reorderMember,
    importHaScene, sceneImportCandidates,
    type SceneMemberCapabilities,
  } from '../state/scene-manager.svelte.ts';
  import { isSceneCapableEntity, isLightEntity, type SceneMemberState } from '../state/scene-config.ts';
  import type { EntityCatalogItem } from '../state/device-config.ts';

  import { m } from '../../paraglide/messages.js';
  const room = $derived(appState.rooms.find((r) => r.id === sceneEdit.roomId));
  const sceneOptions = $derived(scenes(sceneEdit.roomId));
  const scene = $derived(sceneOptions.length > 0 ? sceneDefOf(sceneEdit.roomId, sceneEdit.sceneId) ?? null : null);
  const members = $derived(room ? sceneMembers(room.id, sceneEdit.sceneId) : []);
  const defaults = $derived(new Set(room ? sceneDefaults(room.id) : []));
  const customized = $derived(room ? sceneCustomized(room.id, sceneEdit.sceneId) : false);

  /* Szenenname: eigener Entwurf, damit die Eingabe beim Leeren nicht
     zurückschnappt. Übernommen wird bei jedem Tastendruck; ein leeres Feld
     lässt den Namen stehen und wird beim Verlassen zurückgesetzt. */
  let nameDraft = $state('');

  function addScene() {
    sceneEdit.sceneId = createScene(sceneEdit.roomId, m.scene_new_default());
  }

  /* ── Szenen aus Home Assistant übernehmen ──
     Die Liste wird erst beim Öffnen geholt (ein getStates), nicht bei jedem
     Overlay. Der Import fährt die HA-Szene einmal und übernimmt den erreichten
     Zustand — deshalb der Hinweis über der Liste. */
  let importOpen = $state(false);
  let importScenes = $state<HaScene[] | null>(null);
  let confirmImport = $state('');
  let importBusy = $state('');
  let importFailed = $state(false);
  const importCandidates = $derived(
    importScenes ? sceneImportCandidates(sceneEdit.roomId, importScenes) : [],
  );

  async function toggleImport() {
    confirmImport = '';
    importOpen = !importOpen;
    if (!importOpen || importScenes) return;
    importFailed = false;
    try {
      importScenes = await runtime.listScenes();
    } catch {
      importScenes = [];
      importFailed = true;
    }
  }

  async function runImport(haScene: HaScene) {
    if (importBusy) return;
    if (confirmImport !== haScene.entityId) { confirmImport = haScene.entityId; return; }
    confirmImport = '';
    importBusy = haScene.entityId;
    importFailed = false;
    try {
      const created = await importHaScene(sceneEdit.roomId, haScene);
      if (created) {
        sceneEdit.sceneId = created;
        importOpen = false;
      } else {
        importFailed = true;
      }
    } catch {
      importFailed = true;
    } finally {
      importBusy = '';
    }
  }

  function onNameInput(value: string) {
    nameDraft = value;
    renameScene(sceneEdit.roomId, sceneEdit.sceneId, value);
  }

  /* Löschen in zwei Schritten (Muster RoomsDevicesSection): der erste Tap
     stellt die Frage, der zweite führt aus. Szenen-/Raumwechsel bricht ab. */
  let confirmDelete = $state(false);
  const canDelete = $derived(sceneOptions.length > 0);

  function onDeleteClick() {
    if (!confirmDelete) {
      confirmDelete = true;
      return;
    }
    confirmDelete = false;
    const nextSceneId = removeScene(sceneEdit.roomId, sceneEdit.sceneId);
    if (nextSceneId) sceneEdit.sceneId = nextSceneId;
  }

  /* Reihenfolge der Mitglieder: Konfig-Overlay-Standard (actions/dragreorder). */
  let dragEntityId = $state<string | null>(null);
  let listEl = $state<HTMLElement>();

  let query = $state('');
  let searchEl = $state<HTMLInputElement>();

  // Die Regler verändern nur den lokalen Szenenentwurf.
  let expanded = $state('');
  let dragBri = $state<number | null>(null);
  let dragTemp = $state<number | null>(null);

  function toggleExpanded(entityId: string) {
    expanded = expanded === entityId ? '' : entityId;
    dragBri = null;
    dragTemp = null;
  }

  function tempRange(caps: SceneMemberCapabilities): { min: number; max: number } {
    const min = caps.colorTempMin ?? COLOR_TEMP_MIN;
    const max = caps.colorTempMax ?? COLOR_TEMP_MAX;
    return min < max ? { min, max } : { min: COLOR_TEMP_MIN, max: COLOR_TEMP_MAX };
  }

  function stateSummary(caps: SceneMemberCapabilities, target: SceneMemberState): string {
    if (!target.on) return m.dev_off();
    const parts: string[] = [m.dev_on()];
    if (caps.dimmable && typeof target.brightness === 'number') parts.push(`${Math.round(target.brightness)} %`);
    /* Eine Farbe gilt vor der Farbtemperatur; sie zeigt der Punkt am Symbol. */
    if (!target.color && caps.colorTemp && typeof target.colorTemp === 'number') parts.push(`${Math.round(target.colorTemp)} K`);
    return parts.join(' · ');
  }

  function patchState(entityId: string, patch: Partial<SceneMemberState>) {
    if (!room) return;
    const cur = memberTarget(room.id, sceneEdit.sceneId, entityId);
    setMemberState(room.id, sceneEdit.sceneId, entityId, { ...cur, ...patch });
  }

  function resetMember(entityId: string) {
    if (!room) return;
    setMemberState(room.id, sceneEdit.sceneId, entityId, undefined);
  }

  /* Anzeige-Infos eines Mitglieds: erst die Raum-Projektionen (Name/Icon der
     Kachel), dann der Katalog — Fremd-Entitäten zeigen ihre entity_id. */
  function viewOf(entityId: string): { name: string; icon: string } {
    const fallbackIcon = isLightEntity(entityId) ? 'i-bulb' : 'i-bolt';
    for (const r of appState.rooms) {
      const device = r.lights.find((l) => l.entityId === entityId);
      if (device) return { name: device.name, icon: device.icon ?? fallbackIcon };
    }
    const item = deviceManager.catalog.find((i) => i.entityId === entityId);
    return { name: item?.name ?? entityId, icon: fallbackIcon };
  }

  // Herkunfts-Hinweis: liegt das Gerät in einem anderen Raum als dem der Szene?
  function locatedIn(entityId: string): string | null {
    const origin = appState.rooms.find((r) => r.lights.some((l) => l.entityId === entityId));
    return origin && origin.id !== sceneEdit.roomId ? origin.name : null;
  }

  // Vorschläge erst ab Eingabe (Muster RoomEdit): nur Lichter/Schalter, die
  // noch nicht Mitglied sind. Präfix-Match zuerst, dann Substring, dann id.
  const suggestions = $derived.by(() => {
    const q = query.trim().toLowerCase();
    if (!q || !room) return [];
    const inScene = new Set(members);
    return deviceManager.catalog
      .filter((item) => isSceneCapableEntity(item.entityId) && !inScene.has(item.entityId))
      .map((item) => ({ item, rank: matchRank(item, q) }))
      .filter((s) => s.rank > 0)
      .sort((a, b) => b.rank - a.rank || a.item.name.localeCompare(b.item.name, 'de'))
      .slice(0, 6)
      .map((s) => s.item);
  });

  function matchRank(item: EntityCatalogItem, q: string): number {
    const name = item.name.toLowerCase();
    if (name.startsWith(q)) return 3;
    if (name.includes(q)) return 2;
    if (item.entityId.toLowerCase().includes(q) || item.domain.includes(q)) return 1;
    return 0;
  }

  function add(item: EntityCatalogItem) {
    if (!room) return;
    addToScene(room.id, sceneEdit.sceneId, item.entityId);
    query = '';
    searchEl?.focus();
  }

  // Beim Raum-/Szenen-Wechsel bzw. Schließen Suche und Namensfeld zurücksetzen.
  $effect(() => {
    void sceneEdit.roomId;
    const sceneId = sceneEdit.sceneId;
    query = '';
    expanded = '';
    dragBri = null;
    dragTemp = null;
    confirmDelete = false;
    importOpen = false;
    confirmImport = '';
    importFailed = false;
    // untrack: der Name ändert sich beim Tippen — sonst liefe der Effect mit.
    untrack(() => { nameDraft = scenes(sceneEdit.roomId).length ? sceneDefOf(sceneEdit.roomId, sceneId)?.label ?? '' : ''; });
  });

  $effect(() => {
    if (!editMode.active && sceneEdit.mode === 'open') closeSceneEdit(true);
  });
  let saveFailed = $state(false);
  const targets = $derived.by(() => {
    const values: Record<string,SceneMemberState> = {};
    for (const id of members) {
      const value = memberTarget(sceneEdit.roomId, sceneEdit.sceneId, id);
      for (const child of deviceManager.config.groups[id]?.members ?? lightGroupMembers(id)) values[child] ??= value;
      values[id] = value;
    }
    return values;
  });
  function save() {
    if (importBusy) return;
    if (saveSceneDraft()) closeSceneEdit();
    else saveFailed = true;
  }

  // animationend-Fallback (deckt prefers-reduced-motion: 0ms ab)
  $effect(() => {
    if (sceneEdit.mode !== 'closing') return;
    const t = setTimeout(finishSceneEditClose, 250);
    return () => clearTimeout(t);
  });

  // Initial-Fokus beim Öffnen (A11y): einmal auf das Panel.
  let panelEl = $state<HTMLElement>();
  $effect(() => {
    if (sceneEdit.mode === 'open' && panelEl) panelEl.focus();
  });

  function onKeydown(e: KeyboardEvent) {
    if (!importBusy && e.key === 'Escape' && sceneEdit.mode === 'open') closeSceneEdit();
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="room-edit scene-edit picture-editor" class:is-open={sceneEdit.mode === 'open'}
     class:is-closing={sceneEdit.mode === 'closing'} hidden={sceneEdit.mode === 'hidden'}>
  {#if room && sceneEdit.mode !== 'hidden'}<EditorPicture roomId={room.id} draft={targets} />{/if}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions
       — Scrim ist bewusst kein Button (Tap außerhalb schließt, docs/07) -->
  <div class="picture-shade" onclick={() => !importBusy && closeSceneEdit()}></div>
  <div class="room-edit-panel overlay-panel on-image" role="dialog" aria-modal="true"
       aria-label="{m.scene_scenes()} · {room?.name ?? ''}" tabindex="-1" bind:this={panelEl}
       onanimationend={(e) => { if (sceneEdit.mode === 'closing' && e.target === e.currentTarget) finishSceneEditClose(); }}>
    {#if room}
      {#key room.id}
        <div class="edit-title">
          <span class="edit-caption">{m.scene_scenes()} · {room.name}</span>
          <span class="edit-caption">{m.scene_image_preview()}</span>
        </div>
        {#if !sceneEdit.advanced && scene && members.length}
          <div class="edit-title">
            <button type="button" class="pressable" aria-label={m.scene_name()} onclick={() => sceneEdit.advanced = true}>
              <h2>{scene.label}</h2><Icon name="i-pencil" cls="icon icon-sm" />
            </button>
            <button type="button" class="edit-action pressable" onclick={() => sceneEdit.advanced = true}>{m.room_options_other()} <Icon name="i-chevron-right" cls="icon icon-sm" /></button>
          </div>
          <div class="quick-members">
            {#each members as id (id)}
              {@const value = targets[id]}
              {@const name = viewOf(id).name}
              {@const level = value.on ? value.brightness ?? 100 : 0}
              {#if memberCapabilities(id).dimmable}
                <label>
                  <span>{name}</span><b>{level ? Math.round(level)+' %' : m.dev_off()}</b>
                  <input type="range" min="0" max="100" step="1" value={level} aria-label={name}
                    oninput={(event) => {
                      const next = event.currentTarget.valueAsNumber;
                      patchState(id, { on:next > 0, brightness:Math.max(1,next) });
                    }}/>
                </label>
              {:else}
                <button type="button" class="pressable" aria-pressed={value.on} onclick={() => patchState(id, {on:!value.on})}>
                  <span>{name}</span><b>{value.on ? m.dev_on() : m.dev_off()}</b>
                </button>
              {/if}
            {/each}
          </div>
        {:else}
        <div class="ld-body" inert={!!importBusy}>
          <!-- Raster mit drei Szenen je Zeile; „Neue Szene" ist die letzte
               Kachel und rückt mit jeder angelegten Szene eine weiter. -->
          <div class="se-tabs" role="group" aria-label={m.scene_pick()}>
            {#each sceneOptions as s (s.id)}
              <button class="se-tab pressable" type="button"
                      aria-pressed={sceneEdit.sceneId === s.id} class:is-active={sceneEdit.sceneId === s.id}
                      onclick={() => (sceneEdit.sceneId = s.id)}>{s.label}</button>
            {/each}
            <button class="se-tab se-tab-add cfg-add pressable" type="button" onclick={addScene}>
              {m.scene_add_new()}
            </button>
            {#if runtime.canImportScenes}
              <button class="se-tab se-tab-add cfg-add pressable" type="button"
                      aria-expanded={importOpen} onclick={toggleImport}>
                {m.scene_import_ha()}
              </button>
            {/if}
          </div>

          {#if importOpen}
            <section class="ld-section se-import">
              <span class="caps-label">{m.scene_import_title()}</span>
              <p class="se-import-hint">{m.scene_import_hint()}</p>
              {#if importScenes === null}
                <p class="re-empty" role="status" aria-live="polite">{m.scene_import_loading()}</p>
              {:else if importCandidates.length === 0}
                <p class="re-empty">{m.scene_import_empty()}</p>
              {:else}
                <ul class="re-list re-suggest">
                  {#each importCandidates as haScene (haScene.entityId)}
                    <li>
                      <button class="re-row re-suggest-btn pressable" type="button"
                              disabled={!!importBusy} onclick={() => runImport(haScene)}>
                        <span class="re-icon re-icon-add" aria-hidden="true">
                          <Icon name={importBusy === haScene.entityId ? 'i-refresh' : 'i-plus'} cls="icon icon-md" />
                        </span>
                        <span class="re-label">
                          <span class="re-name">{haScene.name}</span>
                          {#if confirmImport === haScene.entityId}<strong>{m.scene_trigger_import()}</strong>{/if}
                          <small class="re-meta">
                            {haScene.members.length === 1
                              ? m.scene_import_members_one({ count: haScene.members.length })
                              : m.scene_import_members_other({ count: haScene.members.length })}
                          </small>
                        </span>
                        {#if haScene.area}<span class="re-tag">{haScene.area}</span>{/if}
                      </button>
                    </li>
                  {/each}
                </ul>
              {/if}
              {#if importFailed}<p class="re-empty" role="alert">{m.scene_import_failed()}</p>{/if}
            </section>
          {/if}

          {#if scene}
          <div class="se-name">
            <span class="caps-label" id="se-name-label">{m.scene_name()}</span>
            <div class="se-name-row">
              <input class="re-search" type="text" value={nameDraft} aria-labelledby="se-name-label"
                     oninput={(e) => onNameInput(e.currentTarget.value)}
                     onblur={() => { nameDraft = scene.label; }}
                     autocomplete="off" spellcheck="false" />
              <button class="cfg-delete pressable" type="button" class:is-confirming={confirmDelete}
                      disabled={!canDelete} title={m.scene_delete()}
                      aria-label={confirmDelete ? m.scene_delete_confirm() : m.scene_delete()}
                      onclick={onDeleteClick} onblur={() => { confirmDelete = false; }}>
                {#if confirmDelete}
                  {m.scene_delete_confirm()}
                {:else}
                  <Icon name="i-trash-can-outline" cls="icon icon-md" />
                {/if}
              </button>
            </div>
          </div>

          <section class="ld-section">
            <div class="se-section-head">
              <span class="caps-label">Enthalten · {members.length}</span>
              {#if customized}
                <button class="se-reset pressable" type="button"
                        onclick={() => resetScene(room.id, sceneEdit.sceneId)}>{m.scene_reset()}</button>
              {:else}
                <span class="se-standard">Standard: alle Lichter des Raums</span>
              {/if}
            </div>
            {#if members.length === 0}
              <p class="re-empty">{m.scene_empty()}</p>
            {:else}
              <ul class="re-list" bind:this={listEl}>
                {#each members as entityId (entityId)}
                  {@const view = viewOf(entityId)}
                  {@const origin = locatedIn(entityId)}
                  {@const caps = memberCapabilities(entityId)}
                  {@const target = memberTarget(room.id, sceneEdit.sceneId, entityId)}
                  {@const isOpen = expanded === entityId}
                  <li class="se-member" class:is-expanded={isOpen}
                      class:is-dragging={dragEntityId === entityId} data-reorder-row={entityId}>
                    <div class="re-row">
                      <button class="se-member-main pressable" type="button" aria-expanded={isOpen}
                              onclick={() => toggleExpanded(entityId)}>
                        <span class="re-icon" aria-hidden="true"><Icon name={view.icon} />
                          {#if target.on && target.color}<span class="se-member-color" style="--sw:{target.color}"></span>{/if}
                        </span>
                        <span class="re-label">
                          <span class="re-name">{view.name}</span>
                          <small class="se-member-state">{stateSummary(caps, target)}</small>
                        </span>
                        <Icon name={isOpen ? 'i-chevron-up' : 'i-chevron-down'} cls="icon icon-md" />
                      </button>
                      {#if origin}<span class="re-tag">in {origin}</span>{/if}
                      {#if !defaults.has(entityId)}<span class="re-tag">{m.scene_extra()}</span>{/if}
                      <span class="re-actions">
                        <button class="cfg-handle" type="button"
                                aria-label={m.scene_reorder({ name: view.name })}
                                disabled={members.length < 2}
                                use:dragreorder={{
                                  id: entityId,
                                  list: () => listEl,
                                  enabled: members.length > 1,
                                  onReorder: (id, index) => reorderMember(room.id, sceneEdit.sceneId, id, index),
                                  onDragChange: (dragging) => { dragEntityId = dragging ? entityId : null; },
                                }}>
                          <Icon name="i-dots-grid" cls="icon icon-md" />
                        </button>
                        <button class="re-btn re-remove pressable" type="button"
                                aria-label="{view.name} aus Szene {scene.label} entfernen"
                                onclick={() => removeFromScene(room.id, sceneEdit.sceneId, entityId)}>
                          <Icon name="i-minus" cls="icon icon-md" />
                        </button>
                      </span>
                    </div>

                    {#if isOpen}
                      <div class="se-member-controls">
                        <div class="se-power" role="radiogroup" aria-label={m.dev_state()}>
                          <button class="se-power-seg pressable" type="button" role="radio"
                                  aria-checked={target.on} class:is-active={target.on}
                                  onclick={() => patchState(entityId, {
                                    on: true,
                                    brightness: target.brightness ?? (scene.on ? scene.brightness : 100),
                                  })}>{m.dev_on()}</button>
                          <button class="se-power-seg pressable" type="button" role="radio"
                                  aria-checked={!target.on} class:is-active={!target.on}
                                  onclick={() => patchState(entityId, { on: false })}>{m.dev_off()}</button>
                        </div>

                        {#if target.on && caps.dimmable}
                          <div class="se-control">
                            <span class="caps-label">{m.dev_brightness()}</span>
                            <TickScale ariaLabel={m.dev_brightness()} orientation="horizontal" mode="fill"
                                       value={dragBri ?? target.brightness ?? 100}
                                       min={1} max={100} step={1} keyStep={5}
                                       format={(v) => `${Math.round(v)} %`}
                                       onInput={(val, final) => {
                                         dragBri = final ? null : val;
                                         if (final) patchState(entityId, { on: true, brightness: val });
                                       }} />
                          </div>
                        {/if}

                        {#if target.on && caps.colorTemp}
                          {@const range = tempRange(caps)}
                          <div class="se-control">
                            <span class="caps-label">{m.dev_color_temp()}</span>
                            <TickScale ariaLabel={m.dev_color_temp()} orientation="horizontal" mode="gradient"
                                       value={Math.min(range.max, Math.max(range.min, dragTemp ?? target.colorTemp ?? 2700))}
                                       min={range.min} max={range.max} step={50} keyStep={100} tint={tempTint}
                                       format={(v) => `${Math.round(v)} K`}
                                       onInput={(val, final) => {
                                         dragTemp = final ? null : val;
                                         /* Die Farbtemperatur löst eine am Telefon gewählte Farbe ab. */
                                         if (final) patchState(entityId, { on: true, colorTemp: val, color: undefined });
                                       }} />
                            <div class="ld-scale-ends"><span>{m.dev_warm()}</span><span>{m.dev_cool()}</span></div>
                          </div>
                        {/if}

                        <!-- Farbe: dieselben Felder wie im Lampendetail. Eine Farbe löst die
                             Farbtemperatur ab, „Weiß" gibt sie wieder frei (HA-color_mode). -->
                        {#if target.on && caps.color}
                          <div class="se-control">
                            <span class="caps-label">{m.dev_color()}</span>
                            <div class="swatch-grid" role="radiogroup" aria-label={m.dev_color()}>
                              {#each LIGHT_COLOR_SWATCHES as swatch (swatch.hex)}
                                <button class="swatch pressable" type="button" role="radio"
                                        aria-checked={target.color === swatch.hex} aria-label={swatch.name}
                                        style="--sw:{swatch.hex}"
                                        onclick={() => patchState(entityId, { on: true, color: swatch.hex, colorTemp: undefined })}>
                                  <span class="swatch-check" aria-hidden="true"><Icon name="i-check" /></span>
                                </button>
                              {/each}
                              <button class="swatch swatch-white pressable" type="button" role="radio"
                                      aria-checked={!target.color} aria-label={m.dev_white()}
                                      onclick={() => patchState(entityId, { on: true, color: undefined })}>
                                <span class="swatch-check" aria-hidden="true"><Icon name="i-check" /></span>
                              </button>
                            </div>
                          </div>
                        {/if}

                        {#if memberState(room.id, sceneEdit.sceneId, entityId)}
                          <button class="se-reset pressable" type="button"
                                  onclick={() => resetMember(entityId)}>{m.scene_member_reset()}</button>
                        {/if}
                      </div>
                    {/if}
                  </li>
                {/each}
              </ul>
            {/if}
          </section>

          <section class="ld-section">
            <span class="caps-label">{m.scene_add_device()}</span>
            <input class="re-search" type="search" bind:value={query} bind:this={searchEl}
                   placeholder={m.scene_search_placeholder()}
                   aria-label="Licht oder Schalter suchen" autocomplete="off" spellcheck="false" />
            {#if query.trim()}
              {#if suggestions.length === 0}
                <p class="re-empty">{m.scene_no_match()}</p>
              {:else}
                <ul class="re-list re-suggest">
                  {#each suggestions as item (item.entityId)}
                    {@const origin = locatedIn(item.entityId)}
                    <li>
                      <button class="re-row re-suggest-btn pressable" type="button" onclick={() => add(item)}>
                        <span class="re-icon re-icon-add" aria-hidden="true"><Icon name="i-plus" cls="icon icon-md" /></span>
                        <span class="re-label">
                          <span class="re-name">{item.name}</span>
                          <small class="re-meta is-id">{item.entityId}</small>
                        </span>
                        {#if origin}<span class="re-tag">in {origin}</span>{/if}
                      </button>
                    </li>
                  {/each}
                </ul>
              {/if}
            {/if}
          </section>
          {/if}
        </div>
        {/if}
        {#if saveFailed}<p role="alert">{m.scene_save_failed()}</p>{/if}
        <footer class="edit-actions">
          {#if sceneEdit.advanced && scene && members.length}
            <button type="button" class="pressable edit-action" disabled={!!importBusy} onclick={() => sceneEdit.advanced = false}>
              <Icon name="i-chevron-left" cls="icon icon-sm" /> {scene.label}
            </button>
          {:else}
            <span></span>
          {/if}
          <button type="button" class="pressable edit-action" disabled={!!importBusy} onclick={() => closeSceneEdit()}>{m.setup_cancel()}</button>
          <button type="button" class="pressable edit-action primary" disabled={!!importBusy} onclick={save}>{m.grp_save()}</button>
        </footer>
      {/key}
    {/if}
  </div>
</div>

<style>
  .quick-members {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2) var(--space-6);overflow:auto;max-height:42dvh}
  .quick-members :is(label,button) {display:grid;grid-template-columns:minmax(0,1fr) auto;align-content:center;align-items:center;gap:0 var(--space-2);
    border:none;background:none;min-height:var(--touch-min);text-align:left;color:inherit;font:inherit;font-size:var(--text-xs)}
  .quick-members span {text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
  .quick-members b {font-weight:var(--font-weight-medium);font-variant-numeric:tabular-nums}
  .quick-members button[aria-pressed=true] b {color:var(--color-accent-warm)}
  .quick-members input {grid-column:1/-1;width:100%;margin:0;height:var(--touch-min);accent-color:var(--color-accent-warm);touch-action:pan-y}
  .picture-editor .ld-body {min-height:0;max-height:60dvh;overflow:auto;padding:0}
  .picture-editor .edit-title button.edit-action {padding:0;font-size:var(--text-xs)}
  .edit-actions button:first-child {max-width:100%;overflow-wrap:anywhere}
  @media(max-width:540px){.quick-members{grid-template-columns:minmax(0,1fr);gap:0}.edit-title h2{font-size:var(--text-md)}}
</style>
