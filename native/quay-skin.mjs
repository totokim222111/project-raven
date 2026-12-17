// Desktop salt works. Four seamlessly padded 2K scans in one paired atlas.
// RGB = local albedo divided by the scan median, RG+B = GL tangent XY +
// roughness. Sources and the channel convention live in tools/quay_materials.py.
import * as T from 'three';
let charts;
const sheets=['breakwater','breakwater-nr','hatching'];
function getSheets(){
  if(charts)return charts;
  const loader=new T.TextureLoader();
  charts=Promise.all(sheets.map(async name=>{
    const tex=await loader.loadAsync(new URL('../../assets/flight/tide/'+name+'.webp',import.meta.url).href);
    tex.name='quay/'+name;tex.flipY=false;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.anisotropy=4;
    return tex;
  })).catch(err=>{charts=null;throw err;});
  return charts;
}

// Keep the base shader usable offline and during the loading screen. Upload
// once per renderer, with a frame between large mip builds.
const resident=new WeakMap();
export function berthFinish(uniforms){
  Object.assign(uniforms,{
    skin:{value:null},reliefMap:{value:null},diamond:{value:null},skinLevel:{value:0}
  });
  return async function prepareEquipment(compact,renderer){
    if(compact||renderer.xr?.isPresenting||!(renderer.capabilities?.maxTextureSize>=4096)){
      uniforms.skinLevel.value=0;return;
    }
    try{
      if(!resident.has(renderer))resident.set(renderer,getSheets().then(async textures=>{
        for(const texture of textures){
          if(renderer.xr?.isPresenting)return null;
          renderer.initTexture(texture);
          await new Promise(done=>requestAnimationFrame(done));
        }
        return textures;
      }).catch(e=>{resident.delete(renderer);throw e;}));
      const textures=await resident.get(renderer);
      if(!textures){resident.delete(renderer);return;}
      if(renderer.xr?.isPresenting)return;
      [uniforms.skin.value,uniforms.reliefMap.value,uniforms.diamond.value]=textures;
      uniforms.skinLevel.value=1;
    }catch(e){console.warn('Quay texture load failed, using the weather field',e);}
  };
}

// Moving shadows only. Architecture is baked once in the berth chart.
// Keep the original vertex path for rigid hinges and instanced patrols;
// MeshDepthMaterial alone would cast silhouettes of their bind poses.
const cast=/^sortie-(?:pilot-|rigid-|watch-|weapon-finish|armor-finish)/;
const N=1536,span=58;
export function movingShadows(u){
  let depth=null,cam,forms=new Map(),count=0,frame=0;
  const light=new T.Vector3(),at=new T.Vector3(),basis=new T.Vector3(),tangent=new T.Vector3();
  const parts=[],mats=[],masks=[];
  Object.assign(u,{casterZ:{value:null},casterVP:{value:new T.Matrix4()},casterOn:{value:0}});
  function attach(mesh){
    if(!mesh.isMesh||!mesh.material?.isShaderMaterial||!cast.test(mesh.material.name))return;
    if(mesh.isInstancedMesh&&mesh.count===0)return;
    const m=mesh.material;
    if(!forms.has(m)){
      forms.set(m,new T.ShaderMaterial({
        vertexShader:m.vertexShader,defines:m.defines,uniforms:m.uniforms,
        fragmentShader:'void main(){gl_FragColor=vec4(1.);}',
        name:'flight-silhouette',
        side:T.DoubleSide,colorWrite:false,depthWrite:true,toneMapped:false
      }));
    }
    parts[count]=mesh;mats[count]=m;masks[count++]=mesh.layers.mask;
    mesh.layers.enable(28);
    mesh.material=forms.get(m);mesh.material.userData.last=frame;
  }
  return {
    update(renderer,scene,player,enabled,stride=1){
      if(!enabled||!player||renderer.xr?.isPresenting){u.casterOn.value=0;return;}
      if(stride>1&&depth&&u.casterZ.value&&(frame%stride)!==0){
        frame++;u.casterOn.value=1;return;
      }
      u.casterOn.value=0;
      if(!depth){
        cam=new T.OrthographicCamera(-span,span,span,-span,.1,260);
        cam.layers.set(28);
        depth=new T.WebGLRenderTarget(N,N,{generateMipmaps:false});
        depth.depthTexture=new T.DepthTexture(N,N,T.UnsignedIntType);
      }
      at.set(player.x,player.y+1.92,player.z);
      light.copy(u.sunDir.value).normalize();
      // Lock translation in light space to whole texels. A stationary
      // support casts exactly the same shadow while the camera rotates.
      basis.set(0,1,0).cross(light).normalize();
      tangent.crossVectors(light,basis);
      for(const axis of [basis,tangent]){
        const v=at.dot(axis),unit=2*span/N;
        at.addScaledVector(axis,Math.round(v/unit)*unit-v);
      }
      cam.position.copy(at).addScaledVector(light,130);cam.lookAt(at);
      cam.updateMatrixWorld();
      u.casterVP.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
      const previous=renderer.getRenderTarget();
      count=0;frame++;
      if(!(frame%128))for(const [m,shadow] of forms)if(frame-shadow.userData.last>256){shadow.dispose();forms.delete(m);}
      try{
        scene.traverseVisible(attach);
        if(count){
          renderer.setRenderTarget(depth);
          renderer.render(scene,cam);
          u.casterOn.value=1;u.casterZ.value=depth.depthTexture;
        }
      }finally{
        renderer.setRenderTarget(previous);
        for(let i=0;i<count;i++){
          parts[i].material=mats[i];parts[i].layers.mask=masks[i];
          parts[i]=mats[i]=null;
        }
      }
    },
    clear(){
      u.casterOn.value=0;u.casterZ.value=null;
      depth?.dispose();depth=null;
      for(const material of forms.values())material.dispose();
      forms.clear();
    }
  };
}

export const brine=/*glsl*/`
#ifdef BREAKWATER
uniform sampler2D skin,reliefMap,diamond,lake;
uniform mat4 mirrorVP;
uniform float reflectance,skinLevel;
uniform mat4 casterVP;
uniform sampler2D casterZ;
uniform float casterOn;
float movingShade(vec3 at){
  if(casterOn<.5)return 1.;
  vec3 q=(casterVP*vec4(at,1.)).xyz*.5+.5;
  float r=max(abs(q.x-.5),abs(q.y-.5));
  if(r>.5||q.z<0.||q.z>1.)return 1.;
  float mask=0.;
  vec2 px=1./vec2(textureSize(casterZ,0));
  float z=q.z-.00023;
  vec2 a=vec2(.719,.277)*px;
  vec2 b=vec2(-.277,.719)*px;
  mask+=step(texture2D(casterZ,q.xy).r,z)*.2;
  mask+=step(texture2D(casterZ,q.xy+a).r,z)*.12;
  mask+=step(texture2D(casterZ,q.xy-a).r,z)*.12;
  mask+=step(texture2D(casterZ,q.xy+b).r,z)*.12;
  mask+=step(texture2D(casterZ,q.xy-b).r,z)*.12;
  a=a*1.33;b=b*1.33;
  mask+=step(texture2D(casterZ,q.xy+a+b).r,z)*.08;
  mask+=step(texture2D(casterZ,q.xy+a-b).r,z)*.08;
  mask+=step(texture2D(casterZ,q.xy-a+b).r,z)*.08;
  mask+=step(texture2D(casterZ,q.xy-a-b).r,z)*.08;
  return 1.-.96*mask*(1.-smoothstep(.418,.497,r));
}


// Texture axes from the projection of this actual plate. No world-up tangent
// singularity for ceilings, slope changes, reflected or tapered components.
vec3 sheetNormal(vec3 geom,vec2 tex,vec2 perturb){
  vec3 dx=dFdx(wp),dy=dFdy(wp);
  vec2 ax=dFdx(tex),ay=dFdy(tex);
  vec3 U=cross(dy,geom),V=cross(geom,dx);
  vec3 a=U*ax.x+V*ay.x,b=U*ax.y+V*ay.y;
  float scale=inversesqrt(max(1e-18,max(dot(a,a),dot(b,b))));
  return normalize(geom+scale*(a*perturb.x+b*perturb.y));
}

vec2 deckSkin(inout vec3 m,inout vec3 n,float mode,vec4 plate,vec3 home,
              vec4 dirt,vec4 large,float edge,float depth,float fine){
  bool apron=mode< -30.;
  float slim=min(plate.z,plate.w);
  float wide=max(plate.z,plate.w);
  bool wall=!apron&&abs(n.y)<.29&&slim>6.5&&mode>-.5;
  bool tread=!apron&&n.y>.78&&slim>.39&&slim<4.96&&wide>1.34;
  bool inset=!apron&&!wall&&slim>2.75&&wide>4.3;
  vec2 cell=apron?vec2(0.):wall?vec2(1.,0.):inset?vec2(1.):vec2(0.,1.);
  // Map rows are top down. Turn GL's north component over at sample time.
  vec2 xy=apron?home.xz/5.48:plate.xy*vec2(1.,-1.)/(wall?7.95:inset?6.26:3.79);
  vec2 dx=dFdx(xy),dy=dFdy(xy);
  vec2 coord=cell*.5+vec2(.005859375)+fract(xy)*.48828125;
  float coverage=skinLevel*(1.-smoothstep(.038,.152,max(length(dx),length(dy))));
  vec3 dye=textureGrad(skin,coord,dx*.48828125,dy*.48828125).rgb;
  vec3 sampleNR=textureGrad(reliefMap,coord,dx*.48828125,dy*.48828125).rgb;
  vec2 bump=(sampleNR.rg-.5)*vec2(2.,-2.);
  float rough=mix(.64,sampleNR.b,coverage);
  vec3 dyeGain=pow(max(.14*vec3(1.),dye*2.2),vec3(apron?1.91:wall?1.65:1.52));
  if(tread){
    vec3 grip=texture2D(diamond,plate.xy*vec2(.86,-.86)).rgb;
    bump=bump*.37+(grip.rg-.5)*vec2(1.86,-1.86);
    dyeGain*=.59+.79*grip.b;
    rough*=.69+.49*(1.-grip.b);
  }
  m*=mix(vec3(1.),clamp(dyeGain,.16,2.61),coverage);
  // Formwork, leach lines below coping and salt deposited above the tide.
  if(wall){
    vec2 runoff=texture2D(field,plate.xy*vec2(.39,.025)).rg;
    float weep=smoothstep(.411,.76,runoff.x*.74+dirt.y*.35);
    float top=exp(-abs(plate.w-plate.y)*.53);
    float line=exp(-abs(wp.y-.18-runoff.g*.78)*1.8);
    m*=1.-weep*(.15+.41*top)+.23*line;
    m=mix(m,vec3(.135,.081,.051),top*weep*.33);
  }
  vec2 border=min(plate.xy,plate.zw-plate.xy);
  float cut=min(border.x,border.y);
  float width=clamp(.015*slim,.006,.061);
  float lip=1.-smoothstep(0.,width,cut);
  float aa=1.-smoothstep(.23,1.6,fwidth(cut)/width);
  vec2 turned=sign(plate.xy-.5*plate.zw)*step(border,border.yx);
  float p=lip*aa;
  if(apron){
    m*=1.-.78*p;
    turned*=-1.;
  }
  float drench=wet*step(.91,n.y);
  vec2 wave=texture2D(field,home.xz*vec2(.128,.29)).rg;
  float pool=drench*smoothstep(.37,.668,dirt.g*.35+large.g*.52+wave.x*.16+
        (dye.g-.45)*.27-(rough-.58)*.34);
  pool*=apron?1.:.41;
  m*=1.-pool*.33;
  // A reflection stays smooth over flat water, rough over aggregate.
  rough=mix(rough,.102+.07*wave.y,pool);
  vec2 slopes=bump*(apron?1.28:wall?1.01:1.13)*(1.-pool*.84)*coverage;
  if(apron)turned.y*=-1.;
  n=sheetNormal(n,xy,slopes+turned*p*.56);
  return vec2(clamp(rough,.10,.95),pool);
}

// A single obliquely clipped reflection is shared with the tidal basin.
// It is explicitly unbound while drawing the mirrored scene.
vec3 wetLight(vec3 color,vec3 N,vec3 ray,vec3 R,float shade,float light,
              float rough,float film,float depth,float edge){
  float nv=max(.027,dot(N,-ray));
  float nl=max(.0,dot(N,sunDir));
  float nh=max(0.,dot(N,normalize(sunDir-ray)));
  float a=max(.0081,rough*rough);
  float d=nh*nh*(a*a-1.)+1.;
  float k=(rough+1.)*(rough+1.)*.125;
  float g=1./((nv*(1.-k)+k)*(nl*(1.-k)+k));
  float f=.029+.93*power(1.-nv,5.);
  float direct=min(16.,a*a*g*.07957747/max(.0001,d*d));
  vec3 sky=mix(air*.36,skyLight*.94,sat(R.y*2.5));
  vec3 gloss=sky;
  if(reflectance>.5&&film>.003&&abs(wp.y)<.11){
    vec4 clip=mirrorVP*vec4(wp,1.);
    vec2 uv=clip.xy/abs(clip.w)*.5+.5+N.xz*vec2(-.038,.073);
    float inset=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
    vec2 blur=(.56+rough*3.)/vec2(textureSize(lake,0));
    vec3 mirrored=texture2D(lake,uv).rgb*.48;
    mirrored+=(texture2D(lake,uv+blur).rgb+texture2D(lake,uv-blur).rgb+
        texture2D(lake,uv+blur*vec2(-1.,1.)).rgb+
        texture2D(lake,uv+blur*vec2(1.,-1.)).rgb)*.13;
    gloss=mix(gloss,mirrored,smoothstep(.0,.045,inset)*step(.01,clip.w));
  }
  float facing=(.08+.84*film)*(1.-.8*rough);
  float strength=f*facing;
  color=mix(color,gloss*shade,clamp(strength,0.,.92));
  color+=waterLight*direct*(.052+.19*f+.075*edge)*light*nl;
  return color;
}
#endif
`;
