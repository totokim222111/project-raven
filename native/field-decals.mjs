import * as T from 'three';
import {sceneryJSON} from './field-landmarks.mjs';
import {fieldTexture} from './field-floor.mjs';
import {boostRings,highwayCover,highwayPoint} from './highway-layout.mjs';
import {borderPoint,borderServiceGroups,observationCover,station,zoneStart} from './border-layout.mjs';

const route=[
  [[0,0,1125,615],[-14,0,568,293],[0,0,262,-72],[0,0,-112,-251]],
  [[0,.18,1978,1510],[0,.18,1460,895],[0,.18,824,589],[0,-8,113,-91]],
  [[0,22,544,134],[0,100,95,-108],[0,160,82,-80],[0,220,76,-73]],
  [[0,12,934,501],[0,30,479,-29],[0,48,-151,-416],[0,68,-652,-891]],
];
const chapterMarks=[
  ['fiber-optic-bundle','glass-shards','data-grid'],
  ['hazard-hatch','llama-skull'],
  ['popup-orbit','popup-prism','popup-pulse','popup-signal'],
  ['frame-fragment','scanline-band','constellation-lines'],
];

function placeDecals(stage,floor,chapter,zone,add){
  if(chapter===6){
    const edges=[zoneStart.A,zoneStart.B,zoneStart.C,zoneStart.D,2300];
    const mark=(name,s,x,w,angle=0,strength=1)=>{
      const p=borderPoint(s,x);
      add(name,x,p.height,p.z,angle,w,{strength});
    };
    for(let s=edges[zone]+27,i=0;s<edges[zone+1]-16;s+=48,i++){
      const x=(i%2?1:-1)*(zone===3?8:24);
      mark(zone===3?'hazard-strip-a':'snow-drift',s,x,zone===3?5:17,i*.41,.92);
      mark(i%3?'scorch-a':'crack-b',s+13,-x*.6,12,i*.89,.75);
      if(i%2===0&&zone!==3)mark('puddle-b',s+5,-x,11,-.45,.66);
    }
    if(zone!==3)for(const {s,x} of borderServiceGroups){
      if(s<edges[zone]||s>=edges[zone+1])continue;
      mark('scorch-a',s-1,x,12,0,1);
      mark('oil-stain',s+5,x*.98,7,-.26,.72);
      mark('hazard-strip-b',s-6,x*.76,4.5,0,.8);
    }
    if(zone===1)for(const b of observationCover)mark('scorch-a',station(b.z),b.x,b.w*1.55,0,.9);
    if(zone===1)for(const x of [50,76,92])mark('snow-drift',832,x,16,-.14,.92);
    if(zone===2)for(const x of [-42,42])mark('crest-sovereign',1335,x,30,x<0?0:Math.PI);
    return;
  }
  if(chapter===5){
    const cuts=[0,700,2200,3800,4800];
    function mark(name,s,side,width,angle=0,strength=1){
      const p=highwayPoint(s,side);
      add(name,p.x,p.height,p.z,p.yaw+angle,width,{strength});
    }
    for(let s=cuts[zone]+35,i=0;s<cuts[zone+1];s+=65,i++){
      const sign=i%2?1:-1;
      mark(i%3?'puddle-a':'crack-b',s+16,sign*11,8,.25,.72);
      if(i%3===0)mark('hazard-strip-b',s,-sign*25,4,0,.84);
    }
    for(const p of highwayCover)if(p.s>=cuts[zone]&&p.s<cuts[zone+1])
      mark('hazard-strip-a',p.s-9,p.side,7,0,.82);
    for(const ring of boostRings)if(ring.s>=cuts[zone]&&ring.s<cuts[zone+1]){
      for(const side of [-13,0,13])mark('lane-chevron',ring.s-19,side,8,-Math.PI*.5,.9);
    }
    if(zone===0){
      for(const side of [-24,-8,8,24])mark('toll-scan-grid',187,side,14,0,.9);
      for(const s of [285,307,329])mark('lane-chevron',s,35+(s-285)*.36,7,-Math.PI*.5+.33);
      for(const s of [216,244,291])mark('tire-scorch',s,11,11,Math.PI*.5,.85);
    }
    if(zone===1)for(const s of [1050,1245,1710])mark('tire-scorch',s,-18,12,1.42);
    if(zone===2)for(const [s,side] of [[2260,20],[2469,11],[2512,1],[2544,-4],[2754,19],[3290,-14]])
      mark('tire-scorch',s,side,15,1.43);
    if(zone===3)for(const s of [3910,4420,4750])mark('tire-scorch',s,-22,10,1.66);
    return;
  }
  const [x,h,start,end]=route[chapter-1][zone],toward=-Math.PI/2;
  function path(n,i,side=0){
    const z=T.MathUtils.lerp(start,end,(i+.5)/n);
    if(chapter===3&&zone===1){
      const ramps=stage.ramps.slice(1).filter(r=>r.a.height>=40&&r.b.height<=160&&r.length>=12);
      const r=ramps[Math.floor((i+.5)*ramps.length/n)];
      return [(r.a.x+r.b.x)/2+r.dz*side,(r.a.height+r.b.height)/2,(r.a.z+r.b.z)/2-r.dx*side,Math.atan2(r.dz,r.dx)];
    }
    if(chapter===3&&zone===0)return [x+side,(566-z)*40/450,z,toward];
    if(chapter===4&&zone===0)return [x+side,(975-z)/16,z,toward];
    return [x+side,h,z,toward];
  }

  const depot=chapter===2&&zone===1;
  for(let i=0,n=depot?3:6;i<n;i++){
    const [x,y,z,angle]=path(n,i,(i%2?1:-1)*(zone===3?9:4));
    add(i%2?'arrow-b':'arrow-a',x,y,z,angle,depot?4.4:6);
    const [sx,sy,sz]=path(n,i,(i%2?-1:1)*(zone===3?13:10));
    const drydock=zone===3&&chapter<=2;
    add(i%2&&drydock?'puddle-a':i%2?'scorch-a':'crack-c',sx,sy,sz,angle+.55,6+i%3*2.5,
      {strength:drydock?.5:1});
    const [px,py,pz]=path(n,i,(i%2?1:-1)*8);
    add(i%2?'puddle-a':'puddle-b',px,py,pz-3,angle+1,5+i%3*2.6);
  }

  if(depot){
    const pieces=stage.cargo;
    const graffiti=['graffiti-surge','graffiti-knot','graffiti-burst','graffiti-reef'];
    for(let i=0,n=Math.round(pieces.length*.30);i<n;i++){
      const b=pieces[Math.floor((i+.5)*pieces.length/n)],side=-Math.sign(b.x);
      add(graffiti[i%4],b.x+side*(b.w/2+.041),b.bottom+1.46,b.z,
        side*Math.PI/2,11.2,{vertical:true,stretchHeight:2.68,glow:1});
    }
    for(const [x,z] of [[-34,1370],[37,1280],[-38,1100],[37,950]]){
      add('hazard-hatch',x,0,z+5,0,5.4);
    }
    add('llama-skull',-33,17,1346,.15,13,{vertical:true});
    add('llama-skull',37,0,1128,0,8);
    return;
  }

  for(let i=0;i<(chapter===2&&zone===0?5:6);i++){
    const s=i%2?1:-1,[x,y,z,angle]=path(6,i,s*(zone===1?11:17));
    add(i%2?'hazard-strip-a':'hazard-strip-b',x,y,z,angle,12);
  }
  for(const {a,b,width} of stage.ramps??[]){
    if(a.z>start+20||a.z<end-20||Math.abs(a.height-h)>30||chapter===3)continue;
    add('hazard-strip-a',a.x,a.height,a.z,Math.atan2(b.x-a.x,b.z-a.z),Math.min(width*.65,15));
  }
  if(chapter===1){
    const special=chapterMarks[0];
    for(let i=0;i<(chapter===2&&zone===0?5:6);i++){
      const [x,y,z,angle]=path(6,i,(i%2?1:-1)*(zone===0?19:12));
      add(special[i%3],x,y,z-8,angle+.3,7+i%3*3);
    }
    if(zone===1)for(const z of [460,422,386,350,313]){
      add('hazard-strip-b',-25,0,z,toward,12);
    }
  }
  if(chapter===2){
    if(zone===0)for(let z=1963;z>1510;z-=13.1)add('lane-line',-4,.18,z,toward);
    if(zone===2){
      for(const [x,z,angle] of [[68,769,toward],[113,764,toward],[93,779,0],[93,723,0]]){
        add('hazard-strip-a',x,15,z,angle,18);
        add('hazard-hatch',x,15,z+3,angle,5);
      }
      add('arrow-a',35,.18,797,-.51,7);
    }
    if(zone===3){
      for(const z of [145,107,69,6,-65])for(const side of [-1,1])
        add('hazard-hatch',side*151,floor(side*151,z,-8),z,0,8);
      add('llama-skull',-42,-8,40,0,14);
      add('llama-skull',-104,13,65,.36,19,{vertical:true});
    }
  }
  if(chapter===3&&zone===3){
    const special=chapterMarks[2];
    for(let i=0;i<4;i++){
      const [x,y,z]=path(4,i,(i%2?1:-1)*38);
      add(special[i],x,y+5,z-3,(i%2?1:-1)*.31,8.4,{vertical:true,popup:true});
    }
  }
  if(chapter===4){
    const special=chapterMarks[3];
    for(let i=0;i<12;i++){
      const [x,y,z,angle]=path(12,i,(i%2?1:-1)*(8+i%3*4));
      add(special[i%3],x,y,z-7,angle+.35,i%3===0?7:15);
    }
  }
}

export async function loadDecals(stage,height,clock){
  const chapter=stage.episode;
  const textures=stage.appearanceChapter??chapter;
  const [layout,atlas]=await Promise.all([sceneryJSON(textures,'decals.json'),fieldTexture(textures,'decals',false,false)]);
  const tiles=new Map(layout.decals.map(d=>[d.name,d])),group=new T.Group(),counts=[];
  group.name='raven-field-decals';
  const materials=Object.fromEntries(['multiply','alpha','add'].map((blend,i)=>[blend,new T.ShaderMaterial({
    uniforms:{atlas:{value:atlas},clock,falloff:{value:stage.ravenLook.fade}},
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
    blending:[T.MultiplyBlending,T.NormalBlending,T.AdditiveBlending][i],
    premultipliedAlpha:blend==='multiply',
    defines:{BLEND_MODE:i},
    vertexShader:`
      attribute vec3 animated;varying vec3 phase;varying vec2 cell,clipX;
      varying vec3 P;
      void main(){
        phase=animated;cell=uv;P=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
        clipX=gl_Position.xw;
      }
    `,fragmentShader:`
      uniform sampler2D atlas;uniform float clock,falloff;
      varying vec3 P,phase;varying vec2 cell,clipX;
      void main(){
        vec4 ink=texture2D(atlas,cell);
        float fade=exp(-length(cameraPosition-P)*falloff*.78);
        ink.a*=phase.z*fade*(1.-phase.x*(.28+.21*sin(P.y*1.48-clock*1.7)));
        if(phase.y>1.5){
          ink.rgb=vec3(.905,.050,.110);
          ink.a*=.72*smoothstep(.30,.38,abs(clipX.x/clipX.y));
        }else if(phase.y>.5)ink.rgb=ink.rgb*1.24+vec3(.018,.013,.019);
        #if BLEND_MODE == 0
          gl_FragColor=vec4(mix(vec3(1.),ink.rgb,ink.a),1.);
        #else
          gl_FragColor=ink;
        #endif
        #include <colorspace_fragment>
      }`
  })]));
  for(let zone=0;zone<4;zone++){
    const batches=Object.fromEntries(Object.keys(materials).map(type=>[type,{positions:[],uvs:[],animation:[]}]));
    let count=0;
    placeDecals(stage,height,chapter,zone,(name,x,y,z,angle,width,options={})=>{
      const decal=tiles.get(name);
      let w=width??decal.metersWide,h=w*decal.h/decal.w;
      if(options.stretchHeight)h=options.stretchHeight;
      const {positions,uvs,animation}=batches[options.popup?'add':decal.blend];
      const [s,c]=[Math.sin(angle),Math.cos(angle)],detail=options.vertical?1:Math.ceil(Math.max(w,h)/4);
      for(let i=0;i<detail;i++)for(let j=0;j<detail;j++){
        for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
          const fu=(i+u)/detail,fv=(j+v)/detail;
          const dx=(fu-.5)*w,dv=(fv-.5)*h;
          const px=x+c*dx+(options.vertical?0:s*dv),pz=z+s*dx-(options.vertical?0:c*dv);
          positions.push(px,options.vertical?y+dv:height(px,pz,y)+.135,pz);
          uvs.push((decal.x+.5+fu*(decal.w-1))/layout.size,1-(decal.y+.5+(1-fv)*(decal.h-1))/layout.size);
          animation.push(Number(options.popup||name==='scanline-band'),options.popup?2:options.glow??0,options.strength??1);
        }
      }
      count++;
    });
    counts.push(count);
    for(const [order,[type,b]] of Object.entries(batches).entries()){
      if(!b.positions.length)continue;
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(b.positions,3));
      geometry.setAttribute('uv',new T.Float32BufferAttribute(b.uvs,2));
      geometry.setAttribute('animated',new T.Float32BufferAttribute(b.animation,3));
      const mesh=new T.Mesh(geometry,materials[type]);
      mesh.name=`raven-decal-${'ABCD'[zone]}-${type}`;
      mesh.renderOrder=3+order;
      group.add(mesh);
    }
  }
  function dispose(){
    group.removeFromParent();
    group.traverse(node=>node.geometry?.dispose());
    Object.values(materials).forEach(material=>material.dispose());
    atlas.dispose();
  }
  return {group,counts,dispose,atlas,tiles,atlasSize:layout.size};
}

