import {hullDesigns} from '../content/campaign/hulls.mjs';

// Port positions are in hull radii, across/up/aft. The three ignitions fall on the recorded reactor transients.
const breaches={
  golem: [[0,.14,-.28],[-.86,.40,-.48],[.78,.26,-.63]],
  keel: [[0,-.12,-1.04],[.54,.12,.16],[-.20,.19,1.06]],
  reactor: [[.72,.08,-.34],[-.44,.37,.27],[0,.05,0]],
  vanes: [[-.88,.39,.28],[.88,.48,.28],[0,.11,-.40]],
  bulwark: [[-.76,.05,-.60],[-.36,-.40,-.10],[.12,.42,-.30]],
  blade: [[.83,-.22,-.57],[.34,.34,-.08],[-.26,.13,.22]],
  spine: [[0,.46,-.57],[0,.54,.64],[-.37,-.14,-.64]],
  orbit: [[.78,0,0],[-.48,.56,-.18],[0,0,0]],
  abyss: [[-.78,-.18,.52],[.68,-.18,-.57],[0,.16,0]]
};
const families={galleon:'keel',corsair:'keel',whale:'keel',rapier:'blade',racer:'blade',mirror:'blade',
  crown:'vanes',prism:'vanes',crescent:'vanes',seam:'vanes',easel:'vanes',bastion:'bulwark',screen:'bulwark',
  camel:'spine',orbit:'orbit',mask:'orbit',abyss:'abyss'};
const fall={golem:[-.44,.64,1.18],keel:[.34,1.08,1.42],reactor:[.76,.37,1.13],
  vanes:[-.32,.62,1.21],bulwark:[.96,.22,1.58],
  blade:[.47,.84,.86],spine:[.79,.24,1.48],orbit:[-.28,.80,1.32],abyss:[.14,.46,1.28]};

export function bossCollapse(event){
  const skin=hullDesigns[event.model],shed=event.type==='shellShed';
  if(!event.boss||event.model==='bulwark'||event.model==='rival-core'||(!skin&&event.model!=='shrimp'))return null;
  const family=skin?(families[skin.shape]??'reactor'):'golem';
  const [pitch,roll,seconds]=fall[family];
  return {family,shed,pitch,roll,seconds,breaches:breaches[family],light:skin?.light??0xffcb68,
    palette:skin?[skin.paint,skin.trim,skin.light]:[0xb64b37,0xffd18d,0x594047]};
}

export function fractureHinges(rig,collapse){
  if(!collapse)return [];
  const hinges=[];
  function bend(node,x,y,z,start=0,span=.64){
    if(node)hinges.push({node,rest:node.rotation.clone(),x,y,z,start,span});
  }
  const skin=rig.reviewArmor?.joints,c=rig.campaign;
  if(rig.pilot){
    // One indexed draw, many hinges. Keep the joints connected to the GPU
    // skin while each actuator buckles in sequence.
    bend(rig.body,.42,.19,-.21,.16);
    bend(rig.head,.34,-.23,.28,.12);
    for(const [i,side] of [-1,1].entries()){
      bend(rig.fins[i],.64,-side*.47,-side*.82,.073+.23*i);
      bend(rig.arms[i],-.41,.26*side,.32*side,.11+.21*i);
      bend(rig.forearms[i],-.38,0,-side*.33,.193+.22*i);
      bend(rig.legs[i]?.hip,.39,0,side*.198,.23);
      bend(rig.legs[i]?.shin,-.76,0,-side*.141,.197+i*.123);
      if(rig.legKind==='quad'){
        bend(rig.rearLegs[i]?.hip,-.42,-side*.14,side*.16,.14);
        bend(rig.rearLegs[i]?.shin,.84,.091,-side*.27,.21);
      }
    }
  }else if(collapse.family==='golem'){
    if(skin){
      bend(skin.torso,.31,0,.15,.16);bend(skin.halo,-.20,0,.64,.43);
      for(const [i,hand] of ['L','R'].entries()){
        const side=i?1:-1;
        bend(skin['upperArm'+hand],.27,side*.26,-side*.45,.09+i*.20);
        bend(skin['claw'+hand],.39,side*.3,0,.16+i*.22);
        for(const bank of ['Front','Rear']){
          bend(skin['thigh'+bank+hand],bank==='Front'?.64:-.29,0,side*.32,.24+i*.16);
          bend(skin['foot'+bank+hand],-.37,0,-side*.12,.3+i*.16);
        }
      }
    }else{
      rig.supportLegs?.forEach(({pivot,side,bank})=>bend(pivot,bank?-.22:.52,0,side*.26,.13+bank*.22));
      rig.arms?.forEach((arm,i)=>bend(arm,.25,0,i?.52:-.52,.12+i*.19));
    }
  }else if(c){
    for(const [i,arm] of c.joints.entries())bend(arm,.71,0,i?.39:-.39,.08+i*.18);
    for(const {hip,ankle,side} of c.limbs){
      const loaded=collapse.family==='bulwark'&&side<0;
      bend(hip,loaded?-1.37:-.87,0,side*.20,side<0?.17:.37);bend(ankle,loaded?1.64:1.03,0,0,side<0?.21:.42);
    }
    for(const [i,wing] of c.wings.entries()){
      const {pivot,sign,form}=wing;
      if(form==='tentacle')bend(pivot,-.58,sign*.66,sign*1.17,i*.068,.77);
      else if(form==='foot')bend(pivot,i<2?.78:-.59,0,sign*.24,.11+(i<2?0:.33));
      else if(collapse.family==='vanes')bend(pivot,-.30,.85*sign,-sign*1.14,i*.11,.32);
      else bend(pivot,sign*.12,.24*sign,sign*1.04,.12+i*.19);
    }
    for(const [i,ring] of c.rings.entries())bend(ring,.30+i*.32,(i%2?-1:1)*(1.26+i*.24),.27*i,i*.09,.91);
  }
  return hinges;
}

export function separatedParts(rig,collapse){
  // A hull is sawn at its joints and every piece is closed, so limbs can tear off: an arm, a back unit, the other forearm.
  if(rig.hull)return collapse?.shed?[]:[rig.arms[1],rig.fins[0],rig.forearms[0]];
  const c=rig.campaign;
  if(collapse&&c){
    if(c.rings.length)return c.rings.slice(-2);
    if(collapse.family==='abyss')return [c.wings[1].pivot,c.wings[Math.floor(c.wings.length/2)+1].pivot];
    if(collapse.family==='spine')return [c.wings[0].pivot];
    if((collapse.family==='keel'||collapse.family==='vanes')&&c.wings.length)return c.wings.slice(0,2).map(w=>w.pivot);
    if(c.joints.length)return collapse.family==='blade'?c.joints.slice(1,2):c.joints.slice(0,1);
    return c.wings.slice(0,2).map(w=>w.pivot);
  }
  if(rig.reviewArmor?.joints||rig.pilot)return []; // The visible golem is one weighted skin; buckle its authored bones in place.
  return rig.shield?[rig.shield,rig.guns]:rig.dropParts?.length?rig.dropParts:rig.rotors?.length?rig.rotors:rig.arms??[];
}

export function buckle(hinges,age){
  for(const {node,rest,x,y,z,start,span} of hinges){
    const t=Math.min(1,Math.max(0,(age-start)/span)),w=t*t*(3-2*t);
    node.rotation.set(rest.x+x*w,rest.y+y*w,rest.z+z*w,rest.order);
  }
}
