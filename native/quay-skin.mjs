// Desktop salt works. Four seamlessly padded 2K scans in one paired atlas.
// RGB = local albedo divided by the scan median, RG+B = GL tangent XY +
// roughness. Sources and the channel convention live in tools/quay_materials.py.
import * as T from 'three';
import {nextSlot} from '../render/frame-budget.mjs';
import {HullShade} from '../render/place-light.mjs';
import {colossi} from './colossus.mjs';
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
          // XR-WAIT: a starting headset session can stop the page's own frames for good.
          await nextSlot(120);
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
const cast=/^(?:sortie-(?:pilot-|rigid-|watch-|weapon-finish|armor-finish)|raven-(?:hull|weapon)-finish)/;
const N=1536,span=58;
export function movingShadows(u){
  let depth=null,cam,forms=new Map(),count=0,frame=0;
  const light=new T.Vector3(),at=new T.Vector3(),basis=new T.Vector3(),tangent=new T.Vector3();
  const parts=[],mats=[],masks=[],hull=new HullShade();
  let wide=true,near=0,pilot=null;
  // A machine drawn with a three.js material says so itself (userData.casts); this one follows its bones and instances.
  const plain=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false});
  Object.assign(u,{casterZ:{value:null},casterVP:{value:new T.Matrix4()},casterOn:{value:0}});
  function attach(mesh){
    const casts=mesh.userData.casts;
    if(!mesh.isMesh||!casts&&(!mesh.material?.isShaderMaterial||!cast.test(mesh.material.name)))return;
    if(mesh.isInstancedMesh&&mesh.count===0)return;
    // The pilot's own plates and weapons also go into the tight map that follows the frame.
    const e=mesh.matrixWorld.elements,k=pilot.reach??1,own=!mesh.isInstancedMesh&&(e[12]-pilot.x)**2+(e[14]-pilot.z)**2<30*k*k&&Math.abs(e[13]-pilot.y)<9*k;
    if(!wide&&!own)return;
    const m=mesh.material;
    if(!casts&&!forms.has(m)){
      forms.set(m,new T.ShaderMaterial({
        vertexShader:m.vertexShader,defines:m.defines,uniforms:m.uniforms,
        fragmentShader:'void main(){gl_FragColor=vec4(1.);}',
        name:'flight-silhouette',
        side:T.DoubleSide,colorWrite:false,depthWrite:true,toneMapped:false
      }));
    }
    parts[count]=mesh;mats[count]=m;masks[count++]=mesh.layers.mask;
    mesh.layers.enable(28);if(own){mesh.layers.enable(29);near++;}
    if(casts)mesh.material=plain;else{mesh.material=forms.get(m);mesh.material.userData.last=frame;}
  }
  return {
    update(renderer,scene,player,enabled,stride=1){
      if(!enabled||!player||renderer.xr?.isPresenting){u.casterOn.value=0;hull.show(false);return;}
      // The ground may keep last frame's silhouettes. The frame's own shadow may not: it moves with the frame.
      wide=!(stride>1&&depth&&u.casterZ.value&&(frame%stride)!==0);
      pilot=player;near=0;
      hull.show(false);
      if(!wide){
        const previous=renderer.getRenderTarget();
        count=0;frame++;
        try{scene.traverseVisible(attach);this.follow(renderer,scene,player);}
        finally{renderer.setRenderTarget(previous);this.restore();}
        u.casterOn.value=1;return;
      }
      u.casterOn.value=0;
      // Beside a giant the map opens wider and leans towards it.
      let giant=null,gap=1e9;
      for(const c of colossi)if(c.on){const d=Math.hypot(c.x-player.x,c.z-player.z);if(d<gap&&d<c.reach+130){giant=c;gap=d;}}
      const reach=giant?96:span,deep=giant?230:130;
      if(!depth){
        cam=new T.OrthographicCamera(-span,span,span,-span,.1,260);
        cam.layers.set(28);
        depth=new T.WebGLRenderTarget(N,N,{generateMipmaps:false});
        depth.depthTexture=new T.DepthTexture(N,N,T.UnsignedIntType);
      }
      if(cam.right!==reach){cam.right=cam.top=reach;cam.left=cam.bottom=-reach;cam.far=2*deep;cam.updateProjectionMatrix();}
      at.set(player.x,player.y+1.92,player.z);
      if(giant){const k=Math.min(reach-34,Math.max(0,gap+giant.reach-reach))/Math.max(1,gap);at.x+=(giant.x-player.x)*k;at.z+=(giant.z-player.z)*k;}
      light.copy(u.sunDir.value).normalize();
      // Lock translation in light space to whole texels. A stationary
      // support casts exactly the same shadow while the camera rotates.
      basis.set(0,1,0).cross(light).normalize();
      tangent.crossVectors(light,basis);
      for(const axis of [basis,tangent]){
        const v=at.dot(axis),unit=2*reach/N;
        at.addScaledVector(axis,Math.round(v/unit)*unit-v);
      }
      cam.position.copy(at).addScaledVector(light,deep);cam.lookAt(at);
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
        this.follow(renderer,scene,player);
      }finally{
        renderer.setRenderTarget(previous);
        this.restore();
      }
    },
    follow(renderer,scene,player){
      if(!near)return;
      renderer.setRenderTarget(hull.frame(player));
      renderer.render(scene,hull.camera);
      hull.show(true);
    },
    restore(){
      for(let i=0;i<count;i++){
        parts[i].material=mats[i];parts[i].layers.mask=masks[i];
        parts[i]=mats[i]=null;
      }
    },
    clear(){
      hull.clear();
      u.casterOn.value=0;u.casterZ.value=null;
      depth?.dispose();depth=null;
      for(const material of forms.values())material.dispose();
      forms.clear();plain.dispose();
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
  // The sun is half a degree wide: what stands on the deck draws a sharp edge, what is far up along the ray a soft one.
  vec4 cover=vec4(texture2D(casterZ,q.xy+vec2(1.9,.7)*px).r,texture2D(casterZ,q.xy+vec2(-1.9,-.7)*px).r,
    texture2D(casterZ,q.xy+vec2(-.7,1.9)*px).r,texture2D(casterZ,q.xy+vec2(.7,-1.9)*px).r);
  vec4 hit=step(cover,vec4(z));float found=dot(hit,vec4(1.));
  float soft=found>0.?clamp(dot(vec4(z)-cover,hit)/found*30.,1.,3.6):1.;
  vec2 a=vec2(.719,.277)*px*soft;
  vec2 b=vec2(-.277,.719)*px*soft;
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

// How much of this face is damp without standing water: the long smeared glints of wet concrete.
float deckSoak=0.;
vec3 deckHash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
// Years of traffic on the big slabs: cut and refilled patches, sealed cracks, tyre tracks, oil under parked trucks.
// Everything is drawn in world units and fades out before it falls below a pixel.
float deckWear(vec2 p,inout vec3 m,inout float rough,vec4 dirt,vec4 large,float depth){
  float px=max(length(dFdx(p)),length(dFdy(p))),seal=0.;
  // Patches.
  vec2 cell=vec2(13.7,10.9),id=floor(p/cell);
  vec3 h=deckHash(id+7.);
  if(h.z>.42){
    vec2 half_=vec2(1.3,1.1)+h.xy*vec2(3.6,2.7),mid=(id+.5)*cell+(h.yx-.5)*(cell-2.*half_-.6);
    vec2 d2=abs(p-mid)-half_;float d=max(d2.x,d2.y);
    float inside=1.-smoothstep(-px,px,d);
    m*=mix(1.,.66+.62*h.x,inside*.85);rough=mix(rough,rough+(h.y-.5)*.22,inside);
    seal=max(seal,(1.-smoothstep(.05,.05+px*1.2,abs(d)))*min(1.,.10/px));
  }
  // Cracks wander along the level lines of the noise, only where the slab is tired.
  vec4 vein=texture2D(field,p*.021+.37);
  float line=abs(vein.r-.5+(dirt.a-.5)*.10),grade=max(1e-4,fwidth(line));
  float crack=(1.-smoothstep(.0,grade*1.3+.0035,line))*smoothstep(.52,.66,large.b)*min(1.,.055/px);
  seal=max(seal,crack*.8);
  // Tyres: pairs of dark lanes along the quay and across it.
  float lane=texture2D(field,vec2(p.x*.083,p.y*.0016+.21)).g,turn=texture2D(field,vec2(p.y*.083,p.x*.0021+.63)).b;
  float tread=smoothstep(.60,.74,lane)*.8+smoothstep(.64,.78,turn)*.55;
  tread*=.55+.45*smoothstep(.3,.6,dirt.r);
  m*=1.-.34*min(1.,tread);rough-=.07*min(1.,tread);
  // Oil.
  vec2 bay=vec2(8.3,9.7),at=floor(p/bay);vec3 o=deckHash(at+31.);
  if(o.z>.66){
    float r=length((p-(at+.5)*bay-(o.xy-.5)*4.)*vec2(1.,.8+.5*o.x))/(.55+1.5*o.y)+(dirt.g-.5)*.7;
    float spill=1.-smoothstep(.5,1.,r);
    m*=1.-.46*spill;rough-=.20*spill;
  }
  m*=1.-.72*min(1.,seal);
  return seal;
}
// Steel reads as steel by how it was put together. Long members come in lengths under bolted straps, big walls are
// hung with panels, and every piece left the yard with its own coat of paint. lean: slope along the plate's axes, y up.
void steelWork(inout vec3 m,inout float rough,inout vec2 lean,vec4 plate,bool steel,bool wall,bool shell,bool brick,float cut){
  vec2 p=plate.xy,size=plate.zw;
  float px=max(length(dFdx(p)),length(dFdy(p)))+1e-5,tone=dot(m,vec3(.30,.55,.15));
  vec3 rust=vec3(.168,.066,.026)*(.42+min(1.,tone*3.2));
  if(shell){
    // Ship's plating: long strakes welded flush, no two butts in line, drawn in a little between the frames.
    float rows=max(1.,floor(size.y/2.15+.503)),t=size.y/rows,row=min(rows-1.,floor(p.y/t)),w=size.x/max(1.,floor(size.x/9.3+.503));
    float x=p.x+w*fract(row*.382+.13),col=floor(x/w),fine=1.-smoothstep(.10,.50,px);
    vec2 q=vec2(x-col*w,p.y-row*t),d=min(q,vec2(w,t)-q);
    vec3 h=deckHash(vec2(col+3.,row*7.)+floor(size*1.3+.0005));
    // From afar the welds are gone and only the plates' slightly different paint is left. Dark joints would make masonry of it.
    m*=(.945+.11*h.x)*mix(vec3(1.02,1.,.98),vec3(.98,1.,1.02),h.y);rough+=(h.z-.5)*.12;
    vec2 bead=(1.-smoothstep(vec2(.022),vec2(.022+px*1.2),d))*min(1.,.017/px);
    m*=1.-.32*max(bead.x,bead.y);
    lean+=vec2(q.x<w*.5?-1.:1.,q.y<t*.5?-1.:1.)*(1.-smoothstep(vec2(.0),vec2(.05+px),d))*.42*min(1.,.06/px);
    lean+=vec2(.026*sin(p.x*5.236)*(.35+1.3*h.z),.022*sin(q.y/t*6.2832))*fine;
    // What runs off the deck stains the side below the scuppers.
    float hang=size.y-p.y,run=texture2D(field,vec2(p.x*.31+.2,p.y*.013)).r,drip=exp(-hang*.17)*smoothstep(.52,.76,run);
    m*=1.-.30*drip;m=mix(m,rust,drip*.46*smoothstep(.45,.62,texture2D(field,vec2(p.x*.11,.37)).g));
  }else if(brick){
    // Laid in courses. From afar only the different firings of each lift are left, and the soot that runs from the top.
    float row=floor(p.y/.34),near=1.-smoothstep(.05,.17,px);
    vec2 q=vec2(p.x/.92+.5*mod(row,2.),p.y/.34),id=floor(q),f=fract(q),d=min(f,1.-f)*vec2(.92,.34);
    vec3 h=deckHash(id+floor(size*1.3+.0005)),lift=deckHash(vec2(floor(p.y/2.72+.003),floor(size.x*3.1+.0005)));
    float joint=(1.-smoothstep(.016,.016+px*1.2,min(d.x,d.y)))*min(1.,.030/px),grey=dot(m,vec3(.40,.45,.15));
    m*=(.90+.20*lift.x)*(.76+.48*texture2D(field,vec2(p.x*.017+.3,p.y*.043)).g)*mix(1.,.76+.48*h.x,near);
    m*=mix(vec3(1.),mix(vec3(1.10,.98,.88),vec3(.93,1.,1.08),h.y),near);
    m=mix(m,vec3(grey*1.55+.012),joint*.55);
    rough+=.08+(h.z-.5)*.14*near;
    lean+=vec2(f.x<.5?-1.:1.,f.y<.5?-1.:1.)*(1.-smoothstep(vec2(.0),vec2(.035+px),d))*.55*min(1.,.05/px);
    float run=texture2D(field,vec2(p.x*.33+.6,p.y*.015)).r;
    m*=1.-.46*exp(-(size.y-p.y)*.20)*smoothstep(.46,.76,run);
  }else if(wall){
    vec2 count=max(vec2(1.),floor(size/vec2(5.7,4.3)+.5)),c=size/count,id=min(count-1.,floor(p/c)),q=p-id*c;
    vec3 h=deckHash(id+floor(size*3.1+.0005)+.5),own=deckHash(floor(size*1.7+.0005)+9.);
    m*=(.82+.34*h.x)*mix(vec3(1.05,1.,.94),vec3(.94,1.,1.06),h.y);
    rough+=(h.z-.5)*.18;
    if(!steel){
      // Poured in shutters: the holes of the ties stay, four to a lift.
      float hole=length(abs(q-c*.5)-c*.29),near=1.-smoothstep(.05,.14,px);
      m*=1.-.62*near*(1.-smoothstep(.075,.075+px,hole));lean.y-=near*(1.-smoothstep(.02,.06,abs(hole-.085)))*.5;
    }else if(own.x>.40){
      // Trapezoid sheet. Below a pixel it is only a slightly rougher wall.
      float ph=fract(q.x/.61),fine=1.-smoothstep(.05,.17,px);
      float up=smoothstep(.0,.05,ph)*(1.-smoothstep(.17,.22,ph)),down=smoothstep(.50,.55,ph)*(1.-smoothstep(.67,.72,ph));
      lean.x+=(down-up)*.92*fine;
      m*=1.-.20*fine*smoothstep(.70,.74,ph);
    }
    if(steel&&h.z>.885&&c.x>3.1&&c.y>2.5){
      // A louvre, now and then.
      vec2 v=abs(q-c*.5)-vec2(1.12,.78);float d=max(v.x,v.y),in_=1.-smoothstep(-px,px,d);
      float slat=fract(q.y/.27),near=1.-smoothstep(.05,.13,px);
      m*=mix(1.,mix(.44,.22+.62*slat,near),in_);lean.y+=in_*near*(slat-.42)*.9;
      m*=1.-.5*(1.-smoothstep(.05,.05+px*1.2,abs(d)))*min(1.,.10/px);
    }
    // The upper panel laps over the lower one: a dark joint, a shadow under it, a lit lower lip.
    vec2 side=min(q,c-q);float hang=c.y-q.y;
    float seam=max((1.-smoothstep(.040,.040+px*1.2,side.x))*min(1.,.08/px),(1.-smoothstep(.055,.055+px*1.2,side.y))*min(1.,.11/px));
    m*=1.-(steel?.60:.42)*seam;
    if(steel)m*=1.-.26*exp(-hang*3.4)*step(id.y,count.y-1.5);
    lean.y+=(steel?1.:.4)*(1.-smoothstep(.0,.05+px,abs(q.y-.10)))*.7*min(1.,.09/px)*step(.5,id.y);
    float run=texture2D(field,vec2(p.x*.43+h.x,p.y*.019)).r,drip=exp(-hang*.50)*smoothstep(.50,.78,run);
    m*=1.-.36*drip;m=mix(m,rust,drip*.20*step(.62,h.y));
  }else{
    bool tall=size.y>=size.x;
    float L=max(size.x,size.y),B=min(size.x,size.y);
    if(L>5.&&B>.34){
      float s=tall?p.y:p.x,t=tall?p.x:p.y,n=max(1.,floor(L/6.6+.5)),seg=L/n,k=min(n-1.,floor(s/seg)),j=floor(s/seg+.5);
      vec3 h=deckHash(vec2(k+3.,floor(B*5.3+.0005)+floor(L*1.9+.0005)));
      m*=(.84+.30*h.x)*mix(vec3(1.05,1.,.95),vec3(.95,1.,1.05),h.y);
      rough+=(h.z-.5)*.14;
      if(j>.5&&j<n-.5){
        vec3 g=deckHash(vec2(j+40.,floor(L*2.3+.0005)+floor(B*3.7+.0005)));
        float d=s-j*seg,a=abs(d),half_=clamp(B*.27,.15,.66),along=0.;
        if(g.x>.24){
          float on=1.-smoothstep(-px,px,a-half_),rim=(1.-smoothstep(.035,.035+px*1.2,abs(a-half_)))*min(1.,.07/px);
          m*=mix(1.,.76+.46*g.y,on);m*=1.-.55*rim;
          along+=sign(d)*(1.-smoothstep(.0,.05+px,abs(a-half_+.03)))*.85*min(1.,.08/px);
          float b=B/max(1.,floor(B/.47+.5)),seen=1.-smoothstep(.045,.12,px);
          if(seen>.01){
            vec2 v=vec2((half_>.36?abs(a-half_*.5)-half_*.24:a-half_*.55),(fract(t/b)-.5)*b);
            float r=length(v),head=(1.-smoothstep(.058,.058+px,r))*seen,foot=(1.-smoothstep(.0,.045,abs(r-.085)))*seen;
            m*=1.-.50*foot;m=mix(m,m*1.22+.008,head);
            along+=head*sign(d)*clamp(v.x*9.,-1.,1.)*.55;
          }
        }else{
          float weld=(1.-smoothstep(.026,.026+px*1.2,a))*min(1.,.055/px);
          m*=1.-.48*weld;along+=sign(d)*(1.-smoothstep(.0,.045+px,a))*.5*min(1.,.06/px);
        }
        if(tall)lean.y+=along;else lean.x+=along;
        if(tall&&d<0.){
          float run=texture2D(field,vec2(t*.83+g.y,s*.021)).g,drip=exp((d+half_)*.60)*smoothstep(.47,.74,run)*step(half_,a);
          m*=1.-.26*drip;m=mix(m,rust,drip*.40*g.z);
        }
      }
    }
  }
  // Corners lose their paint first: primer and rust round a core of rubbed steel.
  float seen=1.-smoothstep(.035,.13,px);
  if(seen>.01){
    float raw=texture2D(field,p*.57+.19).g*.62+texture2D(field,p*1.71+.4).r*.38,bite=(raw-.505)*.72-cut;
    float gone=smoothstep(.0,.018+px,bite)*seen,bare=smoothstep(.045,.085+px,bite)*seen;
    if(steel){
      m=mix(m,rust,gone*.80);m=mix(m,vec3(.185,.190,.192),bare*.66);
      rough=mix(rough,.80,gone);rough=mix(rough,.40,bare*.7);
    }else m*=1.+.34*gone-.40*bare;
  }
}
vec2 deckSkin(inout vec3 m,inout vec3 n,float mode,vec4 plate,vec3 home,
              vec4 dirt,vec4 large,float edge,float depth,float fine){
  bool apron=mode< -30.;
  float slim=min(plate.z,plate.w);
  float wide=max(plate.z,plate.w);
  bool wall=!apron&&abs(n.y)<.29&&slim>6.5&&mode>-.5;
  bool tread=!apron&&n.y>.78&&slim>.39&&slim<4.96&&wide>1.34;
  bool inset=!apron&&!wall&&slim>2.75&&wide>4.3;
  // Bare concrete is pale and grey. Whatever is dark or coloured is painted steel and gets no formwork boards.
  float tone=dot(m,vec3(.30,.55,.15)),tint=max(m.r,max(m.g,m.b))-min(m.r,min(m.g,m.b));
  // A plate drawn as a ship's side is steel whatever its colour. .35 is laid by hand: brick, or dressed stone.
  bool brick=!apron&&abs(mode-.35)<.02;
  bool steel=!apron&&mode>-.5&&!brick&&(tone<.088||tint>tone*.46||mode>.6&&mode<=1.);
  vec2 cell=apron?vec2(0.):wall?(steel?vec2(0.,1.):vec2(1.,0.)):inset&&!steel?vec2(1.):vec2(0.,1.);
  // Map rows are top down. Turn GL's north component over at sample time.
  vec2 xy=apron?home.xz/5.48:plate.xy*vec2(1.,-1.)/(wall?7.95:steel?5.9:inset?6.26:3.79);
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
  // On paint the sheet only lends its wear, not its own brown and blue. A ship's side is rolled plate under spray paint.
  bool shell=!apron&&mode>.6&&mode<=1.;
  if(shell){bump*=.34;rough=mix(rough,.47,.70);}
  if(steel)dyeGain=mix(vec3(1.),mix(vec3(dot(dyeGain,vec3(.3,.5,.2))),dyeGain,.34),shell?.13:.34);
  else if(brick){bump*=.45;dyeGain=vec3(.70+.30*dot(dyeGain,vec3(.3,.5,.2)));}
  else if(wall)dyeGain=mix(vec3(dot(dyeGain,vec3(.3,.5,.2))),dyeGain,.6)*.62+.38;
  m*=mix(vec3(1.),clamp(dyeGain,.16,2.61),coverage);
  // Formwork, leach lines below coping and salt deposited above the tide.
  if(wall&&!steel){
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
  float worn=0.;
  vec2 lean=vec2(0.);
  if(!apron&&mode>-.5&&!tread&&(steel||wall||brick))steelWork(m,rough,lean,plate,steel,wall,shell,brick,cut);
  if(apron&&n.y>.91)worn=deckWear(home.xz,m,rough,dirt,large,depth);
  float drench=wet*step(.91,n.y);
  vec2 wave=texture2D(field,home.xz*vec2(.128,.29)).rg;
  // Water stands in the low corners of a slab and along its joints first.
  float low=apron?.075*(1.-smoothstep(.0,1.7,cut)):0.;
  // The shore of a puddle is a line, not a gradient. Around it the slab is soaked.
  float level=large.g*.47+texture2D(field,home.xz*.0271+.17).b*.44+dirt.g*.07+wave.x*.02+low+worn*.02,shore=max(.008,fwidth(level)*1.2);
  float line=.688-.115*wet;
  float pool=drench*smoothstep(line-shore,line+shore,level);
  pool*=apron?1.:.41;
  deckSoak=drench*(apron?1.:.62)*max(smoothstep(line-.13,line,level),.38+.5*smoothstep(.34,.66,large.r*.6+dirt.r*.5));
  // Water fills the pores: damp concrete is darker before it shines.
  m*=(1.-pool*.62)*(1.-deckSoak*.40);
  // A reflection stays smooth over flat water, rough over aggregate.
  rough=mix(rough*(1.-.24*deckSoak),.085+.05*wave.y,pool);
  vec2 slopes=bump*(apron?1.28:wall?1.01:1.13)*(1.-pool*.84)*coverage+lean*vec2(1.,-1.);
  // The sheet's rows run downwards. An edge leans outwards, towards the light above it.
  turned.y*=-1.;
  if(downpour>.01&&pool>.05&&depth<30.){
    float falling=downpour;
    #ifdef RAIN_ROOF
    falling*=1.-RAIN_COVER((home+vec3(RAIN_ROOF*.15,0.,0.)));
    #endif
    slopes+=rings(home.xz)*pool*.30*falling*(1.-smoothstep(11.,30.,depth));
  }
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
  float f=.04+.93*power(1.-nv,mix(5.,3.3,film));
  float direct=min(16.,a*a*g*.07957747/max(.0001,d*d));
  vec3 sky=mix(air*.36,skyLight*.94,sat(R.y*2.5));
  vec3 gloss=sky;
  float damp=deckSoak*(1.-film);
  if(reflectance>.5&&film+damp>.003&&abs(wp.y)<.11){
    vec4 clip=mirrorVP*vec4(wp,1.);
    vec2 uv=clip.xy/abs(clip.w)*.5+.5+N.xz*vec2(-.038,.073)*(1.+.8*damp);
    float inset=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
    // Standing water mirrors. A damp slab scatters along the line of sight, so a lamp
    // becomes a streak that reaches towards the eye.
    float lod=mix(.35+rough*2.,1.7+rough*2.6,damp),tall=damp*(.016+.085*rough);
    vec3 mirrored=textureLod(lake,uv,lod).rgb*.34;
    mirrored+=(textureLod(lake,uv+vec2(0.,tall*.42),lod).rgb+textureLod(lake,uv-vec2(0.,tall*.42),lod).rgb)*.20;
    mirrored+=(textureLod(lake,uv+vec2(0.,tall),lod+.7).rgb+textureLod(lake,uv-vec2(0.,tall),lod+.7).rgb)*.13;
    gloss=mix(gloss,mirrored,smoothstep(.0,.045,inset)*step(.01,clip.w));
  }
  float facing=(.08+.92*film+.66*damp)*(1.-.55*rough);
  // Rough wet ground keeps reflecting at angles where a clean sheet of water has already gone clear.
  float strength=mix(f,.035+.62*power(1.-nv,3.2),damp)*facing;
  color=mix(color,gloss*mix(1.,shade,.6),clamp(strength,0.,.92));
  color+=waterLight*direct*(.052+.19*f+.075*edge)*light*nl*daylight(wp,sunDir);
  return color;
}
#endif
`;
