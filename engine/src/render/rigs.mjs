import {patrolFrame,scoutFrame,posePatrol} from './patrol-frames.mjs';
import {driveJoints} from './kinematics.mjs';
import {makeFieldRig,frameReady} from './field-frame.mjs';
import {hullDesigns} from '../content/campaign/hulls.mjs';
import {readPilot,posePilot} from './rival-rig.mjs';
import {campaignHull,poseCampaign} from './campaign-hulls.mjs';
import * as T from 'three';
import {carryStroke} from './ignition.mjs';
import {frames} from '../content/frames.mjs';
import {updateWaist} from './waist-drive.mjs';
import {cannonStance} from '../engine/firing-stance.mjs';
import {Batch,addBatch,node} from './geometry.mjs';
import {ravenCore,ravenHead,ravenArm,ravenRack,ravenThigh,ravenShin} from './raven-frame.mjs';
import {workshopParts,workshopPalette,exhaustSocket} from './workshop.mjs';
import {coldHousing,fitJetPorts} from './jet-ports.mjs';
import {machinedMouth} from './machined-mouth.mjs';
import {isTurretModel,makeTurretRig,poseTurret,turretLook} from './turret-models.mjs';

const steel=0x38434c,dark=0x202c34,light=0x9aafb0,orange=0xff9a3e;
const accents={commander:0x9a7fbd,luna:0xa4dcff,stella:0xff8299,opus:0x874758,rebellion:0x97aabc,
  vivace:0xcd983e,abyss:0x9daaf3,elysion:0xff726e,throne:0xb9a3dd};
const cylinder=(b,x,y,z,w,h,color,axis='y',em=0)=>b.part('round',x,y,z,w,h,w,color,axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0,em);
const slit=(b,x,y,z,w,h,d,color,em=1)=>b.part('box',x,y,z,w,h,d,color,0,0,0,em);
function handWeapon(b,w,side,armor,trim,glow){
  const x=side*.15,y=-1.18;
  if(w.family==='melee'){
    b.part('plate',x,y,-.57,.37,.38,.67,trim,-.09);
    if(w.action==='smash'){
      b.part('plate',x,y,-.92,.66,.54,.66,armor);
      for(const j of [-1,0,1])slit(b,x+j*.17,y,-1.26,.10,.21,.045,glow);
    }else{
      const sweep=w.cleave?side*.55:side*.13,tip=[x+sweep,y-.27,-1.93];
      b.link([x,y,-.78],tip,.20,armor,.10);b.link([x+side*.08,y+.04,-.82],tip,.066,glow,.045);
      if(w.cleave)b.link([x-side*.19,y+.12,-1.14],tip,.10,trim);
    }
    return;
  }
  b.part('plate',x,y,-.84,.44,.45,1.36,steel);b.part('plate',x,y+.12,-1.15,.32,.23,1.1,armor);
  if(w.family==='laser'){
    for(const j of [-1,1])b.part('plate',x+j*.16,y,-1.62,.13,.20,.90,trim);
    slit(b,x,y,-1.67,.095,.115,.75,glow);cylinder(b,x,y,-1.57,.38,.10,armor,'z');
  }else if(w.barrels){
    cylinder(b,x,y,-1.48,.47,.37,trim,'z');
    for(let j=0;j<w.barrels;j++){const a=j*Math.PI*2/w.barrels,px=x+Math.cos(a)*.13,py=y+Math.sin(a)*.13;cylinder(b,px,py,-1.83,.115,.70,steel,'z');machinedMouth(b,px,py,-2.21,0,0,-1,.056,8);}
  }else{
    cylinder(b,x,y,-1.77,.24,.66,trim,'z');cylinder(b,x,y,-2.11,.19,.08,dark,'z');slit(b,x,y,-2.16,.10,.07,.024,glow);
    machinedMouth(b,x,y,-2.235,0,0,-1,.119,12);
  }
}
function shoulderWeapon(b,w,side,armor,trim,glow,carried=false){
  const x=carried?0:side*.82,y=carried?0:1.61;
  if(w.family==='missile'){
    b.part('plate',x,y,-.07,.67,.51,.89,trim);
    for(const dx of [-.15,.15])for(const dy of [-.105,.105])cylinder(b,x+dx,y+dy,-.52,.15,.08,dark,'z');
  }else if(w.family==='grenade'){
    cylinder(b,x,y,-.37,.68,1.73,trim,'z');cylinder(b,x,y,-1.27,.65,.24,armor,'z');cylinder(b,x,y,-1.41,.44,.06,dark,'z');
    if(w.propulsion!=='rocket')machinedMouth(b,x,y,-1.57,0,0,-1,.27,12);
    for(const dx of [-.23,.23])b.link([x+dx,y-.17,.48],[x+dx,y-.17,-.72],.13,light);
    if(w.propulsion==='rocket'){
      cylinder(b,x,y,.63,.79,.60,armor,'z');cylinder(b,x,y,.96,.57,.10,dark,'z');
      cylinder(b,x,y,-1.52,.80,.30,trim,'z');cylinder(b,x,y,-1.69,.55,.06,dark,'z');
    }
  }else{
    const length=w.action==='rail'?2.24:w.action==='beam'?1.62:1.42;
    for(const dx of [-.13,.13])b.part('plate',x+dx,y,-length*.47,.18,.25,length,trim);
    slit(b,x,y,-length*.47,.11,.11,length*.89,glow);
  }
}
function mech(frameId,outfit){
  const f=outfit??frames[frameId],root=new T.Group(),body=node(root,0,1.86,0),head=node(body,0,1.40,-.03);
  const tracks=outfit?.attachTracks?.(root,f);
  const a=f.armorColor,t=f.trim,s=f.sensor,hero=frameId==='commander';
  const refit=hero&&f.ravenFlight&&f.refit!==false;
  if(refit&&frameReady()){
    body.removeFromParent();
    return makeFieldRig(f,tracks,root);
  }
  const longLegs=refit&&!tracks&&!f.legModel;
  if(refit){
    body.position.y=longLegs?2.23:1.86;
    head.position.set(0,1.316,-.154);
  }
  const pack='pack-'+frameId,forged=workshopParts.has(pack),palette=workshopPalette(a,t,accents[frameId],s);
  const bulky=['commander','opus','throne'].includes(frameId), sleek=['luna','elysion','stella','abyss'].includes(frameId);
  const fit={commander:'heavy',luna:'aero',stella:'aero',opus:'heavy',rebellion:'marine',vivace:'duelist',abyss:'marine',elysion:'duelist',throne:'heavy'}[frameId];
  const arms=[],legs=[],nozzles=[],liftNozzles=[],carriages=[];
  addBatch(body,b=>{
    if(refit)return ravenCore(b,f);
    if(frameId==='luna')coldHousing(b,pack,palette);else b.form(pack,palette);
    const fitted=coldHousing(b,'dorsal-'+fit,palette);
    b.part('plate',0,.03,.02,1.34,.56,.89,steel);b.part('plate',0,.48,0,1.13,.62,.85,t);
    b.part('plate',0,.95,0,bulky?1.97:1.64,.95,1.13,a);
    if(!fitted){
      b.part('plate',0,.93,.57,.65,1.07,.48,dark,-.10);
      b.part('plate',0,1.36,.64,.62,.34,.66,a,-.16);
      for(let i=0;i<6;i++)b.part('box',0,.53+i*.126,.853,.45,.043,.15,i%2?light:steel,-.18);
    }
    b.part('plate',0,.8,-.54,1.12,.48,.20,t,-.13);b.part('plate',0,.96,-.64,.48,.27,.11,dark);
    slit(b,0,1.0,-.71,.31,.07,.035,s);
    for(let side of [-1,1]){
      b.part('plate',side*.65,.23,-.13,.62,.67,.53,a,0,0,side*-.24);
      b.part('plate',side*.48,1.14,-.44,.61,.35,.38,a,0,0,side*.12);
      b.part('plate',side*.45,1.0,.66,.65,1.08,.68,steel,.12);
      b.part('plate',side*.45,1.08,fitted?.69:.84,.48,.76,fitted?.39:.54,t,.12);
      if(!fitted){
        cylinder(b,side*.46,.86,1.09,.43,.28,dark,'z');cylinder(b,side*.46,.86,1.24,.275,.04,0x152832,'z');
        for(let k=0;k<8;k++){
          const angle=k*Math.PI/4;
          b.part('plate',side*.46+Math.cos(angle)*.22,.86+Math.sin(angle)*.22,1.22,.105,.115,.22,k%2?t:light,0,0,angle);
        }
      }
      b.link([side*.31,.45,.65],[side*.60,.18,.50],.084,light);
      b.link([side*.60,.18,.50],[side*.69,.33,.20],.093,steel);
      b.part('plate',side*.72,.18,.47,.48,.85,.36,t,-.15,0,side*-.16);
      b.part('plate',side*.68,.33,.65,.44,.33,.15,a,-.19);
      b.part('box',side*.65,.44,.71,.25,.045,.04,orange);
      if(!fitted)for(let n=0;n<3;n++)slit(b,side*.46,1.02+n*.105,1.13,.29,.037,.045,light,0);
      b.part('box',side*.81,.91,.15,.1,.28,.34,t);
      for(let n=0;n<3;n++)b.part('box',side*(.30+n*.115),.83,-.664,.065,.13,.035,hero?0xb4aba1:dark,-.12);
    }
    if(!forged&&(frameId==='throne'||frameId==='opus')){
      b.part('plate',0,.5,.89,1.45,1.6,.24,t,-.18);
      for(let k=-2;k<=2;k++)b.part('box',k*.23,.27,1.07,.045,1.10,.04,0xccab62,-.18);
    }
  });
  addBatch(head,b=>{
    if(refit)return ravenHead(b,f);
    b.form('helmet-'+fit,palette);
    cylinder(b,0,-.07,0,.47,.32,dark);
    if(hero){
      b.part('plate',0,.35,0,1.15,.87,.96,a);
      b.part('plate',0,.35,-.472,.96,.63,.1,t);b.part('plate',0,.36,-.534,.82,.46,.055,dark);
      slit(b,0,.39,-.57,.69,.108,.022,s);
      b.part('plate',0,.39,.45,.91,.65,.12,a,.07);
      b.part('plate',0,.22,.535,.68,.30,.07,t,.07);
      for(const j of [-1,1]){
        cylinder(b,j*.51,.34,.02,.41,.12,t,'x');cylinder(b,j*.566,.34,.02,.25,.08,light,'x');
        slit(b,j*.40,.58,.41,.14,.055,.05,s);
      }
      for(let i=0;i<4;i++){slit(b,-.25+i*.16,.34,.485,.085,.25,.018,steel,0);}
      cylinder(b,.43,.87,.19,.085,.64,t);cylinder(b,.43,1.21,.19,.105,.10,s,'y',1);
    }else{
      b.part('plate',0,.32,0,.89,.84,.8,a);
      b.part('plate',0,.30,-.40,.73,.30,.13,dark);slit(b,0,.34,-.48,.59,.087,.045,s);
      b.part('fin',0,.65,.015,.23,.95,.66,t,.23);
      for(let j of [-1,1]){
        b.part('plate',j*.38,.20,0,.26,.55,.57,a,0,0,j*-.12);
        b.part('fin',j*.32,.74,-.06,.19,.92,.32,a,.18,0,-j*.58);
        slit(b,j*.38,.28,.25,.12,.1,.14,s);
      }
      if(frameId==='vivace')b.part('plate',-.16,.72,.03,.97,.33,.89,0x9e4a39,0,0,.18);
      if(frameId==='throne')b.part('ring',0,.9,.15,.97,.97,.97,0xd8ac50);
    }
  });
  for(let side of [-1,1]){
    if(!tracks){
      const hip=node(root,side*(longLegs?.493:.56),longLegs?2.26:1.89,.03),shin=node(hip,0,longLegs?-1.02:-.84,longLegs?-.064:0);
      legs.push({hip,shin,bindY:hip.position.y});
      // A fitted leg model (Raven LG-06) dresses the same hip and shin joints instead of the built-in armour.
      if(!outfit?.attachLegs?.(hip,shin,side)){
      addBatch(hip,b=>{
        if(longLegs)return ravenThigh(b,f,side);
        cylinder(b,0,-.04,0,.47,.54,steel,'x');b.part('plate',0,-.37,-.01,.65,.84,.70,t);
        b.part('plate',side*.03,-.35,-.24,.64,.67,.36,a,-.1,0,side*.065);
        cylinder(b,side*.28,-.78,0,.34,.17,light,'x');
        b.link([side*.18,-.08,.26],[side*.15,-.67,.30],.13,dark);
        b.link([-side*.15,-.16,.28],[-side*.10,-.69,.26],.09,light);
        b.part('plate',side*.22,-.45,.21,.34,.51,.35,a,.22);
      });
      addBatch(shin,b=>{
        if(longLegs)return ravenShin(b,f,side);
        const fitted=coldHousing(b,'calf-'+fit,palette,side);
        if(!fitted){
          b.form('greave',palette,side);
          b.part('round',side*.035,-.55,.49,.37,.24,.37,steel,2.36);
          b.part('round',side*.035,-.62,.56,.25,.036,.25,dark,2.36);
        }
        cylinder(b,0,0,0,.43,.6,dark,'x');b.part('plate',0,-.26,.02,.64,.78,.66,a,.12);
        b.part('plate',0,-.09,-.24,.61,.47,.4,t,-.18);
        slit(b,0,-.08,-.44,.27,.04,.026,s);
        b.part('plate',side*.04,-.57,.17,.46,.55,.46,steel,.1);
        b.part('plate',0,-.13,.30,.48,.40,.33,t,.24);
        if(!fitted)for(const j of [-1,1]){
          b.link([j*.18,-.25,.34],[j*.20,-.73,.30],.085,light,.09);
          b.part('box',j*.27,-.44,.22,.08,.19,.28,t);
        }
        b.part('plate',0,-.84,-.23,.73,.4,1.19,a,-.08);
        b.part('plate',0,-.97,-.22,.79,.15,1.25,dark);
        for(let i=0;i<2;i++)b.part('box',side*.32,-.38+i*.14,.02,.09,.062,.34,t);
      });
      }
      liftNozzles.push(exhaustSocket(shin,fit,'lift',side));
    }
    const arm=node(body,side*(refit?1.019:.98),refit?1.112:1.06,0);arms.push(arm);
    const hand=f.weapons[side===1?0:1];arm.userData.melee=hand.family==='melee';
    addBatch(arm,b=>{
      if(refit){
        ravenArm(b,f,side);
        if(!outfit?.attachWeapon)handWeapon(b,hand,side,a,t,s);
        return;
      }
      const fitted=b.form('shoulder-'+fit,palette,side);
      if(!fitted)b.form('pauldron',palette,side);
      b.form('forearm-'+fit,palette,side);
      cylinder(b,0,-.08,0,.59,.54,dark,'x');
      b.part('plate',side*.13,.03,.02,bulky?1.05:.89,.65,.99,a,0,0,-side*.14);
      b.part('plate',side*.18,.27,.07,.75,.19,.76,t,0,0,-side*.13);
      b.part('plate',side*.47,-.06,.02,.23,.59,.89,a,0,0,-side*.22);
      b.part('plate',side*.21,.08,.44,.65,.32,.26,t,-.15);
      if(!fitted)for(let j=0;j<3;j++)slit(b,side*(.05+j*.13),.09,.583,.047,.115,.025,orange,0);
      slit(b,side*.19,.08,-.47,.39,.06,.035,s);
      b.part('plate',side*.12,-.48,.02,.46,.69,.49,steel);
      cylinder(b,side*.16,-.72,-.04,.32,.56,light,'x');
      b.part('plate',side*.17,-.94,-.16,.63,.69,.66,t,-.16);
      b.part('plate',side*.20,-.86,-.33,.55,.44,.41,a,-.16);
      b.part('plate',side*.16,-1.29,-.32,.39,.35,.42,dark);
      for(let n=0;n<3;n++)b.part('plate',side*.16+(n-1)*.105,-1.42,-.39,.084,.21,.19,steel,-.15);
      b.link([side*.36,-.50,.16],[side*.35,-.98,.20],.10,light);
      if(!outfit?.attachWeapon)handWeapon(b,hand,side,a,t,s);
    });
    if(outfit?.attachWeapon){const grip=node(arm,side*.15,-1.25,-.36);outfit.attachWeapon(grip,side===1?0:1);}
    const slot=side===1?2:3,w=f.weapons[slot],heavy=Boolean(cannonStance(w));
    if(heavy){
      const carriage=node(body,side*.82,1.61,0);carriage.name='recoiling-'+w.action;carriages[slot]=carriage;
      addBatch(carriage,b=>{
        if(!outfit?.attachWeapon)shoulderWeapon(b,w,side,a,t,s,true);
        b.part('plate',0,.06,.32,.67,.55,.81,t,-.08);
        for(const dx of [-.24,.24])cylinder(b,dx,-.16,.35,.15,.78,steel,'z');
      });
    }
    addBatch(body,b=>{
      if(!heavy&&!outfit?.attachWeapon)shoulderWeapon(b,w,side,a,t,s);
      if(refit)return ravenRack(b,f,side,!!w.part);
      b.part('plate',side*.79,1.55,.36,.51,.45,1.02,t,-.09);
      b.part('plate',side*.79,1.42,.83,.47,.46,.60,steel,-.17);
      if(!forged&&(hero||frameId==='opus')){
        b.part('plate',side*.82,1.63,.65,.57,.58,1.16,a,-.19,0,side*-.09);
        b.part('plate',side*.82,1.71,.94,.46,.35,.69,t,-.19);
        cylinder(b,side*.82,1.69,1.30,.30,.18,steel,'z');cylinder(b,side*.82,1.69,1.405,.17,.04,dark,'z');
        for(let j=0;j<3;j++)b.part('box',side*1.08,1.56,.43+j*.19,.055,.17,.078,orange);
      }
      b.part('plate',side*.79,1.56,.13,.54,.43,.68,a,-.09);
      for(const x of [-.1,.1])for(const y of [-.075,.075])cylinder(b,side*.79+x,1.54+y,-.195,.12,.07,dark,'z');
      if(!forged&&sleek){
        const ext=frameId==='elysion'?1.6:frameId==='stella'?1.32:1.02;
        for(let n=0;n<(frameId==='elysion'?3:2);n++){
          b.part('fin',side*(.98+n*.25),1.3+n*.12,.68+n*.14,.46,1.25*ext,.65, n%2?t:a,-.52,0,-side*(.50+n*.15));
        }
      }
      if(!forged&&frameId==='rebellion')b.part('ring',side*1.03,1.56,.43,.98,.98,.72,0x272b2e,0,Math.PI/2);
      if(!forged&&frameId==='throne')b.part('fin',side*.76,1.76,.47,.35,1.15,.35,0xe9bd65,.27,0,-side*.32);
    });
    if(outfit?.attachWeapon){const rack=carriages[slot]??node(body,side*.82,1.64,0);outfit.attachWeapon(rack,slot);}
    nozzles.push(exhaustSocket(body,fit,'main',side));
  }
  if(tracks)liftNozzles.push(...tracks.lift);
  return {root,body,head,arms,legs,nozzles,liftNozzles,carriages,tracks,ravenFrame:refit,bindY:body.position.y};
}

function shrimp(){
  const root=new T.Group(),body=node(root,0,0,0),arms=[];
  const palette=workshopPalette(0xed7048,0xad4137,0xffe1a5,0xffd866);
  const shell=0xd95836,gold=0xe5aa45,pearl=0xffe6b4,red=0xb74638;
  const supportLegs=[];
  for(const side of [-1,1])for(let bank=0;bank<2;bank++){
    const z=-.80+bank*2.08, x=side*1.25, height=2.30;
    const pivot=node(root,x,height,z),plates=node(pivot,-x,-height,-z);
    supportLegs.push({pivot,side,bank,height});
    addBatch(plates,b=>{
      for(let leg=0;leg<2;leg++){
        const i=bank*2+leg,z=-1.32+i*1.04,x=side*(2.15+i*.13);
        b.link([side*1.25,2.3,z],[x,1.4,z+.25],.69,red,.8);
        b.part('plate',x,1.18,z+.25,1.28,1.52,1.5,shell,0,0,side*.24);
        b.part('plate',x+side*.38,.36,z-.02,1.47,.70,1.82,pearl);
      }
    });
  }
  addBatch(body,b=>{
    b.part('plate',0,2.9,0,4.3,4.25,3.8,pearl,-.17);
    b.part('plate',0,3.05,-1.61,3.15,2.36,.58,gold,-.21);
    b.part('plate',0,3.35,-1.94,2.48,2.18,.31,0x69b6c5,-.2,0,.19);
    if(!b.form('golem-shell',palette))for(let i=0;i<7;i++){
      const t=i/6,angle=t*2.18;
      const y=4.9+Math.sin(angle)*2.48,z=-.65+(1-Math.cos(angle))*2.35;
      b.part('plate',0,y,z,4.05-t*1.42,2.35-t*.42,2.6-t*.58,i%2?red:shell,angle-.34);
      b.part('plate',0,y+.34,z+.17,3.70-t*1.3,1.79,2.45-t*.5,i%2?0xec8749:0xf1915d,angle-.34);
    }
    b.part('plate',0,5.17,-1.91,2.42,.67,.68,0xc65235,-.12);
    if(!workshopParts.has('golem-shell'))b.part('cone',0,4.37,-2.29,1.31,2.15,1.09,0xffedd4,Math.PI);
    for(let side of [-1,1]){
      if(!workshopParts.has('golem-shell'))b.part('cone',side*.62,4.65,-2.22,.92,1.59,.86,pearl,Math.PI,0,side*.28);
      b.part('plate',side*.82,5.10,-2.30,1.39,.43,.62,0xfff0ce,0,0,side*.29);
      b.part('ball',side*.85,5.55,-2.13,.52,.53,.47,dark);
      b.part('ball',side*.85,5.59,-2.36,.25,.25,.10,0xffc450,0,0,0,1);
      b.part('plate',side*1.33,3.74,-1.45,.70,2.60,.71,0xffe0a3,-.20,0,side*.21);
      b.link([side*.96,5.56,-1.35],[side*1.75,6.57,-1.97],.20,gold);
      b.part('ball',side*1.75,6.57,-1.97,.67,.67,.67,dark);
      b.part('ball',side*1.75,6.60,-2.23,.29,.27,.14,0xffbc52,0,0,0,1);
      b.link([side*.65,5.90,-1.62],[side*2.20,8.22,-1.75],.12,shell);
      b.link([side*2.20,8.22,-1.75],[side*3.40,8.70,-.72],.09,gold);
      b.part('fin',side*1.00,5.65,4.21,1.55,3,1.2,shell,.72,0,side*-.52);
    }
    if(!b.form('golem-halo',palette)){
      b.part('ring',0,6.4,1.21,10.2,10.2,2.8,gold);
      for(let n=0;n<12;n++){const a=n*Math.PI/6;b.part('plate',Math.cos(a)*4.04,6.4+Math.sin(a)*4.04,1.21,.35,.38,.34,pearl,0,0,a);}
    }
  });
  for(const side of [-1,1]){
    const arm=node(body,side*1.98,4.21,-.4);arms.push(arm);
    addBatch(arm,b=>{
      if(b.form('golem-claw',palette,side))return;
      b.link([0,0,0],[side*1.77,-.45,-.70],.83,red);
      b.part('plate',side*2.0,-.42,-.96,2.1,1.55,2.19,shell,-.13,0,side*-.20);
      b.part('plate',side*2.16,-.30,-1.23,1.85,1.2,1.72,pearl,-.15);
      b.part('cone',side*2.48,-.12,-2.6,.87,2.12,.94,shell,-Math.PI/2,side*.29);
      b.part('cone',side*1.63,-.38,-2.54,.75,1.95,.77,red,-Math.PI/2,-side*.36);
      cylinder(b,side*2.18,-.42,-1.92,.64,.58,gold,'z');
    });
  }
  return {root,body,arms,supportLegs,legs:[],nozzles:[]};
}
export function makeRig(id,fieldBoss=false,outfit=null,paint){
  // TURRET-VISUAL: emplacements and turret hulls use the TA/TB/TC part rigs ('turret:TA' or the 'turret' hull id).
  if(isTurretModel(id))return makeTurretRig(turretLook({turretModel:id.slice(7)}));
  if(id==='turret')return makeTurretRig(turretLook({model:'turret'}));
  if(hullDesigns[id])return campaignHull(id,fieldBoss&&id.startsWith('field-'),paint);
  const crew=!!frames[id];
  const rig=crew?mech(id,outfit):id==='shrimp'?shrimp():id==='bulwark'?patrolFrame(true,fieldBoss):id==='spam'?patrolFrame():scoutFrame();
  rig.waistClass=crew?'frame':rig.patrol==='drone'?null:'heavy';
  fitJetPorts(rig,crew?'frame':id==='shrimp'||id==='bulwark'||id==='spam'?id:'drone');
  if(rig.tracks)rig.exhaustPorts.push(...rig.tracks.drive);
  if(rig.waistClass){
    rig.waistDrive={};rig.body.rotation.order='YXZ';
    // The generated frame builders already place the torso origin at the hip.
    // The heavy shells author all their plating in floor coordinates.
    if(!crew){
      rig.waistHeight=rig.bindY??2.75;
      for(const part of rig.body.children)part.position.y-=rig.waistHeight;
      rig.body.position.y+=rig.waistHeight;
    }
  }
  return rig;
}
export function reactToContact(rig,e,reduced){
  const previous=rig.reaction;
  const close=e.melee||e.action==='charge'||['blade','lash','smash'].includes(e.action);
  const force=(e.force??.5)*(close?(e.guarded?1.34:1.88):1)*(e.finisher?1.14:1)*(reduced ? .48 : 1);
  if(previous&&previous.age<.08&&previous.force>force)return;
  const dir=e.normal,yaw=-rig.root.rotation.y,cos=Math.cos(yaw),sin=Math.sin(yaw);
  const hold=e.hitStopSeconds?Math.min(e.hitStopSeconds,previous?.hold>0?previous.hold:e.hitStopSeconds):0;
  rig.reaction={age:0,hold,life:close?Math.max(.32,Math.min(.55,e.recoilSeconds??.40)):e.breaker ? .32 : .23,force,close,
    x:-(cos*dir.x+sin*dir.z),z:sin*dir.x-cos*dir.z};
}

export {cockpit} from './cockpit-interior.mjs';
export function pose(rig,body,time,dt,active=false,aimYaw=body.yaw){
  if(rig.turret){poseTurret(rig,body,time,dt);return;}
  const {root}=rig;
  if(rig.pilot){
    // A named hull stands exactly as tall as the volume that can be hit.
    root.scale.setScalar(rig.hull?(rig.stature??2*(body.center??4.2))/rig.span:rig.unitScale*(body.spec?.hullScale??1));
    readPilot(rig,body,time,dt);
  }else if(body.spec?.hullScale)root.scale.setScalar(body.spec.hullScale);
  rig.aimPulse=Math.max(0,(rig.aimPulse||0)-dt);
  let bearing=aimYaw;
  if(!active){
    if(body.pattern&&Number.isFinite(body.castYaw))bearing=body.castYaw;
    else if(body.aim?.point)bearing=Math.atan2(body.aim.point.x-body.x,body.z-body.aim.point.z);
    else if(rig.aimPulse>0)bearing=rig.shotYaw;
  }
  const drive=rig.waistDrive?updateWaist(rig.waistDrive,body,bearing,dt,rig.waistClass==='heavy'):null;
  root.position.set(body.x,body.y,body.z);root.rotation.y=-(drive?.hips??body.yaw);
  const clearance=body.y-rig.groundHt;
  // A spawn-time contact flag can outlive the deck the patrol arrived on.
  const fly=!active&&Number.isFinite(clearance)
    ? !!body.inbound||clearance>(rig.airborne ? .06 : .16)
    : body.grounded==null?body.y>(rig.pilot?(rig.groundHt??0)+.35:2):!body.grounded;
  rig.airborne=fly;
  const speed=Math.hypot(body.vx||0,body.vz||0),walk=fly&&rig.patrol!=='drone'?0:Math.min(1,speed/12),boost=body.ab||body.qb>0||body.flight?.dash>0||rig.signal?.quick;
  if(rig.tracks){
    const angle=root.rotation.y,turn=Math.sin(angle-(rig.tracks.lastAngle??angle));
    rig.tracks.lastAngle=angle;
    if(!fly){
      const travel=-((body.vx||0)*Math.sin(angle)+(body.vz||0)*Math.cos(angle))*dt;
      for(const wheel of rig.tracks.wheels){
        wheel.rotation.x=(wheel.rotation.x-(travel+wheel.position.x*turn)/wheel.userData.radius)%(2*Math.PI);
      }
    }
  }
  const charge=active&&body.abPhase==='charge'?body.abCharge:0,ignition=active?(body.abIgnition||0):0;
  const lean=body.bossMotion?-.34:body.pattern?.kind==='charge'?.13:charge?.10+charge*.12:boost?-.26:Math.min(.11,speed*.002);
  rig.lean=T.MathUtils.lerp(rig.lean||0,lean,1-Math.exp(-9*dt));
  const reaction=rig.reaction;
  let shift=0;
  if(reaction){
    const held=Math.min(reaction.hold??0,dt);reaction.hold=Math.max(0,(reaction.hold??0)-held);
    if(held)reaction.age=Math.max(reaction.age,reaction.life*.135);
    reaction.age+=dt-held;
    const t=reaction.age/reaction.life;
    if(t>=1)rig.reaction=null;
    else{
      const spring=t<.18?Math.sin(t/.18*Math.PI*.5):Math.cos((t-.18)*6.2)*Math.pow((1-t)/.82,2);
      const travel=active ? .18 : body.spec?.boss ? .41 : .66;
      shift=spring*reaction.force*travel;
    }
  }
  const dx=shift*(reaction?.x||0),dz=shift*(reaction?.z||0);
  let coil=0,throwing=0,handSide=0;
  const held=body.swings?.filter(Boolean)??[];
  const dominant=held.find(s=>s.stop>0)??held.reduce((best,s)=>!best||s.phase==='active'&&best.phase!=='active'||s.phase===best.phase&&s.age>best.age?s:best,null);
  if(dominant){
    const s=dominant,t=s.bare&&s.phase==='active'?Math.min(1,s.phaseT/.57):s.phaseT,ease=t*t*(3-2*t);handSide=s.hand*(s.strokeSign??1);
    coil=s.phase==='drive'?1:s.phase==='windup'?ease:s.phase==='active'?1-ease:0;
    throwing=s.phase==='active'?ease:s.phase==='recover'?1-ease:0;
  }
  let bracing=0,backlash=0;
  for(let slot=2;slot<4;slot++){
    const carriage=rig.carriages?.[slot];if(!carriage)continue;
    const gun=body.braces?.[slot],t=gun?.phaseT??0;
    const set=gun?.phase==='windup'?t*t*(3-2*t):0;
    const kick=gun?.phase==='recover'?Math.exp(-4.3*t)*(1-t)*gun.strength:0;
    carriage.position.z=(carriage.userData.seatZ??0)-.29*set+.78*kick;carriage.rotation.x=-.17*set+.37*kick;
    bracing=Math.max(bracing,set);backlash=Math.max(backlash,kick);
  }
  rig.body.rotation.x=rig.lean+dz*.27+coil*.16-throwing*.32-bracing*.22+backlash*.36-ignition*.15;
  rig.body.rotation.y=T.MathUtils.clamp(-(drive?.twist??0)+handSide*(coil*.82-throwing*.91),-1.48,1.48);
  if(dominant?.bare){
    rig.body.rotation.y=-(drive?.twist??0)+handSide*(throwing*.53-coil*.36);
    rig.body.rotation.x=rig.lean+dz*.27+.055*coil-.14*throwing;
  }
  const lateral=(body.vx||0)*Math.cos(body.yaw)+(body.vz||0)*Math.sin(body.yaw);
  rig.bank=T.MathUtils.lerp(rig.bank||0,fly||boost?T.MathUtils.clamp(-lateral*.005,-.20,.20):0,1-Math.exp(-7*dt));
  rig.body.rotation.z=rig.bank-dx*.27;
  rig.body.position.x=dx;rig.body.position.z=dz-throwing*.28-bracing*.20+backlash*.34+charge*.19-ignition*.33;
  const weighted=!rig.patrol&&body.spec?.flightRole==='heavy';
  const footfall=weighted&&!fly?Math.abs(Math.sin(time*(body.spec.flightRole==='heavy'?4.3:5.4)+body.seed))*.13*walk:0;
  rig.body.position.y=(rig.legs.length?0:rig.waistHeight??0)+(rig.tracks?1.86:rig.legs.length?(rig.bindY??1.86)+Math.sin(time*8)*.045*walk:weighted?-.035:Math.sin(time*2.1)*.09)-Math.max(0,shift)*.21-.36*coil-.17*throwing-footfall-bracing*.34-backlash*.18-charge*.30;
  if(rig.patrol){
    posePatrol(rig,body,time,dt,{fly,walk,bracing,coil,throwing,charge,backlash});
    return;
  }
  for(const [i,leg] of rig.legs.entries()){
    const swing=boost?(i?-.55:-.43):fly?(i?-.44:.28):(drive?.turnStep??0)*(i?.16:-.16)+Math.sin(time*(active&&body.glide?3.5:8)+i*Math.PI)*walk*(body.glide?.15:.42);
    const liftingFoot=(drive?.turnStep>0)===(i===0);
    leg.hip.position.y=(leg.bindY??1.89)+(drive?.turnLift??0)*(liftingFoot ? .10 : .015);
    leg.hip.rotation.x=swing-throwing*(i?.16:.22)-coil*(i===(handSide>0?1:0)?.48:.26);
    leg.hip.rotation.z=(i?1:-1)*(coil*.19+throwing*.09+bracing*.24+backlash*.10);
    leg.shin.rotation.x=(boost||fly?.52:Math.max(.04,-swing*.6))+throwing*.24+coil*.53+bracing*.52+backlash*.26;
  }
  for(const [i,arm] of rig.arms.entries()){
    const signed=i?1:-1;
    arm.rotation.x=body.pattern?-.50:Math.sin(time*3+i*3)*.045+.06*walk-bracing*.40+backlash*.19;
    const hand=arm.userData;
    arm.rotation.y=0;
    hand.kick=Math.max(0,(hand.kick||0)-dt*5.2);hand.cut=Math.max(0,(hand.cut||0)-dt*3.6);
    if(rig.legs.length||rig.tracks)arm.rotation.x+=hand.melee?hand.cut*.95+.11:.34-hand.kick*.25;
    arm.rotation.z=signed*((body.stagger?.25:.065)-Math.sin(hand.cut*Math.PI)*.90);
    const grip=rig.grips?.[1-i];
    if(grip)grip.visible=!body.bareHands&&!body.swings?.[1-i]?.bare;
    const motion=body.swings?.[i===1?0:1]??(body.sawEdge?.slot===1-i?body.sawEdge:null);
    if(motion){
      const t=motion.phaseT,h=t*t*(3-2*t),prep=motion.phase==='drive'?1:motion.phase==='windup'?h:motion.phase==='active'?1-h:0;
      const follow=motion.phase==='active'?h:motion.phase==='recover'?1-h:0;
      const fist=motion.action==='smash',chain=motion.action==='lash';
      arm.rotation.x+=(-.86+(fist?.71:-.48))*prep-(fist?1.39:.70)*follow;
      const side=signed*(motion.strokeSign??1),stroke=motion.finisher?1.10:1;
      arm.rotation.z+=side*((chain?.95:.71)*prep-(fist?.19:.90)*follow)*stroke;
      arm.rotation.y+=side*((fist?.79:1.07)*prep-(chain?1.24:.98)*follow)*stroke;
      if(motion.stop>0){arm.rotation.x+=fist?.35:.24;arm.rotation.z+=side*.13;}
    }else if(dominant){arm.rotation.z-=signed*(coil*.33+throwing*.21);arm.rotation.x-=coil*.26;}

  }
  for(const [i,hip] of (rig.walkers||[]).entries()){
    const stride=Math.sin(time*5.25+(body.seed||0)+i*Math.PI)*walk+(drive?.turnStep??0)*(i?-1:1)*.55;
    hip.rotation.x=(fly?-.19:stride*.32)+dz*.10;hip.position.y=1.40+Math.max(0,stride)*.20;
  }
  for(const {pivot,side,bank,height} of rig.supportLegs??[]){
    const phase=(drive?.stride??time*4)+(side>0?Math.PI:0)+bank*Math.PI;
    const step=Math.sin(phase)*walk+(drive?.turnStep??0)*side*(bank?-1:1)*.62;
    const raised=fly||boost;
    const pitch=raised?(bank?-.47:-.32):step*.32;
    pivot.rotation.x=T.MathUtils.lerp(pivot.rotation.x,pitch,1-Math.exp(-10*dt));
    pivot.position.y=height+(raised?0:Math.max(0,step)*.15);
  }
  if(rig.campaign)poseCampaign(rig,body,time,dt);
  if(body.defeatAt!=null){
    const kneel=body.defeatKneel??0;
    rig.body.position.y-=kneel*1.10;
    rig.body.rotation.x+=kneel*.44;
    for(const [i,leg] of (rig.campaign?.limbs??rig.legs).entries()){
      leg.hip.rotation.x=kneel*(i===0?-.72:-1.02);
      (leg.shin??leg.ankle).rotation.x=kneel*(i===0?1.30:1.66);
    }
  }
  if(rig.airframe){
    driveJoints(rig,body,time,dt,{fly,walk,bracing,coil,throwing,charge,backlash});
    if(rig.pilot)posePilot(rig,body,time);
    else carryStroke(rig,body);
    rig.airframe.bindUpdate();
  }
  for(const rotor of rig.rotors||[])rotor.rotation.y=time*21;
  if(rig.guns){
    const braced=body.aim?.left>0 ? 1 : .15;
    rig.guns.rotation.x=rig.guns.rotation.x+(braced*.12-rig.guns.rotation.x)*(1-Math.exp(-12*dt));
    rig.shield.rotation.y=.14+braced*.16+dz*.23;rig.shield.rotation.z=-.12+braced*.12+dx*.18;
    rig.guns.position.z=-.42+Math.max(0,shift)*.23;
  }
}
