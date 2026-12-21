// SPDX-License-Identifier: AGPL-3.0-only
// Only inspect new model proposals, never saved edits or motor assignments.
// The inner edges of adjoining panes must continue through the view, even
// where the scenery changes from a wall or fence to the sky above it.
function interrupted(a,b,{data,info:{width,height}}) {
  const [tl,tr,br,bl]=a, [ul,ur,lr,ll]=b;
  const span=Math.min(br.y-tr.y,ll.y-ul.y);
  const narrow=Math.min(tr.x-tl.x,br.x-bl.x,ur.x-ul.x,lr.x-ll.x);
  if(span*height<40 || narrow*width<12 || Math.abs(tr.y-ul.y)>.07*span ||
     Math.abs(br.y-ll.y)>.07*span || [ul.x-tr.x,ll.x-br.x].some(g=>g<0 || g>.22*narrow))
    return false;

  const top=Math.max(tr.y,ul.y), bottom=Math.min(br.y,ll.y);
  const at=(p,q,y)=>width*(p.x+(q.x-p.x)*(y-p.y)/(q.y-p.y));
  // Follow the perspective of both sides. A sill, leaf or crossing branch
  // can obscure a few scanlines, but cannot supply a sustained upright edge.
  const tracks=Math.max(1,Math.round(width*Math.max(ul.x-tr.x,ll.x-br.x)));
  const hits=new Uint8Array(tracks+5);
  let gap=0;
  for(let band=0;band<8;band++) {
    hits.fill(0);
    for(let i=0;i<10;i++) {
      const y=top+(bottom-top)*(band+(i+.5)/10)/8;
      const offset=Math.floor(y*height)*width;
      const left=at(tr,br,y), right=at(ul,ll,y);
      // Count repeated support on the same upright. Scattered high contrast
      // (e.g. leaves) on different columns is not a continuous edge.
      for(let j=0;j<hits.length;j++) {
        const x=Math.round(left+(right-left)*Math.min(1,Math.max(0,(j-2)/tracks))
          +Math.min(0,j-2)+Math.max(0,j-2-tracks));
        if(x>0 && x<width-1 && Math.abs(data[offset+x+1]-data[offset+x-1])>=20)hits[j]++;
      }
    }
    gap=hits.some(n=>n>=6)?0:gap+1;
    if(gap>=2)return true;
  }
  return false;
}

export async function continuousPanes(image, panes, sharp, refine) {
  if(!panes.length || (!refine && panes.length<2))return panes;
  const pixels=await sharp(image).resize(1536,1536,{fit:'inside',withoutEnlargement:true})
    .removeAlpha().greyscale().raw().toBuffer({resolveWithObject:true});
  const result=panes.slice();
  for(const left of [...panes].sort((a,b)=>a.frame[0].x-b.frame[0].x)) {
    let index=result.indexOf(left);
    if(index<0)continue;
    for(;;) {
      const a=result[index];
      const right=result.find(b=>b!==a && interrupted(a.frame,b.frame,pixels));
      if(!right)break;
      const frame=[a.frame[0],right.frame[1],right.frame[2],a.frame[3]];
      const holes=[...a.holes,...right.holes];
      if(holes.length>24)break;
      const plain=p=>p.visible.length===1 && JSON.stringify(p.visible[0])===JSON.stringify(p.frame);
      const visible=plain(a) && plain(right) ? [frame] : [...a.visible,...right.visible];
      if(visible.length>12)break;
      const merged={...a,frame,visible,holes};
      result[index]=merged;
      result.splice(result.indexOf(right),1);
      index=result.indexOf(merged);
    }
  }
  if(!refine)return result;
  const {data,info:{width,height}}=pixels;
  return result.map(pane=>refine(pane,index=>data[index],width,height));
}
