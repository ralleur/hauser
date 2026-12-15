// SPDX-License-Identifier: AGPL-3.0-only
import type { Scene } from './model.ts';

const locations = new Map<string,string>();
const previews = new Map<string,{url:string; bytes:ArrayBuffer; users:number}>();
export function studioURL(path:string):string {
  if (!import.meta.env.DEV || !import.meta.env.ROOM_SCENE_BASE) throw Error('unregistered scene asset');
  return import.meta.env.ROOM_SCENE_BASE + path;
}
export const assetURL = (id:string) => previews.get(id)?.url ?? locations.get(id) ?? studioURL(id);

// The presentation also serves its files from /demo/. Both entries use
// the same immutable maps and the existing full-size project illustration.
export function registerExample(room:string, scene:Scene, tiles:Record<string,string>) {
  const base=import.meta.env.BASE_URL+'hero/';
  locations.set(scene.master,base+room+'-light.avif');
  const small=tiles[scene.master];
  locations.set(small,base+'scene-'+small+'.avif');
  for(const {pass} of scene.lights)locations.set(pass,base+'scene-'+pass+'.png');
}

// Drafts belong to the open assistant. Two rooms may share the same master.
export class PreviewFiles {
  private ids=new Set<string>();
  async add(id:string, bytes:ArrayBuffer, signal:AbortSignal) {
    if(await hash(bytes)!==id)throw Error('preview hash');
    signal.throwIfAborted();
    if(this.ids.has(id))return;
    const file=previews.get(id);
    if(file)file.users++;
    else previews.set(id,{url:URL.createObjectURL(new Blob([bytes])),bytes,users:1});
    this.ids.add(id);
  }
  release(keep?:Scene) {
    for(const id of this.ids) {
      if(keep && (id===keep.master || keep.lights.some(l=>l.pass===id)))continue;
      const file=previews.get(id)!;
      if(!--file.users){URL.revokeObjectURL(file.url);previews.delete(id);}
      this.ids.delete(id);
    }
  }
}
export function registerFiles(asset:string, scene:Scene, tiles:Record<string,string>) {
  for (const id of [scene.master,...scene.lights.map(l=>l.pass)]) {
    for (const key of [id,tiles[id]]) {
      if(!/^[a-f0-9]{64}$/.test(key)) throw Error('missing image');
      locations.set(key,'/api/room-image-assets/'+encodeURIComponent(asset)+'/maps/'+key);
    }
  }
}

export async function hash(data:ArrayBuffer) {
  // Plain HTTP on a LAN panel has no SubtleCrypto.
  if (!crypto.subtle) return (await import('js-sha256')).sha256(data);
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}

let database:Promise<IDBDatabase>|undefined;
async function cached(key:string, data?:ArrayBuffer) {
  database??=new Promise((resolve,reject)=>{
    const req=indexedDB.open('hauser-scene-images',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('images');
    req.onsuccess=()=>{
      req.result.onversionchange=()=>{req.result.close();database=undefined;};
      resolve(req.result);
    };
    req.onerror=()=>reject(req.error);
  });
  const db=await database;
  return new Promise<ArrayBuffer|undefined>((resolve,reject)=>{
    const tx=db.transaction('images',data?'readwrite':'readonly');
    const store=tx.objectStore('images');
    const req=data?store.put(data,key):store.get(key);
    tx.oncomplete=()=>resolve(data??req.result as ArrayBuffer|undefined);
    tx.onabort=()=>reject(tx.error);
  });
}

// Tiles may share an illustration. Coalesce only outstanding reads. The
// persistent cache remains the sole owner of image bytes after decoding.
const pending=new Map<string,Promise<ArrayBuffer>>();
export async function imageData(id:string,signal:AbortSignal) {
  signal.throwIfAborted();
  const draft=previews.get(id);
  if(draft)return draft.bytes;
  const existing=pending.get(id);
  if(existing) {
    try {return await existing;}
    catch(error) {
      if(!(error instanceof DOMException && error.name==='AbortError'))throw error;
      signal.throwIfAborted();
    }
  }
  const task=loadData(id,signal);
  pending.set(id,task);
  try {return await task;}
  finally {if(pending.get(id)===task)pending.delete(id);}
}

async function loadData(id:string,signal:AbortSignal) {
  // A re-baked demo pass has no server URL after the LAN session ends.
  const local=locations.has(id) || (locations.size>0 && import.meta.env.VITE_DEMO==='1' && import.meta.env.VITE_BACKEND==='fake'
    && import.meta.env.DEV && import.meta.env.ROOM_SCENE===true);
  const hit=local && await cached(id).catch(()=>undefined);
  if (hit && await hash(hit)===id) return hit;
  signal.throwIfAborted();
  const response=await fetch(assetURL(id),{signal,cache:hit?'reload':'default'});
  if(!response.ok)throw Error('image');
  const bytes=await response.arrayBuffer();
  if(await hash(bytes)!==id)throw Error('hash');
  if(local)await cached(id,bytes).catch(()=>undefined);
  return bytes;
}
