// Joint tables shared by the hull builder (tools/build_watch.mjs) and the
// animator. Hull units: feet at -.5, nose along +z, the pilot's right at -x.
const p=(x,y,z)=>({x,y,z});
const pair=(l,r=l)=>[p(-l[0],l[1],l[2]),p(r[0],r[1],r[2])];
function frame({waist,pelvis,hip,knee,ankle,shoulder,elbow,head,pack,slide,motor}){
  const [h0,h1]=pair(hip),[k0,k1]=pair(knee),[a0,a1]=pair(ankle),[s0,s1]=pair(shoulder),[e0,e1]=pair(elbow),[p0,p1]=pair(pack),[m0,m1]=pair(motor);
  return [p(...waist),p(...pelvis),h0,k0,a0,h1,k1,a1,s0,e0,s1,e1,p(...head),p0,p1,p(-slide[0],slide[1],slide[2]),m0,m1];
}
// 0 torso, 1 pelvis, 2-4 right leg, 5-7 left leg, 8-9 right arm, 10-11 left arm,
// 12 sensor head, 13-14 shoulder mounts, 15 barrel slide, 16-17 vectored motors.
export const walker=frame({waist:[0,.076,0],pelvis:[0,.020,0],hip:[.094,.020,.008],knee:[.122,-.128,.096],ankle:[.132,-.330,-.056],
  shoulder:[.206,.268,0],elbow:[.246,.112,-.010],head:[0,.338,.034],pack:[.112,.330,-.050],slide:[.248,.106,.200],motor:[.108,.196,-.176]});
export const crawler=frame({waist:[0,.072,0],pelvis:[0,-.010,0],hip:[.132,-.012,.004],knee:[.176,-.196,.050],ankle:[.188,-.396,-.010],
  shoulder:[.278,.262,-.004],elbow:[.330,.078,-.010],head:[0,.378,.044],pack:[.150,.372,-.060],slide:[.330,.074,.200],motor:[.140,.196,-.236]});
// 0 fuselage, 1 eye, 2-3 right pod and fan, 4-5 left pod and fan, 6 belly mount, 7-8 wings, 9 tail.
export const wing=[p(0,0,0),p(0,-.036,.282),p(-.214,.030,.020),p(-.214,.030,.020),p(.214,.030,.020),p(.214,.030,.020),p(0,-.086,.030),p(-.312,.030,.010),p(.312,.030,.010),p(0,.010,-.226)];
export const walkerRole={patrol:0,lead:1,raider:2,guard:3,hauler:4,marshal:5,battery:6,warden:7,fixture:8};
export const wingRole={gull:0,cutter:1,courier:2,buoy:3};
// Paint, secondary paint, accent and lens of each role, in linear light.
export const walkerPaint=[
  [[.212,.180,.108],[.060,.072,.079],[.520,.160,.022],[1.,.330,.040]],
  [[.248,.064,.030],[.074,.070,.068],[.430,.345,.205],[1.,.250,.030]],
  [[.048,.050,.056],[.250,.032,.070],[.620,.044,.120],[1.,.060,.170]],
  [[.128,.168,.142],[.052,.060,.060],[.680,.300,.030],[1.,.360,.050]],
  [[.390,.205,.038],[.070,.074,.078],[.560,.185,.024],[1.,.480,.090]],
  [[.158,.036,.033],[.205,.194,.166],[.440,.310,.120],[1.,.170,.026]],
  [[.150,.190,.232],[.056,.064,.078],[.660,.330,.040],[1.,.280,.040]],
  [[.050,.046,.052],[.250,.198,.104],[.700,.430,.110],[1.,.420,.090]],
  [[.225,.252,.254],[.070,.090,.100],[.110,.330,.345],[.240,.900,1.]]
];
export const wingPaint=[
  [[.292,.300,.294],[.066,.080,.092],[.570,.210,.026],[1.,.300,.034]],
  [[.056,.064,.074],[.220,.060,.036],[.720,.170,.024],[1.,.130,.022]],
  [[.205,.218,.212],[.070,.080,.086],[.520,.285,.036],[1.,.570,.050]],
  [[.120,.176,.196],[.056,.066,.074],[.640,.280,.030],[1.,.240,.040]]
];
const named={spam:'patrol',keeper:'lead',inspector:'lead',danRaider:'raider',bulwark:'guard',wall:'guard',barrier:'guard',condenser:'guard',breakwater:'warden',amenWarden:'warden',
  loader:'hauler',track:'hauler',porter:'hauler',cutter:'hauler',marshal:'marshal',battery:'battery'};
// A unit that never moves is a machine on a plinth, whatever hull its rules borrow.
export function hullRole(u,model,borrowed){
  const spec=u.spec??{},type=u.type??borrowed;
  if(model==='tern'){
    if(type==='courier'||type==='runner')return wingRole.courier;
    if(type==='cutter')return wingRole.cutter;
    return !spec.name||/갈매기/.test(spec.name)?wingRole.gull:wingRole.buoy;
  }
  if(spec.speed===0)return walkerRole.fixture;
  const role=named[type];
  if(role)return walkerRole[role];
  return (spec.model??borrowed)==='bulwark'?walkerRole.guard:walkerRole.patrol;
}
export const heavyRole=r=>r>=walkerRole.guard&&r<=walkerRole.warden;
