// SPDX-License-Identifier: AGPL-3.0-only
import {describe,it,expect,vi} from 'vitest';
import {haToCover} from '../../adapter/ha-entities.ts';
import {FakeBackend} from '../../adapter/fake-backend.ts';
import {mergeGroupValues} from '../../adapter/runtime.svelte.ts';
import {rectangle} from '../object-shapes.ts';
import {color,daylight,hem,initialFrame,invert,transmission,validScene,type Scene} from './model.ts';
import {overlaps,project,savedBindings,suggest} from './link.ts';
import {analyze,bake} from './client.ts';

const digest='a'.repeat(64);
const scene:Scene={
  version:1,master:digest,source:'local',width:1600,height:900,surfaces:[],
  windows:['left','middle','right'].map((id,i)=>{
    const frame=rectangle({x:.25*i,y:.1},{x:.25*i+.2,y:.6});
    return {id,frame,visible:[frame],holes:[]};
  }),
  lights:['globe','read','table'].map((id,i)=>({x:.3*i,y:.3,id,pass:digest,radius:.02,gain:2,kelvin:3000,direction:null})),
};
const measured=(pct:number)=>haToCover({state:'open',attributes:{current_position:pct,supported_features:15}});

describe('V01–V04 · shade geometry and independent light',()=>{
  it('inverts exactly once, including zero and unknown values',()=>{
    const initial=initialFrame(scene,true);
    expect(scene.windows.map(w=>invert(initial.shades[w.id].closed))).toEqual([20,0,65]);
    for(let i=0;i<=100;i++)expect(invert(invert(i))).toBe(i);
    for(const v of [undefined,null,NaN,Infinity,-1,101,'',false])expect(invert(v)).toBeNull();
    expect(daylight(scene,initial)).toBeCloseTo(1-(.8*.98+.61+.35*.98)/3);
  });
  it('weights the complete frame including unshaded glass',()=>{
    expect(transmission([])).toBe(1);
    expect(transmission([{type:'roll',area:3,closed:100},{type:'none',area:1,closed:0}])).toBeCloseTo(.265);
    const t=(type:'roll'|'screen',closed:number)=>transmission([{area:1,type,closed}]);
    expect(t('roll',0)).toEqual(1);
    expect(t('roll',100)).toBeCloseTo(.02);
    expect(t('screen',100)).toBeCloseTo(.39);
    for(let i=1;i<=100;i++){
      expect(t('roll',i)).toBeLessThan(t('roll',i-1));
      expect(t('roll',i)).toBeLessThan(t('screen',i));
    }
  });
  it('interpolates both edges independently of the visible crop',()=>{
    const points=[{x:.1,y:0},{x:.3,y:.1},{x:.42,y:.8},{x:.2,y:.6}];
    for(const p of [0,1,35,50,80,99,100]){
      const [a,b]=hem(points,p);
      expect(a.x).toBeCloseTo(.1+.1*p/100);
      expect(a.y).toBeCloseTo(.6*p/100);
      expect(b.y).toBeCloseTo(.1+.7*p/100);
    }
  });
  it('keeps eight independent combinations in daylight and darkness',()=>{
    const bindings=Object.fromEntries(scene.lights.map(l=>[l.id,{entityId:'light.'+l.id}]));
    for(const day of [0,100])for(let n=0;n<8;n++){
      const frame=project(scene,bindings,id=>({on:!!(n&(1<<scene.lights.findIndex(l=>id==='light.'+l.id))),brightness:60}),day,'clear',0);
      expect(frame.day.level).toBe(day);
      expect(scene.lights.map(l=>frame.lights[l.id].level)).toEqual([n&1?60:0,n&2?60:0,n&4?60:0]);
      const old=color(frame.lights.read);
      frame.shades.middle={type:'roll',closed:100};
      frame.lights.globe.kelvin=6200;
      expect(color(frame.lights.read)).toEqual(old);
    }
  });
});

describe('V07–V09 · read-only HA projection',()=>{
  it('maps one cover twice, preserves switch-only feedback and excludes overlapping groups',()=>{
    const devices=[
      {id:'cover.a',name:'A',aliases:['Links'],cover:true,members:[]},
      {id:'group.b',name:'B',aliases:[],cover:true,members:['cover.a','cover.b']},
    ];
    expect(suggest(devices,'Links',true)).toBe('cover.a');
    const binding={entityId:'cover.a',type:'screen' as const};
    const bindings={left:binding,right:binding,read:{entityId:'switch.lamp'}};
    expect([...overlaps({...bindings,middle:{entityId:'group.b'}},devices)]).toEqual(['group.b']);
    const frame=project(scene,bindings,id=>id==='cover.a'?measured(65):{on:true},50,'snow',60);
    expect(frame.shades.left.closed).toBe(35);
    expect(frame.shades.right).toEqual(frame.shades.left);
    expect(frame.lights.read.level).toBe(100);
    expect(frame.shades.middle.closed).toBeNull();
    expect(mergeGroupValues([measured(20),measured(65)])).toMatchObject({measuredPosition:null});
  });
  it('never promotes an assumed position to a measurement or capability',()=>{
    for(const state of ['open','closed','closing','opening','unknown','unavailable']) {
      const v=haToCover({state,attributes:{supported_features:3}});
      expect(v).toMatchObject({measuredPosition:null,supportsStop:false,supportsPosition:false});
      expect(project(scene,{left:{entityId:'cover.a',type:'roll'}},()=>v,100,'clear',1).shades.left.closed).toBeNull();
    }
    const feedback=haToCover({state:'open',attributes:{current_position:0,supported_features:3}});
    expect(feedback).toMatchObject({measuredPosition:0,supportsPosition:false,supportsStop:false});
    expect(haToCover({state:'unavailable',attributes:{current_position:10,supported_features:15}})).toMatchObject({measuredPosition:null,available:false,supportsOpen:false});
  });
  it('delayed and contradictory reports come from the fake backend only',()=>{
    vi.useFakeTimers();
    try {
      const backend=new FakeBackend(new Map([['cover.a',measured(60)]]),75);
      const spy=vi.fn();backend.subscribe(spy);
      backend.force('cover.a','contradict');
      backend.callService('cover','set_cover_position','cover.a',{position:80});
      expect(spy).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(75);
      expect(spy).toHaveBeenLastCalledWith('cover.a',expect.objectContaining({measuredPosition:55}));
      backend.force('cover.a','drop');
      backend.callService('cover','stop_cover','cover.a',{});
      backend.goOffline();
      backend.callService('cover','close_cover','cover.a',{});
      vi.advanceTimersByTime(100);
      expect(spy).toHaveBeenCalledTimes(2);
    } finally {vi.useRealTimers();}
  });
});

describe('V10–V12 · set integrity',()=>{
  it('handles zero/one/many panes and rejects malformed geometry, IDs, version and pass references',()=>{
    for(const count of [0,1,3]) expect(validScene({...scene,windows:scene.windows.slice(0,count)})).toBe(true);
    for(const input of [null,{}, {...scene,version:2},{...scene,width:0},{...scene,lights:[scene.lights[0],scene.lights[0]]},
      {...scene,windows:[{...scene.windows[0],visible:[[{x:0,y:0},{x:0,y:0},{x:1,y:1}]]}]},
      {...scene,lights:[{...scene.lights[0],pass:'https://remote'}]}])expect(validScene(input)).toBe(false);
  });
  it('binds by stable ID only and drops transient values and unrelated entries',()=>{
    const binding={entityId:'cover.a',type:'roll' as const,closed:74};
    const stored=savedBindings({...scene,windows:[...scene.windows].reverse()},{left:binding,other:binding});
    expect(stored.left).toEqual({entityId:'cover.a',type:'roll'});
    expect(stored.right.entityId).toBe('');
    expect(stored).not.toHaveProperty('other');
    expect(savedBindings(scene,{left:{entityId:'valve.a'}}).left.entityId).toBe('');
  });
  it('does not replace any active pass on worker failure',async()=>{
    const request=vi.fn().mockResolvedValueOnce(Response.json({pass:'c'.repeat(64)})).mockRejectedValueOnce(new DOMException('abort','AbortError'));
    vi.stubGlobal('fetch',request);
    try {
      await expect(bake(scene,new AbortController().signal,()=>{})).rejects.toThrow();
      expect(scene.lights.map(l=>l.pass)).toEqual([digest,digest,digest]);
      expect(request).toHaveBeenCalledTimes(2);
    } finally {vi.unstubAllGlobals();}
  });
  it('retains foreground occlusion on refined and imported glass',async()=>{
    const points=rectangle({x:.04,y:.28},{x:.17,y:.42});
    const payload={scene:{...scene,surfaces:[{kind:'foreground',points}]}};
    vi.stubGlobal('fetch',async()=>Response.json(payload));
    try {
      const {signal}=new AbortController();
      const refined=await analyze(new Blob(),signal);
      expect(refined.scene.windows.map(w=>w.holes)).toEqual([[points],[],[]]);
      const imported=await analyze(new Blob(),signal,[{kind:'window',points:scene.windows[0].frame}]);
      expect(imported.scene.windows[0].holes).toEqual([points]);
    } finally {vi.unstubAllGlobals();}
  });
  it('bakes only the moved lamp unless the geometry changed',async()=>{
    const request=vi.fn(async()=>Response.json({pass:'c'.repeat(64)}));
    vi.stubGlobal('fetch',request);
    try {
      const draft=structuredClone(scene);
      draft.lights[1].x+=.04;
      const next=await bake(draft,new AbortController().signal,()=>{},scene);
      expect(request).toHaveBeenCalledTimes(1);
      expect(next.lights.map(l=>l.pass)).toEqual([digest,'c'.repeat(64),digest]);
      draft.windows.pop();
      await bake(draft,new AbortController().signal,()=>{},next);
      expect(request).toHaveBeenCalledTimes(4);
    } finally {vi.unstubAllGlobals();}
  });
});

describe('Weather on live room pictures',()=>{
  it('keeps precipitation on a windowless scene only for the selected room',async()=>{
    const {liveFrame}=await import('./state.svelte.ts');
    const {roomDisplay,parseRoomDisplayConfig}=await import('../../state/room-display-config.svelte.ts');
    const {settingsValues}=await import('../../state/settings.svelte.ts');
    const {outdoor,sceneWeather}=await import('../../state/weather.svelte.ts');
    const previous=roomDisplay.config, enabled=settingsValues.ambientWeather;
    const {condition,windSpeed}=outdoor, storm=sceneWeather.storm;
    vi.stubGlobal('location',{search:''});
    try {
      const outside={...scene,windows:[],lights:[]};
      const read=(room='garden')=>liveFrame(room,outside,{}).wholeImagePrecipitation;
      roomDisplay.config=parseRoomDisplayConfig(JSON.stringify({version:1,rooms:{garden:{weatherWholeImage:true}}}));
      settingsValues.ambientWeather=true;
      outdoor.condition='rainy';
      expect(read()).toBe(true);
      expect(read('kitchen')).toBe(false);
      sceneWeather.storm=true;
      expect(read()).toBe(true);
      outdoor.condition='snowy';
      expect(read()).toBe(true);
      settingsValues.ambientWeather=false;
      expect(read()).toBe(false);
      settingsValues.ambientWeather=true;
      outdoor.condition='sunny';
      expect(read()).toBe(false);
      outdoor.windSpeed=32;
      expect(read()).toBe(false);
    } finally {
      roomDisplay.config=previous;
      settingsValues.ambientWeather=enabled;
      Object.assign(outdoor,{condition,windSpeed});
      sceneWeather.storm=storm;
      vi.unstubAllGlobals();
    }
  });
});
