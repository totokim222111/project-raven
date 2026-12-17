import {booth} from '../content/campaign/transmissions.mjs';

const voicesByName=new Map(Object.entries(booth).map(([id,[name]])=>[name,id]));
voicesByName.set('검역관의 기록','log');
const individualFaces=new Set(['log','deckhand','tower','survivor','convoy','warden',
  'intercept-contact','intercept-sector','intercept-patrol','intercept-armor','intercept-loss']);

export function radioSpeaker(name,face){
  return voicesByName.get(name)??face;
}

export function radioPortrait(speakerId,original){
  return individualFaces.has(speakerId)?'./assets/radio/'+speakerId+'.webp':original;
}

export function stageTransmission(stage,key){
  const line=stage.radio[key];if(!line)return null;
  const [speaker,text,face,hostile,id,mood]=line,ep=String(stage.episode).padStart(2,'0');
  return {key,speaker,text,face,hostile,takeId:id??ep+'-'+key,...(mood&&{mood})};
}

export function waypointTransmission(stage,wave){
  const a=wave.approach,ep=String(stage.episode).padStart(2,'0'),number=String(stage.waves.indexOf(wave)+1).padStart(2,'0');
  return {id:wave.id,name:a.name,text:a.order,takeId:ep+'-course-'+number,pos:{x:a.x,y:a.height,z:a.z}};
}

// Dynamic on-site reports contain authored Korean place names. Their address
// stays the same across checkpoints and builds and changes with the spoken line.
export function fieldTake(speakerId,text){
  let hash=0xcbf29ce484222325n;
  for(let i=0;i<text.length;i++)hash=BigInt.asUintN(64,(hash^BigInt(text.charCodeAt(i)))*0x100000001b3n);
  return 'field-'+speakerId+'-'+hash.toString(36);
}
