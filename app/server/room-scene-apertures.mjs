// SPDX-License-Identifier: AGPL-3.0-only
// Segment the connected face under a tap, not the whole fixture. A bright
// opening, a dark opening and a dark opening edged in ink can all occur on
// the same day image. Test either polarity at several contrast levels.
function opening(gray,w,h,lamp,automatic) {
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
  const seed=gray[cy*w+cx];
  let trial=0,best;
  // On a painted shade the inside can be lighter than the ink outline
  // AND darker than the surrounding wall. Both one-sided floods then leak.
  // Only retry a missed opening, keeping existing successful fits stable.
  for(const delta of [24,36,52,76,108,148])for(const sign of [1,-1])measure(delta,sign);
  if(!best)for(const delta of [18,24,32,40])measure(delta,0);
  function measure(delta,sign) {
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
    function visit(index,j) {
      if(seen[j]===trial)return;
      seen[j]=trial;
      if(sign ? sign*(gray[index]-threshold)<=0 : Math.abs(gray[index]-seed)<=delta)queue[n++]=index;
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

// Automatic inference is opt-in only for an unclassified new mark. Preserve
// a diffuse globe, explicit user correction or unsupported indirect emitter.
export async function fitApertures(scene,master,sharp,automatic=false) {
  const lamps=scene.lights.filter(l=>l.glow && (automatic || l.anchor?.shade.length && l.anchor.target));
  if(!lamps.length)return;
  const {data:gray,info:{width,height}}=await sharp(master).removeAlpha().greyscale().raw().toBuffer({resolveWithObject:true});
  if(width!==scene.width || height!==scene.height)throw Error('master');
  for(const lamp of lamps) {
    let fit=opening(gray,width,height,lamp,automatic);
    // A legacy ceiling pin often marked the shade centre. Check immediately
    // below it for a shallow, centred opening before treating it as a globe.
    if(!fit && automatic && lamp.direction===null && lamp.y<.2) {
      const probe={...lamp,y:lamp.y+.85*lamp.radius*width/height};
      const rim=opening(gray,width,height,probe,true);
      if(rim && rim.b*height<rim.a*width*.4 && Math.abs(rim.x-lamp.x)<rim.a*.4 &&
        rim.y>lamp.y && rim.y-lamp.y<1.6*lamp.radius*width/height)fit=rim;
    }
    if(!fit)continue;
    lamp.x=fit.x;lamp.y=fit.y;
    lamp.glow[0]=fit.a;lamp.glow[1]=fit.b;lamp.glow[2]=fit.shear;
    if(automatic)lamp.direction??=0;
  }
}
