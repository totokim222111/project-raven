import * as T from 'three';
import {cockpitLightUV} from './cockpit-lightmap.mjs';
import {placeUniforms} from './place-light.mjs';
import {fireShaderLite,fireUniforms} from './fire-light.mjs';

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
  const {placeOn,placeFlash,placeSky,placeKey,placeSun}=placeUniforms;
  finish=new T.ShaderMaterial({
    uniforms:{transient:{value:new T.Vector3()},livery:{value:null},illumination:{value:null},albedoReady:{value:0},lightReady:{value:0},
      placeOn,placeFlash,placeSky,placeKey,placeSun,...fireUniforms},
    vertexShader:`
      attribute vec3 pigment;attribute vec2 surface;attribute vec2 shadeUV;
      varying vec2 artUV,finishType,lightingUV;varying vec3 ink,localN,eyeN,look,localP;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        artUV=uv;lightingUV=shadeUV;finishType=surface;ink=pigment;localN=normal;localP=position;
        eyeN=normalMatrix*normal;look=-eye.xyz;gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:fireShaderLite+`
      uniform vec3 transient;
      uniform sampler2D livery,illumination;uniform float albedoReady,lightReady;
      uniform float placeOn,placeFlash;uniform vec3 placeSky,placeKey,placeSun;
      varying vec2 artUV,finishType,lightingUV;varying vec3 ink,localN,eyeN,look,localP;
      float speck(vec3 p){p=fract(p*.3183099+.1)*17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float scuff(vec3 x){
        vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);const vec2 e=vec2(0.,1.);
        return mix(mix(mix(speck(i),speck(i+e.yxx),f.x),mix(speck(i+e.xyx),speck(i+e.yyx),f.x),f.y),
          mix(mix(speck(i+e.xxy),speck(i+e.yxy),f.x),mix(speck(i+e.xyy),speck(i+e.yyy),f.x),f.y),f.z);
      }
      void main(){
        vec3 n=normalize(localN),nv=normalize(eyeN),viewDir=normalize(look);
        float art=clamp(finishType.x,0.,1.),lip=clamp(-finishType.x,0.,1.),metal=clamp(finishType.y,0.,1.);
        vec3 sampleColor=texture2D(livery,artUV).rgb;
        float grain=dot(sampleColor,vec3(.26,.54,.20));
        vec3 coated=ink*clamp(.45+grain*3.2,.46,1.85);
        vec3 pigment=mix(coated,sampleColor,art);
        vec3 base=mix(mix(ink,vec3(.12,.15,.17),art),pigment,albedoReady);
        // Navy enamel reads as toy plastic. Whatever is mostly blue turns to gunmetal; amber, brass and lamps keep their hue.
        float navy=clamp((base.b-max(base.r,base.g)*.84)/max(base.b,.0005)*2.6,0.,1.);
        base=mix(base,dot(base,vec3(.22,.62,.16))*vec3(.93,.98,1.),navy*.86);
        // Years of gloves and boots: dull patches everywhere, bare steel where the paint is thin and along every machined lip.
        float big=scuff(localP*13.),fine=scuff(localP*vec3(171.,133.,149.)+big*3.1);
        float bare=smoothstep(.67,.83,fine*.60+big*.27+lip*.25)*smoothstep(.16,.34,metal)*(1.-.75*art)*step(finishType.y,1.);
        base*=.70+.56*big;
        base=mix(base,vec3(.205,.212,.218),bare*.62);
        float shine=mix(metal,.80,bare),gloss=clamp(.30+.42*shine+.34*(fine-.5)-.22*big,.08,.92);
        vec3 bath=mix(vec3(.74,.39,.34),texture2D(illumination,lightingUV).rgb,lightReady);
        float ao=bath.r,sky=bath.g,work=bath.b;
        float day=max(0.,dot(n,normalize(vec3(-.37,.61,-.70))));
        float bounce=max(0.,dot(n,normalize(vec3(.74,-.25,.47))));
        // What stands outside the glass lights the seat: the chapter's sky, its low sun, its lightning.
        vec3 dome=mix(vec3(.56,.64,.69),clamp(placeSky*1.18+placeKey*.12,.07,1.05),placeOn)+placeFlash*.5;
        vec3 wn=(vec4(nv,0.)*viewMatrix).xyz,wr=(vec4(reflect(-viewDir,nv),0.)*viewMatrix).xyz;
        float cavity=.16+.84*ao*ao;
        vec3 light=(.10+.60*ao)*mix(vec3(.72,.79,.85),.34+dome*.62,placeOn*.75)+sky*dome+work*vec3(.84,.60,.34);
        light+=ao*day*vec3(.20,.18,.15)*(1.-placeOn)+ao*bounce*vec3(.065,.039,.025);
        light+=placeOn*placeKey*1.55*max(0.,dot(wn,placeSun))*smoothstep(.10,.62,sky);
        // The instruments are lamps too.
        vec3 panel=vec3(0.,-.64,-.82)-localP;float gap=dot(panel,panel);
        light+=vec3(.10,.30,.33)*max(0.,dot(n,panel)*inversesqrt(max(gap,.0004))+.22)*exp(-gap*5.2)*(1.-.6*art);
        float fresnel=pow(1.-max(0.,dot(nv,viewDir)),4.);
        vec3 seen=mix(vec3(.022,.026,.030),dome*1.08,smoothstep(-.10,.42,wr.y+.10*(fine-.5)));
        seen+=mix(vec3(.62,.66,.68)*pow(max(0.,dot(wr,normalize(vec3(-.30,.86,-.42)))),mix(9.,46.,gloss)),
          placeKey*3.4*pow(max(0.,dot(wr,placeSun)),mix(12.,74.,gloss)),placeOn)*(.25+.75*sky);
        /*room*/
        vec3 F0=mix(vec3(.042),mix(base,vec3(.46,.47,.48),.35),smoothstep(.30,.85,shine));
        vec3 lit=base*light*(1.-.42*smoothstep(.45,.95,shine))*(.45+.55*cavity);
        lit+=seen*(F0*(.35+.75*gloss)+(1.-F0)*fresnel*.42*gloss)*cavity;
        // Guns and blasts outside flicker over whatever the canopy lets them reach.
        if(fireCount>0){
          vec3 at=cameraPosition-(vec4(viewDir*length(look),0.)*viewMatrix).xyz;
          lit+=placeOn*fireOn(at,wn,wr,base*.8,F0*(.4+.6*gloss),1.-.8*gloss)*(.10+.90*smoothstep(.04,.55,sky))*cavity;
        }
        lit=mix(lit,max(base*1.62,base+vec3(.16)),max(0.,finishType.y-1.));
        // Grazing light on the painted bezel and bare fittings, in local
        // cockpit space so a head turn never moves the point of impact.
        float glint=smoothstep(.70,.98,dot(n,normalize(vec3(-.42,.80,-.39))));
        float edgeLight=.17+.31*metal+.52*fresnel+.24*glint;
        float spread=clamp(.56+localP.x*transient.x*.93,.09,1.);
        lit+=edgeLight*(transient.y*spread*vec3(.83,.105,.015)+transient.z*vec3(.012,.056,.119));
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
    const shade=new URL('../../assets/flight/seat-linear.webp',import.meta.url);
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
  // edge: a machined lip. The finish shows bare steel there first.
  face(points,color,hint,tile=null,coords=null,metal=.44,smooth=null,edge=false){
    const normal=new T.Vector3().crossVectors(points[1].clone().sub(points[0]),points[2].clone().sub(points[0])).normalize();
    const flip=normal.dot(hint)<0;if(flip)normal.negate();
    this.color.set(color);
    const start=this.pos.length/3;
    const grain=color===paint.rubber||color===paint.pad||color===paint.gasket?'leather':metal>.59?'brushed':'enamel';
    const rect=tiles[tile??grain];
    for(let i=0;i<points.length;i++){
      const p=points[i],n=smooth?.[i]??normal;
      this.pos.push(p.x,p.y,p.z);this.norm.push(n.x,n.y,n.z);
      this.tint.push(this.color.r,this.color.g,this.color.b);this.surface.push(tile?1:edge?-1:0,metal);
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
      this.face([rings[k][i],rings[k][j],rings[k+1][j],rings[k+1][i]],k===0?side:front===paint.white?paint.steel:side,normal,null,null,k===0?metal*.66:metal,null,k===1);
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
function pressureTub(b,open=false){
  // Shared section vertices run from the windshield lip to the closed aft bulkhead. The windshield is the only aperture.
  const rings=[section(-1,1.060,-1.064,1.068,.024,.026),section(-1.135,1.25,-1.64,1.65,.17,.22),
    section(-.68,1.22,-1.59,1.58,.20,.23),section(.08,1.10,-1.51,1.24,.20,.23),
    section(.61,.98,-1.43,1.10,.18,.20),section(.91,.88,-1.34,1.03,.15,.17)];
  for(let k=0;k<rings.length-1;k++){
    for(let i=0;i<8;i++){
      if(open&&i!==3&&i!==4&&i!==5)continue;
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
  if(open)return;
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
function dashboard(b,desk,scanner,handset,open){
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
  if(open)return;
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

function doorGear(b,s,open){
  const inward=v(-s,open?.40:.015,-.11),f=basis(v(s*.986,open?-.48:-.08,.12),inward);
  b.panel(f,1.13,.87,.079,.080,paint.white,paint.dark,s<0?'port':'starboard',.52,.024);
  // Cable loom and handrail stand proud of the removable service cover.
  b.pipe([pt(f,-.36,.42,-.027),pt(f,-.36,.49,.038),pt(f,-.28,.52,.064),pt(f,.30,.52,.064),pt(f,.37,.48,.037),pt(f,.37,.42,-.027)],[.022,.024,.023,.023,.024,.022],paint.steel,.76);
  b.pipe([pt(f,-.54,-.30,-.008),pt(f,-.56,-.41,.008),pt(f,-.48,-.49,.020),pt(f,.24,-.51,.020),pt(f,.41,-.44,.014)],.016,paint.ink,.14);
  const pillar=basis(v(s*1.022,open?-.16:.54,-.22),v(-s,open?.35:0,-.06));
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

const canopyRadius=1.16,beamRadius=.019;
export const canopyClearance={halfWidth:30,halfHeight:20,radius:canopyRadius,frameDegrees:2*Math.atan(beamRadius/canopyRadius)*180/Math.PI};
const panePoint=(x,y,z)=>v(x,y,z).normalize().multiplyScalar(canopyRadius);
const canopyFront=[[-.60,.443],[.60,.443],[.83,0],[.60,-.48],[-.60,-.48],[-.83,0]].map(([x,y])=>panePoint(x,y,-1));
// Each side continues from the front six-sided pane into the shoulder and aft glazing.
const canopyPoints=[...canopyFront,panePoint(0,1,.58),panePoint(-.83,.87,.13),panePoint(.83,.87,.13),
  panePoint(-1,.05,.40),panePoint(1,.05,.40),panePoint(-1,-.68,.34),panePoint(1,-.68,.34),
  panePoint(-.78,.53,.86),panePoint(.78,.53,.86),panePoint(-.63,-.47,.91),panePoint(.63,-.47,.91)];
export const canopyPanes=[[0,1,2,3,4,5],[0,7,6,8,1],[1,8,10,2],[0,5,9,7],
  [2,10,12,3],[5,4,11,9],[8,6,14,10],[7,9,13,6],[10,14,16,12],[9,11,15,13]];

function along(a,b,t){return a.clone().lerp(b,t).setLength(canopyRadius);}
export function curvedCanopyEdges(){
  const unique=new Map();
  for(const pane of canopyPanes)for(let i=0;i<pane.length;i++){
    const a=pane[i],b=pane[(i+1)%pane.length],key=Math.min(a,b)+'/'+Math.max(a,b);
    if(!unique.has(key))unique.set(key,[0,.25,.5,.75,1].map(t=>along(canopyPoints[a],canopyPoints[b],t)));
  }
  return [...unique.values()];
}

function overlayGeometry(){
  const positions=[],weights=[],normals=[],sectors=[];
  const triangle=(a,b,c,values,sector)=>{
    [a,b,c].forEach((p,i)=>{positions.push(p.x,p.y,p.z);weights.push(values[i]);sectors.push(sector);
      const n=p.clone().normalize();normals.push(n.x,n.y,n.z);});
  };
  const strip=(a,b,c,d,alpha,sector=-1)=>{
    triangle(a,b,d,[alpha,alpha,0],sector);triangle(b,c,d,[alpha,0,0],sector);
  };
  const geometry=()=>new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(positions,3))
    .setAttribute('paneWeight',new T.Float32BufferAttribute(weights,1))
    .setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    .setAttribute('sector',new T.Float32BufferAttribute(sectors,1));
  return {strip,geometry,triangle};
}

function canopyOverlay(data,lamps){
  const material=new T.ShaderMaterial({
    uniforms:{accent:{value:new T.Color(paint.lamp)},pulse:{value:[0,0,0,0,0,0]}},
    defines:lamps?{LAMPS:1}:{},side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,toneMapped:false,
    blending:lamps?T.NormalBlending:T.AdditiveBlending,
    vertexShader:`
      attribute float paneWeight,sector;
      varying float mask,channel,grazing;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        mask=paneWeight;channel=sector;
        grazing=pow(1.-clamp(dot(normalize(normalMatrix*normal),normalize(eye.xyz)),0.,1.),2.);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform vec3 accent;
      uniform float pulse[6];
      varying float mask,channel,grazing;
      void main(){
        #ifdef LAMPS
          float light=pulse[int(channel+.5)];
          gl_FragColor=vec4(mix(vec3(.07,.018,.017),vec3(1.,.037,.017),light),mask*(.76+.24*light));
        #else
          if(mask<=.002)discard;
          gl_FragColor=vec4(accent,mask*(.46+.54*grazing));
        #endif
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(data.geometry(),material);
  mesh.name=lamps?'canopy-warning-lamps':'canopy-edge-reflections';
  return mesh;
}

export const canopySectors=['main','left','right','leftRear','rightRear','rear'];
// The pressure seals, clamping dogs and de-icing bus share the main hull
// material. Keep the additional thickness on the far side of the clear pane.
function trimCanopy(b,desk){
  const rim=canopyPoints;
  for(let i=0;i<6;i++){
    const a=rim[i],f=rim[(i+1)%6],lateral=i!==0&&i!==3;
    const middle=along(a,f,.5);
    const normal=middle.clone().normalize().negate();
    const tangent=f.clone().sub(a).normalize();
    const outward=new T.Vector3().crossVectors(tangent,normal).normalize();
    if(outward.x*middle.x+outward.y*middle.y<0)outward.negate();
    const rail=(u,side,front)=>along(a,f,u).addScaledVector(outward,side).addScaledVector(normal,front);
    const points=(s,z)=>[0,.25,.5,.75,1].map(v=>rail(v,s,z));
    b.pipe(points(.016,.008),.012,paint.gasket,.12,6);
    b.pipe(points(.033,.002),.011,paint.shell,.75,5);
    b.pipe(points(-.011,.009),.003,paint.steel,.69,4);
    if(lateral){
      b.pipe(points(.041,.011),.004,paint.brass,.68,5);
      b.pipe(points(.024,.018),.0042,paint.ink,.28,5);
    }
    for(const u of lateral?[.17,.78]:[.10,.31,.70,.90]){
      const p=rail(u,.018,.021);
      const face=basis(p,p.clone().normalize().negate(),outward);
      b.panel(face,.068,.053,.021,.009,paint.dark,paint.gasket,null,.61,.0045);
      for(const x of [-.020,.020]){
        const metal=x>0&&i%2===0?paint.brass:paint.bevel;
        b.pipe([pt(face,x,0,.001),pt(face,x,0,.005)],.0065,metal,.7,6);
      }
    }
  }
  const roof=along(rim[0],rim[1],.5);
  for(const sign of [-1,1]){
    // Low-profile emergency release on each side. The existing middle
    // impact light must remain visible from either seat eye.
    const loc=along(rim[0],rim[1],sign===1?.635:.365).add(v(0,.031,.024));
    const f=basis(loc,roof.clone().negate().normalize());
    b.panel(f,.175,.064,.052,.013,paint.gasket,paint.dark,null,.35,.006);
    b.panel(basis(pt(f,0,.004,.003),f.z,f.y),.108,.037,.009,.009,paint.ink,paint.steel,null,.34,.004);
    b.pipe([pt(f,-.058,0,0),pt(f,-.048,0,.026),pt(f,.048,0,.026),pt(f,.058,0,0)],
      [.011,.009,.009,.011],paint.handle,.55,7);
    for(const j of [-1,0,1])b.pipe([pt(f,j*.025-.004,0,.026),pt(f,j*.025+.004,0,.026)],.0093,paint.ink,.20,7);
    const l=rim[sign<0?0:1],r=rim[sign<0?7:8];
    const line=(s,z)=>[0,.14,.25,.5,.72,.91,1].map((t,i)=>along(l,r,t).add(v(-sign*s,-z-(i===5?.024:0),0)));
    b.pipe(line(.036,.036),.014,paint.gasket,.35,7);
    b.pipe(line(.052,.026),.006,paint.steel,.76,6);
    b.pipe(line(.056,.043),.005,paint.brass,.71,6);
    const edge=along(rim[sign<0?5:2],rim[sign<0?0:1],.86);
    const hinge=basis(edge.clone().add(v(sign*.046,.014,.027)),edge.clone().negate().normalize());
    b.panel(hinge,.087,.128,.046,.02,paint.steel,paint.ink,null,.73,.007);
    disk(b,hinge,0,.014,.013,.031,.021,paint.dark,.74);
    b.pipe([pt(hinge,0,.014,.012),pt(hinge,0,.014,.017)],.015,paint.brass,.77,6);
    b.pipe([pt(hinge,-.022,-.035,.002),pt(hinge,.022,-.035,.002)],.003,paint.amber,.52,5);
  }
  const base=instrumentPanel(b,desk);
  // Steel box, rain lip, captive fasteners, chamfered bezel and hard keys.
  const mount=(x,y,z)=>basis(pt(base,x,y,z),base.z,base.y);
  b.panel(mount(0,0,.008),.968,.410,.034,.028,paint.gasket,paint.ink,null,.41,.007);
  b.panel(mount(0,0,.011),.889,.372,.014,.009,paint.ink,paint.bevel,null,.23,.006);
  b.pipe([pt(base,-.491,.14,.031),pt(base,-.462,.202,.067),pt(base,.462,.202,.067),pt(base,.491,.14,.031)],.012,paint.rubber,.29,6);
  for(const x of [-.463,.463]){
    for(let i=-2;i<=2;i++){
      const face=mount(x,i*.056,.021);
      b.panel(face,.029,.037,.014,.004,paint.pad,paint.dark,null,.32,.004);
      b.pipe([pt(face,-.006,0,.001),pt(face,.006,0,.001)],.0018,i===2?paint.amber:paint.ivory,.54,4);
    }
    for(const i of [-1,1])b.pipe([pt(base,x,.165*i,.008),pt(base,x,.165*i,.015)],.009,paint.bevel,.65,6);
  }
}

function ravenCanopy(b,desk){
  trimCanopy(b,desk);
  const glass=overlayGeometry(),lamps=overlayGeometry();
  for(const path of curvedCanopyEdges())b.pipe(path,beamRadius,paint.dark,.72,4);
  for(const [i,pane] of canopyPanes.entries()){
    const points=pane.map(idx=>canopyPoints[idx]);
    const heart=points.reduce((sum,p)=>sum.add(p),v(0,0,0)).normalize();
    for(let j=0;j<points.length;j++){
      const a=points[j],d=points[(j+1)%points.length];
      for(let k=0;k<4;k++){
        const p=along(a,d,k/4),q=along(a,d,(k+1)/4);
        const inset=(p,w)=>p.clone().lerp(heart.clone().multiplyScalar(canopyRadius),w).setLength(canopyRadius-.006);
        if(i===0){
          // Keep the combat aperture clear all the way to the inner edge of its frame.
          glass.strip(inset(p,.036),inset(q,.036),inset(q,.050),inset(p,.050),.19);
        }else{
          glass.strip(inset(p,.043),inset(q,.043),inset(q,.071),inset(p,.071),.18);
          glass.strip(inset(p,.039),inset(q,.039),inset(q,.047),inset(p,.047),.47);
        }
      }
    }
    // Short facet-dependent reflections and occasional scores stay at the outer edge.
    if(i){
      const a=points[i%points.length],d=points[(i+1)%points.length];
      for(let j=0;j<3;j++){
        const p=along(a,d,.13+j*.08).lerp(heart.clone().multiplyScalar(canopyRadius),.12+j*.016);
        const q=along(a,d,.27+j*.11).lerp(heart.clone().multiplyScalar(canopyRadius),.082+j*.011);
        glass.strip(p,q,q.clone().lerp(heart,.007),p.clone().lerp(heart,.012),.13-j*.026);
      }
      if(i===1||i===4||i===7){
        const p=along(a,d,.68).lerp(heart.clone().multiplyScalar(canopyRadius),.091);
        const tangent=d.clone().sub(a).normalize().multiplyScalar(.0036);
        const down=heart.clone().multiplyScalar(canopyRadius).sub(p).normalize().multiplyScalar(.0105);
        glass.strip(p.clone().sub(tangent),p.clone().add(tangent),p.clone().add(down),p.clone().addScaledVector(down,.7),.21);
      }
    }
  }
  for(const [i,at] of canopyPoints.entries()){
    const facing=at.clone().negate().normalize();
    const joint=basis(at,facing,Math.abs(facing.y)>.88?v(0,0,-1):up);
    b.panel(joint,.064,.053,.031,.013,paint.steel,paint.dark,null,.63,.006);
    for(const x of [-.019,.019])b.pipe([pt(joint,x,0,.002),pt(joint,x,0,.007)],.005,paint.bevel,.77,5);
    const sector=({2:2,5:1,9:3,10:4})[i];
    if(sector)lamp(joint,sector);
  }
  const brow=along(canopyPoints[0],canopyPoints[1],.5);
  lamp(basis(brow,brow.clone().negate()),0);
  const deskFace=instrumentPanel(b,desk);
  lamp(basis(pt(deskFace,0,.238,.022),deskFace.z,deskFace.y),5);
  for(const side of [-1,1]){
    b.pipe([pt(deskFace,side*.16,.242,.005),pt(deskFace,side*.41,.242,.005),pt(deskFace,side*.54,.215,.005)],.0035,paint.lamp,1.33,4);
    const start=canopyPoints[side<0?11:12],end=canopyPoints[side<0?15:16];
    b.panel(basis(start.clone().lerp(end,.46).add(v(0,-.15,0)),v(-side,.48,-.14)),.59,.29,.071,.07,paint.shell,paint.dark,null,.62);
  }
  function lamp(f,sector){
    if(sector!==5)f={...f,origin:pt(f,0,0,.028)};
    b.panel(f,.086,.054,.041,.012,paint.ink,paint.dark,null,.64,.007);
    const ring=corners(.062,.025,.008).map(([x,y])=>pt(f,x,y,.002));
    for(let i=1;i<ring.length-1;i++)lamps.triangle(ring[0],ring[i],ring[i+1],[1,1,1],sector);
  }
  return [canopyOverlay(glass,false),canopyOverlay(lamps,true)];
}

export function makeCockpitHousing(desk,scanner,handset,open=false){
  const b=new Hull();pressureTub(b,open);
  dashboard(b,desk,scanner,handset,open);cockpitSeat(b);
  doorGear(b,-1,open);doorGear(b,1,open);
  const overlays=open?ravenCanopy(b,desk):[];
  if(!open)structureTrim(b);
  const mesh=b.mesh();
  if(open){
    mesh.add(...overlays);
    mesh.userData.canopy={glass:overlays[0],lamps:overlays[1]};
  }
  return mesh;
}
