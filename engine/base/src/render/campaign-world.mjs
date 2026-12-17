import * as T from 'three';
import {glacierCover,surveyStake} from './campaign-ice.mjs';
import {museumCover,museumArchitecture} from './campaign-gallery.mjs';
import {ridgeMesh,featureFittings,fieldFixtures,contactShadows} from './campaign-landscape.mjs';
import {Batch} from './geometry.mjs';
import {makeSky,campaignProjection} from './sky.mjs';
import {quayMaterial} from './field-batches.mjs';
import {deckPlates} from './yard-deck.mjs';
import {spillShader,spillUniforms} from './optics.mjs';
import {harborUniforms,portLighting,reflectedStructures} from './harbor-light.mjs';
import {environmentArt} from '../content/campaign/environment.mjs';
import {fieldLight,lightShader} from './environment-light.mjs';
import {surfaceFilter} from './surface-filter.mjs';
import {fieldGround,fieldSightline,horizonBlend} from './field-horizon.mjs';

const steel=0x475761,edge=0xb4b7a9,dark=0x26343f,gold=0xc5aa77;
const groundTints={museum:0x93867e,library:0x657673,highway:0x474e61,shipyard:0x4d6976,tidal:0x416673,market:0x736267,border:0x75867e,disc:0x506072,runway:0x65526c,frost:0xb9cdd3,thaw:0x8aaeb4,race:0x544c66,theatre:0x534a5c,core:0x6a626b};
function rectangle(b,x,z,w,d,h,color,y=0){b.part('plate',x,y+h/2,z,w,h,d,color);}
function architecture(b,box,s,variant){
 const {x,z,w,d,h}=box,style=s.style,col=s.metal,glow=s.signal;
 if(style==='frost'||style==='thaw'){glacierCover(b,box,style);return;}
 const part=(kind,px,py,pz,sx,sy,sz,tint,rx=0,ry=0,rz=0,em=0)=>b.part(kind,x+px*w,py*h,z+pz*d,sx*w,sy*h,sz*d,tint,rx,ry,rz,em);
 const slab=(y,width,depth,thick,c)=>part('plate',0,y,0,width,thick,depth,c);
 slab(.055,1,1,.11,steel);
 // Distinct enclosing buildings share the same footprint; recessed details leave the navigable lane intact.
 if(box.kind==='parapet'&&box.ring&&variant%3!==0){
  if(style==='museum'||style==='library'){
   slab(.27,.88,.78,.49,col);
   if(style==='museum'){
    for(const k of [-1,1]){part('plate',k*.41,.73,0,.12,.51,.36,gold);part('plate',0,.73+k*.21,0,.92,.096,.36,edge);}
    part('fin',.01,.71,0,.48,.46,.52,col,-.23,.61,.28);
   }else{
    for(let n=0;n<6;n++){const x=(n-2.5)*.14;part('plate',x,.55,-.06,.12,.68-(n%3)*.09,.68,n%2?dark:col,.07,n*.05,(n-2)*.045);
     part('box',x,.36,-.397,.085,.025,.035,glow,0,0,0,.55);}
    slab(.91,.95,.82,.08,edge);
   }
   return;
  }
  if(style==='market'||style==='runway'||style==='border'){
   const depot=style==='market';slab(.22,1,.88,.35,col);slab(.41,1,.98,.054,edge);
   if(depot){
    for(let k=0;k<5;k++){part('plate',(k-2)*.171,.49,.10,.16,.28,.61,k%2?0x956940:0x66899a);
     part('plate',(k-2)*.171,.70,-.09,.16,.13,.49,k%2?gold:edge,.21);}
    for(const k of [-1,1]){part('box',k*.38,.7,0,.044,.46,.06,steel);part('ring',k*.38,.93,-.01,.15,.12,.16,glow,0,0,0,.7);}
   }else if(style==='runway'){
    for(const k of [-1,1]){part('plate',k*.35,.6,0,.13,.68,.30,steel,0,0,-k*.10);part('box',k*.35,.62,-.17,.027,.50,.024,glow,0,0,-k*.10,.8);}
    part('plate',0,.83,-.02,.91,.28,.43,dark);for(let k=-2;k<=2;k++)part('fin',k*.155,.84,-.251,.117,.13,.18,k%2?glow:gold,.34,0,-.40,.6);
   }else{
    part('round',0,.64,.15,.40,.58,.50,steel);part('plate',0,.85,.1,.73,.16,.67,col);
    for(const k of [-1,1]){part('box',k*.31,.83,-.22,.13,.06,.06,glow,0,0,0,.72);part('box',k*.38,.53,0,.10,.25,.35,edge);}
   }
   return;
  }
  if(style==='theatre'||style==='core'){
   for(let row=0;row<5;row++){const y=.10+row*.12,z=.26-row*.15;
    part('plate',0,y,z,.96,.15,.25,row%2?col:dark);for(let k=-2;k<=2;k++)
     part('plate',k*.161,y+.09,z+.035,.13,.075,.15,style==='core'?0x87786b:0x766987,-.24);
   }
   if(style==='core'){part('plate',0,.77,-.27,.92,.32,.12,dark);part('ring',0,.78,-.37,.41,.31,.25,glow,0,0,0,.64);}
   else for(const k of [-1,1]){part('fin',k*.31,.72,-.24,.22,.48,.39,col,0,0,k*.33);part('plate',k*.28,.89,-.21,.13,.17,.19,glow,-.21,0,k*.40,.48);}
   return;
  }
 }
 if(['shipyard','tidal'].includes(style)){
  slab(.20,.96,.89,.31,col);
  if(style==='tidal'){
   for(const side of [-1,1]){part('round',side*.19,.45,0,.43,.59,.56,steel);part('round',side*.19,.77,0,.49,.08,.59,edge);}
   part('ring',0,.63,.07,.87,.59,.69,glow,Math.PI/2,0,0,.3);
   part('round',0,.66,-.25,.16,.57,.17,col);part('cone',0,.96,-.25,.29,.06,.28,edge);
  }else{
   for(const side of [-1,1]){part('plate',side*.32,.55,.19,.12,.75,.14,edge);
    b.link([x+side*w*.32,.44*h,z+.19*d],[x,.91*h,z-.39*d],w*.08,gold);}
   part('plate',0,.90,0,.9,.09,.9,col);part('box',0,.68,-.40,.03,.43,.035,dark);part('plate',0,.46,-.4,.32,.15,.24,col);
  }
 }else if(style==='museum'||style==='library'){
  slab(.32,.90,.79,.53,col);
  for(const side of [-1,1]){
   for(let j=0;j<3;j++)part('round',side*.42,.39,-.32+j*.31,.09,.64,.11,edge);
   part('box',side*.46,.57,-.06,.025,.032,.76,glow,0,0,0,.7);
  }
  if(style==='museum'){
   part('plate',0,.62,0,.99,.1,.95,edge);
   part('ring',0,.79,0,.59,.50,.66,gold,-.36,variant*.7,.18);
   part('ball',0,.78,0,.25,.33,.23,glow,0,0,0,.26);
  }else{for(let k=0;k<5;k++)part('plate',(k-2)*.12,.67,-.08,.12,.53-(k%2)*.13,.66,k%2?edge:steel,0,0,(k-2)*.04);}
 }else if(style==='disc'||style==='race'||style==='highway'){
  for(const k of [-1,1]){part('plate',k*.27,.42,0,.25,.75,.47,col,.06,0,-k*.16);
   part('plate',k*.32,.62,0,.17,.27,.75,steel);}
  if(style==='disc'){part('round',0,.76,0,.98,.09,.97,edge,.18);part('ring',0,.89,0,.65,.52,.66,glow,.6,0,0,.55);}
  else{part('plate',0,.83,-.07,.97,.27,.65,edge);part('plate',0,.84,-.41,.87,.16,.037,dark);
   for(let k=0;k<4;k++)part('box',(k-1.5)*.17,.84,-.44,.088,.074,.018,k<=variant%4?glow:steel,0,0,-.22,.7);}
 }else if(style==='theatre'||style==='core'){
  const fold=style==='core'?-1:1;
  for(let j=0;j<4;j++)part('plate',(j-1.5)*.14,.18+j*.137,.22-j*.10,.47,.28,.55,j%2?col:steel,0,fold*.2,fold*.08);
  part('ring',0,.78,-.1,.78,.47,.72,gold,.18,0,fold*.30);
  for(let k=0;k<3;k++)part('fin',(k-1)*.20,.72,-.15,.18,.41,.22,k===1?glow:edge,.1,0,(1-k)*.28,k===1?.6:0);
 }else if(style==='runway'||style==='market'){
  slab(.34,.94,.8,.56,col);
  for(const side of [-1,1]){
   part('plate',0,.54,.38*side,.98,.15,.31,side>0?edge:gold,side*.24);
   for(let j=0;j<4;j++)part('box',(j-1.5)*.19,.31,.408*side,.12,.24,.02,dark);
  }
  for(const j of [-1,1])part('box',j*.35,.72,.03,.055,.5,.11,steel);
  part('plate',0,.86,.03,.88,.22,.19,dark);part('box',0,.87,-.075,.72,.04,.02,glow,0,0,0,.84);
 }else{
  slab(.39,.89,.82,.69,col);slab(.77,.97,.90,.09,edge);
  for(let k=-1;k<=1;k++)part('box',k*.23,.52,-.422,.13,.24,.03,dark);
  part('plate',0,.90,-.12,.49,.16,.36,steel);part('box',0,.91,-.32,.37,.05,.025,glow,0,0,0,.8);
 }
}
function floorMesh(stage,panorama){
 const style=stage.setting.style,lighting=environmentArt[style],tint=new T.Color(groundTints[style]);
 const terrain=['frost','thaw'].includes(style)?2:['tidal','shipyard'].includes(style)?1:0;
 const finish={museum:1,library:2,market:2,border:2,highway:3,race:3,disc:4,core:4,runway:5,theatre:5}[style]??0;
 const mat=new T.ShaderMaterial({depthFunc:T.AlwaysDepth,defines:{FIELD_FLOOR:1},uniforms:{...spillUniforms,...harborUniforms,...fieldLight,fieldGround,finish:{value:finish},reflectionBudget:{value:5},fieldTime:{value:0},rough:{value:lighting.rough},deck:{value:deckPlates},terrain:{value:terrain},tint:{value:tint},wet:{value:lighting.wet},sky:{value:panorama}},vertexShader:
 'attribute float roadMask;varying float lane;varying vec3 P;varying vec2 paving; void main(){vec4 w=modelMatrix*vec4(position,1.);P=w.xyz;paving=uv;lane=roadMask;gl_Position=projectionMatrix*viewMatrix*w;}',
 fragmentShader:spillShader+portLighting+lightShader+reflectedStructures+campaignProjection+surfaceFilter+horizonBlend+`uniform int reflectionBudget;uniform float rough,finish,fieldTime;varying float lane;varying vec2 paving;varying vec3 P;uniform sampler2D deck; uniform vec3 tint;uniform float wet;uniform float terrain;uniform sampler2D sky;
 float seam(vec2 q,vec2 width){return max(paintPulse(q.x,.020,width.x),paintPulse(q.y,.020,width.y));}
 float seam(vec2 q){return seam(q,fwidth(q));}
 void main(){vec3 v=normalize(cameraPosition-P);vec2 tiles=P.xz*.09;
 vec2 pixel=fwidth(tiles);
 float panel=mix(fract(sin(dot(floor(tiles),vec2(17.7,29.1)))*329.3),.5,smoothstep(.18,.9,max(pixel.x,pixel.y)));
 float dist=length(cameraPosition-P);
 vec2 q=P.xz;float fade=1.-smoothstep(52.,240.,dist);
 float longSeam=seam(q*vec2(.022,.064));float hatch=sin(q.x*4.1+q.y*.6)*sin(q.y*3.8);
 float striation=sin(q.x*.031+sin(q.y*.06)*1.7)+sin(dot(q,vec2(.015,.017)));
 float shape=.59+.045*panel-.09*longSeam+.015*hatch*fade+.019*striation;
 if(terrain>.5&&terrain<1.5)shape=.57+.035*sin(q.x*.11+sin(q.y*.063)*3.)+.028*sin(q.y*.36+q.x*.10)*fade;
 if(terrain>1.5){
   vec2 wind=vec2(q.x*.86+q.y*.51,q.y*.86-q.x*.51);
   vec2 drift=vec2(wind.x*.025,wind.y*.145+sin(wind.x*.037)*1.3);
   float crust=sin(drift.y+sin(drift.x+sin(drift.y*.24))*.85);
   float driftLip=smoothstep(.58,.94,crust)-smoothstep(.94,1.,crust);
   float crease=wind.y*.028+sin(wind.x*.023)*.52+abs(sin(wind.x*.11))*.065;
   float crack=paintPulse(crease-.5,.017);
   float crackCover=smoothstep(-.12,.76,sin(wind.x*.081+wind.y*.045)+sin(wind.x*.025-wind.y*.091));
   shape=.72+.064*striation+.095*driftLip*(.45+.55*fade)-(.18+.25*wet)*crack*crackCover*(.2+.8*fade);
 }
 float ripple=terrain>.5&&terrain<1.5?.027:.007;
 float flow=terrain>.5&&terrain<1.5?fieldTime*.58:0.;
 vec3 normal=normalize(vec3(sin(q.x*.24+q.y*.12+flow)*ripple,1.,sin(q.y*.39-q.x*.08-flow*.75)*ripple));
 vec3 reflected=reflect(-v,normal);vec2 reflectionUV=fieldCoordinates(reflected);reflectionUV.y=clamp(reflectionUV.y,.025,.96);
 vec3 refl=sampleFieldSky(sky,reflectionUV,rough*4.);
 if(wet>.30&&dist<145.){
   vec3 solid=reflectStructures(P,reflected,refl,reflectionBudget);
   refl=mix(refl,solid,(1.-rough*.70)*(1.-smoothstep(75.,145.,dist)));
 }
 vec3 grain=texture2D(deck,q*.083).rgb;
 float wear=dot(grain,vec3(.25,.56,.19))-.44;
 float etched=terrain<.5?.36:terrain>1.5?.11:.045;
 shape+=wear*etched*(.44+.56*fade);
 if(finish>.5&&finish<1.5){
   vec2 slab=q*vec2(.12,.17);float vein=abs(sin(q.x*.12+q.y*.23+sin(q.y*.20)*1.4+sin(q.x*.42)*.24));
   shape=.74+.055*panel-.14*seam(slab)-.10*(1.-smoothstep(.01,.14,vein))*fade;
 }
 if(finish>1.5&&finish<2.5){
   vec2 tile=q*vec2(.19,.23),width=fwidth(tile);tile.x+=.5*mod(floor(tile.y),2.);
   shape=.65+.08*panel-.095*seam(tile,width)+.022*striation;
 }else if(finish>2.5&&finish<3.5){
   shape=.52+.07*panel+.06*wear*fade-.055*seam(q*.038);
 }else if(finish>3.5&&finish<4.5){
   float groove=paintPulse(length(q)*.069-.5,.053);
   shape=.48+.11*panel-.075*seam(q*.045)+.11*groove*fade;
 }else if(finish>4.5){
   shape=.53+.08*panel-.12*seam(q*vec2(.14,.21))+.025*hatch*fade;
 }
 if(lane>.5){
   float side=abs(paving.x),border=paintBand(side-12.6,.155);
   if(finish>2.5&&finish<3.5){
     float stripe=paintBand(side-4.2,.18)*paintPulse(paving.y/15.-.75,.5);
     shape=shape*.73+border*.49+stripe*.52;
   }else if(terrain>1.5){shape+=.035*cos(paving.x*1.32)*fade;}
   else {shape+=.17+border*.32;shape-=.09*seam(paving*vec2(.18,.27));}
 }
 float grazing=.045+.79*pow(1.-abs(v.y),3.);
 vec3 base=tint*shape*mix(fieldShade,fieldKey,.51);
 base=mix(base,refl,wet*grazing*(lane>.5?.67:1.));
 float spec=pow(max(0.,dot(normal,normalize(fieldSun+v))),mix(125.,22.,rough));
 base+=fieldKey*spec*wet*(1.-.55*rough);
 if(dist<165.)base+=harborSpill(P,normal,v,tint,1.-rough);
 if(dist<135.)base+=reflectedPulse(P,vec3(0.,1.,0.),v,tint,.24)*(1.-smoothstep(70.,135.,dist));
 base=mix(base,fieldGround,1.-exp(-dist*.0011));
 gl_FragColor=vec4(fadeField(base,-v,dist,sky),1.);
 #include <colorspace_fragment>
 }`});
 const ground=new T.Mesh(flightSurface(stage),mat);
 ground.name='operation-flight-deck';ground.renderOrder=-10;return ground;
}
function deckPolygon(batch,poly,color,height){
 const contour=poly.map(([x,z])=>new T.Vector2(x,-z)),tri=T.ShapeUtils.triangulateShape(contour,[]),c=new T.Color(color);
 for(const ids of tri)for(const i of ids){const [x,z]=poly[i];batch.vertex(x,height,z,0,1,0,c,0);}
}
// Floor and route share their draw and lighting. The route has its own vertex mask and metre-based UVs.
function flightSurface(stage){
 const x=stage.limits.x*2+4000,z=stage.limits.z*2+4000;
 const pos=[-x,0,-z,-x,0,z,x,0,-z,x,0,z],uv=[0,1,0,0,1,1,1,0],mask=[0,0,0,0],indices=[0,1,2,2,1,3];
 const pts=stage.field.road.points.filter((pt,i,all)=>!i||pt[0]!==all[i-1][0]||pt[1]!==all[i-1][1]);
 const paved=!['shipyard','tidal','theatre'].includes(stage.setting.style);
 const width=15;let dist=0;
 const dir=(a,b)=>new T.Vector2(b[0]-a[0],b[1]-a[1]).normalize();
 for(let i=0;paved&&pts.length>1&&i<pts.length;i++){
   const p=pts[i];
   const prev=dir(pts[Math.max(0,i-1)],p),next=dir(p,pts[Math.min(i+1,pts.length-1)]);
   if(i)dist+=Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1]);
   const axis=prev.clone().add(next);if(axis.lengthSq()<.0001)axis.copy(next.lengthSq()?next:prev);axis.normalize();
   const offset=width/Math.max(.62,Math.abs(axis.dot(next.lengthSq()?next:prev)));
   for(const k of [-1,1]){pos.push(p[0]+axis.y*offset*k,.045,p[1]-axis.x*offset*k);uv.push(k*width,dist);mask.push(1);}
   if(i){const k=4+2*i;indices.push(k-2,k,k-1,k-1,k,k+1);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('roadMask',new T.Uint8BufferAttribute(mask,1));g.setIndex(indices);
 return g;
}
function flightLine(batchAt,stage){
 const {metal,signal,style}=stage.setting;
 const points=stage.field.road.points,marine=['shipyard','tidal','theatre'].includes(style);
 for(let n=1;n<points.length;n++){
  const [ax,az]=points[n-1],[bx,bz]=points[n],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz),steps=Math.ceil(len/155);
  for(let j=0;j<steps;j++){
   const d=(j+.5)/steps,x=ax+dx*d,z=az+dz*d,b=batchAt(x,z),seg=len/steps;

   for(const side of [-1,1]){const xx=x+dz/len*side*15,zz=z-dx/len*side*15;
    if(style==='frost'||style==='thaw'){if(j%2===0||j===steps-1)surveyStake(b,xx,zz,style==='thaw',side);}
    else if(marine){b.part('round',xx,1,zz,2.1,2,2.1,steel);b.part('cone',xx,2.35,zz,1,.95,1,signal,0,0,0,.68);}
    else {b.part('box',xx,.12,zz,.19,.15,seg*.76,edge,0,yaw);b.part('box',xx,.24,zz,.48,.17,5.8,signal,0,yaw,0,.6);}
   }
  }
 }
}
function arenaFloor(b,w,s,index){
 const at=w.allUnits.find(u=>!['neutral','ally'].includes(u.faction))??w.site,x=at.x,z=at.z;
 const water=['shipyard','tidal','theatre'].includes(s.style),ice=['frost','thaw'].includes(s.style);
 const r=water?39:ice?48:41,trim=ice?0xa3c6c4:0x8c9390;
 // Flush markings give a low pilot a scale reference without introducing collision seams.
 for(let j=0;j<24;j++){
  const a=j*Math.PI/12,cs=Math.cos(a),sn=Math.sin(a),px=x+sn*r,pz=z+cs*r;
  b.part('box',px,.18,pz,r*.248,.06,j%3===0?1.3:.37,trim,0,a);
  if(j%3===0){
   b.part('box',x+sn*(r-3.1),.20,z+cs*(r-3.1),2.15,.08,5.3,s.signal,0,a,0,.46);
   b.part('box',x+sn*(r-8.1),.19,z+cs*(r-8.1),.65,.07,3.2,trim,0,a);
  }
  if(j%2===index%2)b.part('box',x+sn*(r+8),.17,z+cs*(r+8),4.1,.07,.95,ice?0xd4dfcf:gold,0,a);
 }
}
function equipment(root,stage){
 const groups=new Map(),dummy=new T.Object3D();
 for(const kind of ['coolant','switchbox']){
  const rows=stage.fragile.props.filter(p=>p.kind===kind);if(!rows.length)continue;
  const b=new Batch('structure'),metal=stage.setting.metal,sig=stage.setting.signal;
  if(kind==='coolant'){
   b.part('round',0,2.15,0,3.0,3.65,3.0,metal);b.part('cone',0,4.0,0,3.0,.70,3.0,edge);
   for(const y of [.42,1.25,2.93,3.72])b.part('round',0,y,0,3.19,.17,3.19,steel);
   b.part('round',0,4.42,0,.93,.16,.93,sig,0,0,0,.52);
  }else{
   b.part('plate',0,1.28,0,4,2.56,2.10,metal);
   for(const x of [-1.14,0,1.14]){b.part('plate',x,1.29,-1.05,.96,1.95,.17,steel);b.part('box',x,1.68,-1.14,.46,.13,.08,sig,0,0,0,.8);}
  }
  const proto=b.mesh(root);proto.removeFromParent();const mesh=new T.InstancedMesh(proto.geometry,proto.material,rows.length);
  mesh.name='campaign-equipment-'+kind;mesh.frustumCulled=false;root.add(mesh);groups.set(kind,{mesh,rows});
 }
 const update=(run,range)=>{const a=run.actor;
  for(const {mesh,rows} of groups.values()){let i=0;
   for(const p of rows){if(!run.harbor?.props.get(p.id)?.hp||Math.abs(p.x-a.x)>range||Math.abs(p.z-a.z)>range)continue;
    dummy.position.set(p.x,0,p.z);dummy.updateMatrix();mesh.setMatrixAt(i++,dummy.matrix);
   }
   mesh.count=i;mesh.visible=i>0;if(i)mesh.instanceMatrix.needsUpdate=true;
  }
 };
 return update;
}
export function campaignWorld(stage,compact,compactSky=compact){
 const root=new T.Group(),sky=makeSky(stage,compactSky),s=stage.setting,areas=new Map(),cells=[];
 root.add(sky);root.userData.panorama=sky.userData.panorama;
 harborUniforms.portSky.value=sky.userData.panorama;
 const floor=floorMesh(stage,sky.userData.panorama);root.add(floor,contactShadows(stage));
 fieldGround.value.copy(floor.material.uniforms.tint.value).multiplyScalar(.70).addScalar(.10);
 root.userData.setFlightSky=lightweight=>{
   sky.userData.setCompact?.(lightweight);floor.material.uniforms.reflectionBudget.value=lightweight?2:5;
 };root.userData.setFlightSky(compactSky);
 const bucket=(x,z)=>{const key=Math.floor(x/420)+','+Math.floor(z/420);if(!areas.has(key)){const b=new Batch('field');b.finish=.20+.45*(1-environmentArt[s.style].rough);areas.set(key,b);}return areas.get(key);};
 for(const [i,box] of stage.structures.entries()){
  const b=bucket(box.x,box.z);
  if(s.style==='museum')museumCover(b,box,i);
  else {architecture(b,box,s,i);if(box.kind==='campaign')featureFittings(b,s,box,i);}
 }
 for(const site of stage.venues){
  const b=bucket(...site.anchor);
  for(const piece of site.parts){if(piece[0]==='beam')b.link(...piece.slice(1));else b.part(...piece);}
 }
 for(const patch of stage.relief){const b=bucket(patch.x,patch.z);b.activeFinish=['thaw','frost'].includes(s.style)?.25:.10;ridgeMesh(b,patch);}
 if(stage.gallery.length)museumArchitecture(root,bucket,stage,sky.userData.panorama);
 const updateFixtures=fieldFixtures(stage,bucket);
 for(const f of stage.features){
  const [x,z]=f.polygon[0],b=bucket(x,z),top=f.top;
  if(f.name!=='겹그림 회랑 유리다리')deckPolygon(b,f.polygon,({water:0x49828c,ice:0xc3d4d0,void:0x252334,zone:s.metal,road:steel})[f.kind]??0x829094,top+.075);
  if(top>.5)for(const [j,a] of f.polygon.entries()){
   const v=f.polygon[(j+1)%f.polygon.length],dx=v[0]-a[0],dz=v[1]-a[1],len=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz);
   b.part('box',(a[0]+v[0])/2,top-.46,(a[1]+v[1])/2,.46,1,len,steel,0,yaw);
   b.part('box',a[0]+dx*.22,top+.10,a[1]+dz*.22,.30,.08,Math.min(len*.28,6),s.signal,0,yaw,0,.64);
  }
 }
 flightLine(bucket,stage);
 for(const box of stage.blocks)if(box.kind==='landing'){const b=bucket(box.x,box.z);rectangle(b,box.x,box.z,box.w,box.d,box.h,steel);
  for(const side of [-1,1])b.part('box',box.x+side*7,box.h+.05,box.z,.17,.09,13,s.signal,0,0,0,.85);}
 const updateProps=equipment(root,stage);
 for(const [i,w] of stage.waves.entries()){if(w.storyIndex&&i>=stage.waves.length-2)arenaFloor(bucket(w.site.x,w.site.z),w,s,i);
  const {x,z}=w.site,b=bucket(x,z),size=i===stage.waves.length-1?36:16;
  for(const side of [-1,1]){b.part('box',x+side*size,.17,z,.32,.13,size*1.25,s.signal,0,0,0,.5);}
 }
 for(const [key,batch] of areas){const m=batch.mesh(root),sphere=m.geometry.boundingSphere;cells.push({m,sphere});m.name='operation-sector-'+key;m.castShadow=true;}
 const high=cells[0]?.m.material,low=high&&quayMaterial(high.uniforms.paint.value,true);
 let reduced=false;
 root.userData.setFlightDeck=enabled=>{reduced=enabled;for(const {m} of cells)m.material=enabled?low:high;};
 root.userData.updateFieldObjects=run=>{
  const p=run.actor;floor.material.uniforms.fieldTime.value=run.time;updateFixtures(p);updateProps(run,reduced?140:220);
  if(!reduced)for(const {m,sphere} of cells)m.visible=Math.hypot(sphere.center.x-p.x,sphere.center.z-p.z)<(m.visible?fieldSightline+140:fieldSightline)+sphere.radius;
 };
 root.userData.dispose=()=>{
  sky.userData.release?.();const owned=new Set();
  root.traverse(m=>{m.geometry?.dispose();if(m.isInstancedMesh)m.dispose();
    else if(m.material&&m.material!==high&&m.material!==low)owned.add(m.material);});
  for(const mat of owned)mat.dispose();low?.dispose();sky.userData.panorama.dispose();
 };
 return root;
}

