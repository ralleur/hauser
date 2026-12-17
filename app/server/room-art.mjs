// SPDX-License-Identifier: AGPL-3.0-only
// Only an ImageGen edit can create a room design. Reading or preloading a
// design never authorizes a provider call, including after a server restart.
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { inspectRoomImageAssetPath, RoomImageRequestError } from './shared.mjs';
import { sharp, sharpAvailable } from './runtime-env.mjs';
import prompts from './room-art.json' with {type:'json'};

export const designPreset = id => typeof id==='string' && Object.hasOwn(prompts,id);
const styles=Object.keys(prompts);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const folder=(store,asset)=>join(store.root,'room-images',asset,'scenes');
// Keep the old v1 colour transfers out of the catalogue, even on upgrades.
const pathFor=(store,asset,source,id)=>join(folder(store,asset),'imagegen-v1-'+id+'-'+source+'.webp');
const exists=path=>inspectRoomImageAssetPath(path,'file').exists;
const sourceOf=(store,asset)=>store.activeEntry(asset,{requireComplete:false})?.files.light.sha256;

export function designPrompt(id,scene) {
  const pos=p=>[p.x,p.y].map(n=>Number((n*100).toFixed(2)));
  const lamps=scene?.lights.map(l=>[pos(l),...[l.anchor?.corner,l.anchor?.end].filter(Boolean).map(pos)]);
  const windows=scene?.windows.map(p=>p.frame.map(pos));
  return [
    'Use the image as a composition guide. Create an original full-bleed work from scratch. Reimagine each furnishing, surface, silhouette and detail in the requested medium. No photographic outlines, tracing, recoloring or filter effects.',
    prompts[id],
    'Keep the camera, framing, room proportions, furniture layout, window openings and light positions fixed. Daylight only. All lamps are off with matte unlit openings, no baked glow, no light rays. Leave window glass uncovered. No extra lamps, people, letters, borders, watermark or UI.',
    'Coordinates are percentages from top left in the original room, x then y. Preserve the following functional anchors exactly.',
    lamps?.length && 'Light centers or strip paths: '+JSON.stringify(lamps),
    windows?.length && 'Corners of each glass pane clockwise from top left: '+JSON.stringify(windows),
  ].filter(Boolean).join('\n');
}

export async function roomDesign(store,asset,id,tile) {
  const source=sourceOf(store,asset);
  const path=source && designPreset(id) && pathFor(store,asset,source,id);
  if(!path || !exists(path))throw new RoomImageRequestError(404,'ASSET_NOT_FOUND','Dieser Kunststil ist noch nicht verfügbar.');
  const bytes=readFileSync(path);
  return tile ? sharp(bytes).resize(384,384,{fit:'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer() : bytes;
}

export function roomArtService({store,provider,mode,rooms,scene}) {
  // The queue is serial. Count only jobs admitted to the current run,
  // never older styles already on disk or duplicate submissions.
  const pending=new Set(), failed=new Set(), batch=new Set();
  let active, phase;
  let work=Promise.resolve();
  function connection() {
    const method=mode();
    if(sharpAvailable && provider?.available && ['chatgpt','api_key'].includes(method))return method;
    return null;
  }
  function status() {
    const assets=[];
    for(const {id:roomId,hero} of rooms()) {
      const assetId=hero?.assetId;
      if(!assetId || assets.some(row=>row.assetId===assetId))continue;
      const source=sourceOf(store,assetId);
      if(!source)continue;
      const row={roomId,assetId,source,ready:[],pending:[],failed:[]};
      const progress={total:0,ready:0,failed:0,active:null,phase:null};
      for(const style of styles) {
        const path=pathFor(store,assetId,source,style);
        if(exists(path))row.ready.push(style);
        else if(pending.has(path))row.pending.push(style);
        else if(failed.has(path))row.failed.push(style);
        if(batch.has(path)) {
          progress.total++;
          if(row.ready.includes(style))progress.ready++;
          else if(row.failed.includes(style))progress.failed++;
          else if(active===path){progress.active=style;progress.phase=phase;}
        }
      }
      if(progress.total)row.progress=progress;
      assets.push(row);
    }
    return {provider:connection(),assets};
  }
  async function draw({roomId,assetId,source},style,path,method) {
    const current=()=>connection()===method && sourceOf(store,assetId)===source &&
      rooms().some(r=>r.id===roomId && r.hero?.assetId===assetId);
    if(exists(path))return;
    if(!current())throw Error('assignment changed');
    active=path;
    phase='preparing';
    const bytes=store.variantBytes(assetId,'light');
    if(!bytes || hash(bytes)!==source)throw Error('source changed');
    const {info,data:input}=await sharp(bytes,{limitInputPixels:25000000}).rotate()
      .resize(2048,2048,{fit:'inside',withoutEnlargement:true}).jpeg({quality:92}).toBuffer({resolveWithObject:true});
    const prompt=designPrompt(style,scene(assetId,roomId));
    if(!current())throw Error('assignment changed');
    phase='drawing';
    const result=await provider.edit({phase:'design',prompt,input,signal:AbortSignal.timeout(300000)});
    if(!result?.image?.length)throw Error('image generation failed');
    phase='saving';
    // Match the source frame without deforming the painted objects.
    const picture=sharp(result.image,{failOn:'error',limitInputPixels:25000000});
    const meta=await picture.metadata();
    if(meta.format!=='png' || meta.width<384 || meta.height<256)throw Error('invalid image');
    const rendered=await picture.resize(info.width,info.height,{fit:'cover',position:'centre'})
      .webp({quality:92}).toBuffer();
    if(!current())throw Error('assignment changed');
    store.assertMutable();
    const dir=folder(store,assetId);
    inspectRoomImageAssetPath(dir,'directory');
    mkdirSync(dir,{recursive:true,mode:0o700});
    const tmp=join(dir,'.'+randomUUID());
    writeFileSync(tmp,rendered,{flag:'wx',mode:0o600});
    renameSync(tmp,path);
  }
  function start(body) {
    const {provider:method,assets}=status();
    if(!method || body?.confirmed!==true || body.provider!==method || !Array.isArray(body.assets) ||
      !body.assets.length || body.assets.length>assets.length || !Array.isArray(body.styles) ||
      !body.styles.length || body.styles.length>styles.length || !body.styles.every(designPreset))
      throw new RoomImageRequestError(422,'CONFIRMATION_REQUIRED','Bitte Bilder und Bilddienst bestätigen.');
    // Check the whole selection before admitting a single external request.
    const selected=body.assets.map(item=>{
      const row=assets.find(r=>r.assetId===item?.assetId && r.source===item.source && r.roomId===item.roomId);
      if(!row)throw new RoomImageRequestError(409,'IMAGE_CHANGED','Das Raumbild hat sich geändert.');
      return row;
    });
    store.assertMutable();
    for(const row of selected)for(const id of body.styles) {
      const path=pathFor(store,row.assetId,row.source,id);
      if(row.ready.includes(id)||pending.has(path))continue;
      if(!pending.size)batch.clear();
      batch.add(path);
      pending.add(path);
      failed.delete(path);
      work=work.then(()=>draw(row,id,path,method)).catch(()=>failed.add(path)).finally(()=>{
        active=undefined;
        pending.delete(path);
      });
    }
    return status();
  }
  return {status,start,idle:()=>work};
}
