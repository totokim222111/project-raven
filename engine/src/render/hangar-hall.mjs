import * as T from 'three';
import {Batch} from './geometry.mjs';
import {deckPlates} from './yard-deck.mjs';
import {berths,offices,stations} from '../engine/hangar-floor.mjs';
import {frames} from '../content/frames.mjs';
import {partners} from '../content/partners.mjs';

const steel=0x607581,deep=0x273944,metal=0xaab8b5,paint=0xadbeb8,teal=0x438786;
const rust=0xc06b36,yellow=0xe9b45e,cold=0xdaf8f3;
const box=(b,x,y,z,w,h,d,c,e=0)=>b.part('box',x,y,z,w,h,d,c,0,0,0,e);
const cyl=(b,x,y,z,w,h,c)=>b.part('round',x,y,z,w,h,w,c);
const beam=(b,a,end,w,c,d=w)=>b.link(a,end,w,c,d);

export function hangarFinishes(){
  const loader=new T.TextureLoader(),panels=loader.load('./assets/art/armor-panel.webp'),shadow=loader.load('./assets/art/hangar-occlusion.webp');
  panels.wrapS=panels.wrapT=T.RepeatWrapping;panels.anisotropy=shadow.anisotropy=4;
  return {panels:{value:panels},floorShadow:{value:shadow}};
}
export function hallMaterial(finishes,hull=false){
  const material=new T.ShaderMaterial({uniforms:{deck:{value:deckPlates},...finishes,hull:{value:+hull},progress:{value:0}},
    vertexShader:`attribute vec3 tint;attribute vec2 baked;attribute float glow;varying vec2 ambient;varying vec3 P,N,C,Q;varying float E;
      void main(){vec4 world=modelMatrix*vec4(position,1.);P=world.xyz;Q=position;
        N=normalize(mat3(modelMatrix)*normal);C=tint;E=glow;ambient=baked;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D deck,panels,floorShadow;uniform float hull,progress;varying vec2 ambient;varying vec3 P,N,C,Q;varying float E;
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-P),sun=normalize(vec3(-.76,.62,-.29)),r=reflect(-v,n);
        float up=max(0.,n.y),k=max(0.,dot(n,sun)),rim=pow(1.-max(0.,dot(n,v)),3.);
        float window=1.-smoothstep(1.58,2.15,abs(mod(P.z+.48*P.x+4.2,11.)-5.5));
        float strip=.5+.5*cos((P.z+.46*P.x)*.571);
        vec3 an=abs(n);vec2 plane=an.y>max(an.x,an.z)?Q.xz:an.x>an.z?vec2(Q.z,Q.y):Q.xy;
        vec3 finish=texture2D(panels,plane*(hull>.5?.40:.19)).rgb;
        vec3 a=C*mix(.68,1.10,finish.r);float occlusion=1.,direct=1.;
        if(hull<.5 && P.y<.33 && n.y>.72){
          vec3 plate=texture2D(deck,P.xz*.32).rgb;
          vec2 s=texture2D(floorShadow,vec2((P.x+16.)/32.,1.-(P.z+61.)/71.)).rg;
          a=mix(a,a*(.33+plate.g*1.70),.79);
          direct=1.-.89*s.r;occlusion=1.-.69*s.g-.11*s.r;
        }else if(hull>.5){
          occlusion=mix(.21,1.,ambient.x*ambient.x);
          direct=mix(.08,1.,smoothstep(.17,.88,ambient.y));
        }
        float daylight=.20+.80*window,foot=clamp(P.y/5.,0.,1.);
        vec3 indirect=vec3(.15,.23,.29)+up*vec3(.20,.24,.24)+foot*vec3(.075,.083,.074);
        indirect+=max(0.,dot(n,normalize(vec3(-sign(P.x)*.73,.44,.47))))*vec3(.17,.23,.25);
        vec3 light=indirect*occlusion+k*vec3(1.18,.83,.50)*direct*(.48+.52*daylight);
        vec3 c=a*light+(.09+.43*rim)*pow(max(0.,dot(r,sun)),24.)*vec3(.97,.71,.41)*direct;
        c+=vec3(.045,.10,.13)*rim*(.43+.55*hull)*occlusion;
        if(hull<.5 && n.y>.68 && P.y<.33)c+=daylight*direct*vec3(.12,.067,.03)*(.18+.82*up);
        if(hull>.5)c+=occlusion*(a*.055+vec3(.22,.25,.24)*pow(max(0.,dot(r,normalize(vec3(.54,.72,.25)))),20.));
        c=mix(c,C*1.58+vec3(.04),clamp(E,0.,1.));
        if(E>.65 && abs(P.x)<2.2)c+=progress*vec3(.09,.22,.16);
        c=mix(c,vec3(.37,.48,.51),smoothstep(22.,83.,length(P-cameraPosition))*.34);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`});
  material.defaultAttributeValues.baked=[1,1];return material;
}

function makeBatch(parent,material,name,build){
  const b=new Batch('interior');build(b);
  const m=b.mesh(parent);m.material=material;m.name=name;m.castShadow=m.receiveShadow=false;return m;
}

function cradle(b,s){
  const {x,z,side,id}=s,sensor=frames[id].sensor;
  cyl(b,x,.073,z,6.9,.18,deep);cyl(b,x,.18,z,6.65,.12,steel);cyl(b,x,.25,z,6.33,.04,deep);
  for(let j=0;j<20;j++){
    const a=j*Math.PI/10;
    b.part('box',x+3.10*Math.sin(a),.281,z+3.10*Math.cos(a),j%5?.36:.62,.024,.10,j%5?yellow:sensor,0,a,0,j%5?0:.72);
  }
  // Rear gantry with a service platform, actual rail, ladder, suspended couplings and supply conduits.
  const rear=x+side*3.28;
  box(b,rear,2.23,z,1.28,.20,5.34,steel);
  for(const dz of [-2.48,2.48]){
    box(b,rear,.98,z+dz,.41,2.45,.43,teal);
    beam(b,[rear,.64,z+dz],[rear,2.18,z+dz-Math.sign(dz)*1.03],.17,metal);
    box(b,rear,2.72,z+dz,.078,.90,.08,yellow);
    const gx=x+side*2.55;box(b,gx,2.98,z+dz,.33,5.81,.36,paint);
    beam(b,[gx,4.71,z+dz],[gx-side*.86,5.40,z+dz],.19,teal,.23);
    box(b,gx-side*.4,5.47,z+dz,1.34,.24,.41,teal);
    box(b,gx-side*.71,5.31,z+dz,.52,.035,.24,cold,.84);
    cyl(b,gx-side*.67,4.75,z+dz,.045,1.07,metal);
  }
  box(b,rear,3.12,z,.085,.080,5.03,yellow);
  for(const dz of [-.38,.38])box(b,rear-side*.69,1.19,z+dz,.065,2.37,.06,metal);
  for(let j=0;j<8;j++)box(b,rear-side*.69,.22+j*.27,z,.09,.055,.79,yellow);
  for(let j=0;j<3;j++)box(b,x+side*4.52,.36+j*.23,z,.18,.15,6.41,j===1?rust:steel);
}

function section(b,z,i){
  // The glazing occupies the openings between wall ribs. Flat floor sections meet at a common edge.
  box(b,0,-.23,z,28.8,.42,11,0x58686e);
  for(const side of [-1,1]){
    const x=side*14.25;
    box(b,x,.86,z,.48,1.77,11,deep);box(b,x,1.84,z,.59,.17,11,paint);
    box(b,x,5.18,z,.39,.18,11,teal);box(b,x,6.57,z,.44,2.54,11,steel);
    box(b,x,8.03,z,.71,.25,11,deep);
    for(const dz of [-5.34,.0]){
      const bz=z+dz;
      box(b,x-side*.30,3.72,bz,.55,7.5,.45,paint);
      beam(b,[x-side*.32,5.70,bz],[side*11.75,8.42,bz],.50,teal,.40);
      box(b,x-side*.45,2.22,bz,.56,.51,.77,rust);
      box(b,x-side*.63,6.08,bz,.88,.23,.60,deep);
      box(b,x-side*.76,5.94,bz,.58,.046,.41,cold,1);
    }
    for(const dz of [-3.3,-1.4,1.5,3.6])box(b,x,3.48,z+dz,.12,3.16,.095,metal);
    box(b,side*12.56,6.32,z,.26,.36,10.97,rust);
    for(const rx of [2.3,3.6,4.05])box(b,side*rx,-.006,z,rx===2.3?.085:.047,.025,10.98,rx<3?yellow:metal);
    for(const dz of [-3,1])box(b,side*1.79,.005,z+dz,.095,.028,1.36,0x93d5c5,.65);
  }
  // Saw-tooth roof, large tension trusses, overhead crane rails and clerestory diffusers.
  box(b,0,9.06,z,28.6,.29,11,0x7d9094);
  const line=z-5.1;
  box(b,0,7.98,line,27.9,.24,.40,teal);box(b,0,8.85,line,27.9,.21,.39,steel);
  for(let j=0;j<12;j++){const x=-13.8+2.3*j;beam(b,[x,8.03,line],[x+2.30,8.82,line],.13,metal);}
  for(const x of [-6.2,6.2]){
    box(b,x,7.51,z,.30,.38,11,deep);
    box(b,x,7.26,z,.63,.17,7.72,steel);box(b,x,7.15,z,.45,.034,7.49,0xffe6bb,.92);
  }
  if(i===1||i===3){
    const cz=z+1.9,gx=i===1?-7:6.7;
    box(b,0,6.81,cz,26.1,.48,.89,rust);
    for(const side of [-1,1])box(b,side*12.3,7.05,cz,1.34,.36,1.32,deep);
    for(let j=0;j<9;j++)b.part('box',-2.5+j*.52,6.8,cz+.458,.18,.41,.033,yellow,0,0,-.53);
    box(b,gx,6.48,cz,2.28,.52,1.18,deep);box(b,gx,6.36,cz+.60,1.78,.23,.11,orangeColor);
    for(const dx of [-.49,.49])cyl(b,gx+dx,5.69,cz,.048,1.32,metal);
    box(b,gx,5.02,cz,1.39,.28,.46,yellow);
  }
}
const orangeColor=0xd88243;

function buildings(b,single){
  box(b,0,4.2,8.65,28.8,8.7,.36,steel);
  for(const x of [-13.2,-9.3,-5.2,5.2,9.3,13.2]){
    box(b,x,3.45,8.36,.40,6.9,.38,paint);box(b,x,.83,8.14,.53,1.66,.38,rust);
  }
  box(b,0,4.8,8.36,7.3,.40,.46,yellow);
  for(const x of [-2.13,2.13]){
    cyl(b,x,6.40,-1.47,.045,4.52,metal);box(b,x,4.14,-1.47,.23,.15,.20,deep);
  }
  for(const x of [-1.61,1.61]){box(b,x,2.23,8.27,3.18,4.52,.33,teal);box(b,x,3.01,8.05,2.32,.87,.09,deep);}
  for(const sign of [-1,1]){
    box(b,sign*11.36,2.78,-57.84,6.15,5.61,.70,deep);
    beam(b,[sign*8.45,3.7,-57.52],[sign*6.87,6.12,-57.52],.63,paint,.52);
    box(b,sign*8.42,2.02,-57.47,.65,4.14,.68,teal);
    box(b,sign*8.36,2.7,-57.08,.19,1.66,.042,yellow,.8);
  }
  box(b,0,7.55,-57.85,28.7,2.64,.82,steel);
  for(const o of single?[]:stations){
    const angle=o.side?-o.side*1.02:0;
    b.part('plate',o.deskX,.32,o.deskZ,.71,.66,.55,deep,0,angle);
    b.part('box',o.deskX-.14*Math.sin(angle),.80,o.deskZ-.14*Math.cos(angle),.24,.65,.23,metal,0,angle);
    b.part('plate',o.deskX,1.24,o.deskZ,1.88,.74,.20,teal,0,angle);
  }
}

function panelAtlas(){
  const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=1024;
  const g=canvas.getContext('2d'),v=[],uv=[];
  const entries=[...berths,...offices];
  entries.forEach((b,i)=>{
    const x=(i%4)*512,y=Math.floor(i/4)*256,f=frames[b.id],mark=f?partners[b.id].color:'#efc486';
    g.fillStyle='#132930';g.fillRect(x,y,512,256);g.fillStyle=mark;g.fillRect(x+11,y+15,8,226);
    g.fillStyle=mark;g.font='bold 29px Consolas,monospace';g.fillText(f?String(b.index+1).padStart(2,'0')+'   '+f.callsign:'OPERATIONS',x+39,y+58,450);
    const name=f?f.name:'전술 브리핑';let fs=55;
    while(fs>30){g.font='bold '+fs+'px "Malgun Gothic",sans-serif';if(g.measureText(name).width<450)break;fs--;}
    g.fillStyle='#f2f3e8';g.fillText(name,x+38,y+132,452);
    g.font='27px "Malgun Gothic",sans-serif';g.fillStyle='#b6cacc';g.fillText(f?partners[b.id].name+'  /  '+f.role:'15개 작전  ·  출격 기록',x+40,y+193,447);
    const a=b.side?-b.side*1.02:0,cs=Math.cos(a),sn=Math.sin(a),w=.90,h=.337;
    for(const [u,t] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      const local=(u*2-1)*w;
      v.push(b.deskX+cs*local+sn*.11,1.24+(t*2-1)*h,b.deskZ-sn*local+cs*.11);
      uv.push((x+5+u*502)/2048,1-(y+5+(1-t)*246)/1024);
    }
  });
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  return new T.Mesh(geo,new T.MeshBasicMaterial({map:texture,toneMapped:false}));
}

export function buildHall(scene,material,single=false){
  for(let i=0;i<6;i++){
    const z=3-11*i;
    makeBatch(scene,material,'gallery-span-'+i,b=>{section(b,z,i);for(const s of single?[]:berths)if(Math.abs(s.z-z)<=5.5)cradle(b,s);});
  }
  makeBatch(scene,material,'gallery-terminals',b=>buildings(b,single));
  const plaques=single?null:panelAtlas();if(plaques)scene.add(plaques);
  let loaded=false;
  const texture=new T.TextureLoader().load('./assets/art/hangar-harbour.webp',()=>{loaded=true;});texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const outdoors=new T.MeshBasicMaterial({map:texture,color:0xf6f3e6,toneMapped:false});
  for(const [x,y,z,w,h,angle] of [[0,5,-72,65,21,0],[-22,4,-24,85,24,Math.PI/2],[22,4,-25,85,24,-Math.PI/2]]){
    const wall=new T.Mesh(new T.PlaneGeometry(w,h),outdoors);wall.position.set(x,y,z);wall.rotation.y=angle;scene.add(wall);
  }
  const doors=[-1,1].map(side=>{
    const mesh=makeBatch(scene,material,'launch-shutter',b=>{
      for(let j=0;j<5;j++){box(b,0,.39+j*.87,0,5.13,.82,.38,j%2?deep:teal);box(b,0,.18+j*.87,.21,4.91,.045,.034,metal);}
    });
    mesh.position.set(side*5.83,0,-58.09);return mesh;
  });
  return {doors,get loaded(){return loaded;},dispose(){plaques?.material.map.dispose();plaques?.material.dispose();texture.dispose();outdoors.dispose();}};
}
