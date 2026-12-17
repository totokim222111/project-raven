import * as T from 'three';
import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';

// One immutable geometry set per tier. Animation uniforms belong to the bay, not the cache.
const kits=new Map();
const mobile=()=>/Android|Mobile|Quest|OculusBrowser/i.test(globalThis.navigator?.userAgent??'');
function load(compact){
  if(!kits.has(compact)){
    const texture=async name=>{
      const t=await new T.TextureLoader().loadAsync('./assets/flight/'+name+'.webp');
      t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=compact?1:4;return t;
    };
    const job=Promise.all([new GLTFLoader().loadAsync('./assets/flight/berth'+(compact?'-mobile':'')+'.glb'),
      texture('steel-mobile'),compact?null:texture('steel-normal')]).then(([doc,grain,normal])=>{
      const parts={};
      doc.scene.traverse(o=>{if(o.isMesh){parts[o.name]=o.geometry;o.material.dispose();}});
      for(const key of ['GALLERY','SHUTTER','APRON','WHARF'])if(!parts[key]?.attributes.color)throw Error('missing berth component '+key);
      return {parts,grain,normal};
    });
    kits.set(compact,job);job.catch(()=>kits.delete(compact));
  }
  return kits.get(compact);
}
export function fitBerth(stage,runway){
  const compact=mobile(),copy=new T.Group();copy.name='Berth 09';stage.add(copy);
  let loaded=false,disposed=false,steel,lamps,fenders;
  const inputs={gate:{value:0},lamp:{value:0},sun:{value:new T.Vector3(1,.74,.50)},
    direction:{value:new T.Vector3(.18,.22,-.9)},haze:{value:new T.Vector3(.5,.55,.6)}};
  const leaf=[],outdoor=[];
  // The working door positions and deck coordinate system are shared by both tiers.
  const ready=load(compact).then(({parts,grain,normal})=>{
    if(disposed)return;
    steel=new T.ShaderMaterial({vertexColors:true,toneMapped:false,
      uniforms:{...inputs,surface:{value:grain},relief:{value:normal}},
      defines:compact?{}:{RELIEF:1},
      vertexShader:`
        varying vec3 N,P,C;varying vec2 U;varying float glow;
        void main(){
          vec4 p=modelMatrix*vec4(position,1.);P=p.xyz;N=normalize(mat3(modelMatrix)*normal);
          C=color.rgb;U=uv;glow=step(75.,uv.x);gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`
        varying vec3 N,P,C;varying vec2 U;varying float glow;
        uniform sampler2D surface,relief;
        uniform float gate,lamp;uniform vec3 sun,direction,haze;
        void main(){
          vec3 eye=cameraPosition-P, v=normalize(eye), n=normalize(N);
          vec2 texel=U*vec2(2.95,3.45)+floor(U*vec2(4.,6.))*vec2(.19,.33);
          vec3 wear=texture2D(surface,texel).rgb;
          #ifdef RELIEF
          vec3 bump=texture2D(relief,texel).rgb*2.-1.;
          n=normalize(n+vec3(bump.xy,bump.y-bump.x)*.078);
          #endif
          float grit=dot(wear,vec3(.33)), rough=clamp(.30+.46*grit,.24,.82);
          vec3 pigment=C*vec3(.87,.80,.74)*(.66+.38*grit);
          // Faint machined joints and a diffuse contact band, all in world units.
          vec2 panel=U*vec2(4.,6.);
          vec2 edge=abs(fract(panel+.5)-.5)/max(fwidth(panel),vec2(.005));
          float cut=1.-smoothstep(.04,.93,min(edge.x,edge.y));
          float ao=.60+.40*smoothstep(.05,1.28,P.y);
          pigment*=1.-.33*cut;
          float outside=smoothstep(17.86,20.,-P.z);
          float open=mix(gate,1.,outside);
          vec3 L=normalize(direction);
          float key=max(0.,dot(n,L));
          float rim=pow(1.-max(0.,dot(v,n)),4.);
          float pool=exp(-.35*pow(abs(mod(P.z+10.61,2.42)-1.21),2.));
          vec3 reflectEye=reflect(-v,n);
          float glint=pow(max(0.,dot(reflectEye,L)),mix(86.,14.,rough));
          float seam=abs(abs(P.x)-3.18);
          float light=exp(-.41*seam*seam)*pool;
          float red=lamp*exp(-.12*abs(P.z+16.))*light;
          float sky=.5+.5*n.y;
          vec3 room=vec3(.25,.32,.36)*(.48+sky)+vec3(.71,.85,1.)*(light*.57+.10*pool);
          vec3 reflection=mix(vec3(.011,.018,.026),haze,.4*open)*(.3+rim);
          float strip=pow(max(0.,reflectEye.y),16.)*pool;
          vec3 rgb=pigment*mix(room,vec3(.24,.30,.39)+haze*sky*.53,outside);
          rgb+=sun*open*(pigment*(.23+key*.92)+(.11+rim*.29)*glint*(1.-rough));
          rgb+=reflection*(.24+grit*.42)+vec3(.34,.72,.83)*strip*(.29-.22*rough);
          rgb+=vec3(.57,.094,.023)*red*(pigment+.14);
          float workLight=exp(-4.*abs(abs(P.x)-2.75)-1.8*abs(P.y-4.35));
          rgb+=vec3(.27,.38,.48)*(workLight+.023*light);
          // Faceted upright edges, recessed corners and pools from the strip lights.
          float socket=abs(abs(P.x)-4.4)+max(0.,abs(P.z+6.55)-.60);
          float foot=1.-smoothstep(0.,.61,P.y);
          float stripe=exp(-8.*abs(abs(P.x)-3.93))*exp(-1.34*abs(P.z+6.55));
          rgb+=vec3(.10,.21,.28)*stripe*(.3+.7*sky);
          rgb*=mix(ao,1.,outside)*(1.-.62*foot*exp(-socket*.87));
          float rail=abs(abs(P.x)-1.73);
          float led=exp(-5.1*rail)*(.62+.38*cos(6.48*P.z+1.3));
          rgb+=vec3(.27,.108,.017)*led*foot;
          float edgeLight=exp(-abs(P.y-1.61)*6.)+exp(-abs(P.y-4.93)*5.);
          rgb+=vec3(.19,.089,.016)*edgeLight*exp(-socket*1.17);
          rgb+=vec3(.23,.29,.37)*pow(max(dot(n,normalize(vec3(.42,.73,.40))),0.),19.)*(.25+.42*rough);
          // The wall fenders and the apertures are keyed to world metres.
          // Anti-alias at the pixel footprint so joints disappear at distance.
          #ifdef RELIEF
          vec2 st=vec2(abs(N.x)>.55?P.z:P.x,P.y);
          vec2 fw=max(fwidth(st),vec2(.003));
          vec2 bay=vec2(4.8,2.6);
          vec2 uv=mod(st+bay*.5,bay)-bay*.5;
          float pier=step(45.,-P.z)*(1.-smoothstep(4.,7.,P.y))*(1.-abs(N.y));
          float joint=1.-smoothstep(.014,.047+fw.x,abs(uv.x));
          float gutter=1.-smoothstep(.02,.09+fw.y,abs(uv.y));
          float flange=1.-smoothstep(.045,.17+fw.x,abs(uv.x-.165));
          float bolt=1.-smoothstep(.031,.062+length(fw),length(abs(uv)-vec2(.22,.24)));
          float detail=1.-smoothstep(.04,.29,length(fw));
          float salt=1.-smoothstep(.07,.84,abs(P.y+2.4+wear.r*.42));
          float stains=exp(-3.2*abs(uv.x+.33))*(.12+.45*wear.b);
          vec3 basin=rgb*(1.-.34*gutter-.58*joint-.21*flange-.35*bolt-stains);
          basin+=vec3(.17,.16,.14)*flange*(.35+key)+vec3(.10,.15,.14)*salt;
          basin*=.49+.51*smoothstep(-4.,.83,P.y);
          rgb=mix(rgb,basin,pier*detail);
          vec2 stand=vec2(abs(P.x)-4.41,mod(P.z+7.76,2.42)-1.21);
          float grout=abs(max(abs(stand.x)-.52,abs(stand.y)-.56));
          float plinth=exp(-3.7*grout)*(1.-outside)*foot;
          rgb*=1.-plinth*.47;
          float cable=exp(-6.7*abs(abs(stand.x)-.48))*exp(-3.4*abs(stand.y));
          float flood=exp(-.87*abs(P.y-2.96)-4.7*abs(stand.y));
          rgb+=vec3(.14,.26,.31)*cable*flood*(.47+rim)*(1.-outside);
          float kick=exp(-3.5*abs(abs(P.x)-3.57)-1.56*abs(stand.y));
          rgb+=vec3(.12,.20,.23)*kick*foot*(.5+grit+glint)*(1.-outside);
          #endif
          rgb=mix(rgb,C*(1.27+.15*lamp),glow);
          rgb=mix(rgb,haze,1.-exp(-max(0.,length(eye)-12.)*.009*outside));
          gl_FragColor=vec4(rgb,1.);
          #include <colorspace_fragment>
        }`});
    const put=(name,parent=copy)=>{
      const node=new T.Mesh(parts[name],steel);node.name='berth-'+name;parent.add(node);return node;
    };
    put('GALLERY');
    for(const sign of [-1,1]){
      const node=put('SHUTTER');node.scale.x=sign;leaf.push(node);
    }
    for(const k of ['APRON','WHARF'])outdoor.push(put(k));
    // Round lens diffusion, a single draw across all of the approaches.
    const pos=[],radiance=[],radius=[];
    const lens=(x,y,z,c,r)=>{pos.push(x,y,z);radiance.push(...c);radius.push(r);};
    for(const s of [-1,1]){
      for(let j=0;j<3;j++)lens(s*3.79,2.84,-6.55-2.42*j,[.31,.73,.85],1.27);
      for(let j=0;j<4;j++)lens(s*2.68,4.32,-9.39-2.42*j,[.45,.86,1],.87);
      for(let j=0;j<7;j++)lens(s*4.78,.47,-18.18-2.065*j,[1,.49,.10],.54);
      for(let j=0;j<3;j++)lens(s*5.10,2.03,-19.58-4.7*j,[.53,.89,1],.67);
      lens(s*3.74,4.97,-16.87,[1,.06,.019],1.3);
    }
    // Rubber pile fenders on the water side of the two near caissons.
    // The offsets follow the bevels in WHARF. One batch and the existing
    // glare field, with the bronze collars at the working water line.
    if(!compact){
      const bank=[[-10.50,-57,-1],[17.50,-81,1]];
      const rows=[[-2.10,8.68,.47,0x192328],[2.28,.24,.51,0xb2783a],
        [1.82,.42,.5,0xc4b28c],[.84,.42,.5,0x91673c],[-2.06,.29,.5,0x485559]];
      fenders=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,12),
        new T.MeshStandardMaterial({color:0xe3e8e6,metalness:.28,roughness:.59}),bank.length*4*rows.length);
      let k=0;
      const mat=new T.Matrix4();
      for(const [wall,z,side] of bank)for(const offset of [-7.2,-2.4,2.4,7.2]){
        const x=wall-.28*side;
        for(const [h,length,r,color] of rows){
          fenders.setMatrixAt(k,mat.makeScale(r,length,r).setPosition(x,h,z+offset));
          fenders.setColorAt(k++,new T.Color(color));
        }
        lens(x-.43*side,2.22,z+offset,[1,.47,.14],1.7);
      }
      fenders.name='Berth 09 · impact piles';copy.add(fenders);outdoor.push(fenders);
    }
    const g=new T.BufferGeometry();
    for(const [k,data,size] of [['position',pos,3],['tint',radiance,3],['span',radius,1]])g.setAttribute(k,new T.Float32BufferAttribute(data,size));
    lamps=new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:inputs,toneMapped:false,vertexShader:`
      attribute vec3 tint;attribute float span;varying vec3 C;uniform float lamp;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);C=tint*(tint.g<.1?lamp:.54);
       gl_Position=projectionMatrix*p;gl_PointSize=clamp(span*620./max(.1,-p.z),2.,152.);}`,
      fragmentShader:`varying vec3 C;void main(){vec2 d=gl_PointCoord-.5;float r=length(d);
      gl_FragColor=vec4(C,(exp(-r*10.)+.31*exp(-abs(d.y)*85.-abs(d.x)*8.))*(1.-smoothstep(.38,.50,r)));}`}));
    copy.add(lamps);loaded=true;
  }).catch(e=>{if(!disposed)console.warn('Berth 09',e.message);});
  return {ready,update(p,active){
    const show=loaded&&!!active&&!active.pod;
    copy.visible=show;
    if(runway.berthLit)runway.berthLit.value=show?1:0;
    for(const d of runway.doors)d.visible=!show;
    if(!show)return;
    const palette=runway.sky.palette;
    if(palette){
      inputs.sun.value.copy(palette.sun);inputs.direction.value.copy(palette.sunDir);
      inputs.haze.value.copy(palette.haze);
    }
    inputs.gate.value=p.door??0;inputs.lamp.value=p.lamp??0;
    for(let i=0;i<2;i++)leaf[i].position.copy(runway.doors[i].position);
    runway.exterior.visible=false;
    for(const n of outdoor)n.visible=p.door>0;
    lamps.visible=!!p.seated||p.orbit!=null;
  },dispose(){
    if(fenders){fenders.geometry.dispose();fenders.material.dispose();fenders.dispose();}
    disposed=true;copy.removeFromParent();steel?.dispose();lamps?.geometry.dispose();lamps?.material.dispose();
  }};
}
