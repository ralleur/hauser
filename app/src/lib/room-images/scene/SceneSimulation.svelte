<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { m } from '../../../paraglide/messages.js';
  import { simulation, setSimulatedWeather } from '../../state/simulation.svelte.ts';
  import { prefersReducedMotion } from '../../motion/index.ts';
  import { selection, liveFrame, loadDemoScene } from './state.svelte.ts';
  import { initialFrame, type Shade, type Fabric } from './model.ts';

  let { roomId }:{roomId:string}=$props();
  const active=$derived(selection(roomId));
  const frame=$derived(active && liveFrame(roomId,active.scene,active.bindings));
  const labels:Record<string,()=>string>={globe:m.studio_globe,read:m.studio_read,table:m.studio_table,
    left:m.dev_remote_left,middle:m.studio_middle,right:m.dev_remote_right};
  let motion=0;
  let limits=$state<Record<string,string>>({});
  const journeys=new Map<string,number>();
  function stop(){cancelAnimationFrame(motion);journeys.clear();}
  function reset(){stop();simulation.scene=null;limits={};}
  $effect(()=>{void active;return reset;});
  function draft(){
    const master=active!.scene.master;
    if(simulation.scene?.master!==master || simulation.scene.room!==roomId)
      simulation.scene={room:roomId,master,lights:{},shades:{},intensity:70};
    return simulation.scene;
  }
  function mix(){
    reset();
    const example=initialFrame(active!.scene,true);
    const local=draft();
    local.shades=example.shades;
    local.lights=example.lights;
    simulation.dusk=1;
    setSimulatedWeather('rainy');
  }
  function change(id:string,patch:Partial<Shade>){
    journeys.delete(id);
    draft().shades[id]={...frame!.shades[id],...patch};
  }
  function travel(target:number){
    stop();
    for(const [id,s] of Object.entries(frame!.shades)){
      if(s.type!=='none' && limits[id]!=='offline'){
        change(id,{});
        journeys.set(id,s.closed??0);
      }
    }
    const start=performance.now();
    function step(now:number){
      const t=prefersReducedMotion()?1:Math.max(0,Math.min(1,(now-start)/1050));
      for(const [id,from] of journeys)draft().shades[id].closed=limits[id]==='binary'&&t<1?from:
        Math.round(from+(target-from)*t*t*(3-2*t));
      if(t<1 && journeys.size)motion=requestAnimationFrame(step);
      else stop();
    }
    step(start);
  }
</script>

{#if active && frame}
  <div class="sim-row">
    <div class="sim-buttons is-wrap">
      {#each ['wind','storm'] as sky}
        <button class="sim-btn pressable" class:is-active={simulation.scene?.sky===sky}
          onclick={()=>draft().sky=sky as 'wind'|'storm'}>{sky==='wind'?m.weather_ui_wind():m.studio_storm()}</button>
      {/each}
      <button class="sim-btn pressable" onclick={()=>{reset();simulation.weather=null;simulation.dusk=null;simulation.lightsOff=null;}}>{m.studio_live()}</button>
    </div>
    <label class="sim-label">{m.studio_intensity()}
      <input type="range" min="1" max="100" value={frame.intensity} oninput={e=>draft().intensity=e.currentTarget.valueAsNumber}/>
    </label>
    {#if roomId==='wohnzimmer' && import.meta.env.VITE_DEMO==='1' && import.meta.env.VITE_BACKEND==='fake' && ['hauser','folk'].includes(active.scene.source)}
      <div class="sim-buttons">
        {#each ['hauser','folk'] as source}
          <button class="sim-btn pressable" class:is-active={active.scene.source===source}
            onclick={()=>loadDemoScene(source as 'folk'|'hauser')}>{source==='hauser'?'Hauser':'Folk'}</button>
        {/each}
        <button class="sim-btn pressable" onclick={mix}>80/100/35</button>
      </div>
    {/if}
    <details>
      <summary>{m.studio_shades()}</summary>
      <p class="sim-hint">{m.studio_range()}</p>
      {#each active.scene.windows as w,i (w.id)}
        {@const s=frame.shades[w.id]}
        {@const label=labels[w.id]?.()??m.rimg_object_window()+' '+(i+1)}
        <div class="sim-label">
          {label}
          <select aria-label={m.img_style()+' '+label} value={s.type}
            onchange={e=>change(w.id,{type:e.currentTarget.value as Fabric})}>
            <option value="roll">{m.studio_roll()}</option><option value="screen">{m.studio_screen()}</option>
            <option value="none">{m.studio_bare()}</option>
          </select>
          <select aria-label={m.dev_device()+' '+label} value={limits[w.id]??''}
            onchange={e=>{journeys.delete(w.id);limits[w.id]=e.currentTarget.value;if(limits[w.id])change(w.id,{closed:null});}}>
            <option value="">{m.dev_position()}</option><option value="binary">{m.studio_binary()}</option>
            <option value="offline">{m.studio_offline()}</option>
          </select>
          <output>{s.closed===null||s.type==='none'?'–':limits[w.id]==='binary'?(s.closed?m.dev_close():m.dev_open()):s.closed+' %'}</output>
        </div>
        {#if limits[w.id]==='binary'}
          <div class="sim-buttons">{#each [0,100] as pos}
            <button class="sim-btn" onclick={()=>change(w.id,{closed:pos})}>{pos?m.dev_close():m.dev_open()}</button>
          {/each}</div>
        {:else}
          <input class="sim-slider" type="range" aria-label={m.studio_shades()+' '+label} value={s.closed??0}
            disabled={limits[w.id]==='offline'||s.type==='none'} onpointerdown={()=>journeys.delete(w.id)}
            oninput={e=>change(w.id,{closed:e.currentTarget.valueAsNumber})}/>
        {/if}
      {/each}
      <div class="sim-buttons">
        <button class="sim-btn" onclick={()=>travel(0)}>{m.studio_open()}</button>
        <button class="sim-btn" onclick={()=>travel(100)}>{m.studio_shut()}</button>
      </div>
    </details>
    <details>
      <summary>{m.studio_pins()}</summary>
      {#each active.scene.lights as lamp,i (lamp.id)}
        {@const power=frame.lights[lamp.id]}
        {@const label=labels[lamp.id]?.()??m.cat_light()+' '+(i+1)}
        <div class="sim-label">{label}<output>{power.level} % · {power.kelvin} K</output></div>
        <div class="sim-buttons">
          <input class="sim-slider" type="range" aria-label={label+' '+m.dev_brightness()} value={power.level}
            oninput={e=>draft().lights[lamp.id]={...power,level:e.currentTarget.valueAsNumber}}/>
          <input class="sim-slider" type="range" aria-label={label+' '+m.dev_color_temp()} min="2000" max="6500" step="100" value={power.kelvin}
            oninput={e=>draft().lights[lamp.id]={level:power.level,kelvin:e.currentTarget.valueAsNumber}}/>
        </div>
      {/each}
    </details>
    <p class="sim-hint">{m.studio_local()}</p>
  </div>
{/if}
<style>
  select {max-width:32%}
  summary {cursor:pointer;padding-block:var(--space-2)}
</style>
