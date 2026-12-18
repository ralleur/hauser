// SPDX-License-Identifier: AGPL-3.0-only
import type { CoverValue, LightValue } from '../../adapter/types.ts';
import { initialFrame, invert, type Bindings, type Scene, type Weather } from './model.ts';

export interface Candidate {
  id:string; name:string; aliases:string[]; cover:boolean; members:string[]; manualOnly?:boolean;
}
// Planner IDs are in English. Compare distinctive words, never the room
// or a generic "lamp"/"window" alone. Ties are left for the owner.
const terms:Record<string,string[]>={
  cabinet:['hängeschrank','oberschrank','unterbau'],counter:['arbeitsplatte','arbeitsfläche','worktop'], // i18n-ignore: device search terms
  left:['links'],middle:['mitte'],right:['rechts'],balcony:['balkon'],dining:['esstisch','essplatz'],
  globe:['kugel'],reading:['lese'],bedside:['nachttisch','bettseite'],desk:['schreibtisch'],
  pendant:['pendel','hänge'],ceiling:['decke'],sofa:['couch'],standing:['stehlampe'], // i18n-ignore: device search terms
};
export function suggest(devices:Candidate[],name:string,cover:boolean) {
  const tokenize=(s:string)=>s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(v=>v.length>2);
  const words=tokenize(name).filter(w=>!['lamp','light','window','door','fenster','lampe','licht'].includes(w));
  const ranked=devices.filter(d=>d.cover===cover&&!d.manualOnly).map(d=>{
    const tokens=[d.name,...d.aliases,d.id].flatMap(tokenize);
    const score=words.filter(w=>[w,...terms[w]??[]].some(t=>
      tokens.some(part=>part===t || (t.length>=4 && part.includes(t))))).length;
    return {id:d.id,score};
  }).sort((a,b)=>b.score-a.score);
  return ranked[0]?.score && ranked[0].score!==ranked[1]?.score ? ranked[0].id : '';
}

function endpoints(device:Candidate, devices:Candidate[], path=new Set<string>()):string[] {
  if(!device.members.length || path.has(device.id))return [device.id];
  const seen=new Set(path).add(device.id);
  return device.members.flatMap(id=>{
    const member=devices.find(d=>d.id===id);
    return member ? endpoints(member,devices,seen) : [id];
  });
}

// The same endpoint may drive several emitters. For overlapping groups,
// individual bindings take precedence over group suggestions.
export function overlaps(bindings:Bindings, devices:Candidate[]) {
  const ids=new Set(Object.values(bindings).map(b=>b.entityId));
  const result=new Set<string>();
  const occupied=new Set<string>();
  for (const device of devices.filter(d=>ids.has(d.id)).sort((a,b)=>a.members.length-b.members.length)) {
    const members=endpoints(device,devices);
    if(members.some(m=>occupied.has(m))) result.add(device.id);
    else members.forEach(m=>occupied.add(m));
  }
  return result;
}

export function bindingIssues(scene:Scene, bindings:Bindings, devices:Candidate[]) {
  const conflicts=overlaps(bindings,devices);
  const covered=new Set<string>();
  const open=[...scene.lights,...scene.windows].filter(obj=>{
    const cover='frame' in obj;
    const id=bindings[obj.id]?.entityId;
    const device=devices.find(d=>d.id===id && d.cover===cover);
    if(!device)return !cover || !!id || devices.some(d=>d.cover);
    if(!cover && !conflicts.has(device.id)) {
      covered.add(device.id);
      endpoints(device,devices).forEach(id=>covered.add(id));
    }
    return false;
  });
  // A group is another way to operate the same lamps, not an extra lamp.
  const missing=devices.filter(d=>!d.cover && !d.manualOnly && !covered.has(d.id) &&
    (!d.members.length || !d.members.some(id=>devices.some(other=>other.id===id))));
  return {open,missing,conflicts};
}

export function project(scene:Scene, bindings:Bindings, read:(id:string)=>unknown,
  day:number, sky:Weather, intensity:number) {
  const result=initialFrame(scene,false);
  const values=new Map<string,unknown>();
  function value(id:string) {
    if(!values.has(id))values.set(id,read(id));
    return values.get(id);
  }
  result.day.level=day;result.sky=sky;result.intensity=intensity;
  for(const w of scene.windows) {
    const b=bindings[w.id];
    const v=b?.entityId ? value(b.entityId) as CoverValue|undefined : undefined;
    result.shades[w.id]={type:b?.type??'none',closed:!v || v.available===false ? null :
      invert(v.measuredPosition)};
  }
  for(const l of scene.lights) {
    const id=bindings[l.id]?.entityId;
    const v=id ? value(id) as LightValue|undefined : undefined;
    result.lights[l.id]={level:v?.on ? v.brightness??100 : 0,kelvin:v?.colorTemp??l.kelvin};
    if(v?.color && /^#[0-9a-f]{6}$/i.test(v.color))result.lights[l.id].color=v.color;
  }
  return result;
}

export function savedBindings(scene:Scene, draft:Bindings):Bindings {
  const result:Bindings={};
  for(const obj of [...scene.lights,...scene.windows]) {
    const b=draft[obj.id];
    const type=b?.type;
    const cover='frame' in obj;
    const entityId=typeof b?.entityId==='string' && (cover?/^(cover|group)\.[\w-]+$/:/^(light|switch|group)\.[\w-]+$/).test(b.entityId) ? b.entityId:'';
    result[obj.id]=cover ? {entityId,type:type==='screen'||type==='roll'?type:'none'} : {entityId};
  }
  return result;
}
