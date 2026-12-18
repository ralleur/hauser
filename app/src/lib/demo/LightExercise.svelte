<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import '../../styles/room-setup-controls.css';
  import { onMount, tick } from 'svelte';
  import { m } from '../../paraglide/messages.js';
  import { toLocale } from '../../paraglide/runtime.js';
  import type { Point } from '../room-images/object-shapes.ts';
  import type { Scene } from '../room-images/scene/model.ts';
  import { project, savedBindings, type Candidate } from '../room-images/scene/link.ts';
  import SceneView from '../room-images/scene/SceneView.svelte';
  import { assetURL } from '../room-images/scene/assets.ts';
  import ExerciseEditor from './ExerciseEditor.svelte';
  import { exerciseCopy } from './exercise-copy.ts';
  import { loadExercise } from './exercise-scene.ts';

  let { locale, selected, onready, onerror, oninstall, onclose }: {
    locale: string; selected: string;
    onready: () => void; onerror: () => void; oninstall: () => void; onclose: () => void;
  } = $props();

  const lamps = {
    read: { id: 'light.floor_lamp', name: m.demo_device_kugel_fenster },
    table: { id: 'light.dining_table', name: m.demo_device_esstisch },
    tv: { id: 'light.tv_lamp', name: m.demo_device_kugel_tv },
    globe: { id: 'light.window_globes', name: m.demo_device_kugellampen },
  };
  type LampId = keyof typeof lamps;
  const steps = ['mark', 'link', 'preview', 'applied'] as const;
  type Step = typeof steps[number];
  const lang = $derived(toLocale(locale) ?? 'en');
  const words = $derived(exerciseCopy[lang]);
  const fromOtherRoom = $derived(!Object.hasOwn(lamps, selected));
  const lampId = $derived(fromOtherRoom ? 'read' : selected as LampId);
  const name = $derived(lamps[lampId].name({}, { locale: lang }));
  const devices: Candidate[] = $derived(Object.values(lamps).map(lamp => ({
    id: lamp.id, name: lamp.name({}, { locale: lang }), aliases: [], cover: false, members: [],
  })));

  let scene = $state.raw<Scene>();
  let step = $state<Step>('mark');
  let marker = $state.raw<Point | null>(null);
  let entityId = $state('');
  let attempted = $state(false);
  let lit = $state(true);
  let rendered = $state(false);
  let comparing = $state(false);
  let reveal = $state(0);
  let artReady = $state(false);
  let artError = $state(false);
  const comic = $derived(m.art_comic({}, { locale: lang }));
  let failed = $state(false);
  let heading = $state<HTMLHeadingElement>();
  let announced = false;

  const lamp = $derived(scene?.lights.find(light => light.id === lampId));
  // The target stays on the visitor's mark. The light itself comes from the
  // prepared pass at its original position, just as in the room preview.
  const evening = $derived(scene && lamp && { ...scene, lights: [lamp] });
  const misplaced = $derived(marker && lamp && scene &&
    Math.hypot(marker.x - lamp.x, (marker.y - lamp.y) * scene.height / scene.width)
      > Math.max(lamp.radius, .065));
  // The other sample devices already belong to their own points in this room.
  const bindings = $derived(scene && savedBindings(scene, Object.fromEntries(
    Object.entries(lamps).map(([id, device]) => [id, { entityId: id === lampId ? entityId : device.id }]),
  )));
  const occupied = $derived(bindings && entityId && Object.entries(bindings).some(
    ([id, binding]) => id !== lampId && binding.entityId === entityId,
  ));
  const frame = $derived(evening && bindings ? project(evening, bindings,
    id => id === entityId ? { on: lit } : undefined, 12, 'clear', 0) : null);
  const problem = $derived(misplaced ? words.misplaced
    : attempted && !marker ? words.unmarked
    : step === 'link' && occupied ? words.occupied
    : step === 'link' && attempted && !entityId ? words.unlinked : '');

  function fail() {
    if (failed) return;
    failed = true;
    onerror();
  }

  onMount(() => {
    const controller = new AbortController();
    let release: (() => void) | undefined;
    void loadExercise(controller.signal).then(result => {
      if (controller.signal.aborted) { result.release(); return; }
      release = result.release;
      scene = result.scene;
      if (!lamp) fail();
    }).catch(() => { if (!controller.signal.aborted) fail(); });
    return () => { controller.abort(); release?.(); };
  });

  function editorReady(ok: boolean) {
    if (!ok) { fail(); return; }
    if (!announced && !failed) { announced = true; onready(); }
  }

  function mark(point: Point) {
    marker = point;
    attempted = false;
  }

  async function compareArt(open: boolean) {
    comparing = open;
    reveal = 0;
    artReady = false;
    artError = false;
    if (open) rendered = false;
    await tick();
    window.scrollTo({ top: 0 });
    heading?.focus({ preventScroll: true });
  }

  async function show(next: Step) {
    attempted = false;
    if (next === 'mark' || next === 'link') rendered = false;
    step = next;
    await tick();
    window.scrollTo({ top: 0 });
    heading?.focus({ preventScroll: true });
  }

  function advance() {
    attempted = true;
    if (!marker || misplaced) return;
    if (step === 'mark') void show('link');
    else if (step === 'link' && entityId && !occupied) void show('preview');
  }

  function reset() {
    marker = null;
    entityId = '';
    lit = true;
    void show('mark');
  }
</script>

{#snippet arrow(back = false)}
  <svg aria-hidden="true" class:back viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7" /></svg>
{/snippet}

<section class="exercise room-setup" data-exercise-step={step} data-lamp={lampId} lang={lang}>
  {#if failed}
    <p role="alert">{m.studio_fail({}, { locale: lang })}</p>
    <button type="button" class="text-btn" data-action="close" onclick={onclose}>{@render arrow(true)}{words.close}</button>
  {:else if scene && lamp}
    <header>
      <div class="context">
        <span class="device">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M9 17c0-4-4-4-4-9a7 7 0 1 1 14 0c0 5-4 5-4 9Zm0 3h6m-4 3h2"/>
          </svg>
          {name}
        </span>
        <span class="count">
          <span class="progress" aria-hidden="true">
            {#each steps as _, i}<i class:done={i <= steps.indexOf(step)}></i>{/each}
          </span>
          {steps.indexOf(step) + 1} / {steps.length}
        </span>
      </div>
      <h2 tabindex="-1" bind:this={heading}>{comparing ? words.artTitle : words[step]}</h2>
      {#if comparing}
        <p>{words.dragArt}</p>
      {:else if step === 'mark'}
        <p>{fromOtherRoom ? words.otherRoom + ' ' : ''}{words[lampId]} {words.move}</p>
      {:else if step === 'link'}
        <p>{words.choose}</p>
      {:else if step === 'preview'}
        <p>{words.effect}</p>
      {:else}
        <p>{words.tryPoint}</p>
      {/if}
    </header>

    {#if step === 'mark' || step === 'link'}
      {#key lang}
        <ExerciseEditor {scene} mode={step} {marker} onmark={mark} {devices} {entityId}
          onlink={id => { entityId = id; attempted = false; }} onready={editorReady} />
      {/key}
      {#if problem}<p role="alert">{problem}</p>{/if}
      {#if step === 'mark' || misplaced}
        <button type="button" class="position secondary-btn" data-action="position"
          onclick={() => mark({ x: lamp!.x, y: lamp!.y })}>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>
          </svg>
          {words.position}
        </button>
      {/if}
    {:else if comparing}
      <div class="picture comparison" style:aspect-ratio={scene.width / scene.height} style:--split={reveal + '%'}>
        <img src={assetURL(scene.master)} alt={words.photo} draggable="false" />
        <img class="illustration" src={import.meta.env.BASE_URL + 'hero/wohnzimmer-light.avif'}
          alt={comic} draggable="false" onload={() => artReady = true} onerror={() => artError = true} />
        {#if artReady}
          <input type="range" min="0" max="100" step="1" bind:value={reveal} data-action="reveal"
            aria-label={words.artTitle} aria-valuetext={comic + ' ' + reveal + '%'} />
          <span class="divider" aria-hidden="true"></span>
          <svg class="handle" aria-hidden="true" viewBox="0 0 24 24"><path d="m9 8-4 4 4 4m6-8 4 4-4 4" /></svg>
        {/if}
      </div>
      <div class="room-group art-views" role="group" aria-label={words.artTitle}>
        <button type="button" class="secondary-btn" data-action="photo" aria-pressed={reveal === 0} onclick={() => reveal = 0}>{words.photo}</button>
        <button type="button" class="secondary-btn" data-action="comic" disabled={!artReady} aria-pressed={reveal === 100} onclick={() => reveal = 100}>{comic}</button>
      </div>
      <p class="home" role="status">{artError ? m.studio_fail({}, {locale:lang}) : artReady ? words.artNote : m.shell_loading({}, {locale:lang})}</p>
    {:else if evening && marker}
      <div class="picture" style:aspect-ratio={evening.width / evening.height}
        style:--x={marker.x * 100 + '%'} style:--y={marker.y * 100 + '%'}>
        <SceneView scene={evening} {frame} onready={ok => { rendered = ok; if (!ok) fail(); }} />
        {#if rendered}
          <button type="button" class="point" data-action="point" aria-pressed={lit}
            aria-label={name} onclick={() => lit = !lit}></button>
          <span class="ring" class:lit aria-hidden="true"></span>
          {#if step === 'applied'}
            <button type="button" class="secondary-btn compare-art" data-action="compare" onclick={() => compareArt(true)}>
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5h16v14H4zM12 3v18M4 15l4-4 4 4m0-2 2-2 6 6" /></svg>
              {words.compare}
            </button>
          {/if}
        {:else}
          <p role="status">{m.shell_loading({}, { locale: lang })}</p>
        {/if}
      </div>
      <button type="button" class="switch secondary-btn" data-action="toggle" aria-pressed={lit}
        disabled={!rendered} onclick={() => lit = !lit}>
        {lit ? words.turnOff : words.turnOn}
        <span aria-hidden="true" class="track"></span>
      </button>
      {#if step === 'applied'}
        <p class="home">{words.home.replace('{activate}', m.studio_save({}, { locale: lang }))
          .replace('{restore}', m.scene_restore_previous({}, { locale: lang }))}</p>
      {/if}
    {/if}

    <footer>
      {#if step === 'mark'}
        <button type="button" class="text-btn" data-action="close" onclick={onclose}>{@render arrow(true)}{words.close}</button>
      {:else}
        <button type="button" class="text-btn" data-action="back"
          onclick={() => comparing ? compareArt(false) : show(step === 'link' ? 'mark' : step === 'preview' ? 'link' : 'preview')}>
          {@render arrow(true)}{m.rimg_way_back({}, { locale: lang })}
        </button>
      {/if}
      {#if step === 'mark'}
        <button type="button" class="primary-btn" data-action="link" onclick={advance}>{words.link}{@render arrow()}</button>
      {:else if step === 'link'}
        <button type="button" class="primary-btn" data-action="preview" onclick={advance}>
          {m.sys_preview({}, { locale: lang })}{@render arrow()}
        </button>
      {:else if step === 'preview'}
        <button type="button" class="primary-btn" data-action="apply" disabled={!rendered}
          onclick={() => show('applied')}>{words.apply}{@render arrow()}</button>
      {:else}
        {#if !comparing}
        <button type="button" class="text-btn" data-action="reset" aria-label={words.reset} title={words.reset} onclick={reset}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4v6h6M3 10a9 9 0 1 1 2 8"/></svg>
          <span>{words.reset}</span>
        </button>
        {/if}
        <button type="button" class="primary-btn" data-action="install" onclick={oninstall}>{words.install}{@render arrow()}</button>
      {/if}
    </footer>
  {:else}
    <p role="status">{m.shell_loading({}, { locale: lang })}</p>
  {/if}
</section>

<style>
  .exercise {
    display:grid;
    grid-template-columns:minmax(0,1fr);
    gap:var(--space-4);
    padding:var(--space-3);
    color:var(--color-text-primary);
    font:var(--text-base)/var(--leading-normal) var(--font-family);
    overflow-wrap:anywhere;
  }
  header {display:grid;gap:var(--space-2)}
  .context,.device,.count,.progress,footer {display:flex;align-items:center;gap:var(--space-2)}
  .context {
    justify-content:space-between;
    font-weight:var(--font-weight-semibold);
    font-size:var(--text-sm);
    color:var(--color-accent-warm);
    margin-block-end:var(--space-2);
  }
  .count {white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:var(--font-weight-medium);color:var(--color-text-secondary)}
  .progress {gap:var(--space-1)}
  .progress i {width:var(--space-4);height:var(--space-1);background:var(--tablet-control);border-radius:var(--radius-full)}
  .progress .done {background:var(--color-accent-warm)}
  svg {
    display:block;flex:none;width:var(--text-md);aspect-ratio:1;
    fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;
    pointer-events:none;
  }
  .back {transform:rotate(180deg)}
  h2,p {margin:0;text-wrap:pretty}
  h2 {
    font:var(--font-weight-normal) var(--text-xl)/var(--leading-tight) var(--font-family-display);
    letter-spacing:var(--tracking-tight);outline:none;
  }
  p {color:var(--color-text-secondary)}
  .home {font-size:var(--text-sm)}
  [role="alert"] {color:var(--color-warning)}
  .position {justify-self:start}
  .exercise .switch {justify-content:space-between;padding-inline:var(--space-4) var(--space-3)}
  .track {
    pointer-events:none;
    display:flex;align-items:center;padding:var(--space-1);
    inline-size:var(--touch-min);block-size:calc(var(--space-5) + var(--space-1));
    background:var(--tablet-control);border-radius:var(--radius-full);
  }
  .track::before {
    content:'';border-radius:var(--radius-full);width:var(--text-md);aspect-ratio:1;
    background:var(--color-text-primary);
  }
  .switch[aria-pressed=true] .track {background:var(--color-accent-warm)}
  .switch[aria-pressed=true] .track::before {margin-inline-start:auto;background:var(--color-text-on-accent)}
  footer {flex-wrap:wrap;justify-content:space-between;margin-top:var(--space-2)}
  .exercise footer .primary-btn {margin-inline-start:auto;gap:var(--space-3);padding-inline:var(--space-4)}
  footer .text-btn {padding-inline:var(--space-1)}
  footer .text-btn[data-action=reset] {margin-inline-end:auto}
  footer [data-action=reset] svg {display:none}
  .picture .compare-art {
    position:absolute;bottom:var(--space-3);right:var(--space-3);
    color:var(--glass-text);background:var(--glass-fill);border-color:var(--glass-border);
    min-height:var(--touch-min);max-width:calc(100% - var(--space-6));
  }
  .compare-art svg {flex:none}
  .art-views {display:flex;justify-self:start}
  .exercise .art-views {margin-inline:0}
  .comparison img,.comparison input {position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .comparison .illustration {clip-path:inset(0 calc(100% - var(--split)) 0 0)}
  .comparison input {margin:0;cursor:ew-resize;opacity:0;touch-action:pan-y;direction:ltr}
  .comparison input::-webkit-slider-thumb {appearance:none;width:var(--story-rule)}
  .comparison input::-moz-range-thumb {width:var(--story-rule)}
  .comparison:has(input:focus-visible) {outline:calc(var(--space-1) / 2) solid var(--color-accent-warm);outline-offset:var(--space-1)}
  .divider {
    position:absolute;inset-block:0;left:var(--split);pointer-events:none;
    width:calc(var(--space-1) / 2);background:var(--glass-text);transform:translateX(-50%);
  }
  .comparison .handle {
    pointer-events:none;position:absolute;top:50%;
    left:clamp(var(--space-6),var(--split),calc(100% - var(--space-6)));transform:translate(-50%,-50%);
    width:var(--touch-min);padding:var(--space-2);background:var(--color-accent-warm);
    border-radius:var(--radius-full);color:var(--color-text-on-accent);box-shadow:var(--elevation-overlay-shadow);
  }
  .point {min-width:var(--touch-min);min-height:var(--touch-min)}
  .point:focus-visible {outline:calc(var(--space-1) / 2) solid var(--glass-text)}
  .picture {
    position: relative;
    display: grid;
    place-items: center;
    width: min(100%, 74dvh);
    margin: auto;
    overflow: hidden;
    border-radius: var(--radius-xl);
    background: var(--image-workspace-selected);
  }
  .point {
    --half: calc(var(--touch-min) / 2);
    position: absolute;
    left: clamp(var(--half), var(--x), 100% - var(--half));
    top: clamp(var(--half), var(--y), 100% - var(--half));
    translate: -50% -50%;
    border-radius: var(--radius-full);
  }
  .point:focus-visible { outline-offset: calc(-1 * var(--space-1)); }
  .ring {
    position: absolute;
    top: var(--y);
    left: var(--x);
    translate: -50% -50%;
    width: var(--space-5);
    aspect-ratio: 1;
    border-radius: var(--radius-full);
    border: var(--space-1) solid var(--glass-text);
    box-shadow: 0 0 0 calc(var(--space-1) / 2) var(--color-surface-0);
    pointer-events: none;
  }
  .ring.lit { border-color: var(--color-accent-warm); }

  @media (min-width:690px), (min-width:540px) and (max-height:430px) {
    .exercise {
      min-height:100dvh;
      align-content:center;
      grid-template-columns:minmax(0,1.18fr) minmax(0,1fr);
      grid-template-rows:repeat(5,auto);
      column-gap:var(--space-6);
      padding:var(--space-2);
    }
    .exercise > :global(.workspace),.exercise > .picture {
      grid-column:1;grid-row:1/-1;
      width:min(100%,125dvh);
      border-radius:var(--radius-2xl);
    }
    footer {grid-row:5;align-self:end}
    header,footer,.exercise > p,.position,.switch,.art-views,.exercise > :global(.picker) {grid-column:2}
  }
  @media (max-width:760px),(max-height:430px) {
    .exercise {row-gap:var(--space-3)}
    .exercise p {font-size:var(--text-sm)}
    .exercise .home {font-size:var(--text-xs)}
    .exercise footer {gap:var(--space-2)}
    .exercise footer .primary-btn {padding-inline:var(--space-3);gap:var(--space-2)}
  }
  @media (max-width:435px),(min-width:540px) and (max-width:839px) {
    footer .text-btn[data-action=reset] svg {display:block}
    footer .text-btn[data-action=reset] span {display:none}
  }
  @media (max-width:760px) and (max-height:440px),(max-height:340px) {
    .exercise {gap:var(--space-2);padding:var(--space-1)}
    header {gap:var(--space-1)}
    h2 {font-size:var(--text-lg)}
    footer,.context {margin:0}
    .progress {display:none}
    .exercise .back {display:none}
  }
  @media (max-width:380px) {
    .exercise {padding:var(--space-2)}
    .exercise footer .primary-btn {flex:1}
    .exercise footer .primary-btn svg {display:none}
  }
</style>
