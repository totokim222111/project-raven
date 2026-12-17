import {radioPortrait,radioSpeaker} from '../engine/radio-voice.mjs';
import {portraits} from './script.mjs';

const root='./assets/radio/';
const defaults=new Set(portraits.defaults);
const legacy={
  'raven-spam':'intercept-contact','raven-derived-llama':'intercept-contact',
  'raven-saw-shrimp':'shrimp','raven-clippy':'clippy','raven-demis':'intercept-contact',
  'raven-muse':'muse','raven-sonnet':'sonnet','raven-claude':'claude','raven-midjourney':'midjourney','raven-sd':'sd'
};

export const originalPortrait=face=>defaults.has(face)?root+face+'.webp':null;

export function radioArt(speaker,face,mood){
  if(!face||face==='raven-narrator')return {image:null};
  const crop=portraits.tiles[face+'--'+mood];
  if(crop)return {image:root+'raven-moods.webp',crop};
  const fallback=legacy[face]??(face.startsWith('raven-')&&face!=='raven-handler'?'intercept-contact':face);
  return {image:originalPortrait(face)??radioPortrait(radioSpeaker(speaker,fallback),root+fallback+'.webp')};
}

export function setReturnPortrait(element,call){
  element.hidden=false;
  element.style.backgroundImage='url("'+(call.image??root+'raven-handler.webp')+'")';
  if(call.crop){
    const [x,y,w,h]=call.crop,[width,height]=portraits.size;
    element.style.backgroundSize=100*width/w+'% '+100*height/h+'%';
    const percent=(start,extent)=>extent?100*start/extent:0;
    element.style.backgroundPosition=percent(x,width-w)+'% '+percent(y,height-h)+'%';
  }else{
    element.style.backgroundSize='cover';
    element.style.backgroundPosition='center';
  }
}
