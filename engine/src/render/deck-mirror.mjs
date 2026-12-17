import * as T from 'three';

// The same visible hulls, gantries and dock fittings feed a short-range reflection pass.
export const deckReflectionLayer=5;
const layer=deckReflectionLayer;
export function reflectOnDeck(object){object.traverse(node=>{if(node.isMesh)node.layers.enable(layer);});}
export const mirrorUniforms={
  deckActors:{value:null},mirrorClip:{value:new T.Matrix4()},mirrorGain:{value:0},
  wetHull:{value:[new T.Vector4(),new T.Vector4()]},wetTrim:{value:[new T.Vector4(),new T.Vector4()]},
};
const deckPlane=.055;

export class DeckMirror{
  constructor(){
    this.eye=new T.PerspectiveCamera();this.eye.layers.set(layer);
    this.forward=new T.Vector3();this.up=new T.Vector3();this.rotation=new T.Quaternion();this.clear=new T.Color();this.next=-1;
    this.touch=window.matchMedia('(pointer: coarse)');
  }
  draw(renderer,scene,camera,run,time,quality){
    const {wetHull,wetTrim,mirrorGain}=mirrorUniforms;
    let nearest=null,best=100**2;
    for(const u of run.units){
      if(u.hp<=0)continue;
      const d=(u.x-run.actor.x)**2+(u.z-run.actor.z)**2;
      if(d<best){best=d;nearest=u;}
    }
    for(const [i,body] of [run.actor,nearest].entries()){
      const pos=wetHull.value[i],trim=wetTrim.value[i];
      if(!body||body.hp<=0){pos.w=0;continue;}
      pos.set(body.x,body.y+body.center,body.z,body.radius);
      trim.set(Math.cos(body.yaw),Math.sin(body.yaw),body.center,i===0?0:1);
    }
    const high=quality==='high',mobile=this.touch.matches||document.body.classList.contains('touch-play');
    const eligible=!renderer.xr.isPresenting&&!mobile&&(high||quality==='auto')&&camera.matrixWorld.elements[13]>deckPlane+.6;
    mirrorGain.value=eligible?1:0;
    if(!eligible){this.next=-1;return;}
    if(time<this.next&&this.run===run)return;
    this.next=time+1/(high?24:15);this.run=run;
    const width=high?Math.min(480,Math.max(200,Math.round(renderer.domElement.width*.29))):
      Math.min(320,Math.max(160,Math.round(renderer.domElement.width*.23)));
    const height=Math.max(96,Math.round(width/camera.aspect));
    if(!this.target){
      this.target=new T.WebGLRenderTarget(width,height,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true});
      this.target.texture.name='wet-harbor-reflection';mirrorUniforms.deckActors.value=this.target.texture;
    }else this.target.setSize(width,height);
    const eye=this.eye;eye.position.setFromMatrixPosition(camera.matrixWorld);eye.position.y=2*deckPlane-eye.position.y;
    camera.getWorldDirection(this.forward);this.forward.y*=-1;
    this.up.set(0,1,0).applyQuaternion(camera.getWorldQuaternion(this.rotation));this.up.y*=-1;
    eye.up.copy(this.up);eye.lookAt(this.forward.add(eye.position));eye.updateMatrixWorld();
    eye.fov=camera.fov;eye.aspect=camera.aspect;eye.near=camera.near;eye.far=Math.min(camera.far,190);
    eye.updateProjectionMatrix();
    mirrorUniforms.mirrorClip.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
    const previous=renderer.getRenderTarget(),background=scene.background,shadows=renderer.shadowMap.autoUpdate;
    const alpha=renderer.getClearAlpha();renderer.getClearColor(this.clear);
    try{
      scene.background=null;renderer.shadowMap.autoUpdate=false;renderer.setRenderTarget(this.target);renderer.setClearColor(0,0);
      renderer.render(scene,eye);
    }finally{
      renderer.setRenderTarget(previous);scene.background=background;renderer.shadowMap.autoUpdate=shadows;renderer.setClearColor(this.clear,alpha);
    }
  }
}
export const wetArmor=/* glsl */`
uniform sampler2D deckActors;uniform mat4 mirrorClip;uniform float mirrorGain;
uniform vec4 wetHull[2];uniform vec4 wetTrim[2];
float shellImage(vec3 p,vec3 ray,vec3 centre,vec3 extent){
  vec3 o=(p-centre)/extent,d=ray/extent;
  float t=-dot(o,d)/max(.0001,dot(d,d));
  vec3 hit=o+max(0.,t)*d;
  return smoothstep(0.,.27,t)*(1.-smoothstep(.69,1.09,dot(hit,hit)));
}
vec3 reflectedArmor(vec3 p,vec3 ray,vec3 tint,vec2 wave){
  if(mirrorGain>.5){
    vec4 clip=mirrorClip*vec4(p,1.);vec2 uv=.5+.5*clip.xy/max(.001,clip.w)+wave*.049;
    if(clip.w>0.&&all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)))){
      vec4 armor=texture2D(deckActors,uv);
      return mix(tint,armor.rgb/max(.07,armor.a),armor.a*.86);
    }
  }else{
    // Near-field hulls reflected about the deck are parallax-correct for each headset eye.
    for(int i=0;i<2;i++){
      vec4 h=wetHull[i],trim=wetTrim[i];
      if(h.w<=0.||dot(p.xz-h.xz,p.xz-h.xz)>2500.)continue;
      vec3 side=vec3(trim.x,0.,trim.y)*h.w*.47;
      vec3 foot=h.xyz-vec3(0.,trim.z*.60,0.);
      float legs=max(shellImage(p,ray,foot+side,vec3(.32,.46,.37)*trim.z),
                     shellImage(p,ray,foot-side,vec3(.32,.46,.37)*trim.z));
      float body=shellImage(p,ray,h.xyz+vec3(0.,trim.z*.17,0.),vec3(h.w*1.10,trim.z*.64,h.w*.75));
      tint=mix(tint,mix(vec3(.044,.088,.14),vec3(.21,.112,.074),trim.w),max(legs,body)*.77);
    }
  }
  return tint;
}`;
