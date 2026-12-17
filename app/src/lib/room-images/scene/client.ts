// SPDX-License-Identifier: AGPL-3.0-only
import { indirect, validScene, type Scene, type Bindings } from './model.ts';
import { localScene } from './mounting.ts';
import { hash, PreviewFiles, registerExample, registerFiles, studioURL } from './assets.ts';
import { roomImageAssetUrl } from '../../components/room-hero-assets.ts';
import { savedBindings } from './link.ts';
import { loadRoomRegionsOnce, roomRegions } from '../../state/room-regions.svelte.ts';
import { rectangle, validShape } from '../object-shapes.ts';
import type { RoomImageRegion } from '../../state/room-image-library-client.ts';
import type { ImmersionLightPlacement } from '../../state/immersion-light.ts';

// The assigned day image is immutable within an asset. Never substitute the
// cropped phone variant, or publish a scene while preparing a preview.
export class LocalPreview {
  readonly files=new PreviewFiles();
  private sourceSha256='';
  private room='';
  private revision:string|null=null;
  before?:{scene:Scene;bindings:Bindings};
  canRestore=false;
  constructor(readonly assetId:string) {}

  async open(room:string,signal:AbortSignal) {
    const response=await fetch('/api/room-images/scenes/'+encodeURIComponent(room),{signal,cache:'no-store'});
    if(!response.ok)throw Error('assignment');
    const {record,hero,canRestore}=await response.json();
    if(hero?.assetId!==this.assetId || record && (record.version!==1 || record.roomId!==room || record.assetId!==this.assetId))
      throw Error('assignment');
    const source=await fetch(roomImageAssetUrl(this.assetId,'light.avif'),{signal,cache:'no-store'});
    if(!source.ok)throw Error('day image');
    const bytes=await source.arrayBuffer();
    this.sourceSha256=await hash(bytes);
    this.room=room;
    this.revision=record?.revision??null;
    this.canRestore=canRestore===true;
    if(record?.scene) {
      if(!validScene(record.scene))throw Error('scene');
      registerFiles(this.assetId,record.scene,record.tiles);
      this.before={scene:record.scene as Scene,bindings:savedBindings(record.scene,record.bindings)};
      return this.before;
    }
    // Before the first mark the full AVIF supplies the editor coordinates.
    const bitmap=await createImageBitmap(new Blob([bytes]));
    const {width,height}=bitmap;
    bitmap.close();
    await this.files.add(this.sourceSha256,bytes,signal);
    const scene=localScene(this.sourceSha256,width,height);
    // A classic set may already have measured windows for weather.
    // Keep their silhouettes, even if the opening is not a quadrilateral.
    await loadRoomRegionsOnce();
    signal.throwIfAborted();
    if(roomRegions(room,'window').length) {
      scene.windows=roomRegions(room,'window').filter(r=>validShape(r.points)).slice(0,24).map(({points},i)=>{
        const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
        const frame=rectangle({x:Math.min(...xs),y:Math.min(...ys)},{x:Math.max(...xs),y:Math.max(...ys)});
        return {id:'w-'+i,frame,visible:[points.map(({x,y})=>({x,y}))],holes:[]};
      });
    }
    return {scene,bindings:{}};
  }

  async transition(room:string,signal:AbortSignal,action:'check'|'activate'|'restore',data:object={}) {
    const response=await fetch('/api/room-image-assets/'+encodeURIComponent(this.assetId)+'/scenes/'+encodeURIComponent(room)+'/transition',{
      method:'POST',signal,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...data,action,confirmed:action!=='check',revision:this.revision,sourceSha256:this.sourceSha256}),
    });
    if(!response.ok)throw Error('scene');
    return response.json();
  }

  async render(draft:Scene,previous:Scene,signal:AbortSignal,progress:(done:number)=>void) {
    if(!validScene(draft,true) || draft.master!==previous.master)throw Error('draft');
    const scene=structuredClone(draft);
    const spatial=scene.version===2;
    const supports=this.before?.scene.version===2?this.before.scene.surfaces:[];
    const changed=spatial && JSON.stringify(scene.surfaces)!==JSON.stringify(previous.surfaces);
    const edits=spatial ? [
      ...scene.surfaces.filter(s=>['floor','table','seating'].includes(s.kind)
        && JSON.stringify(s)!==JSON.stringify(supports.find(o=>o.id===s.id))).map(({id,kind,points})=>({id,kind,points})),
      ...supports.filter(o=>!scene.surfaces.some(s=>s.id===o.id)).map(({id})=>({id})),
    ] : [];
    const decode=(base64:string)=>Uint8Array.from(atob(base64),c=>c.charCodeAt(0)).buffer;
    for(const [i,lamp] of scene.lights.entries()) {
      const before=previous.lights.find(l=>l.id===lamp.id);
      if(before && (!changed || indirect(lamp)) && JSON.stringify(before)===JSON.stringify(lamp))continue;
      progress(i);
      const {id,x,y,radius,direction,anchor}=lamp;
      const placement=anchor ? {type:anchor.type,depth:anchor.depth,confidence:anchor.confidence} : lamp.placement;
      const opening=spatial ? lamp.glow?.slice(0,3) : undefined;
      const response=await fetch('/api/room-image-assets/'+encodeURIComponent(this.assetId)+'/light-map',{
        method:'POST',signal,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({sourceSha256:this.sourceSha256,light:{id,x,y,radius,direction,placement,opening},
          ...(spatial?{version:2,roomId:this.room,edits:edits.length?edits:undefined}:{})}),
      });
      if(!response.ok)throw Error('light map');
      const {assetId,sourceSha256,scene:map,masterPng,passes,mark}=await response.json();
      if(assetId!==this.assetId || sourceSha256!==this.sourceSha256 || !validScene(map) ||
        map.version!==scene.version || map.source!=='local' || map.lights.length!==1 ||
        (scene.master!==sourceSha256 && scene.master!==map.master))throw Error('master');
      const light=map.lights[0];
      if(light.id!==id || light.radius!==radius)throw Error('mark');
      if(spatial && (mark?.x!==x || mark?.y!==y || !light.glow || !light.anchor ||
        !!light.anchor.target!==(light.direction!==null)))throw Error('mark');
      if(spatial && !opening) {
        if(Math.hypot(light.x-x,(light.y-y)*map.height/map.width)>3.5*radius ||
          light.direction!==direction && !(direction===null && light.direction===0))throw Error('mark');
      } else if(light.x!==x || light.y!==y || light.direction!==direction ||
        opening?.some((v,i)=>light.glow?.[i]!==v))throw Error('mark');
      await this.files.add(map.master,decode(masterPng),signal);
      await this.files.add(light.pass,decode(passes[light.pass]),signal);
      scene.master=map.master;scene.width=map.width;scene.height=map.height;
      if(spatial)scene.geometry=map.geometry;
      // Only replace the requested lamp. Other maps and pane bindings stay local.
      scene.lights[i]=light;
    }
    if(!validScene(scene))throw Error('scene');
    return scene;
  }
}

async function request(path:string,signal:AbortSignal,body?:BodyInit,lamp?:string) {
  const response=await fetch(studioURL(path),{
    signal,method:body?'POST':'GET',body,
    headers:{'X-Hauser-Studio':'1',
      ...(path==='layout'||path==='details'?{'X-Hauser-Illustration':'chatgpt-astra-v1'}:{}),...(lamp?{'X-Hauser-Light':lamp}:{})},
  });
  if(!response.ok)throw Error(path);
  return response.json();
}
export function sceneStep(step:'inventory'|'layout'|'details'|'build',image:Blob,signal:AbortSignal) {
  return request(step,signal,image);
}
export async function example(source:'hauser'|'folk',signal:AbortSignal) {
  const scene=await request(source,signal);
  if(!validScene(scene))throw Error('manifest');
  return scene;
}

// No studio endpoint, household assignment or persisted edit in the public demo.
export async function bundledExamples() {
  const {default: examples}=await import('../../demo/demo-scenes.json');
  return Object.entries(examples).flatMap(([room,{scene,tiles,revision,file}])=>{
    if(!validScene(scene))return [];
    registerExample(file,scene,tiles);
    return [{room,scene,tiles,revision}];
  });
}
export async function analyze(file:Blob,signal:AbortSignal,regions:RoomImageRegion[]=[],pins:ImmersionLightPlacement[]=[]) {
  const {scene,closed,ms}=await request('analyze',signal,file);
  if(!validScene(scene,true)) throw Error('analysis');
  if(scene.version===2)return {scene,closed:Boolean(closed),ms:Number(ms)};
  const glass=regions.filter(o=>o.kind==='window'&&validShape(o.points));
  if(glass.length)scene.windows=await Promise.all(glass.map(async ({points})=>{
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
    const bytes=new TextEncoder().encode(JSON.stringify([scene.master,points]));
    // On HTTP panels this is just a contour identifier within one master.
    const id=crypto.subtle
      ? 'w-'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)).slice(0,12),n=>n.toString(16).padStart(2,'0')).join('')
      : 'w-'+(bytes.reduce((h,n)=>Math.imul(h^n,16777619),2166136261)>>>0).toString(16);
    return {id,frame:points.length===4 ? points : rectangle({x:Math.min(...xs),y:Math.min(...ys)},{x:Math.max(...xs),y:Math.max(...ys)}),visible:[points],holes:[]};
  }));
  for (const kind of ['table','seating','floor'] as const) {
    const found=regions.filter(o=>o.kind===kind&&validShape(o.points));
    if(found.length)scene.surfaces=[...scene.surfaces.filter(o=>o.kind!==kind),...found.map(o=>({kind,points:o.points}))];
  }
  if(pins.length)scene.lights=pins.map(({x,y,radius})=>({
    x,y,radius:Math.min(radius,.1),id:'l-'+Math.round(10000*x)+'-'+Math.round(10000*y),
    direction:null,kelvin:3000,gain:2.2,pass:'',
  }));
  // The pane refinement and the library regions each replace the coarse
  // vision boxes. Apply foreground silhouettes to the final contours.
  for (const pane of scene.windows) {
    pane.holes=scene.surfaces.filter(o=>(o.kind==='foreground'||o.kind==='shade')
      && (['x','y'] as const).every(k=>
        Math.max(...o.points.map(p=>p[k]))>Math.min(...pane.frame.map(p=>p[k]))
        && Math.min(...o.points.map(p=>p[k]))<Math.max(...pane.frame.map(p=>p[k]))))
      .map(o=>o.points);
  }
  if(!validScene(scene,true))throw Error('geometry');
  return {scene,closed:Boolean(closed),ms:Number(ms)};
}
export async function bake(draft:Scene,signal:AbortSignal,progress:(done:number)=>void, previous?:Scene) {
  if(!validScene(draft,true))throw Error('invalid');
  const scene:Scene=structuredClone(draft);
  const sameGeometry = previous?.master===scene.master &&
    JSON.stringify([previous.geometry,previous.windows,previous.surfaces])===JSON.stringify([scene.geometry,scene.windows,scene.surfaces]);
  for(const [index,lamp] of scene.lights.entries()) {
    const old=sameGeometry && previous?.lights.find(entry=>entry.id===lamp.id);
    if(old && JSON.stringify(old)===JSON.stringify(lamp))continue;
    progress(index);
    const result=await request('bake',signal,JSON.stringify(scene),lamp.id);
    if(result.measured?.id===lamp.id)Object.assign(lamp,result.measured);
    lamp.pass=result.pass;
  }
  if(!validScene(scene))throw Error('invalid');
  return scene;
}
