import * as T from 'three';
import {cockpitLayout,physicalSlots,visorDepth,visorWidth} from '../ui/visor-layout.mjs';
import {glyphSize} from '../ui/target-sight.mjs';
import {cockpitWeaponArcs,cooldownFraction} from '../ui/cockpit-glass.mjs';

// Each eye still focuses on the virtual text at 18 m. Project its rays onto the
// physical pane for depth so the cockpit frame can mask the light as the pilot leans.
const paneDepth=1.17;
const projectorVertex=/* glsl */`
  uniform vec4 pane;
  varying vec2 st;
  void main(){
    st=uv;
    #ifdef FLAT
      gl_Position=vec4(2.*uv-1.,0.,1.);
    #else
      // modelViewMatrix already contains the double-precision scene-to-eye
      // subtraction from Three. Reconstructing a near-pane world position at
      // kilometre coordinates would quantise both eyes' tiny tracking motion.
      vec3 ray=(modelViewMatrix*vec4(position,1.)).xyz;
      float span=dot(ray,mat3(viewMatrix)*pane.xyz);
      float reach=pane.w-dot(cameraPosition,pane.xyz);
      if(span>=-.0001||reach>=0.)gl_Position=vec4(0.,0.,2.,1.);
      else gl_Position=projectionMatrix*vec4(ray*(reach/span),1.);
    #endif
  }`;

const sampleLight=/* glsl */`
  uniform sampler2D marks;
  uniform vec2 texel,ghost;
  uniform float scatter;
  uniform bool economy;
  uniform vec4 friendlyRadio,hostileRadio;
  #ifdef FLAT
    uniform vec4 contactWindow;
    uniform sampler2D contactMark;
  #endif
  #ifdef COOLDOWNS
    uniform vec2 arcAngles[4],arcField;
    uniform vec4 remaining,spent;
    uniform float arcRadius;
    vec4 cooldownInk(vec2 uv){
      vec2 p=(uv-.5)*vec2(arcField.x,-arcField.y);
      float radius=length(p),pixel=clamp(fwidth(radius)*.55,.45,2.);
      float offset=abs(radius-arcRadius);
      if(offset>4.7)return vec4(0.);
      int slot=(p.y<0.?2:0)+(p.x<0.?1:0);
      float load=remaining[slot];
      if(load<=.001)return vec4(0.);
      vec2 span=arcAngles[slot];
      float t=(atan(p.y,p.x)-span.x)/(span.y-span.x);
      float boundary=1.-load;
      float edge=.012;
      float sweep=smoothstep(boundary-edge,boundary+edge,t)*(1.-smoothstep(1.-edge,1.+edge,t));
      float width=mix(1.35,.95,spent[slot]);
      float core=1.-smoothstep(width-pixel,width+pixel,offset);
      float glow=(1.-smoothstep(.9,4.7,offset))*.17*scatter*smoothstep(.002,.05,load);
      float tick=load<.99&&spent[slot]<.5
          ? (1.-smoothstep(.004,.012,abs(t-boundary)))*(1.-smoothstep(3.2,4.1,offset))*smoothstep(.003,.04,load)
          : 0.;
      float opacity=max((core+glow)*sweep*mix(.93,.63,spent[slot]),tick*.91);
      return vec4(mix(vec3(1.,.34,.285),vec3(1.,.68,.57),tick)*opacity,opacity);
    }
  #endif
  varying vec2 st;
  vec4 marksAt(vec2 uv){
    vec4 s=texture2D(marks,uv);
    #ifdef FLAT
      if(all(greaterThanEqual(uv,contactWindow.xy))&&all(lessThanEqual(uv,contactWindow.zw))){
        vec4 target=texture2D(contactMark,(uv-contactWindow.xy)/(contactWindow.zw-contactWindow.xy));
        // Apply the moving contact behind the stationary glass, including its two full-colour radio channels.
        float visible=target.a*(1.-s.a),alpha=s.a+visible;
        s=vec4((s.rgb*s.a+target.rgb*visible)/max(alpha,.0001),alpha);
      }
    #endif
    return s;
  }
  vec3 lightAt(vec2 uv){
    vec4 s=marksAt(uv);
    return linearToOutputTexel(vec4(s.rgb,1.)).rgb*s.a;
  }
  bool radioWindow(vec4 bounds){
    return all(greaterThanEqual(st,bounds.xy))&&all(lessThanEqual(st,bounds.zw));
  }
  void main(){
    if(radioWindow(friendlyRadio)||radioWindow(hostileRadio)){
      vec4 s=texture2D(marks,st);
      vec3 pigment=linearToOutputTexel(vec4(s.rgb,1.)).rgb;
      if(s.a<.001)discard;
      gl_FragColor=vec4(pigment*s.a,s.a);
      return;
    }
    vec4 s=marksAt(st);
    vec3 pigment=linearToOutputTexel(vec4(s.rgb,1.)).rgb;
    vec4 restoring=vec4(0.);
    #ifdef COOLDOWNS
      restoring=cooldownInk(st);
    #endif
    float alpha=s.a+restoring.a*(1.-s.a);
    #ifndef FLAT
      // Trilinear atlas filtering integrates the actual per-eye pixel footprint.
      // A single source sample gives both eyes the same ink without offset ghosts.
      if(alpha<.001)discard;
      float brightness=max(pigment.r,max(pigment.g,pigment.b));
      float opacity=s.a*mix(.88,.48,smoothstep(.15,.74,brightness));
      vec3 radiance=pigment*s.a*(.86+.1*scatter);
      gl_FragColor=vec4(radiance*(1.-restoring.a*.84)+restoring.rgb*.91,mix(opacity,.67,restoring.a));
      return;
    #endif
    if(economy&&alpha<.003)discard;
    vec3 fringe=lightAt(st+texel*vec2(1.5,.55))+lightAt(st-texel*vec2(1.5,.55))+
                lightAt(st+texel*vec2(-.55,1.45))+lightAt(st-texel*vec2(-.55,1.45));
    vec3 second=lightAt(st+texel*ghost);
    if(alpha+dot(fringe+second,vec3(.333))<.003)discard;
    float core=max(pigment.r,max(pigment.g,pigment.b));
    // Dark lettering edges give daylight contrast. The coloured core adds to the scene beneath the glass.
    float extinction=s.a*mix(.69,.37,smoothstep(.14,.73,core));
    vec3 emission=pigment*s.a*.78+scatter*(fringe*.043+second*.021);
    emission=emission*(1.-restoring.a*.84)+restoring.rgb*.86;
    extinction=mix(extinction,.62,restoring.a);
    gl_FragColor=vec4(emission,extinction);
  }`;

function material(uniforms,{flat=false,cooldowns=false}={}){
  const defines={};
  if(flat)defines.FLAT=1;
  if(cooldowns)defines.COOLDOWNS=1;
  return new T.ShaderMaterial({uniforms,defines,transparent:true,depthTest:!flat,depthWrite:false,toneMapped:false,
    blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
    vertexShader:projectorVertex,fragmentShader:sampleLight});
}

// Intersect the forward optical field with both actual headset frusta.
// Eye transforms here are relative to the neutral cyclopean basis, independent of head tracking.
export function binocularWidth(optics){
  const q=new T.Quaternion(),p=new T.Vector3();
  function fits(w){
    for(const [fx,fy,cx,cy,ex,ey,ez,qx,qy,qz,qw] of optics){
      if(!Number.isFinite(fx))continue;
      q.set(qx,qy,qz,qw).invert();
      for(const sx of [-.5,.5])for(const sy of [-.3125,.3125]){
        p.set(sx*w-ex,sy*w-ey,-visorDepth-ez).applyQuaternion(q);
        if(p.z>=0||Math.abs(fx*p.x/-p.z-cx)>.91||Math.abs(fy*p.y/-p.z-cy)>.87)return false;
      }
    }
    return true;
  }
  if(fits(visorWidth))return visorWidth;
  let lo=0,hi=visorWidth;
  for(let i=0;i<12;i++){const mid=(lo+hi)*.5;if(fits(mid))lo=mid;else hi=mid;}
  return lo;
}

export class OpticalCombiner{
  constructor(canvas){
    this.canvas=canvas;
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=false;map.minFilter=T.LinearFilter;
    this.uniforms={marks:{value:map},economy:{value:false},texel:{value:new T.Vector2(1/canvas.width,1/canvas.height)},
      scatter:{value:1},ghost:{value:new T.Vector2(1.7,-.8)},
      friendlyRadio:{value:new T.Vector4(1,1,0,0)},hostileRadio:{value:new T.Vector4(1,1,0,0)},
      pane:{value:new T.Vector4()},remaining:{value:new T.Vector4()},spent:{value:new T.Vector4()},
      arcField:{value:new T.Vector2(800,500)},arcRadius:{value:cockpitLayout.boreRadius},arcAngles:{value:cockpitWeaponArcs.map(({from,to})=>new T.Vector2(from,to).multiplyScalar(Math.PI/180))}};
    this.normal=new T.Vector3();
    const geometry=new T.PlaneGeometry(1,.625);
    this.windshield=new T.Mesh(geometry,material(this.uniforms,{cooldowns:true}));this.windshield.name='helmet-sight';
    this.windshield.frustumCulled=false;this.windshield.renderOrder=18;this.windshield.visible=false;
    this.scene=new T.Scene();this.camera=new T.Camera();
    this.flat=new T.Mesh(geometry,material({...this.uniforms,contactMark:{value:map},
      contactWindow:{value:new T.Vector4(1,1,0,0)}},{flat:true,cooldowns:true}));this.flat.frustumCulled=false;this.scene.add(this.flat);
    this.neutralWidth=visorWidth;this.screenOn=false;
    // The source remains a device-resolution raster and accessible layout anchor.
    // A single optical composite renders it into the game frame and each XR eye.
    canvas.style.opacity='0';
  }
  inscription(map){
    return material({...this.uniforms,marks:{value:map},texel:{value:new T.Vector2(1/map.image.width,1/map.image.height)},
      friendlyRadio:{value:new T.Vector4(1,1,0,0)},hostileRadio:{value:new T.Vector4(1,1,0,0)}});
  }
  track(point,texture,box){
    const u=this.flat.material.uniforms;
    if(!point?.visible){u.contactWindow.value.set(1,1,0,0);return;}
    const x=point.x*.01,y=1-point.y*.01,half=glyphSize*box.sightScale*.5;
    u.contactWindow.value.set(x-half/box.width,y-half/box.height,x+half/box.width,y+half/box.height);
    u.contactMark.value=texture;
  }
  cool(run,order=physicalSlots){
    const {remaining,spent}=this.uniforms;
    if(run.arrival){remaining.value.set(0,0,0,0);spent.value.set(0,0,0,0);return;}
    for(let q=0;q<4;q++){
      const slot=order[q];
      remaining.value.setComponent(q,cooldownFraction(run,slot));
      spent.value.setComponent(q,run.mounts[slot].mode==='empty'?1:0);
    }
  }
  expose(optics,reduced,xr,yaw){
    const u=this.uniforms,light=optics.strength;
    u.scatter.value=(reduced?.52:light==='soft'?.70:light==='bold'?1.13:.91)*(xr?.88:1);
    u.ghost.value.set(1.75+.75*Math.sin(yaw),-.86);
  }
  upload(glass=this.glass){
    if(glass){
      this.glass=glass;
      const box=glass.layout;
      this.uniforms.arcField.value.set(box.width/box.sightScale,box.height/box.sightScale);
      this.uniforms.arcRadius.value=box.boreRadius;
      for(const [channel,uniform] of [['ally',this.uniforms.friendlyRadio],['enemy',this.uniforms.hostileRadio]]){
        if(!glass.channels[channel].packet){uniform.value.set(1,1,0,0);continue;}
        const [x,y,w,h]=glass.radios[channel];
        uniform.value.set((x-box.x)/box.width,1-(y+h-box.y)/box.height,(x+w-box.x)/box.width,1-(y-box.y)/box.height);
      }
    }
    const {width,height}=this.canvas,map=this.uniforms.marks.value;
    const stereo=glass?.layout===cockpitLayout;
    if(width!==this.width||height!==this.height||map.generateMipmaps!==stereo){
      map.dispose();map.generateMipmaps=stereo;map.minFilter=stereo?T.LinearMipmapLinearFilter:T.LinearFilter;
      this.uniforms.texel.value.set(1/width,1/height);
      this.width=width;this.height=height;
    }
    map.needsUpdate=true;
  }
  seat(cabin,aperture){
    if(this.lastSpan!==aperture.span){
      this.lastSpan=aperture.span;this.neutralWidth=binocularWidth(aperture.optics);
    }
    const sight=this.windshield;
    // The apparent display is collimated down the chassis axis. Looking sideways reveals the actual cabin.
    cabin.getWorldQuaternion(sight.quaternion);cabin.getWorldPosition(sight.position);sight.translateZ(-visorDepth);
    sight.scale.setScalar(this.neutralWidth);
    sight.updateMatrixWorld(true);
    const n=this.normal.set(0,0,1).applyQuaternion(sight.quaternion);
    this.uniforms.pane.value.set(n.x,n.y,n.z,n.dot(sight.position)+visorDepth-paneDepth);
  }
  drawFlat(renderer){
    if(!this.screenOn)return;
    const clear=renderer.autoClear,reset=renderer.info.autoReset;renderer.autoClear=false;renderer.info.autoReset=false;
    try{renderer.render(this.scene,this.camera);}finally{renderer.info.autoReset=reset;renderer.autoClear=clear;}
  }
}
