// Magazine capacities and total ammunition are counted in individual projectiles.
export const weapons={
  burst: {family:'rifle',type:'3점사 소총',range:132,velocity:180,magazine:30,reload:1.65,burst:3,burstGap:.077},
  rapid: {family:'rifle',type:'연사 기관포',range:120,velocity:200,magazine:38,reload:1.55},
  dart:  {family:'rifle',type:'연사 투척기',range:123,velocity:149,magazine:18,reload:1.24},
  pulse: {family:'laser',type:'펄스 레이저',range:145,velocity:174,heatPerShot:.087,dissipation:.19,vent:1.9},
  laser: {family:'laser',type:'연사 레이저 소총',range:155,heatPerShot:.19,dissipation:.18,vent:2.05},
  blade: {family:'melee',type:'빔 블레이드',range:25,cost:3,arc:1.04,lunge:14},
  lash:  {family:'melee',type:'광역 휩',range:31,cost:2,arc:1.26,lunge:6,cleave:true},
  smash: {family:'melee',type:'임팩트 너클',range:23,cost:3,arc:.77,lunge:15},
  seeker:{family:'missile',type:'유도 미사일',range:178,velocity:83,projectiles:4,lockTime:.56,ignition:.17,steering:5.0,spread:.50},
  funnel:{family:'missile',type:'유도 비트',range:166,velocity:103,projectiles:3,lockTime:.36,ignition:.085,steering:7.4,spread:.64},
  nova:  {family:'grenade',type:'그레네이드 포',range:123,velocity:72,gravity:32,blastRadius:13},
  beam:  {family:'laser',type:'고출력 레이저',range:170,beamWidth:.66},
  wave:  {family:'laser',type:'관통 파동포',range:126,beamWidth:1.35,penetration:3},
  rail:  {family:'rail',type:'레일 캐논',range:178,beamWidth:.52},
};

// A committed strike heats the hand even on a miss. Link recovery is measured from the end of the chain.
export function meleeRecovery(w,used){
  if(!w.chainMax||used<=0)return 0;
  if(w.chainMax===1)return w.chainRefill;
  const fraction=(Math.min(used,w.chainMax)-1)/(w.chainMax-1);
  return Math.round((3+(w.chainRefill-3)*fraction)*10)/10;
}
export const isMelee=action=>weapons[action]?.family==='melee';
export const armamentSpec=w=>w.family==='melee'?(w.chainMax?w.chainMax+'연격 · 무제한':'무제한'):w.magazine?w.magazine+' / '+w.capacity:w.capacity+'발';
