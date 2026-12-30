// SPDX-License-Identifier: AGPL-3.0-only
import type { ArtStyle } from './art.svelte.ts';
import { lampStamp, stampLight } from './art-light.ts';
import { color, daylight, hem, stripPath, type Frame, type Power, type Scene } from './model.ts';
import { shadeExposure, type WindowLight } from './render.ts';
import { parseDurationMs, tokenEasing, tokenDuration } from '../../motion/index.ts';
import type { Point } from '../object-shapes.ts';

// A single wind field crosses the windows. The blades roll around their stems
// and turn with the travelling gust (the wind.js model in the reference).
function particles(n:number) {
  return Array.from({length:n},()=>({
    x:Math.random(),y:Math.random(),z:Math.random(),phase:Math.random()*Math.PI*2,
    spin:(Math.random()>.5?1:-1)*(3+5*Math.random()),
  }));
}
const leaf=new Path2D('M-1 0 Q-.58 -.77 .31 -.42 Q.82 -.23 1.12 -.35 Q.65 .55 -.12 .43 Q-.6 .38 -1 0Z');

export function glass(canvas:HTMLCanvasElement,scene:Scene,field?:WindowLight,art:ArtStyle='comic') {
  const scale=Math.min(1,1600/Math.max(scene.width,scene.height));
  const w=canvas.width=Math.round(scene.width*scale), h=canvas.height=Math.round(scene.height*scale);
  // A transparent canvas still costs a full compositing pass in the WebView.
  let paint:ReturnType<typeof overlay>|undefined;
  // Retain a copy even when the shutters are fully open. The player releases
  // its source bitmaps immediately after the first frame.
  let foreground:HTMLCanvasElement|undefined,material:HTMLCanvasElement|undefined,lamps:HTMLCanvasElement|undefined;
  function protectFixtures(guard?:ImageBitmap) {
    if(!scene.windows.length)return;
    foreground??=document.createElement('canvas');
    foreground.width=w;foreground.height=h;
    const ctx=foreground.getContext('2d')!;
    if(guard && guard.width>1)ctx.drawImage(guard,0,0,w,h);
    else for(const lamp of scene.lights)if(lamp.anchor?.shade?.length){
      ctx.beginPath();
      for(const pt of lamp.anchor.shade)ctx.lineTo(pt.x*w,pt.y*h);
      ctx.fill();
    }
  }
  protectFixtures();
  // Tracks belong to the displayed room, never the device state. Echoes and
  // changes to other lamps must not restart a switch that is still fading.
  const fades=new Map<number,{start:number;duration:number;power:Power;from:number}>();
  let latest:Frame, revealing=false, revision=0;
  function sample(frame:Frame,now:number) {
    if(!fades.size)return {shown:frame,progress:undefined};
    const shown={...frame,lights:{...frame.lights}},progress=scene.lights.map(()=>1);
    for(const [k,f] of fades){
      const id=scene.lights[k].id, power=frame.lights[id];
      const t=Math.max(0,(now-f.start)/f.duration);
      if(t>=1){fades.delete(k);continue;}
      // Paint the strokes over the full switch interval, independently
      // of the quicker rise in brightness. Preserve colour while cooling.
      const on=power.level>0;
      const light=on?1-(1-t)**4:t*t*(3-2*t);
      const level=f.power.level+(power.level-f.power.level)*light;
      shown.lights[id]={...(on?power:f.power),level};
      progress[k]=f.from+(Number(on)-f.from)*(on?t*(2-t):light);
    }
    return {shown,progress};
  }
  function change(frame:Frame,animate:boolean) {
    if(!latest||!animate){fades.clear();return;}
    const now=performance.now();
    const previous=sample(latest,now);
    let transition:{duration:number;easing:string}|undefined;
    scene.lights.forEach(({id},k)=>{
      const on=frame.lights[id].level>0;
      if(on===(latest.lights[id].level>0))return;
      const duration=on?tokenDuration(canvas,'enter'):parseDurationMs(getComputedStyle(canvas).getPropertyValue('--duration-dusk'));
      if(!duration){fades.delete(k);return;}
      if(!transition||on)transition={duration,easing:tokenEasing(canvas,on?'out':'in-out')};
      const from=fades.has(k)?previous.progress![k]:Number(!on);
      fades.set(k,{start:now,duration,power:previous.shown.lights[id],from});
    });
    return transition;
  }
  function draw(frame:Frame,dt:number,animate=true){
    if(dt&&revealing)return true;
    if(!dt) {
      latest=frame;
      revealing=false;
      revision++;
      const visible=frame.wholeImagePrecipitation || !!lamps || scene.lights.some(l=>stripPath(l)) || scene.windows.some(({id})=>{
        const shade=frame.shades[id];
        return frame.sky!=='clear'||(shade.type!=='none' && (shade.closed??0)>0);
      });
      canvas.style.visibility=visible?'':'hidden';
      if(!visible) {
        if(paint)canvas.width=w;
        paint=undefined;
        return false;
      }
      paint??=overlay(canvas,scene,w,h,art,foreground,field,material,lamps);
    }
    if(!paint)return false;
    const {shown,progress}=sample(frame,performance.now());
    return paint(shown,dt,animate,progress)||fades.size>0;
  }
  function restyle(id:ArtStyle,next:Scene,mask?:ImageBitmap,guard?:ImageBitmap,blinds?:ImageBitmap,atlas?:ImageBitmap) {
    // Window and emission share the same reveal as the new room. Include
    // lamps outside the window crop and transitions to/from an empty layer.
    const corners=[...scene.windows,...next.windows].flatMap(p=>p.frame);
    if(lamps||atlas)for(const model of [scene,next])for(const lamp of model.lights){
      if(!latest.lights[lamp.id]?.level&&!fades.size)continue;
      const rail=stripPath(lamp);
      if(rail) {
        for(const p of rail)corners.push({x:p.x-.01,y:p.y-.01},{x:p.x+.01,y:p.y+.15});
        continue;
      }
      const {x,y,fit,reach}=lampStamp(lamp);
      if(!reach)continue;
      const dx=fit[0]?fit[0]*Math.SQRT2:reach;
      const dy=fit[0]?fit[1]*Math.SQRT2+dx*Math.abs(fit[2]):reach*w/h;
      corners.push({x:x-dx,y:y-dy},{x:x+dx,y:y+dy});
    }
    if(mask && corners.length && latest.wholeImagePrecipitation)corners.push({x:0,y:0},{x:1,y:1});
    const transition=mask&&corners.length;
    const ctx=canvas.getContext('2d')!;
    const xs=corners.map(p=>p.x*w),ys=corners.map(p=>p.y*h);
    const x=Math.max(0,Math.floor(Math.min(...xs))),y=Math.max(0,Math.floor(Math.min(...ys)));
    const read=()=>ctx.getImageData(x,y,Math.min(w,Math.ceil(Math.max(...xs)))-x,Math.min(h,Math.ceil(Math.max(...ys)))-y);
    const before=transition?read():undefined;
    scene=next;
    art=id;
    if(blinds&&scene.windows.length){
      material??=document.createElement('canvas');
      material.width=w<=384?384:blinds.width;
      material.height=Math.round(blinds.height*material.width/blinds.width);
      material.getContext('2d')!.drawImage(blinds,0,0,material.width,material.height);
    }else material=undefined;
    if(atlas&&scene.lights.length){
      lamps??=document.createElement('canvas');
      lamps.width=w<=384?450:atlas.width;
      lamps.height=lamps.width/3*2;
      lamps.getContext('2d')!.drawImage(atlas,0,0,lamps.width,lamps.height);
    }else lamps=undefined;
    protectFixtures(guard);
    fades.clear();
    paint=undefined;
    draw(latest,0,false);
    if(!before||!mask)return;
    canvas.style.visibility='';
    const version=revision;
    const target=read();
    ctx.drawImage(mask,0,0,w,h);
    const times=read().data;
    ctx.clearRect(0,0,w,h);
    ctx.putImageData(before,x,y);
    revealing=true;
    const from=new Uint32Array(before.data.buffer),to=new Uint32Array(target.data.buffer);
    return (phase:number)=>{
      if(version!==revision)return;
      if(phase>=1){
        revealing=false;
        ctx.putImageData(target,x,y);
        if(!paint)canvas.style.visibility='hidden';
        return;
      }
      const threshold=phase*255;
      for(let i=0;i<from.length;i++)if(times[4*i]<=threshold)from[i]=to[i];
      ctx.putImageData(before,x,y);
    };
  }
  return {draw,change,restyle,get foreground(){return foreground;}};
}

function overlay(canvas:HTMLCanvasElement,scene:Scene,w:number,h:number,art:ArtStyle,foreground?:HTMLCanvasElement,
  field?:WindowLight,material?:HTMLCanvasElement,lamps?:HTMLCanvasElement) {
  const c=canvas.getContext('2d')!;
  const style=getComputedStyle(canvas);
  const ink=(key:string)=>style.getPropertyValue('--scene-'+key).trim();
  const closing=parseDurationMs(style.getPropertyValue('--duration-dusk'));
  const opening=parseDurationMs(style.getPropertyValue('--duration-enter'));
  const light=document.createElement('canvas');
  light.width=field?.width??0;light.height=field?.height??0;
  const pixels=field?new ImageData(field.width,field.height):null;
  const panes=scene.windows.map((p,index)=>{
    const path=(polys:Point[][])=>{
      const result=new Path2D();
      for(const poly of polys) {
        poly.forEach(({x,y},i)=>result[i?'lineTo':'moveTo'](x*w,y*h));
        result.closePath();
      }
      return result;
    };
    const xs=p.frame.map(q=>q.x*w),ys=p.frame.map(q=>q.y*h);
    const x=Math.floor(Math.min(...xs)),y=Math.floor(Math.min(...ys));
    const layer=document.createElement('canvas');
    layer.width=Math.ceil(Math.max(...xs))-x;layer.height=Math.ceil(Math.max(...ys))-y;
    return {p,x,y,layer,texture:material&&document.createElement('canvas'),textureAt:0,sample:(index+.5)/scene.windows.length,seal:0,target:0,changed:0,from:0,
      frame:path([p.frame]),mask:path(p.visible),holes:p.holes.map(poly=>{
      const cut=path([poly]);cut.rect(0,0,w,h);return cut;
    })};
  });
  const stamps=scene.lights.map(lampStamp);
  const rails=scene.lights.flatMap(l=>{
    const path=stripPath(l);
    return path?[{id:l.id,path}]:[];
  });
  const drops=particles(Math.min(2800,Math.round(w*h/325)));
  const leaves=particles(190);
  let t=0,next=1.2,span=.7;
  // Paint on an isolated layer so the perforations reveal the real view
  // (including weather), without cutting the reflections or foreground.
  function drawCover(pane:typeof panes[number],closed:number,screen:boolean,day:number) {
    const {layer,x,y,seal,p:{frame:points}}=pane;
    const c=layer.getContext('2d')!;
    c.clearRect(0,0,layer.width,layer.height);
    c.save();c.translate(-x,-y);
    const [tl,tr,br,bl]=points;
    const [l,r]=hem(points,closed);
    const depth=(bl.y+br.y-tl.y-tr.y)*h/2;
    const span=(tr.x+br.x-tl.x-bl.x)*w/2;
    if(span<=0||depth<=0){c.restore();return;}
    // A cropped or foreshortened pane can be very narrow. Limit a full
    // drop to 28 slats, then project the spacing along both jambs.
    const detail=Math.min(span/16,w/150);
    const pitchFactor=screen ? .45 : 1.55;
    const unit=screen ? detail : Math.max(detail,depth/(28*pitchFactor));
    const shadow=ink('dark'), linen=ink('linen'), flax=ink('flax'), seam=ink('seam');
    const cloth=new Path2D();
    cloth.moveTo(tl.x*w,tl.y*h);
    for(const pt of [tr,r,l])cloth.lineTo(pt.x*w,pt.y*h);
    cloth.closePath();
    function line(a:Point,b:Point,width:number,color:string,opacity:number,offset=0) {
      c.beginPath();c.moveTo(a.x*w,a.y*h+offset);c.lineTo(b.x*w,b.y*h+offset);
      c.globalAlpha=opacity;c.strokeStyle=color;c.lineWidth=width;c.stroke();
    }
    const edge=(width:number,color:string,opacity:number,offset=0)=>line(l,r,unit*width,color,opacity,unit*offset);
    edge(.8,shadow,.3,.16);
    c.clip(cloth);
    if(material){
      // The two halves are slats and translucent fabric. Take a different
      // cut per pane, at a constant scale anchored to the moving bottom rail.
      // Lighting changes every frame while switching. Re-project the slats
      // only when the shade itself moves or changes material.
      const texture=pane.texture!,position=screen?-closed:closed;
      if(pane.textureAt!==position){
        texture.width=layer.width;texture.height=layer.height;
        const printer=texture.getContext('2d')!;
        printer.translate(-x,-y);
        const sw=material.width/2,aspect=sw/material.height;
        const pad=detail*.4;
        const height=Math.max(depth,layer.width/aspect)+2*pad;
        const width=height*aspect;
        const start=x-pad-(width-layer.width-2*pad)*pane.sample;
        // The head and sill define the perspective for the entire travel.
        // Slide the texture through that fixed plane. Shearing it by the
        // moving rail would rotate even the slats at the top of the window.
        const top=(tr.y-tl.y)*h/((tr.x-tl.x)*w);
        const bottom=(br.y-bl.y)*h/((br.x-bl.x)*w);
        const rail=(r.y-l.y)*h/((r.x-l.x)*w);
        const step=sw/width;
        for(let col=x;col<x+layer.width;col++){
          const mid=col+.5;
          const head=tl.y*h+(mid-tl.x*w)*top;
          const sill=bl.y*h+(mid-bl.x*w)*bottom;
          const scale=(sill-head)/depth;
          const end=l.y*h+(mid-l.x*w)*rail;
          const sx=(screen?sw:0)+(col-start)*step;
          printer.drawImage(material,sx,0,step,material.height,col,end-(height-pad)*scale,1,height*scale);
        }
        pane.textureAt=position;
      }
      c.globalAlpha=1;
      c.drawImage(texture,x,y);
      // Recess the material behind the jambs and turn down the hem.
      for(const [a,b] of [[tl,bl],[tr,br],[tl,tr]]){
        line(a,b,unit*3.2,shadow,.09);
        line(a,b,unit*1.35,shadow,.18);
        line(a,b,unit*.38,shadow,.45);
      }
      edge(1.72,shadow,screen?.15:.26);
      edge(.15,linen,.52,-.76);
      edge(.34,shadow,.68);
      if(pixels){
        c.globalAlpha=1;c.globalCompositeOperation='multiply';
        c.drawImage(light,0,0,w,h);
      }
      c.restore();
      return;
    }
    const face=c.createLinearGradient(tl.x*w,tl.y*h,bl.x*w,bl.y*h);
    face.addColorStop(0,seam);
    face.addColorStop(.065,flax);
    face.addColorStop(.45,linen);
    face.addColorStop(1,flax);
    c.globalAlpha=1;c.fillStyle=face;c.fill(cloth);
    c.globalAlpha=.22;c.fillStyle=ink('storm');c.fill(cloth);
    if(screen) {
      // Fine translucent warp and weft, kept below the contrast of the inked frame.
      const threads=Math.ceil(span/(unit*.45));
      for(let j=1;j<threads;j++) {
        const t=j/threads;
        line({x:tl.x+(tr.x-tl.x)*t,y:tl.y+(tr.y-tl.y)*t},
             {x:bl.x+(br.x-bl.x)*t,y:bl.y+(br.y-bl.y)*t},unit*.09,linen,.17);
      }
    }
    const pitch=unit*pitchFactor/depth*100;
    const gap=screen ? 0 : pitch*.10;
    const packed=seal*closed/pitch;
    const slots=new Path2D();
    // Count from the bottom rail. Each packed joint drops the slats above
    // it by exactly the height of its gap, keeping the rail on the sill.
    for(let i=1;i*pitch<closed;i++) {
      const t=closed-i*pitch-gap*Math.max(0,i-packed);
      if(t<=0)break;
      const [a,b]=hem(points,t);
      if(!screen) {
        line(a,b,unit*.38,shadow,.22,-unit*.18);
        line(a,b,unit*.14,linen,.38,unit*.15);
        const open=Math.min(1,Math.max(0,i-packed));
        if(open>0) {
          const count=Math.max(2,Math.round((b.x-a.x)*w/(unit*.95)));
          // Equal spacing on the shutter becomes tighter on the far jamb.
          const left=bl.y-tl.y,right=br.y-tr.y;
          const project=(u:number)=>u*left/((1-u)*right+u*left);
          for(let j=1;j<count-1;j++){
            const start=project((j+.24)/count),end=project((j+.76)/count);
            const sx=(a.x+(b.x-a.x)*start)*w,sy=(a.y+(b.y-a.y)*start)*h;
            const ex=(a.x+(b.x-a.x)*end)*w,ey=(a.y+(b.y-a.y)*end)*h;
            const size=unit*.078*open*(left+(right-left)*start)*h/depth;
            slots.moveTo(sx,sy-size);slots.lineTo(ex,ey-size);
            slots.lineTo(ex,ey+size);slots.lineTo(sx,sy+size);slots.closePath();
          }
        }
      }
      line(a,b,unit*(screen ? .08 : .16),shadow,screen ? .22 : .54);
    }
    for(const [a,b] of [[tl,bl],[tr,br],[tl,tr]]) {
      line(a,b,unit*1.65,shadow,.14);
      line(a,b,unit*.6,shadow,.32);
      line(a,b,unit*.2,shadow,.6);
    }
    edge(1.48,shadow,.75);
    edge(1.06,seam,1);
    edge(.64,flax,.7,-.12);
    edge(.13,linen,.75,-.4);
    if(pixels) {
      c.globalAlpha=1;c.globalCompositeOperation='multiply';
      c.drawImage(light,0,0,w,h);
    }
    if(!screen) {
      // Sunlit outer edges pick up a fine highlight around each open slot.
      c.globalCompositeOperation='source-over';c.globalAlpha=.24*day;
      c.strokeStyle=linen;c.lineWidth=unit*.12;c.stroke(slots);
      c.globalCompositeOperation='destination-out';c.globalAlpha=1;
      c.fillStyle=shadow;c.fill(slots);
      c.globalCompositeOperation='source-over';c.globalAlpha=.32*day;
      c.fillStyle=ink('drop');c.fill(slots);
    }
    c.restore();
  }
  function precipitation(frame:Frame,strength:number) {
    const snow=frame.sky==='snow',storm=frame.sky==='storm';
    if(!frame.wholeImagePrecipitation){
      c.fillStyle=ink(storm?'storm':snow?'snow':'rain');
      c.fillRect(0,0,w,h);
    }
    c.strokeStyle=ink('drop');c.fillStyle=ink('drop');
    for(const d of drops) {
      const y=(d.y+t*(.4+strength)*(.4+d.z)*(snow?.053:storm?.72:.45))%1;
      const x=(d.x+1-y*(storm?.21:.07)+(snow?.022*Math.sin(t+d.phase):0))%1;
      const r=(.00065+.0016*d.z)*w;
      c.beginPath();
      if(snow) {c.arc(x*w,y*h,r,0,Math.PI*2);c.fill();}
      else {c.moveTo(x*w,y*h); c.lineTo(x*w-r*(storm?3:1),y*h+6*r); c.lineWidth=r*.62; c.stroke();}
    }
    if(storm && t%7>6.82){ c.globalAlpha=.33; c.fillRect(0,0,w,h); }
  }
  let fading=false;
  function paint(frame:Frame,dt:number,animate:boolean,progress?:number[]) {
    const relight=!dt||!!progress||fading;
    fading=!!progress;
    const now=performance.now();
    let settling=false;
    if(relight && field && pixels && panes.some(({p})=>(frame.shades[p.id].closed??0)>0)) {
      const colors=[color(frame.day,true),...scene.lights.map(l=>color(frame.lights[l.id]))];
      shadeExposure(field,colors,daylight(scene,frame),pixels,art,scene);
      light.getContext('2d')!.putImageData(pixels,0,0);
    }
    t+=dt;
    const strength=frame.intensity/100;
    if(t>next+span*2){next=t+.6+Math.random()*2.2;span=.45+.75*Math.random();}
    if(frame.sky==='wind') for(const l of leaves) {
      const gust=Math.exp(-(((t-next-l.x)/span)**2));
      l.x=(l.x+dt*(.036+.15*l.z)*(.25+strength)*(.55+gust*2.7))%1;
      l.y=(l.y+1+dt*(Math.sin(t*3+l.phase)*.055-gust*.06+.019))%1;
    }
    c.clearRect(0,0,w,h);
    for(const pane of panes) {
      const {p,frame:bounds,mask,holes}=pane;
      const shade=frame.shades[p.id];
      const closed=shade.type==='none'?0:shade.closed??0;
      const screen=shade.type==='screen';
      const target=closed===100&&!screen?1:0;
      if(pane.target!==target) {
        pane.target=target;pane.changed=now;pane.from=pane.seal;
      }
      const duration=target?closing:opening;
      const progress=!animate||!duration||screen||!closed?1:Math.min(1,(now-pane.changed)/duration);
      if(progress===1)pane.from=target;
      const seal=pane.from+(target-pane.from)*progress;
      const repaint=relight||pane.seal!==seal;
      pane.seal=seal;
      if(seal!==target)settling=true;
      c.save();
      c.clip(bounds); c.clip(mask);
      for(const hole of holes)c.clip(hole,'evenodd');
      if(!frame.wholeImagePrecipitation && frame.sky!=='clear' && (screen || closed<100)) {
        c.save();
        c.globalAlpha=.12+.62*strength;
        if(frame.sky==='wind') {
          for(const l of leaves) {
            const fold=Math.cos(l.spin*t+l.phase),r=(.004+.007*l.z)*w;
            c.save(); c.translate(l.x*w,l.y*h); c.rotate(.7*Math.sin(l.phase+t*3)+.3*fold);
            c.scale(r,r*(.09+.91*Math.abs(fold)));
            c.fillStyle=ink(fold>0?'leaf':l.z>.4?'gold':'rust');
            c.fill(leaf);c.beginPath();c.moveTo(-1.3,0);c.lineTo(.9,0);
            c.strokeStyle=ink('seam');c.lineWidth=.07;c.stroke();c.restore();
          }
        } else {
          precipitation(frame,strength);
        }
        c.restore();
      }
      if(closed>0) {
        if(repaint)drawCover(pane,closed,screen,frame.day.level/100);
        c.globalAlpha=screen ? .56 : 1;
        c.drawImage(pane.layer,pane.x,pane.y);
      }
      c.restore();
    }
    if(foreground){
      c.save();
      c.globalCompositeOperation='destination-out';
      c.drawImage(foreground,0,0);
      c.restore();
    }
    // One pass over the picture, independent of pane masks, holes and closed blinds.
    if(frame.wholeImagePrecipitation) {
      c.save();
      c.globalAlpha=.12+.62*strength;
      precipitation(frame,strength);
      c.restore();
    }
    // A single foreground pass keeps the rays in front of opaque shutters,
    // transparent fabric and weather on both WebGL and software renderers.
    if(lamps)stampLight(c,lamps,stamps,scene,frame,art,progress);
    // The baked pass carries the bounced light. Only the narrow emitting
    // edge and its falloff follow the rail on the current illustration.
    for(const {id,path} of rails){
      const power=frame.lights[id];
      if(!power.level)continue;
      const rgb=color({...power,level:100}).map(k=>Math.round(255*Math.min(1,k**(power.color?1/2.2:.5))));
      const ink=(alpha:number)=>'rgba('+rgb.join(',')+','+alpha+')';
      c.save();
      c.globalAlpha=Math.min(1,power.level/100);
      const depth=w*.082;
      const wash=c.createLinearGradient(0,0,0,depth);
      wash.addColorStop(0,ink(.75));wash.addColorStop(.045,ink(.44));
      wash.addColorStop(.24,ink(.18));wash.addColorStop(1,ink(0));
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],dx=(b.x-a.x)*w,dy=(b.y-a.y)*h;
        c.save();c.translate(a.x*w,a.y*h);
        const length=Math.hypot(dx,dy);
        if(Math.abs(dx)>Math.abs(dy))c.transform(1,dy/dx,0,1,0,0);
        else c.rotate(Math.atan2(dy,dx));
        c.fillStyle=wash;
        c.fillRect(0,0,Math.abs(dx)>Math.abs(dy)?dx:length,depth);
        c.restore();
      }
      c.beginPath();for(const p of path)c.lineTo(p.x*w,p.y*h);
      c.lineJoin='round';c.lineCap='round';c.strokeStyle=ink(.92);c.lineWidth=.0022*w;c.stroke();
      c.restore();
    }
    return settling;
  }
  return paint;
}
