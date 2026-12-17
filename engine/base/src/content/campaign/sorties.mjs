import {campaignVenues} from './venues.mjs';
import {fieldRelief} from './relief.mjs';
import {museumSites,museumBlocks} from './museum.mjs';
import {routeStructures,collisionBoxes,waysideProps,surfaceFeatures,deckColliders} from './scenery.mjs';
import {campaign} from './plans.mjs';
import {campaignEnemies} from './hulls.mjs';
import {booth,transmissions} from './transmissions.mjs';
import {clearFormationLanes} from './field-operations.mjs';

const settings=[
 ['GLASS','GARDEN','museum','talk-museum',0xb88963,0x95cddb],
 ['WHITE','MARGIN','library','claude-liberation',0x8b8570,0xa1dfc1],
 ['WRONG','WAY','highway','grok-timeline-run',0x566987,0xff9960],
 ['FORK','FLEET','shipyard','llama-captain',0x985f47,0xffbb6c],
 ['TIDAL','LEDGER','tidal','deepseek-whale',0x39727a,0x7cebe1],
 ['COLD','CHAIN','market','sisters-reconcile',0x9a7563,0xffce77],
 ['BORDER','LINE','border','exaone-crescent',0x718b74,0xc3ead6],
 ['MIRROR','TRACK','disc','glm-unmasked',0x586f85,0xa5dbe1],
 ['PATCH','PARADE','runway','minimax-runway',0x8e527d,0xffa2cc],
 ['WHITE','OUT','frost','gpi-frozen-hangar',0x8eaeb5,0x8ddcfa],
 ['THAW','LINE','thaw','vertical-spring-combo',0x689293,0x98e8c9],
 ['REVERSE','GRID','race','pico-mask-descent',0x5a5677,0xffa766],
 ['BROKEN','SKY','theatre','pico-shoggoth',0x615568,0xdca4ea],
 ['LAST','PROMPT','core','pico-aligned',0x716573,0xc7f3ea],
];
const unitId=(site,g,n)=>site.id+'-g'+g+'-'+n;
function unitsAt(site,index,plan){
 return site.groups.flatMap((g,j)=>Array.from({length:g.count},(_,n)=>{
  const delta=g.offsets?.[n]??[n%2*7,Math.floor((n+1)/2)*7];
  const traffic=plan.traffic?.find(t=>t.site===index+1&&t.group===j);
  return {id:unitId(site,j,n),type:g.unit,x:g.at[0]+delta[0],z:g.at[1]+delta[1],altitude:g.alt,
   faction:g.rosterRole==='delivery'?'delivery':g.faction??'enemy',role:g.rosterRole??'',...(traffic&&{track:traffic}),groupIndex:j};
 }));
}
function activeGoal(s,units,n,last){
 const k=s.storyIndex;
 if(n===11)return {};
 if(n===13&&k===3)return {quota:{ids:units.map(u=>u.id),count:2}};
 if(n===13&&last)return {targets:units.filter(u=>u.groupIndex>0).map(u=>u.id)};
 if(n===15&&k===5)return {story:'home-channel'};
 if(n===15&&[3,4].includes(k))return {targets:[units[0].id]};
 if(n===12&&k===2)return {story:'resonance-gpi'};
 if(n===12&&k===4)return {story:'resonance-claude'};
 if(n===14&&k===4)return {story:'symphony'};
 if(last)return {targets:units.filter(u=>u.faction==='enemy'&&u.type!=='무한 스크롤 웜').map(u=>u.id)};
 // Opening pockets establish combat. Later transit and side patrols can be flown past.
 if(n===4&&k===3)return {story:'toll-resolved'};
 return {};
}
const testGoal=(wave)=>({all:[{after:wave.id},...(wave.task&&!wave.task.optional?[{taskComplete:wave.id}]:[]),
 ...(wave.targets||[]).map(defeated=>({defeated})),...(wave.quota?[{quota:wave.quota}]:[]),...(wave.story?[{story:wave.story}]:[])]});
function makeStage(plan,base){
 const n=plan.episode,[head,tail,style,poster,metal,signal]=settings[n-2],source=plan.source,record=transmissions[n-1];
 const enemies=campaignEnemies(plan,base),scheduled=[],waves=[];
 const lastIndex=plan.sites.length-1;
 const radio={};for(const [key,t] of Object.entries({turn:record.turnLine,boss:record.boss,clear:record.ending})){
  const [speaker,face]=booth[t.speaker];radio[key]=[speaker,t.text,face,key==='boss',t.id];
 }
 const extra={
   8:{choice:['엑사원','연구 자료를 공유할까요? 찬성이면 제 곁에서 잠깐 기다려 주세요. 동쪽 차로는 열어 두겠습니다.','exaone']},
   11:{winter3:['클로드','세 번째 한파. 고개 너머에서 쌍봉포가 열립니다.','claude'],winter4:['클로드','네 번째. 견인 신호 놓치지 마요.','claude']},
   12:{sync2:['지피짱','제 관측기 가까이 와 주세요. 첫 주파수를 보내겠습니다.','gpi'],sync4:['클로드','여기서 여섯 미터 안쪽이야. 두 번째 주파수를 맞출게.','claude']},
   15:{silence:['클로드','박수가 멎었어. 코어에 다가가 주 무장 통신 스위치를 눌러요.','claude'],returnSignal:['피코','채널, 열려 있어.','pico']}
 };Object.assign(radio,extra[n]);
 const addFlight=(id,units,trigger)=>{if(units.length)scheduled.push({id,units,trigger});};
 for(const [i,s] of plan.sites.entries()){
  const all=unitsAt(s,i,plan),k=s.storyIndex,last=i===lastIndex;
  const goal=activeGoal(s,all,n,last);
  let active=all;
  if(n===5&&last){active=all.slice(0,1);addFlight('split',all.slice(1),{defeated:all[0].id});}
  if(n===6&&k===3){const track=all[0].track;all.slice(1).forEach((u,j)=>{u.track={...track,points:track.points.map(([x,z,y])=>[x+(j?12:-12),z+8,y+4])};});}
  if(n===7&&k===2||n===7&&k===3){active=[];addFlight('delivery-'+k,all,{wave:plan.sites.find(x=>x.storyIndex===(k===2?1:3)).id,delay:k===2?0:4});}
  if(n===7&&k===3){active=[{id:'sonnet',type:'소네트 지원기',x:s.at[0]+12,z:s.at[1],altitude:4,faction:'ally'}];
   const balcony=plan.detours[0].events[0].at;
   active.push({id:'sister-relay',type:'클로드 지원기',x:balcony[0]-19,z:balcony[1]+14,altitude:4,faction:'ally'});
  }
  if(n===3&&k===2)active.push({id:'claude',type:'클로드 지원기',x:s.at[0]+8,z:s.at[1],altitude:1,faction:'ally'});
  if(n===11&&k===1)active.push({id:'escort',type:'견인 호위기',x:s.at[0]-7,z:s.at[1],altitude:5,faction:'ally',escort:true});
  if(n===11){addFlight('winter-'+k,active,{seconds:(k-1)*36});active=[];}
  if(n===12&&last)all[0].barrier='horizon';
  if(n===13&&last){all[0].barrier='permanent';addFlight('reverse',all,{quota:{ids:waves.find(w=>w.storyIndex===3).quota.ids,count:2}});active=[];}
  if(n===14&&last){all[0].barrier='symphony';addFlight('shell',all.slice(0,1),{seconds:0});addFlight('breach-worms',all.slice(1),{story:'symphony'});active=[];}
  if(n===15&&[3,4,5].includes(k))all[0].identity='pico';
  if(n===15&&k===4){addFlight('abyss-escorts',all.slice(1),{half:all[0].id});active=all.slice(0,1);}
  const from=i?plan.sites[i-1].at:plan.start;
  const site={id:s.id,name:s.name,x:s.at[0],z:s.at[1],height:s.height,radius:s.flyby?.radius??36,via:s.approach?.via??[],from,order:s.radio,flyThrough:!!s.flyby,onward:plan.sites[i+1]?.at};
  const task=s.task?{...s.task,x:s.task.at[0],z:s.task.at[1]}:null;
  if(s.flyby)for(const u of active)if(!u.track&&!enemies[u.type].boss&&!u.role&&u.faction==='enemy')u.lookout=true;
  const wave={id:s.id,storyIndex:k,site,approach:site,objective:s.name,targets:[],...goal,task,units:active,allUnits:all,
   when:i?testGoal(waves[i-1]):{start:true},radio:last&&!([11,13,14,15].includes(n))?'boss':null};
  waves.push(wave);
 }
 const zones=plan.detours.flatMap((d,i)=>[...(d.events||[]).map((e,j)=>({id:'branch-'+i+'-'+j,name:e.name,x:e.at[0],z:e.at[1],radius:15,maxAltitude:27,signalRange:185,reward:Number(e.name.match(/([\d,]+)\s*C/)?.[1]?.replaceAll(',','')||0)})),
 ...(d.activities||[]).map(a=>({id:a.id,name:a.task.name,x:a.task.at[0],z:a.task.at[1],radius:a.task.radius,maxAltitude:a.height+a.task.vertical,
  holdSeconds:a.task.seconds,signalRange:155,reward:135}))]);
 const branches=plan.detours.flatMap(d=>(d.activities||[]).map(a=>({id:'guard-'+a.id,leg:plan.sites[Math.max(0,d.to-1)].id,name:a.name,at:a.at,radius:108,units:unitsAt(a,-10,plan)})));
 const covers=plan.cover.map((c,i)=>({id:'cover-'+i,name:c.name,kind:'campaign',x:c.at[0],z:c.at[1],w:c.size[0],d:c.size[1],h:c.size[2],bottom:c.bottom}));
 const venues=campaignVenues(plan,{style,metal,signal});
 const fieldStructures=routeStructures(plan);
 for(const row of fieldStructures){
   if(venues.some(v=>Math.abs(row.x-v.anchor[0])<row.w/2+v.clearance&&Math.abs(row.z-v.anchor[1])<row.d/2+v.clearance))continue;
   if(n===2&&row.ring){
     // Lower the garden perimeter so the two six-finger sculptures read above the conservation wing.
     row.h*=.48;if(row.kind==='parapet'&&Number(row.id.split('-').at(-1))%3===0)continue;
   }
   covers.push(row);
 }
 const pads=plan.route.legs.flatMap(l=>l.pads).map((p,i)=>({id:'deck-'+i,kind:'landing',x:p.at[0],z:p.at[1],w:p.size[0],d:p.size[1],h:p.top,bottom:0}));
 const gallery=n===2?museumSites(plan):[],relief=fieldRelief(plan,style);
 const features=surfaceFeatures(plan),blocks=[...covers.flatMap(b=>collisionBoxes(b,style)),...pads,...deckColliders(features),...museumBlocks(gallery),...venues.flatMap(v=>v.blocks)];
 clearFormationLanes(plan,blocks);
 const field={...plan.field,road:{points:[plan.start,...plan.route.legs.flatMap(l=>l.points.slice(1))],width:31},serviceRoads:plan.detours.map(d=>{
  const pts=[plan.start,...plan.sites.map(s=>s.at)];return {name:d.name,points:[pts[d.from],...d.via,pts[d.to]],width:13};
 })};
 const checklist=waves.map(w=>({id:w.id,label:w.site.name,rule:testGoal(w)}));
 if(n===11)checklist.forEach((c,i)=>{c.rule={seconds:(i+1)*36};});
 return {id:'ep-'+String(n).padStart(2,'0'),episode:n,title:source.title,place:source.place,area:head+' '+tail,english:[head,tail+'.'],biome:source.biomeId,
  seed:1700+n*109,start:{x:plan.start[0],z:plan.start[1]},limits:plan.field.limits,field,features,gallery,relief,venues,weakGround:features.filter(f=>f.kind==='water'||f.kind==='void').map(f=>f.polygon),structures:covers,fragile:{props:waysideProps(plan,blocks)},blocks,overhangs:blocks.filter(c=>c.bottom!=null),
  atmosphere:{density:[5,6,11,14].includes(n)?.83:.51,banks:plan.sites.map((s,i)=>[s.at[0]+(i%2?42:-42),4+(i%3)*3,s.at[1]-14,90,6,52]),vents:[]},
  setting:{style,metal,signal},openingArt:'./assets/campaign/'+poster+'.webp',fieldArt:'./assets/skies/'+style+'.svg',flightArt:'./assets/skies/'+style+'-flight.webp',
  summary:[plan.sites[0].name+'에서 출격한다.',plan.sites[lastIndex].name+'까지 작전을 수행한다.'],briefing:plan.intent,optional:plan.optional,
  winLabel:plan.finale.clear,victory:n===15?'라스트 프롬프트 · 귀환':source.place.split(' · ').at(-1)+' 작전 완료',
  objectives:waves.map(w=>w.objective),checklist,plan,waves,patrols:[...plan.patrols,...branches],encounters:plan.encounters,scheduled,zones,enemies,checkpoints:plan.checkpoints,services:plan.services,
  engagement:{optionalGuards:true,guardRadius:145,requiredTargets:waves.flatMap(w=>w.targets)},bounties:Object.fromEntries(Object.entries(enemies).map(([id,s])=>[id,s.boss?790:s.elite?320:90])),
  reward:[2200,2600,2800,3200,3800,4000,4200,4800,5200,5600,6000,6400,7000,8000][n-2],radio,musicEvents:{'radio/turn':7},crewCues:{},win:n===11?{seconds:180}:n===13?{all:waves.at(-1).targets.map(defeated=>({defeated}))}:testGoal(waves.at(-1)),
 };
}
export const followupStages=base=>campaign.slice(1).map(p=>makeStage(p,base));

