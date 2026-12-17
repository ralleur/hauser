// SPDX-License-Identifier: AGPL-3.0-only
import { getRoomImageAccess, type RoomImageAccessStatus } from '../../state/room-image-access.ts';
import { m } from '../../../paraglide/messages.js';
import type { Scene } from './model.ts';
import type { Point } from '../object-shapes.ts';
import { SvelteMap } from 'svelte/reactivity';
import { prefersReducedMotion, tokenValue, parseDurationMs } from '../../motion/index.ts';

export const styles=['comic','linocut','canvas','charcoal','paper','patina','block','pencil','fantasy'] as const;
export const artNames={comic:m.art_comic,linocut:m.art_linocut,canvas:m.art_canvas,charcoal:m.art_charcoal,
  paper:m.art_paper,patina:m.art_patina,block:m.art_block,pencil:m.art_pencil,fantasy:m.art_fantasy};
export type ArtStyle=typeof styles[number];
const studio=import.meta.env.DEV && import.meta.env.ROOM_SCENE;
const key=studio?'hmi:werkstatt:art:v1':'hmi:art:v1', hiddenKey=studio?'hmi:werkstatt:art:hidden:v1':'hmi:art:hidden:v1';
export const artAsset=(name:string)=>(studio?import.meta.env.ROOM_SCENE_BASE:import.meta.env.BASE_URL+'hero/designs/')+name;
export function designURL(asset:string,id:ArtStyle,tile=false){
  if(studio)return artAsset('designs/'+asset+'/'+id+(tile?'-tile':''));
  return '/api/room-image-assets/'+encodeURIComponent(asset)+'/designs/'+id+(tile?'?size=tile':'');
}
type Stage={master:string;asset?:string;tile:boolean};
export const stages=new SvelteMap<HTMLElement,Stage>();
type Progress={total:number;ready:number;failed:number;active:ArtStyle|null;phase:'preparing'|'drawing'|'saving'|null};
type Asset={roomId:string;assetId:string;source:string;ready:ArtStyle[];pending:ArtStyle[];failed:ArtStyle[];progress?:Progress};
type Inventory={provider:'chatgpt'|'api_key'|null;assets:Asset[]};
export const catalogue=$state<Inventory>({provider:null,assets:[]});
// This display can opt out without removing the connection for the household.
const manualKey=studio?'hmi:werkstatt:images:manual':'hmi:room-image-way';
const manualValue=studio?'1':'manual';
export const pictureAccess=$state({
  manual:false, loaded:false, error:false, status:undefined as RoomImageAccessStatus|undefined,
  provider:null as Inventory['provider'],
});
try {pictureAccess.manual=localStorage.getItem(manualKey)===manualValue;}catch{ /* session only */ }
export function pictureMode(){
  if(pictureAccess.manual)return null;
  if(studio)return pictureAccess.provider;
  const status=pictureAccess.status;
  return status?.configured && status.valid!==false ? status.mode : null;
}
function syncProvider(){
  const allowed=!pictureAccess.loaded || pictureMode()===pictureAccess.provider;
  catalogue.provider=!pictureAccess.manual && allowed?pictureAccess.provider:null;
}
export function useManualPictures(manual:boolean) {
  pictureAccess.manual=manual;
  syncProvider();
  try {
    if(manual)localStorage.setItem(manualKey,manualValue);
    else localStorage.removeItem(manualKey);
  }catch{ /* session only */ }
}
let accessRequest=0;
export function setPictureAccess(status?:RoomImageAccessStatus){
  accessRequest++;
  pictureAccess.status=status;
  pictureAccess.loaded=true;
  pictureAccess.error=!status;
  syncProvider();
}
export async function refreshPictureAccess(){
  if(studio || import.meta.env.VITE_DEMO==='1')return;
  const request=++accessRequest;
  const status=await getRoomImageAccess().catch(()=>undefined);
  if(request===accessRequest)setPictureAccess(status);
}
export const artActivity=$state({showResult:false,stale:false});
export function artProgress(rows=catalogue.assets){
  const active=rows.find(row=>row.progress?.active);
  const pending=rows.reduce((n,row)=>n+row.pending.length,0);
  const total=rows.reduce((n,row)=>n+(row.progress?.total??0),0);
  const ready=rows.reduce((n,row)=>n+(row.progress?.ready??0),0);
  const failed=rows.reduce((n,row)=>n+(row.progress?.failed??0),0);
  return {active,pending,total,ready,failed};
}
const catalogueURL=studio?artAsset('designs'):'/api/room-images/designs';
let fetching:Promise<void>|undefined;
let poll:ReturnType<typeof setTimeout>|undefined;
function accept(data:Inventory){
  pictureAccess.provider=data.provider;
  if(studio)pictureAccess.loaded=true;
  syncProvider();
  catalogue.assets=data.assets;
  artActivity.stale=false;
  clearTimeout(poll);
  if(data.assets.some(row=>row.pending.length)){
    artActivity.showResult=true;
    poll=setTimeout(refreshDesigns,4000);
  }
}
export function refreshDesigns(){
  if(import.meta.env.VITE_DEMO==='1'&&!studio)return;
  return fetching??=fetch(catalogueURL,{cache:'no-store'}).then(async response=>{
    if(!response.ok)throw Error('catalogue');
    accept(await response.json());
  }).catch(()=>{
    if(catalogue.assets.some(row=>row.pending.length)){
      artActivity.stale=true;
      clearTimeout(poll);
      poll=setTimeout(refreshDesigns,4000);
      return;
    }
    if(studio){
      pictureAccess.provider=null;
      pictureAccess.loaded=true;
      catalogue.provider=null;
    }
  }).finally(()=>{fetching=undefined;});
}
export async function generateDesigns(rows:Asset[],selected:ArtStyle[]){
  const assets=rows.map(({roomId,assetId,source})=>({roomId,assetId,source}));
  const provider=catalogue.provider;
  await fetching;
  if(!provider || provider!==catalogue.provider)throw Error('provider');
  const body=JSON.stringify({confirmed:true,provider,assets,styles:selected});
  const response=await fetch(catalogueURL,{method:'POST',headers:{'Content-Type':'application/json',...(studio?{'X-Hauser-Studio':'1'}:{})},body});
  if(!response.ok)throw Error('designs');
  accept(await response.json());
}

// Only a registered illustration can be offered in the offline demo.
// A null registration was the old filter fallback, including on older servers.
const proofs=new SvelteMap<string,Partial<Record<ArtStyle,ArtLayout>>>();
const reading=new Map<string,Promise<void>>();
export function loadDesigns(master:string,asset?:string){
  if(studio)void refreshDesigns();
  else if(asset)return refreshDesigns();
  if(proofs.has(master))return;
  if(!reading.has(master)){
    const book:Partial<Record<ArtStyle,ArtLayout>>={};
    const request=Promise.all(styles.slice(1).map(async id=>{
      const response=await fetch(artAsset('art-layout'+id+'-'+master+'.json'));
      if(!response.ok)return;
      const layout=await response.json();
      if(layout?.lights && layout.windows)book[id]=layout;
    })).then(()=>{proofs.set(master,book);}).catch(()=>{}).finally(()=>reading.delete(master));
    reading.set(master,request);
  }
  return reading.get(master);
}
export function readyStyles(master:string,asset?:string){
  const ready=catalogue.assets.find(row=>row.assetId===(studio?master:asset))?.ready;
  return styles.filter(id=>id==='comic'||ready?.includes(id)||((studio||!asset)&&proofs.get(master)?.[id]));
}
export function displayedStages(){
  const all=[...stages.values()];
  const main=all.filter(stage=>!stage.tile);
  return main.length?main.slice(-1):all;
}
export function displayedStyles(){
  const rooms=displayedStages().map(s=>readyStyles(s.master,s.asset));
  return styles.filter(id=>rooms.some(ready=>ready.includes(id)));
}
export const art=$state<{id:ArtStyle; chosen:boolean; drawn:ArtStyle; failed:boolean; loop:ArtStyle[]}>({id:'comic',chosen:false,drawn:'comic',failed:false,loop:[...styles]});
export function useRoomDefault(){
  art.chosen=false;
  try {localStorage.removeItem(key);}catch{ /* session only */ }
}
export function nextStyle(id:ArtStyle,available:readonly ArtStyle[]=styles){
  const loop=art.loop.filter(style=>available.includes(style));
  const start=styles.indexOf(id);
  return loop.find(style=>styles.indexOf(style)>start)??loop[0]??'comic';
}
// Save exclusions so a newly installed style joins the loop automatically.
export function saveLoop(selected:ArtStyle[],available:readonly ArtStyle[]=styles){
  const loop=styles.filter(id=>available.includes(id)?selected.includes(id):art.loop.includes(id));
  if(!loop.length)return;
  art.loop=loop;
  if(!loop.includes(art.drawn)){art.chosen=true;art.id=nextStyle(art.drawn,available);}
  try {localStorage.setItem(hiddenKey,styles.filter(id=>!loop.includes(id)).join(','));}catch{ /* session only */ }
}
if(typeof localStorage!=='undefined') {
  try {
    const saved=localStorage.getItem(key) as ArtStyle;
    const hidden=localStorage.getItem(hiddenKey)?.split(',');
    const loop=styles.filter(id=>!hidden?.includes(id));
    if(loop.length)art.loop=loop;
    if(styles.includes(saved)){art.id=saved;art.chosen=true;}
    if(!art.loop.includes(art.id))art.id=nextStyle(art.id);
  } catch { /* session only */ }
}

type ArtLayout={lights:(Point & {end?:Point;corner?:Point;rim?:[number,number,number]})[];windows:Point[][]};

// The scene record remains canonical for bindings and device state. Only the
// presented copy follows the painted apertures, for drawing and hit testing.
export function printedScene(scene:Scene,layout?:ArtLayout|null):Scene {
  if(!layout)return scene;
  if(layout.lights.length!==scene.lights.length||layout.windows.length!==scene.windows.length)
    throw Error('art layout');
  const lights=scene.lights.map((lamp,i)=>{
    const {x,y,rim,end,corner}=layout.lights[i];
    const glow=lamp.glow?.slice() as typeof lamp.glow;
    if(rim&&glow)glow.splice(0,3,...rim);
    const anchor=end&&lamp.anchor?.end?{...lamp.anchor,end,corner}:lamp.anchor;
    return {...lamp,x,y,glow,anchor};
  });
  const windows=scene.windows.map(({id},i)=>{
    const frame=layout.windows[i];
    return {id,frame,visible:[frame],holes:[]};
  });
  return {...scene,lights,windows};
}

type Plate={layout?:ArtLayout|null; image?:ImageBitmap; mask?:ImageBitmap; lamps?:ImageBitmap; guard?:ImageBitmap; blinds?:ImageBitmap};
function close(plate:Plate){plate.image?.close();plate.mask?.close();plate.lamps?.close();plate.guard?.close();plate.blinds?.close();}

// Read the arrival map once, while the decoded plate is still available.
// Each control changes colour as the brush reaches it in the cropped room.
// The grid has several paintings, so its shared controls use the viewport.
let endStroke:(()=>void)|undefined;
function revealControls(host:HTMLElement,tile:boolean,mask:ImageBitmap,duration:number) {
  endStroke?.();
  const map=document.createElement('canvas');
  const w=map.width=Math.ceil(mask.width/8),h=map.height=Math.ceil(mask.height/8);
  const c=map.getContext('2d')!;
  c.drawImage(mask,0,0,w,h);
  const times=c.getImageData(0,0,w,h).data;
  const room=tile?new DOMRect(0,0,innerWidth,innerHeight):host.getBoundingClientRect();
  const nodes=document.querySelectorAll<HTMLElement>(
    '.app[data-screen="home"] :is(.status-bar,.status-group,.mode-toggle-slot,.tab-nav,.climate-dock,.security-bar,.home-panel),'+
    '.room-sheet :is(.sheet-room-bar,.room-sheet-head-actions,.light-tile,.climate-card,.scene-row),'+
    '.room-key,.menu-key,.tab-glider');
  const delays=new Map<HTMLElement,number>();
  for(const node of nodes) {
    const box=node.getBoundingClientRect();
    if(!box.width||!box.height)continue;
    const x=Math.max(0,Math.min(w-1,Math.floor(w*(box.left+box.width/2-room.left)/room.width)));
    const y=Math.max(0,Math.min(h-1,Math.floor(h*(box.top+box.height/2-room.top)/room.height)));
    // Invert the shader's smoothstep to centre the colour change on arrival.
    const arrival=.5-Math.sin(Math.asin(1-2*times[4*(y*w+x)]/255)/3);
    delays.set(node,duration*Math.min(.6,Math.max(0,arrival-.2)));
  }
  const root=document.documentElement;
  for(const [node,delay] of delays)node.style.setProperty('--art-delay',delay+'ms');
  root.dataset.artReveal='';
  const finish=()=>{
    clearTimeout(timer);
    delete root.dataset.artReveal;
    for(const node of delays.keys())node.style.removeProperty('--art-delay');
    endStroke=undefined;
  };
  const timer=setTimeout(finish,duration);
  endStroke=finish;
}

// Only the displayed surface and one decoded successor need to be hot.
// Every request is scoped to the unchanged master, even for grid thumbnails.
export function artPlayer(host:HTMLElement,master:string,tile:boolean,
  original:(signal:AbortSignal)=>Promise<ImageBitmap|undefined>,
  show:(plate:Plate,duration:number,id:ArtStyle)=>void,asset?:string,preview=false) {
  const life=new AbortController();
  const {signal}=life;
  async function requestAsset(name:string) {
    const response=await fetch(name.startsWith('art-')?artAsset(name):name,{signal});
    if(!response.ok)throw Error('art');
    return response;
  }
  async function load(name:string){
    return createImageBitmap(await (await requestAsset(name)).blob());
  }
  async function prepare(id:ArtStyle):Promise<Plate>{
    const local=studio?catalogue.assets.find(row=>row.assetId===master && row.ready.includes(id))?.assetId:asset;
    const [image,mask,lamps,guard,layout,blinds]=await Promise.all([
      id==='comic'?original(signal):load(local?designURL(local,id,tile):'art-'+id+'-'+master+(tile?'-tile':'')+'.webp'),
      prefersReducedMotion()?undefined:load('art-'+id+'.png').catch(()=>undefined),
      id==='comic'?undefined:load('art-lamps'+id+'.png'),
      local||id==='comic'?undefined:load('art-guard'+id+'-'+master+'.webp'),
      local||id==='comic'?undefined:proofs.get(master)?.[id],
      id==='comic'?undefined:load('art-blinds'+id+'.png'),
    ]);
    return {image,mask,lamps,guard,layout,blinds};
  }
  let pending:{id:ArtStyle;ready:Promise<Plate>}|undefined;
  function discard() {
    pending?.ready.then(close,()=>{});
    pending=undefined;
  }
  function queue(id:ArtStyle) {
    if(pending?.id===id)return;
    discard();
    const ready=prepare(id);
    ready.catch(()=>{}); // Prefetch is optional. Report a missed selection on demand.
    pending={id,ready};
  }
  let request=0;
  let current=(host.firstElementChild as HTMLElement).dataset.art as ArtStyle||'comic';
  let first=true;
  async function select(id:ArtStyle) {
    const version=++request;
    const animate=!first;
    first=false;
    const canvas=host.firstElementChild as HTMLElement;
    if(id!==current||(!animate&&id!=='comic')) {
      queue(id);
      const waiting=pending!;
      pending=undefined;
      let plate:Plate|undefined;
      try {
        plate=await waiting.ready;
        if(signal.aborted||version!==request)return;
        const ms=animate&&!prefersReducedMotion()?parseDurationMs(tokenValue(host,'--duration-art')):0;
        show(plate,ms??0,id);
        if(!preview && plate.mask && ms && id!==art.drawn)revealControls(host,tile,plate.mask,ms);
        current=id;
      } catch {
        if(!preview&&!signal.aborted&&version===request){
          art.failed=true;
          if(!tile)art.id=current;
        }
        return;
      } finally {if(plate)close(plate);}
    }
    canvas.dataset.art=id;
    if(preview)return true;
    if(!tile || !displayedStages().some(s=>!s.tile) && (id===art.id || !displayedStyles().includes(art.id)))art.drawn=id;
    try {if(art.chosen && id===art.id)localStorage.setItem(key,id);}catch{ /* session only */ }
    const next=nextStyle(id,readyStyles(master,asset));
    if(next===id || asset && !studio && id==='comic')discard();else queue(next);
    return true;
  }
  if(!preview)stages.set(host,{master,asset:studio?master:asset,tile});
  void loadDesigns(master,asset);
  return {select,dispose(){if(stages.delete(host)&&!stages.size)endStroke?.();life.abort();discard();}};
}
