// SPDX-License-Identifier: AGPL-3.0-only
import { rectangle, validShape, type Point } from '../object-shapes.ts';
import { polygonArea } from '../window-polygon.ts';

export type Fabric = 'none' | 'roll' | 'screen';
export type Weather = 'clear' | 'rain' | 'storm' | 'wind' | 'snow';
export interface Shade { type: Fabric; closed: number | null }
export interface Pane {
  id: string;
  frame: Point[];
  visible: Point[][];
  holes: Point[][];
}
export interface Lamp extends Point {
  id: string;
  kelvin: number;
  radius: number;
  direction: number | null;
  pass: string;
  gain: number;
  anchor?: LightAnchor;
  placement?: {type:'wall'|'ceiling'|'standing'|'table';depth:number;confidence:number};
  // Normalized emitter ellipse, shear and intensity, followed by local spill.
  glow?: [number, number, number, number, number, number, number];
}
// XY are fractions of the image, Z a fraction of camera span towards the viewer.
export interface SpatialPoint extends Point { z: number }
export interface LightAnchor {
  type: 'ceiling' | 'standing' | 'table' | 'wall' | 'outside' | 'strip' | 'under' | 'tv' | 'backlight';
  surface: string;
  depth: number;
  shade: Point[];
  target: SpatialPoint | null;
  end?: Point;
  corner?: Point;
  watts: number;
  confidence: number;
}
export interface Surface {
  kind: 'floor' | 'wall' | 'table' | 'seating' | 'foreground' | 'shade' | 'ceiling';
  points: Point[];
  id?: string;
  holes?: Point[][];
  axis?: 'x' | 'y';
  depth?: [number, number];
  confidence?: number;
}
export interface Scene {
  version: 1 | 2;
  geometry?: {
    version: 1; master: string; planner: string;
    camera: { projection: 'orthographic'; span: number; distance: number };
  };
  source: 'hauser' | 'folk' | 'local' | 'model';
  master: string;
  width: number;
  height: number;
  windows: Pane[];
  lights: Lamp[];
  surfaces: Surface[];
}
export interface Binding { entityId: string; type?: Fabric }
export type Bindings = Record<string, Binding>;
export interface Power { level: number; kelvin: number; color?: string }
export interface Frame {
  sky: Weather;
  wholeImagePrecipitation?: boolean;
  intensity: number;
  day: Power;
  lights: Record<string, Power>;
  shades: Record<string, Shade>;
}

export function invert(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? 100 - value : null;
}

export function transmission(rows: (Shade & { area: number })[]): number {
  let total = 0, loss = 0;
  for (const { area, type, closed } of rows) {
    total += area;
    loss += area * (closed ?? 0) / 100 * (type === 'roll' ? .98 : type === 'screen' ? .61 : 0);
  }
  return total ? 1 - loss / total : 1;
}

export function daylight(scene: Scene, frame: Frame): number {
  return transmission(scene.windows.map(w => ({ area: polygonArea(w.frame), ...frame.shades[w.id] })));
}

export function hem([tl, tr, br, bl]: Point[], pct: number): Point[] {
  const edge = (a: Point, b: Point) => ({
    x: a.x + (b.x - a.x) * pct / 100, y: a.y + (b.y - a.y) * pct / 100,
  });
  return [edge(tl, bl), edge(tr, br)];
}

// Older weather regions supplied a silhouette and its axis-aligned bounds.
// Recover the rails from long outer edges, extending them past occlusions
// (e.g. a chair in front of the sill). The silhouette still clips the result.
export function windowFrame(points: Point[], saved?: Point[]): Point[] {
  const xs=points.map(p=>p.x), ys=points.map(p=>p.y);
  const box=rectangle({x:Math.min(...xs),y:Math.min(...ys)},{x:Math.max(...xs),y:Math.max(...ys)});
  if(saved && saved.some((p,i)=>p.x!==box[i].x || p.y!==box[i].y))return saved;
  const fallback=saved??box;
  const {x,y}=box[0], w=box[2].x-x, h=box[2].y-y;
  if(points.length<4 || !w || !h)return fallback;
  const unit=points.map(p=>({x:(p.x-x)/w,y:(p.y-y)/h}));
  function side(u:'x'|'y',v:'x'|'y',far:boolean) {
    let best={slope:0,offset:far?1:0};
    let span=1/3;
    for(const [i,a] of unit.entries()){
      const b=unit[(i+1)%unit.length], distance=b[u]-a[u];
      if(Math.abs(distance)<span)continue;
      const slope=(b[v]-a[v])/distance;
      if(Math.abs(slope)>.6)continue;
      const offsets=unit.map(p=>p[v]-slope*p[u]);
      const offset=far?Math.max(...offsets):Math.min(...offsets);
      // Ignore interior cuts. Shift small tracing errors out to the glass edge.
      if(Math.abs(offsets[i]-offset)>.02)continue;
      best={slope,offset};span=Math.abs(distance);
    }
    return best;
  }
  const top=side('x','y',false),bottom=side('x','y',true);
  const left=side('y','x',false),right=side('y','x',true);
  function corner(a:typeof top,b:typeof left) {
    const u=(b.offset+b.slope*a.offset)/(1-b.slope*a.slope);
    return {x:x+w*u,y:y+h*(a.offset+a.slope*u)};
  }
  const frame=[corner(top,left),corner(top,right),corner(bottom,right),corner(bottom,left)];
  const [tl,tr,br,bl]=frame;
  return tl.x<tr.x && bl.x<br.x && tl.y<bl.y && tr.y<br.y && validShape(frame) ? frame : fallback;
}

export function withWindowFrames(scene:Scene):Scene {
  return {...scene,windows:scene.windows.map(p=>p.visible.length===1
    ? {...p,frame:windowFrame(p.visible[0],p.frame)} : p)};
}

const inRange = (x: number, min: number, max: number) => Number.isFinite(x) && x >= min && x <= max;
const polygon = (points: Point[]) => Array.isArray(points) && points.length <= 64 && points.every(Boolean) && validShape(points);
const asset = (id: string) => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id);
// Thin parts (e.g. chair legs) and glass cutouts are smaller than hand-drawn regions.
export const contour = (points: Point[]) => Array.isArray(points) && points.length <= 192
  && points.every(Boolean) && validShape(points, 1e-6);
export function inside(p: Point, loop: Point[]) {
  let odd=false;
  for (let i=0,j=loop.length-1;i<loop.length;j=i++) {
    const a=loop[i], b=loop[j];
    if ((a.y>p.y)!==(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x) odd=!odd;
  }
  return odd;
}
function intersects(a: Point[], b: Point[]) {
  const cross=(p:Point,q:Point,r:Point)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
  return a.some((p,i)=>{
    const q=a[(i+1)%a.length];
    return b.some((u,j)=>{
      const v=b[(j+1)%b.length];
      return (['x','y'] as const).every(k=>Math.max(p[k],q[k])>=Math.min(u[k],v[k])
        && Math.max(u[k],v[k])>=Math.min(p[k],q[k]))
        && cross(p,q,u)*cross(p,q,v)<=0 && cross(u,v,p)*cross(u,v,q)<=0;
    });
  });
}
export function validHoles(outer: Point[], holes: Point[][]) {
  return Array.isArray(holes) && holes.length<=24 && holes.every((hole,i)=>contour(hole)
    && inside(hole[0],outer) && !intersects(hole,outer)
    && holes.slice(0,i).every(other=>!intersects(hole,other) && !inside(other[0],hole) && !inside(hole[0],other)));
}
export const indirect = (l: Lamp) => !!l.anchor && ['outside','strip','under','tv','backlight'].includes(l.anchor.type);
// Early spatial scenes already had anchors but no visible emitter profile.
// Indirect sources (e.g. strips) intentionally have no opening.
export function needsLighting(scene?: Scene | null) {
  return !scene || scene.version === 1 || (!scene.lights.length && !scene.windows.length) || scene.lights.some(l => !indirect(l) && !l.glow);
}

function validGeometry(s: Scene) {
  const g=s.geometry, c=g?.camera;
  if (!g || g.version!==1 || g.master!==s.master || typeof g.planner!=='string' || !g.planner.length
    || c?.projection!=='orthographic' || !inRange(c.span,1,30) || !inRange(c.distance,c.span+1,100)
    || !s.surfaces.length) return false;
  const depth=(z:number)=>inRange(z,0,1);
  return s.surfaces.every(o=>['ceiling','wall','floor','table','seating','foreground','shade'].includes(o.kind)
    && contour(o.points) && validHoles(o.points,o.holes!) && (o.axis==='x'||o.axis==='y')
    && Array.isArray(o.depth) && o.depth.length===2 && o.depth.every(depth) && inRange(o.confidence!,0,1))
    && s.lights.every(l=>{
      const a=l.anchor,t=a?.target;
      if(!a || !s.surfaces.some(o=>o.id===a.surface) || !depth(a.depth) || !inRange(a.watts,1,1500)
        || !inRange(a.confidence,0,1) || !Array.isArray(a.shade)) return false;
      if (t!==null && (!t || !depth(t.x) || !depth(t.y) || !depth(t.z)
        || Math.hypot(t.x-l.x,t.y-l.y,t.z-a.depth)<.001)) return false;
      if(!indirect(l)) return ['ceiling','standing','table','wall'].includes(a.type) && contour(a.shade);
      if(a.type==='backlight')return !!t && !l.glow && contour(a.shade) && inside(l,a.shade);
      if(a.shade.length || l.glow || !t) return false;
      if(a.type==='outside')return l.x<0 || l.x>1 || l.y<0 || l.y>1;
      return a.type==='tv' || (!!a.end && depth(a.end.x) && depth(a.end.y)
        && Math.hypot(a.end.x-l.x,a.end.y-l.y)>.001
        && (a.corner===undefined || !!a.corner && depth(a.corner.x) && depth(a.corner.y)
          && Math.hypot(a.corner.x-l.x,a.corner.y-l.y)>.001
          && Math.hypot(a.corner.x-a.end.x,a.corner.y-a.end.y)>.001));
    });
}
export function validScene(value: unknown, draft = false): value is Scene {
  const s = value as Scene;
  if (!s || (s.version !== 1 && s.version !== 2) || !asset(s.master) || !['hauser','folk','local','model'].includes(s.source)
    || ![s.width,s.height].every(n => Number.isInteger(n) && inRange(n, 32, 8192))
    || !inRange(s.width / s.height, .25, 4)
    || !Array.isArray(s.windows) || s.windows.length > 24 || !Array.isArray(s.lights) || s.lights.length > 10
    || !Array.isArray(s.surfaces) || s.surfaces.length > (s.version===2?128:32)) return false;
  const ids = new Set<string>();
  const spatial=s.version===2;
  for (const item of [...s.windows, ...s.lights, ...(spatial?s.surfaces:[])]) {
    if (!item || typeof item.id !== 'string' || !/^[a-z][a-z0-9_-]{0,62}$/.test(item.id)
      || item.id in Object.prototype || ids.has(item.id)) return false;
    ids.add(item.id);
  }
  const shape=spatial?contour:polygon;
  if(spatial ? !validGeometry(s) : s.geometry!==undefined || s.lights.some(l=>l.anchor!==undefined))return false;
  return s.windows.every(w => {
    if (!shape(w.frame) || w.frame.length !== 4) return false;
    const [a,b,c,d] = w.frame;
    return a.x < b.x && d.x < c.x && a.y < d.y && b.y < c.y
      && Array.isArray(w.visible) && w.visible.length > 0 && w.visible.length <= 12 && w.visible.every(shape)
      && Array.isArray(w.holes) && w.holes.length <= 24 && w.holes.every(shape);
  }) && s.lights.every(l => (!spatial || !['dark','off','all'].includes(l.id))
    && [l.x,l.y].every(n=>l.anchor?.type==='outside'?inRange(n,-1,2):inRange(n,0,1)) && inRange(l.kelvin,2000,6500)
    && inRange(l.radius,.001,.3) && (l.direction === null || inRange(l.direction,-180,180))
    && (l.placement===undefined || (!spatial && !!l.placement && inRange(l.placement.depth,0,1)
      && inRange(l.placement.confidence,0,1) && ['wall','ceiling','standing','table'].includes(l.placement.type)))
    && (draft || asset(l.pass)) && inRange(l.gain,0,20)
    && (!l.glow || (Array.isArray(l.glow) && l.glow.length === 7 && l.glow.every(n => inRange(n,-4,10))
      && l.glow[0]>0 && l.glow[1]>0 && l.glow[4]>0 && l.glow[5]>0)))
    && (spatial || s.surfaces.every(o => o && !o.id && !o.holes && !o.depth
      && ['floor','wall','table','seating','foreground','shade'].includes(o.kind) && polygon(o.points)));
}

// Keep one device and one hit zone for both legs of a bent strip.
export function stripPath(lamp:Lamp):Point[]|undefined {
  const a=lamp.anchor;
  if(!a?.end || (a.type!=='under' && a.type!=='strip'))return;
  return a.corner?[lamp,a.corner,a.end]:[lamp,a.end];
}
export function lampPlacement(lamp:Lamp) {
  const path=stripPath(lamp);
  const radius=Math.max(.024,lamp.radius);
  if(lamp.anchor?.type==='backlight')return {x:lamp.x,y:lamp.y,radius,points:lamp.anchor.shade};
  if(!path)return {x:lamp.x,y:lamp.y,radius,points:undefined};
  const width=radius*1.35;
  const edge=(sign:number)=>path.map(({x,y})=>({x,y:Math.max(0,Math.min(1,y+sign*width))}));
  const mid=path[1];
  return {x:(lamp.x+mid.x)/2,y:(lamp.y+mid.y)/2,radius,points:[...edge(-1),...edge(1).reverse()]};
}

export function initialFrame(scene: Scene, example: boolean): Frame {
  const start: Record<string, number> = {left:80, middle:100, right:35};
  return {
    day:{ level:100, kelvin:4800 }, sky:'rain', intensity:70,
    lights:Object.fromEntries(scene.lights.map(l => [l.id, {level:0, kelvin:l.kelvin}])),
    shades:Object.fromEntries(scene.windows.map(w => [w.id, {
      type: w.id === 'middle' ? 'screen' : 'roll', closed: example ? start[w.id] ?? 0 : 0,
    }])),
  };
}

export function color({level, kelvin, color}: Power, day = false) {
  // HA reports sRGB separately from the dimmer. The light maps mix linear energy.
  if (!day && color) {
    return [1,3,5].map(i => (parseInt(color.slice(i,i+2),16)/255)**2.2 * level/100);
  }
  const k = (Math.max(2000,Math.min(6500,kelvin))-2000)/4500;
  return [1.38-.50*k,.47+.51*k,.105+.965*k*k].map(x => (day ? .64+.36*x : x)*level/100);
}
