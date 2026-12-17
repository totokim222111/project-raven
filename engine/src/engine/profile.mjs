import {frames, upgrades, upgradeCap, upgradeCost} from '../content/frames.mjs';
import {defaultBindings,readBindings} from './bindings.mjs';
export const profileKey='super-ai-wars.gulf-sortie.v1';
const fresh=scanner=>({version:1,frame:'luna',credits:600,levels:{},clears:0,best:null,muted:false,haptics:true,quality:'auto',xrProfile:'auto',hudBrightness:'standard',warningLevel:'all',vrCloseTurn:'direct',campaign:{completed:[],records:{},affinity:{},flags:{}},optics:'standard',bindings:defaultBindings(scanner),lastReward:'',paidRuns:[]});
const safeInt=(v,min,max,fallback)=>Number.isSafeInteger(v)?Math.min(max,Math.max(min,v)):fallback;
export function loadProfile(storage,scanner=false) {
  const d=fresh(scanner);
  try {
    const v=JSON.parse(storage.getItem(profileKey));
    if(!v || v.version!==1) return d;
    if(Object.hasOwn(frames,v.frame)) d.frame=v.frame;
    if(['auto','pcvr','standalone'].includes(v.xrProfile))d.xrProfile=v.xrProfile;
    if(v.vrCloseTurn==='gentle')d.vrCloseTurn='gentle';
    if(['low','standard','high'].includes(v.hudBrightness))d.hudBrightness=v.hudBrightness;
    if(['all','normal','minimal'].includes(v.warningLevel))d.warningLevel=v.warningLevel;
    d.credits=safeInt(v.credits,0,99999999,d.credits); d.clears=safeInt(v.clears,0,999999,0);
    d.best=Number.isFinite(v.best)&&v.best>0?v.best:null; d.muted=v.muted===true;d.haptics=v.haptics!==false;
    d.quality=['auto','high','low'].includes(v.quality)?v.quality:'auto';d.lastReward=typeof v.lastReward==='string'?v.lastReward:'';
    d.paidRuns=Array.isArray(v.paidRuns)?[...new Set(v.paidRuns.filter(id=>typeof id==='string'&&id.length))]:[];
    if(d.lastReward&&!d.paidRuns.includes(d.lastReward))d.paidRuns.push(d.lastReward);
    const journal=v.campaign??{};
    d.campaign.completed=Array.isArray(journal.completed)?[...new Set(journal.completed.filter(n=>Number.isInteger(n)&&n>=1&&n<=15))]:[];
    if(!v.campaign&&d.clears)d.campaign.completed=[1];
    for(const ep of d.campaign.completed){
      const r=journal.records?.[ep];
      if(!r||!Number.isFinite(r.best)||r.best<=0||!Number.isFinite(r.last)||r.last<=0)continue;
      d.campaign.records[ep]={best:r.best,last:r.last,clears:safeInt(r.clears,1,999999,1),
        frame:Object.hasOwn(frames,r.frame)?r.frame:null,kills:safeInt(r.kills,0,999999,0),reward:safeInt(r.reward,0,99999999,0)};
    }
    for(const id of Object.keys(frames))if(Number.isInteger(journal.affinity?.[id]))d.campaign.affinity[id]=safeInt(journal.affinity[id],0,1000,0);
    for(const [key,val] of Object.entries(journal.flags??{}))if(val===true&&/^[a-z]+(-[a-z]+)*$/.test(key))d.campaign.flags[key]=true;
    d.bindings=readBindings(v.bindings,scanner);
    if(['soft','standard','bold'].includes(v.optics))d.optics=v.optics;
    for(const id of Object.keys(frames)) for(const key of Object.keys(upgrades)) {
      const n=safeInt(v.levels?.[id]?.[key],0,upgradeCap,0);
      if(n) (d.levels[id]??={})[key]=n;
    }
  } catch {}
  return d;
}
export function saveProfile(storage,p){try{storage.setItem(profileKey,JSON.stringify(p));return true;}catch{return false;}}
export function buyUpgrade(profile,id,stat){
  if(!Object.hasOwn(frames,id)||!Object.hasOwn(upgrades,stat)) return false;
  const level=profile.levels[id]?.[stat]||0,cost=upgradeCost(level);
  if(level>=upgradeCap || profile.credits<cost) return false;
  (profile.levels[id]??={})[stat]=level+1;profile.credits-=cost;return true;
}
export function award(profile,run){
  if(run.status!=='won'||profile.lastReward===run.runId||profile.paidRuns?.includes(run.runId))return false;
  const paid=profile.paidRuns??(profile.paidRuns=profile.lastReward?[profile.lastReward]:[]);
  const ep=run.stage?.episode,book=profile.campaign,elapsed=run.time+(run.retryTime??0);
  if(ep&&book){
    if(!book.completed.includes(ep)){book.completed.push(ep);const frame=run.frame?.id;if(frame)book.affinity[frame]=(book.affinity[frame]??0)+5;}
    if(Number.isFinite(elapsed)&&elapsed>0){
      const records=book.records??(book.records={}),old=records[ep];
      records[ep]={best:Math.min(old?.best??elapsed,elapsed),last:elapsed,clears:(old?.clears??0)+1,
        frame:run.frame?.id??null,kills:run.kills??0,reward:run.reward};
    }
    for(const [key,state] of Object.entries(run.story?.flags??{}))if(state&&(key!=='pod-consent'||!run.units.some(u=>u.faction==='neutral'&&u.hp===0))&&['grok-joined','qwen-joined','sonnet-link','pod-consent','claude-link'].includes(key))book.flags[key]=true;
  }
  paid.push(run.runId);profile.credits+=run.reward;profile.clears++;profile.lastReward=run.runId;
  if(!profile.best||elapsed<profile.best)profile.best=elapsed;
  return true;
}

// Repeated result screens and two open copies of the same checkpoint share one settlement.
export function settleAward(storage,profile,run){
  if(run.status!=='won')return false;
  const latest=loadProfile(storage);
  if(latest.paidRuns.some(id=>!profile.paidRuns.includes(id))){
    profile.credits=latest.credits;profile.clears=latest.clears;profile.best=latest.best;
    profile.lastReward=latest.lastReward;profile.paidRuns=latest.paidRuns;profile.campaign=latest.campaign;
  }
  if(latest.paidRuns.includes(run.runId))return true;
  award(profile,run);
  return saveProfile(storage,profile);
}
