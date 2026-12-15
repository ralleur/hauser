// SPDX-License-Identifier: AGPL-3.0-only
import { color, daylight, hem, type Frame, type Scene } from './model.ts';
import { shadeExposure, type WindowLight } from './render.ts';
import { parseDurationMs } from '../../motion/index.ts';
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

export function glass(canvas:HTMLCanvasElement,scene:Scene,field?:WindowLight) {
  const scale=Math.min(1,1600/Math.max(scene.width,scene.height));
  const w=canvas.width=Math.round(scene.width*scale), h=canvas.height=Math.round(scene.height*scale);
  // A transparent canvas still costs a full compositing pass in the WebView.
  let paint:ReturnType<typeof overlay>|undefined;
  return (frame:Frame,dt:number,animate=true)=>{
    if(!dt) {
      const visible=scene.windows.some(({id})=>{
        const shade=frame.shades[id];
        return frame.sky!=='clear'||(shade.type!=='none' && (shade.closed??0)>0);
      });
      canvas.style.visibility=visible?'':'hidden';
      if(!visible) {
        if(paint)canvas.width=w;
        paint=undefined;
        return false;
      }
      paint??=overlay(canvas,scene,w,h,field);
    }
    return paint?.(frame,dt,animate)??false;
  };
}

function overlay(canvas:HTMLCanvasElement,scene:Scene,w:number,h:number,field?:WindowLight) {
  const c=canvas.getContext('2d')!;
  const style=getComputedStyle(canvas);
  const ink=(key:string)=>style.getPropertyValue('--scene-'+key).trim();
  const closing=parseDurationMs(style.getPropertyValue('--duration-dusk'));
  const opening=parseDurationMs(style.getPropertyValue('--duration-enter'));
  const light=document.createElement('canvas');
  light.width=field?.width??0;light.height=field?.height??0;
  const pixels=field?new ImageData(field.width,field.height):null;
  const panes=scene.windows.map(p=>{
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
    return {p,x,y,layer,seal:0,target:0,changed:0,from:0,
      frame:path([p.frame]),mask:path(p.visible),holes:p.holes.map(poly=>{
      const cut=path([poly]);cut.rect(0,0,w,h);return cut;
    })};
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
    const unit=Math.min(span/16,w/150);
    if(unit<=0||depth<=0){c.restore();return;}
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
    const pitch=unit*(screen ? .45 : 1.55)/depth*100;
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
          const dx=(b.x-a.x)*w/count,dy=(b.y-a.y)*h/count;
          const size=unit*.078*open;
          for(let j=1;j<count-1;j++){
            const sx=a.x*w+(j+.24)*dx,sy=a.y*h+(j+.24)*dy;
            slots.moveTo(sx,sy-size);slots.lineTo(sx+dx*.52,sy+dy*.52-size);
            slots.lineTo(sx+dx*.52,sy+dy*.52+size);slots.lineTo(sx,sy+size);slots.closePath();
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
  function paint(frame:Frame,dt:number,animate:boolean) {
    const now=performance.now();
    let settling=false;
    if(!dt && field && pixels && panes.some(({p})=>(frame.shades[p.id].closed??0)>0)) {
      const colors=[color(frame.day,true),...scene.lights.map(l=>color(frame.lights[l.id]))];
      shadeExposure(field,colors,daylight(scene,frame),pixels);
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
    const snow=frame.sky==='snow',storm=frame.sky==='storm';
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
      const repaint=!dt||pane.seal!==seal;
      pane.seal=seal;
      if(seal!==target)settling=true;
      c.save();
      c.clip(bounds); c.clip(mask);
      for(const hole of holes)c.clip(hole,'evenodd');
      if(frame.sky!=='clear' && (screen || closed<100)) {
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
          c.fillStyle=ink(storm?'storm':snow?'snow':'rain');
          c.fillRect(0,0,w,h);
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
        c.restore();
      }
      if(closed>0) {
        if(repaint)drawCover(pane,closed,screen,frame.day.level/100);
        c.globalAlpha=screen ? .56 : 1;
        c.drawImage(pane.layer,pane.x,pane.y);
      }
      c.restore();
    }
    return settling;
  }
  return paint;
}
