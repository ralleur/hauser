// SPDX-License-Identifier: AGPL-3.0-only
import {describe,expect,it,vi} from 'vitest';
// @ts-expect-error Test runs in Node, app types exclude Node modules.
import {Buffer} from 'node:buffer';
// @ts-expect-error Test runs in Node, app types exclude Node modules.
import {createHash} from 'node:crypto';
// @ts-expect-error Test runs in Node, app types exclude Node modules.
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
// @ts-expect-error Test runs in Node, app types exclude Node modules.
import {tmpdir} from 'node:os';
// @ts-expect-error Test runs in Node, app types exclude Node modules.
import {join} from 'node:path';
// @ts-expect-error Test runs in Node, app types exclude Node modules.
import process from 'node:process';
// @ts-expect-error Server modules are native ESM.
import {sharp} from '../../../../server/runtime-env.mjs';
// @ts-expect-error Server modules are native ESM.
import {fitApertures} from '../../../../server/room-scene-apertures.mjs';
// @ts-expect-error Server modules are native ESM.
import {roomArtService,roomDesign} from '../../../../server/room-art.mjs';
// @ts-expect-error Server modules are native ESM.
import {readScene,renderLightMap,saveScene,transitionScene} from '../../../../server/room-scenes.mjs';
import {LocalPreview} from './client.ts';
import {alignScene} from './alignment.ts';
import {lightProfile,localScene,place} from './mounting.ts';
import {validScene,type Lamp,type Scene} from './model.ts';
import {rectangle} from '../object-shapes.ts';

// CI can exercise the whole request and persistence path without installed
// executables. With both test tools set, also generate real local light maps.
vi.mock('../../../../server/room-scene-render.mjs',async original=>{
  const renderer=await original<{prepareRoom:(...args:unknown[])=>Promise<unknown>}>();
  return {...renderer,prepareRoom:async(cwd:string,source:string,spec:{width:number;height:number},signal:AbortSignal,tools:object)=>{
    const {HMI_TEST_SCULTA:sculta,HMI_TEST_JOLTEON:jolteon}=process.env;
    if(sculta && jolteon)return renderer.prepareRoom(cwd,source,spec,signal,{...tools,sculta,jolteon});
    const {width,height}=spec;
    return {render:({position}:{position:number[]})=>sharp(Buffer.alloc(width*height,Math.round(position[0]*10)),
      {raw:{width,height,channels:1}}).toColourspace('b-w').png().toBuffer()};
  }};
});

const digest=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
const marker=(id:string,x:number,y:number,radius=.018):Lamp=>({id,x,y,radius,kelvin:3000,gain:2.2,pass:'',direction:null});

describe('Local aperture measurement',()=>{
  it('refits nominal openings from the image without replacing saved geometry or manual corrections',()=>{
    const w=400,h=250;
    const rgba=new Uint8ClampedArray(4*w*h).fill(180);
    const scene=localScene('a'.repeat(64),w,h);
    const lamp=marker('shade',.49,.5,40/w);
    lamp.direction=0;
    lamp.glow=lightProfile(lamp,w/h,[.78*40/w,.78*9/h,0]);
    place(scene,lamp,lamp);
    scene.lights=[lamp];
    for(let i=0;i<w*h;i++){
      const dx=i%w+.5-200,dy=Math.floor(i/w)+.5-125;
      if((dx/40)**2+((dy+.19*dx)/9)**2<1)rgba.fill(32,4*i,4*i+3);
    }
    const before=structuredClone(scene);
    const fitted=alignScene(scene,rgba,w,h).lights[0];
    expect(fitted.x*w).toBeCloseTo(200);
    expect(fitted.glow![0]*w).toBeCloseTo(40,0);
    expect(fitted.glow![2]*h/w).toBeCloseTo(-.19,2);
    expect(scene).toEqual(before);
    lamp.glow[0]=.08;
    expect(alignScene(scene,rgba,w,h).lights[0]).toBe(lamp);
  });

  it('distinguishes tilted dark and bright ellipses from weak, rectangular, circular and open contours',async()=>{
    const w=256,h=160;
    for(const shape of ['dark','bright','ink','weak','box','globe','open']) {
      const buffer=Buffer.alloc(w*h,120);
      for(let i=0;i<buffer.length;i++) {
        const x=i%w+.5-128,y=Math.floor(i/w)+.5-80;
        const v=y-x*.32;
        const filled=shape==='box'?Math.abs(x)<27 && Math.abs(v)<8 :
          shape==='globe'?Math.hypot(x,y)<27 : shape==='open'?Math.abs(v)<8 : (x/27)**2+(v/8)**2<1;
        // A shaded lip above and a bright wall below both touch the face.
        // A one-sided flood escapes through one of them at every threshold.
        if(shape==='ink')buffer[i]=filled?65:v<0?15:180;
        else if(filled)buffer[i]=shape==='weak'?131:shape==='dark'?32:228;
      }
      const master=await sharp(buffer,{raw:{width:w,height:h,channels:1}}).png().toBuffer();
      const scene=localScene(digest(master),w,h);
      const lamp=marker('lamp',.49,.5,.1);
      lamp.glow=lightProfile(lamp,w/h);
      scene.lights=[lamp];
      await fitApertures(scene,master,sharp,true);
      if(shape==='dark'||shape==='bright'||shape==='ink') {
        expect(lamp.direction).toBe(0);
        expect(lamp.x*w).toBeCloseTo(128);
        expect(lamp.glow[0]*w).toBeCloseTo(27,0);
        expect(lamp.glow[1]*h).toBeCloseTo(8,0);
        expect(lamp.glow[2]*h/w).toBeCloseTo(.32,1);
        // Explicit diffuse choice in prepared scenes remains untouched.
        lamp.direction=null;
        place(scene,lamp,lamp);
        lamp.glow=lightProfile(lamp,w/h);
        await fitApertures(scene,master,sharp);
        expect(lamp.glow[2]).toBe(0);
      } else expect(lamp.direction,shape).toBeNull();
    }
  });

  it('persists the measured public master, window, links, corrected emitters and legacy passes',async()=>{
    const bytes=readFileSync('public/hero/wohnzimmer-light.avif');
    const sourceSha256=digest(bytes),asset='fixture',roomId='living';
    const root=mkdtempSync(join(tmpdir(),'hauser-map-test-'));
    const store={root,variantBytes:()=>bytes,assertMutable:()=>{},activeEntry:()=>({files:{light:{sha256:sourceSha256}}})};
    const hero={assetId:asset};
    const room={id:roomId,hero,visibleEntities:['light.read','light.table','cover.blind'].map(entityId=>({entityId}))};
    const {signal}=new AbortController(),aborted=()=>false;
    const main=new LocalPreview(asset),reopened=new LocalPreview(asset);
    const passes:Record<string,string>={};
    const run=(body:object)=>renderLightMap(store,asset,{sourceSha256,roomId,...body},signal);
    vi.stubGlobal('createImageBitmap',async()=>({...await sharp(bytes).metadata(),close(){}}));
    vi.stubGlobal('fetch',async(path:string,init:RequestInit)=>{
      if(path.endsWith('/light.avif'))return new Response(bytes);
      if(path.endsWith('/scenes/'+roomId))return Response.json({hero,record:readScene(store,asset,roomId)});
      if(path.endsWith('/light-map')) {
        expect(String(init.body).length).toBeLessThan(4096);
        const response=await run(JSON.parse(String(init.body)));
        Object.assign(passes,response.passes);
        return Response.json(response);
      }
      if(path.endsWith('/transition'))return Response.json(await transitionScene(store,asset,room,{},JSON.parse(String(init.body)),aborted));
      throw Error('unexpected path');
    });
    try {
      const {scene:base}=await main.open(roomId,signal);
      const draft=structuredClone(base);
      const frame=rectangle({x:.1,y:.3},{x:.3,y:.7});
      draft.windows.push({id:'pane',frame,visible:[frame],holes:[]});
      for(const lamp of [marker('table',912/1024,107/724.53),marker('read',667/1024,225/724.53)]) {
        place(draft,lamp,lamp);
        draft.lights.push(lamp);
      }
      const scene=await main.render(draft,base,signal,()=>{});
      expect(validScene(scene)).toBe(true);
      expect(scene.version).toBe(2);
      expect(scene.master).not.toBe(sourceSha256);
      expect(scene.geometry?.master).toBe(scene.master);
      expect(readScene(store,asset,roomId)).toBeNull();
      for(const [i,[x,y,a,b,shear]] of [[912.2,107,54,10.6,-.1],[666.6,224.85,15,3.12,.324]].entries()) {
        const lamp=scene.lights[i],g=lamp.glow!;
        expect(lamp.anchor?.target).toBeTruthy();
        expect(Math.hypot(lamp.x*1024-x,lamp.y*724.53-y)).toBeLessThan(.6);
        expect(Math.abs(g[0]*1024-a)).toBeLessThan(.6);
        expect(Math.abs(g[1]*724.53-b)).toBeLessThan(.6);
        expect(Math.abs(g[2]*724.53/1024-shear)).toBeLessThan(.02);
        const png=Buffer.from(passes[lamp.pass],'base64');
        expect(digest(png)).toBe(lamp.pass);
        expect((await sharp(png).metadata()).channels).toBe(1);
      }
      expect(scene.lights[0].pass).not.toBe(scene.lights[1].pass);
      const bindings={table:{entityId:'light.table'},read:{entityId:'light.read'},pane:{entityId:'cover.blind',type:'screen'}};
      async function activate(preview:LocalPreview,scene:Scene,design?:string) {
        const payload={scene,bindings,passes,design};
        const {candidate}=await preview.transition(roomId,signal,'check',payload);
        await preview.transition(roomId,signal,'activate',{...payload,candidate});
      }
      // Preparing styles must neither publish the scene nor move any
      // openings. The checked candidate binds the chosen design too.
      const edit=vi.fn(async ({prompt,input}:{prompt:string;input:Uint8Array})=>{
        expect((await sharp(input).metadata()).format).toBe('jpeg');
        if(!prompt.includes('high-fantasy'))return {status:429};
        const name='public/hero/designs/art-previewfantasy.png';
        return {image:await sharp(readFileSync(name)).resize(960).png().toBuffer()};
      });
      const provider={available:false,edit};
      const designs=roomArtService({store,provider,mode:()=>'chatgpt',rooms:()=>[room],scene:()=>scene});
      const request={confirmed:true,provider:'chatgpt',assets:[{roomId,assetId:asset,source:sourceSha256}],styles:['fantasy','paper']};
      expect(designs.status().provider).toBeNull();
      expect(()=>designs.start(request)).toThrow();
      await expect(roomDesign(store,asset,'fantasy',false)).rejects.toMatchObject({status:404});
      provider.available=true;
      expect(()=>designs.start({...request,confirmed:false})).toThrow();
      expect(()=>designs.start({...request,assets:[{...request.assets[0],source:'old'}]})).toThrow();
      expect(edit).not.toHaveBeenCalled();
      expect(designs.start(request).assets[0].pending).toEqual(['paper','fantasy']);
      designs.start(request);
      await designs.idle();
      expect(designs.status().assets[0]).toMatchObject({ready:['fantasy'],pending:[],failed:['paper']});
      expect(edit).toHaveBeenCalledTimes(2);
      expect(edit.mock.calls[0][0].prompt).toContain('Corners of each glass pane');
      designs.start({...request,styles:['fantasy']});
      await designs.idle();
      provider.available=false;
      expect(await sharp(await roomDesign(store,asset,'fantasy',false)).metadata()).toMatchObject({width:scene.width,height:scene.height});
      expect(await sharp(await roomDesign(store,asset,'fantasy',true)).metadata()).toMatchObject({width:384});
      await expect(roomDesign(store,asset,'paper',true)).rejects.toMatchObject({status:404});
      expect(edit).toHaveBeenCalledTimes(2);
      const check={scene,bindings,passes,design:'fantasy'};
      const {candidate}=await main.transition(roomId,signal,'check',check);
      await expect(main.transition(roomId,signal,'activate',{...check,design:'paper',candidate})).rejects.toThrow();
      expect(readScene(store,asset,roomId)).toBeNull();
      await activate(main,scene,'fantasy');
      const loaded=await reopened.open(roomId,signal);
      expect(loaded.scene).toEqual(scene);
      expect(loaded.bindings).toEqual(bindings);
      const correction=structuredClone(loaded.scene),point=correction.lights[0];
      place(correction,point,{x:point.x+.002,y:point.y});
      point.glow!.splice(0,3,.045,.012,-.08);
      const fixed=await reopened.render(correction,loaded.scene,signal,()=>{});
      expect(fixed.lights[0].x).toBe(point.x);
      expect(fixed.lights[0].glow?.slice(0,3)).toEqual([.045,.012,-.08]);
      expect(fixed.lights[0].anchor?.target).toBeTruthy();
      expect(fixed.lights[1]).toEqual(scene.lights[1]);
      await activate(reopened,fixed);
      expect(readScene(store,asset,roomId)).toMatchObject({scene:fixed,bindings,design:'fantasy'});
      const latest=new LocalPreview(asset);
      await latest.open(roomId,signal);
      await latest.transition(roomId,signal,'restore');
      expect(readScene(store,asset,roomId)).toMatchObject({scene,bindings,design:'fantasy'});
      latest.files.release();
      const light=marker('table',point.x,point.y);
      const mark={id:light.id,x:light.x,y:light.y,radius:light.radius};
      const diffuse=await run({version:2,light:{...mark,opening:[.02,.028,0],direction:null}});
      expect(diffuse.scene.lights[0].anchor.target).toBeNull();
      expect(diffuse.scene.windows).toEqual([draft.windows[0]]);
      for(const body of [{version:2,light:{...mark,pass:'x'}},{version:2,light:{...mark,opening:[1,.025,0]}},
        {version:2,light:mark,edits:[{id:'local-wall'}]},{version:2,light:{...mark,x:-1}}]) {
        await expect(run(body)).rejects.toMatchObject({code:'INVALID_SCENE'});
      }
      await expect(run({version:2,light:mark,sourceSha256:'0'.repeat(64)})).rejects.toMatchObject({code:'IMAGE_CHANGED'});
      const legacy=await run({light:mark});
      expect(legacy.scene.version).toBe(1);
      expect(legacy.anchor).toBeTruthy();
      await saveScene(store,asset,'legacy',{scene:legacy.scene,bindings:{table:bindings.table},passes:legacy.passes},aborted);
      const upgraded=await run({version:2,roomId:'legacy',light:mark});
      expect(upgraded.scene.version).toBe(2);
      expect(upgraded.scene.lights[0].id).toBe(mark.id);
      expect(upgraded.scene.lights[0].anchor).toBeTruthy();
      expect(readScene(store,asset,'legacy').scene).toEqual(legacy.scene);
    } finally {
      main.files.release();reopened.files.release();vi.unstubAllGlobals();
      rmSync(root,{recursive:true,force:true});
    }
  },60_000);
});
