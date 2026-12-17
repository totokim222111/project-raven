import * as T from 'three';
import {Batch} from '../render/geometry.mjs';
import {airlight,marineLayer,nightHaze,nightHarbor} from '../render/airlight.mjs';
import {fieldLight,lightShader} from '../render/environment-light.mjs';
import {spillwayWater} from '../render/deck-relief.mjs';

const warm=0xe8a758,cyan=0x45e2fa,steel=0x52616e;
const fogUniforms={marineLayer,nightHaze,nightHarbor};

function cargoMesh(rows,look){
  const geometry=new T.BoxGeometry(2.6,2.9,12.2);
  const material=new T.ShaderMaterial({uniforms:{...fieldLight,...fogUniforms,fieldFog:{value:new T.Color(look.fog)}},
    vertexShader:`
      
      varying vec3 p,n,world,ink;
      void main(){
        p=position;n=normal;ink=instanceColor;
        world=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:airlight+lightShader+`
      uniform vec3 fieldFog;varying vec3 p,n,world,ink;
      float line(float x,float w){return 1.-smoothstep(w,w+.016,abs(x));}
      void main(){
        float u=abs(n.x)>.5?p.z:p.x;
        float pitch=u*2.72;
        float flute=mix(.69+.31*smoothstep(.1,.9,fract(pitch)),.85,smoothstep(.28,.73,fwidth(pitch)));
        float ended=abs(n.z), roof=abs(n.y);
        float edge=max(step(1.29,abs(p.y)),step(5.93,abs(p.z)));
        edge=max(edge,step(1.18,abs(p.x))*roof);
        float lock=ended*max(line(abs(p.x)-.69,.045),line(abs(p.x)-.29,.035));
        float grain=sin(p.z*9.+sin(p.x*11.+p.y*13.))*sin(world.z*7.4+world.y*3.5);
        float rust=smoothstep(.35,.95,grain)*smoothstep(.28,1.45,abs(p.y))*.20;
        vec3 paint=ink*(.88+.22*flute-.17*ended)+vec3(.12,.042,.012)*rust;
        paint=mix(paint,ink*.56+vec3(.019,.020,.021),edge);
        paint=mix(paint,vec3(.15,.14,.12),lock);
        float key=smoothstep(-.48,.74,dot(n,fieldSun));
        vec3 c=paint*(.64+.44*key)*mix(fieldShade,fieldKey,key)+paint*.21;
        c=mix(c,fieldFog,fogDepth(cameraPosition,world,.00104,16.)*.79);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.InstancedMesh(geometry,material,rows.length),m=new T.Matrix4(),c=new T.Color();
  rows.forEach((b,i)=>{
    mesh.setMatrixAt(i,m.makeTranslation(b.x,(b.bottom+b.h)/2,b.z));
    mesh.setColorAt(i,c.setHex(b.pigment));
  });
  mesh.name='raven-iso-containers';mesh.computeBoundingSphere();return mesh;
}

function racks(root,rows,look){
  const geometry=new T.BoxGeometry(1,1,1).translate(0,.5,0);
  const material=new T.ShaderMaterial({uniforms:{...fieldLight,...fogUniforms,fieldFog:{value:new T.Color(look.fog)}},
    vertexShader:`
      varying vec3 p,n,world;varying vec2 panel;
      void main(){
        p=position;n=normalize(mat3(instanceMatrix)*normal);panel=uv;
        world=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:airlight+lightShader+`
      uniform vec3 fieldFog;varying vec3 p,n,world;varying vec2 panel;
      void main(){
        float seed=sin(world.z*.21+world.x*.15);
        float row=fract(p.y*9.);
        float rail=max(step(.91,abs(panel.x*2.-1.)),step(.965,p.y));
        float slot=smoothstep(.10,.22,row)*(1.-smoothstep(.76,.87,row));
        float vent=.66+.33*smoothstep(.20,.76,fract(panel.x*37.));
        float console=step(.64,panel.x)*step(panel.x,.84)*smoothstep(.28,.37,row)*(1.-smoothstep(.46,.53,row));
        float lit=smoothstep(.24,.78,sin(floor(p.y*9.)*14.+floor(world.z*.08)));
        vec3 color=mix(vec3(.028,.037,.047),vec3(.10,.13,.15)*vent,slot);
        color=mix(color,vec3(.20,.115,.079)*(.83+.17*seed),rail);
        color*=.67+.40*smoothstep(-.4,.7,dot(n,fieldSun));
        color+=console*lit*mix(vec3(.034,.42,.52),vec3(.52,.19,.064),step(.66,seed));
        color=mix(color,fieldFog,fogDepth(cameraPosition,world,.0011,13.)*.76);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.InstancedMesh(geometry,material,rows.length),pose=new T.Object3D();
  rows.forEach(({x,y,z,w,h,d,side,i},j)=>{
    pose.rotation.set((i%3-1)*.055,(i%5-2)*.12,-side*(.075+i%4*.023));pose.position.set(x,y,z);
    pose.scale.set(w,h,d);pose.updateMatrix();mesh.setMatrixAt(j,pose.matrix);
  });
  mesh.name='raven-server-rack-walls';mesh.computeBoundingSphere();root.add(mesh);
}

function puddles(name,rows,light){
  const position=[],uv=[],ink=[],weight=[],indices=[],c=new T.Color();
  for(const [x,z,rx,rz,tint,y,power] of rows){
    c.setHex(tint);
    const i=position.length/3;
    for(const [u,v] of [[-1,-1],[-1,1],[1,-1],[1,1]]){
      position.push(x+u*rx,y,z+v*rz);uv.push(u,v);ink.push(c.r,c.g,c.b);weight.push(power);
    }
    indices.push(i,i+1,i+2,i+2,i+1,i+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('ink',new T.Float32BufferAttribute(ink,3));
  geometry.setAttribute('weight',new T.Float32BufferAttribute(weight,1));geometry.setIndex(indices);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:light?T.AdditiveBlending:T.MultiplyBlending,
    premultipliedAlpha:!light,toneMapped:false,uniforms:fogUniforms,
    vertexShader:`
      attribute vec3 ink;attribute float weight;varying vec2 q;varying vec3 tint,p;varying float k;
      void main(){q=uv;tint=ink;k=weight;p=position;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}
    `,
    fragmentShader:airlight+(light?`
      varying vec2 q;varying vec3 tint,p;varying float k;
      void main(){
        float f=1.-smoothstep(.05,1.,length(q));
        gl_FragColor=vec4(tint,k*f*f*(1.-fogDepth(cameraPosition,p,.0014,12.)));
        #include <colorspace_fragment>
      }`:`
      varying vec2 q;varying vec3 p;varying float k;
      void main(){
        float f=1.-smoothstep(.04,1.,length(q));
        gl_FragColor=vec4(vec3(1.-k*f*(1.-fogDepth(cameraPosition,p,.0017,4.))),1.);
      }`),
  });
  const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.renderOrder=light?2:1;return mesh;
}

function galleryCoffers(stage){
  const geometry=new T.BufferGeometry(),positions=[];
  for(const {id,x,z,w,d,bottom} of stage.blocks){
    if(!id.startsWith('gallery-canopy/'))continue;
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
      positions.push(x+u*w*.5,bottom-.065,z+v*d*.5);
    }
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const material=new T.ShaderMaterial({uniforms:{...fogUniforms,fogColor:{value:new T.Color(stage.ravenLook.fog)}},vertexShader:`
    varying vec3 P;
    void main(){P=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:airlight+`
      uniform vec3 fogColor;
      varying vec3 P;
      void main(){
        vec2 tile=P.xz/vec2(8.6,7.2),cell=floor(tile),p=abs(fract(tile)-.5);
        float edge=max(p.x,p.y),aa=max(.008,length(fwidth(tile))*.45);
        float recess=1.-smoothstep(.32-aa,.35+aa,edge);
        float molding=smoothstep(.345-aa,.361+aa,edge)*(1.-smoothstep(.385-aa,.404+aa,edge));
        float ridge=smoothstep(.439-aa,.455+aa,edge)*(1.-smoothstep(.46-aa,.48+aa,edge));
        float leaf=1.-smoothstep(.078-aa,.12+aa,length(p));
        float diagonal=1.-smoothstep(.014,.04+aa,abs(p.x-p.y));
        float petals=diagonal*(1.-smoothstep(.16,.29,length(p)))*smoothstep(.093,.13,length(p));
        float light=.55+.45*cos(cell.x*1.9+cell.y*1.27);
        float face=1.-smoothstep(.08,.40,length(p));
        float veining=.6+.4*sin(dot(P.xz,vec2(1.34,.57))+2.1*sin(P.z*.56));
        vec3 color=mix(vec3(.070,.046,.081),vec3(.064,.025,.108)*(.70+.94*face+.33*veining),recess);
        color*=.87+.27*light;
        color=mix(color,vec3(.42,.24,.069)*(.7+.46*light),molding*.88+ridge*.31);
        color+=vec3(.30,.13,.43)*(leaf*.76+petals*.22);
        float haze=fogDepth(cameraPosition,P,.0012,12.);
        gl_FragColor=vec4(mix(color,fogColor,.78*haze),1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(geometry,material);mesh.name='raven-gallery-coffers';return mesh;
}

export function fieldDetails(root,stage,clock,panorama){
  const chapter=stage.episode,props=new Batch('structure'),shadow=[],spots=[],beacons=[];
  const floor=(x,z)=>stage.groundHeight?.(x,z)??0;
  const foot=(x,y,z,rx,rz,k=.5)=>shadow.push([x,z,rx,rz,0,y+.10,k]);
  const spot=(x,y,z,tint,r=12,k=.48)=>spots.push([x,z,r,r,tint,y+.13,k]);
  const part=(shape,x,y,z,w,h,d,color,glow=0)=>props.part(shape,x,y,z,w,h,d,color,0,0,0,glow);
  const lamp=(x,y,z,tint,r=12,power=.48)=>{
    part('box',x,y+2.3,z,.3,4.6,.35,steel);
    part('plate',x,y+4.66,z,1.8,.41,.71,0x303842);
    part('box',x,y+4.49,z+.12,1.4,.19,.55,tint,.94);
    spot(x,y,z,tint,r,power);beacons.push([x,y+4.6,z,tint]);
  };
  const cargo=(x,y,z,index,tint)=>{
    part('plate',x,y+.23,z,6.3,.44,4.8,0x554741);
    for(let i=0;i<3;i++)part('box',x+(i-1)*1.7,y+.95+(i===1?.32:0),z,1.49,1.48+i%2*.61,3.76,[0x4b555b,0x66564b,0x35474e][(i+index)%3]);
    part('box',x,y+1.42,z+1.91,4.8,.23,.12,tint,.48);
    foot(x,y,z,5,4);
  };
  if(chapter===1){
    racks(root,stage.serverRacks,stage.ravenLook);
    for(const b of stage.blocks.filter(b=>b.id==='sluice-card-landing'||b.id?.startsWith('drydock-cover-'))){
      part('plate',b.x,(b.h+b.bottom)/2,b.z,b.w,b.h-b.bottom,b.d,b.pigment);
      part('box',b.x,b.h-.16,b.z+b.d/2+.025,b.w*.72,.13,.10,cyan,.88);
    }
    for(const {id,module,position:[x,y,z],yaw,scale} of stage.buildingKit){
      if(module==='dock-gate-frame'||module==='dock-barrier-slab')continue;
      const depth=(module==='dock-warehouse'?14:9.5)*scale[2];
      const px=x+Math.sin(yaw)*(depth+2),pz=z+Math.cos(yaw)*(depth+2);
      const tint=module==='dock-tower'?0xff5a36:0x38bdf8;
      if(id.endsWith('/back')||id.startsWith('outer-gate/'))foot(x,y,z,18,14,.57);
      if(!id.endsWith('/back')||z>850)spot(px,floor(px,pz),pz,tint,10,.49);
    }
    if(stage.deckCut)spillwayWater(root,stage.deckCut,panorama,clock);
    for(const [i,[x,y,z,color]] of [[-20,0,1084,cyan],[23,0,1032,cyan],[-28,0,996,cyan],[-30,0,462,cyan],
      [-85,-19.6,365,cyan],[-80,-19.6,342,cyan],[31,0,242,warm],[-27,0,192,0xff6540],
      [-9,0,-281,0xff3a20],[16,0,-277,0xff5344],[6,0,-258,0xff783f]].entries()){
      if(i===4){
        part('round',x,y+5.8,z,.75,11.6,.75,0x355e69);
        part('round',x,y+11.6,z,2.1,.78,2.1,color,1);
        beacons.push([x,y+12.3,z,0x9af7fc]);spot(x,y,z,color,14,.74);
      }else lamp(x,y,z,color);
    }
    for(const [i,[x,z]] of [[-20,431],[-19,366],[-23,324],[-102,340],[-91,292],
      [29,241],[24,192],[24,146],[-22,86],[35,81],[-29,63],[18,44],[21,-15],[-27,-51],
      [31,-98],[-25,-128],[29,-161],[-28,-195],[35,-220],[-30,-244],
      [17,-132],[-21,-154],[16,-178],[-17,-204],[28,-274],[-30,-281]].entries()){
      cargo(x,floor(x,z),z,i,i<5?cyan:0xff6848);
      if(i%2===0)lamp(x+3,floor(x,z),z-5,i<5?cyan:0xff6848);
    }
    for(const [x,y,z] of [[-27,5.1,229],[-40,13.1,211],[-54,21.1,193],[-45,22,166],[-65,31,154]]){
      part('box',x,y,z,2.0,.56,.80,0xff7352,.98);
      beacons.push([x,y,z,0xff6246]);
      if(y<7)spot(x,0,z,0xff5840,13,.64);
    }
    for(const [x,z] of [[-13,689],[18,670],[-22,638]]){
      lamp(x,0,z,0x38bdf8,11,.72);
    }
    for(const [x,z,color] of [[-16,132,0xff5a36],[27,118,0x38bdf8],[-21,104,0xff5a36]]){
      lamp(x,0,z,color,13,.81);
    }
  }
  if(chapter===2){
    if(stage.cargo?.length)root.add(cargoMesh(stage.cargo,stage.ravenLook));
    for(const [start,end,x,base] of [[1978,1500,57,.18],[793,609,27,.18],[575,195,33,.18],[149,-105,134,null]]){
      for(let z=start,i=0;z>=end;z-=40,i++){
        const y=base??floor(x,z);
        for(const side of [-1,1]){
          const xx=side*(x+(i%3-1)*2),zz=z+side*5;
          cargo(xx-side*3,y,zz,i,warm);
          part('round',xx+side*3,y+.52,zz+5,1.54,1.04,1.54,0x303741);
          part('round',xx+side*3,y+1.14,zz+5,1.96,.24,1.96,0x886136);
          if(i%3===0)lamp(xx-side*4,y,zz-7,warm);
        }
      }
    }
    for(const [i,[x,z]] of [[-18,1499],[23,1480]].entries()){
      cargo(x,.18,z,i,warm);lamp(x,.18,z-5,warm);
    }
    for(const [i,z] of [1970,1910,1710,1650,116,61,9,-44,-90].entries()){
      for(const side of [-1,1]){
        const x=side*(i<4?30:35),y=i<4?.18:floor(x,z);
        cargo(x,y,z+side*5,i,i<4?warm:cyan);
        if(i%2===0)lamp(x,y,z+side*5-6,i<4?warm:cyan);
      }
    }
    for(const [i,[x,y,z]] of [[69,15,777],[93,15,793],[117,15,751],[83,15,722],[48,.18,749],[69,0,664],[54,0,624],[34,.18,582],[9,.18,525]].entries()){
      cargo(x,y,z,i,cyan);lamp(x,y,z-5,i%2?warm:cyan);
    }
    for(let z=713,i=0;z>535;z-=29,i++){
      for(const side of [-1,1])cargo(side*(18+i%2*6),.18,z+side*4,i,warm);
    }
    for(const x of [81,101]){
      part('box',x,21.4,754,.38,.36,25,0xffcc8b,.87);
      spot(x,15,754,0xffb16e,13,.58);
    }
    spot(96,15,778,0xf59e0b,11,.82);
    spot(108,15,774,0xf59e0b,9,.85);
    for(const [x,z] of [[-36,81],[-53,65],[-21,47]])spot(x,floor(x,z),z,0x22d3ee,12,.80);
    for(const [x,z,rx,rz,c,y] of stage.setting.lightPools)spots.push([x,z,rx,rz,c,(y??floor(x,z))+.22,.91]);
  }
  if(chapter===3){
    for(const [i,[x,y,z]] of [[-19,3,530],[17,6,499],[-19,10,455],[18,17,379],[-19,27,259],
      [-31,141,-144],[-12,159,-108],[-48,160,-75],[-77,160,-48],[44,160,-43],[-53,160,46],[51,160,37],
      [-57,220,33],[-33,220,58],[32,220,66],[58,220,43],[-28,220,-43],[19,220,-29],[43,220,-21]].entries()){
      cargo(x,y,z,i,i>11?0x82b4c8:0xfb923c);lamp(x,y,z-6,i>11?0x8aabba:0xf46a91);
    }
    for(const {height,radius} of stage.disks)for(let i=0;i<16;i++){
      const a=i*Math.PI/8,x=Math.sin(a),z=Math.cos(a),y=height-4.66;
      props.link([x*16,y-.34,z*16],[x*(radius-1),y+.25,z*(radius-1)],1.36,0x425263);
      if(i%2===0)props.link([x*49,y-.68,z*49],[x*(radius-9),y-.24,z*(radius-9)],.31,0xe5a272,.31,1);
    }
    for(const [x,y,z] of [[-17,15.4,393],[19,15.82,388],[-18,30.84,219],[19,32.27,203],[-53,160,16],[28,160,12]])
      spot(x,y,z,0xf43f5e,12,.45);
    spot(0,160,0,0xf43f5e,15,.8);
    for(const z of [199,147])for(const side of [-1,1])cargo(side*17,(566-z)*40/450,z,side+1,0xfb923c);
    for(const r of stage.ramps.slice(2,20).filter((_,i)=>i%3===1)){
      const x=(r.a.x+r.b.x)/2+r.dz*9,z=(r.a.z+r.b.z)/2-r.dx*9;
      cargo(x,(r.a.height+r.b.height)/2,z,1,0xf43f5e);
    }
  }
  if(chapter===4){
    root.add(galleryCoffers(stage));
    for(const [i,[x,y,z]] of [[-24,3,927],[20,6,880],[-23,10,820],[-28,30,432],[33,30,390],
      [-27,30,18],[-22,48,-221],[56,48,-291],[-44,48,-380],[-35,68,-646],[40,68,-670],
      [-49,68,-710],[29,68,-745],[-48,68,-823],[51,68,-832]].entries()){
      cargo(x,y,z,i,0xbba4d2);lamp(x,y,z-8,i>8?0x8ca9df:0xc39cdb);
    }
    for(const [start,end,y,x] of [[409,-17,30,28],[-167,-443,48,32],[-469,-542,53,31],[-591,-899,68,29]]){
      for(let z=start,i=0;z>end;z-=55,i++){
        for(const side of [-1,1])cargo(side*x,y,z+side*5,i,0xbba4d2);
      }
    }
    for(const [x,y,z] of [[-19,30,-2],[23,30,-12],[-17,33,-53],[23,36,-82],
      [-27,40,-105],[28,45,-129]]){
      cargo(x,y,z,1,0xc28ad6);lamp(x,y,z-5,0xffc98a);
    }
    for(const [x,z] of [[-19,827],[21,804],[-20,772],[22,744]]){
      const y=(975-z)/16;
      lamp(x,y,z,0xfde047,11,.73);
      part('box',x,y+4.6,z,2.4,.28,.95,0xfde047,1);
    }
    for(const {id,module,position:[x,y,z]} of stage.buildingKit){
      if(module==='marble-arcade'){
        const base=y+.10;
        foot(x,base,z,3.9,9.5,.47);
        if(id.endsWith('/0'))spot(x-Math.sign(x)*4,base,z,0xffc370,8.5,.44);
      }
      if(id.startsWith('dome-wall/')){
        foot(x,y,z,11,9,.56);
        spot(x-Math.sign(x)*6,y,z,0xc084fc,9,.44);
      }
      if(id.startsWith('scope-column/'))foot(x,y,z,3.7,3.7,.61);
    }
    for(const [x,z] of [[-70,-768],[65,-796]])foot(x,68,z,14,13,.71);
    for(const [x,z] of [[-28,-708],[33,-746],[-42,-804],[36,-847]])
      spot(x,68,z,0x2563eb,9,.70);
    for(const [x,y,z] of [[-17,35,332],[22,36,351],[4,36,322]])beacons.push([x,y,z,0xeaaff5]);
  }
  if(chapter===3){
    for(const [x,y,z] of [[-56,154,-95],[-71,159,-79],[-91,160,-54]]){
      lamp(x,y,z,0xf76b92);
    }
  }
  const structures=(stage.structures??[]).filter(stage.sceneryFilter??(()=>true));
  const footprints=[...new Set([...structures,...stage.blocks,...stage.venues?.flatMap(v=>v.blocks)??[]])];
  for(const b of footprints){
    if(b.kind==='landing'||b.h-(b.bottom??0)<1.6||b.w<1||b.d<1||b.kind==='container'&&b.bottom>0)continue;
    const y=b.id?.startsWith('marble/')?b.bottom+1:(b.bottom??floor(b.x,b.z));
    foot(b.x,y,b.z,b.w*.68+1.2,b.d*.65+1.2,b.kind==='container'?.54:.45);
  }
  const luminous=new Set();
  for(const venue of stage.venues??[])for(const p of venue.lightPools===false?[]:venue.parts){
    if(p[0]==='beam'||!(p[11]>.4))continue;
    const [,x,y,z,,,,ink]=p;
    const key=Math.round(x/13)+','+Math.round(z/13)+','+Math.round(y/15);
    if(luminous.has(key))continue;
    luminous.add(key);
    const base=stage.disks?.filter(d=>d.height<=y+.2&&Math.hypot(d.x-x,d.z-z)<d.radius).at(-1)?.height??floor(x,z);
    spot(x,base,z,ink,8,.30);
  }
  const mesh=props.mesh(root);mesh.name='raven-field-fittings';
  root.add(puddles('raven-structure-contact',shadow,false),puddles('raven-light-pools',spots,true));
  return {beacons,spots};
}
