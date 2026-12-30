// SPDX-License-Identifier: AGPL-3.0-only
import { untrack } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { imageData, registerFiles } from './assets.ts';
import type { LocalPreview } from './client.ts';
import { runtime } from '../../adapter/runtime.svelte.ts';
import type { LightValue } from '../../adapter/types.ts';
import { imageLight } from '../../state/immersion-light.svelte.ts';
import { DEMO_COVER_BINDINGS, DEMO_MOTORS } from '../../demo/demo-covers.ts';
import { roomHeroConfig, setRoomHeroConfig } from '../../state/room-hero-config.svelte.ts';
import { appState } from '../../state/app.svelte.ts';
import { deviceManager } from '../../state/device-manager.svelte.ts';
import { countsForBulb, roomIdForArea } from '../../state/device-config.ts';
import { simulation } from '../../state/simulation.svelte.ts';
import { outdoor, sceneWeather } from '../../state/weather.svelte.ts';
import { settingsValues } from '../../state/settings.svelte.ts';
import { weatherWholeImage } from '../../state/room-display-config.svelte.ts';
import { resolvedWeatherCondition } from '../../state/hero-weather.ts';
import { validScene, withWindowFrames, type Scene, type Bindings, type Weather } from './model.ts';
import { overlaps, project, savedBindings, type Candidate } from './link.ts';

export const studioEnabled=import.meta.env.DEV && import.meta.env.ROOM_SCENE===true;
export const studio=$state({revision:0});
const examples=new SvelteMap<string,Selection>();
export async function loadDemoScene(source?:'hauser'|'folk') {
  if(import.meta.env.VITE_DEMO!=='1' || import.meta.env.VITE_BACKEND!=='fake')return;
  const living:Bindings={
    globe:{entityId:'light.wohnzimmer_kugellampen'},read:{entityId:'light.wohnzimmer_fensterlampe'},
    table:{entityId:'light.wohnzimmer_esstisch'},tv:{entityId:'light.wohnzimmer_tv'},
    ...DEMO_COVER_BINDINGS,
  };
  const wiring:Record<string,Bindings>={
    wohnzimmer:living,
    kinderzimmer:{ceiling:{entityId:'light.demo_deckenlampe_kinderzimmer'},night:{entityId:'light.demo_nachtlicht_kinderzimmer'}},
    schlafzimmer:{'woven-pendant':{entityId:'light.schlafzimmer_schreibtisch'},'bedside-lamp':{entityId:'light.schlafzimmer_bett'}},
    kueche:{'cabinet-strip':{entityId:'light.kueche_ledleiste'}},
    bad:{mirror:{entityId:'light.bad_spiegel'}},
    flur:{'mirror-led':{entityId:'light.demo_spiegel_led'},
      ceiling:{entityId:'light.flur_deckenlicht'},'spot-left':{entityId:'light.flur_deckenlicht'},
      'spot-right':{entityId:'light.flur_deckenlicht'},console:{entityId:'light.demo_flurlampe'},shelf:{entityId:'light.demo_flurlampe'}},
  };
  for(const {roomId,pane,entityId,type} of DEMO_MOTORS)wiring[roomId][pane]={entityId,type};
  const sample={version:1,sample:true,geometryRevision:1,bindingRevision:1} as const;
  try {
    const {example,bundledExamples}=await import('./client.ts');
    if(studioEnabled && source) {
      const scene=await example(source,new AbortController().signal);
      examples.set('wohnzimmer',{...sample,scene,bindings:savedBindings(scene,living)});
    }
    for(const {room,scene,tiles,revision} of await bundledExamples()) {
      if(studioEnabled && source && room==='wohnzimmer')continue;
      const bindings=savedBindings(scene,wiring[room]);
      examples.set(room,{...sample,scene,bindings,tiles,revision});
    }
  } catch { examples.clear(); }
}
export interface Selection {
  version:1; assetId?:string; design?:import('./art.svelte.ts').ArtStyle; scene:Scene; upgraded?:boolean; tiles?:Record<string,string>; revision?:string; sample?:boolean; bindings:Bindings; geometryRevision:number; bindingRevision:number;
}
interface RecordData {
  version:1; roomId:string; assetId:string; revision:string;
  scene:Scene|null; tiles:Record<string,string>; bindings:Bindings;
}
const delivered=new SvelteMap<string,RecordData>();
const resolvedAssets=new SvelteMap<string,string>();
export function canPreviewRoom(room:string) {
  const asset=roomHeroConfig(room)?.assetId;
  if(import.meta.env.VITE_DEMO==='1')return studioEnabled && (!!asset ||
    ['wohnzimmer','schlafzimmer','bad','flur','kueche','kinderzimmer'].includes(room));
  return !!asset && resolvedAssets.get(room)===asset;
}
function remember(record:RecordData) {
  if(record.version!==1)throw Error('invalid scene record');
  if(record.scene) {
    if(!validScene(record.scene))throw Error('invalid scene');
    record.scene=withWindowFrames(record.scene);
    registerFiles(record.assetId,record.scene,record.tiles);
  }
  if(delivered.get(record.roomId)?.revision!==record.revision)delivered.set(record.roomId,record);
}

// A new device resolves the current room assignment through the server.
// Keep the last complete projection offline, but discard an invalid revision
// together with its hit targets. The next check then requests the full record.
export async function refreshScene(room:string,signal:AbortSignal) {
  const previous=delivered.get(room);
  const response=await fetch('/api/room-images/scenes/'+encodeURIComponent(room),{
    signal,headers:previous?{'If-None-Match':'"'+previous.revision+'"'}:{},
  });
  if(response.status===422 && !signal.aborted && delivered.get(room)===previous)delivered.delete(room);
  if(response.status===304 || !response.ok)return;
  const {record,hero}=await response.json();
  if(signal.aborted || delivered.get(room)!==previous)return;
  if(record) {
    if(record.roomId!==room || record.assetId!==hero?.assetId)throw Error('assignment');
    try {remember(record);} catch {delivered.delete(room);}
  } else delivered.delete(room);
  if(hero?.assetId)resolvedAssets.set(room,hero.assetId);
  else resolvedAssets.delete(room);
  if((hero?.assetId??null)!==(roomHeroConfig(room)?.assetId??null))setRoomHeroConfig(room,hero??null);
}

export function followScene(room:string, asset?:string, ready?:()=>void) {
  if(import.meta.env.VITE_DEMO==='1'||!asset){ready?.();return;}
  const ctrl=new AbortController();
  let pending=false;
  async function update() {
    if(document.hidden||pending)return;
    pending=true;
    try {await refreshScene(room,ctrl.signal);} catch { /* retain the previous image */ }
    finally {pending=false;if(!ctrl.signal.aborted)ready?.();}
  }
  untrack(()=>void update());
  const timer=setInterval(update,30000);
  document.addEventListener('visibilitychange',update);
  return ()=>{ctrl.abort();clearInterval(timer);document.removeEventListener('visibilitychange',update);};
}

export async function publishScene(room:string, scene:Scene|null, draft:Bindings, signal:AbortSignal,
  asset=roomHeroConfig(room)?.assetId, local?:LocalPreview, design?:string) {
  if(!asset)return;
  const known=delivered.get(room);
  const demo=import.meta.env.VITE_DEMO==='1';
  // The simulator embeds this editor. Send its local correction back to
  // the native stage, keeping demo writes off the household API.
  const native=demo && studioEnabled && location.hostname==='127.0.0.1' &&
    (window as Window & {webkit?:{messageHandlers?:{roomCorrection?:{postMessage:(payload:unknown)=>Promise<void>}}}})
      .webkit?.messageHandlers?.roomCorrection;
  if(demo && (!native||!known||!scene))return;
  const passes:Record<string,string>={};
  for(const light of scene?.lights??[]) {
    if((local?.before?.scene ?? (known?.assetId===asset ? known.scene : null))?.lights.some(l=>l.pass===light.pass))continue;
    const bytes=new Uint8Array(await imageData(light.pass,signal));
    let binary='';
    for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
    passes[light.pass]=btoa(binary);
  }
  if(demo) {
    if(native && known && scene)await native.postMessage({
      record:{...known,scene,bindings:savedBindings(scene,draft),revision:known.revision+'.'+crypto.randomUUID()},passes,
    });
    return;
  }
  const payload={scene,bindings:scene?savedBindings(scene,draft):{},passes,design};
  // The workshop also has a direct save button on an assigned picture.
  // Keep the staging PUT exclusively for a new, unassigned library asset.
  if(!local && asset===roomHeroConfig(room)?.assetId) {
    const {LocalPreview}=await import('./client.ts');
    local=new LocalPreview(asset);
    try {await local.open(room,signal);}
    finally {local.files.release();}
  }
  if(local) {
    const source=local;
    const {candidate}=await source.transition(room,signal,'check',payload);
    if(!candidate)throw Error('scene');
    return async (confirmed:AbortSignal)=>{
      const {record}=await source.transition(room,confirmed,'activate',{...payload,candidate});
      if(record?.roomId!==room || record.assetId!==asset)throw Error('assignment');
      remember(record);
    };
  }
  const response=await fetch('/api/room-image-assets/'+encodeURIComponent(asset)+'/scenes/'+encodeURIComponent(room),{
    method:'PUT',signal,headers:{'Content-Type':'application/json'},
    body:JSON.stringify(payload),
  });
  if(!response.ok)throw Error('scene');
  const record:RecordData=await response.json();
  return ()=>remember(record);
}

export async function restoreScene(room:string,local:LocalPreview,signal:AbortSignal) {
  const {record}=await local.transition(room,signal,'restore');
  if(record) {
    if(record.roomId!==room || record.assetId!==local.assetId)throw Error('assignment');
    remember(record);
  } else delivered.delete(room);
}

export function imageKey(room:string) {
  return 'hmi:werkstatt:scene:v1:'+room+':'+(roomHeroConfig(room)?.assetId??'project');
}
export function selection(room:string,master?:string):Selection|null {
  const current=delivered.get(room);
  if(current && current.assetId===roomHeroConfig(room)?.assetId) {
    const scene=current.scene;
    if(!scene || master && scene.master!==master)return null;
    // The isolated demo has no writable household. A correction belongs to
    // this browser and this exact delivered revision, including its bindings.
    if(studioEnabled && import.meta.env.VITE_DEMO==='1') {
      const edit=localSelection(room,scene.master,current.revision);
      if(edit)return {...edit,tiles:current.tiles,
        revision:[current.revision,edit.geometryRevision,edit.bindingRevision].join('.')};
    }
    return {...current,scene,geometryRevision:1,bindingRevision:1};
  }
  return localSelection(room,master);
}
function localSelection(room:string,master?:string,revision?:string):Selection|null {
  const sample=!roomHeroConfig(room)?.assetId ? examples.get(room) : undefined;
  const fallback=sample && (!master || master===sample.scene.master) ? sample : null;
  if(!studioEnabled)return fallback;
  void studio.revision;
  try {
    const stored=localStorage.getItem(imageKey(room));
    if(!stored)return fallback;
    const data=JSON.parse(stored??'{}');
    const saved=data.sets?.[master??data.active];
    if(revision && (saved?.baseRevision!==revision||data.active!==master))return null;
    if(saved?.version!==1||!validScene(saved.scene)||saved.scene.master!==(master??data.active))return fallback;
    // A previous workshop sample must not mask a newly calibrated edition.
    // Keep uploaded rooms and their corrections independent of demo updates.
    if(saved.sample && sample && saved.baseRevision!==sample.revision)return fallback;
    return {...saved,scene:withWindowFrames(saved.scene),bindings:savedBindings(saved.scene,saved.bindings)};
  } catch {return fallback;}
}
export function activate(room:string, scene:Scene|null, draft:Bindings={},sample?:boolean,upgrade=false) {
  if(!studioEnabled)return;
  const key=imageKey(room);
  const data=JSON.parse(localStorage.getItem(key)??'{"sets":{}}');
  if(scene) {
    if(!validScene(scene))throw Error('scene');
    const previous=selection(room,scene.master);
    if(upgrade) {
      // The isolated workshop can already have a browser-local correction.
      // Keep that version too when the same master is reused.
      data.beforeUpgrade={active:data.active??null,saved:data.sets[data.active]};
    }
    const bindings=savedBindings(scene,draft);
    data.sets[scene.master]={version:1,scene,bindings,upgraded:upgrade||previous?.upgraded,baseRevision:delivered.get(room)?.revision??examples.get(room)?.revision,sample:sample??previous?.sample??false,
      geometryRevision:(previous?.geometryRevision??0)+Number(JSON.stringify(previous?.scene)!==JSON.stringify(scene)),
      bindingRevision:(previous?.bindingRevision??0)+Number(JSON.stringify(previous?.bindings)!==JSON.stringify(bindings))};
  }
  if(!scene && data.beforeUpgrade && data.sets[data.active]?.upgraded) {
    const {active,saved}=data.beforeUpgrade;
    if(saved)data.sets[active]=saved;
    data.active=active;
    delete data.beforeUpgrade;
  } else data.active=scene?.master??null;
  localStorage.setItem(key,JSON.stringify(data));
  studio.revision++;
}

export function devicesIn(room:string) {
  const placed=appState.rooms.find(r=>r.id===room)?.lights??[];
  const items=new Map<string,Candidate>();
  for(const item of deviceManager.catalog) {
    const local=placed.find(d=>d.entityId===item.entityId);
    const override=deviceManager.config.devices[item.entityId];
    const assigned=appState.rooms.find(r=>r.lights.some(d=>d.entityId===item.entityId));
    if((override?.roomId??assigned?.id??roomIdForArea(item.area,appState.rooms))!==room)continue;
    if(!['light','switch','cover'].includes(item.domain))continue;
    if(item.domain==='cover' && ['garage','gate','door','damper','window'].includes(item.deviceClass??''))continue;
    items.set(item.entityId,{id:item.entityId,cover:item.domain==='cover',name:override?.name??local?.name??item.name,
      manualOnly:item.domain==='switch' && !countsForBulb({domain:item.domain,countsAsLight:override?.countsAsLight??local?.countsAsLight}),
      aliases:[item.name,deviceManager.config.devices[item.entityId]?.name??'',item.deviceClass??''],members:item.capabilities?.members??[]});
  }
  for(const g of Object.values(deviceManager.config.groups)) {
    if(g.roomId===room && ['light','switch','cover'].includes(g.category) && g.members.length && g.members.every(m=>items.get(m)?.cover===(g.category==='cover'))) {
      items.set(g.id,{id:g.id,name:g.name,aliases:[],cover:g.category==='cover',members:g.members,manualOnly:g.members.some(m=>items.get(m)?.manualOnly)});
    }
  }
  return [...items.values()];
}
export function liveFrame(room:string,scene:Scene,bindings:Bindings,draft?:Record<string,import('../../state/scene-config.ts').SceneMemberState>) {
  const devices=devicesIn(room);
  const conflicts=overlaps(bindings,devices);
  const condition=resolvedWeatherCondition(simulation.weather,location.search,outdoor.condition);
  const wind=outdoor.windSpeed??0;
  const sky:Weather=!condition ? 'clear' : condition==='snowy'?'snow':condition==='rainy'?
    (sceneWeather.storm && !simulation.weather?'storm':'rain'):wind>=25?'wind':'clear';
  const day=100*(simulation.dusk??appState.heroDusk*(condition==='cloudy'?.66:condition==='rainy'?.52:1));
  const frame=project(scene,bindings,id=>{
    if(conflicts.has(id)||!devices.some(d=>d.id===id))return undefined;
    return draft?.[id] ?? imageLight(id, runtime.merged(id) as LightValue | undefined);
  },day,simulation.weather||settingsValues.ambientWeather?sky:'clear',Math.min(100,45+wind*1.375));
  for (const [id, shade] of Object.entries(frame.shades)) {
    const entityId = bindings[id]?.entityId;
    if (entityId && shade.type !== 'none') {
      shade.type = deviceManager.config.devices[entityId]?.coverFabric ?? shade.type;
    }
  }
  const preview=simulation.scene;
  if(preview?.room===room && preview.master===scene.master) {
    Object.assign(frame.shades,preview.shades);
    if (!draft) Object.assign(frame.lights,preview.lights);
    if(preview.sky)frame.sky=preview.sky;
    frame.intensity=preview.intensity;
  }
  // Resolve the room preference after the live/simulated sky. Wind stays in the windows.
  frame.wholeImagePrecipitation=(frame.sky==='rain'||frame.sky==='snow'||frame.sky==='storm') && weatherWholeImage(room);
  if(!draft && simulation.lightsOff)for(const id in frame.lights)frame.lights[id]={...frame.lights[id],level:0};
  return frame;
}
