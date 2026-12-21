// SPDX-License-Identifier: AGPL-3.0-only
import { opening } from './runtime-env.mjs';

// Automatic inference is opt-in only for an unclassified new mark. Preserve
// a diffuse globe, explicit user correction or unsupported indirect emitter.
export async function fitApertures(scene,master,sharp,automatic=false) {
  const lamps=scene.lights.filter(l=>l.glow && (automatic || l.anchor?.shade.length && l.anchor.target));
  if(!lamps.length)return;
  const {data:gray,info:{width,height}}=await sharp(master).removeAlpha().greyscale().raw().toBuffer({resolveWithObject:true});
  if(width!==scene.width || height!==scene.height)throw Error('master');
  const sample=index=>gray[index];
  for(const lamp of lamps) {
    let fit=opening(sample,width,height,lamp,automatic);
    // A legacy ceiling pin often marked the shade centre. Check immediately
    // below it for a shallow, centred opening before treating it as a globe.
    if(!fit && automatic && lamp.direction===null && lamp.y<.2) {
      const probe={...lamp,y:lamp.y+.85*lamp.radius*width/height};
      const rim=opening(sample,width,height,probe,true);
      if(rim && rim.b*height<rim.a*width*.4 && Math.abs(rim.x-lamp.x)<rim.a*.4 &&
        rim.y>lamp.y && rim.y-lamp.y<1.6*lamp.radius*width/height)fit=rim;
    }
    if(!fit)continue;
    lamp.x=fit.x;lamp.y=fit.y;
    lamp.glow[0]=fit.a;lamp.glow[1]=fit.b;lamp.glow[2]=fit.shear;
    if(automatic)lamp.direction??=0;
  }
}
