// S15: the JEPA frame, one definition for chapter 15 and every later meeting (21, 24, 27, 29, 30 and an arena).
// 제파 (JEPA) 〈비-LLM 물리 예측 구체〉 reuses its Gulf campaign design, the 'orbit' hull (Gulf rival-jepa, the original
// Super AI Wars mech art pack/art/mech/rival-jepa.webp), at the 원안 scale (a 30 m sphere) and repainted to the S15
// three-view sheet (art-source/stage15/keyart/stage15-jepa-sheet.png): a perfect sphere of square mirror-chrome tiles in
// silver and dark slate with a scattered checker of glowing gold tiles; one giant almond eye across the front (white tiled
// sclera, a huge golden iris split by a black vertical slit pupil) under a heavy tiled eyelid band; four dark glass glyph
// panels floating around it (crosshair circle, triangle, double arrow, XY axis corner); the hull's three golden orbit rings
// (drawn closer to the sphere, as on the sheet); a segmented chrome ring under the base; a small satellite eye-sphere.
// It has no arms, legs or barrels: it fires gravity beams from the eye. No human figure is modelled anywhere.
// The pieces join the hull's tinted batch (the same semi-real S2 combat finish, rim and wear). A dedicated high-detail GLB
// is later BOSS-MECH work. A field that shows these frames awaits prepareJepaKit() before the traffic templates.
import {enemies} from '../content/stages.mjs';
import {hullDesigns} from '../content/campaign/hulls.mjs';

export const jepaModel='rival-jepa-prophet',polarDroneModel='rival-polar-drone';
// sRGB, from the S15 sheet (원안 2.2: chrome silver #FFFFFF, geometric gold #FDE68A, the original slate #303443).
export const jepaPaint={chrome:0xc9ced8,mirror:0xe9edf3,slate:0x303443,gold:0xfde68a,lamp:0xffc469,iris:0xffb12e,sclera:0xeef2f6,
  pupil:0x07070c,glass:0x161a24,cyan:0x38bdf8,white:0xf1f5f9};
// 원안 3: a 30 m sphere. The orbit hull's ball is 2.1 units across at scale radius/1.65, so the design radius is 23.6.
export const jepaSize={diameter:30,designRadius:23.6};
const hullScale=jepaSize.designRadius/1.65;
// Height of the sphere's centre over the unit origin (the hull's body sits at base 1.35 x scale) and its radius.
export const jepaCentre=1.35*hullScale,jepaRadius=jepaSize.diameter/2;
let geometry=null,loading=null;
export const jepaKitReady=()=>Boolean(geometry);
export function prepareJepaKit(){
  loading??=import('../render/geometry.mjs').then(m=>{geometry=m;}).catch(error=>{loading=null;console.warn('JEPA kit unavailable',error);});
  return loading;
}
const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const rgb=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255].map(linear);
// The orbit hull's fixed workshop tones (iron joints, seal, steel, the warm bore) follow the sheet.
const tables={
  jepa:{0x293640:0x303443,0x17232d:0x1c1f2a,0x9babad:0xd6dbe4,0xffb97a:0xffc469},
  drone:{0x293640:0x8a96a6,0x17232d:0x3c4654,0x9babad:0xe8edf2,0xffb97a:0x9be4ff},
};
const toned=Object.fromEntries(Object.entries(tables).map(([k,t])=>[k,Object.entries(t).map(([from,to])=>[rgb(Number(from)),rgb(to)])]));
function retone(root,key){
  root.traverse(mesh=>{
    const tint=mesh.isMesh&&mesh.geometry.attributes.tint;
    if(!tint)return;
    for(let i=0;i<tint.count;i++){
      const r=tint.getX(i),g=tint.getY(i),b=tint.getZ(i);
      for(const [from,to] of toned[key])if(Math.abs(from[0]-r)+Math.abs(from[1]-g)+Math.abs(from[2]-b)<1e-4){tint.setXYZ(i,...to);break;}
    }
    tint.needsUpdate=true;
  });
}
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
// A point on the sphere (hull units) and the plate rotation whose local -z faces outward (Euler XYZ).
const R=1.07;
function onSphere(lat,lon,r=R){
  const d=[Math.cos(lat)*Math.sin(lon),Math.sin(lat),-Math.cos(lat)*Math.cos(lon)];
  const b=-Math.asin(Math.max(-1,Math.min(1,d[0]))),a=Math.atan2(d[1],-d[2]);
  return {p:d.map(v=>v*r),rx:a,ry:b};
}
// The eye: the almond across the front (longitude ±50°, latitude ±25°) holds no tiles.
const inEye=(lat,lon)=>Math.abs(lon)<.9&&(lat/.42)**2+(lon/.9)**2<1;
function dressJepa({root,body}){
  const dressing={glyphs:null,satellite:null,iris:null,pose:poseJepa};
  if(!geometry)return dressing;
  retone(root,'jepa');
  const {addBatch,node}=geometry,p=jepaPaint;
  // The sheet draws three glowing gold orbit rings at about 1.4~1.7 sphere radii. S15-POLISH: the hull's torus rings are
  // 1.08~1.36 units across the 1.05 ball (the first cut's 0.5 scale sank them inside the shell, unseen); 1.3 puts them at
  // 1.3~1.7 radii, recoloured from the hull's chrome trim to glowing gold.
  // The hull's thick torus reads as a solid band at that size, so it is folded away and the sheet's thin dashed gold
  // orbits are drawn instead (three tilted rings of dashes that turn slowly, each with an arrow tip).
  for(const c of body.children)if([.42,1.26,2.1].some(v=>Math.abs(c.rotation.z-v)<1e-6))c.scale.setScalar(1e-4);
  const orbits=[];
  for(let k=0;k<3;k++){
    const tilt=node(body,0,0,0);tilt.rotation.set(1.18-k*.22,k*.5,.42+k*.84);tilt.name='jepa-orbit-'+k;
    const spin=node(tilt,0,0,0),r=1.42+k*.14,n=44;
    addBatch(spin,b=>{
      for(let j=0;j<n;j++){if(j>n-4)continue;const a0=j/n*Math.PI*2,a1=a0+Math.PI*2/n*.58;
        b.link([Math.cos(a0)*r,Math.sin(a0)*r,0],[Math.cos(a1)*r,Math.sin(a1)*r,0],.02,0xffcf55,.02,1);}
      const a=(n-4)/n*Math.PI*2,tip=[Math.cos(a)*r,Math.sin(a)*r,0];
      for(const s of [-1,1])b.link(tip,[tip[0]-Math.cos(a+s*.5)*.12+Math.sin(a)*.12,tip[1]-Math.sin(a+s*.5)*.12-Math.cos(a)*.12,0],.022,0xffcf55,.022,1);
    });
    orbits.push({spin,speed:(.18+k*.07)*(k%2?-1:1)});
  }
  dressing.orbits=orbits;
  // S15-POLISH: the hull's own lens eye (trim disc, dark seal, lamp lens) stood in front of the sheet's iris and drew a
  // black ring round it and a lamp over the slit pupil; it is folded back behind the white sclera.
  for(const c of body.children){if(!c.isMesh)continue;const pos=c.geometry.attributes.position;let moved=false;
    for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      if(z<-.9&&Math.hypot(x,y-.06)<.72){pos.setZ(i,z+.4);moved=true;}}
    if(moved){pos.needsUpdate=true;c.geometry.computeBoundingSphere();}}
  // It floats on no thrusters: the hull's two main jets go into the sphere (no plume).
  for(const c of body.children)if(c.userData?.role==='main'){c.userData.throatRadius=.001;c.position.set(0,0,0);c.scale.setScalar(1e-4);}
  addBatch(body,b=>{
    // The tiled shell: twelve latitude bands of square mirror-chrome tiles, silver and dark slate, with glowing gold tiles.
    b.part('ball',0,0,0,2.1,2.1,2.1,p.chrome);
    const bands=12;
    for(let i=0;i<bands;i++){
      const lat=-Math.PI/2+(i+.5)/bands*Math.PI,ring=Math.max(4,Math.round(26*Math.cos(lat)));
      const tall=Math.PI*R/bands*.97,wide=2*Math.PI*R*Math.cos(lat)/ring*.97;
      for(let j=0;j<ring;j++){
        const lon=-Math.PI+(j+.5)/ring*Math.PI*2;
        if(inEye(lat,lon))continue;
        // S15-POLISH: the sheet's checker is about half dark slate (the first cut read pale grey in the snow light).
        const k=hash(i*31+j*7.3),gold=k>.88,{p:q,rx,ry}=onSphere(lat,lon);
        const col=gold?p.lamp:k>.62?p.chrome:k>.46?p.mirror:p.slate;
        b.part('plate',q[0],q[1],q[2],wide,tall,.025,col,rx,ry,0,gold?.75:0);
      }
    }
    // The eyelid band: a heavy tiled lip above and below the almond, standing proud of the shell.
    for(const [sign,lat0] of [[1,.36],[-1,-.38]])for(let k=-6;k<=6;k++){
      const lon=k*.15,lat=lat0*Math.sqrt(Math.max(.05,1-(lon/.98)**2))+sign*.1,{p:q,rx,ry}=onSphere(lat,lon,R+.05);
      b.part('plate',q[0],q[1],q[2],.17,.1,.1,k%2?p.slate:p.chrome,rx,ry,0);
    }
    // The white tiled sclera bulging out of the almond.
    b.part('ball',0,0,-.7,1.86,.9,1.0,p.sclera,0,0,0,.18);
    for(let k=-3;k<=3;k++)b.part('plate',k*.2,0,-1.12+Math.abs(k)*.035,.012,.74-Math.abs(k)*.1,.02,0xc8ced8,0,-k*.18,0);
  });
  // The golden iris and the black slit pupil (they swell while a beam charges).
  const iris=node(body,0,0,-1.2);iris.name='jepa-iris';
  addBatch(iris,b=>{
    // S15-POLISH: a shaded iris (outer amber, inner gold ring, fine radial fibres), the almond slit pupil the height of
    // the iris, a catch-light.
    b.part('round',0,0,0,.76,.06,.76,p.iris,Math.PI/2,0,0,.6);
    b.part('round',0,0,-.035,.5,.02,.5,0xffd45a,Math.PI/2,0,0,.85);
    b.part('ring',0,0,-.02,.95,.95,.5,0xc98a1c,0,0,0,.5);
    b.part('ring',0,0,-.05,.62,.62,.35,p.gold,0,0,0,1);
    for(let k=0;k<24;k++){const a=k*Math.PI/12;b.link([Math.sin(a)*.1,Math.cos(a)*.1,-.05],[Math.sin(a)*.35,Math.cos(a)*.35,-.05],.008,0xfff2b0,.006,1);}
    b.part('ball',0,0,-.07,.15,.68,.06,p.pupil);
    b.part('ball',-.15,.15,-.1,.1,.07,.03,0xffffff,0,0,0,1);
  });
  dressing.iris=iris;
  // The segmented chrome ring under the base, with gold lamps.
  addBatch(body,b=>{
    for(let k=0;k<8;k++){const a=k*Math.PI/4+.2;b.part('plate',Math.sin(a)*.72,-1.24,Math.cos(a)*.72,.42,.08,.16,p.chrome,0,a,0);
      b.part('plate',Math.sin(a)*.72,-1.29,Math.cos(a)*.72,.22,.03,.06,p.lamp,0,a,0,.8);}
  });
  // Four dark glass glyph panels floating around it (one pivot each, they drift).
  const glyphs=[];
  const panels=[['crosshair',-.6,.72],['triangle',.62,.74],['arrow',.85,-.32],['axis',-.86,-.5]];
  for(const [kind,lon,lat] of panels){
    const pivot=node(body,0,0,0);pivot.name='jepa-glyph-'+kind;
    const {p:q,rx,ry}=onSphere(lat,lon,1.62);
    addBatch(pivot,b=>{
      b.part('plate',q[0],q[1],q[2],.62,.5,.04,p.glass,rx,ry,0);
      const at=(x,y)=>{const c=Math.cos(ry),s=Math.sin(ry),ca=Math.cos(rx),sa=Math.sin(rx);
        // panel-local (x,y,-0.03) -> hull (Euler XYZ: Rx(a) Ry(b))
        const lx=x,ly=y,lz=-.03,x1=lx*c+lz*s,z1=-lx*s+lz*c,y2=ly*ca-z1*sa,z2=ly*sa+z1*ca;
        return [q[0]+x1,q[1]+y2,q[2]+z2];};
      const line=(a,c)=>b.link(at(...a),at(...c),.022,p.gold,.01,.95);
      // S15-POLISH: the sheet's gold frame round each glass panel.
      for(const [a,c] of [[[-.29,-.23],[.29,-.23]],[[.29,-.23],[.29,.23]],[[.29,.23],[-.29,.23]],[[-.29,.23],[-.29,-.23]]])b.link(at(...a),at(...c),.016,p.gold,.012,.7);
      if(kind==='crosshair'){for(let k=0;k<16;k++){const a0=k*Math.PI/8,a1=a0+Math.PI/8;line([Math.cos(a0)*.15,Math.sin(a0)*.15],[Math.cos(a1)*.15,Math.sin(a1)*.15]);}
        line([-.22,0],[.22,0]);line([0,-.2],[0,.2]);}
      else if(kind==='triangle'){line([0,.17],[-.17,-.13]);line([-.17,-.13],[.17,-.13]);line([.17,-.13],[0,.17]);}
      else if(kind==='arrow'){line([-.22,0],[.22,0]);for(const s of [-1,1]){line([s*.22,0],[s*.13,.08]);line([s*.22,0],[s*.13,-.08]);}}
      else{line([-.18,-.15],[.2,-.15]);line([-.18,-.15],[-.18,.18]);line([.2,-.15],[.12,-.09]);line([.2,-.15],[.12,-.21]);
        line([-.18,.18],[-.24,.1]);line([-.18,.18],[-.12,.1]);}
    });
    glyphs.push({pivot,phase:hash(lon*9)*6.28});
  }
  dressing.glyphs=glyphs;
  // The small satellite eye-sphere on its own orbit.
  const satellite=node(body,0,0,0);satellite.name='jepa-satellite';
  addBatch(satellite,b=>{
    b.part('ball',1.75,-.95,-.4,.42,.42,.42,p.chrome);
    for(let k=0;k<6;k++){const a=k*1.05;b.part('plate',1.75+Math.sin(a)*.2,-.95+Math.cos(a)*.2,-.4+.08,.07,.07,.02,k%2?p.lamp:p.slate,0,0,0,k%2?.7:0);}
    b.part('ball',1.75,-.95,-.6,.24,.15,.06,p.sclera);
    b.part('round',1.75,-.95,-.63,.12,.02,.12,p.iris,Math.PI/2,0,0,1);
    b.link([1.05,-.62,-.25],[1.6,-.9,-.38],.02,p.gold,.01,.8);
  });
  dressing.satellite=satellite;
  return dressing;
}
// The glyph panels drift, the satellite orbits, the iris swells while a beam charges and stutters on a prediction error.
function poseJepa(d,c,u,time){
  for(const {spin,speed} of d.orbits??[])spin.rotation.z=time*speed;
  for(const {pivot,phase} of d.glyphs??[]){pivot.rotation.y=Math.sin(time*.23+phase)*.35;pivot.rotation.x=Math.sin(time*.17+phase*1.7)*.12;}
  if(d.satellite){d.satellite.rotation.y=time*.42;d.satellite.rotation.z=Math.sin(time*.3)*.25;}
  if(d.iris){
    const charge=u.jepaCharge??0,error=u.jepaError>time?1:0;
    d.iris.scale.setScalar(1+.18*charge+(error?.08*Math.sin(time*40):0));
    d.iris.position.x=error?Math.sin(time*31)*.03:0;
  }
}
// 극지 감시 드론: the lens hull in polar white with a cyan sensor ring.
function dressDrone({root,body}){
  if(!geometry)return null;
  retone(root,'drone');
  const {addBatch}=geometry,p=jepaPaint;
  addBatch(body,b=>{
    b.part('ring',0,.02,0,2.3,2.3,1.1,p.white,Math.PI/2,0,0);
    b.part('round',0,-.05,-.72,1.0,.16,1.0,p.slate,Math.PI/2);
    b.part('round',0,-.05,-.82,.5,.1,.5,p.cyan,Math.PI/2,0,0,.85);
    for(let k=0;k<3;k++){const a=k*2.09+.5;b.part('fin',Math.sin(a)*1.0,0,Math.cos(a)*1.0,.42,.05,.5,p.chrome,0,a,0);}
  });
  return null;
}
const register=(id,design)=>{if(!hullDesigns[id])hullDesigns[id]=design;};
register(jepaModel,{id:'jepa',shape:'orbit',paint:jepaPaint.slate,trim:jepaPaint.chrome,light:jepaPaint.lamp,radius:jepaSize.designRadius,dress:dressJepa});
register(polarDroneModel,{id:'polar-drone',shape:'lens',paint:0xdfe6ee,trim:jepaPaint.chrome,light:jepaPaint.cyan,radius:2.2,dress:dressDrone});

// --- the frame (one definition) -----------------------------------------------------------------------------------------
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.67,rotation:[]},{at:.33,rotation:[]}]};
// 원안 3: '1회차 격파 불가 (절대 예측 장벽)'. The AP is never spent in chapter 15 (every hit is read and dodged or refracted);
// the HUD column reads its name and the barrier. A later chapter that lets it be broken sets its own AP.
export const jepaFrame=(rest={})=>({...enemies.spam,guard:null,fieldBoss:false,boss:emptyBoss,name:'제파 · 절대 예측 장벽',model:jepaModel,
  hp:99999,stability:99999,speed:18,center:jepaCentre,radius:jepaRadius,hullScale:1,staggerDuration:0,directMultiplier:1,
  impactRecovery:9999,markerColor:jepaPaint.lamp,volley:null,unarmed:true,flightRole:'fixed',altitude:0,...rest});
// 원안 3 ① 미래 좌표 선제 포격: the gravity beam (620) lands where the pilot's velocity puts them 0.8 s from now; the EM impact
// ring shows the spot for those 0.8 s. ③ 토큰 조준 무효화: a locked round is read and dodged; ② the geometric lattice (720,
// Gulf JEPA's band) with gaps and a height a jump clears; ④ the 150 s error (Δ0.04 s).
export const jepaRules={
  predict:{name:'미래 좌표 선제 포격',lead:.8,damage:620,impact:120,radius:7.5,height:14,maxLead:36},
  lattice:{name:'3중 기하학 파동 격자',tell:1.2,damage:720,impact:140,cell:54,half:3.5,height:16,reach:170,fire:.45},
  dodge:{name:'토큰 조준 무효화',read:.1,slide:4.5,seconds:.32},
  error:{name:'예측 오차',delta:.04,behind:.62,scatter:9},
};
export const jepaInk=jepaPaint;
