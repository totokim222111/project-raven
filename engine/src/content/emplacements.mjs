import {worldMeters} from '../engine/space.mjs';

const degrees=Math.PI/180;
const round=(kind,values={})=>({kind,emplacementRound:true,...values});
const visibleHeavy={trail:'smoke',tracer:true,minAngularDegrees:.25};
const volley=(damage,speed,reach,options={})=>({damage,speed,reach:worldMeters(reach),impact:50,count:1,interval:0,windup:0,...options});
const fixed=(name,model,minRange,cycle,arc,rate,attack)=>({name,model,grade:'emplacement',hp:1100,stability:400,
  radius:2.45,center:2.05,speed:0,altitude:0,range:attack.reach,cycle,minRange:worldMeters(minRange),
  yawLimit:arc*degrees,turnRate:rate*degrees,volley:attack});

export const emplacements={
  EG:fixed('기관포 포대','TA',40,1.4,75,40,volley(60,25,260,{count:3,interval:.1,
    weapon:round('tracer',{tracer:true,incoming:false})})),
  EF:fixed('근접신관 포대','TA',80,2.6,75,35,volley(180,30,320,{impact:75,
    weapon:round('proximity',{fuseRadius:worldMeters(6),blastRadius:worldMeters(7),warningLead:2.4})})),
  ES:fixed('미사일 포대','TB',120,7,180,30,volley(240,19,480,{count:4,interval:.12,impact:65,
    weapon:round('missile',{...visibleHeavy,ignition:.5,ignitedSpeed:29,turnRate:22*degrees,
      guidanceSeconds:4,terminalDistance:worldMeters(28),fuseRadius:worldMeters(4),blastRadius:worldMeters(5),warningLead:2.4})})),
  // Scale both quantities to retain the high-arc flight time at the new distances.
  EM:fixed('유탄 포대','TB',120,5,180,20,volley(520,worldMeters(245),420,{windup:.8,kind:'mortar',impact:130,
    weapon:round('mortar',{...visibleHeavy,gravity:worldMeters(142),ballistic:true,blindRange:worldMeters(80),blastRadius:worldMeters(9),warningFromLaunch:true})})),
  EL:fixed('레이저 포대','TC',60,3.5,60,25,volley(380,0,380,{ray:true,kind:'laser',windup:1,lockSeconds:.35,impact:100})),
  ER:{...fixed('저격 포대','TC',200,6,50,15,volley(1100,0,1200,{ray:true,kind:'sniperFast',windup:1.2,lockSeconds:.5,impact:160})),
    alternate:volley(900,80,1200,{kind:'sniperHeavy',windup:1,impact:135,
      weapon:round('sniperHeavy',{...visibleHeavy,warningFromLaunch:true})})},
};

export const emplacementRules={pitchMin:-5*degrees,pitchMax:60*degrees,wakeRange:1.15,wakeSeconds:.6,
  sightGrace:.3,weakMultiplier:1.5,rearCos:-.5,upperSlope:1,bounty:1800};
