// SPDX-License-Identifier: AGPL-3.0-only
import { color, daylight, indirect, validScene, type Frame, type Scene } from './model.ts';
import type { Point } from '../object-shapes.ts';

import { imageData } from './assets.ts';
export { assetURL } from './assets.ts';

export async function decode(id:string,signal:AbortSignal) {
  return createImageBitmap(new Blob([await imageData(id,signal)]));
}

function clipGlass(c:CanvasRenderingContext2D, scene:Scene, width:number, height:number) {
  function path(poly:Point[]) {
    const p=new Path2D();
    poly.forEach(({x,y},i)=>p[i?'lineTo':'moveTo'](x*width,y*height));
    p.closePath();
    return p;
  }
  for(const w of scene.windows) {
    c.save();
    c.clip(path(w.frame));
    for (const poly of w.visible) c.fill(path(poly));
    c.restore();
    // Keep the outside exposure inside the pane. Otherwise two separately
    // antialiased edges leave a bright fringe on closed shutters.
    c.save();
    c.globalCompositeOperation='destination-out';
    c.lineWidth=Math.max(2,width/350);
    for(const rim of [w.frame,...w.visible,...w.holes])c.stroke(path(rim));
    for (const hole of w.holes) c.fill(path(hole));
    c.restore();
  }
}

const linear=Float32Array.from({length:256},(_,i)=>(i/255)**2.2);
const tone=Uint8ClampedArray.from({length:32768},(_,i)=>{
  const x=i/4096,high=Math.max(0,x-.8);
  return 255*(Math.min(.8,x)+high/(1+5*high))**(1/2.2);
});
// Factor axis-aligned Gaussians into one exponential per column and row.
function weights(size:number,center:number,radius:number) {
  const values=new Float64Array(size);
  for(let i=0;i<size;i++)values[i]=Math.exp(-((((i+.5)/size-center)/radius)**2));
  return values;
}

// Drop the backing stores of private pixel buffers immediately on room changes.
// Waiting for a GC cycle kept two full scenes resident on a warm reload.
function releasePixels(...views:ArrayBufferView[]) {
  for(const view of views) {
    const buffer=view.buffer;
    if(buffer.byteLength && 'transfer' in buffer && typeof buffer.transfer==='function')buffer.transfer(0);
  }
}

// One tile with several lamps could block the tablet for over 100 ms.
// Only the initial calculation yields. Live light changes stay synchronous.
async function yieldToInput(signal:AbortSignal) {
  await (globalThis.scheduler?.yield?.() ?? new Promise(resolve=>setTimeout(resolve,0)));
  signal.throwIfAborted();
}

async function preparePixels(count:number, signal:AbortSignal, fill:(start:number,end:number)=>void) {
  const slice=8192;
  const sliceMs=1000/120/2; // Leave half a 120 Hz frame for input and compositing.
  let start=performance.now();
  for(let i=0;i<count;i+=slice) {
    fill(i,Math.min(count,i+slice));
    if(performance.now()-start>=sliceMs) {
      await yieldToInput(signal);
      start=performance.now();
    }
  }
}

// On two cores the software GPU blocked the UI both when reading the blurred
// maps back and when linking the room shader. Keep both steps on the CPU.
const cpuOnly = navigator.hardwareConcurrency <= 2;

// Keep a small sample of the actual light passes before the glass mask
// removes them. The room-facing side of a shutter receives this light.
function windowLight(scene:Scene,w:number,h:number,day:Float32Array,ambient:number[]) {
  const scale=Math.min(1,160/Math.max(w,h));
  const width=Math.round(w*scale),height=Math.round(h*scale);
  const index=(i:number)=>Math.floor((i%width+.5)*w/width)+Math.floor((Math.floor(i/width)+.5)*h/height)*w;
  const sun=Float32Array.from({length:width*height},(_,i)=>day[index(i)]);
  const lamps:Float32Array[]=[];
  return {
    sample(k:number,pass:Uint8ClampedArray) {
      const l=scene.lights[k],g=l.glow;
      lamps.push(Float32Array.from({length:sun.length},(_,i)=>{
        const reflected=linear[pass[4*index(i)]]*l.gain;
        if(!g)return reflected;
        const x=((i%width+.5)/width-l.x)/g[4],y=((Math.floor(i/width)+.5)/height-l.y)/g[5];
        return reflected+g[6]*Math.exp(-x*x-y*y);
      }));
    },
    field:{width,height,sun,lamps,ambient},
  };
}

export type WindowLight=ReturnType<typeof windowLight>['field'];

export function shadeExposure(field:WindowLight,colors:number[][],transmission:number,image:ImageData) {
  const {sun,lamps,ambient}=field;
  for(let i=0;i<sun.length;i++) {
    for(let j=0;j<3;j++) {
      let value=ambient[j]+colors[0][j]*sun[i]*transmission;
      for(let k=0;k<lamps.length;k++)value+=colors[k+1][j]*lamps[k][i];
      image.data[4*i+j]=tone[Math.min(32767,4096*value|0)];
    }
    image.data[4*i+3]=255;
  }
}

// Prepare linear coefficients once. Both paths use the same maps and exposure.
// Base alpha is the exterior mask. RG per lamp is reflected + emitted light.
async function prepare(scene:Scene, images:ImageBitmap[], w:number,h:number,signal:AbortSignal,tile:boolean) {
  const tmp=document.createElement('canvas');
  // Read a tile's mask, master and blurred passes in one GPU round trip.
  // For a full room retain just one image's worth of scratch space.
  tmp.width=w; tmp.height=tile?h*(images.length+1):h;
  const ctx=tmp.getContext('2d',{willReadFrequently:cpuOnly})!;
  const n=w*h;
  function drawPass(image:ImageBitmap,y:number) {
    ctx.save();
    ctx.beginPath();ctx.rect(0,y,w,h);ctx.clip();
    ctx.filter='blur('+Math.min(5,5*Math.max(w,h)/1024)+'px)';
    ctx.drawImage(image,0,y,w,h);
    ctx.restore();
  }
  clipGlass(ctx,scene,w,h);
  if(tile) {
    ctx.drawImage(images[0],0,h,w,h);
    for(let i=1;i<images.length;i++)drawPass(images[i],(i+1)*h);
  }
  const raw=ctx.getImageData(0,0,w,tmp.height).data;
  const mask=raw.subarray(0,4*n);
  async function read(index:number) {
    await yieldToInput(signal);
    if(tile)return raw.subarray((index+1)*4*n,(index+2)*4*n);
    ctx.clearRect(0,0,w,h);
    if(index===0)ctx.drawImage(images[0],0,0,w,h);
    else drawPass(images[index],0);
    const data=ctx.getImageData(0,0,w,h).data;
    await yieldToInput(signal);
    return data;
  }
  const pixels=await read(0);
  const base=new Float32Array(4*n), sun=new Float32Array(n);
  const folk=scene.source==='folk';
  const panes=scene.windows.flatMap(p=>p.frame);
  const center=(key:'x'|'y')=>panes.reduce((sum,p)=>sum+p[key],0)/panes.length;
  const sunX=panes.length?weights(w,center('x'),.35):null;
  const sunY=panes.length?weights(h,center('y'),.5):null;
  await preparePixels(n,signal,(start,end)=>{
    for(let i=start;i<end;i++) {
      for(let j=0;j<3;j++) base[4*i+j]=linear[pixels[4*i+j]];
      base[4*i+3]=mask[4*i+3]/255;
      sun[i]=sunX&&sunY ? .85+.20*sunX[i%w]*sunY[Math.floor(i/w)] : 1;
    }
  });
  if(!tile)releasePixels(raw,pixels);
  const ambient=folk?[.034,.054,.115]:[.021,.036,.083];
  const windows=scene.windows.length?windowLight(scene,w,h,sun,ambient):undefined;
  const beams:Float32Array[]=[];
  // The hard rim of a metal shade needs the same resolution as the ink.
  // Keep the soft halo and reflected light in the smaller lighting maps.
  const openings=scene.lights.map(l=>l.glow && !indirect(l) && (l.anchor || scene.source==='hauser')
    ? {x:l.x,y:l.y,glow:l.glow,spot:!!l.anchor?.target} : null);
  for(const [k,l] of scene.lights.entries()) {
    const pass=await read(k+1), map=new Float32Array(2*n);
    windows?.sample(k,pass);
    if(indirect(l)) {
      await preparePixels(n,signal,(start,end)=>{
        for(let i=start;i<end;i++)map[2*i]=linear[pass[4*i]]*l.gain*(1-base[4*i+3]);
      });
      if(!tile)releasePixels(pass);
      beams.push(map);continue;
    }
    const radius=Math.min(.025,l.radius*.65);
    const [a,b,slope,bright,c,d,spill]=l.glow ?? [radius,radius*w/h*.65,0,1.55,radius*3,radius*3*w/h,.14];
    const spot=openings[k]?.spot;
    const coreX=spot?null:weights(w,l.x,a), haloX=weights(w,l.x,c);
    const coreY=spot||slope?null:weights(h,l.y,b), haloY=spot||!slope?weights(h,l.y,d):null;
    await preparePixels(n,signal,(start,end)=>{
      for(let i=start;i<end;i++) {
        const x=i%w, y=Math.floor(i/w);
        const dy=slope&&!spot ? (y+.5)/h-l.y-slope*((x+.5)/w-l.x) : 0;
        const core=coreX?coreX[x]*(coreY?coreY[y]:Math.exp(-((dy/b)**2))):0;
        const halo=haloX[x]*(haloY?haloY[y]:Math.exp(-((dy/d)**2)));
        map[2*i]=(linear[pass[4*i]]*l.gain+spill*halo)*(1-base[4*i+3]);
        map[2*i+1]=bright*core+(spot ? .065 : .15)*halo**2;
      }
    });
    if(!tile)releasePixels(pass);
    beams.push(map);
  }
  if(tile)releasePixels(raw);
  tmp.width=0;
  return {base,sun,beams,openings,w,h,ambient,field:windows?.field};
}

type Maps=Awaited<ReturnType<typeof prepare>>;
type Painter={draw:(transmission:number,colors:number[][])=>void; dispose:()=>void};

// The server revision covers room, scene, maps and bindings. Light levels
// and daylight are checked again when a tile becomes visible.
type Surface={canvas:HTMLCanvasElement; painter:Painter; field?:WindowLight; last:string};
export type TileKey={room:string;revision:string};
export const tileSize=384;
// Keep only the current tile per room, even after activation and restore.
const tiles=new Map<string,Surface & {revision:string;bytes:number}>();
const tileBudget=32*1024*1024;
const mounted=new WeakMap<HTMLCanvasElement,{revision:string;bytes:number}>();

// An intact grid can keep its compositor layer, within the same CPU budget
// as detached tiles. A missing or replaced tile invalidates that shortcut.
export function canKeepTiles(canvases:NodeListOf<HTMLCanvasElement>,revisions:(string|undefined)[]) {
  if(!canvases.length || canvases.length!==revisions.length)return false;
  let bytes=0;
  for(const tile of tiles.values())bytes+=tile.bytes;
  for(let i=0;i<canvases.length;i++) {
    const tile=mounted.get(canvases[i]);
    if(!tile || tile.revision!==revisions[i])return false;
    bytes+=tile.bytes;
  }
  return bytes<=tileBudget;
}

function tileBytes(canvas:HTMLCanvasElement,scene:Scene) {
  // Four base floats, sunlight, two floats per beam and two RGBA buffers.
  const scale=Math.min(1,160/Math.max(canvas.width,canvas.height));
  const samples=scene.windows.length ? Math.round(canvas.width*scale)*Math.round(canvas.height*scale) : 0;
  return canvas.width*canvas.height*(4*(5+2*scene.lights.length)+8)+samples*4*(1+scene.lights.length);
}
function parkTile({room,revision}:TileKey, surface:Surface, scene:Scene) {
  const {canvas,painter}=surface;
  mounted.delete(canvas);
  if(tiles.has(room)||!surface.last) {painter.dispose();return;}
  const bytes=tileBytes(canvas,scene);
  tiles.set(room,{...surface,revision,bytes});
  let used=0;
  for(const tile of tiles.values())used+=tile.bytes;
  for(const [id,tile] of tiles) {
    if(used<=tileBudget)break;
    tiles.delete(id);
    tile.painter.dispose();
    used-=tile.bytes;
  }
}

function cpu(canvas:HTMLCanvasElement,{base,sun,beams,openings,w,h,ambient}:Maps):Painter {
  // Same aperture profile as the fragment shader, evaluated once per lamp.
  openings.forEach((opening,k)=>{
    if(!opening)return;
    const {spot,glow:[a,b,slope,bright]}=opening;
    const reach=Math.sqrt(spot?1.12:2);
    for(let x=Math.max(0,Math.floor((opening.x-a*reach)*w));x<Math.min(w,(opening.x+a*reach)*w);x++) {
      const dx=(x+.5)/w-opening.x,cy=opening.y+slope*dx;
      for(let y=Math.max(0,Math.floor((cy-b*reach)*h));y<Math.min(h,(cy+b*reach)*h);y++) {
        const q=(dx/a)**2+(((y+.5)/h-cy)/b)**2;
        // Remove baked-in emission in linear colour before adding any lamp.
        // Feather over the rim for a shade, more broadly for a diffuse bulb.
        const dim=Math.min(1,spot?(1.12-q)/.12:2-q);
        if(dim<=0)continue;
        const p=4*(y*w+x);
        const lum=base[p]*.3+base[p+1]*.6+base[p+2]*.1;
        const grey=lum/(1+8*lum);
        for(let j=0;j<3;j++)base[p+j]+=dim*(grey-base[p+j]);
        if(spot && q<1)beams[k][2*(y*w+x)+1]+=bright*Math.min(1,10*(1-q))*(.42+.58*Math.exp(-2*q));
      }
    }
  });
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true})!;
  const image=c.createImageData(canvas.width,canvas.height);
  image.data.fill(255);
  const release=()=>releasePixels(base,sun,...beams,image.data);
  const hide=(event:PageTransitionEvent)=>{if(!event.persisted)release();};
  window.addEventListener('pagehide',hide);
  return {
    draw(t,colors) {
      const out=image.data, daylight=colors[0];
      const active=beams.flatMap((beam,k)=>colors[k+1].some(Boolean) ? [{beam,power:colors[k+1]}] : []);
      for(let i=0;i<sun.length;i++) {
        const p=4*i, day=sun[i]*(t+(1-t)*base[p+3]);
        const r=base[p], g=base[p+1], b=base[p+2];
        let red=r*(ambient[0]+day*daylight[0]);
        let green=g*(ambient[1]+day*daylight[1]);
        let blue=b*(ambient[2]+day*daylight[2]);
        for(let k=0;k<active.length;k++) {
          const {beam,power}=active[k];
          const reflected=beam[2*i], emitted=beam[2*i+1];
          red+=power[0]*(r*reflected+emitted);
          green+=power[1]*(g*reflected+emitted);
          blue+=power[2]*(b*reflected+emitted);
        }
        out[p]=tone[Math.min(32767,4096*red|0)];
        out[p+1]=tone[Math.min(32767,4096*green|0)];
        out[p+2]=tone[Math.min(32767,4096*blue|0)];
      }
      c.putImageData(image,0,0);
    },
    dispose() {
      window.removeEventListener('pagehide',hide);
      release();
      canvas.width=0;
    },
  };
}

async function gpu(gl:WebGL2RenderingContext,{base,sun,beams,openings,w,h,ambient}:Maps,master:ImageBitmap,signal:AbortSignal):Promise<Painter> {
  const program=gl.createProgram()!;
  const textures: WebGLTexture[]=[];
  function shader(type:number,src:string) {
    const shader=gl.createShader(type)!;
    gl.shaderSource(shader,'#version 300 es\n'+src);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  shader(gl.VERTEX_SHADER,`
    void main() {
      vec2 p=vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position=vec4(p*2.-1.,0.,1.);
    }`);
  shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    uniform highp sampler2D surface, sky;
    uniform vec2 outputSize;
    uniform vec4 aperture[${beams.length||1}];
    uniform vec2 profile[${beams.length||1}];
    float emission(vec2 uv,vec4 shape,vec2 light,bool spot,inout vec3 b) {
      vec2 d=uv-shape.xy;
      d.y-=light.x*d.x;
      d/=shape.zw;
      float q=dot(d,d);
      float dim=clamp(spot?(1.12-q)/.12:2.-q,0.,1.);
      float lum=dot(b,vec3(.3,.6,.1));
      b=mix(b,vec3(lum/(1.+8.*lum)),dim);
      return !spot||q>=1.?0.:light.y*min(1.,10.*(1.-q))*(.42+.58*exp(-2.*q));
    }
    uniform vec3 power[${beams.length+1}];
    uniform float t;
    ${beams.map((_,k)=>'uniform highp sampler2D beam'+k+';').join('\n')}
    out vec4 result;
    void main() {
      vec2 uv=gl_FragCoord.xy/outputSize;
      uv.y=1.-uv.y;
      vec3 b=pow(texture(surface,uv).rgb,vec3(2.2));
      ${openings.map((o,k)=>o?`float core${k}=emission(uv,aperture[${k}],profile[${k}],${o.spot},b);`:'').join('\n')}
      vec2 sunlight=texture(sky,uv).rg;
      vec3 x=b*(vec3(${ambient.join(',')})+power[0]*sunlight.r*mix(t,1.,sunlight.g));
      vec2 coeff;
      ${beams.map((_,k)=>`coeff=texture(beam${k},uv).rg;
        ${openings[k]?.spot?`coeff.g+=core${k};`:''}
        x+=power[${k+1}]*(b*coeff.r+coeff.g);`).join('\n')}
      vec3 high=max(x-.8,0.);
      result=vec4(pow(min(x,vec3(.8))+high/(1.+5.*high),vec3(1./2.2)),1.);
    }`);
  gl.linkProgram(program);
  // Link status covers both shaders. Let the GPU compile before waiting on it.
  await yieldToInput(signal);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('program');
  gl.useProgram(program);
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  gl.uniform2f(gl.getUniformLocation(program,'outputSize'),gl.drawingBufferWidth,gl.drawingBufferHeight);
  openings.forEach((spot,k)=>{
    if(!spot)return;
    const [a,b,slope,bright]=spot.glow;
    gl.uniform4f(gl.getUniformLocation(program,'aperture['+k+']'),spot.x,spot.y,a,b);
    gl.uniform2f(gl.getUniformLocation(program,'profile['+k+']'),slope,bright);
  });
  function texture(data:Float32Array|ImageBitmap,name:string,format:number,internal:number) {
    const index=textures.length;
    gl.activeTexture(gl.TEXTURE0+index);
    const tex=gl.createTexture()!;
    textures.push(tex);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    if(data instanceof Float32Array)gl.texImage2D(gl.TEXTURE_2D,0,internal,w,h,0,format,gl.FLOAT,data);
    else gl.texImage2D(gl.TEXTURE_2D,0,internal,format,gl.UNSIGNED_BYTE,data);
    gl.uniform1i(gl.getUniformLocation(program,name),index);
  }
  await yieldToInput(signal);
  texture(master,'surface',gl.RGBA,gl.RGBA8);
  await yieldToInput(signal);
  const sky=new Float32Array(2*w*h);
  for(let i=0;i<sun.length;i++){sky[2*i]=sun[i];sky[2*i+1]=base[4*i+3];}
  texture(sky,'sky',gl.RG,gl.RG16F);
  releasePixels(sky);
  for(const [k,beam] of beams.entries()) {
    await yieldToInput(signal);
    texture(beam,'beam'+k,gl.RG,gl.RG16F);
  }
  await yieldToInput(signal);
  if(gl.getError()!==gl.NO_ERROR)throw Error('texture');
  releasePixels(base,sun,...beams);
  const power=gl.getUniformLocation(program,'power[0]'), trans=gl.getUniformLocation(program,'t');
  return {
    draw(t,colors) {
      gl.uniform3fv(power,colors.flat());
      gl.uniform1f(trans,t);
      gl.drawArrays(gl.TRIANGLES,0,3);
      if(gl.getError()!==gl.NO_ERROR || gl.isContextLost()) throw Error('WebGL');
    },
    dispose() {
      textures.forEach(tex=>gl.deleteTexture(tex));
      gl.deleteProgram(program);
      // WebView can report JS idle while Android is still drawing the grid.
      // Leave the empty context until the end of the existing grace period
      // so its synchronous teardown doesn't compete with that frame.
      const context=gl.getExtension('WEBGL_lose_context');
      if(context)setTimeout(()=>context.loseContext(),250);
    },
  };
}

async function prepareSurface(scene:Scene, signal:AbortSignal, tile:boolean):Promise<Surface> {
  // Check geometry once when preparing a version, not on each scroll or return.
  if(!validScene(scene))throw Error('invalid scene');
  const images:ImageBitmap[]=[];
  let gl:WebGL2RenderingContext|null=null;
  try {
    for(const id of [scene.master,...scene.lights.map(l=>l.pass)]) {
      const img=await decode(id,signal);
      images.push(img);
      signal.throwIfAborted();
      if(images.length===1 ? (img.width!==scene.width||img.height!==scene.height)
        : Math.abs(img.width/img.height-scene.width/scene.height)>.02) throw Error('shape');
    }
    let canvas=document.createElement('canvas');
    if(!tile && !cpuOnly && new URLSearchParams(location.search).get('renderer')!=='cpu')
      gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false});
    const scale=Math.min(1,(tile?tileSize:gl?1536:1024)/Math.max(scene.width,scene.height),
      Math.sqrt(5000000/((3+scene.lights.length)*scene.width*scene.height)));
    const width=Math.round(scene.width*scale),height=Math.round(scene.height*scale);
    const output=gl?Math.min(1,2048/Math.max(scene.width,scene.height)):scale;
    canvas.width=Math.round(scene.width*output);canvas.height=Math.round(scene.height*output);
    if(gl)await yieldToInput(signal);
    const maps=await prepare(scene,images,width,height,signal,tile);
    await yieldToInput(signal);
    let painter:Painter;
    if(gl) {
      try { painter=await gpu(gl,maps,images[0],signal); }
      catch {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        gl=null;
        signal.throwIfAborted();
        canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
        painter=cpu(canvas,maps);
      }
    } else painter=cpu(canvas,maps);
    canvas.dataset.renderer=gl?.canvas===canvas?'webgl2':'cpu';
    return {canvas,painter,field:maps.field,last:''};
  } catch(error) {
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    throw error;
  } finally {images.forEach(img=>img.close());}
}

export async function loadRenderer(host:HTMLElement, scene:Scene, signal:AbortSignal, onloss:()=>void, tile?:TileKey) {
  let saved=tile && tiles.get(tile.room);
  if(tile && saved) {
    tiles.delete(tile.room);
    if(saved.revision!==tile.revision) {
      saved.painter.dispose();
      saved=undefined;
    }
  }
  const surface=saved??await prepareSurface(scene,signal,!!tile);
  const {canvas,painter}=surface;
  if(signal.aborted){painter.dispose();signal.throwIfAborted();}
  if(tile)mounted.set(canvas,{revision:tile.revision,bytes:tileBytes(canvas,scene)});
  else canvas.addEventListener('webglcontextlost',onloss,{signal});
  host.replaceChildren(canvas);
  return {
    field:surface.field,
    draw(frame:Frame) {
      const colors=[color(frame.day,true),...scene.lights.map(l=>color(frame.lights[l.id]))];
      const t=daylight(scene,frame);
      const key=colors.join()+','+t;
      if(surface.last!==key) { painter.draw(t,colors); surface.last=key; }
    },
    dispose(){
      canvas.remove();
      if(tile)parkTile(tile,surface,scene);
      else painter.dispose();
    },
  };
}
