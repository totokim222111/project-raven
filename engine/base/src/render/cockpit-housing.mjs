import * as T from 'three';
import {cockpitLightUV} from './cockpit-lightmap.mjs';

const v=(x,y,z)=>new T.Vector3(x,y,z);
const paint={
  ink:0x192731, gasket:0x27333a, rubber:0x394548, pad:0x404e54, cloth:0x676557,
  dark:0x354653, shell:0x516371, steel:0x71838a, bevel:0x95a3a4,
  handle:0xc38344, brass:0xb49669, ivory:0xcad0c9, lamp:0x8fdbd3, amber:0xf3b46d, white:0xffffff,
};
const tiles={
  port:[0,0,682,682],starboard:[682,0,682,682],floor:[1364,0,682,682],
  hatch:[0,682,682,682],seat:[682,682,682,682],pod:[1364,682,682,682],
  lining:[0,1364,682,684],fascia:[682,1364,1366,450],webbing:[682,1814,244,234],
  leather:[926,1814,330,234],enamel:[1256,1814,400,234],brushed:[1656,1814,392,234],
};
const up=v(0,1,0),nearSeat=v(0,-.16,.01),textureUrl=new URL('../../assets/art/cockpit-housing.webp',import.meta.url);
let finish,texturePending;

function interiorFinish(){
  if(finish)return finish;
  finish=new T.ShaderMaterial({
    uniforms:{livery:{value:null},illumination:{value:null},albedoReady:{value:0},lightReady:{value:0}},
    vertexShader:`
      attribute vec3 pigment;attribute vec2 surface;attribute vec2 shadeUV;
      varying vec2 artUV,finishType,lightingUV;varying vec3 ink,localN,eyeN,look,localP;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        artUV=uv;lightingUV=shadeUV;finishType=surface;ink=pigment;localN=normal;localP=position;
        eyeN=normalMatrix*normal;look=-eye.xyz;gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform sampler2D livery,illumination;uniform float albedoReady,lightReady;
      varying vec2 artUV,finishType,lightingUV;varying vec3 ink,localN,eyeN,look,localP;
      void main(){
        vec3 n=normalize(localN),nv=normalize(eyeN),viewDir=normalize(look);
        vec3 sampleColor=texture2D(livery,artUV).rgb;
        float grain=dot(sampleColor,vec3(.26,.54,.20));
        vec3 coated=ink*clamp(.45+grain*3.2,.46,1.85);
        vec3 pigment=mix(coated,sampleColor,finishType.x);
        vec3 base=mix(mix(ink,vec3(.12,.15,.17),finishType.x),pigment,albedoReady);
        vec3 bath=mix(vec3(.74,.39,.34),texture2D(illumination,lightingUV).rgb,lightReady);
        float ao=bath.r,sky=bath.g,work=bath.b;
        float day=max(0.,dot(n,normalize(vec3(-.37,.61,-.70))));
        float bounce=max(0.,dot(n,normalize(vec3(.74,-.25,.47))));
        vec3 light=(.19+.64*ao)*vec3(.80,.90,1.01)+sky*vec3(.62,.70,.73)+work*vec3(.82,.61,.36);
        light+=ao*day*vec3(.17,.15,.12)+ao*bounce*vec3(.065,.039,.025);
        float metal=clamp(finishType.y,0.,1.);
        float fresnel=pow(1.-max(0.,dot(nv,viewDir)),3.);
        float glint=smoothstep(.70,.98,dot(n,normalize(vec3(-.42,.80,-.39))));
        vec3 lit=base*light+vec3(.13,.18,.21)*metal*(fresnel*.56+glint*.26)*(.20+.80*ao);
        lit=mix(lit,max(base*1.62,base+vec3(.16)),max(0.,finishType.y-1.));
        gl_FragColor=vec4(lit,1.);
        #include <colorspace_fragment>
      }`,
  });
  finish.name='Cockpit enamel, steel and instrument lighting';
  return finish;
}

// Keep the sealed colored shell visible while the shared mipmapped artwork is being decoded.
export function prepareCockpitArt(){
  const material=interiorFinish();
  if(!texturePending){
    const loader=new T.TextureLoader();
    const shade=new URL('../../assets/art/cockpit-irradiance.webp',import.meta.url);
    const color=material.uniforms.albedoReady.value||loader.loadAsync(textureUrl.href).then(t=>{
      t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;t.name='Cockpit housing livery';
      material.uniforms.livery.value=t;material.uniforms.albedoReady.value=1;
    });
    const lighting=material.uniforms.lightReady.value||loader.loadAsync(shade.href).then(t=>{
      t.colorSpace=T.NoColorSpace;t.anisotropy=2;t.name='Baked cockpit illumination';
      material.uniforms.illumination.value=t;material.uniforms.lightReady.value=1;
    });
    texturePending=Promise.allSettled([color,lighting]).then(results=>{
      if(results.some(r=>r.status==='rejected'))texturePending=null;
    });
  }
  return texturePending;
}

function basis(origin,normal,vertical=up){
  const z=normal.clone().normalize(),x=vertical.clone().cross(z).normalize(),y=z.clone().cross(x);
  return {origin,x,y,z};
}
function pt(f,x=0,y=0,z=0){
  return f.origin.clone().addScaledVector(f.x,x).addScaledVector(f.y,y).addScaledVector(f.z,z);
}
function corners(w,h,c){
  const x=w/2,y=h/2,k=Math.min(c,x*.7,y*.7);
  return [[-x+k,-y],[x-k,-y],[x,-y+k],[x,y-k],[x-k,y],[-x+k,y],[-x,y-k],[-x,-y+k]];
}
const clamp01=x=>Math.min(1,Math.max(0,x));
class Hull {
  constructor(){
    this.pos=[];this.norm=[];this.uv=[];this.tint=[];this.surface=[];this.index=[];this.color=new T.Color();
  }
  face(points,color,hint,tile=null,coords=null,metal=.44,smooth=null){
    const normal=new T.Vector3().crossVectors(points[1].clone().sub(points[0]),points[2].clone().sub(points[0])).normalize();
    const flip=normal.dot(hint)<0;if(flip)normal.negate();
    this.color.set(color);
    const start=this.pos.length/3;
    const grain=color===paint.rubber||color===paint.pad||color===paint.gasket?'leather':metal>.59?'brushed':'enamel';
    const rect=tiles[tile??grain];
    for(let i=0;i<points.length;i++){
      const p=points[i],n=smooth?.[i]??normal;
      this.pos.push(p.x,p.y,p.z);this.norm.push(n.x,n.y,n.z);
      this.tint.push(this.color.r,this.color.g,this.color.b);this.surface.push(tile?1:0,metal);
      const local=normal.y*normal.y>.48?[p.x,p.z]:normal.x*normal.x>.48?[p.z,p.y]:[p.x,p.y];
      const [u,vv]=coords?.[i]??[.49+local[0]*.25,.48+local[1]*.23];
      const [x,y,w,h]=rect;
      this.uv.push((x+8+clamp01(u)*(w-16))/2048,1-(y+8+(1-clamp01(vv))*(h-16))/2048);
    }
    for(let j=1;j<points.length-1;j++){
      if(flip)this.index.push(start,start+j+1,start+j);
      else this.index.push(start,start+j,start+j+1);
    }
  }
  panel(f,w,h,depth,cut,front,side=paint.dark,tile=null,metal=.46,bevel=.014){
    const lip=Math.min(bevel,depth*.39,w*.11,h*.11),rim=corners(w,h,cut);
    const face=corners(w-2*lip,h-2*lip,Math.max(.001,cut-lip*.48));
    const rings=[rim.map(([x,y])=>pt(f,x,y,-depth)),rim.map(([x,y])=>pt(f,x,y,-lip)),face.map(([x,y])=>pt(f,x,y,0))];
    for(let k=0;k<2;k++)for(let i=0;i<8;i++){
      const j=(i+1)%8,normal=rings[k+1][i].clone().lerp(rings[k+1][j],.5).sub(f.origin);
      normal.addScaledVector(f.z,-normal.dot(f.z)+(k ? .24*Math.min(w,h) : 0));
      this.face([rings[k][i],rings[k][j],rings[k+1][j],rings[k+1][i]],k===0?side:front===paint.white?paint.steel:side,normal,null,null,k===0?metal*.66:metal);
    }
    this.face(rings[2],front,f.z,tile,face.map(([x,y])=>[.5+x/(w-2*lip),.5+y/(h-2*lip)]),metal);
    this.face(rings[0],side,f.z.clone().negate(),null,null,.2);
  }
  pipe(path,radii,color,metal=.6,segments=8){
    if(typeof radii==='number')radii=path.map(()=>radii);
    const rings=[],normals=[];
    for(let i=0;i<path.length;i++){
      const t=path[Math.min(path.length-1,i+1)].clone().sub(path[Math.max(0,i-1)]).normalize();
      const ref=i?normals[i-1][0]:Math.abs(t.y)<.88?up:v(0,0,1);
      const axis=ref.clone().addScaledVector(t,-ref.dot(t)).normalize(),cross=t.clone().cross(axis);
      const nn=[],rr=[];
      for(let j=0;j<segments;j++){
        const ang=2*Math.PI*j/segments,n=axis.clone().multiplyScalar(Math.cos(ang)).addScaledVector(cross,Math.sin(ang));
        nn.push(n);rr.push(path[i].clone().addScaledVector(n,radii[i]));
      }
      normals.push(nn);rings.push(rr);
    }
    for(let i=0;i<rings.length-1;i++)for(let j=0;j<segments;j++){
      const h=(j+1)%segments;
      this.face([rings[i][j],rings[i][h],rings[i+1][h],rings[i+1][j]],color,normals[i][j],null,null,metal,[normals[i][j],normals[i][h],normals[i+1][h],normals[i+1][j]]);
    }
    this.face(rings[0],color,path[0].clone().sub(path[1]),null,null,metal);
    this.face(rings.at(-1),color,path.at(-1).clone().sub(path.at(-2)),null,null,metal);
  }
  mesh(){
    const g=new T.BufferGeometry();
    for(const [name,values,n] of [['position',this.pos,3],['normal',this.norm,3],['uv',this.uv,2],['pigment',this.tint,3],['surface',this.surface,2]])g.setAttribute(name,new T.Float32BufferAttribute(values,n));
    g.setIndex(this.index);g.setAttribute('shadeUV',cockpitLightUV(g));g.computeBoundingSphere();g.computeBoundingBox();
    const mesh=new T.Mesh(g,interiorFinish());mesh.castShadow=mesh.receiveShadow=false;
    return mesh;
  }
}

function section(z,w,bottom,top,cutX,cutY){
  return [[-w+cutX,top],[w-cutX,top],[w,top-cutY],[w,bottom+cutY],[w-cutX,bottom],[-w+cutX,bottom],[-w,bottom+cutY],[-w,top-cutY]].map(([x,y])=>v(x,y,z));
}
function pressureTub(b){
  // Shared section vertices run from the windshield lip to the closed aft bulkhead. The windshield is the only aperture.
  const rings=[section(-1,1.060,-1.064,1.068,.024,.026),section(-1.135,1.25,-1.64,1.65,.17,.22),
    section(-.68,1.22,-1.59,1.58,.20,.23),section(.08,1.10,-1.51,1.24,.20,.23),
    section(.61,.98,-1.43,1.10,.18,.20),section(.91,.88,-1.34,1.03,.15,.17)];
  for(let k=0;k<rings.length-1;k++){
    for(let i=0;i<8;i++){
      const j=(i+1)%8,face=[rings[k][i],rings[k][j],rings[k+1][j],rings[k+1][i]];
      const hint=nearSeat.clone().sub(face[0].clone().lerp(face[2],.5));
      const tile=i===4&&k>0?'floor':i===2||i===6||i===0?'lining':null;
      let uv=null;
      if(tile==='floor')uv=face.map(p=>[.5+p.x/2.18,(.94-p.z)/2.10]);
      if(tile==='lining')uv=face.map(p=>i===0?[.5+p.x/2.45,(.94-p.z)/2.12]:[(.94-p.z)/2.12,(p.y+1.65)/3.3]);
      b.face(face,k===0?paint.dark:tile?paint.white:i===2||i===6?paint.shell:i===3||i===5?paint.dark:paint.steel,hint,tile,uv,tile ? .25 : .37);
    }
  }
  const back=rings.at(-1);b.face(back,paint.white,v(0,0,-1),'hatch',back.map(p=>[.5-p.x/1.76,(p.y+1.34)/2.37]),.40);
  const rim=rings[0];
  for(let j=0;j<8;j++){
    const a=rim[j],c=rim[(j+1)%8];b.pipe([a,c],.022,paint.gasket,.17);
  }
}

function instrumentPanel(b,p){
  const q=new T.Quaternion().setFromEuler(new T.Euler(p.rx,p.ry,0));
  const axis=v(0,0,1).applyQuaternion(q),vertical=v(0,1,0).applyQuaternion(q);
  return basis(v(p.x,p.y,p.z).addScaledVector(axis,-.012),axis,vertical);
}
function disk(b,f,x,y,z,radius,height,color,metal=.68){
  const centers=[pt(f,x,y,z-height),pt(f,x,y,z-height*.45),pt(f,x,y,z)];
  b.pipe(centers,[radius*.90,radius,radius*.88],color,metal,16);
}
function dashboard(b,desk,scanner,handset){
  const f=instrumentPanel(b,desk);
  // The tilted fascia shares its support with the closed lower nose. Its controllers are seated in deep side cheeks.
  const kick=basis(v(0,-1.32,-.958),v(0,.19,.98));
  b.panel(kick,1.86,.45,.18,.12,paint.white,paint.dark,'lining',.53,.036);
  for(const side of [-1,1]){
    const cheek=basis(v(side*.76,-1.20,-.84),v(-side*.25,.37,.89));
    b.panel(cheek,.36,.40,.12,.065,paint.white,paint.dark,'lining',.46,.023);
    b.pipe([v(side*.78,-1.35,-.73),v(side*.70,-1.39,-.72),v(side*.60,-1.40,-.72)],.022,paint.ink);
  }
  b.panel(f,1.55,.505,.095,.056,paint.white,paint.dark,'fascia',.48,.012);
  for(const sign of [-1,1]){
    const hood=basis(pt(f,sign*.532,.244,-.036),f.z,f.y);
    b.panel(hood,.43,.025,.062,.010,paint.gasket,paint.ink,null,.18,.005);
    b.pipe([pt(f,sign*.63,-.184,-.055),v(sign*.54,-1.38,-.83),v(sign*.54,-1.48,-.50)],[.039,.050,.054],paint.dark);
    b.pipe([pt(f,sign*.56,-.235,-.067),v(sign*.52,-1.35,-.94),v(sign*.47,-1.49,-.80)],.019,paint.brass);
  }
  disk(b,f,-.649,.044,.014,.062,.017,paint.rubber,.27);
  disk(b,f,-.649,.044,.018,.048,.010,paint.dark,.63);
  b.pipe([pt(f,-.649,.068,.021),pt(f,-.649,.079,.021)],.003,paint.ivory,.38,6);
  for(const x of [-.675,-.600]){
    b.pipe([pt(f,x,-.145,0),pt(f,x-.006,-.113,.031)],[.011,.009],paint.bevel,.74);
  }
  for(const x of [.532,.591,.650])for(const y of [-.146,.035]){
    const btn=basis(pt(f,x,y,.007),f.z,f.y);
    b.panel(btn,.037,.047,.014,.005,paint.steel,paint.ink,null,.35,.004);
  }
  const scope=instrumentPanel(b,scanner);
  b.panel(scope,scanner.w+.043,scanner.h+.043,.069,.042,paint.gasket,paint.steel,null,.27);
  b.pipe([pt(scope,0,-.08,-.04),v(-.73,-1.27,-.61),v(-.88,-1.35,-.53)],.031,paint.dark);
  const upper=instrumentPanel(b,handset);
  b.panel(upper,handset.w+.035,handset.h+.033,.050,.037,paint.gasket,paint.steel,null,.27,.008);
  for(const x of [.43,.61])b.pipe([v(x,1.07,-1.04),v(x,1.23,-.89)],.018,paint.dark);
}

function cockpitSeat(b){
  const lower=basis(v(0,-.65,.222),v(0,.99,-.11),v(0,0,-1));
  b.panel(lower,.61,.58,.125,.094,paint.white,paint.dark,'seat',.11,.034);
  for(const s of [-1,1]){
    const bolster=basis(v(s*.282,-.55,.237),v(-s*.34,.93,-.09),v(0,0,-1));
    b.panel(bolster,.119,.53,.13,.042,paint.white,paint.rubber,'leather',.12,.030);
  }
  const back=basis(v(0,-.19,.49),v(0,.145,-.99));
  b.panel(back,.62,.96,.115,.093,paint.white,paint.dark,'seat',.14,.038);
  const head=basis(v(0,.355,.49),v(0,.07,-1));
  b.panel(head,.38,.210,.105,.048,paint.white,paint.dark,'leather',.13,.025);
  for(const s of [-1,1]){
    const strap=basis(v(s*.233,-.083,.414),v(0,.11,-1),v(-s*.22,1,0));
    b.panel(strap,.061,.64,.018,.013,paint.white,paint.rubber,'webbing',.09,.006);
    const buckle=basis(pt(strap,0,-.10,.009),strap.z,strap.y);
    b.panel(buckle,.076,.058,.014,.010,paint.brass,paint.gasket,null,.67,.004);
    b.pipe([pt(buckle,-.023,.010,.004),pt(buckle,.023,.010,.004)],.005,paint.ink,.24);
    b.pipe([pt(buckle,-.023,-.011,.004),pt(buckle,.023,-.011,.004)],.005,paint.bevel,.72);
  }
}

function doorGear(b,s){
  const inward=v(-s,.015,-.11),f=basis(v(s*.986,-.08,.12),inward);
  b.panel(f,1.13,.87,.079,.080,paint.white,paint.dark,s<0?'port':'starboard',.52,.024);
  // Cable loom and handrail stand proud of the removable service cover.
  b.pipe([pt(f,-.36,.42,-.027),pt(f,-.36,.49,.038),pt(f,-.28,.52,.064),pt(f,.30,.52,.064),pt(f,.37,.48,.037),pt(f,.37,.42,-.027)],[.022,.024,.023,.023,.024,.022],paint.steel,.76);
  b.pipe([pt(f,-.54,-.30,-.008),pt(f,-.56,-.41,.008),pt(f,-.48,-.49,.020),pt(f,.24,-.51,.020),pt(f,.41,-.44,.014)],.016,paint.ink,.14);
  const pillar=basis(v(s*1.022,.54,-.22),v(-s,0,-.06));
  b.panel(pillar,.79,.144,.038,.031,paint.dark,paint.steel,null,.4);
  for(let n=0;n<7;n++)b.pipe([pt(pillar,-.24+n*.078,-.022,.006),pt(pillar,-.20+n*.078,.028,.006)],.008,paint.steel,.54,6);
  const gripBase=basis(v(s*.70,-.66,-.105),v(-s*.11,.98,-.11),v(0,0,-1));
  b.panel(gripBase,.36,.52,.15,.056,paint.white,paint.dark,'pod',.41,.023);
  const path=[pt(gripBase,0,.010,0),pt(gripBase,0,.012,.046),pt(gripBase,-s*.020,.043,.118),pt(gripBase,-s*.035,.060,.192),pt(gripBase,-s*.038,.078,.240)];
  b.pipe(path,[.080,.064,.039,.042,.050],paint.rubber,.17,12);
  for(let n=0;n<3;n++)disk(b,gripBase,0,.011,.012+n*.012,.073-n*.008,.011,paint.gasket,.22);
  for(let n=0;n<4;n++){
    const h=.091+n*.025;
    b.pipe([pt(gripBase,-s*.015,.033+n*.009,h),pt(gripBase,-s*.020,.037+n*.009,h+.008)],[.042,.044],paint.ink,.21,12);
  }
  const cap=basis(path.at(-1),v(-s*.15,.87,-.44),v(0,0,-1));
  b.panel(cap,.103,.099,.035,.025,paint.steel,paint.dark,null,.42,.009);
  disk(b,cap,0,.005,.008,.018,.01,s<0?paint.handle:paint.lamp,s<0 ? .54 : 1.47);
  for(let j=0;j<3;j++)disk(b,gripBase,s*.084,-.073-j*.046,.012,.012,.012,j===2?paint.handle:paint.ivory,.34);
  // The nozzle-colored handle and the kick plate sit well below the windshield edge.
  const foot=basis(v(s*.267,-1.333,-.538),v(0,.85,.53),v(0,.53,-.85));
  const cradle=basis(v(s*.267,-1.494,-.493),v(0,1,0),v(0,0,-1));
  b.panel(cradle,.29,.41,.067,.047,paint.white,paint.dark,'lining',.53,.016);
  b.panel(foot,.242,.307,.049,.039,paint.white,paint.bevel,'floor',.17,.013);
  for(let j=0;j<4;j++)b.pipe([pt(foot,-.090,-.082+j*.051,.008),pt(foot,.090,-.082+j*.051,.008)],.009,paint.rubber,.17,8);
  b.pipe([pt(foot,0,.074,-.02),v(s*.267,-1.54,-.62)],[.032,.041],paint.steel,.68);
  const cowl=basis(v(s*.885,-1.049,-.758),v(-s*.24,.67,.70));
  b.panel(cowl,.235,.49,.099,.052,paint.white,paint.dark,'lining',.47,.017);
  for(let j=0;j<5;j++)b.pipe([pt(cowl,-.07,.108-j*.04,.003),pt(cowl,.07,.108-j*.04,.003)],.007,paint.gasket,.20,6);
}

function structureTrim(b){
  for(const s of [-1,1]){
    // Formed canopy extrusions meet the gasket at the edge of the glazed opening.
    b.pipe([v(s*1.087,-1.04,-1.01),v(s*1.087,1.04,-1.01)],[.032,.030],paint.steel,.62,10);
    b.pipe([v(s*1.08,1.10,-1.04),v(s*1.13,1.38,-.72),v(s*.97,1.15,.04),v(s*.79,1.03,.72)],.039,paint.dark,.46);
    b.pipe([v(s*1.09,-1.09,-1.04),v(s*1.13,-1.37,-.78),v(s*1.02,-1.24,.18),v(s*.83,-1.18,.76)],.045,paint.bevel,.65);
    const f=basis(v(s*.69,.35,.78),v(-s*.21,.02,-.98));
    b.panel(f,.23,.61,.051,.041,paint.white,paint.steel,'lining',.50,.012);
    for(let j=0;j<9;j++)b.pipe([pt(f,-.074,.205-j*.053,.008),pt(f,.074,.205-j*.053,.008)],.009,paint.steel,.53,6);
    b.pipe([v(s*.45,.78,.79),v(s*.53,.85,.68),v(s*.70,.80,.59)],[.028,.025,.025],paint.handle,.65);
  }
  const roof=basis(v(0,1.063,.45),v(0,-.97,-.24),v(0,.24,-.97));
  b.panel(roof,.68,.38,.055,.067,paint.dark,paint.steel,null,.43,.018);
  for(const x of [-.155,.155]){
    const lamp=basis(pt(roof,x,.007,.012),roof.z,roof.y);
    b.panel(lamp,.207,.032,.017,.012,paint.ivory,paint.gasket,null,1.45,.004);
  }
}

export function makeCockpitHousing(desk,scanner,handset){
  const b=new Hull();pressureTub(b);
  dashboard(b,desk,scanner,handset);cockpitSeat(b);
  doorGear(b,-1);doorGear(b,1);structureTrim(b);
  return b.mesh();
}

