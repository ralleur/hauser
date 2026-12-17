<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
  import { defaultUuid } from '../../state/room-image-wizard-state.ts';
  import { m } from '../../../paraglide/messages.js';
  import { untrack } from 'svelte';
  import RoomObjectEditor from '../../components/settings/RoomObjectEditor.svelte';
  import { rectangle, type Point } from '../object-shapes.ts';
  import { assetURL } from './render.ts';
  import { indirect, stripPath, lampPlacement, type Scene, type Lamp, type Surface, type Bindings } from './model.ts';
  import type { RoomImageRegion } from '../../state/room-image-library-client.ts';
  import { aim, clamp, lightProfile, mounts, place, type Mount } from './mounting.ts';
  import { devicesIn } from './state.svelte.ts';
  import { roomLightPlacements } from '../../state/immersion-light.svelte.ts';
  import { bindingsFor, objectName } from './prepare.ts';
  import { bindingIssues } from './link.ts';
  let { scene, roomId, bindings, apply, close, start='light', local=false }: {
    local?:boolean;
    scene:Scene; roomId:string; bindings:Bindings; start?:'light'|'devices';
    apply:(s:Scene,b:Bindings)=>void; close:()=>void;
  }=$props();
  let draft=$state<Scene>(untrack(()=>$state.snapshot(scene)));
  let mode=$state<'light'|'frame'|'glass'|'surfaces'|'devices'>(untrack(()=>start));
  let links=$state<Bindings>(untrack(()=>$state.snapshot(bindings)));
  const devices=$derived(devicesIn(roomId));
  const map=$derived(bindingsFor(roomId,draft,links,false,local));
  const issues=$derived(bindingIssues(draft,map,devices));
  const conflicts=$derived(issues.conflicts);
  const pins=$derived(roomLightPlacements(roomId));
  const objects=$derived([...draft.lights,...draft.windows]);
  let focus=$state('');
  const current=$derived(objects.find(o=>o.id===focus)??objects.find(o=>!map[o.id].entityId)??objects[0]);
  const labels={wall:m.scene_wall,ceiling:m.scene_ceiling,standing:m.rimg_object_floor,table:m.scene_furniture};
  const pending=$state<Record<string,boolean>>({});
  const unresolved=$derived(draft.lights.findIndex(l=>pending[l.id]));
  let selected=$state(0);
  let lamp=$derived(draft.lights[selected]);
  const mount=$derived(lamp?.anchor??lamp?.placement);
  let stage=$state<HTMLDivElement>();
  let stageWidth=$state(0);
  let dragOffset:Point|null=null;
  let handle=0;
  function railHandle(l:Lamp,i:number,p:Point){
    const path=stripPath(l)!;
    const dest=path[i],x=clamp(p.x),y=clamp(p.y);
    if(path.some(q=>q!==dest && Math.hypot(q.x-x,q.y-y)<.005))return;
    if(i===0 && l.anchor?.target){
      const target=l.anchor.target;
      target.x=clamp(target.x+x-l.x);
      target.y=clamp(target.y+y-l.y);
    }
    Object.assign(dest,{x,y});
  }
  function toggleCorner(l:Lamp){
    const anchor=l.anchor!;
    if(anchor.corner)delete anchor.corner;
    else if(anchor.end)anchor.corner={x:(l.x+anchor.end.x)/2,y:(l.y+anchor.end.y)/2};
  }
  const ratio=$derived(draft.width/draft.height);
  const profile=$derived(lamp?.anchor ? lamp.glow??lightProfile(lamp,ratio) : undefined);
  const automatic=$derived(local && !!lamp?.anchor && !lamp.glow);
  function direction(value:'auto'|number|null) {
    const spot=lamp.direction!==null;
    aim(lamp,value==='auto'?null:value,ratio);
    if(!lamp.anchor)return;
    if(value==='auto')lamp.glow=undefined;
    else if(!lamp.glow || spot!==(value!==null))lamp.glow=lightProfile(lamp,ratio);
  }
  function shape(axis:number,value:number) {
    if(!profile)return;
    if(automatic)direction(0);
    lamp.glow??=lightProfile(lamp,ratio);
    lamp.glow[axis]=value;
  }
  // Keep the tap coordinates fixed while separating adjacent number badges.
  function badgeSide(lamp:Lamp) {
    if(!stage || !stageWidth)return '';
    const min=parseFloat(getComputedStyle(stage).getPropertyValue('--touch-min'));
    const neighbor=draft.lights.find(l=>l.id!==lamp.id &&
      Math.hypot(l.x-lamp.x,(l.y-lamp.y)/ratio)*stageWidth<min);
    if(!neighbor)return '';
    return lamp.x<neighbor.x || lamp.x===neighbor.x && lamp.id<neighbor.id ? 'left' : 'right';
  }
  type Region=RoomImageRegion & {id?:string};
  const full=(points:Point[])=>{
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
    return rectangle({x:Math.min(...xs),y:Math.min(...ys)},{x:Math.max(...xs),y:Math.max(...ys)});
  };
  const regions=$derived<Region[]>(mode==='surfaces'
    ? draft.surfaces.filter(o=>['seating','table','floor'].includes(o.kind)).map(o=>({kind:o.kind as Region['kind'],points:o.points,id:o.id}))
    : draft.windows.map(o=>({kind:'window',points:mode==='frame'?o.frame:o.visible[0],id:o.id})));
  function accept(list:Region[]) {
    if(mode==='surfaces'){
      const editable=list.filter(o=>['seating','table','floor'].includes(o.kind)) as Surface[];
      draft.surfaces=[...draft.surfaces.filter(o=>!['seating','table','floor'].includes(o.kind)),
        ...editable.map((o):Surface=>draft.version===1 ? o : {
          depth:[.15,.35],axis:'y',holes:[],confidence:.4,
          ...draft.surfaces.find(s=>s.id===o.id),...o,id:o.id??'s-'+defaultUuid(),
        })];
    } else {
      draft.windows=list.map(r=>{
        const prior=draft.windows.find(w=>w.id===r.id);
        const frame=r.points.length===4?r.points:full(r.points);
        if(!prior)return {id:'w-'+defaultUuid(),frame,visible:[r.points],holes:[]};
        return mode==='frame'?{...prior,frame}:{...prior,visible:[r.points,...prior.visible.slice(1)]};
      });
    }
    mode='light';
  }
  function position(p:Point,choice?:Mount) {
    place(draft,lamp,p,choice);
    pending[lamp.id]=(lamp.anchor??lamp.placement)!.confidence<.65;
  }
  function point(e:MouseEvent) {
    const rect=stage!.getBoundingClientRect();
    return {x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height};
  }
  function move(e:PointerEvent) {
    if(!dragOffset||!lamp||!stage)return;
    const p=point(e);
    const next={x:p.x+dragOffset.x,y:p.y+dragOffset.y};
    if(stripPath(lamp))railHandle(lamp,handle,next);
    else position(next);
  }
  function depth(step:number) {
    if(!mount)return;
    mount.depth=Math.min(1,Math.max(.02,mount.depth+step));
    if(lamp.anchor?.target)aim(lamp,lamp.direction,ratio);
  }
  function add(p:Point,entityId='',radius=.018) {
    if(draft.lights.length>=10)return;
    const next:Lamp={id:'l-'+defaultUuid(),x:p.x,y:p.y,direction:null,radius,kelvin:3000,pass:'',gain:1.75};
    draft.lights.push(next);
    selected=draft.lights.length-1;
    focus=next.id;
    if(local)links[next.id]={entityId};
    if(!entityId || draft.version===2)position(p);
    if(entityId)pending[next.id]=false;
  }
  function link(id:string,entityId:string) {
    focus=id;
    const b=map[id];
    links[id]=b.type===undefined?{entityId}:{entityId,type:entityId?(b.type==='none'?'roll':b.type):'none'};
  }
</script>

<div class="line tools">
  <button type="button" aria-pressed={mode==='light'} onclick={()=>mode='light'}>{m.studio_pins()}</button>
  <button type="button" aria-pressed={mode==='frame'} onclick={()=>mode='frame'}>{m.studio_frame()}</button>
  <button type="button" aria-pressed={mode==='glass'} onclick={()=>mode='glass'}>{m.studio_glass()}</button>
  <button type="button" aria-pressed={mode==='devices'} onclick={()=>mode='devices'}>{m.room_devices()}</button>
  <button type="button" aria-pressed={mode==='surfaces'} onclick={()=>mode='surfaces'}>{m.img_surfaces()}</button>
</div>
{#if mode==='light'||mode==='devices'}
  <div class="workspace" bind:this={stage} bind:clientWidth={stageWidth} role="application" aria-label={m.scene_correct()} style:aspect-ratio={ratio}
    onpointermove={move} onpointerup={()=>dragOffset=null} onpointercancel={()=>dragOffset=null}>
    <img alt={m.room_background_preview()} src={assetURL(scene.master)} draggable="false" />
    {#if mode==='light'}
      <button class="tap" aria-label={m.scene_tap()} disabled={draft.lights.length>=10}
        onclick={e=>add(e.detail?point(e):{x:.5,y:.5})}></button>
      {#each draft.lights as l,i (l.id)}
        {@const path=stripPath(l)}
        {#if path && !local}
          <svg class="opening" aria-hidden="true" viewBox="0 0 1 1" preserveAspectRatio="none">
            <polyline points={path.map(p=>p.x+','+p.y).join(' ')} vector-effect="non-scaling-stroke" />
          </svg>
          {#each path as node,j}
            <button type="button" class="marker raised" class:above={node.y>.75}
              aria-pressed={selected===i} aria-label={m.demo_device_ledfridge()+' '+(i+1)+' · '+(j+1)}
              style:left={Math.max(4,Math.min(96,node.x*100))+'%'} style:top={node.y*100+'%'}
              onpointerdown={e=>{selected=i;handle=j;const p=point(e);dragOffset={x:node.x-p.x,y:node.y-p.y};e.currentTarget.setPointerCapture(e.pointerId);}}
              onclick={()=>selected=i}>{i+1}·{j+1}</button>
          {/each}
        {:else if !indirect(l)}
          {@const outline=l.anchor ? l.glow??lightProfile(l,ratio) : undefined}
          {#if outline}
            <svg class="opening" aria-hidden="true" viewBox="0 0 1 1" preserveAspectRatio="none">
              <ellipse transform={`translate(${l.x} ${l.y}) matrix(1 ${outline[2]} 0 1 0 0)`} rx={outline[0]} ry={outline[1]} vector-effect="non-scaling-stroke" />
            </svg>
          {/if}
          <button class="marker" data-side={badgeSide(l)} class:raised={!!outline} class:above={!!outline && l.y>.75} aria-pressed={selected===i} type="button" style:left={l.x*100+'%'} style:top={l.y*100+'%'}
            onpointerdown={e=>{selected=i;const p=point(e);dragOffset={x:l.x-p.x,y:l.y-p.y};e.currentTarget.setPointerCapture(e.pointerId);}}
            onclick={()=>selected=i}>{i+1}</button>
        {/if}
      {/each}
    {:else}
      {#each objects as o,i (o.id)}
        {@const cover='frame' in o}
        {@const pos='frame' in o ? {x:(o.frame[0].x+o.frame[2].x)/2,y:(o.frame[0].y+o.frame[2].y)/2} : lampPlacement(o)}
        <button class="marker" data-side={'frame' in o?'':badgeSide(o)} aria-pressed={current?.id===o.id} type="button"
          aria-label={objectName(o.id,cover?i-draft.lights.length:i,cover)}
          style:left={Math.max(4,Math.min(96,pos.x*100))+'%'} style:top={Math.max(6,Math.min(94,pos.y*100))+'%'}
          onclick={()=>focus=o.id}>{cover?'▤ ':''}{(cover?i-draft.lights.length:i)+1}</button>
      {/each}
    {/if}
  </div>
  {#if mode==='light'}
    {#if local && draft.lights.length<10}
      {@const suggestions=issues.missing.filter(d=>pins[d.id] && !draft.lights.some(l=>l.x===pins[d.id].x && l.y===pins[d.id].y))}
      {#if suggestions.length}
        <div class="line">
          <small>{m.scene_reuse_pin()}</small>
          {#each suggestions as device}
            {@const pin=pins[device.id]}
            <button type="button" onclick={()=>add(pin,device.id,Math.min(.1,pin.radius))}>{device.name}</button>
          {/each}
        </div>
      {/if}
    {/if}
    <div class="line">
      <small>{m.scene_tap()}</small>
      {#if lamp && stripPath(lamp) && !local}
        <strong>{m.demo_device_ledfridge()}</strong>
        <button type="button" aria-pressed={!!lamp.anchor?.corner} onclick={()=>toggleCorner(lamp)}>{m.scene_corner()}</button>
        <button type="button" onclick={()=>{draft.lights.splice(selected,1);selected=0;}}>{m.quick_remove()}</button>
      {:else if lamp && !indirect(lamp)}
        {#if !local && lamp.anchor}
          <button type="button" onclick={()=>{
            const a=lamp.anchor!;
            a.end={x:lamp.x>.8?lamp.x-.2:lamp.x+.2,y:lamp.y};
            a.type='under';a.shade=[];
            a.target={x:lamp.x,y:clamp(lamp.y+.12),z:Math.max(0,a.depth-.085)};
            lamp.direction=0;lamp.glow=undefined;lamp.radius=.018;
            pending[lamp.id]=false;
          }}>{m.demo_device_ledfridge()}</button>
        {/if}
        {#if mount}
          {#if pending[lamp.id]}
            <strong>{m.scene_mount()}</strong>
            {#each mounts as type}
              <button type="button" aria-pressed={mount.type===type} onclick={()=>position(lamp,type)}>{labels[type]()}</button>
            {/each}
          {:else}
            <strong>{labels[mount.type as Mount]()}</strong>
          {/if}
          <button type="button" disabled={mount.depth>=1} onclick={()=>depth(.04)}>{m.scene_nearer()}</button>
          <button type="button" disabled={mount.depth<=.02} onclick={()=>depth(-.04)}>{m.scene_farther()}</button>
          <output>{Math.round(mount.depth*100)} %</output>
        {/if}
        <button type="button" onclick={()=>{draft.lights.splice(selected,1);selected=0;}}>{m.quick_remove()}</button>
      {/if}
    </div>
    {#if lamp && !indirect(lamp)}
      <details>
        <summary>{m.room_advanced()}</summary>
        <div class="line">
          {#each ['x','y'] as axis}
            <label>{axis}<input type="range" min="0" max="1" step=".001" value={lamp[axis as 'x'|'y']}
              oninput={e=>position({...lamp,[axis]:e.currentTarget.valueAsNumber})} /></label>
          {/each}
          {#if profile}
            {#each [0,1] as i}
              <label>{m.room_light_radius()} {i?'Y':'X'}
                <input type="range" min=".001" max=".3" step=".0005" value={profile[i]}
                  oninput={e=>shape(i,e.currentTarget.valueAsNumber)} />
              </label>
            {/each}
            <label>{m.dev_tilt()}<input type="range" min="-4" max="4" step=".01" value={profile[2]}
              oninput={e=>shape(2,e.currentTarget.valueAsNumber)} /></label>
          {/if}
          <label>{m.studio_direction()}
            <select bind:value={()=>automatic?'auto':lamp.direction,direction}>
              {#if local && lamp.anchor}<option value="auto">{m.studio_auto()}</option>{/if}
              <option value={null}>{m.studio_globe()} · 360°</option>
              {#if lamp.direction!==null && ![-90,-45,0,45,90,180].includes(lamp.direction)}
                <option value={lamp.direction}>{Math.round(lamp.direction)}°</option>
              {/if}
              {#each [-90,-45,0,45,90,180] as angle}<option value={angle}>{angle}°</option>{/each}
            </select>
          </label>
          {#if mount && !pending[lamp.id]}
            <select aria-label={m.scene_mount()} value={mount.type} onchange={e=>position(lamp,e.currentTarget.value as Mount)}>
              {#each mounts as type}<option value={type}>{labels[type]()}</option>{/each}
            </select>
          {/if}
        </div>
      </details>
    {/if}
  {:else if current}
    {@const cover='frame' in current}
    {@const binding=map[current.id]}
    {@const matches=devices.filter(d=>d.cover===cover)}
    {@const device=matches.find(d=>d.id===binding.entityId)}
    <div class="line">
      <select aria-label={m.studio_pins()+' · '+m.rimg_object_window()} value={current.id} onchange={e=>focus=e.currentTarget.value}>
        {#each objects as o,i}
          <option value={o.id}>{objectName(o.id,'frame' in o?i-draft.lights.length:i,'frame' in o)} {map[o.id].entityId?'✓':''}</option>
        {/each}
      </select>
      <select aria-label={m.dev_device()} value={binding.entityId} onchange={e=>link(current.id,e.currentTarget.value)}>
        <option value="">{m.rem_person_ha_none()}</option>
        {#each matches as d}<option value={d.id}>{d.name} · {d.members.length?m.room_devices()+' × '+d.members.length+' · ':''}{d.id}</option>{/each}
      </select>
      {#if cover}
        <select aria-label={m.studio_shades()} value={binding.type} onchange={e=>links[current.id]={...binding,type:e.currentTarget.value as 'roll'|'screen'|'none'}}>
          <option value="none">{m.studio_bare()}</option><option value="roll">{m.studio_roll()}</option><option value="screen">{m.studio_screen()}</option>
        </select>
      {/if}
    </div>
    {#if device?.members.length}<small>{device.members.join(' · ')}</small>{/if}
    {#if !matches.length}<small>{m.img_control_empty_room()}</small>{/if}
  {/if}
{:else}
  {#key mode}
    <RoomObjectEditor {roomId} embedded title={m.mode_edit()} initialRegions={regions}
      windowOnly={mode!=='surfaces'} imageUrl={assetURL(scene.master)} imageAlt={m.room_background_preview()}
      imageRatio={ratio} savingText={m.room_background_saving()} onsave={accept} onclose={close} />
  {/key}
{/if}
{#if issues.open.length || issues.missing.length}
  <div class="line">
    {#if issues.open.length}
      <button type="button" onclick={()=>{mode='devices';focus=issues.open[0].id;}}>{m.scene_no_device()} · {issues.open.length}</button>
    {/if}
    {#if issues.missing.length}
      <small>{m.scene_no_point()} · {issues.missing.map(d=>d.name).join(', ')}</small>
    {/if}
  </div>
{/if}
{#if conflicts.size}<p role="alert">{m.studio_conflict()} {devices.filter(d=>conflicts.has(d.id)).map(d=>d.name+' ('+d.members.join(', ')+')').join(' · ')}</p>{/if}
<div class="line actions">
  <button type="button" onclick={close}>{m.setup_cancel()}</button>
  {#if mode==='light'||mode==='devices'}
    {#if unresolved>=0}
      <button type="button" onclick={()=>{mode='light';selected=unresolved;}}>{m.cat_light()} {unresolved+1} · {m.scene_mount()}</button>
    {:else}
      <button type="button" class="primary-btn" disabled={!!conflicts.size}
        onclick={()=>apply($state.snapshot(draft),$state.snapshot(map))}>{m.sys_preview()}</button>
    {/if}
  {/if}
</div>
<style>
  .line {display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:var(--space-2)}
  .actions {justify-content:flex-end}
  button:not(.primary-btn,.tap),select {background:var(--image-workspace-control);color:var(--color-text-primary);padding:var(--space-2);border-radius:var(--radius-lg);min-height:var(--touch-min);max-width:100%;cursor:pointer;font:inherit}
  button[aria-pressed=true]:not(.tap) {color:var(--color-accent-warm);background:var(--image-workspace-selected)}
  .workspace {position:relative;width:min(100%,74dvh);margin:auto;overflow:hidden;border-radius:var(--radius-xl)}
  img {width:100%;display:block;pointer-events:none}
  .opening {position:absolute;inset:0;width:100%;height:100%;pointer-events:none;fill:none;stroke:var(--color-accent-warm);stroke-width:calc(var(--space-1) / 2)}
  button.marker.raised:not(.tap) {translate:-50% var(--space-2)}
  button.marker.above:not(.tap) {translate:-50% calc(-100% - var(--space-2))}
  .tap {position:absolute;inset:0;width:100%;height:100%;background:transparent;cursor:crosshair}
  button.marker:not(.primary-btn,.tap) {position:absolute;translate:-50% -50%;touch-action:none;min-width:var(--touch-min);background:var(--glass-face,var(--glass-fill));color:var(--glass-text);border:1px solid var(--glass-border);border-radius:var(--radius-full);backdrop-filter:var(--glass-blur)}
  button.marker[aria-pressed=true]:not(.tap) {background:var(--color-accent-warm);color:var(--color-text-on-accent)}
  button.marker[data-side=left] {transform:translateX(-50%)}
  button.marker[data-side=right] {transform:translateX(50%)}
  label {display:flex;align-items:center;gap:var(--space-2)}
  details,small {font-size:var(--text-sm);color:var(--color-text-secondary);overflow-wrap:anywhere}
  [role=alert] {color:var(--color-error)}
</style>
