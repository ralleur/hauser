// SPDX-License-Identifier: AGPL-3.0-only
import { m } from '../../../paraglide/messages.js';
import { roomHeroConfig } from '../../state/room-hero-config.svelte.ts';
import { normalizeHeroRoom, roomImageAssetUrl } from '../../components/room-hero-assets.ts';
import { roomLightPlacements } from '../../state/immersion-light.svelte.ts';
import { loadRoomRegionsOnce, roomRegions } from '../../state/room-regions.svelte.ts';
import { devicesIn, selection } from './state.svelte.ts';
import { analyze, example, type LocalPreview } from './client.ts';
import { bindingIssues, overlaps, suggest } from './link.ts';
import { indirect, type Bindings, type Scene } from './model.ts';
import { localScene, place } from './mounting.ts';

// Work on a copy. Old pins refer to the full day image, never the phone crop.
export function lightingDraft(room:string, original:Scene, links?:Bindings) {
  if(original.version===2 && original.lights.length) {
    const scene=structuredClone(original);
    for(const light of scene.lights)if(!indirect(light) && !light.glow)light.pass='';
    return {scene,bindings:bindingsFor(room,scene,links,true)};
  }
  const scene=localScene(original.master,original.width,original.height);
  scene.windows=structuredClone(original.windows);
  scene.lights=structuredClone(original.lights);
  const bindings:Bindings={...links};
  if(!scene.lights.length) {
    const devices=devicesIn(room);
    for(const [key,pin] of Object.entries(roomLightPlacements(room))) {
      if(scene.lights.length===10 || !devices.some(d=>d.id===key && !d.cover && !d.manualOnly))continue;
      const id='l-'+scene.lights.length;
      const {x,y}=pin;
      scene.lights.push({id,x,y,radius:Math.min(.1,pin.radius),direction:null,gain:2.2,kelvin:3000,pass:''});
      bindings[id]={entityId:key};
    }
  }
  for(const light of scene.lights) {
    const mount=light.placement?.type;
    delete light.placement;
    light.pass='';
    place(scene,light,light,mount);
  }
  return {scene,bindings:bindingsFor(room,scene,bindings,true)};
}

export interface Prepared {scene:Scene; bindings:Bindings; warning:boolean; local?:LocalPreview}

const labels:Record<string,()=>string>={day:m.studio_day,globe:m.studio_globe,read:m.studio_read,table:m.studio_table,
  left:m.dev_remote_left,middle:m.studio_middle,right:m.dev_remote_right};
export const objectName=(id:string,i:number,window=false)=>labels[id]?.()??((window?m.rimg_object_window():m.cat_light())+' '+(i+1));

export function bindingsFor(room:string,scene:Scene,old?:Bindings,fromCurrent=false,manual=false) {
  const devices=devicesIn(room);
  const known=old??selection(room,scene.master)?.bindings;
  const placements=fromCurrent ? roomLightPlacements(room) : {};
  const map:Bindings={};
  for(const list of [scene.windows,scene.lights]) list.forEach((obj,i)=>{
    const cover='frame' in obj;
    const matches=devices.filter(d=>d.cover===cover);
    const pins=cover?[]:matches.filter(({id,manualOnly})=>!manualOnly && placements[id]?.x===obj.x && placements[id]?.y===obj.y);
    const previous=known?.[obj.id];
    const eligible=matches.filter(d=>!d.manualOnly && !d.members.length);
    const named=Object.hasOwn(labels,obj.id) || !/^[low]-/.test(obj.id);
    const entityId=previous ? (matches.some(d=>d.id===previous.entityId)?previous.entityId:'') :
      manual ? '' : pins.length===1 && !pins[0].members.length ? pins[0].id : pins.length ? '' :
      list.length===1 && eligible.length===1 && matches.length===1 ? eligible[0].id :
      named ? suggest(eligible,obj.id+' '+(labels[obj.id]?.()??''),cover) : '';
    map[obj.id]={entityId,...(cover?{type:previous?.type??(entityId?'roll':'none')}: {})};
  });
  // An automatic suggestion must never displace a confirmed group or member.
  if(overlaps(map,devices).size) {
    const confirmed:Bindings={};
    for(const id in map)if(known?.[id])confirmed[id]=map[id];
    for(const id in map)if(!known?.[id]) {
      if(overlaps({...confirmed,[id]:map[id]},devices).size)map[id].entityId='';
      else confirmed[id]=map[id];
    }
  }
  return map;
}

export function openBindings(room:string,{scene,bindings}:Prepared) {
  const {open,missing,conflicts}=bindingIssues(scene,bindings,devicesIn(room));
  return open.length+missing.length+conflicts.size;
}

export async function fetchImage(url:string,signal:AbortSignal) {
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error('image');
  return response.blob();
}

// Only reuse room-relative coordinates when the input is still the assigned image.
export async function inspectImage(room:string,signal:AbortSignal,file?:Blob,detectPins=false) {
  if(file)return analyze(file,signal);
  await loadRoomRegionsOnce();
  const id=roomHeroConfig(room)?.assetId;
  const source=await fetchImage(id?roomImageAssetUrl(id,'light.avif'):
    import.meta.env.BASE_URL+'hero/'+normalizeHeroRoom(room)+'-light.avif',signal);
  if(room==='wohnzimmer' && !id && crypto.subtle) {
    const hash=await crypto.subtle.digest('SHA-256',await source.arrayBuffer());
    if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')==='53fe7ac9c63f896493d887083ef586167b4241e6f0fb6412515d6896756d4742') {
      return {scene:await example('hauser',signal),closed:false,ms:0};
    }
  }
  const lampIDs=devicesIn(room).filter(d=>!d.cover && !d.manualOnly).map(d=>d.id);
  const placements=Object.entries(roomLightPlacements(room)).filter(([key])=>lampIDs.includes(key)).map(([,v])=>v);
  const regions=roomRegions(room).map(({kind,points})=>({kind,points:points.map(({x,y})=>({x,y}))}));
  return analyze(source,signal,regions,detectPins?[]:placements);
}
