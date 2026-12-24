// The baked surroundings of one chapter, cut from the sheet it shares with nine others (tools/probe_sheets.py).
import * as T from 'three';

/** Calls done(texture) once the picture is cut. The texture may be disposed at any time before or after that. */
export function probeView(episode,done,manager){
  const at=(episode-1)%10,url='./assets/flight/tide/probes'+Math.floor((episode-1)/10)+'.webp';
  const paper=document.createElement('canvas');paper.width=512;paper.height=256;
  const view=new T.CanvasTexture(paper);
  view.name='dock reflections '+episode;view.flipY=false;view.minFilter=T.LinearMipmapLinearFilter;
  new T.ImageLoader(manager).load(url,image=>{
    paper.getContext('2d',{willReadFrequently:true}).drawImage(image,-512*(at%2),-256*Math.floor(at/2));
    view.needsUpdate=true;done(view);
  });
  return view;
}
