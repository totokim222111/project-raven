import reference from './reference.mjs';
import {frontalWeapon,phaseThresholds,weaponSignature} from './boss-weapons.mjs';
import {bossFlight,supportRack} from './boss-flight.mjs';

// Pigment, contrasting plating and instrument emission follow the campaign's original mech sheets.
const designs={
 midjourney:['galleon',0x8c498d,0xf0c478,0xffcdec,5.0,22,18,'barrage,sweep,rain'],
 sd:['easel',0x685779,0xc9ac98,0xee8cff,4.2,17,4,'laserTrain,barrage,rain'],
 leader:['screen',0xae4343,0xe1ac4e,0xffcf57,4.8,19,8,'barrage,laserTrain,sweep,rain,heal'],
 grok:['racer',0x424b70,0xb6becb,0xff777f,3.6,27,8,'sweep,barrage,missile,charge'],
 llama:['corsair',0x8a5544,0xe0ad52,0x83e5d4,5.3,18,8,'missile,charge,barrage,rain'],
 alpaca:['fork',0xbd8474,0xe5c385,0xffda8e,3.1,19,3,'barrage,charge,ring'],
 vicuna:['fork',0x526179,0x90b5bb,0x80e6fa,2.9,26,16,'laserTrain,charge,barrage'],
 koala:['fork',0x64645a,0xaea38c,0xffb071,3.5,16,2,'mortar,charge,missile'],
 deepseek:['whale',0x376779,0xb9d6cf,0x62f1fb,6.0,20,13,'sweep,laserTrain,missile,rain'],
 qwen:['crown',0x8a6d98,0xe5bc71,0xc4f5ff,4.1,25,17,'charge,barrage,ring,sweep'],
 muse:['prism',0x4061a6,0xe3b755,0x75efff,4.2,22,18,'sweep,ring,missile,rain'],
 mistral:['rapier',0xa54d3b,0xddae5d,0xffdf93,3.8,27,9,'charge,barrage,ring,missile'],
 hyperclova:['bastion',0x497750,0xb8c99a,0xb5ff90,4.8,17,2,'laserTrain,heal,mortar,ring'],
 glm:['mirror',0x67808b,0xe7d8c3,0x9ce9f1,4.6,18,4,'charge,sweep,rain,laserTrain'],
 kimi:['crescent',0x6c6574,0xe5ddce,0xc2c9ff,3.9,24,22,'barrage,heal,missile,sweep'],
 minimax:['seam',0xc56c9a,0xf7c7bf,0xff8ede,4.1,25,10,'laserTrain,charge,sweep,rain'],
 camel:['camel',0x94c4d2,0xdce7d9,0x81e6ff,5.1,16,0,'sweep,missile,ring,rain,heal'],
 jepa:['orbit',0x303443,0xc0a05b,0xffc469,4.8,23,18,'laserTrain,rain,ring,charge'],
 mask:['mask',0xc0cace,0xe6c78e,0x7af3db,4.6,23,15,'sweep,barrage,mortar,ring'],
 shoggoth:['abyss',0x433956,0xa69db3,0xc79eff,6.1,17,10,'sweep,missile,rain,laserTrain'],
 core:['core',0xc4ddd8,0xe3c699,0x8df6dc,1.1,0,2,''],
 heart:['heart',0xad486b,0xe8b6a8,0xff679b,1.95,20,9,'laserTrain,mortar,missile,heal'],
};
const infantry={
 '노이즈 블롭':['lens',0xb378a8,0xdeb988,0xeeafe5], '탈옥 봇':['crawler',0x7a767a,0xbd9f7d,0xffa460],
 '블루체크 드론':['wing',0x537eaa,0xbbd1da,0x7be7ff], '그록 봇':['runner',0x505572,0xb8b7c7,0xff9595],
 '파생 라마':['crawler',0xa47c62,0xe0ba82,0xffbc6d], 'MoE 익스퍼트 드론':['wing',0x387d88,0xa1d4cf,0xaaf4e8],
 '증류 미니':['crawler',0x4d7990,0xb9cdd1,0x74e7ef], '메타 AI DM 봇':['lens',0x5777b1,0xc4c4af,0x8ccafa],
 '수프 배달 드론':['parcel',0xe78855,0xe6d59f,0xffcf62], '쿠키 동의 배너 드론':['parcel',0x6f9781,0xcac8a2,0xadf4a0],
 '맞춤법 검사기':['runner',0x518166,0xccca9e,0xe9fba1], '프록시 봇':['lens',0x667f90,0xd5c9d0,0x7ce6ff],
 '스크래퍼 봇':['crawler',0x7d6886,0xb9b4b5,0xffb1dc], '예측 큐브':['cube',0x5b8799,0xccdedb,0xb8f3ff],
 '마스크 패치 드론':['wing',0x718b9b,0xe1e5d9,0x8dd8ff], '무한 스크롤 웜':['worm',0x67516e,0xb2a2ae,0xf5a4bb],
 '좋아요 드론':['lens',0xa4657d,0xe8cab7,0xff97ad], '알림 배지 봇':['runner',0xa45d59,0xd6b29b,0xffaf76],
};
export const hullDesigns={'observatory-relay':{shape:'parcel',paint:0x46636b,trim:0xc8d8cc,light:0x85f0d5,radius:1.45}};
export function castUnit(types,sp,episode,frame){
 const base=types[sp.type];
 if(sp.lineCaptain&&base?.lineCaptain)return base.lineCaptain;
 if(sp.winterScreen&&base?.winterScreen)return base.winterScreen;
 if(base?.forkEcho&&sp.role==='projection'&&sp.forkedBy)return base.forkEcho;
 if(episode===13&&base?.intercept&&sp.track?.loop&&sp.faction==='enemy'&&sp.groupIndex>0)return base.intercept;
 const relay=(episode===12&&(frame==='luna'&&sp.type==='옴니 솔'||frame==='opus'&&sp.type==='아티팩트 오퍼스 5.5'))||
  episode===8&&frame==='elysion'&&sp.type==='트라이-윙 엘리시온 EXAONE 4'||episode===7&&frame==='opus'&&sp.id==='sister-relay';
 return relay?{...base,model:'observatory-relay',name:episode===8?'원격 연구 포드':'원격 관측 중계기',relay:true,radius:1.45}:base;
}
for(const [id,[shape,paint,trim,light,radius]] of Object.entries(designs))hullDesigns['rival-'+id]={id,shape,paint,trim,light,radius};
for(const [i,[name,[shape,paint,trim,light]]] of Object.entries(infantry).entries())hullDesigns['field-'+i]={name,shape,paint,trim,light,radius:2.0};
const specials={'jepa-shield':'jepa','deepseek-rival':'deepseek','qwen-rival':'qwen','pico-shield':'mask','pico-shell':'shoggoth','dopamine-1':'heart'};
export function arsenalId(a){return a.actor==='pico'?(a.name.includes('스마일')?'mask':a.name.includes('쇼거스')?'shoggoth':'core'):specials[a.actor]??a.actor;}
export function campaignEnemies(plan,base){
 const out={};
 for(const [model,h] of Object.entries(hullDesigns).filter(([,h])=>h.name)){
   const heavy=h.shape==='crawler'||h.shape==='worm',air=['wing','lens','parcel','cube'].includes(h.shape);
   out[h.name]={name:h.name,model,flightRole:heavy?'heavy':air?'interceptor':'skirmisher',hp:heavy?1180:air?510:780,speed:heavy?15:air?24:20,
     altitude:air?12:0,range:heavy?39:air?49:31,cycle:heavy?3.1:2.3,damage:heavy?257:178,stability:heavy?365:200,radius:heavy?2.45:1.85,
     volley:{windup:heavy?.87:.63,count:h.shape==='wing'?3:2,interval:.19,speed:air?83:72,reach:137,impact:heavy?105:66}};
 }
 const captains=new Set(plan.patrols.flatMap(p=>p.units.filter(u=>u.lineCaptain).map(u=>u.type)));
 if(plan.episode===11)for(const type of new Set(plan.patrols.flatMap(p=>p.units.map(u=>u.type)))){
   const s=out[type];
   // The withdrawal screen fires short ranging bursts in snow. The tug and pilot still
   // face the original winter bosses and weather while these wings cross the ridge.
   s.winterScreen={...s,cycle:s.cycle+.7,volley:{...s.volley,count:2,windup:1.08,interval:.27,impact:Math.round(s.volley.impact*.65),damage:Math.round(s.damage*.58)}};
 }
 for(const name of captains){
   const s=out[name],tracked=s.flightRole==='heavy';
   const paired={...base.laserTrain,name:'중대 쌍열 절단포',windup:1.46,active:.68,recovery:2.55,count:2,interval:.4,life:.20,reach:132,radius:1.02,damage:340,impact:110};
   const attack=tracked?{...base.charge,name:'방패 충각',windup:1.42,active:.64,recovery:2.7,speed:45,reach:38,maxDistance:37,radius:3.45,damage:555,impact:152}:
     {...base.barrage,name:'고각 유도탄',windup:1.37,active:.63,recovery:2.6,count:3,interval:.22,speed:45,reach:147,damage:200,impact:60,arc:.58};
   s.lineCaptain={...s,name:s.name+' 중장형',flightRole:'heavy',hp:tracked?4700:3800,stability:tracked?840:680,speed:tracked?13:16,
     center:3.05,radius:s.radius*1.52,hullScale:1.52,fieldBoss:true,formationMid:true,elite:true,impactClass:'barrier',staggerDuration:1.7,
     guard:{frontCos:.61,upperSlope:.34,damage:.39,impact:.47},boss:{engageRange:153,patterns:{paired,attack},
       phases:[{at:1,rotation:['paired','attack'],recovery:1.28,opening:1.4},{at:.48,rotation:['attack','paired','paired'],recovery:1.16,opening:1.3}]}};
 }
 const support={ '옴니 솔':'stella','아티팩트 오퍼스 5.5':'opus','트라이-윙 엘리시온 EXAONE 4':'elysion','리벨리온 X 3':'rebellion','소네트 지원기':'vivace','클로드 지원기':'opus','견인 호위기':'stella'};
 if(plan.episode===5){
   const parent=out['파생 라마'];
   parent.forkEcho={...parent,name:'무기명 포크',hp:290,stability:120,damage:112,cycle:3.6,speed:19};
 }
 for(const [name,model] of Object.entries(support))out[name]={...out['그록 봇'],name,model,hp:4900};
 // The second winter encounter credits only JEPA in its original arsenal sheet. Carry the
 // camel's guns forward from its first appearance when casting the returning escort.
 const arsenal=plan.episode===12?[...plan.source.arsenal,reference[10].arsenal.find(a=>a.actor==='camel')]:plan.source.arsenal;
 for(const a of arsenal){
   const id=arsenalId(a),art=designs[id];
   if(!art)continue;
   const [shape,paint,trim,light,radius,speed,altitude,sequence]=art;
   const name=['alpaca','vicuna','koala'].includes(id)?a.name+' · 파생 라마':a.name;
   const kinds=sequence.split(','),patterns={};const keys=[];
   a.weapons.forEach((weapon,i)=>{
     const key='arm'+i,signature=weaponSignature(id,i,plan.episode),kind=signature.kind??kinds[i];
     const sample=base[{sweep:'soy',rain:'judgment',ring:'storm'}[kind]??kind];
     if(!sample)return;
     const beat=plan.finale.beats.find(b=>b.weapon===weapon);
     const p={...sample,...(kind==='heal'&&{restore:.067,breakDamage:360}),...signature,id:key,name:weapon,variant:'',tell:beat?.tell,counter:beat?.counter};
     // A cast owns its weapon until the final advertised lane or delayed ground mark has fired.
     if(p.lanes)p.active=Math.max(p.active,(p.count-1)*p.interval+p.life);
     if(p.marks)p.active=Math.max(p.active,(p.delays?.at(-1)??(p.count-1)*p.interval)+.4);
     if(p.ranks)p.active=Math.max(p.active,...p.ranks.map(r=>r.delay+(p.count/p.ranks.length-1)*p.interval));
     patterns[key]=p;
     if(kind!=='heal'||p.regularChannel)keys.push(key);
   });
   const minion=shape==='fork',dual=[2,8,9,13].includes(plan.episode),heavy=['whale','abyss','screen','bastion','camel','corsair'].includes(shape);
   const heart=id==='heart',returningCamel=id==='camel'&&plan.episode===12;
   const hp=heart?850:returningCamel?4500:minion?2900:dual?7300:shape==='core'?1:shape==='mask'?9700:12400+plan.episode*125;
   const heal=Object.keys(patterns).find(k=>patterns[k].kind==='heal'&&!patterns[k].regularChannel);
   const punisher=keys.map(k=>patterns[k]).find(p=>p.kind==='laserTrain'&&!p.leech)??keys.map(k=>patterns[k]).find(p=>p.kind==='sweep'||p.kind==='rain');
   const pressure=!heart&&punisher&&{...punisher,variant:'고정 사선',windup:Math.max(.92,punisher.windup*.79),
     ...(punisher.kind==='laserTrain'&&{lanes:[[0,0,0,0]],arc:0,count:1,interval:0,radius:1.18}),
     ...(punisher.kind==='sweep'&&{arc:.20}),damage:Math.round(punisher.damage*1.6),sustainDamage:punisher.sustainDamage&&Math.round(punisher.sustainDamage*1.38),recovery:punisher.recovery*.9};
   const [second,third]=phaseThresholds(id);
   const phases=[{at:1,rotation:heart?keys:keys.slice(0,Math.max(2,keys.length-1)),recovery:dual?1.34:1.1,opening:1.1},
    {at:second,rotation:[keys.at(-1),...keys.slice(0,-1)].filter(Boolean),recovery:dual?1.2:1,opening:1},
    {at:third,rotation:[...keys].reverse(),recovery:dual?1.04:.88,opening:1.05}];
   const spec={name,model:'rival-'+id,hp,speed,altitude,range:heavy?36:48,stability:heart?215:minion?620:heavy?1480:950,radius,
     flightRole:heavy?'heavy':'interceptor',staggerDuration:heavy?1.65:1.35,elite:minion,
     ...(heart&&{fieldBoss:true,center:2.05}),
     ...(keys.length&&{boss:{engageRange:heart?96:170,patterns,phases,pressure,heal,counter:frontalWeapon(id,patterns,plan.episode),
       flight:bossFlight(id),rack:supportRack(id,patterns),diveWeapon:keys.find(k=>patterns[k].kind==='charge'),healBelow:.63,healCooldown:40}}),
     ...(keys.length&&!minion&&!heart&&{guard:id==='hyperclova'?{frontCos:.33,upperSlope:.31,damage:.14,impact:.17,weakDamage:1.23}
       :heavy?{frontCos:.57,upperSlope:.40,damage:.25,impact:.26}:{frontCos:.70,upperSlope:.29,damage:.38,impact:.42}})};
   if(heart)out[name].intercept=spec;else out[name]=spec;
 }
 // Allied cameos and the second camel encounter reuse their established visual hull.
 for(const [name,id] of [['프리덤 알파카','llama'],['패치워크 퀸','minimax'],['물리 예측 구체: JEPA','jepa'],['다큰낙타','camel']])if(!out[name])out[name]={...out['파생 라마'],name,model:'rival-'+id,hp:4500,radius:3.9,elite:true};
 return out;
}

