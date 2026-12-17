// Lateral / forward metres relative to the firing hull. The telegraph and the hit use the same marks.
const frame=[[-10,-7],[-10,7],[10,7],[10,-7]];
const trail=[[0,-16],[0,-8],[0,0],[0,8],[0,16]];
const fingers=[[-11,-6],[-6,1],[-2,5],[2,5],[6,1],[11,-6]];
const landing=(marks,radius,interval,more={})=>({marks,count:marks.length,radius,interval,...more});
// Each array entry is a real emitter: lateral socket, vertical socket, yaw and pitch offset (radians).
const beam=(lanes,interval,more={})=>({kind:'laserTrain',lanes,count:lanes.length,interval,arc:0,...more});
const solo=(more={})=>beam([[0,0,0,0]],0,more);
const prism=beam([[-4,1,-.10,.035],[4,1,.10,-.035]],.47,{windup:1.32,damage:760,radius:1.25});
const linkedFan={count:3,interval:.28,arc:.36,damage:420,ignition:.2};
const spray={kind:'sweep',windup:1.20,active:1.25,arc:1.14,reach:85,radius:1.72,damage:670,sustainDamage:265};
const canvas=landing(frame,5.6,.28,{kind:'rain',windup:1.85,recovery:2.20,damage:1010});
const dockStamp=landing([[-11,-4],[0,0],[11,4]],7,.25,{aimFreeze:.62});
const benchCage=landing(frame,6,.26,{kind:'rain',windup:1.72,delays:[0,.25,.50,1.50],damage:1000});
const jepaPrediction=landing([[-9,-9],[0,0],[9,9]],6.6,.28,{aimFreeze:.9,lookAhead:1.1,windup:1.83,damage:1040});
const signatures={
 midjourney:[{kind:'mortar',...landing(fingers,4,.13,{windup:1.54,damage:720,aimFreeze:.57})},spray,canvas],
 sd:[beam([[-2,0,-.19,-.11],[-2,0,-.10,-.06],[-2,0,-.03,-.02],[2,0,.03,.02],[2,0,.10,.06],[2,0,.19,.11]],.14,{radius:.80,life:.19,damage:505,aimFreeze:.57,windup:1.54}),{...spray,arc:-1.14},canvas],
 leader:[linkedFan,solo({windup:1.50,aimFreeze:.43,radius:1.22,damage:1140}),beam([[0,0,0,0],[0,0,0,0]],.68,{life:.34,radius:1.7,windup:1.65,damage:780}),landing(trail,5.8,.24,{aimFreeze:.62,damage:1000}),
   {kind:'barrage',...linkedFan,windup:1.55,damage:285,links:['arm0','arm1']}],
 grok:[{arc:1.18,reach:72,radius:1.3,active:.80},{count:9,interval:.075,arc:.94,damage:224},{count:2,interval:.36,blastRadius:6.2,ignition:.23,turnRate:1.28,trackingRange:125,maxTurnAngle:70,seekerFov:86},{windup:1.22,speed:93,reach:81,maxDistance:85}],
 llama:[solo({windup:1.40,life:.36,radius:2,damage:960}),{reach:83,speed:78,maxDistance:90},{count:9,interval:.13,damage:216,arc:.58,ranks:[{pitch:.02,yaw:-.27,delay:0},{pitch:.02,yaw:.27,delay:.24},{pitch:.23,yaw:0,delay:.56}]},dockStamp],
 alpaca:[{count:4,interval:.15,damage:225},{speed:82,reach:51,maxDistance:62},{reach:56,height:2.6,damage:560}],
 vicuna:[beam([[-1,0,-.06,0],[1,0,.06,0]],.16,{damage:380}),{speed:103,reach:65},{count:3,interval:.18,arc:.59,damage:245}],
 koala:[landing([[-6,0],[6,0]],5.4,.3,{damage:670}),{speed:60,reach:47,maxDistance:60},{count:3,interval:.27,damage:310,blastRadius:5.4,forkLife:8,windup:1.75}],
 deepseek:[{arc:.68,radius:.86,reach:135,active:1.35},solo({radius:1.35,aimFreeze:.59,damage:1160,reach:185}),solo({radius:2.8,life:.48,windup:1.95,damage:1660,recovery:2.45}),landing([[-12,-7],[0,0],[12,7],[0,14],[-12,7]],5.9,.23,{aimFreeze:.7,damage:950})],
 qwen:[{radius:5.1,reach:58,windup:1.22},{count:6,interval:.18,arc:1.36,ignition:.25,damage:283},{reach:77,height:5,active:2.25},{arc:1.43,reach:85,damage:775,sustainDamage:310}],
 muse:[prism,{kind:'missile',count:1,levelShot:true,turnRate:0,arc:0,windup:1.61,speed:43,blastRadius:6.5,damage:1230},{count:3,interval:.29,blastRadius:7.15,damage:620},landing([[0,0],[9,0],[0,-9],[-9,0],[0,9]],5,.21,{damage:860})],
 mistral:[{radius:3.25,speed:103,reach:74,maxDistance:82},{count:8,arc:.83,interval:.13,damage:225,ranks:[{pitch:-.05,yaw:-.16,delay:0},{pitch:.31,yaw:.16,delay:.34}]},{reach:90,height:4.8,active:2.05},{count:3,interval:.36,blastRadius:6.4,damage:525}],
 hyperclova:[solo({windup:1.35,aimFreeze:.52,radius:1.35,damage:950}),{windup:1.80,shieldSeconds:3.8,breakDamage:320,regularChannel:true},landing([[-9,-8],[0,0],[9,8]],7.1,.34,{damage:1060}),{reach:79,height:4.6,width:2.8}],
 glm:[{speed:71,radius:5,reach:52,maxDistance:63},{arc:-1.05,reach:66,radius:1.78},landing([[-12,4],[0,0],[12,4]],6.1,.4,{damage:1030}),beam([[-4,.8,.12,0],[4,.8,-.12,0],[0,2,0,-.04]],.32,{damage:675,windup:1.62})],
 kimi:[{count:4,interval:.23,arc:1.42,damage:362},solo({windup:1.43,aimFreeze:.50,reach:30,maxDistance:36,radius:1.7,damage:620,leech:.78}),{count:3,interval:.40,blastRadius:6.2,damage:560},{arc:-1.64,planeHeight:12,reach:91,active:1.48,radius:1.8,damage:700,sustainDamage:300}],
 minimax:[solo({windup:1.24,aimFreeze:.42,damage:980}),{windup:1.05,reach:60,speed:87,radius:4},beam([[-2,0,0,0],[2,0,0,.37]],.53,{windup:1.6,radius:2.1,damage:785}),landing([[-16,0],[-8,0],[0,0],[8,0],[16,0],[0,9],[0,18]],4.2,.15,{damage:820})],
 camel:[{arc:.98,reach:88,radius:1.65,damage:720,sustainDamage:280},{count:2,interval:.55,blastRadius:8.8},{reach:84,height:4.4},landing([[-13,-9],[0,-6],[13,-3],[-11,7],[3,10],[16,13]],5,.24,{damage:850}),{restore:.048,windup:2.3}],
 jepa:[beam([[-2.2,1,-.10,-.08],[0,0,0,0],[2.2,-1,.10,.08]],.26,{windup:1.44,damage:640}),jepaPrediction,{windup:1.80,reach:99,height:3.6,bands:[[0,3.6,0],[8.4,12.0,.52],[18.1,21.7,1.04]],ringLife:2.40,active:3.44,damage:720}, {kind:'mortar',...landing([[0,0],[0,12]],8,.56,{windup:1.56,aimFreeze:.58,damage:1020})}],
 mask:[beam([[-3,.4,0,0],[3,.4,0,0]],.20,{damage:680,radius:1.35}),{count:2,interval:.54,arc:.97,damage:590},benchCage,{windup:1.40,reach:88,height:3.1}],
 shoggoth:[{windup:1.10,arc:-1.22,radius:1.64,damage:820,sustainDamage:300},beam([[-4,-.5,.12,.015],[4,1.4,-.12,-.015]],.57,{windup:1.52,radius:1.45,damage:760}),benchCage,{kind:'sweep',windup:1.82,active:1.65,reach:144,arc:1.10,pitchArc:.32,radius:1.55,damage:790,sustainDamage:280,recovery:2.4}],
 heart:[beam([[0,0,0,0],[0,0,0,0],[0,0,0,0]],.22,{windup:1.25,life:.13,damage:148,impact:33,radius:.72,reach:94}),
   {kind:'mortar',...landing([[0,0]],4.6,0,{windup:1.32,damage:350,aimFreeze:.52})},
   {kind:'missile',count:2,interval:.35,blastRadius:4.9,damage:228,impact:70},
   {kind:'heal',regularChannel:true,donate:.17,windup:1.80,breakDamage:175}],
};

const thresholds={
 midjourney:[.72,.39],sd:[.64,.30],leader:[.74,.40],grok:[.66,.28],llama:[.70,.34],
 alpaca:[.62,.30],vicuna:[.70,.34],koala:[.64,.27],deepseek:[.66,.30],qwen:[.76,.38],
 muse:[.72,.36],mistral:[.74,.36],hyperclova:[.62,.29],glm:[.67,.30],kimi:[.74,.36],
 minimax:[.72,.36],camel:[.66,.31],jepa:[.71,.33],mask:[.70,.38],shoggoth:[.63,.30],heart:[.70,.33],
};
// A frontal mount defends the hull while its armor faces the attacker. Each row selects a real
// weapon, its delivery, burst length, damage per round and time between rounds.
const intercepts={
 midjourney:[0,'bolt',3,1060,.18],sd:[0,'beam',3,970,.18],leader:[1,'beam',2,1510,.22],
 grok:[1,'bolt',4,745,.12],llama:[0,'bolt',2,1550,.25],deepseek:[1,'beam',2,1590,.26],
 qwen:[1,'bolt',3,940,.18],muse:[0,'beam',4,1260,.21],mistral:[1,'bolt',3,940,.16],
 hyperclova:[0,'beam',2,1420,.25],glm:[3,'beam',3,965,.18],kimi:[0,'bolt',3,980,.18],
 minimax:[0,'beam',3,1430,.19],camel:[1,'bolt',2,1560,.25],jepa:[0,'beam',3,1540,.18],
 mask:[0,'beam',4,1190,.18],shoggoth:[0,'beam',3,1060,.18],
};
export function frontalWeapon(id,patterns,episode){
 // During the winter withdrawal these hulls already share the 180 s weather/escort encounter.
 if(episode===11)return null;
 const row=intercepts[id];if(!row)return null;
 const [index,delivery,count,damage,interval]=row,weapon=patterns['arm'+index];
 return {name:weapon.name,ray:true,bolt:delivery==='bolt',windup:.80,count,interval,
   damage,impact:145,speed:148,reach:135};
}
export function weaponSignature(id,index,episode){
 const base=signatures[id]?.[index]??{};
 if(id==='leader'&&index===3){
  return {...base,trackHeading:true,marks:episode===4?[[0,0],[0,8],[0,16],[0,24],[0,32]]:[[0,-24],[0,-16],[0,-8],[0,0],[0,8]]};
 }
 if(id==='jepa'&&index===1&&episode===11)return {...base,marks:frame,count:frame.length,lookAhead:.75};
 return base;
}
export function phaseThresholds(id){return thresholds[id]??[.68,.32];}
