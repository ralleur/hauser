// SPDX-License-Identifier: AGPL-3.0-only
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, unlinkSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { flushDirectory, inspectRoomImageAssetPath, RoomImageRequestError } from './shared.mjs';
import { sharp, sharpAvailable, validScene, placeSceneLight, aimSceneLight, localScene, lightProfile, ROOM_IMAGE_ROOM_ID_PATTERN } from './runtime-env.mjs';
import { prepareRoom, studioRoom, studioSpec, projectRoom, emitter } from './room-scene-render.mjs';
import { designPreset } from './room-art.mjs';
import { fitApertures } from './room-scene-apertures.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const digest = /^[a-f0-9]{64}$/;
const directory = (store, asset) => join(store.root, 'room-images', asset, 'scenes');
const read = path => inspectRoomImageAssetPath(path, 'file').exists ? readFileSync(path) : null;
function check(ok) {
  if (!ok) throw new RoomImageRequestError(422, 'INVALID_SCENE', 'Raumbild oder Lichtkarte unvollständig.');
}
function checkBindings(scene, bindings) {
  check(bindings && typeof bindings === 'object' && !Array.isArray(bindings));
  const objects = [...scene.lights, ...scene.windows];
  check(Object.keys(bindings).length === objects.length);
  for (const obj of objects) {
    const b = bindings[obj.id], pane = 'frame' in obj;
    check(typeof b?.entityId === 'string' && (!b.entityId ||
      (pane ? /^(cover|group)\.[\w-]+$/ : /^(light|group|switch)\.[\w-]+$/).test(b.entityId)));
    if (pane) check(['roll','none','screen'].includes(b.type));
  }
}
function verify(record, assetId, roomId) {
  const {revision, ...content} = record;
  check(content.version === 1 && content.assetId === assetId && content.roomId === roomId
    && revision === hash(JSON.stringify(content)));
  if (!content.scene) return [];
  check(validScene(content.scene));
  checkBindings(content.scene, content.bindings);
  const files = [content.scene.master, ...content.scene.lights.map(l => l.pass)];
  check(files.every(id => digest.test(content.tiles?.[id])));
  return [...files, ...files.map(id => content.tiles[id])];
}

// A room keeps its classic asset, focus, regions and shared control positions.
// Only this room's pointer changes. Keep exactly one previous record (null
// means classic) in the same atomic write, never a chain of revisions.
function manifest(data, assetId, roomId) {
  const saved = JSON.parse(data);
  if (saved.version === 1) return {record:saved, files:verify(saved,assetId,roomId)};
  const {version,record,previous,checksum} = saved;
  check(version === 2 && checksum === hash(JSON.stringify({version,record,previous})));
  const files = verify(record,assetId,roomId);
  if (previous !== null) files.push(...verify(previous,assetId,roomId));
  return {record, previous, files};
}

export function readSceneState(store, assetId, roomId) {
  const bytes = read(join(directory(store, assetId), roomId + '.json'));
  return bytes ? manifest(bytes,assetId,roomId) : {record:null, files:[]};
}

export function readScene(store, assetId, roomId) {
  return readSceneState(store,assetId,roomId).record;
}

export function readSceneFile(store, assetId, id) {
  const bytes = read(join(directory(store, assetId), id + '.png'));
  check(bytes && hash(bytes) === id);
  return bytes;
}

// A draft and the eventual save must use exactly the same oriented PNG.
function normalizeMaster(bytes) {
  return sharp(bytes).rotate().resize(2048,2048,{fit:'inside',withoutEnlargement:true})
    .png().toBuffer({resolveWithObject:true});
}

// Keep the small mark endpoint independent of the size of an existing
// model. Only hand-edited support polygons need to cross the wire.
function editSupports(scene,edits) {
  if(edits===undefined)return;
  const editable=kind=>['floor','table','seating'].includes(kind);
  check(Array.isArray(edits) && edits.length<=128);
  for(const item of edits) {
    check(item && typeof item.id==='string' && Object.keys(item).every(k=>['id','kind','points'].includes(k)));
    const index=scene.surfaces.findIndex(s=>s.id===item.id);
    if(index>=0)check(editable(scene.surfaces[index].kind));
    if(!item.kind) {
      check(index>=0 && Object.keys(item).length===1);
      scene.surfaces.splice(index,1);
    } else {
      check(editable(item.kind));
      if(index<0)scene.surfaces.push({depth:[.15,.35],axis:'y',holes:[],confidence:.4,...item});
      else Object.assign(scene.surfaces[index],item);
    }
  }
  check(validScene(scene,true));
}

async function spatialMap(current,master,base,mark,opening,edits) {
  check(!current || current.master===base.master);
  // A v1 record supplies pane coordinates and lamp IDs, but has no support
  // planes or anchors. Build those in the draft, leaving the record intact.
  const scene=current?.version===2 ? {...current,lights:[],source:'local'}
    : {...localScene(base.master,base.width,base.height),windows:current?.windows??[]};
  check(scene.width===base.width && scene.height===base.height);
  editSupports(scene,edits);
  const prior=current?.lights.find(l=>l.id===mark.id);
  const old=current?.version===2 ? prior : undefined;
  check(!old || old.anchor.shade.length);
  const {placement,...lamp}=mark;
  const ratio=scene.width/scene.height;
  if(prior) {
    lamp.kelvin=prior.kelvin;
    lamp.gain=prior.gain;
  }
  scene.lights=[lamp];
  lamp.glow=lightProfile(lamp,ratio,opening);
  if(!opening) {
    await fitApertures(scene,master,sharp,true);
    lamp.glow=lightProfile(lamp,ratio,lamp.glow);
  } else if(old?.glow && old.direction===lamp.direction && opening.every((v,i)=>v===old.glow[i])) {
    lamp.glow=old.glow;
  }
  const point={x:lamp.x,y:lamp.y};
  // Preserve a planned shade and its target on small corrections. A new
  // manual shape on the flat local plane also changes its shade contour.
  if(old) {
    lamp.anchor=old.anchor;
    lamp.x=old.x;lamp.y=old.y;
  }
  const reframe=old && (old.anchor.type!==placement?.type && placement
    || scene.geometry.planner==='local/mark' && lamp.glow!==old.glow);
  placeSceneLight(scene,lamp,point,reframe ? placement?.type??old.anchor.type : undefined);
  const depth=lamp.anchor.depth;
  if(placement) {
    if(placement.type!==lamp.anchor.type)placeSceneLight(scene,lamp,point,placement.type);
    lamp.anchor.depth=placement.depth;
    lamp.anchor.confidence=placement.confidence;
  }
  if(old?.direction!==lamp.direction || depth!==lamp.anchor.depth)aimSceneLight(lamp,lamp.direction,ratio);
  check(validScene(scene,true));
  return scene;
}

// Preview both images without persisting a draft or changing a room.
export async function renderLightMap(store, assetId, payload, signal) {
  const { sourceSha256, light, roomId, version, edits } = payload ?? {};
  const spatial=version===2;
  check(typeof sourceSha256 === 'string' && digest.test(sourceSha256) && light
    && (version===undefined || spatial && roomId!==undefined)
    && Object.keys(payload).every(k => ['sourceSha256','light','roomId'].includes(k) || spatial && ['version','edits'].includes(k))
    && (roomId === undefined || typeof roomId === 'string' && ROOM_IMAGE_ROOM_ID_PATTERN.test(roomId))
    && Object.keys(light).every(k => ['id','x','y','radius','direction','placement'].includes(k) || spatial && k==='opening')
    && (!light.placement || Object.keys(light.placement).every(k=>['type','depth','confidence'].includes(k))));
  const {opening,...mark}=light;
  if(opening!==undefined)check(Array.isArray(opening) && opening.length===3 && opening.every(Number.isFinite)
    && opening[0]>=.001 && opening[0]<=.3 && opening[1]>=.001 && opening[1]<=.3 && Math.abs(opening[2])<=4);
  if (!sharpAvailable) throw new RoomImageRequestError(503,'IMAGE_LIBRARY_UNAVAILABLE','Bildverarbeitung nicht verfügbar.');
  const bytes = store.variantBytes(assetId,'light');
  if (!bytes) throw new RoomImageRequestError(404,'ASSET_NOT_FOUND','Tagesbild fehlt.');
  if (hash(bytes) !== sourceSha256) throw new RoomImageRequestError(409,'IMAGE_CHANGED','Das Tagesbild hat sich geändert.');
  try {
    const master = await normalizeMaster(bytes);
    const point = { direction:null, ...mark, kelvin:3000, gain:2.2, pass:'' };
    const base = { version:1, source:'local', master:hash(master.data),
      width:master.info.width, height:master.info.height, surfaces:[], windows:[], lights:[point] };
    check(validScene(base,true));
    signal.throwIfAborted();
    const current=roomId && readScene(store,assetId,roomId)?.scene;
    const scene=spatial ? await spatialMap(current,master.data,base,point,opening,edits) : base;
    const lamp=scene.lights[0];
    const room=spatial ? {...projectRoom(scene,896),lamp:emitter(scene,lamp)} : studioRoom(studioSpec(scene,lamp));
    if(spatial)Object.assign(room.spec,{samples:8,bounces:2,seed:7});
    room.spec.threads = 2;
    const work = await mkdtemp(join(tmpdir(),'hauser-light-'));
    try {
      const renderer = await prepareRoom(work,room.source,room.spec,signal,{
        sharp,
        sculta:join(import.meta.dirname,'../bin/sculta'),
        jolteon:join(import.meta.dirname,'../bin/jolteon'),
      });
      const png = await renderer.render(room.lamp);
      signal.throwIfAborted();
      lamp.pass = hash(png);
      check(validScene(scene));
      if (store.activeEntry(assetId,{requireComplete:false})?.files.light.sha256 !== sourceSha256) {
        throw new RoomImageRequestError(409,'IMAGE_CHANGED','Das Tagesbild hat sich geändert.');
      }
      // Older native clients expect a separate anchor with their v1 pass.
      const legacy = {...lamp};
      if (!spatial && current?.version === 2 && current.master === scene.master) placeSceneLight(current,legacy,lamp);
      return { assetId, sourceSha256, scene, anchor:legacy.anchor, mark:spatial?{x:mark.x,y:mark.y}:undefined,
        masterPng:master.data.toString('base64'),
        passes:{[lamp.pass]:png.toString('base64')} };
    } finally {
      await rm(work,{recursive:true,force:true});
    }
  } catch (error) {
    if (error instanceof RoomImageRequestError) throw error;
    throw new RoomImageRequestError(503,'LIGHT_MAP_UNAVAILABLE','Die Lichtkarte konnte lokal nicht berechnet werden.');
  }
}

// Build in memory. The manifest is the only mutable pointer. A newly generated
// image set only becomes visible once the normal household assignment succeeds.
async function prepareScene(store, assetId, roomId, payload) {
  store.assertMutable();
  const entry = store.activeEntry(assetId);
  check(entry && payload && ROOM_IMAGE_ROOM_ID_PATTERN.test(roomId));
  const {scene, bindings, passes} = payload;
  const files = new Map(), tiles = {};
  if (scene !== null) {
    check(validScene(scene) && scene.width * scene.height <= 2048 ** 2);
    checkBindings(scene, bindings);
    const master = await normalizeMaster(store.variantBytes(assetId,'light'));
    check(hash(master.data) === scene.master && master.info.width === scene.width && master.info.height === scene.height);
    files.set(scene.master, master.data);
    for (const {pass} of scene.lights) {
      const bytes = typeof passes?.[pass] === 'string' ? Buffer.from(passes[pass], 'base64') : readSceneFile(store, assetId, pass);
      check(hash(bytes) === pass);
      const m = await sharp(bytes, {limitInputPixels: 1024 ** 2}).metadata().catch(()=>null);
      check(m);
      check(m.format === 'png' && m.channels === 1 && Math.abs(m.width / m.height - scene.width / scene.height) < .02);
      files.set(pass, bytes);
    }
    for (const [id, bytes] of [...files]) {
      const image = sharp(bytes, {failOn:'error'}).resize(384,384,{fit:'inside',withoutEnlargement:true});
      const tile = await (id === scene.master ? image : image.toColourspace('b-w')).png().toBuffer().catch(()=>null);
      check(tile);
      tiles[id] = hash(tile);
      files.set(tiles[id], tile);
    }
  }
  const content = {version:1, assetId, roomId, scene, bindings:scene ? bindings : {}, tiles};
  if(scene && payload.design!==undefined){
    check(payload.design==='comic' || !!designPreset(payload.design));
    content.design=payload.design;
  }
  const record = {...content, revision:hash(JSON.stringify(content))};
  verify(record, assetId, roomId);
  return {record,files};
}

function commitScene(store,assetId,roomId,record,files,aborted,previous) {
  const dir = directory(store, assetId);
  inspectRoomImageAssetPath(dir, 'directory');
  mkdirSync(dir, {recursive:true, mode:0o700});
  function put(name, data) {
    const tmp = join(dir, '.' + randomUUID());
    writeFileSync(tmp, data, {mode:0o600, flush:true, flag:'wx'});
    renameSync(tmp, join(dir,name));
  }
  store.assertMutable();
  check(!aborted() && store.activeEntry(assetId, {requireComplete:false}));
  for (const [id, bytes] of files) {
    const name = id+'.png', existing = read(join(dir,name));
    if (!existing || hash(existing) !== id) put(name, bytes);
  }
  flushDirectory(dir);
  check(!aborted());
  if (previous !== undefined) {
    const pair = {version:2, record, previous};
    put(roomId+'.json',JSON.stringify({...pair,checksum:hash(JSON.stringify(pair))}));
  } else if (record) put(roomId+'.json', JSON.stringify(record));
  else unlinkSync(join(dir,roomId+'.json'));
  flushDirectory(dir);
  return record;
}

export async function saveScene(store,assetId,roomId,payload,aborted) {
  const {record,files} = await prepareScene(store,assetId,roomId,payload);
  return commitScene(store,assetId,roomId,record,files,aborted);
}

// Only configured devices of this room can be activated. Repeated emitters
// for one device are fine, two distinct controls for the same endpoint aren't.
function checkDevices(room,config,scene,bindings) {
  const devices = new Set(room.visibleEntities.map(e=>e.entityId));
  for (const [id,d] of Object.entries(config.devices ?? {})) {
    if (d.roomId === room.id) devices.add(id);
    else if (d.roomId) devices.delete(id);
  }
  const used = new Set(), linked = new Map();
  for (const object of [...scene.lights,...scene.windows]) {
    const {entityId:id,type} = bindings[object.id];
    const pane = 'frame' in object;
    if (!id && pane && type === 'none') continue;
    check(id && (!pane || type !== 'none'));
    if (linked.has(id)) {
      check(linked.get(id) === pane);
      continue;
    }
    linked.set(id,pane);
    const group = config.groups?.[id];
    if (group) check((!group.roomId || group.roomId === room.id) && Array.isArray(group.members) && group.members.length);
    for (const member of group ? group.members : [id]) {
      check(devices.has(member) && (pane ? /^cover\./ : /^(light|switch)\./).test(member));
      check(!used.has(member));
      used.add(member);
    }
  }
  check(linked.size);
}

// Preflight is read-only. Confirmation must name that exact candidate and
// the same starting revision. Recheck all dependencies under the config lock.
export async function transitionScene(store,assetId,room,config,payload,aborted) {
  const {action,sourceSha256,revision,confirmed,candidate} = payload ?? {};
  const roomId = room.id;
  const entry = store.activeEntry(assetId);
  const state = readSceneState(store,assetId,roomId);
  if (!entry || room.hero?.assetId !== assetId || entry.files.light.sha256 !== sourceSha256
      || (state.record?.revision ?? null) !== revision) {
    throw new RoomImageRequestError(409,'IMAGE_CHANGED','Das Raumbild hat sich geändert. Öffne die Vorschau erneut.');
  }
  if (action === 'restore') {
    check(confirmed === true && state.previous !== undefined);
    if (state.previous) for (const id of verify(state.previous,assetId,roomId)) readSceneFile(store,assetId,id);
    return {record:commitScene(store,assetId,roomId,state.previous,[],aborted), canRestore:false};
  }
  check((action === 'check' || action === 'activate') && (payload.scene || (payload.scene === null && state.record?.scene)));
  const {record,files} = await prepareScene(store,assetId,roomId,{...payload,design:payload.design??state.record?.design});
  if (record.scene) checkDevices(room,config,record.scene,record.bindings);
  for (const id of new Set(state.files)) readSceneFile(store,assetId,id);
  const expected = hash(JSON.stringify([room,entry,revision,record.revision]));
  if (action === 'check') return {candidate:expected};
  check(confirmed === true && candidate === expected);
  return {record:commitScene(store,assetId,roomId,record,files,aborted,state.record), canRestore:true};
}

// Backups include only committed manifests and their immutable dependencies.
export function collectScenes(setPath, assetId) {
  const dir = join(setPath,'scenes'), files = {};
  if (!inspectRoomImageAssetPath(dir,'directory').exists) return files;
  for (const name of readdirSync(dir).filter(name => name.endsWith('.json'))) {
    const data = read(join(dir,name));
    const roomId = name.slice(0,-5);
    check(ROOM_IMAGE_ROOM_ID_PATTERN.test(roomId));
    for (const id of new Set(manifest(data, assetId, roomId).files)) {
      const bytes = read(join(dir,id+'.png'));
      check(bytes && hash(bytes) === id);
      files[id+'.png'] = bytes;
    }
    files[name] = data;
  }
  return files;
}

export function verifyRestoredScenes(images, catalog) {
  const index = new Map(images.map(({setId,file,bytes}) => [setId+'/'+file, bytes]));
  for (const {setId,file,bytes} of images) {
    if (!file.startsWith('scenes/')) continue;
    check(index.has(setId+'/light.avif'));
    if (file.endsWith('.png')) check(file === 'scenes/'+hash(bytes)+'.png');
    else {
      const state = manifest(bytes, setId, file.slice(7,-5));
      for (const id of state.files) check(index.has(setId+'/scenes/'+id+'.png'));
      if (state.previous !== undefined) {
        const entry = catalog?.assets?.find(a=>a.assetId===setId && a.status==='active');
        check(entry && hash(index.get(setId+'/manifest.json'))===entry.manifestSha256);
        for (const [key,info] of Object.entries(entry.files)) {
          check(hash(index.get(setId+'/'+entry.variants[key])) === info.sha256);
        }
      }
    }
  }
}
