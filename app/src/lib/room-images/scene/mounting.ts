// SPDX-License-Identifier: AGPL-3.0-only
import { rectangle, type Point } from '../object-shapes.ts';
import { inside, type Scene, type Surface, type Lamp } from './model.ts';

export const mounts = ['wall','ceiling','standing','table'] as const;
export type Mount = typeof mounts[number];
const support = (s:Surface):Mount => s.kind==='floor'?'standing':
  s.kind==='wall'||s.kind==='ceiling'?s.kind:'table';
export const clamp = (n:number)=>Math.max(0,Math.min(1,n));

// A manual mark has no depth scan. Start with the entire picture as the
// receiving plane, in the same camera coordinates as the local CPU pass.
export function localScene(master:string,width:number,height:number):Scene {
  return {version:2,source:'local',master,width,height,windows:[],lights:[],
    geometry:{version:1,master,planner:'local/mark',camera:{projection:'orthographic',span:8,distance:16}},
    surfaces:[{id:'local-wall',kind:'wall',points:rectangle({x:0,y:0},{x:1,y:1}),
      axis:'y',depth:[0,0],holes:[],confidence:.3}]};
}

export function lightProfile(lamp:Lamp,ratio:number,opening?:number[]):NonNullable<Lamp['glow']> {
  const spot=lamp.direction!==null;
  const [a,b,shear]=opening??[lamp.radius,Math.max(.001,Math.min(.3,lamp.radius*ratio*(spot?.28:1))),0];
  return [a,b,shear,spot?1.95:2.5,Math.max(.04,a*1.6),Math.max(.04*ratio,b*1.65),.15];
}

function depthAt(surface:Surface,p:Point) {
  const {axis,depth}=surface;
  if(!axis || !depth)return surface.kind==='wall'?.01:.2+p.y*.15;
  const u=surface.points.map(q=>q[axis]), min=Math.min(...u);
  return depth[0]+clamp((p[axis]-min)/(Math.max(...u)-min))*(depth[1]-depth[0]);
}

// Project the tap onto the frontmost solid, skipping openings and cutouts.
// A forced mounting uses the closest matching support, even behind a fixture.
export function mounting(scene:Scene,p:Point,choice?:Mount) {
  const hits=scene.surfaces.filter(s=>inside(p,s.points)&&!s.holes?.some(h=>inside(p,h)))
    .sort((a,b)=>depthAt(b,p)-depthAt(a,p));
  const front=hits[0];
  const glass=scene.windows.some(w=>inside(p,w.frame)&&w.visible.some(v=>inside(p,v))&&!w.holes.some(h=>inside(p,h)));
  const backdrop=front?.id==='local-wall' && scene.geometry?.planner==='local/mark';
  const type=choice??(front&&!backdrop?support(front):p.y<.2?'ceiling':p.y>.8?'standing':'wall');
  const distance=(s:Surface)=>Math.min(...s.points.map(q=>Math.hypot(q.x-p.x,(q.y-p.y)*scene.height/scene.width)));
  const surface=hits.find(s=>support(s)===type)??scene.surfaces.filter(s=>support(s)===type)
    .sort((a,b)=>distance(a)-distance(b))[0]??front??scene.surfaces[0];
  const ambiguous=!front || glass || ['seating','shade','foreground'].includes(front.kind)
    || hits.some(s=>support(s)!==type && Math.abs(depthAt(s,p)-depthAt(front,p))<.025);
  const confidence=choice?1:ambiguous?.3:front.confidence??.45;
  const z=Math.max(front?depthAt(front,p):0,surface?depthAt(surface,p):0);
  const depth=backdrop?(2.1+p.y)/8:clamp(z+({wall:.045,ceiling:.095,standing:.075,table:.055})[type]);
  return {type,surface:surface?.id,confidence,depth};
}

export function place(scene:Scene,lamp:Lamp,point:Point,choice?:Mount) {
  const p={x:clamp(point.x),y:clamp(point.y)};
  // A small correction moves the detected shade as a whole. Reclassifying
  // every pixel on a drag used to turn the shade into a circle on the wall.
  if(lamp.anchor && !choice && Math.hypot(p.x-lamp.x,(p.y-lamp.y)*scene.height/scene.width)<lamp.radius) {
    const dx=p.x-lamp.x,dy=p.y-lamp.y;
    const moved=lamp.anchor.shade.map(q=>({x:q.x+dx,y:q.y+dy}));
    if(moved.every(q=>q.x>=0&&q.x<=1&&q.y>=0&&q.y<=1)){
      lamp.anchor.shade=moved;
      Object.assign(lamp,p);
      return;
    }
  }
  const {surface,type,depth,confidence}=mounting(scene,p,choice);
  Object.assign(lamp,p);
  if(scene.version===1){
    lamp.placement={type,depth,confidence};
    return;
  }
  const [rx,ry,shear]=lamp.glow??lightProfile(lamp,scene.width/scene.height);
  // Keep the contour valid even when the light lies on the edge of the crop.
  const spanY=Math.hypot(ry,rx*shear),scale=Math.min(1,.5/spanY,.5/rx);
  const cx=Math.max(rx*scale,Math.min(1-rx*scale,p.x)),cy=Math.max(spanY*scale,Math.min(1-spanY*scale,p.y));
  const shade=Array.from({length:16},(_,i)=>{
    const theta=i*Math.PI/8,dx=scale*rx*Math.cos(theta);
    return {x:clamp(cx+dx),y:clamp(cy+scale*ry*Math.sin(theta)+shear*dx)};
  });
  lamp.anchor={type,depth,confidence,surface:surface!,shade,target:null,
    watts:lamp.anchor?.watts??(type==='ceiling'?165:90)};
  aim(lamp,lamp.direction,scene.width/scene.height);
}

export function aim(lamp:Lamp,value:number|null,ratio:number) {
  lamp.direction=value;
  if(!lamp.anchor)return;
  const rad=(value??0)*Math.PI/180;
  lamp.anchor.target=value===null?null:{
    x:clamp(lamp.x+.2*Math.sin(rad)),y:clamp(lamp.y+.2*Math.cos(rad)*ratio),
    z:lamp.anchor.depth>.01?lamp.anchor.depth*.75:.02,
  };
}
