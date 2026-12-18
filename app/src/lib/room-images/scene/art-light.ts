// SPDX-License-Identifier: AGPL-3.0-only
import type { Frame, Lamp, Scene } from './model.ts';
import { indirect } from './model.ts';
import type { ArtStyle } from './art.svelte.ts';

// Night paper value, number of printed shadow bands, ink response.
// The comic retains its original continuous linear lighting.
export const printLight:Record<ArtStyle,[number,number,number]>={
  comic:[0,0,0],linocut:[.71,2,1.3],canvas:[.56,6,1.1],charcoal:[.59,3,1.2],
  paper:[.62,2,1.14],patina:[.52,4,1.22],block:[.76,1,1.45],pencil:[.63,5,1.19],fantasy:[.53,12,1.08],
};

export function lampStamp(l:Lamp){
  const spot=!!l.anchor?.target;
  const type=indirect(l)?-1:spot?(l.direction!==null&&Math.abs(l.direction)>15?2:1):
    l.anchor?.type==='ceiling'?(l.glow?.[0]??0)>.04?3:!l.glow?1:0:
    !l.glow&&l.anchor?.type==='table'?4:l.id==='night'||l.id==='bedside-lamp'?5:0;
  const reach=type===0?Math.max(.05,Math.min(.091,(l.glow?.[0]??l.radius)*4.4)):
    type===1&&!spot?.074:[0,.124,.078,.152,.096,.065][type]??0;
  // Radius of the printed aperture in each atlas cell, before its baked tilt.
  const fit = spot && l.glow
    ? [l.glow[0]/(type===2?.31:.46),l.glow[1]/(type===2?.06:.07),l.glow[2]]
    : [0,0,0];
  return {x:l.x,y:l.y,type,reach,fit,tint:undefined as {color:string;cell:HTMLCanvasElement}|undefined};
}

// Each reveal is local to the emitter. The opening and the lamp itself stay
// registered to the drawing. Reversing a switch retraces the current cut.
function reveal(c:CanvasRenderingContext2D,art:ArtStyle,t:number,round:boolean){
  if(t>=1)return;
  const wave=Math.sin(Math.PI*t);
  c.beginPath();
  switch(art){
    case 'linocut': { // Stagger the short cuts from the rim outwards.
      const tips=round?19:9;
      for(let i=0;i<tips;i++){
        const d=Math.min(1,Math.max(0,1.35*t-(i%3)*.175));
        if(round){
          const a=(i-.5)*Math.PI*2/tips;
          c.moveTo(0,0);c.arc(0,0,1.45*d,a,a+Math.PI*2/tips);c.closePath();
        }else c.rect(-1+2*i/tips,-1,2/tips,1+d);
      }
      break;
    }
    case 'canvas': { // Petals open with a slight turn and settle back.
      const bloom=.58+.42*t+.16*wave;
      if(round)c.rotate(-.16*wave);
      c.scale(round?bloom:1,bloom);
      return;
    }
    case 'charcoal': // Uneven edge of a dry brush.
      c.moveTo(-1,-1);c.lineTo(1,-1);
      for(let i=0;i<=24;i++)c.lineTo(1-i/12,-1+2*t+wave*(.12*Math.sin(i*7)+.22*(i/12-1)));
      c.closePath();
      break;
    case 'paper': // Two folds open symmetrically around the centre.
      c.moveTo(-t,-1);c.lineTo(t,-1);c.lineTo(t+.12*wave,1);c.lineTo(-t-.12*wave,1);c.closePath();
      break;
    case 'patina': // A sweep around the dial or along the brass lip.
      if(round){c.moveTo(0,0);c.arc(0,0,1.45,-Math.PI/2,Math.PI*(2*t-.5));c.closePath();}
      else c.rect(-1,-1,2*t,2);
      break;
    case 'block': { // Two successive impressions and a small press.
      const press=t<.36?.82:t<.72?1.06:1;
      c.scale(round?press:1,press);
      return;
    }
    case 'pencil': // Interleaved pencil strokes, not a solid wipe.
      for(let i=0;i<27;i++){
        const d=Math.min(1,Math.max(0,1.55*t-.55*((i*11)%27)/26));
        c.rect(-1+i*2/27,i%2?1-2*d:-1,2/27,2*d);
      }
      break;
    case 'fantasy': { // The lantern flares once, then glows steadily.
      const flame=.68+.32*t+.26*wave*wave;
      c.scale(flame,flame);
      return;
    }
    default:return;
  }
  c.clip();
}

export function stampLight(c:CanvasRenderingContext2D,sheet:HTMLCanvasElement,
  stamps:ReturnType<typeof lampStamp>[],scene:Scene,frame:Frame,art:ArtStyle,progress?:number[]){
  const cell=sheet.width/3;
  stamps.forEach(({x,y,type,reach,fit},k)=>{
    const {level,color}=frame.lights[scene.lights[k].id];
    const alpha=Math.min(1,level/100);
    if(type<0||!alpha)return;
    const r=reach*c.canvas.width;
    c.save();
    c.globalAlpha=Math.sqrt(alpha);
    c.translate(x*c.canvas.width,y*c.canvas.height);
    if(fit[0]) {
      c.transform(fit[0]*c.canvas.width,fit[0]*fit[2]*c.canvas.height,0,fit[1]*c.canvas.height,0,0);
      if(type===2)c.rotate(-22*Math.PI/180);
    } else c.scale(r,r);
    reveal(c,art,progress?.[k]??1,type===0||type===3);
    const sx=type%3*cell,sy=Math.floor(type/3)*cell;
    if(color){
      // Reuse the tinted aperture while the weather or switch is moving.
      if(stamps[k].tint?.color!==color){
        const tile=document.createElement('canvas');
        tile.width=tile.height=cell;
        const ctx=tile.getContext('2d')!;
        ctx.drawImage(sheet,sx,sy,cell,cell,0,0,cell,cell);
        ctx.globalCompositeOperation='source-in';
        ctx.fillStyle=color;
        ctx.fillRect(0,0,cell,cell);
        stamps[k].tint={color,cell:tile};
      }
      c.drawImage(stamps[k].tint!.cell,-1,-1,2,2);
    }else c.drawImage(sheet,sx,sy,cell,cell,-1,-1,2,2);
    c.restore();
  });
}

export function inkShader(count:number){
  const lights=Array.from({length:count},(_,i)=>i);
  return `
    uniform highp sampler2D printedGlass;
    uniform vec3 ink;
    uniform vec2 beamOffset[${count||1}];
    vec3 printed(vec2 uv,vec3 pigment,vec2 sunlight) {
      sunlight.g=texture(printedGlass,uv).a;
      float level=sunlight.r*mix(t,1.,sunlight.g)*power[0].r;
      vec3 exposure=mix(vec3(ink.r*.94,ink.r*.965,ink.r),vec3(1.),min(level,1.));
      ${lights.map(k=>`{
        vec3 watts=power[${k+1}];
        float incident=texture(beam${k},uv+beamOffset[${k}]).r*ink.b*(1.-sunlight.g);
        float band=floor(min(1.,sqrt(max(incident,0.)))*ink.g+.45)/ink.g;
        exposure+=watts*band*vec3(.37,.40,.45);
      }`).join('')}
      return pigment*min(exposure,vec3(1.09,1.055,1.025));
    }`;
}
