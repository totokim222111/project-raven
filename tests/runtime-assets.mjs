import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const load=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const moods=new Set(load('./portrait-moods.json'));
const {portraits}=load('../src/portrait-index.json');
const index=load('../assets/audio/radio/index.json');
const buffers=new Map();
export const hasMood=(face,mood)=>moods.has(face+'--'+mood);
export const hasPortrait=face=>portraits.defaults.includes(face);
export function hasTake(id){
  const take=index.takes['raven-'+id];
  if(!take)return false;
  const [i,offset,size]=take;
  if(!buffers.has(i)){
    const bank=index.banks[i];
    const raw=readFileSync(new URL('../assets/audio/radio/'+bank.file,import.meta.url));
    if(createHash('sha256').update(raw).digest('hex')!==bank.sha256)return false;
    buffers.set(i,raw);
  }
  const clip=buffers.get(i).subarray(offset,offset+size);
  return clip.length===size&&clip.toString('ascii',0,4)==='OggS';
}
