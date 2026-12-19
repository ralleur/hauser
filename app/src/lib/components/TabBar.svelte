<script lang="ts">
  import Icon from './Icon.svelte';
  import RoomBar from './RoomBar.svelte';
  import { layoutManager } from '../state/layout-manager.svelte.ts';
  import ImageScenes from './ImageScenes.svelte';
  let { imageView, sceneRoom, reveal, onscene }: {
    imageView: boolean; sceneRoom: string | null; reveal: boolean; onscene: () => void;
  } = $props();
  import { slide } from 'svelte/transition';
  import { tokenDuration } from '../motion/index.ts';
  import { TABS, activeTab, showScreen, type ScreenId } from '../state/nav.svelte.ts';
  import { closeDeviceDetail } from '../state/overlay.svelte.ts';
  import { connection } from '../state/connection.svelte.ts';
  import { editMode, noteBlockedConfigAttempt } from '../state/edit-mode.svelte.ts';
  import { moduleVisible } from '../state/module-config.svelte.ts';
  import ClimatePill from './ClimatePill.svelte';
  import { centralClimate } from '../state/climate-central.svelte.ts';
  import { appState } from '../state/app.svelte.ts';
  import { familyCalendar } from '../state/calendar.svelte.ts';
  import { IS_DEMO } from '../demo/recording-mode.ts';
  import { m } from '../../paraglide/messages.js';
  import { localeState } from '../state/locale.svelte.ts';
  import { tabGlider } from '../actions/tab-glider.ts';
  import { observeResize } from '../actions/observe-resize.ts';

  let tabletReady = $state(false);
  let tabletPanel = $state('');
  $effect(() => {
    tabletReady = document.documentElement.dataset.tabletShell === 'hauser';
    const ready = () => { tabletReady = true; };
    const panel = (event: Event) => { tabletPanel = (event as CustomEvent<string>).detail; };
    window.addEventListener('hauser:tablet-ready', ready);
    window.addEventListener('hauser:tablet-panel', panel);
    return () => { window.removeEventListener('hauser:tablet-ready', ready); window.removeEventListener('hauser:tablet-panel', panel); };
  });
  const selectedTab = $derived(tabletPanel === 'store' || tabletPanel === 'apps' ? 'apps' : activeTab());
  const showRooms = $derived(imageView && selectedTab === 'home' && !tabletPanel);

  function chooseRoom(id: string) {
    closeDeviceDetail(true);
    layoutManager.setAppliedRoom('slot-1', id);
    appState.currentRoom = id;
  }

  const visibleTabs = $derived(TABS.filter((tab) => {
    if (tab.id === 'system' && !editMode.active) return false;
    // Ablage bleibt aus der öffentlichen Demo heraus (docs/12).
    if (tab.id === 'ablage' && IS_DEMO) return false;
    // Abgeschaltete Module verschwinden sofort, nicht erst beim Neustart.
    if (!moduleVisible(tab.id)) return false;
    return tab.id !== 'calendar' || familyCalendar.sources.length > 0;
  }));

  const tabletTabs = [{ id: 'apps', label: 'Apps', icon: 'i-apps' }];
  const navigationTabs = $derived(!tabletReady ? visibleTabs : visibleTabs.some(tab => tab.id === 'system')
    ? visibleTabs.flatMap(tab => tab.id === 'system' ? [...tabletTabs, tab] : [tab]) : [...visibleTabs, ...tabletTabs]);
  /* ── Gleiter (Owner-Idee 2026-09-12): statt eines Unterstrichs je Tab
     fährt eine Pille hinter dem aktiven Tab her. Sie wird gemessen, nicht
     geraten: Position und Breite des aktiven Knopfs relativ zur Leiste,
     neu bei Tabwechsel, Sichtbarkeit der Tabs und Fenstergröße. Vor der
     ersten Messung gibt es keinen Gleiter — so gleitet er nie aus dem
     Nichts herein. */
  let navEl = $state<HTMLElement | null>(null);
  let glider = $state<{ x: number; w: number } | null>(null);
  let viewportTick = $state(0);
  let climateFits = $state(false);

  $effect(() => {
    void centralClimate.hasClimate;
    const edge = navEl?.parentElement?.querySelector<HTMLElement>('.tab-edge-start');
    const dock = edge?.querySelector<HTMLElement>('.climate-dock');
    if (!edge || !dock) return;
    const measure = () => { climateFits = dock.offsetWidth <= edge.clientWidth; };
    return observeResize(measure, edge, dock);
  });

  $effect(() => {
    void selectedTab;
    void showRooms;
    void navigationTabs;
    void viewportTick;
    void localeState.current;
    const nav = navEl;
    if (!nav) return;
    const measure = () => {
      const el = nav.querySelector<HTMLElement>('.tab.is-active');
      if (!el) { glider = null; return; }
      glider = { x: el.offsetLeft, w: el.offsetWidth };
    };
    /* Nach dem DOM-Update messen, damit die neue is-active-Klasse steht. */
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  });

  function go(target: string) {
    // Der System-Bereich ist Konfiguration: im Bedienen-Modus führt der Tap
    // nicht dorthin, sondern erklärt sofort den Weg über den Knopf oben — und
    // lässt den aufrufenden Screen unangetastet.
    if (target === 'system' && !editMode.active) {
      noteBlockedConfigAttempt(true);
      return;
    }
    if (tabletPanel) window.dispatchEvent(new Event('hauser:tablet-dismiss'));
    closeDeviceDetail(true);  // Detail gehört zum aufrufenden Tab

    showScreen(target as ScreenId);
  }
</script>

<!-- Gleich breite Randzonen halten die Navigation zwischen Klima und Szenen mittig. -->
<svelte:window onresize={() => (viewportTick += 1)} />

<nav class="tab-bar" aria-label={m.nav_main()}>
  <div class="tab-edge tab-edge-start" class:climate-fits={climateFits}>
    {#if centralClimate.hasClimate}
      <ClimatePill label={m.status_climate_central()}
                   coolerLabel={m.status_all_rooms_cooler()}
                   warmerLabel={m.status_all_rooms_warmer()}
                   online={connection().online} />
    {/if}
  </div>

  <div class="tab-nav" class:room-navigation={showRooms} data-tablet-navigation="shared" bind:this={navEl}
       class:has-glider={glider !== null}
       style:--glider-x={glider ? `${glider.x}px` : '0px'}
       style:--glider-w={glider ? `${glider.w}px` : '0px'}>
    {#if showRooms}
      <RoomBar onroom={chooseRoom}>
        {#snippet menu(close)}
          {#each navigationTabs as tab (tab.id)}
            <button type="button" class="pressable" data-nav={tab.id} onclick={() => {
              close();
              if (tab.id === 'apps') { location.href = `hauser-tablet://open/${tab.id}`; return; }
              if (tab.id === 'home') layoutManager.setHomeView('rooms');
              go(tab.id);
            }}>
              <Icon name={tab.icon} cls="icon icon-md" />{tab.label}
            </button>
          {/each}
          <button type="button" class="pressable" onclick={() => {
            close();
            window.dispatchEvent(new Event('hauser:notifications'));
          }}><Icon name="i-bell-outline" cls="icon icon-md" />{m.settings_section_notifications_label()}</button>
        {/snippet}
      </RoomBar>
    {:else}
    {#if glider}<span class="tab-glider" use:tabGlider={glider} aria-hidden="true"></span>{/if}
    {#each navigationTabs as tab (tab.id)}
      <div class="tab-slot" transition:slide={{ axis: 'x', duration: tab.id === 'system' ? tokenDuration(navEl, 'enter') : 0 }}
           inert={tab.id === 'system' && !editMode.active} aria-hidden={tab.id === 'system' && !editMode.active ? true : undefined}>
      <button class="tab pressable" class:is-active={selectedTab === tab.id}
              type="button" data-nav={tab.id} aria-label={tab.label}
              onclick={() => { if (tab.id === 'apps') location.href = `hauser-tablet://open/${tab.id}`; else go(tab.id); }}>
        <Icon name={tab.icon} cls="icon tab-icon" /><span class="tab-label">{tab.label}</span>
      </button>
      </div>
    {/each}
    {/if}
  </div>

  <div class="tab-edge tab-edge-end">
    {#if showRooms && sceneRoom && sceneRoom === appState.currentRoom}
      {#key sceneRoom}<ImageScenes roomId={sceneRoom} {reveal} {onscene} />{/key}
    {/if}
  </div>
</nav>
