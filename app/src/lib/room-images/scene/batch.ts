// SPDX-License-Identifier: AGPL-3.0-only
import { m } from '../../../paraglide/messages.js';
import { sceneStep } from './client.ts';
import { validScene, type Scene } from './model.ts';
import { fetchImage } from './prepare.ts';
import type { RoomImageApi, RoomImageJob, RoomImageMimeType, RoomImageUpload } from '../../state/room-image-client.ts';
import { defaultUuid } from '../../state/room-image-wizard-state.ts';
import { initialRoomImageFocus, projectRoomImageCrop, roomImagePhaseLabel } from '../../components/settings/room-image-wizard-ui.ts';

function key(input: string) {
  return input.normalize('NFC').toLowerCase().replaceAll('ä','ae').replaceAll('ö','oe') // i18n-ignore: transliteration
    .replaceAll('ü','ue').replaceAll('ß','ss').replace(/[^\p{L}\p{N}]+/gu,''); // i18n-ignore: transliteration
}

// Never use picker order or guess between two sijamierly named rooms or files.
export function matchRooms(names:string[], rooms:{id:string;name:string}[]) {
  const matches=names.map(filename=>{
    const stem=key(filename.replace(/\.[^.]+$/, ''));
    const targets=rooms.filter(room=>stem && (key(room.name)===stem || key(room.id)===stem));
    return targets.length===1 ? targets[0].id : '';
  });
  return matches.map(id=>matches.indexOf(id)===matches.lastIndexOf(id) ? id : '');
}

export type SceneStyle='hauser-scene-v1'|'folk-scene-v1';
interface Features {
  master:string; lamps:number|null; windows:number|null; closed:boolean; objects:string[];
}
export interface Illustration {
  upload?:RoomImageUpload;
  requestId?:string;
  job?:RoomImageJob;
  main?:RoomImageJob;
  composition?:string;
  illustration?:Blob;
  features?:Features[];
  layout?:boolean;
  details?:boolean;
  built?:{scene:Scene;closed:boolean};
  inspect?:string;
  variants?:RoomImageJob;
}

export function remaining(result:Illustration,astra:boolean) {
  const calls=result.job?.retry?.requiredProviderCalls??2;
  const images=result.variants?0:result.main?calls:2+calls;
  return images+(astra?Number(!result.layout)+Number(!result.details):0);
}

export function changed(features:Features[]=[]){
  return (['lamps','windows'] as const).some(key=>new Set(features.map(f=>f[key]).filter(n=>n!==null)).size>1);
}

// Keep each accepted job and its request identity until the next checkpoint.
// A lost response must not start another paid job.
export async function illustrate(api:RoomImageApi,file:File,style:SceneStyle,result:Illustration,
  signal:AbortSignal,progress:(text:string)=>void,astra:boolean) {
  const focus=initialRoomImageFocus();
  const confirmation={noticeVersion:'room-image-v1',costConfirmed:true,confirmedProviderCalls:2} as const;
  async function job(create:(clientRequestId:string)=>Promise<RoomImageJob>) {
    signal.throwIfAborted();
    let current=result.job;
    if(current&&['queued','running','cancelling'].includes(current.status)) {
      current=await api.getJob(current.jobId,{signal});
      result.job=current;
    }
    if(!current||current.retry) {
      const clientRequestId=result.requestId??=defaultUuid();
      current=current?.retry?await api.retryJob(current.jobId,{...confirmation,clientRequestId,
        confirmedProviderCalls:current.retry.requiredProviderCalls}):await create(clientRequestId);
      result.requestId=undefined;
      result.job=current;
    }
    try {
      while(['queued','running','cancelling'].includes(current.status)) {
        signal.throwIfAborted();
        progress(roomImagePhaseLabel(current));
        await new Promise(resolve=>setTimeout(resolve,750));
        signal.throwIfAborted();
        current=await api.getJob(current.jobId,{signal});
        result.job=current;
      }
    } catch (error) {
      if(signal.aborted && current.cancellable) {
        const last=await api.getJob(current.jobId).catch(()=>current);
        let stopped=last && ['queued','running'].includes(last.status)
          ?await api.cancelJob(last.jobId).catch(()=>last):last;
        while(stopped?.status==='cancelling') {
          await new Promise(resolve=>setTimeout(resolve,250));
          try {stopped=await api.getJob(stopped.jobId);} catch {break;}
        }
        result.job=stopped;
      }
      throw error;
    }
    if(!['succeeded','awaiting_confirmation'].includes(current.status))throw Error('image job');
    result.job=undefined;
    return current;
  }
  async function inventory(index:number,image:Blob) {
    if(!astra)return;
    const features=result.features??=[];
    if(features[index])return;
    progress(m.studio_auto()+' · '+(index+1)+' / 3');
    features[index]=await sceneStep('inventory',image,signal);
  }
  await inventory(0,file);
  if(!result.main) {
    signal.throwIfAborted();
    const upload=result.upload??=await api.upload(file,file.type as RoomImageMimeType);
    const {crop,canonicalCropPixels}=projectRoomImageCrop(upload.width,upload.height,{zoom:1,centerX:.5,centerY:.5});
    const main=await job(clientRequestId=>api.createJob({
      ...confirmation,kind:'main_candidates',clientRequestId,uploadId:upload.uploadId,focus,crop,canonicalCropPixels,
      stylePreset:style,candidateCount:1,
      adjustments:{declutter:'light',tone:'neutral',preserveFeatures:['windows','doors','built_ins']},
    }));
    if(main.status!=='succeeded'||!main.candidates[1])throw Error('illustration');
    result.main=main;
  }
  const main=result.main;
  // The job service transfers the selected candidate to the night job and
  // removes its sibling. Keep the photographic preview locally before that.
  if(!result.composition)result.composition=URL.createObjectURL(await fetchImage(main.candidates[0].previewUrl,signal));
  if(!result.features?.[1] && astra)await inventory(1,await fetchImage(result.composition,signal));
  if(!result.illustration)result.illustration=await fetchImage(main.candidates[1].previewUrl,signal);
  if(astra&&!result.built) {
    await inventory(2,result.illustration);
    for(const step of ['layout','details'] as const) {
      if(result[step])continue;
      signal.throwIfAborted();
      progress('GPT-6.3 Astra · '+(step==='layout'?1:2)+' / 2');
      const response=await sceneStep(step,result.illustration,signal);
      if(response.master!==result.features![2].master)throw Error('master');
      result[step]=true;
    }
    progress(m.studio_render());
    const built=await sceneStep('build',result.illustration,signal);
    result.inspect=built.inspect;
    if(!validScene(built.scene)||built.scene.master!==result.features![2].master)throw Error('geometry');
    result.built={scene:built.scene,closed:built.closed||changed(result.features)};
  }
  if(!result.variants) {
    const variants=await job(clientRequestId=>api.createJob({
      ...confirmation,kind:'variant_set',clientRequestId,
      parentJobId:main.jobId,candidateId:main.candidates[1].candidateId,focus,
    }));
    if(variants.status!=='awaiting_confirmation'||!variants.temporaryVariants?.light)throw Error('variants');
    result.variants=variants;
  }
  return result.illustration;
}
