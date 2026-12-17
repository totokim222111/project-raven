import * as T from 'three';

export function dataSky(clock){
  const g=new T.CylinderGeometry(1740,1740,650,44,1,true).translate(0,300,320);
  const m=new T.ShaderMaterial({side:T.BackSide,uniforms:{clock},
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float clock;varying vec2 p;
      void main(){
        vec2 q=p*vec2(165.,19.);
        float grid=min(abs(fract(q.x+.5)-.5),abs(fract(q.y+.5)-.5));
        if(grid>.052||p.y<.10||p.y>.91)discard;
        float power=smoothstep(.10,.39,p.y)*(1.-smoothstep(.69,.91,p.y));
        power*=.63+.22*sin(p.x*24.+p.y*11.-clock*.5);
        gl_FragColor=vec4(mix(vec3(.066,.087,.115),vec3(.14,.25,.33),power),1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(g,m);mesh.name='raven-data-grid';return mesh;
}

export function orbitalElevator(){
  const geometry=new T.BoxGeometry(5.5,760,5.5).translate(-355,375,-835);
  const material=new T.ShaderMaterial({
    vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;
      void main(){
        float gate=.73+.24*cos(p.y*.026);
        vec3 c=mix(vec3(.19,.32,.40),vec3(.50,.73,.78),gate);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(geometry,material);mesh.name='raven-orbital-elevator';return mesh;
}

export function gantryFloodlights(lights,clock){
  const position=[],uv=[];
  for(const {x,z,top,bottom,radius=12,offset=-4} of lights){
    for(let i=0;i<10;i++){
      const rim=(j,y,v)=>{
        const a=j*Math.PI/5,r=v===0?radius:1.1;
        return [[x+Math.sin(a)*r,y,z+Math.cos(a)*r+(v===0?offset:0)],[j/10,v]];
      };
      const a=rim(i,bottom,0),b=rim(i+1,bottom,0),c=rim(i+1,top,1),d=rim(i,top,1);
      for(const [p,q] of [a,b,c,a,c,d]){position.push(...p);uv.push(...q);}
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const material=new T.ShaderMaterial({side:T.FrontSide,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,uniforms:{clock},vertexShader:`
      varying vec3 P;varying vec2 q;
      void main(){P=position;q=uv;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}
    `,fragmentShader:`
      uniform float clock;varying vec3 P;varying vec2 q;
      void main(){
        vec3 n=normalize(cross(dFdx(P),dFdy(P)));
        float edge=smoothstep(.0,.48,abs(dot(n,normalize(cameraPosition-P))));
        float rain=.76+.19*sin(P.y*3.4+P.z*.72+clock*8.)
          +.05*sin(P.x*17.+P.y*6.-clock*13.);
        float alpha=.25*edge*rain*smoothstep(0.,.24,q.y)*(1.-smoothstep(.91,1.,q.y));
        gl_FragColor=vec4(1.,.33,.048,alpha);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(geometry,material);mesh.name='raven-sodium-floodlight-cones';mesh.renderOrder=2;
  return mesh;
}

export function cloudSea(clock){
  const g=new T.BufferGeometry(),p=[],uv=[],idx=[];
  for(const [i,y] of [182,195].entries()){
    for(const [x,z] of [[-1050,-1000],[-1050,840],[1050,-1000],[1050,840]]){p.push(x,y,z);uv.push(x*.008+i*17,z*.008+i*7);}
    const b=i*4;idx.push(b,b+1,b+2,b+2,b+1,b+3);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
  const m=new T.ShaderMaterial({side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,uniforms:{clock},
    vertexShader:`varying vec2 p;varying vec3 world;void main(){p=uv;world=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform float clock;varying vec2 p;varying vec3 world;
      float hash(vec2 q){return fract(sin(dot(q,vec2(31.49,147.9)))*41225.36);}
      float noise(vec2 q){
        vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 q=p+vec2(clock*.018,-clock*.010);
        float n=noise(q*.88)*.57+noise(q*2.14)*.30+noise(q*4.37)*.13;
        vec3 v=cameraPosition-world;
        float rim=1.-smoothstep(630.,995.,max(abs(world.x),abs(world.z)));
        float open=(1.-smoothstep(510.,1250.,length(v)))*smoothstep(122.,255.,length(world.xz));
        float a=smoothstep(.34,.70,n)*rim*open*.50;
        if(a<.012)discard;
        vec3 c=mix(vec3(.24,.31,.45),vec3(.79,.66,.54),smoothstep(.3,.81,n)*smoothstep(186.,225.,cameraPosition.y));
        gl_FragColor=vec4(c,a);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(g,m);mesh.name='raven-advecting-cloud-sea';mesh.renderOrder=0;return mesh;
}

export function galleryCanvases(clock){
  const groups=[];
  const material=new T.ShaderMaterial({side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,
    uniforms:{clock,pastel:{value:new T.Color(0xc084fc)}},
    vertexShader:`
      varying vec2 p,clipY;varying vec3 world;
      void main(){
        p=uv;world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);clipY=gl_Position.yw;
      }
    `,fragmentShader:`
      uniform float clock;uniform vec3 pastel;varying vec2 p,clipY;varying vec3 world;
      float line(float d,float w){return 1.-smoothstep(w,w+.012,abs(d));}
      void main(){
        float border=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
        float frame=line(border-.019,.008)+.55*line(border-.054,.003);
        float scan=.66+.25*cos(p.y*153.-clock*6.)+.09*cos(p.y*330.);
        vec2 q=p-vec2(.50,.52);q.x*=2.55;
        float planet=1.-smoothstep(.274,.294,length(q));
        float crescent=planet*smoothstep(.22,.33,length(q-vec2(.11,.082)));
        float orbit=line(length(mat2(1.,.59,-.15,2.65)*q)-.50,.012);
        float ridge=step(p.y,.24+.11*sin(p.x*11.7)+.05*cos(p.x*28.));
        float star=step(.981,fract(sin(dot(floor(p*vec2(96.,38.)),vec2(25.8,62.7)))*3455.14));
        vec3 c=vec3(.06,.037,.10)+scan*vec3(.13,.082,.30);
        c+=crescent*vec3(.89,.49,.42)+orbit*vec3(.26,.56,.87)+star*.22;
        c=mix(c,vec3(.047,.046,.11),ridge*.72)+frame*vec3(.53,.40,.60);
        // At passage distance the picture disappears from both lenses before reaching the cockpit.
        float clear=smoothstep(3.8,10.,abs(cameraPosition.z-world.z));
        if(clear<.025)discard;
        float foil=step(.91,cos((p.y+.025*sin(p.x*8.)+.006*sin(clock*.8))*35.));
        foil*=smoothstep(.06,.12,border)*(1.-planet*.95);
        float middle=smoothstep(.40,.47,abs(clipY.x/clipY.y));
        gl_FragColor=vec4(mix(c,pastel,foil),mix(.29+min(.18,frame*.5+planet*.045),.46,foil)*clear*middle);
        #include <colorspace_fragment>
      }`});
  const g=new T.PlaneGeometry(39,14);
  for(const [i,z] of [382,53].entries()){
    const mesh=new T.Mesh(g,material);
    mesh.position.set(i%2?-43:43,52,z+.42);mesh.name='raven-illusion-canvas';mesh.renderOrder=3;
    groups.push(mesh);
  }
  return groups;
}

export function observatoryOrbit(){
  const positions=[],colors=[],indices=[],sides=72;
  const unit=new T.BoxGeometry(1,1,1),axis=new T.Vector3(0,1,0),delta=new T.Vector3();
  const pose=new T.Quaternion(),point=new T.Vector3(),mid=new T.Vector3(),ink=new T.Color();
  const rail=(i,y,r=550)=>new T.Vector3(Math.sin(i*Math.PI*2/sides)*r,y,Math.cos(i*Math.PI*2/sides)*r-775);
  function girder(a,b,width,depth,color){
    delta.subVectors(b,a);mid.copy(a).addScaledVector(delta,.5);
    const length=delta.length();
    pose.setFromUnitVectors(axis,delta.multiplyScalar(1/length));
    ink.setHex(color);
    const offset=positions.length/3,from=unit.attributes.position;
    for(let i=0;i<from.count;i++){
      point.fromBufferAttribute(from,i);
      point.set(point.x*width,point.y*length,point.z*depth).applyQuaternion(pose).add(mid);
      positions.push(...point);colors.push(...ink);
    }
    for(const i of unit.index.array)indices.push(offset+i);
  }
  for(let i=0;i<sides;i++){
    const lower=rail(i,190),upper=rail(i,234),next=rail(i+1,190),high=rail(i+1,234);
    const enamel=0x2563eb;
    girder(rail(i+.022,190),rail(i+.978,190),19.4,14.0,enamel);
    girder(rail(i+.022,234),rail(i+.978,234),16.3,13.6,enamel);
    girder(lower,upper,5.4,6.1,0x526381);
    girder(i%2?lower:upper,i%2?high:next,10.6,10.1,0x2b64e5);
    girder(rail(i+.06,182.6,542),rail(i+.94,182.6,542),2.2,2.1,0x3984ff);
    girder(rail(i+.06,229,542),rail(i+.94,229,542),1.8,2.1,0x3984ff);
    girder(rail(i,193,544),rail(i,231,544),3.1,3.0,enamel);
    // Open service catwalk above the main truss. The chords stay separated by
    // gaps and the alternating blue knee braces carry the light around the ring.
    const service=rail(i,264,548),nextService=rail(i+1,264,548);
    girder(rail(i+.041,264,548),rail(i+.959,264,548),8.4,7.5,enamel);
    girder(i%2?upper:service,i%2?nextService:high,7.0,6.5,enamel);
    girder(rail(i+.095,267.7,543.6),rail(i+.905,267.7,543.6),1.55,1.65,0x80b5ff);
    girder(rail(i,233,546),service,3.5,3.5,0x50658c);
    girder(rail(i-.04,262,543),rail(i+.09,262,543),3.65,2.6,0x90bfff);
    girder(rail(i+.092,157,546),rail(i+.908,157,546),13.6,6.4,enamel);
    girder(rail(i+.17,162,542),rail(i+.83,162,542),1.2,1.1,0x70aaff);
    girder(rail(i+.12,161,546),rail(i+.20,191,549),3.0,3.6,0x305cd9);
    if(i%3===1)girder(i%2?upper:lower,i%2?next:high,3.5,3.8,0x667697);
    const moduleAt=i+(i%2?.20:.12);
    girder(rail(moduleAt,190,549),rail(moduleAt,167,549),4,6,0x435578);
    girder(rail(moduleAt+.66,190,549),rail(moduleAt+.66,167,549),4,6,0x435578);
    girder(rail(moduleAt,174,551.5),rail(moduleAt+.66,174,551.5),19,6.4,enamel);
    girder(rail(moduleAt+.07,174,547.5),rail(moduleAt+.54,174,547.5),1.8,2.8,0x85b6ff);
    girder(rail(moduleAt+.12,167,547.5),rail(moduleAt+.59,167,547.5),1.3,2.8,0x435578);
    girder(rail(i-.022,186,541.5),rail(i+.1,186,541.5),4.8,3.5,0x77b2ff);
    girder(rail(i-.028,234,545.5),rail(i+.08,234,545.5),2.2,2.8,0xe0bd77);
  }
  unit.dispose();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  const material=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,fog:false});
  const mesh=new T.Mesh(geometry,material);mesh.visible=false;mesh.name='raven-observatory-orbit';return mesh;
}
