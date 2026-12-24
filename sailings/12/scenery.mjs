import * as T from 'three';
import {stencil} from '../tide-surface.mjs';
import {magnification,foreTilt} from '../widow-layout.mjs';
import {loadIncinerator} from '../incinerator.mjs';
import {C01_ID,C01_ORIGIN,LEG_OFFSETS} from './mission.mjs';

const {PI}=Math;
const charSteel=0x2c2220,soot=0x1e1918,iron=0x443936,ember=0xff6d2e,gold=0xffcb78,cyan=0x74e8ff;

export function weather(){
  return {
    skyLight:new T.Vector3(.58,.34,.26),
    waterLight:new T.Vector3(.92,.44,.22),
    air:new T.Vector3(.24,.14,.11),
    sunDir:new T.Vector3(-.52,.32,-.79).normalize(),
    fog:.0038,wet:.68,
    spot:new T.Vector3(0,22,-42),
    lantern:new T.Vector3(0,12,-42),
    portLight:new T.Vector3(1.85,.78,.32),
  };
}

export function build(root,env,plan,b,l,low,rng,kit){
  // Central cooling fountain ring framing C-01's landing basin
  const segs=low?12:24;
  for(let i=0;i<segs;i++){
    const a=i*2*PI/segs,nx=(i+1)*2*PI/segs;
    b.beam(Math.sin(a)*28,.9,-42+Math.cos(a)*28,Math.sin(nx)*28,.9,-42+Math.cos(nx)*28,2.0,iron,0,1.6);
  }
  b.tube(0,1.0,-42,6.2,2.0,charSteel,low?8:16,0,4.8,true);
  // Slag still cooking under the grate.
  b.box(0,2.02,-42,5.4,.16,5.4,ember,2.6);
  for(let i=0;i<7;i++)b.box((i-3)*.86,2.2,-42,.34,.3,6.2,soot);
  l.add(0,2.6,-42,ember,7,4.2);

  // Four scorched structural perimeter pillars matching collision barriers
  for(const [x,z,h] of [[-56,-56,24],[56,-56,24],[-56,10,22],[56,10,22]]){
    b.box(x,h*.5,z,12,h,12,charSteel);
    b.box(x,h+.8,z,12.8,1.4,12.8,iron);
    // Embers under the grate that caps it.
    b.box(x,h+1.72,z,7.2,.5,7.2,ember,2.6);
    if(!low)l.add(x,h+2.1,z,ember,6.2,3.4);
  }

  // Ruined northern breakwater wall with scorched plaza sign
  b.box(0,10,-92,68,20,10,soot);
  b.box(0,20.6,-92,70,1.2,10.8,iron);
  b.box(0,14,-86.6,28,3.0,.4,soot);
  stencil(root,'국경 냉각 광장　·　폐기 소각로 구역',0,14,-86.3,24,1.6,{plate:null,tone:'#ffd28a',glow:2.6});

  // Harbor architectural framing
  for(const [x,z,ry] of [[-20,58,PI*.5],[20,58,-PI*.5],[-66,-22,0],[66,-22,PI]]){
    kit.add('floodlight_mast',x,0,z,{ry});
  }
  for(const [x,z] of [[-19.6,52],[19.6,52],[-19.6,70],[19.6,70],[-38,24],[38,24]]){
    kit.add('barrier_jersey',x,0,z,{ry:0});
  }
  for(const [x,z,ry] of [[-46,38,0],[46,38,PI]]){
    kit.add('cargo_tanks',x,0,z,{ry});
  }

  // Attach real 52-meter 8-legged C-01 Incinerator GLB at runtime (skipped during Node solid baking)
  let c01=null,preparing=null,closed=false,wreck=null;
  const dormant={x:C01_ORIGIN.x,y:0,z:C01_ORIGIN.z,yaw:Math.PI,hp:1,departed:false,center:14};
  const prevPrepare=root.userData.prepareEquipment;
  root.userData.prepareEquipment=async(isCompact,renderer)=>{
    await prevPrepare?.(isCompact,renderer);
    if(typeof window==='undefined')return;
    preparing??=(async()=>{
      try{
        const model=await loadIncinerator({scale:magnification,widow:true,low});
        if(closed){model.dispose();return;}
        c01=model;c01.group.rotation.order='YXZ';
        root.add(c01.group);
        c01.prepare(renderer);
      }catch(err){console.warn('C-01 rig load failed',err);}
    })();
    await preparing;
  };
  const prevRetire=root.userData.retireLandscape;
  root.userData.retireLandscape=()=>{
    closed=true;c01?.dispose();c01=null;prevRetire?.();
  };

  return (run,t)=>{
    if(!c01)return;
    const u=run.units?.find(v=>v.id===C01_ID);
    const live=Boolean(u&&u.hp>0&&!u.departed);
    if(u&&u.hp<=0&&!wreck)wreck={x:u.x,z:u.z,yaw:u.yaw,at:t};
    const body=live?u:wreck?{...dormant,x:wreck.x,z:wreck.z,yaw:wreck.yaw,stoppedAt:wreck.at}:dormant;
    const broken=new Set(LEG_OFFSETS.filter(q=>run.route?.brokenLegs?.has(q.id)||wreck).map(q=>q.leg));
    const collapse=wreck?Math.min(1,(t-wreck.at)/2.2):0;
    c01.update(body,run,null,null,{
      ground:()=>0,
      walking:live&&Math.abs((u.gait??0)-(c01.lastGait??0))>1e-4,
      limp:broken,
      crouch:live?(u.crouch??0):wreck?12+8*collapse:0,
      pitch:(wreck?.08:foreTilt(run.route?.brokenLegs))+collapse*.16,
      range:low?[0,0]:[260,300],
      heat:live?(u.hatchOpen?.42:.12):wreck?.3*Math.max(0,1-collapse):0,
      ignition:live&&u.duelCombat?.attack?.key==='storm'?.85:live&&u.duelCombat?.attack?.key==='beam'?.65:0,
    });
    c01.lastGait=u?.gait??0;
  };
}
