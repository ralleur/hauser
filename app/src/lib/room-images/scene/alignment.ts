// SPDX-License-Identifier: AGPL-3.0-only
import { contour, type Lamp, type Pane, type Scene } from './model.ts';
import type { Point } from '../object-shapes.ts';

type Gray = (index:number)=>number;
type Opening = Point & {a:number;b:number;shear:number;error:number};

// Segment the connected face under a tap, not the whole fixture. A bright
// opening, a dark opening and a dark opening edged in ink can all occur on
// the same day image. Test either polarity at several contrast levels.
export function opening(gray:Gray,w:number,h:number,lamp:Lamp,automatic:boolean):Opening|undefined {
  if(!lamp.glow)return;
  const cx=Math.floor(lamp.x*w),cy=Math.floor(lamp.y*h);
  const rx=lamp.radius*w, ry=lamp.glow[1]*h/.78;
  if(cx>=w || cy>=h || rx<3)return;
  // A new pin has only a nominal touch radius. A planned lamp already has
  // a useful size estimate. Bound the work even for a very large marker.
  const extent=Math.ceil(Math.min(384,rx*(automatic?3.5:1.55)));
  const left=Math.max(0,cx-extent),right=Math.min(w-1,cx+extent);
  const top=Math.max(0,cy-extent),bottom=Math.min(h-1,cy+extent);
  const stride=right-left+1, length=stride*(bottom-top+1);
  const seen=new Uint8Array(length),queue=new Int32Array(length);
  const seed=gray(cy*w+cx);
  let trial=0,best:Opening|undefined;
  // On a painted shade the inside can be lighter than the ink outline
  // AND darker than the surrounding wall. Both one-sided floods then leak.
  // Only retry a missed opening, keeping existing successful fits stable.
  for(const delta of [24,36,52,76,108,148])for(const sign of [1,-1])measure(delta,sign);
  if(!best)for(const delta of [18,24,32,40])measure(delta,0);
  function measure(delta:number,sign:number) {
    const threshold=seed+sign*delta;
    if(threshold<=0 || threshold>=255)return;
    ++trial;
    let n=1,sx=0,sy=0,xx=0,yy=0,xy=0,open=false;
    queue[0]=cy*w+cx;
    seen[(cy-top)*stride+cx-left]=trial;
    for(let i=0;i<n;i++) {
      const index=queue[i],col=index%w,row=Math.floor(index/w);
      if(col<=left||col>=right||row<=top||row>=bottom){open=true;break;}
      const u=col+.5-cx,v=row+.5-cy;
      sx+=u;sy+=v;xx+=u*u;yy+=v*v;xy+=u*v;
      const j=(row-top)*stride+col-left;
      visit(index-1,j-1);visit(index+1,j+1);visit(index-w,j-stride);visit(index+w,j+stride);
    }
    function visit(index:number,j:number) {
      if(seen[j]===trial)return;
      seen[j]=trial;
      const value=gray(index);
      if(sign ? sign*(value-threshold)<=0 : Math.abs(value-seed)<=delta)queue[n++]=index;
    }
    if(open||n<28)return;
    // The covariance of a filled ellipse is one quarter of its squared
    // radii. Factor the cross term into the renderer's vertical shear.
    const dx=sx/n,dy=sy/n,vx=xx/n-dx*dx,cov=xy/n-dx*dy;
    const shear=cov/vx,a=2*Math.sqrt(vx),b=2*Math.sqrt(yy/n-dy*dy-shear*cov);
    if(!(a>Math.max(3,rx*(automatic?.25:.55)) && a<extent && b>1.3
      && b<a*.65 && b>a*.06 && Math.abs(shear)<.8 && n>Math.PI*a*b*.84
      && (automatic || b>ry*.4 && b<ry*1.8)
      && Math.hypot((dx-.5)/a,(dy-.5-shear*(dx-.5))/b)<.8))return;
    // Area alone also accepts rectangles. Count actual pixels outside the
    // fitted rim and penalise gaps caused by reflections or a broken edge.
    let outside=0;
    for(let i=0;i<n;i++) {
      const u=queue[i]%w+.5-cx-dx,v=Math.floor(queue[i]/w)+.5-cy-dy;
      if((u/a)**2+((v-u*shear)/b)**2>1.04**2)outside++;
    }
    const error=outside/n+(1-n/(Math.PI*a*b))*.5;
    if(error<.065 && (!best || error<best.error))best={x:(cx+dx)/w,y:(cy+dy)/h,a:a/w,b:b/h,shear:shear*w/h,error};
  }
  return best;
}

// Old model exports carried the planner's reduced radius instead of a
// measured opening. Only that profile is eligible for an automatic refit.
export function nominalOpening(lamp:Lamp) {
  return !!lamp.anchor?.target && !!lamp.anchor.shade.length && !!lamp.glow &&
    lamp.glow[2]===0 && Math.abs(lamp.glow[0]/lamp.radius-.78)<1e-5;
}

// Refine the four long edges independently. A thin dark frame can have a
// second, stronger edge on the room side. Look for sustained contrast going
// INTO the daylight, close to the proposed boundary, not a single highlight.
function glassEdge(a:Point,b:Point,gray:Gray,w:number,h:number,r:number) {
  const x=a.x*w,y=a.y*h,dx=(b.x-a.x)*w,dy=(b.y-a.y)*h;
  const length=Math.hypot(dx,dy);
  if(length<24)return;
  const nx=-dy/length,ny=dx/length;
  const samples=40,stride=2*r+1;
  const response=new Float32Array(samples*stride);
  const at=(u:number,v:number)=>u>=0&&u<w&&v>=0&&v<h?gray(Math.floor(v)*w+Math.floor(u)):NaN;
  for(let i=0;i<samples;i++){
    const t=(i+.5)/samples;
    for(let d=-r;d<=r;d++){
      const u=x+t*dx+d*nx,v=y+t*dy+d*ny;
      // Sample on either side of the pixel boundary, not the next
      // integer coordinate (which favours the top and left edges).
      const contrast=.75*(at(u+.5*nx,v+.5*ny)-at(u-.5*nx,v-.5*ny))
        +.25*(at(u+1.5*nx,v+1.5*ny)-at(u-1.5*nx,v-1.5*ny));
      if(contrast>24)response[i*stride+d+r]=Math.min(contrast,112);
    }
  }
  let best=0,start=0,end=0;
  for(let l=-r;l<=r;l++)for(let m=-r;m<=r;m++){
    if(Math.abs(l-m)>r)continue;
    let hits=0,score=0;
    for(let i=0;i<samples;i++){
      const offset=Math.round(l+(m-l)*(i+.5)/samples);
      const value=response[i*stride+r+offset];
      if(value){hits++;score+=value;}
    }
    score-=samples*(Math.abs(l)+Math.abs(m)+2*Math.abs(l-m));
    if(hits>=samples*.45 && score>best){best=score;start=l;end=m;}
  }
  if(!best)return;
  // Extend the colour half a source pixel under the ink. Use the same
  // line for the glass cutout, the weather and the travel of the blind.
  return (p:Point)=>{
    const u=p.x*w-x,v=p.y*h-y;
    const distance=u*nx+v*ny;
    const t=(u*dx+v*dy)/(length*length);
    const shift=start+(end-start)*t-.5-distance;
    return {distance,point:{x:p.x+shift*nx/w,y:p.y+shift*ny/h}};
  };
}

export function alignPane(pane:Pane,gray:Gray,w:number,h:number):Pane {
  const {frame,visible}=pane;
  const shortest=Math.min(...frame.map((p,i)=>{
    const q=frame[(i+1)%4];
    return Math.hypot((p.x-q.x)*w,(p.y-q.y)*h);
  }));
  const r=Math.min(10,Math.round(Math.max(w,h)/400),Math.floor(shortest/12));
  if(r<2)return pane;
  const edges=frame.map((a,i)=>glassEdge(a,frame[(i+1)%4],gray,w,h,r));
  if(!edges.some(Boolean))return pane;
  function fit(loop:Point[],outer=false) {
    const moved=loop.map((p,i)=>{
      let result=p;
      for(const [j,edge] of edges.entries()){
        if(!edge)continue;
        if(outer) {
          if(i!==j && i!==(j+1)%4)continue;
        } else {
          // Follow only contours running along the rim. Keep objects
          // crossing the frame, small islands and every hole intact.
          if(Math.abs(edge(p).distance)>r)continue;
          const along=(q:Point)=>{
            const span=Math.hypot((q.x-p.x)*w,(q.y-p.y)*h);
            return span>2*r && Math.abs(edge(q).distance)<=r &&
              Math.abs(edge(q).distance-edge(p).distance)<=.15*span;
          };
          if(!along(loop[(i+1)%loop.length]) && !along(loop[(i+loop.length-1)%loop.length]))continue;
        }
        result=edge(result).point;
      }
      return result;
    });
    return contour(moved) ? moved : loop;
  }
  return {...pane,frame:fit(frame,true),visible:visible.map(loop=>fit(loop))};
}

// The saved record stays canonical. Manual lamp corrections, diffuse
// globes, indirect fixtures and user-drawn panes keep their shapes.
export function alignScene(scene:Scene,rgba:Uint8ClampedArray,w:number,h:number):Scene {
  const gray=(i:number)=>(54*rgba[4*i]+183*rgba[4*i+1]+19*rgba[4*i+2])/256;
  const lights=scene.lights.map(lamp=>{
    if(!nominalOpening(lamp))return lamp;
    const fit=opening(gray,w,h,lamp,false);
    if(!fit)return lamp;
    const glow=lamp.glow!.slice() as NonNullable<Lamp['glow']>;
    glow.splice(0,3,fit.a,fit.b,fit.shear);
    return {...lamp,x:fit.x,y:fit.y,glow};
  });
  const windows=scene.windows.map(pane=>scene.source==='local' && pane.visible.length===1 && pane.visible[0].length===4
    ? pane : alignPane(pane,gray,w,h));
  return {...scene,lights,windows};
}
