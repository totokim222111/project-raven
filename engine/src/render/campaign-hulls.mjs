import * as T from 'three';
import {addBatch,node} from './geometry.mjs';
import {workshopPalette} from './workshop.mjs';
import {hullDesigns} from '../content/campaign/hulls.mjs';

const iron=0x293640,seal=0x17232d,steel=0x9babad;
const humanoids=new Set(['easel','rapier','bastion','mirror','crescent','seam','racer','prism','crown','corsair','screen','fork','galleon']);
const aerial=new Set(['wing','lens','parcel','cube','heart']);
function lamp(b,x,y,z,w,h,c){b.part('plate',x,y,z,w,h,.08,c,0,0,0,.9);}
function bore(b,x,y,z,r,tone){
 b.part('round',x,y,z,r*1.25,r*.88,r*1.25,tone,Math.PI/2);
 b.part('round',x,y,z-r*.46,r*.93,.12,r*.93,seal,Math.PI/2);
 b.part('round',x,y,z-r*.54,r*.46,.08,r*.46,0xffb97a,Math.PI/2,0,0,.65);
}
function eye(b,h,x=0,y=.4,z=-.8,size=.8){
 b.part('round',x,y,z,size*1.15,.21,size*1.15,h.trim,Math.PI/2);
 b.part('round',x,y,z-.13,size,.13,size,seal,Math.PI/2);
 b.part('ball',x,y,z-.22,size*.72,size*.54,.22,h.light,0,0,0,1);
}
function barrel(b,h,side,y=0,length=1.8){
 b.part('plate',0,y,-.43,.60,.67,length*.68,iron);
 b.part('plate',0,y+.27,-.56,.48,.24,length*.60,h.paint,-.07);
 for(const j of [-1,1])b.part('box',j*.24,y+.02,-length*.68,.10,.19,length*.56,h.trim);
 b.part('round',0,y,-length*.77,.36,length*.69,.36,steel,Math.PI/2);bore(b,0,y,-length*1.08,.43,h.trim);
 b.part('box',side*.32,y,-.52,.12,.19,.4,h.light,0,0,0,.7);
}
function legMesh(b,h,sign){
 b.part('round',0,0,0,.58,.68,.58,steel,0,0,Math.PI/2);
 b.part('plate',0,-.29,0,.56,.74,.65,h.paint,-.14);
 b.part('plate',sign*.085,-.56,-.13,.54,.49,.60,h.trim,.17);
 b.link([sign*.22,-.1,.22],[sign*.27,-.71,.12],.085,steel);
}
function crest(b,h){
 const s=h.shape,p=h.paint,t=h.trim,c=h.light;
 b.part('plate',0,.76,0,1.02,.81,.92,p,-.10);
 b.part('plate',0,.61,-.47,.86,.32,.19,seal);lamp(b,0,.65,-.59,.71,.115,c);
 if(s==='screen'){
  b.part('plate',0,.96,-.17,1.94,1.58,1.02,t);b.part('plate',0,.96,-.71,1.61,1.19,.15,seal);
  for(let k=-1;k<=1;k++)lamp(b,0,.94+k*.23,-.803,1.27-Math.abs(k)*.16,.081,k===1?0xffbe53:c);
  for(const x of [-.38,.38]){
   b.link([x-.12,1.69,-.37],[x+.12,1.54,-.37],.064,c);
   b.link([x+.12,1.54,-.37],[x-.12,1.38,-.37],.064,c);
  }
 }else if(s==='galleon'){
  b.link([0,.80,.40],[0,2.13,.42],.12,t);
  for(const j of [-1,1])b.part('fin',j*.38,1.63,.41,.76,.72,.12,t,0,0,j*.24);
 }else if(s==='easel'){
  for(const j of [-1,1])b.link([j*.88,.21,.61],[j*.11,1.81,.61],.12,t);
  b.part('plate',0,1.21,.52,1.11,.80,.18,p,-.08);lamp(b,0,1.26,.41,.79,.085,c);
 }else if(s==='corsair'||s==='fork'){
  b.part('fin',0,1.16,-.02,1.88,.65,1.52,p,0,.18);
  for(const j of [-1,1])b.link([0,1.41,-.31],[j*.98,.95,-.18],.12,t);
  if(h.id==='koala'){
   for(const j of [-1,1]){b.part('round',j*.74,1.14,.08,.76,.32,.76,t,Math.PI/2);b.part('round',j*.74,1.14,-.1,.45,.10,.45,p,Math.PI/2);}
  }else if(h.id==='vicuna'){
   for(const j of [-1,1])b.part('fin',j*.39,1.55,.01,.26,1.01,.42,t,-.39,0,-j*.12);
  }else if(h.id==='alpaca'){
   for(let j=0;j<3;j++)b.part('ball',(j-1)*.36,1.35+Math.sin(j*Math.PI/2)*.18,-.05,.55,.52,.48,t);
  }
 }else if(s==='crescent'||s==='mirror'||s==='prism'||s==='seam'){
  for(let k=0;k<5;k++){const a=(k-1)*.47;b.part('plate',Math.sin(a)*.63,1.2+Math.cos(a)*.39,.13+k*.14,.34,.58,.48,k%2?t:p,-a,0,-a);}
 }else for(const j of [-1,1]){
  b.part('fin',j*.50,1.19,-.03,.26,.86,.52,t,.2,0,-j*(s==='bastion'?.28:.66));
  if(s==='crown'||s==='galleon')b.part('fin',j*.23,1.36,.09,.19,.92,.36,p,.2,0,-j*.20);
 }
}
function weapon(b,h,side){
 const s=h.shape;
 b.part('round',0,0,0,.79,.73,.79,steel,0,0,Math.PI/2);
 b.part('plate',side*.06,-.2,.01,.91,.72,.95,h.paint,0,0,side*-.18);
 b.part('plate',0,-.70,0,.56,.66,.54,h.trim);b.part('plate',0,-1.06,-.24,.54,.64,.77,iron,-.33);
 if((s==='galleon'||s==='easel')&&side>0){
  b.part('plate',0,-1.02,-.64,.88,.39,.83,h.trim,-.22);
  for(let j=0;j<6;j++){
   const lane=(j-2.5)/2.5,tip=[lane*.82,-.96+Math.cos(lane*1.1)*.28,-1.88+Math.abs(lane)*.32];
   b.link([lane*.34,-1.01,-.89],tip,.13,h.paint);
   b.part('ball',...tip,.16,.14,.16,h.light,0,0,0,.92);
  }
 }else if(s==='galleon'&&side<0){
  b.part('ball',-.12,-.75,-.63,1.32,.92,.28,h.paint,-.27,0,.37);
  for(const [x,y,col] of [[-.42,-.53,h.light],[-.12,-.48,h.trim],[.12,-.64,0x9acbd1]])b.part('ball',x,y,-.82,.22,.16,.08,col);
 }else if((s==='rapier'||s==='mirror'||s==='racer')&&side>0){
  b.part('ring',0,-1.02,-.66,1.0,1.0,.45,h.trim);
  b.link([0,-1.03,-.57],[side*.21,-.96,-3.48],.19,h.trim,.12);
  b.link([side*.04,-1.01,-.69],[side*.22,-.96,-3.41],.065,h.light);
 }else if((s==='bastion'||s==='easel'||s==='mirror')&&side<0){
  b.part('plate',side*.17,-.66,-.52,1.16,1.91,.35,h.trim,0,.13*side);
  b.part('plate',side*.17,-.65,-.75,.91,1.56,.18,h.paint);
  if(s==='bastion'){
   for(const j of [-1,1]){lamp(b,side*.17+j*.40,-.53,-.87,.065,.53,h.light);lamp(b,side*.17,-.53+j*.24,-.87,.81,.065,h.light);}
   b.part('ring',side*.17+.17,-.48,-.91,.30,.30,.28,h.trim);b.link([.078,-.59,-.92],[.22,-.72,-.92],.055,h.trim);
  }else for(let i=0;i<4;i++)lamp(b,side*.17,-.07-i*.32,-.86,.55,.055,h.light);
 }else if(s==='corsair'&&side<0){
  b.link([0,-.87,0],[0,-2.35,-.48],.21,h.trim);
  for(const j of [-1,1])b.link([0,-2.31,-.48],[j*.67,-1.90,-.50],.23,h.trim);
 }else if(s==='seam'){
  if(side<0){
   b.part('plate',-.12,-.92,-.73,.95,.65,.94,h.trim,.15);
   for(let j=0;j<3;j++)b.part('plate',-.45+j*.28,-.87+(j%2)*.09,-1.18,.22,.42,.36,[h.paint,0x778da6,h.trim][j]);
  }else{
   barrel(b,h,side,-.89,1.86);
   b.part('fin',.38,-.64,-.81,.37,.75,1.48,0x607e9b,-.42);
  }
 }else if(s==='prism'){
  const ends=[[0,-.66,-1.56],[-.44,-1.20,-1.48],[.44,-1.20,-1.48]];
  for(let j=0;j<3;j++){b.link(ends[j],ends[(j+1)%3],.12,h.trim);b.link(ends[j],[0,-.97,-.76],.11,h.paint);}
  b.part('ball',0,-.99,-1.48,.30,.32,.24,h.light,0,0,0,.92);
 }else if(s==='crescent'||s==='crown'){
  for(let k=0;k<5;k++){let a=-.85+k*.39;b.part('fin',Math.sin(a)*.75,-.76+Math.cos(a)*.35,-.85,.26,.7,1.08,k%2?h.trim:h.paint,-1.22,a);}
 }else barrel(b,h,side,-.86,s==='galleon'?2.35:1.6);
}
function pod(b,h){
 const s=h.shape;
 if(s==='orbit'||s==='core'||s==='mask'){
  b.part('ball',0,0,0,2.1,1.93,2.05,s==='core'?0xe2ede8:h.paint);
  if(s==='mask'){
   b.part('plate',0,-.06,-.86,1.72,1.36,.29,h.trim);
   for(const j of [-1,1]){lamp(b,j*.40,.16,-1.04,.32,.09,h.light);b.part('ball',j*.59,-.08,-1.045,.28,.14,.09,h.light,0,0,0,.8);}
   const mouth=[[-.56,-.20,-1.07],[-.35,-.37,-1.10],[0,-.45,-1.11],[.35,-.37,-1.10],[.56,-.20,-1.07]];
   for(let j=1;j<mouth.length;j++)b.link(mouth[j-1],mouth[j],.095,seal);
   for(const j of [-1,1]){
    b.part('plate',j*.71,.06,-.75,.28,.87,.53,h.paint,0,j*.17,j*.23);
    b.link([j*.19,.41,-1.035],[j*.55,.50,-1.008],.085,h.paint);
   }
  }else if(s==='core'){
   for(let i=-1;i<=1;i++)lamp(b,i*.30,.11,-.98,.12,.22-Math.abs(i)*.10,h.light);
  }else eye(b,h,0,.06,-.96,1.15);
 }else if(s==='heart'){
  for(const j of [-1,1]){
   b.part('ball',j*.37,.27,0,.93,.84,1.22,h.paint);
   b.link([j*.72,.20,-.51],[0,-.67,-.55],.16,h.trim);
   b.part('ball',j*.31,.15,-.58,.29,.24,.12,h.light,0,0,0,.9);
  }
  b.part('fin',0,-.28,.07,1.12,.94,.85,h.paint,0,0,Math.PI);
  lamp(b,0,-.25,-.60,.34,.073,h.light);
 }else if(s==='whale'){
  b.part('ball',0,.25,.42,2.15,2.05,4.14,h.paint);
  b.part('plate',0,-.31,-.65,1.94,.65,2.13,h.trim);
  for(let k=0;k<5;k++)b.part('plate',0,.81-k*.055,-.74+k*.61,1.92-k*.17,.39,.48,k%2?h.paint:h.trim,-.18);
  for(const j of [-1,1]){
   eye(b,h,j*.7,.22,-1.19,.38);bore(b,j*.61,-.17,-1.68,.43,h.trim);
   b.link([j*.96,.24,-.80],[j*.95,.12,1.22],.105,steel);
   b.part('fin',j*.61,.29,2.33,1.48,.31,1.12,h.trim,0,j*.77,j*.10);
   for(let k=0;k<4;k++)b.part('plate',j*.95,.27-k*.12,-.57+k*.12,.16,.13,.82,iron,0,0,j*.1);
  }
  for(let k=0;k<3;k++){b.part('round',0,1.12,.09+k*.49,.39,.21,.39,h.trim);b.part('round',0,1.24,.09+k*.49,.25,.045,.25,h.light,0,0,0,.8);}
 }else if(s==='abyss'||s==='worm'){
  b.part('ball',0,.2,.05,2.0,1.75,1.86,h.paint);
  for(let k=0;k<7;k++){let a=k*2.4;b.part('ball',Math.sin(a)*.67,Math.cos(a)*.48+.3,-.74,.39,.25,.24,k%2?h.light:h.trim,0,0,a,k%2?.75:0);}
 }else if(s==='camel'){
  b.part('plate',0,0,0,1.6,1.05,2.61,h.paint);
  for(let k=0;k<2;k++){b.part('cone',0,.70,.12+k*.87,.99,1.05,1.19,h.trim);lamp(b,0,.8,-.33+k*.86,.49,.085,h.light);}
  b.link([0,.12,-.78],[0,.94,-1.56],.58,h.paint);b.part('plate',0,1.04,-1.77,.70,.64,1.08,h.trim);eye(b,h,0,1.14,-2.27,.38);
 }else{
  const flat=s==='wing'||s==='lens',cube=s==='cube'||s==='parcel';
  b.part(cube?'plate':'ball',0,.03,.04,flat?2.05:1.5,flat?.93:1.29,1.6,h.paint);
  b.part('plate',0,-.28,.03,1.42,.48,1.27,iron);eye(b,h,0,.13,-.72,cube?.54:.73);
  if(cube)for(const j of [-1,1])b.part('plate',j*.61,.16,-.04,.18,1.13,1.46,h.trim);
 }
}
export function campaignHull(model,armored=false,paint){
 const design=hullDesigns[model],h=paint==null?design:{...design,paint},s=h.shape,crew=humanoids.has(s),root=new T.Group(),frame=node(root),body=node(frame);
 const scale=h.radius/(crew?2.42:s==='whale'?2.28:1.65),base=crew?1.88:s==='camel'?1.51:aerial.has(s)?1.06:1.35;
 // Keep joints in local metres and preserve world-space hinge axes in cloned enemy rigs.
 frame.scale.setScalar(scale);body.position.y=base;
 const palette=crew?workshopPalette(h.paint,h.trim,h.trim,h.light):null;
 const fit=['bastion','screen','galleon'].includes(s)?'heavy':['rapier','mirror','racer'].includes(s)?'duelist':s==='corsair'?'marine':'aero';
 const joints=[],limbs=[],wings=[],rings=[],nozzles=[];
 addBatch(body,b=>{
  if(crew){
   b.part('plate',0,.04,0,1.33,1.23,.96,iron);b.part('plate',0,.33,-.05,1.83,.83,1.12,h.paint,-.03);
   b.part('plate',0,.44,-.52,1.43,.44,.26,h.trim,-.22);lamp(b,0,.39,-.72,.69,.08,h.light);
   for(const j of [-1,1]){b.part('plate',j*.55,-.45,.06,.56,.75,.76,h.paint,0,0,-j*.27);
    b.part('round',j*.46,.25,.64,.52,1.27,.52,iron,.27);for(let k=0;k<3;k++)b.part('box',j*.44,-.08+k*.15,-.56,.32,.065,.08,steel);}
   if(s==='bastion'){
    for(const side of [-1,1])b.part('plate',side*.65,.38,-.67,.93,1.08,.39,h.paint,-.12,side*.38,side*.09);
    for(const side of [-1,1])for(let i=0;i<3;i++)lamp(b,side*.49,.20+i*.15,.83,.56,.08,0xffac50);
    for(const side of [-1,1])b.part('plate',side*.64,.83,.37,.44,.09,.45,0xffac50,0,0,0,.85);
   }
   crest(b,h);
  }else{
   pod(b,h);
   if(armored)for(const side of [-1,1]){
    // Mantlets, glacis and exposed rear cooling slats share the hull's existing material batch.
    b.part('plate',side*1.0,.13,-.42,.74,1.12,1.18,h.paint,-.14,side*.17,side*.23);
    b.part('plate',side*.90,.39,-.82,.76,.36,.36,h.trim,-.19,side*.14,0);
    b.part('plate',side*.71,.50,.06,.42,.53,1.28,iron);
    b.link([side*.71,.5,-.34],[side*.71,.51,-1.72],.16,h.trim);
    bore(b,side*.71,.51,-1.75,.23,steel);
    for(let k=0;k<3;k++)lamp(b,side*.66,.18+k*.14,.76,.44,.065,h.light);
   }
  }
 });
 if(crew){
  for(const side of [-1,1]){
   const arm=node(body,side*1.03,.41,-.025);addBatch(arm,b=>{b.form('shoulder-'+fit,palette,side);b.form('forearm-'+fit,palette,side);weapon(b,h,side);});joints.push(arm);
   arm.name=side<0?'arm-left':'arm-right';
   const hip=node(frame,side*.48,1.55,.05),ankle=node(hip,0,-.69,0);
   addBatch(hip,b=>legMesh(b,h,side));addBatch(ankle,b=>{b.form('greave',palette,side);legMesh(b,h,-side);b.part('plate',0,-.70,-.26,.68,.40,1.16,h.paint);lamp(b,0,-.67,-.85,.38,.06,h.light);});
   limbs.push({hip,ankle,side});
  }
 }
 const count=s==='abyss'?8:s==='worm'?6:s==='orbit'?3:s==='camel'||s==='crawler'?4:2;
 for(let k=0;k<count;k++){
  const sign=k%2?1:-1,t=k/Math.max(1,count-1),a=k*2*Math.PI/count;
  if(['orbit','mask','core'].includes(s)){
   const pivot=node(body);pivot.rotation.z=.42+k*.84;
   addBatch(pivot,b=>{const r=2.7+k*.35;
    if(s==='mask'){b.link([sign*.92,-.63,.12],[sign*1.47,.08,.12],.135,h.trim);
     b.link([sign*1.47,.08,.12],[sign*1.13,.79,.13],.11,h.paint);return;}
    b.part('ring',0,0,0,r,r,r,h.trim,0,.27);
    for(let j=0;j<3;j++){const ang=j*Math.PI*2/3;b.part('plate',Math.sin(ang)*r*.4,Math.cos(ang)*r*.4,0,.31,.27,.34,j===0?h.light:h.paint,0,0,-ang,j===0?.76:0);}});
   rings.push(pivot);
  }else if(s==='abyss'||s==='worm'){
   const pivot=node(body,Math.cos(a)*.60,.08,Math.sin(a)*.60);pivot.rotation.y=-a;
   addBatch(pivot,b=>{const at=f=>[.15+f*(2.43+.48*Math.sin(k*1.8)),Math.sin(f*4.7+k*1.44)*(.30+.61*f)-.2*f,f*f*(.91+Math.cos(k)*.88)];
    for(let j=0;j<8;j++){
     const u=j/8,v=(j+1)/8,q=at(u),r=at(v),width=.57*(1-u)+.09;
     const dir=new T.Vector3(r[0]-q[0],r[1]-q[1],r[2]-q[2]);
     const rot=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize()));
     b.part('cone',(q[0]+r[0])*.5,(q[1]+r[1])*.5,(q[2]+r[2])*.5,width,dir.length()*1.59,width,j%4===0?h.trim:h.paint,rot.x,rot.y,rot.z);
     b.part('ball',...q,width*1.07,width*.86,width,h.paint);
     if(j%3===1){b.part('ball',q[0],q[1]+width*.29,q[2]-width*.31,width*.52,width*.24,width*.36,h.light,0,0,0,.75);}
    }
    const tip=at(1);b.part('fin',...tip,.15,.50,.17,h.trim,.23,0,-.7);});
   wings.push({pivot,sign,phase:a,form:'tentacle'});
  }else if(!crew&&['camel','crawler','runner'].includes(s)){
   const pivot=node(body,sign*.59,-.19,t<.5?-.58:.57);addBatch(pivot,b=>{legMesh(b,h,sign);b.part('plate',0,-.88,-.16,.52,.52,.70,h.paint);});wings.push({pivot,sign,phase:a,form:'foot'});
  }else if(!crew||['galleon','prism','seam','crown','easel','crescent'].includes(s)){
   const pivot=node(body,sign*(crew?.68:.70),crew?.43:.16,.25);
   addBatch(pivot,b=>{
    if(s==='parcel'){b.part('ring',sign*.46,.32,0,1.12,1.12,1.12,h.trim,-Math.PI/2);b.part('box',sign*.47,.35,0,1.02,.09,.14,h.paint);}
    else if(s==='whale'){b.part('fin',sign*.82,0,.49,1.86,.30,1.30,h.paint,0,-sign*.74,sign*.16);b.link([0,.04,.38],[sign*1.54,-.12,1.01],.115,h.trim);}
    else{b.part('fin',sign*.43,.08,.28,1.26,.38,1.47,h.trim,.12,sign*.62);b.part('plate',sign*.47,.11,.34,.44,.35,1.26,h.paint,-.20,sign*.40);bore(b,sign*.43,.02,-.33,.31,h.trim);}
   });wings.push({pivot,sign,phase:a,form:'wing'});
  }
 }
 for(const sign of [-1,1]){const jet=node(body,sign*.54,.09,crew?.92:.84);jet.userData.role='main';jet.userData.throatRadius=.17*scale;nozzles.push(jet);}
 // A design may dress its hull (repaint, held weapons on the named joints). Its dressing is copied with the rig.
 const dressing=h.dress?.({root,body,frame,joints,limbs,scale,h})??null;
 return {root,body,legs:[],arms:[],nozzles,liftNozzles:[],maneuverNozzles:[],exhaustPorts:nozzles,
   campaign:{base,shape:s,joints,limbs,wings,rings},waistDrive:{},waistClass:'heavy',dressing};
}
export function poseCampaign(rig,u,time,dt){
 const c=rig.campaign,speed=Math.min(1,Math.hypot(u.vx||0,u.vz||0)/23),air=rig.airborne??(u.y>2),boost=u.flight?.dash>0,coil=u.pattern?Math.min(1,u.phase/Math.max(.08,u.pattern.windup)):0;
 const shot=rig.aimPulse>0?rig.aimPulse/.26:0,dash=u.bossMotion?1:0,kind=u.pattern?.kind;
 const braced=kind==='charge'||dash,wide=kind==='sweep',shield=c.shape==='bastion'&&(u.shieldUntil>time||u.pattern?.shieldSeconds);
 rig.body.position.y=c.base+Math.sin(time*(air?2.1:6)+(u.seed||0))*(air?.075:.035)*speed;
 rig.body.rotation.x+=coil*(braced?.39:.15)-dash*.35;rig.body.rotation.z+=(u.stagger?Math.sin(time*17)*.12:0)+(wide?.24*coil:0);
 for(const [i,arm] of c.joints.entries()){
  const sign=i?1:-1,brush=(c.shape==='easel'||c.shape==='galleon')&&kind==='rain';
  arm.rotation.x=-.20-coil*(brush?1.44:braced?.28:.70)+.25*shot+.08*Math.sin(time*3+i);
  arm.rotation.y=sign*(wide?Math.sin(coil*1.55)*.87:braced?.13+.39*coil:.09);
  arm.rotation.z=sign*(brush?.57*coil:kind==='barrage'?.33*coil:0);
  arm.position.z=.15*coil+.28*shot;
  if(shield&&!i){arm.rotation.x=-1.16;arm.rotation.y=-.57;arm.rotation.z=-.15;}
 }
 for(const {hip,ankle,side} of c.limbs){hip.rotation.x=boost?-.68:air?-.34:side*Math.sin(time*6+u.seed)*speed*.4;ankle.rotation.x=air?.48:Math.max(0,-hip.rotation.x)*.76;}
 for(const {pivot,phase,sign,form} of c.wings){const beat=Math.sin(time*(form==='tentacle'?2:5)+phase);
  pivot.rotation.x=form==='foot'?(air?-.28:beat*speed*.35):form==='tentacle'?beat*.22-coil*.37:coil*.32;
  pivot.rotation.z=sign*(form==='tentacle'?.24*beat:form==='wing'?.12*beat+.22*speed:0);}
 for(const [j,p] of c.rings.entries()){
  if(c.shape==='mask'){p.rotation.z=(j?1:-1)*(.09*Math.sin(time*1.4)+.39*coil);p.rotation.y=0;p.rotation.x=0;}
  else{p.rotation.y=time*(j%2?.55:-.35)*(1-coil*.89);p.rotation.x=.32*Math.sin(time*.7+j)*(1-coil)+coil*(.23+j*.3);}
 }
 rig.dressing?.pose?.(rig.dressing,c,u,time);
}

