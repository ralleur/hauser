<script lang="ts">
  import { m } from '../../paraglide/messages.js';
  import { appState } from '../state/app.svelte.ts';
  import { layoutManager } from '../state/layout-manager.svelte.ts';
  import {
    AUTO_HIDE_SECONDS_MAX, AUTO_HIDE_SECONDS_MIN, DEFAULT_LAYOUT_CONFIG, ROOMS_ROWS_MAX, panelSizeOf, widthPreset,
  } from '../state/layout-config.ts';
  import { PANEL_ROOMS_PER_PAGE_MAX, PANEL_ROOMS_PER_PAGE_MIN } from '../state/panel-room-pages.ts';
  import { swipeleft } from '../actions/swipeleft.ts';
  import { prefersReducedMotion } from '../motion/index.ts';
  import ImageControlNotice from './ImageControlNotice.svelte';
  import TickScale from './TickScale.svelte';
  import { tick } from 'svelte';

  // Anzeigeeinstellungen gelten sofort. Ein Tipp daneben oder Escape schließt.
  let dialog = $state<HTMLElement>();
  let previouslyFocused: HTMLElement | null = null;
  let wasOpen = false;
  const config = $derived(layoutManager.applied);
  /* Der Dialog behält seine Breite, während der Regler die Seitenleiste
     verstellt: die Vorschau läuft im Panel, nicht im Dialog selbst. */
  const panelWidth = $derived(widthPreset(config).totalPercent);
  const secondSlot = $derived(config.slots[1] ?? null);

  $effect(() => {
    if (layoutManager.open && !wasOpen) {
      previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      layoutManager.reconcileRooms(appState.rooms.map((room) => room.id));
      void tick().then(() => dialog?.focus());
    } else if (!layoutManager.open && wasOpen) {
      void tick().then(() => previouslyFocused?.focus());
    }
    wasOpen = layoutManager.open;
  });

  function close() {
    layoutManager.hide();
    if (prefersReducedMotion()) layoutManager.finishHide();
  }

  function onAnimationEnd(event: AnimationEvent) {
    if (event.target === event.currentTarget && layoutManager.closing) layoutManager.finishHide();
  }

  function closeOnScrim(event: MouseEvent) {
    if (event.target === event.currentTarget) close();
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      close();
      return;
    }
    if (event.key !== 'Tab' || !dialog) return;
    const focusable = [...dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )];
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

  function roomForNewSlot(): string | null {
    const fallbackRoomId = appState.rooms[0]?.id ?? null;
    const occupied = new Set(config.slots.map((slot) => slot.roomId ?? fallbackRoomId));
    return appState.rooms.find((room) => !occupied.has(room.id))?.id ?? fallbackRoomId;
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if layoutManager.open}
  <div class="layout-dialog-scrim" class:has-two-slots={config.slots.length === 2}
       role="presentation" onclick={closeOnScrim}>
    <div class="layout-dialog" class:is-closing={layoutManager.closing}
         role="dialog" aria-modal="true" aria-label={m.display_settings()}
         tabindex="-1" bind:this={dialog}
         use:swipeleft={{ onSwipe: close, direction: 'right', angle: 70, ignore: '.tickscale', enabled: !layoutManager.closing }}
         onanimationend={onAnimationEnd}>

      <header class="layout-dialog-head">
        <h2 class="ld-title">{m.display_settings()}</h2>
        <button class="text-btn pressable" type="button"
                onclick={() => layoutManager.reset()}>{m.layout_reset()}</button>
        <button type="button" class="ld-close pressable" aria-label={m.common_close()} onclick={close}>×</button>
      </header>

      <div class="layout-config-section layout-slider-settings">
          <!-- R30: Vollbild ist der gewohnte Stand (ein Raumbild, Raumauswahl
               in der Kontrollfläche). „Alle Räume" zeigt Kacheln statt Bild und
               gibt die Kontrollfläche ganz den Szenen und Geräten. -->
          <div class="layout-slider-setting">
            <div class="layout-slider-head">
              <span>{m.layout_home_view()}</span>
            </div>
            <div class="choice-pill" role="radiogroup" aria-label={m.layout_home_view()}>
              <button class="choice-seg pressable" type="button" role="radio"
                      aria-checked={config.homeView === 'image'}
                      onclick={() => layoutManager.setHomeView('image')}>{m.layout_home_view_image()}</button>
              {#if config.sidebar}
              <button class="choice-seg pressable" type="button" role="radio"
                      aria-checked={config.homeView === 'fullscreen'}
                      onclick={() => layoutManager.setHomeView('fullscreen')}>{m.layout_home_view_fullscreen()}</button>
              {/if}
              <button class="choice-seg pressable" type="button" role="radio"
                      aria-checked={config.homeView === 'rooms'}
                      onclick={() => layoutManager.setHomeView('rooms')}>{m.layout_home_view_rooms()}</button>
            </div>
            <ImageControlNotice />
            <label class="layout-slider-head">
              {m.layout_sidebar()}
              <input type="checkbox" checked={config.sidebar} onchange={() => layoutManager.setSidebar(!config.sidebar)} />
            </label>
          </div>

          {#if config.sidebar}
          <div class="layout-slider-setting">
            <div class="layout-slider-head">
              <span>{m.layout_size_adjust()}</span>
              <button class="text-btn pressable" type="button"
                      onclick={() => layoutManager.setPanelSize(DEFAULT_LAYOUT_CONFIG.panelSize)}>{m.layout_default()}</button>
            </div>
            <!-- Dieselbe Leiter wie am Lichtdimmer, nur liegend: Der Regler
                 zeigt seine Schritte, statt sie hinter einem Knopf zu
                 verstecken (Owner-Wunsch 2026-09-06). -->
            <TickScale ariaLabel={m.layout_size_aria()} orientation="horizontal" mode="fill"
                       value={panelSizeOf(config)}
                       min={0} max={100} step={1} keyStep={5}
                       onInput={(value) => layoutManager.setPanelSize(value)}
                       format={() => `${Math.round(panelWidth)}%`} />
          </div>

          {/if}
          <!-- Vollbild: die Raumauswahl legt ihre Spalten selbst nach der Zahl
               der Räume fest; hier steht nur die Obergrenze je Seite, damit
               es bei vielen Räumen keine Mini-Kacheln gibt (#40). -->
          {#if config.sidebar && config.homeView !== 'rooms'}
            <div class="layout-slider-setting">
              <div class="layout-slider-head">
                <span>{m.layout_rooms_per_page()}</span>
                <button class="text-btn pressable" type="button"
                        onclick={() => layoutManager.setRoomsPerPageMax(DEFAULT_LAYOUT_CONFIG.roomsPerPageMax)}>{m.layout_default()}</button>
              </div>
              <TickScale ariaLabel={m.layout_rooms_per_page()} orientation="horizontal" mode="fill"
                         value={config.roomsPerPageMax}
                         min={PANEL_ROOMS_PER_PAGE_MIN} max={PANEL_ROOMS_PER_PAGE_MAX} step={1} keyStep={1}
                         tickCount={PANEL_ROOMS_PER_PAGE_MAX - PANEL_ROOMS_PER_PAGE_MIN + 1}
                         onInput={(value) => layoutManager.setRoomsPerPageMax(Math.round(value))}
                         format={(value) => String(Math.round(value))} />
            </div>
          {/if}

          {#if config.homeView === 'rooms'}
          <div class="layout-slider-setting">
            <div class="layout-slider-head">
              <span>{m.layout_rooms_per_row()}</span>
              <button class="text-btn pressable" type="button"
                      onclick={() => layoutManager.setRoomsPerRow(DEFAULT_LAYOUT_CONFIG.roomsPerRow)}>{m.layout_default()}</button>
            </div>
            <!-- Vier Werte, vier Sprossen: Hier fällt die Leiter mit den
                 möglichen Werten zusammen, und man sieht sofort, wo man steht. -->
            <TickScale ariaLabel={m.layout_rooms_per_row()} orientation="horizontal" mode="fill"
                       value={config.roomsPerRow}
                       min={1} max={4} step={1} keyStep={1} tickCount={4}
                       onInput={(value) => layoutManager.setRoomsPerRow(Math.round(value))}
                       format={(value) => String(Math.round(value))} />
          </div>
          {/if}

          <!-- Alle Räume: so viele Zeilen stehen auf einmal im Bild, der Rest
               scrollt wie am Telefon. Im Vollbild gibt es kein Raster, dort
               bliebe der Regler ohne Wirkung. -->
          {#if config.homeView === 'rooms'}
            <div class="layout-slider-setting">
              <div class="layout-slider-head">
                <span>{m.layout_rooms_rows()}</span>
                <button class="text-btn pressable" type="button"
                        onclick={() => layoutManager.setRoomsRows(DEFAULT_LAYOUT_CONFIG.roomsRows)}>{m.layout_default()}</button>
              </div>
              <TickScale ariaLabel={m.layout_rooms_rows()} orientation="horizontal" mode="fill"
                         value={config.roomsRows}
                         min={1} max={ROOMS_ROWS_MAX} step={1} keyStep={1} tickCount={ROOMS_ROWS_MAX}
                         onInput={(value) => layoutManager.setRoomsRows(Math.round(value))}
                         format={(value) => String(Math.round(value))} />
            </div>
          {/if}

          {#if config.sidebar}
          <!-- Die Kontrollfläche geht nach einer Weile ohne Berührung aus dem
               Bild, damit das Raumbild wirkt (simon42-Forum 2026-09-26); die
               nächste Berührung holt sie zurück. -->
          <div class="layout-slider-setting">
            <div class="layout-slider-head">
              <span>{m.layout_auto_hide()}</span>
            </div>
            <div class="choice-pill" role="radiogroup" aria-label={m.layout_auto_hide()}>
              <button class="choice-seg pressable" type="button" role="radio"
                      aria-checked={!config.panelAutoHide}
                      onclick={() => layoutManager.setPanelAutoHide(false)}>{m.layout_auto_hide_never()}</button>
              <button class="choice-seg pressable" type="button" role="radio"
                      aria-checked={config.panelAutoHide}
                      onclick={() => layoutManager.setPanelAutoHide(true)}>{m.layout_auto_hide_auto()}</button>
            </div>
            {#if config.panelAutoHide}
              <div class="layout-slider-head">
                <span>{m.layout_auto_hide_after()}</span>
                <button class="text-btn pressable" type="button"
                        onclick={() => layoutManager.setPanelAutoHide(true, DEFAULT_LAYOUT_CONFIG.panelAutoHideSeconds)}>{m.layout_default()}</button>
              </div>
              <TickScale ariaLabel={m.layout_auto_hide_after()} orientation="horizontal" mode="fill"
                         value={config.panelAutoHideSeconds}
                         min={AUTO_HIDE_SECONDS_MIN} max={AUTO_HIDE_SECONDS_MAX} step={5} keyStep={5}
                         onInput={(value) => layoutManager.setPanelAutoHide(true, value)}
                         format={(value) => `${Math.round(value)} s`} />
            {/if}
          </div>

          <!-- Zweite Kontrollfläche: unten, und mit festem Raum — sie zeigt
               dauerhaft den gewählten Raum, die erste bleibt die bewegliche. -->
          {#if secondSlot}
            <div class="layout-slider-setting">
              <div class="layout-slider-head">
                <span>{m.layout_second_room()}</span>
                <button class="text-btn danger-btn pressable" type="button"
                        aria-label={m.layout_remove_second()}
                        onclick={() => layoutManager.removeSlot()}>{m.layout_remove_short()}</button>
              </div>
              <div class="layout-room-choice" role="radiogroup" aria-label={m.layout_second_room()}>
                {#each appState.rooms as room (room.id)}
                  <button class="choice-seg pressable" type="button" role="radio"
                          aria-checked={secondSlot.roomId === room.id}
                          onclick={() => layoutManager.setRoom(secondSlot.id, room.id)}>{room.name}</button>
                {/each}
              </div>
            </div>
          {:else}
            <button class="secondary-btn pressable" type="button"
                    onclick={() => layoutManager.addSlot(roomForNewSlot())}>{m.layout_add_second()}</button>
          {/if}
          {/if}
      </div>
    </div>
  </div>
{/if}
