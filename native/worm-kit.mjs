// S20-A · C-03 무한 스크롤 리바이어던 kit composite (P-19 (a): the Gulf infantry 'worm' hull was checked first: scaled to
// 420 m it is a short generic capsule with no segments, plates, core or part nodes, so only its plum-and-pink palette
// carries over). After the S20-BC 3-view sheet (art-source/stage20/keyart/stage20-worm-sheet.png): a hooded head with two
// gold horns, yellow ring eyes and a round mouth ringed with drill teeth round the pink-and-yellow feed screen, side
// speaker discs with yellow chevrons; twenty ring segments of plum steel with magenta glowing seams, overlapping ivory
// armour plates with gold trim, yellow vent chevrons and a pair of burrowing claws under each; the middle segment's heart
// core window under four petal plates (they fold open for Gpi's cut); a film-strip tail.
// One skinned mesh with rigid binding (one bone per node): the whole worm is one draw call (Quest 2 budget). Each node's
// geometry is built at its own origin (x side, y dorsal, -z toward the head); the pose sets each bone from the spine.
// This kit fixes the node and socket names a dedicated GLB keeps (the game reads only these).
import * as T from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {coreDir,nodes,worm} from './worm-layout.mjs';

// The node contract (bones) and sockets.
export const wormNodes=['C03_Head',...Array.from({length:worm.segments},(_,i)=>'C03_Seg_'+String(i).padStart(2,'0')),
  ...Array.from({length:worm.tailPieces},(_,i)=>'C03_Tail_'+i),'C03_Petal_1','C03_Petal_2','C03_Petal_3','C03_Petal_4','C03_Core'];
export const wormSockets={S_Mouth:'mouth',S_Head:'head',S_Core:'core',S_Barrier:'barrier',S_Body:'body'};
const nodeIndex=Object.fromEntries(wormNodes.map((n,i)=>[n,i]));
const segName=i=>'C03_Seg_'+String(i).padStart(2,'0');
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
// Surface kinds: 0 ivory plates, 1 plum steel, 2 gold trim, 3 gunmetal (claws, teeth), 4 magenta glow, 5 yellow glow,
// 6 heart core, 7 film strip.
const K={ivory:0,plum:1,gold:2,metal:3,pink:4,yellow:5,heart:6,film:7};

class KitBuilder{
  constructor(){this.parts=[];}
  put(geometry,node,kind,tone=.5,matrix=null){
    let g=geometry.index?geometry.toNonIndexed():geometry;if(g!==geometry)geometry.dispose();
    if(matrix)g.applyMatrix4(matrix);
    const n=g.attributes.position.count,bone=nodeIndex[node];
    if(bone==null)throw new Error('unknown node '+node);
    const c=new Float32Array(n*3).fill(0),k=new Float32Array(n).fill(kind),si=new Uint16Array(n*4),sw=new Float32Array(n*4);
    for(let i=0;i<n;i++){c[i*3]=tone;c[i*3+1]=bone/64;si[i*4]=bone;sw[i*4]=1;}
    g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aKind',new T.BufferAttribute(k,1));
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new T.BufferAttribute(sw,4));
    if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
    this.parts.push(g);
  }
  box(node,kind,x,y,z,w,h,d,tone=.5,rx=0,ry=0,rz=0){this.put(new T.BoxGeometry(w,h,d),node,kind,tone,mat(x,y,z,rx,ry,rz));}
  geo(node,kind,g,x,y,z,tone=.5,rx=0,ry=0,rz=0,s=1){this.put(g,node,kind,tone,mat(x,y,z,rx,ry,rz,s));}
  // A tube along z (the segment axis), centred at z.
  tube(node,kind,r0,r1,len,z=0,seg=18,tone=.5,open=true){this.put(new T.CylinderGeometry(r0,r1,len,seg,1,open),node,kind,tone,mat(0,0,z,Math.PI/2,0,0));}
  ring(node,kind,r,width,z,seg=24,tone=.9){this.put(new T.CylinderGeometry(r,r,width,seg,1,true),node,kind,tone,mat(0,0,z,Math.PI/2,0,0));}
}
const tmp=new T.Object3D();
function mat(x,y,z,rx=0,ry=0,rz=0,s=1){tmp.position.set(x,y,z);tmp.rotation.set(rx,ry,rz);tmp.scale.setScalar(s);tmp.updateMatrix();return tmp.matrix.clone();}
// A point on the shell at angle a (0 = dorsal, + toward the right side) and radius r.
const around=(a,r)=>({x:Math.sin(a)*r,y:Math.cos(a)*r});
const spike=(r,h)=>new T.ConeGeometry(r,h,5,1).translate(0,h/2,0);

// --- one ring segment ---------------------------------------------------------------------------------------------------
// Angular cast shells with a turned edge. The sheared corners are real
// silhouettes even against the sun. They share the original skeletal draw.
function shell(b,N,w,h,d,p,a,z,tone,i,k){
  const pos=[],idx=[],uv=[];
  const outline=[[-.66,-1],[.64,-1],[1,-.74],[1,.64],[.57,1],[-.71,1],[-1,.78],[-1,-.63]];
  const levels=b.compact?[[0,1],[1,.924]]:[[0,.944],[.21,1],[.8,.978],[1,.914]];
  for(const [j,[y,r]] of levels.entries()){
    for(const [m,[u,v]] of outline.entries()){
      pos.push(u*w*r*.5,h*(y-.5)-.43*u*u,v*d*r*.5);
      uv.push(u*.48+.5,v*.48+.5);
      if(j>0){
        const a=(j-1)*8+m,c=(j-1)*8+(m+1)%8;
        idx.push(a,a+8,c,c,a+8,c+8);
      }
    }
  }
  const top=(levels.length-1)*8;
  for(let k=1;k<=6;k++)idx.push(top,top+k+1,top+k,0,k,k+1);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
  const cast=g.toNonIndexed();g.dispose();cast.computeVertexNormals();
  b.geo(N,K.ivory,cast,p.x,p.y,z,tone,.047,0,-a);
  const lift=(offset,side=0)=>[p.x+Math.sin(a)*offset+Math.cos(a)*side,p.y+Math.cos(a)*offset-Math.sin(a)*side];
  const [x,y]=lift(h*.5-.04);
  if(!b.compact||k%3===1){
    b.box(N,K.plum,x,y,z-1.9,w*.64,.36,3.3,.26,.05,0,-a);
    const [sx,sy]=lift(h*.5+.19);
    for(let j=0;j<(b.compact?1:4);j++){
      b.box(N,j===1&&i%3===1?K.yellow:K.metal,sx,sy,z-3.06+j*.73,w*.53,.26,.29,.56,-.28,0,-a);
    }
    if(!b.compact){
      for(const s of [-1,1]){
        const [xx,yy]=lift(h*.5-.09,s*w*.316);
        b.box(N,K.gold,xx,yy,z+2.1,.24,.33,3.51,.39,.05,0,-a);
        for(const dz of [1.1,3.27]){
          b.geo(N,K.metal,new T.CylinderGeometry(.26,.34,.42,6),xx,yy,dz+z,.49,0,0,-a);
        }
      }
    }
  }
}
function segment(b,i,{core=false}={}){
  const N=segName(i),n=nodes[1+i],r=n.r,L=n.s1-n.s0;
  // Plum steel core tube, slightly waisted, and the inner dark seam between rings.
  b.tube(N,K.plum,r*.9,r*.93,L*.98,0,18,.4+hash(i)*.15);
  b.tube(N,K.plum,r*.86,r*.86,1.6,-L/2+.6,18,.25);
  // The magenta seam ring at the front of the segment (the sheet's glowing joints) with a gold lip.
  b.ring(N,K.pink,r*.95,b.dredger?.67:1.1,-L/2+1.5,b.dredger?36:24,.95);
  if(b.dredger){
    b.ring(N,K.metal,r*.963,.38,-L/2+1.02,32,.39);
    for(let k=0;k<(b.compact?10:18);k++){
      const a=k*2*Math.PI/(b.compact?10:18),p=around(a,r*.965);
      b.box(N,K.plum,p.x,p.y,-L/2+1.53,1.22,.61,1.93,.35,0,0,-a);
    }
  }
  b.ring(N,K.gold,r*.985,.5,-L/2+2.3,24,.55);
  // Ivory armour plates over the back and flanks (overlapping scales; the core segment leaves its window open).
  const plates=core?[-1.65,-1.15,1.15,1.65]:[-1.55,-1.05,-.52,0,.52,1.05,1.55];
  for(const [k,a] of plates.entries()){
    const p=around(a,r*.99),w=r*.58,len=L*.86-(Math.abs(a)>1.3?2:0);
    if(b.dredger)shell(b,N,w,1.94,len,p,a,1.2,.42+hash(i*7+k)*.2,i,k);
    else b.box(N,K.ivory,p.x,p.y,1.2,w,1.7,len,.42+hash(i*7+k)*.2,.06,0,-a);
    const t=around(a,r*1.03);b.box(N,K.gold,t.x,t.y,-len/2+1.8,w*.92,.4,.5,.55,0,0,-a);
    // A raised rib down the middle plate and two plate studs.
    if(Math.abs(a)<.1){b.box(N,K.ivory,0,r*1.04,1,r*.18,.9,len*.8,.6);for(const dz of [-L*.25,L*.25])b.geo(N,K.metal,spike(.5,1.4),0,r*1.07,dz,.4);}
  }
  // Yellow vent chevrons on both flanks (the sheet's '>>' marks) on a plum louvre panel.
  for(const side of [-1,1]){
    const p=around(side*1.9,r*.97);
    b.box(N,K.plum,p.x,p.y,0,1,r*.38,L*.42,.32,0,0,-side*1.9);
    for(let k=0;k<3;k++){const q=around(side*1.9,r*1.0);
      b.box(N,K.yellow,q.x,q.y+(k-1)*r*.11,-L*.12,.3,r*.07,L*.18,.9,0,side*.5,-side*1.9);}
  }
  // Burrowing claws under the belly (gunmetal, raked back), a navy belly plate between them.
  for(const side of [-1,1]){
    const p=around(Math.PI-side*.55,r*.92);
    b.geo(N,K.metal,spike(r*.12,r*.55),p.x,p.y,L*.1,.45,Math.PI-.55,0,side*.6);
  }
  b.box(N,K.plum,0,-r*.9,0,r*.7,1.2,L*.8,.3);
}
function coreSegment(b){
  const i=worm.coreSeg,n=nodes[1+i],r=n.r,L=n.s1-n.s0;
  segment(b,i,{core:true});
  const N=segName(i);
  // The window frame (gold) round the heart and its dark well.
  b.box(N,K.gold,0,r*1.0,-L*.36,r*1.1,.8,1,.6);b.box(N,K.gold,0,r*1.0,L*.36,r*1.1,.8,1,.6);
  for(const side of [-1,1])b.box(N,K.gold,side*r*.52,r*.86,0,1,.8,L*.72,.6,0,0,-side*.5);
  b.box(N,K.plum,0,r*.72,0,r*.9,.6,L*.66,.15);
  // The heart (its own node): a faceted red-pink crystal heart in a gold cage.
  const heart=new T.SphereGeometry(r*.24,10,8);{const p=heart.attributes.position;for(let k=0;k<p.count;k++){const x=p.getX(k),y=p.getY(k),z=p.getZ(k);
    p.setXYZ(k,x*(1+.35*Math.max(0,-y/(r*.24))*0),y+Math.abs(x)*.55-(y<0?Math.abs(y)*.3:0),z*.7);}heart.computeVertexNormals();}
  b.geo('C03_Core',K.heart,heart,0,0,0,1);
  b.geo('C03_Core',K.gold,new T.TorusGeometry(r*.3,.25,6,24),0,0,0,.55,Math.PI/2,0,0);
  b.geo('C03_Core',K.gold,new T.TorusGeometry(r*.3,.25,6,24),0,0,0,.55,0,0,0);
  // Four petal plates (their own nodes): built with the hinge at the origin, lying flat toward +x (the window centre).
  for(let k=1;k<=4;k++){
    const P='C03_Petal_'+k,w=r*.7,len=L*.62;
    b.box(P,K.ivory,w/2,0,0,w,1.5,len,.5+k*.05);
    b.box(P,K.gold,w*.98,.7,0,.5,.4,len*.9,.55);
    b.box(P,K.plum,w/2,-.8,0,w*.86,.4,len*.86,.3);
    for(let s=0;s<3;s++)b.geo(P,K.metal,spike(.45,1.6),w*(.25+s*.28),.7,(s-1)*len*.3,.45);
  }
}
// --- the head ------------------------------------------------------------------------------------------------------------
function head(b){
  const H='C03_Head',n=nodes[0],r=n.r,L=n.s1-n.s0;
  // Hood shell: plum skull with ivory brow plates and the hood rim over the mouth.
  b.tube(H,K.plum,r*.98,r*.92,L*.86,2,20,.4);
  b.geo(H,K.ivory,new T.SphereGeometry(r*1.02,18,10,0,Math.PI*2,0,Math.PI*.55),0,r*.1,4,.55,-Math.PI/2+.25,0,0);
  for(const [k,a] of [-1.1,-.55,0,.55,1.1].entries()){const p=around(a,r*1.07);
    if(b.dredger)shell(b,H,r*.57,2.29,L*.69,p,a,-2,.48+k*.03,1,k);
    else b.box(H,K.ivory,p.x,p.y,-2,r*.52,1.6,L*.55,.5+k*.03,-.15,0,-a);
    const t=around(a,r*1.11);b.box(H,K.gold,t.x,t.y,-L*.27,r*.48,.4,.5,.55,0,0,-a);}
  // Mouth: a gold ring and the drill-toothed rim at the front; the feed screen deep inside (pink and yellow chevrons).
  const mz=-L/2;
  b.ring(H,K.gold,r*.86,2.2,mz+.6,28,.6);
  b.ring(H,K.plum,r*.78,4,mz+2.6,28,.2);
  for(let k=0;k<18;k++){const a=k/18*Math.PI*2,p=around(a,r*.74);
    b.geo(H,K.metal,new T.ConeGeometry(1.2,5.2,5,1).translate(0,2.6,0),p.x,p.y,mz+1.2,.45,-Math.PI/2+.0,0,0);
    b.geo(H,K.metal,new T.ConeGeometry(.9,3.6,5,1).translate(0,1.8,0),p.x*.9,p.y*.9,mz+1.6,.4,0,0,Math.atan2(-p.x,p.y)+Math.PI);}
  b.geo(H,K.pink,new T.CircleGeometry(r*.6,20),0,0,mz+6.5,.9,0,Math.PI,0);
  for(let k=0;k<5;k++){const y=(k-2)*r*.17;b.box(H,k%2?K.yellow:K.pink,0,y,mz+6.2,r*.62,r*.07,.2,.95);
    for(const s of [-1,1])b.box(H,K.pink,s*r*.4,y,mz+6.1,r*.14,r*.05,.2,.95,0,0,s*.6);}
  // Yellow ring eyes under the hood brow, the side speaker discs with chevrons.
  for(const side of [-1,1]){
    b.geo(H,K.yellow,new T.TorusGeometry(r*.13,.55,6,20),side*r*.42,r*.52,mz+4,.95,0,side*.35,0);
    b.geo(H,K.yellow,new T.CircleGeometry(r*.07,12),side*r*.42,r*.52,mz+4.1,.95,0,Math.PI+side*.35,0);
    b.geo(H,K.gold,new T.CylinderGeometry(r*.26,r*.26,1.2,20,1),side*r*.98,0,2,.55,0,0,Math.PI/2);
    b.geo(H,K.plum,new T.CylinderGeometry(r*.19,r*.19,1.3,20,1),side*r*1.0,0,2,.3,0,0,Math.PI/2);
    for(let k=0;k<2;k++)b.box(H,K.yellow,side*r*1.06,(k-.5)*r*.12,2,.3,r*.08,r*.18,.95,0,0,0);
  }
  // Two gold horns sweeping back off the hood.
  for(const side of [-1,1])b.geo(H,K.gold,new T.ConeGeometry(2.4,r*1.2,6,1).translate(0,r*.6,0),side*r*.55,r*.85,2,.62,.85,0,-side*.35);
  // Belly claws under the jaw.
  for(const side of [-1,1]){const p=around(Math.PI-side*.5,r*.9);b.geo(H,K.metal,spike(r*.11,r*.5),p.x,p.y,0,.45,Math.PI-.5,0,side*.55);}
}
// --- the film-strip tail ------------------------------------------------------------------------------------------------
function tail(b){
  for(let i=0;i<worm.tailPieces;i++){
    const N='C03_Tail_'+i,n=nodes[1+worm.segments+i],L=n.s1-n.s0,w=n.r*2;
    b.box(N,K.plum,0,0,0,w,1.4,L*.98,.35);
    for(let k=0;k<3;k++){b.box(N,K.film,0,.75,(k-1)*L*.31,w*.62,.2,L*.24,.8);}
    for(const s of [-1,1])for(let k=0;k<6;k++)b.box(N,K.gold,s*w*.42,.78,(k-2.5)*L*.16,w*.08,.2,L*.07,.55);
  }
}

// --- the S2 surface ------------------------------------------------------------------------------------------------------
const glsl=`
float wHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float wNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(wHash(i),wHash(i+vec2(1,0)),f.x),mix(wHash(i+vec2(0,1)),wHash(i+vec2(1,1)),f.x),f.y);}
float wEdge(float u,float span){float f=fract(u/span);return min(f,1.-f)*span;}
`;
export function wormMaterial(state){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.7,metalness:.1});
  m.onBeforeCompile=shader=>{
    shader.uniforms.wNodeGlow={value:state.nodeGlow};shader.uniforms.wClock=state.clock;shader.uniforms.wHeart=state.heart;
    shader.vertexShader='attribute float aKind;varying float wKind,wNode;varying vec3 wLocal,wLN,wWN;varying vec2 wUv;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwKind=aKind;wNode=color.g*64.;wLocal=position;wLN=normal;wUv=uv;')
      .replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\nwWN=normalize(mat3(modelMatrix)*objectNormal);');
    shader.fragmentShader='uniform float wNodeGlow[32];uniform float wClock,wHeart;varying float wKind,wNode;varying vec3 wLocal,wLN,wWN;varying vec2 wUv;\nvec3 wGlow;float wRough,wMetal;\n'+glsl+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 n=normalize(wWN),an=abs(wLN);float kind=floor(wKind+.5),tone=diffuseColor.r;int node=int(wNode+.5);
      float glow=wNodeGlow[node];
      vec2 side=an.x>an.z&&an.x>an.y?wLocal.zy:an.y>an.z?wLocal.xz:wLocal.xy;
      vec2 q=min(wUv,1.-wUv);float bevel=1.-smoothstep(.006,.035,min(q.x,q.y));
      float up=smoothstep(.45,.85,n.y),under=smoothstep(.2,.7,-n.y);
      vec3 dust=vec3(.78,.52,.32)*(.9+.1*wNoise(wLocal.xz*.5));
      vec3 c=diffuseColor.rgb;wGlow=vec3(0.);wRough=.7;wMetal=.1;
      if(kind<.5){
        // Ivory ceramic plates: uneven panels, recessed seams with grime, fake bevels, chips to the plum undercoat,
        // sand scouring on the leading edges, dust in the up faces.
        float sx=3.+2.5*wHash(floor(side/vec2(7.,6.))+tone*7.),sy=2.5+2.*wHash(floor(side/vec2(6.,7.))+tone*3.);
        float seam=1.-smoothstep(.0,.09,min(wEdge(side.x,sx),wEdge(side.y,sy)));
        c=mix(vec3(.74,.68,.58),vec3(.90,.86,.76),wNoise(side*.13+tone*13.))*(1.-.45*seam);
        c=mix(c,c*.84,step(.7,wHash(floor(side/vec2(sx,sy))+tone*5.))*.6);
        c+=bevel*vec3(.12,.11,.09);
        float chip=smoothstep(.76,.86,wNoise(side*.9+tone*4.))*max(bevel,seam*.6);
        c=mix(c,vec3(.30,.10,.24),chip*.8);
        float scour=smoothstep(.55,.9,wNoise(vec2(side.x*1.6,wLocal.y*.08+tone)))*(1.-up);
        c=mix(c,c*vec3(1.02,.92,.82),scour*.35);
        c=mix(c,c*.66,under*.55);
        wRough=mix(.5,.86,seam);wMetal=.05;
      }else if(kind<1.5){
        // Plum steel: riveted bands, a satin sheen, rust-dark grime in the recesses.
        float rib=1.-smoothstep(.0,.06,wEdge(side.y,2.2));float riv=step(.8,wHash(floor(side*1.4)))*step(wEdge(side.x,2.8),.32);
        c=vec3(.30,.09,.24)*(.78+.4*wNoise(side*.25+tone*9.))*(1.-.35*rib)+riv*vec3(.14,.08,.1);
        c+=bevel*vec3(.14,.06,.12);c*=.8+tone*.5;wRough=.4;wMetal=.66;
      }else if(kind<2.5){
        c=vec3(.70,.52,.24)*(.8+.35*wNoise(vec2(side.x*3.,side.y*.2)))+bevel*vec3(.25,.2,.1);wRough=.3;wMetal=.9;
      }else if(kind<3.5){
        c=vec3(.22,.20,.21)*(.8+.4*wNoise(side*1.4))+bevel*vec3(.12);c=mix(c,vec3(.55,.42,.30),smoothstep(.6,.9,wNoise(side*.7))*.3);wRough=.36;wMetal=.8;
      }else if(kind<4.5){
        // Magenta seams: a scrolling pulse runs head to tail (the 'infinite scroll').
        float run=.6+.4*sin(wClock*4.-wNode*.9);c=vec3(1.,.3,.7);wGlow=vec3(1.,.22,.62)*(1.1+.6*run)*max(glow,.06);wRough=.3;wMetal=0.;
      }else if(kind<5.5){
        c=vec3(1.,.82,.2);wGlow=vec3(1.,.78,.16)*(1.2+.3*sin(wClock*3.+wLocal.y))*max(glow,.06);wRough=.3;wMetal=0.;
      }else if(kind<6.5){
        // The heart core: deep red to hot pink, beating, brighter while exposed.
        float beat=.55+.45*pow(abs(sin(wClock*3.2)),6.);c=vec3(.9,.1,.3);
        wGlow=vec3(1.,.12,.36)*(.5+1.6*beat)*(.25+wHeart*1.6);wRough=.15;wMetal=.1;
      }else{
        float frame=step(.15,min(wUv.x,1.-wUv.x))*step(.1,min(wUv.y,1.-wUv.y));
        c=mix(vec3(.25,.12,.2),vec3(.98,.84,.92),frame);wGlow=vec3(.9,.6,.8)*frame*.45*max(glow,.06);wRough=.4;wMetal=.1;
      }
      // Desert dust settles on every face that looks up (glow stays clear), heavier on the plates.
      if(kind<3.5){c=mix(c,dust,up*(kind<.5?.38:.26));wRough=mix(wRough,.9,up*.5);}
      // A dead node greys out (the fall).
      if(glow<.2&&kind>3.5)c*=.4;
      diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=wGlow;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(wRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(wMetal,0.,1.);');
  };
  m.customProgramCacheKey=()=>'worm-kit-s2';
  return m;
}

// Build the kit: one skinned mesh, one bone per node (flat under the root).
export function buildWorm({dredger=false,compact=false}={}){
  const b=new KitBuilder();
  b.dredger=dredger;b.compact=compact;
  head(b);
  for(let i=0;i<worm.segments;i++)if(i!==worm.coreSeg)segment(b,i);
  coreSegment(b);tail(b);
  const geometry=mergeGeometries(b.parts);for(const g of b.parts)g.dispose();
  geometry.computeBoundingSphere();
  const state={clock:{value:0},heart:{value:0},nodeGlow:new Array(32).fill(1)};
  const material=wormMaterial(state);
  const root=new T.Group();root.name='worm-leviathan';
  const bones=wormNodes.map(name=>{const bone=new T.Bone();bone.name=name;return bone;});
  const rootBone=new T.Bone();rootBone.name='C03_Root';for(const bone of bones)rootBone.add(bone);
  const mesh=new T.SkinnedMesh(geometry,material);mesh.name='worm-leviathan-kit';mesh.frustumCulled=false;
  mesh.add(rootBone);mesh.bind(new T.Skeleton(bones));
  root.add(mesh);
  return {root,mesh,bones:Object.fromEntries(bones.map(b=>[b.name,b])),state,triangles:geometry.attributes.position.count/3};
}
const basis=new T.Matrix4(),m4=new T.Matrix4(),hinge=new T.Matrix4(),q=new T.Quaternion(),sc=new T.Vector3(),pos=new T.Vector3();
const xA=new T.Vector3(),yA=new T.Vector3(),zA=new T.Vector3();
function setBone(bone,fr,{roll=0,scale=1}={}){
  const c=Math.cos(roll),s=Math.sin(roll);
  // Roll the side and dorsal axes about the forward axis (the core segment turns its window to the cut side).
  xA.set(fr.side.x*c-fr.up.x*s,fr.side.y*c-fr.up.y*s,fr.side.z*c-fr.up.z*s);
  yA.set(fr.up.x*c+fr.side.x*s,fr.up.y*c+fr.side.y*s,fr.up.z*c+fr.side.z*s);
  zA.set(-fr.f.x,-fr.f.y,-fr.f.z);
  basis.makeBasis(xA,yA,zA);
  bone.quaternion.setFromRotationMatrix(basis);bone.position.set(fr.c.x,fr.c.y,fr.c.z);bone.scale.setScalar(scale);
}
// Pose the kit from the spine frames. petal: 0 closed .. 1 open; heart: 0 hidden .. 1 bright; theta: the window's turn.
export function poseWorm(kit,frames,{petal=0,heart=0,theta=0,ground=()=>0}={}){
  const {bones}=kit;
  for(let k=0;k<frames.length;k++){
    const fr=frames[k],name=k===0?'C03_Head':k<=worm.segments?segName(k-1):'C03_Tail_'+(k-1-worm.segments);
    // Nodes wholly under the sand fold to nothing (no hidden overdraw).
    const half=(fr.s1-fr.s0)/2+fr.r,buried=fr.c.y+half<ground(fr.c.x,fr.c.z)-1;
    setBone(bones[name],fr,{roll:k===1+worm.coreSeg?theta:0,scale:buried?0:1});
  }
  const fr=frames[1+worm.coreSeg],r=fr.r,L=fr.s1-fr.s0;
  const d=coreDir(fr,theta),buried=fr.c.y+r<-2;
  // The heart: at the window, scaled in while the window is open.
  bones.C03_Core.position.set(fr.c.x+d.x*r*.55,fr.c.y+d.y*r*.55,fr.c.z+d.z*r*.55);
  bones.C03_Core.quaternion.copy(bones[segName(worm.coreSeg)].quaternion);
  bones.C03_Core.scale.setScalar(buried?0:.55+.45*heart);
  // Petals: hinged on the window edges (left, right, front, back), folding out to 110 degrees.
  const seg=bones[segName(worm.coreSeg)];seg.updateMatrix();
  const open=petal*1.92;
  [[-1,0],[1,0],[0,-1],[0,1]].forEach(([sx,sz],i)=>{
    const P=bones['C03_Petal_'+(i+1)];
    const hx=sx*r*.62,hz=sz*L*.38,hy=r*.96;
    // In the segment frame: the hinge point, the petal laid toward the window centre, then folded outward.
    const yaw=sx?(sx<0?0:Math.PI):(sz<0?-Math.PI/2:Math.PI/2);
    m4.makeRotationY(yaw);hinge.makeRotationZ(open);m4.multiply(hinge);
    if(sz){m4.makeRotationY(yaw);hinge.makeRotationZ(open);m4.multiply(hinge);}
    hinge.makeTranslation(hx,hy,hz);hinge.multiply(m4);
    m4.copy(seg.matrix).multiply(hinge);
    m4.decompose(pos,q,sc);P.position.copy(pos);P.quaternion.copy(q);P.scale.setScalar(buried?0:sz?.62:1);
  });
}
