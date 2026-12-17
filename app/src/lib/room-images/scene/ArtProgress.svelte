<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { m } from '../../../paraglide/messages.js';
  import { appState } from '../../state/app.svelte.ts';
  import Icon from '../../components/Icon.svelte';
  import { artActivity, artNames, artProgress, catalogue } from './art.svelte.ts';

  let { asset, overview=false }:{asset?:string;overview?:boolean}=$props();
  const run=$derived(artProgress(asset?catalogue.assets.filter(r=>r.assetId===asset):catalogue.assets));
  const title=$derived(run.pending?m.pictures_working():run.failed?m.art_gallery():m.pictures_finished());
  const room=$derived(appState.rooms.find(r=>r.id===run.active?.roomId)?.name);
  const current=$derived(run.active?.progress);
  const queued=$derived(run.pending-Number(!!current));
</script>

{#if run.pending || (overview && run.total && artActivity.showResult)}
  <section class="art-progress" class:complete={!run.pending && !run.failed} aria-label={m.art_gallery()}>
    <div class="summary" role="status" aria-atomic="true">
      <div class="heading">
        {#if run.pending}<span class="spinner" aria-hidden="true"></span>
        {:else if !run.failed}<Icon name="i-check" cls="icon icon-md" />{/if}
        <strong>{title}</strong>
        {#if run.total}<span class="amount">{m.pictures_progress({ready:run.ready,total:run.total})}</span>{/if}
        {#if !run.pending}
          <button type="button" aria-label={m.common_close()} onclick={()=>artActivity.showResult=false}><Icon name="i-close" cls="icon icon-sm" /></button>
        {/if}
      </div>
      {#if run.total}
        <progress value={run.ready} max={run.total} aria-label={title} aria-valuetext={m.pictures_progress({ready:run.ready,total:run.total})}></progress>
      {/if}
      {#if run.pending || run.failed}
        <div class="details">
          {#if artActivity.stale}
            <span>{m.pictures_interrupted()}</span>
          {:else if current?.active}
            <span><b>{room} · {artNames[current.active]()}</b> · {current.phase==='saving'?m.pictures_saving():current.phase==='preparing'?m.pictures_prepared():m.pictures_drawing()}</span>
          {:else if run.pending}
            <span>{run.total?m.pictures_queued():m.art_working({count:run.pending})}</span>
          {/if}
          {#if queued && run.total && !artActivity.stale}<span>{m.pictures_waiting({count:queued})}</span>{/if}
          {#if run.failed}<span class="failed">{m.pictures_failed({count:run.failed})}</span>{/if}
        </div>
      {/if}
    </div>
    {#if !overview && run.pending && run.total}<small>{m.pictures_background()}</small>{/if}
  </section>
{/if}

<style>
  .art-progress {--ink:var(--color-accent-warm);padding:var(--space-3) var(--space-4);border:1px solid var(--color-border);
    border-radius:var(--radius-lg);background:var(--color-surface-2);color:var(--color-text-primary);text-align:left}
  .complete {--ink:var(--color-success)}
  .heading,.details {display:flex;align-items:center;gap:var(--space-1) var(--space-2);flex-wrap:wrap}
  .heading {font-size:var(--text-base)}
  .heading strong,.details b {font-weight:var(--font-weight-semibold)}
  .spinner {width:var(--icon-sm);height:var(--icon-sm);box-sizing:border-box;border:var(--space-1) solid var(--ink);
    border-right-color:transparent;border-radius:var(--radius-full);animation:spin var(--duration-dusk) linear infinite}
  @keyframes spin {to{transform:rotate(1turn)}}
  @media(prefers-reduced-motion:reduce){.spinner{animation:none}}
  .amount {font-variant-numeric:tabular-nums;margin-left:auto;font-size:var(--text-sm);white-space:nowrap;font-weight:var(--font-weight-semibold)}
  progress {display:block;width:100%;height:var(--space-2);appearance:none;border:none;overflow:hidden;border-radius:var(--radius-full);margin-top:var(--space-2);background:var(--color-border);accent-color:var(--ink)}
  progress::-webkit-progress-bar {background:var(--color-border)}
  progress::-webkit-progress-value {background:var(--ink);border-radius:var(--radius-full);transition:width var(--duration-enter)}
  progress::-moz-progress-bar {background:var(--ink);border-radius:var(--radius-full)}
  .details,small {margin-top:var(--space-2);color:var(--color-text-secondary);font-size:var(--text-sm);line-height:var(--leading-normal)}
  .details {justify-content:space-between}
  .details b {color:var(--color-text-primary)}
  small {display:block;font-size:var(--text-xs)}
  .failed {color:var(--color-error)}
  button {display:grid;place-items:center;min-height:var(--touch-min);min-width:var(--touch-min);background:none;border:0;color:inherit;cursor:pointer}
</style>
