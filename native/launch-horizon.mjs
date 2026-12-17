import * as T from 'three';

// Episode numbers match the voyage log. Keep the archived sortie and pods
// independent of this list.
export function launchRegion(n){
  if([10,16,18,27].includes(n))return 'ice';
  if([4,6,9,13,14,15,17,21,22,25,26,29].includes(n))return 'array';
  if([7,8,11,19,23,24,28].includes(n))return 'fleet';
  return 'port';
}
export function launchHour(n){
  if([3,5,10,12,14,20,24,28].includes(n))return 'dusk';
  if([2,4,9,11,16,17,21,22,25,29].includes(n))return 'night';
  if([1,7,13,18,19,23,26,30].includes(n))return 'dawn';
  return 'day';
}

function scenery(region,number){
  const positions=[],tones=[],indices=[];
  let seed=number+887;
  const rnd=()=>{seed=Math.imul(1664525,seed)+1013904223>>>0;return seed/4294967296;};
  // Recessed coping and a tapered skirt share a single indexed hull.
  // in the departure corridor. The last attribute selects the depth layer.
  function hull(x,y,z,w,h,d,color,layer,cap=.72,yaw=0){
    const first=positions.length/3,c=Math.cos(yaw),s=Math.sin(yaw);
    const lip=Math.min(.12,h*.156,w*.06,d*.06),edge=lip/h,shrink=lip/Math.min(w,d);
    const profile=layer>.9?[[0,.84],[.28,1],[1,cap]]:
      [[0,.84-2*shrink],[edge,.84+edge*.57],[.28,1],[1-edge,cap+edge*(1-cap)/.72],[1,cap-1.55*shrink]];
    for(let j=0;j<profile.length;j++){
      const [level,k]=profile[j];
      for(const [a,b] of [[-.7,-1],[.7,-1],[1,-.68],[1,.68],[.7,1],[-.7,1],[-1,.68],[-1,-.68]]){
        const u=a*w*.5*k,v=b*d*.5*k;
        positions.push(x+c*u+s*v,y+h*level,z+c*v-s*u);
        tones.push(color,layer);
      }
      if(j+1<profile.length)for(let i=0;i<8;i++){
        const a=first+j*8+i,b=first+j*8+(i+1)%8;
        indices.push(a,b,a+8,b,b+8,a+8);
      }
    }
    const roof=first+(profile.length-1)*8;
    for(let k=1;k<=6;k++)indices.push(roof,roof+k,roof+1+k,first,first+k+1,first+k);
  }
  function bar(x,y,z,X,Y,Z,w,color,layer){
    const start=positions.length/3;
    const d=new T.Vector3(X-x,Y-y,Z-z).normalize();
    const u=new T.Vector3(0,Math.abs(d.y)>.92?0:1,Math.abs(d.y)>.92?1:0).cross(d).normalize().multiplyScalar(w*.5);
    const v=new T.Vector3().crossVectors(d,u);
    for(const [i,j,k] of [[x,y,z],[X,Y,Z]])for(const [a,b] of [[1,-1],[1,1],[-1,1],[-1,-1]]){
      positions.push(i+a*u.x+b*v.x,j+a*u.y+b*v.y,k+a*u.z+b*v.z);
      tones.push(color,layer);
    }
    for(let k=0;k<4;k++){
      const a=start+k,b=start+(k+1)%4;
      indices.push(a,b,a+4,b,b+4,a+4);
    }
  }
  const beacon=(x,y,z,g)=>bar(x,y,z,x,y+.24,z,.15,2,g);
  for(let i=-16;i<=16;i++){
    const x=i*3.4,z=-65+rnd()*5,y=3+rnd()**2*11;
    if(region==='ice'){
      for(let j=0;j<2;j++){
        const ridge=-75+12*j,h=6.1-j*4.95;
        for(let m=0;m<9;m++){
          const start=positions.length/3;
          const a=x+m*3.4/9,b=a+3.4/9;
          const height=t=>h+Math.sin(t*.132+j*1.8)*1.51+Math.cos(t*.32-j)*1.23+
            Math.sin(t*1.71+j)*.29+Math.cos(t*3.8)*.204+Math.sin(t*7.2)*.117+
            2.8*Math.abs(Math.sin(t*.32))*Math.min(1,Math.abs(t)/48)-3.8*Math.exp(-t*t/140);
          // The column function is continuous between strips. Ridges run down
          // the glacier into a broken toe with a separate sky-facing ledge.
          for(const u of [a,b])for(const f of [0,.27,.49,.72,.88,1]){
            const v=height(u),toe=Math.sin(u*.83+j)*1.63+Math.sin(3.6*u)*.46;
            const w=ridge+7*(1-f)**1.6+toe*.38+Math.sin(u*1.55+f*4.2)*.27+
              Math.sin(u*.33+f*6.2)*.87;
            positions.push(u,-12+(v+12)*f,w);
            tones.push((j?1.31:1.45)+.12*f+.063*(.5+.5*Math.cos(u)),j?.79:.95);
          }
          for(let k=start;k<start+5;k++)indices.push(k,k+1,k+6,k+1,k+7,k+6);
        }
      }
    }else{
      hull(x,-7,z,1.6+rnd()*2.5,y+2,3,.26,.95,.68);
      if(i%3===0){
        bar(x,y-6,z,x,y,z,.12,.21,.95);beacon(x,y,z,.95);
      }
    }
  }
  for(const side of [-1,1]){
    // Two near pylons fly past the end of the launch rail.
    for(let j=0;j<3;j++){
      const z=-37-j*22,x=side*(11+j*6),y=1.4+(.5+rnd())*3.3;
      hull(x,-11,z,3,y+11,5,.34,0,.45);
      hull(x,y-1,z,2.6,1.2,3,.66,0,.85);
      bar(x,y,z,x,y+2,z,.085,.44,0);beacon(x,y+2,z,0);
      for(let k=0;k<3;k++)bar(x-side*.95,y-k*.54,z+1.43,x+side*.78,y-k*.54,z+1.43,.091,k===0?3:.14,0);
      for(const s of [-1,1]){
        bar(x+s*1.47,-4,z+1.37,x+s*.61,y,z+1.37,.15,.62,0);
        bar(x+s*.91,-3.73,z+1.97,x+s*.51,y-1,z+1.97,.082,4,0);
      }
      for(let k=1;k<=5;k++){
        const h=y-1.81*k;
        hull(x,h,z,1.88+k*.17,.27,3.56+k*.19,.87,0,1);
        bar(x-.81,h+.03,z+1.87+k*.092,x+.61,h+.03,z+1.87+k*.092,.061,k%2===0?.82:3,0);
      }
      if(j<2)bar(x,y-2,z,x+side*3,y-3,z-22,.055,.47,0);
    }
    if(region==='port'){
      for(let i=0;i<3;i++){
        const x=side*(11+i*10),z=-52+i*5,y=8+rnd()*6,g=.68;
        hull(x,-10,z,4,10+y,5,.38,g,.48);
        for(const s of [-1,1]){
          bar(x+1.96*s,-6,z+2,x+s*.83,y,z+1,.31,.56,g);
          bar(x+s*1.04,-5,z+1.84,x+s*.44,y-1,z+1.33,.12,3,g);
        }
        hull(x,y-1.53,z,3.46,.43,4.25,.84,g,1);
        hull(x-side*1.17,y-.22,z+.28,3.8,.95,3.46,.78,g,.92);
        bar(x-side*2.48,y+.22,z+2.06,x+side*.14,y+.22,z+2.06,.13,3,g);
        for(let k=0;k<6;k++)bar(x-side*(k+.5),y+.99+.27*k,z,x-side*(k+1.5),y+.15+.27*k,z,.098,.51,g);
        bar(x+side*4,y,z,x-side*7,y+3,z,.55,.71,g);
        bar(x,y,z,x,y+5,z,.29,.36,g);
        bar(x,y+5,z,x-side*7,y+3,z,.071,.31,g);
        bar(x,y+5,z,x+side*4,y,z,.071,.31,g);
        for(const dx of [3.4,4.1])bar(x-side*dx,y+1.94,z,x-side*dx,3,z,.047,.17,g);
        hull(x-side*3.75,2.6,z,.9,.59,.87,3,g);
        beacon(x,y+5,z,g);
      }
    }
    if(region==='fleet'){
      for(let j=0;j<3;j++){
        const x=side*(8+8*j),z=-49+j*6,y=3+j*3+(side>0?0:4),g=.74;
        const turn=side*.46;
        hull(x,y,z,3,2.7,16,.29,g,.64,turn);
        hull(x,y+2.4,z,3.5,.47,16,.77,g,.8,turn);
        hull(x+side,y+2.64,z+1,1.44,1.82,3.3,.39,g,.72,turn);
        for(const k of [-1,1]){
          const xx=x+side*3.22+k*.61;
          bar(xx,y+1.3,z+6.7,xx+side*.31,y+1.3,z+7.55,.46,4,g);
        }
        beacon(x+side,y+4.4,z+1,g);
      }
    }
  }
  if(region==='array'){
    for(let j=0;j<3;j++){
      const z=-51+j*6,x=(j-1)*14,y=7+j*1.3,r=j===1?13:6,g=.74;
      for(let i=0;i<56;i++){
        const a=i*Math.PI/28,b=(i+1)*Math.PI/28;
        for(const k of [r,r-.73]){
          bar(x+k*Math.cos(a),y+k*Math.sin(a),z,x+k*Math.cos(b),y+k*Math.sin(b),z,.196,i%7===0?4:.32,g);
        }
        if(i%3===0)bar(x+(r-1)*Math.cos(a),y+(r-1)*Math.sin(a),z,x+r*Math.cos(a),y+r*Math.sin(a),z,.16,.54,g);
      }
    }
  }
  // The ocean is part of the same draw. Its lower edge follows the far
  // layer while the wave coordinates stay anchored in world space.
  const sea=positions.length/3;
  for(const [x,z] of [[-88,32],[88,32],[88,-79],[-88,-79]]){
    positions.push(x,-4.3,z);tones.push(-1,1);
  }
  indices.push(sea,sea+1,sea+2,sea+2,sea+3,sea);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('tone',new T.Float32BufferAttribute(tones,2));geo.setIndex(indices);
  return geo;
}

export function buildHorizon(group){
  const u={offset:{value:0},sun:{value:new T.Vector3()},tint:{value:new T.Vector3()},light:{value:new T.Vector3()},exposure:{value:1}};
  const mat=new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,toneMapped:false,
    vertexShader:`
      uniform float offset;
      attribute vec2 tone;varying vec2 paint;varying vec3 point,local;
      void main(){
        local=point=position;
        point.z+=offset*tone.y;
        paint=tone;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      varying vec2 paint;varying vec3 point,local;
      uniform vec3 tint,light,sun;
      uniform float exposure;
      float hash(vec2 v){vec3 a=fract(v.xyx*.1031);a+=dot(a,a.yzx+31.87);return fract((a.x+a.y)*a.z);}
      float ripple(vec2 v){
        vec2 i=floor(v),k=fract(v);k=k*k*(3.-2.*k);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),k.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),k.x),k.y);
      }
      void main(){
        if(paint.x<0.){
          vec2 pos=point.xz;
          vec3 ray=normalize(point-cameraPosition);
          float wave=.54*ripple(pos*vec2(.61,3.2))+.31*ripple(pos*vec2(2.,11.))+.15*ripple(pos*vec2(.12,1.));
          vec3 sea=mix(vec3(.018,.034,.062),tint*.75,smoothstep(.25,1.,1.+ray.y)*(.25+wave*.51));
          float stripe=pow(max(0.,dot(normalize(ray.xz),normalize(sun.xz))),44.);
          sea+=light*stripe*smoothstep(.37,.71,wave)*.95;
          float reef=smoothstep(17.,57.,length(point-cameraPosition));
          sea=mix(sea,tint+light*.07,reef*.91);
          gl_FragColor=vec4(sea*exposure,1.);return;
        }
        vec3 n=normalize(cross(dFdx(point),dFdy(point)));
        float depth=distance(point,cameraPosition);
        float facing=max(0.,dot(n,sun));
        float cold=step(1.28,paint.x);
        vec3 c=(vec3(.021,.031,.055)+tint*.14+light*facing*.55)*paint.x;
        if(cold>0.&&paint.x<1.8){
          vec2 rock=vec2(local.x+local.z*.52,local.y-local.x*.33);
          float facet=.56*ripple(rock*.94)+.26*ripple(rock*3.8)+.18*ripple(rock*12.);
          float sunlit=smoothstep(.08,.88,facet+n.x*.23);
          float snow=smoothstep(.30,.69,facet+n.y*.31+local.y*.08-.1);
          vec3 shale=vec3(.032,.058,.108)+.19*tint+.21*light*sunlit;
          vec3 ice=mix(vec3(.25,.34,.49),light,clamp(.78*sunlit+facing*.38,0.,1.));
          c=mix(shale,ice,snow);
          float mist=.29+.36*smoothstep(12.,74.,depth)+.53*(1.-smoothstep(-4.3,3.,point.y));
          c=mix(c,tint+light*.1,min(.93,mist));
          gl_FragColor=vec4(c*exposure,1.);return;
        }
        vec2 wall=vec2(local.x+.81*local.z,local.y);
        vec2 f=max(fwidth(wall),vec2(.002));
        vec2 cell=wall*vec2(.78,1.54);
        vec2 joint=abs(fract(cell+.5)-.5)/max(f*vec2(.78,1.54),vec2(.014));
        float seam=1.-smoothstep(.0,.95,min(joint.x,joint.y));
        float salt=ripple(wall*vec2(5.41,.69));
        float metal=1.-cold;
        float clear=1.-smoothstep(.14,.46,max(f.x,f.y));
        c*=.83+.34*salt+metal*(.17*hash(floor(cell))-.34*seam)*clear;
        c+=tint*(.04+.13*salt+metal*.093*seam*clear);
        c+=metal*light*(.024+.38*pow(max(0.,dot(reflect(normalize(point-cameraPosition),n),sun)),17.))*(.32+.68*salt);
        vec2 pane=abs(fract(wall*vec2(2.,2.6))-.5);
        vec2 room=1.-smoothstep(vec2(.30,.091)-f,vec2(.30,.091)+f,pane);
        c+=room.x*room.y*metal*vec3(.54,.30,.12)*.47*step(.73,paint.y)*clear;
        c+=cold*vec3(.09,.13,.17)*smoothstep(.16,.84,n.y)*(.42+salt);
        if(paint.x>1.8)c=paint.x>3.5?vec3(.36,.86,1.):paint.x>2.5?vec3(1.,.76,.38):vec3(1.,.18,.061);
        c=mix(c,tint,.63*smoothstep(12.,80.,depth)+.34*(1.-smoothstep(-6.,3.,point.y)));
        gl_FragColor=vec4(c*exposure,1.);
      }`});
  const mesh=new T.Mesh(new T.BufferGeometry(),mat);
  mesh.name='Departure · offshore approach';mesh.visible=false;mesh.frustumCulled=false;group.add(mesh);
  let id;
  return {
    set(stage,p){
      const n=stage?.voyageEpisode;
      if(n&&id!==n){mesh.geometry.dispose();mesh.geometry=scenery(launchRegion(n),n);}
      id=n;u.sun.value.copy(p.sunDir);u.light.value.copy(p.cloudLight);u.tint.value.copy(p.haze);
    },
    move(camera,open,exposure){mesh.visible=!!id&&open;u.offset.value=camera.z+6.55;u.exposure.value=exposure;},
    dispose(){mesh.geometry.dispose();mat.dispose();}
  };
}

