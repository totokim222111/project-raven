import {emplacements} from '../content/emplacements.mjs';
import {stageList} from '../content/stages.mjs';
import {displayMeters,worldMeters} from '../engine/space.mjs';

const tidal=stageList.find(s=>s.setting?.style==='tidal');
const emplacement=(id,type,x,z,yaw=0,options={})=>({id,type,x:worldMeters(x),z:worldMeters(z),altitude:0,emplacement:{yaw,...options}});

export function turretTestStage(kinds=Object.keys(emplacements),{extras=false,seed=101}={}){
  const center=[
    emplacement('range-EG','EG',0,145),
    emplacement('range-EF','EF',-130,185,.60),
    emplacement('range-ES','ES',170,270,-.56),
    emplacement('range-EM','EM',-210,225,.75),
    emplacement('range-EL','EL',215,165,-.91),
    emplacement('range-ER','ER',0,-645,Math.PI),
    emplacement('range-ER-heavy','ER',240,-790,-2.85,{ammo:'heavy'}),
  ].filter(u=>kinds.includes(u.type));
  const group=(team)=>({group:{id:'range-salvo',team}});
  const demonstrations=extras?[
    emplacement('salvo-a1','EF',490,140,0,group('A')),emplacement('salvo-a2','EF',510,140,0,group('A')),
    emplacement('salvo-b1','EF',470,155,0,group('B')),emplacement('salvo-b2','EF',530,155,0,group('B')),
    emplacement('covered','EM',-520,220,0,{cover:{openWhen:{seconds:5},seconds:.6},optionalReward:0}),
  ].filter(u=>kinds.includes(u.type)):[];
  return {id:'turret-range',episode:0,seed,emplacementTest:true,title:'포대 시험장',place:'시험장 · 평지',area:'RANGE',
    start:{x:0,z:0},limits:{x:1350,z:1450,ceiling:230},
    setting:tidal.setting,flightArt:tidal.flightArt,openingArt:'./assets/art/raven-stage01.webp',
    field:{road:{points:[]}},fragile:{props:[]},
    structures:[],blocks:[],ramps:[],relief:[],venues:[],gallery:[],features:[],landmarks:[],zones:[],patrols:[],radio:{},
    checkpoints:extras?[{id:'range-checkpoint',x:500,z:-45,height:0,safeRadius:18}]:[],
    services:extras?[{id:'range-supply',name:'시험 보급',x:480,z:0,height:0,radius:16,vertical:16,
      seconds:.8,repair:1,hands:1,shoulders:1}]:[],
    emplacementRestZones:extras?[{id:'range-duel',x:-520,z:25,range:20}]:[],
    emplacementGroups:extras?{'range-salvo':{order:['A','B'],interval:3}}:{},
    enemies:emplacements,waves:[{id:'turret-range',when:{start:true},site:{x:0,z:0},
      objective:'포대 시험',units:[...center,...demonstrations]}],
    win:{seconds:Infinity},reward:0,bounties:{},objectives:[],
    mission:{init(){},contractId:'turret-range',emplacementCeasefire:r=>extras&&r.time>=9&&r.time<11}};
}

export function turretTestFromQuery(query){
  if(query.get('dev')!=='1'||query.get('stageTest')!=='1'||query.get('stage')!=='turret-range')return null;
  const selection=query.get('turrets');
  const kinds=selection==null?undefined:selection.toUpperCase().split(',');
  return turretTestStage(kinds,{extras:query.get('extras')==='1'});
}

// TURRET-VISUAL: the hangar's 「포대 시험장」 rows (training list). `all` places every kind; a kind places only its
// own emplacements (ER: the fast round and the heavy round). Same data and route as the dev URL, without the extras
// (their checkpoint and supply would write a campaign checkpoint).
export const turretRangeKinds=['EG','EF','ES','EM','EL','ER'];
const notes={EG:'예광 3점사',EF:'근접신관',ES:'유도 4연장',EM:'고각 유탄',EL:'충전 레이저',ER:'고속탄 · 중탄'};
const span=s=>Math.round(displayMeters(s.minRange))+'~'+Math.round(displayMeters(s.volley.reach))+' m';
export function turretRangeRow(key){
  if(key==='all')return {key,label:'포대 시험장 · 6종',value:'시험장 · 평지 · 보상 없음'};
  const s=emplacements[key];
  return {key,label:key+' '+s.name,value:notes[key]+' · '+span(s)};
}
export function turretRangeStage(key){
  const kinds=key==='all'?turretRangeKinds:[key];
  return {...turretTestStage(kinds),turretRangeKey:key};
}
export function turretRangeChecks(key){
  const kinds=key==='all'?turretRangeKinds:[key];
  return kinds.map(k=>k+' '+emplacements[k].name+' · '+notes[k]+' · '+span(emplacements[k]));
}
