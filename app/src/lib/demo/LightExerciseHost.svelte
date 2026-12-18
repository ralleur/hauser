<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import '../../styles/fonts.css';
  import { isLocale, overwriteGetLocale, type Locale } from '../../paraglide/runtime.js';
  import { lampIds } from './exercise-scene.ts';
  import LightExercise from './LightExercise.svelte';

  const params = new URLSearchParams(location.search);
  const requested = params.get('lang');
  const selected = lampIds.find(id => id === params.get('selected')) ?? '';
  let locale = $state<Locale>(isLocale(requested) ? requested : 'en');
  // The tour owns the language. Keep it reactive and local to this frame.
  overwriteGetLocale(() => locale);
  $effect(() => { document.documentElement.lang = locale; });

  function receive({ source, origin, data }: MessageEvent) {
    if (source !== parent || origin !== location.origin || data?.source !== 'hauser-story') return;
    if (data.type === 'locale' && isLocale(data.locale)) locale = data.locale;
  }
  function send(type: 'ready' | 'error' | 'install' | 'close') {
    parent.postMessage({ source: 'hauser-first-light', type }, location.origin);
  }
  function escape(event: KeyboardEvent) {
    if (event.key === 'Escape' && !event.defaultPrevented) send('close');
  }
</script>

<svelte:window onmessage={receive} onkeydown={escape} />
<svelte:boundary onerror={() => send('error')}>
  <LightExercise {locale} {selected} onready={() => send('ready')} onerror={() => send('error')}
    oninstall={() => send('install')} onclose={() => send('close')} />
</svelte:boundary>

<style>
  :global(html), :global(body) { background: transparent; }
  :global(html) { overflow-y: auto; }
  :global(button), :global(select) { font: inherit; color: inherit; touch-action: manipulation; }
  :global(button) { cursor: pointer; border: 0; background: none; }
</style>
