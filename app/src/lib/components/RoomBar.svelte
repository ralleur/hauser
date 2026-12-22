<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import { scale } from 'svelte/transition';
  import { createSpring, prefersReducedMotion, tokenDuration } from '../motion/index.ts';
  import { appState } from '../state/app.svelte.ts';
  import { m } from '../../paraglide/messages.js';
  import { longpress } from '../actions/longpress.ts';
  import { editMode, noteBlockedConfigAttempt } from '../state/edit-mode.svelte.ts';
  import { openRoomEdit } from '../state/overlay.svelte.ts';
  import Icon from './Icon.svelte';

  import { art, stages } from '../room-images/scene/art.svelte.ts';

  function configure(id: string) {
    if (editMode.active) openRoomEdit(id);
    else noteBlockedConfigAttempt(true);
  }

  const illustrated = $derived(stages.size > 0 && art.drawn !== 'comic');
  let { onroom, menu }: {
    onroom: (id: string) => void;
    menu: Snippet<[() => void]>;
  } = $props();

  const symbols: [RegExp, string][] = [
    [/wohn|living|lounge|salon|soggiorno|woonkamer/, 'sofa'],
    [/küche|kueche|kitchen|cuisine|cocina|cucina|keuken|cozinha|kuchni/, 'fridge'], // i18n-ignore: multilingual room name matching
    [/kinder|kids|nursery|enfant|bambin/, 'toy-brick'],
    [/bad|bath|dusch|wc\b|bain|baño|bagno|banheiro|łazien/, 'shower'],
    [/schlaf|bed|chambre|dormit|camera|slaap|quarto|sypial/, 'bed'],
    [/büro|buero|arbeit|office|study|studio|bureau|despacho|kantoor|biuro/, 'desk'], // i18n-ignore: multilingual room name matching
    [/esszimmer|dining|comedor|pranzo|eetkamer/, 'silverware'],
    [/garten|garden|jard|giardino|tuin|ogród/, 'tree'],
    [/terrass|balkon|balcon|patio|terrace/, 'flower'],
    [/garage|carport/, 'garage'], [/treppe|stair|keller/, 'stairs'],
    [/wasch|laundry|hauswirtschaft/, 'washing-machine'], [/flur|diele|hall|eingang|entry/, 'door'],
  ];
  function roomSymbol(name: string, id: string) {
    const key = (name + ' ' + id).toLowerCase();
    return symbols.find(([pattern]) => pattern.test(key))?.[1] ?? 'home-outline';
  }

  // One continuous outline weight for the room drawings and the menu.
  const outlines: Record<string,string> = {
    sofa: 'M4.5 10V7Q4.5 4 7.5 4H10Q12 4 12 6V13M12 6Q12 4 14 4H16.5Q19.5 4 19.5 7V10 M6 13H18V11.5a2.25 2.25 0 0 1 4.5 0V17Q22.5 18 21 18H3Q1.5 18 1.5 17V11.5a2.25 2.25 0 0 1 4.5 0V13Z M5 18V20M19 18V20',
    'toy-brick': 'M2 12H22V21H2ZM12 12V21M7 12V3H17V12M12 6.5V7.5M7 15.5V16.5M17 15.5V16.5',
    bed: 'M1.5 5V20M1.5 15H20Q22.5 15 22.5 17.5V20M11 12V7H17Q21 7 21 11V12M8.8 9.5a2.3 2.3 0 1 0-4.6 0 2.3 2.3 0 1 0 4.6 0',
    shower: 'M2 12H22M3.5 12V14A5 5 0 0 0 8.5 19H15.5A5 5 0 0 0 20.5 14V5.5a2 2 0 0 0-4 0M14 6H17M7 19L6 21M17 19L18 21',
    fridge: 'M7 2.5H17Q19 2.5 19 4.5V18.5Q19 20.5 17 20.5H7Q5 20.5 5 18.5V4.5Q5 2.5 7 2.5ZM5 9H19M8 5.5V6.5M8 12V14M7 20.5V21.5M17 20.5V21.5',
    door: 'M2.5 20.5H21.5M7 20.5V3H17V20.5M13.5 11.5V12.5',
    desk: 'M2 13H22M4 13V21M20 13V21M7 3H17V10H7ZM12 10V13M15 13V17H20',
    silverware: 'M4 3V8Q4 11 7 11T10 8V3M7 3V21M19 21V3Q14 5 14 14H19',
    tree: 'M12 15V22M8 22H16M8 17C1 17 1 10 5 8C5 0 18 0 18 8C24 10 22 17 16 17M12 16L8 12M12 16L16 11',
    flower: 'M12 21V13M12 20Q11 15 5 16Q6 21 12 20ZM12 19Q13 14 19 15Q18 20 12 19ZM6 5Q6 13 12 13T18 5L14 7L12 3L10 7Z',
    garage: 'M2 20V8L12 3L22 8V20M6 20V10H18V20M6 13H18M6 16H18',
    stairs: 'M2 20H8V15H13V10H18V5H22M3 13L13 3',
    'washing-machine': 'M5 2H19V22H5ZM5 7H19M8 4.5H9M16 14a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
    'home-outline': 'M2 11L12 3L22 11M5 9V21H10V14H14V21H19V9',
  };

  let open = $state(false);
  let trigger: HTMLButtonElement;
  let popup = $state<HTMLDivElement>();
  let rail = $state<HTMLDivElement>();
  function close() { open = false; }
  async function toggle(event: MouseEvent) {
    open = !open;
    if (open && !event.detail) {
      await tick();
      popup?.querySelector('button')?.focus();
    }
  }

  $effect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (e.target instanceof Node && !trigger.contains(e.target) && !popup?.contains(e.target)) close();
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      close();
      trigger.focus();
    }
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('focusin', outside);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('focusin', outside);
      window.removeEventListener('keydown', escape, true);
    };
  });

  // The phone sheet and tablet shell both own horizontal swipes outside the bar.
  // Capture on movement so a drag that ends on a different room never selects it.
  const pull = createSpring(0);
  let glide = 0;
  let drag: {
    id: number; x: number; left: number; moved: boolean;
    lastX: number; lastTime: number; velocity: number; max: number; limit: number;
  } | undefined;

  function stopGlide() {
    cancelAnimationFrame(glide);
    glide = 0;
  }

  // Keep the real scroll position in bounds. Only the visible strip stretches,
  // with diminishing travel up to half a room button beyond either end.
  function moveTo(left: number, max: number, limit: number) {
    if (!rail) return;
    const position = Math.max(0, Math.min(max, left));
    rail.scrollLeft = position;
    const extra = position - left;
    const shift = limit ? extra / (2 + Math.abs(extra) / limit) : 0;
    if (shift !== pull.current) void pull.set(shift, { instant: true });
  }

  function startDrag(e: PointerEvent) {
    if (!rail || e.button !== 0 || !e.isPrimary) return;
    stopGlide();
    if (pull.current) pull.target = 0;
    const max = rail.scrollWidth - rail.clientWidth;
    // On wide tablets even a full row can fit exactly. Both edges are then
    // immediately reachable, with the same resistance as a longer strip.
    const limit = rail.childElementCount > 1 && !prefersReducedMotion() ? trigger.offsetWidth : 0;
    drag = { id: e.pointerId, x: e.clientX, left: rail.scrollLeft, moved: false,
      lastX: e.clientX, lastTime: e.timeStamp, velocity: 0, max, limit };
  }
  function scrollRooms(e: PointerEvent) {
    if (!rail || !drag || drag.id !== e.pointerId) return;
    const dx = drag.x - e.clientX;
    if (!drag.moved && Math.abs(dx) < 8) return;
    if (!drag.moved) {
      rail.setPointerCapture(e.pointerId);
      drag.moved = true;
      // Pick up a returning strip at its current displacement.
      if (drag.limit) drag.left -= 2 * pull.current / (1 - Math.abs(pull.current) / drag.limit);
    }
    const elapsed = e.timeStamp - drag.lastTime;
    if (elapsed > 0) {
      drag.velocity = (drag.lastX - e.clientX) / elapsed;
      drag.lastX = e.clientX;
      drag.lastTime = e.timeStamp;
    }
    moveTo(drag.left + dx, drag.max, drag.limit);
  }

  function endDrag(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const { moved, max, limit, velocity, lastTime } = drag;
    drag = undefined;
    if (!rail || !moved || !limit) return;
    const pause = tokenDuration(rail, 'fast');
    if (pull.current || e.type !== 'pointerup' || e.timeStamp - lastTime >= pause) {
      pull.target = 0;
      return;
    }
    // Let a flick coast with constant deceleration. At an edge, shorten the
    // glide and let the same spring as a direct pull bring the strip back.
    const from = rail.scrollLeft;
    const duration = tokenDuration(rail, 'enter');
    const travel = velocity * duration / 2;
    if (Math.abs(travel) < 1) return;
    const distance = Math.max(-from - 2 * limit, Math.min(max - from + 2 * limit, travel));
    const time = Math.max(pause, duration * distance / travel);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / time));
      moveTo(from + distance * t * (2 - t), max, limit);
      if (t < 1) glide = requestAnimationFrame(step);
      else { glide = 0; pull.target = 0; }
    };
    glide = requestAnimationFrame(step);
  }

  let previous: string | null = null;
  // Scroll only the strip. A room swipe and a tap keep the same selection in view.
  $effect(() => {
    const node = rail;
    const id = appState.currentRoom;
    if (!node) return;
    close();
    const align = (smooth: boolean) => {
      stopGlide();
      void pull.set(0, { instant: true });
      const room = node.querySelector<HTMLElement>('[aria-current="true"]');
      if (!room || room.dataset.room !== id) return;
      const left = room.offsetLeft, right = left + room.offsetWidth;
      if (left < node.scrollLeft || right > node.scrollLeft + node.clientWidth) {
        node.scrollTo({ left: left - (node.clientWidth - room.offsetWidth) / 2,
          behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'instant' });
      }
    };
    const items = appState.rooms;
    const wrap = items.length > 2 && ((previous === items.at(-1)?.id && id === items[0].id) ||
      (previous === items[0].id && id === items.at(-1)?.id));
    align(!wrap);
    previous = id;
    const observer = new ResizeObserver(() => align(false));
    observer.observe(node);
    return () => { observer.disconnect(); stopGlide(); };
  });
</script>

{#snippet glyph(symbol: string)}
    <span class="room-glyph" class:illustrated aria-hidden="true">
      <Icon name={'i-'+symbol} cls="icon icon-lg" />
      <svg class="room-mark" viewBox="0 0 24 24"><path d={symbol==='menu'?'M3 6.5H21M3 12H21M3 17.5H21':outlines[symbol]} /></svg>
    </span>
{/snippet}

<button class="menu-key pressable" type="button" bind:this={trigger}
        aria-label={m.nav_main()} title={m.nav_main()}
        aria-expanded={open} onclick={toggle}>
  {@render glyph('menu')}
</button>
{#if open}
  <div class="room-menu" bind:this={popup} transition:scale={{ start: 0.94, duration: tokenDuration(rail ?? null, 'normal') }}>
    {@render menu(close)}
  </div>
{/if}
<div class="room-viewport">
<div class="room-rail" bind:this={rail} role="group" aria-label={m.home_room_pages()}
     style:translate={pull.current ? `${pull.current}px 0` : undefined}
     onpointerdown={startDrag} onpointermove={scrollRooms}
     onpointerup={endDrag} onpointercancel={endDrag}
     onlostpointercapture={(e) => { if (e.target === rail) endDrag(e); }}>
  {#each appState.rooms as room (room.id)}
    {@const symbol=roomSymbol(room.name,room.id)}
    <button class="room-key pressable" type="button" title={room.name} data-room={room.id}
            aria-current={room.id === appState.currentRoom ? 'true' : undefined}
            use:longpress={{ onLongPress: () => configure(room.id) }}
            aria-haspopup={room.id === appState.currentRoom ? 'dialog' : undefined}
            onclick={() => room.id === appState.currentRoom ? configure(room.id) : onroom(room.id)}>
      {@render glyph(symbol)}
      <span>{room.name}{#if room.id === appState.currentRoom}<Icon name="i-chevron-up" cls="icon icon-sm" />{/if}</span>
    </button>
  {/each}
</div>
</div>

<style>
  .menu-key, .room-key {
    flex: none;
    color: var(--color-text-secondary);
    display: grid;
    place-content: center;
    justify-items: center;
    min-height: var(--touch-min);
    border-radius: var(--radius-full);
  }
  .menu-key { width: var(--touch-preferred); }
  .room-glyph { display: grid; }
  .room-glyph > :global(*) { grid-area: 1 / 1; }
  .room-glyph:not(.illustrated) .room-mark, .room-glyph.illustrated :global(.icon) { opacity: 0; }
  .room-mark {
    width:var(--icon-lg);height:var(--icon-lg);fill:none;stroke:currentColor;
    stroke-linejoin:var(--room-join,round);stroke-linecap:var(--room-cap,round);
    stroke-width:var(--room-weight,1.5);
  }
  .menu-key .room-mark {stroke-width:calc(var(--room-weight,1.5) + .25)}
  .room-viewport {
    display: flex;
    min-width: 0;
    overflow: clip;
  }
  .room-rail {
    position: relative;
    display: flex;
    min-width: 0;
    padding-block: var(--space-1);
    overflow-x: auto;
    scrollbar-width: none;
    overscroll-behavior-x: contain;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
    gap: var(--space-1);
  }
  .room-rail::-webkit-scrollbar { display: none; }
  .room-key {
    width: calc(2 * var(--touch-preferred));
    gap: var(--space-1);
    grid-template-columns: minmax(0, 1fr);
    padding-inline: var(--space-2);
    font-weight: var(--font-weight-medium);
    font-size: var(--text-2xs);
    transition: background var(--duration-normal) var(--ease-out), color var(--duration-normal) var(--ease-out);
  }
  .room-key[aria-current] { width:calc(2 * var(--touch-preferred) + var(--icon-sm)); }
  .room-key span :global(.icon) { vertical-align: middle; }
  .room-key span { max-width: 100%; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
  .room-key[aria-current], .menu-key[aria-expanded=true] {
    color: var(--color-accent-warm);
    background: color-mix(in srgb, currentColor 16%, transparent);
  }
  .room-menu {
    position: absolute;
    z-index: 1;
    transform-origin: bottom left;
    left: 0;
    bottom: calc(100% + var(--space-2));
    min-width: calc(4 * var(--touch-preferred));
    max-height: calc(100dvh - var(--bar-bottom) - var(--bar-top) - var(--space-8));
    overflow-y: auto;
    overscroll-behavior: contain;
    border-radius: var(--radius-2xl);
    padding: var(--space-2);
    background: var(--glass-face, var(--pill-face));
    border: 1px solid var(--pill-border);
    box-shadow: var(--pill-edge);
    -webkit-backdrop-filter: var(--glass-blur);
    backdrop-filter: var(--glass-blur);
  }
  .room-menu > :global(button) {
    display: flex;
    width: 100%;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--touch-min);
    padding-inline: var(--space-3);
    color: var(--color-text-primary);
  }
  .room-menu > :global(button:is(:hover, :focus-visible)) { color: var(--color-accent-warm); }
  .room-menu :global(svg) { width: var(--icon-md); height: var(--icon-md); fill: none; stroke: currentColor; stroke-width: 1.8; }
</style>
