import {fieldLight} from './environment-light.mjs';
import * as T from 'three';
import {radialGather} from './assault-blur.mjs';

// Both the yard and painted armor receive the same animated directional shadow.
export const shadowVertexHeader=['#include <common>','#include <shadowmap_pars_vertex>'].join('\n');
export const shadowVertex=['vec4 worldPosition=modelMatrix*vec4(position,1.);','vec4 mvPosition=viewMatrix*worldPosition;','vec3 transformedNormal=normalMatrix*normal;','#include <shadowmap_vertex>'].join('\n');
export const shadowFragment=['#include <common>','#include <packing>','uniform bool receiveShadow;','#include <shadowmap_pars_fragment>','#include <shadowmask_pars_fragment>'].join('\n');

export function tiled(name){
  const t=new T.TextureLoader().load('./assets/art/'+name+'.webp');t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=6;return t;
}
export function sunLight(scene){
  const light=new T.DirectionalLight(0xffdeab,2.2);light.castShadow=true;
  light.shadow.mapSize.set(2048,2048);const cam=light.shadow.camera;
  cam.left=-55;cam.right=55;cam.top=55;cam.bottom=-55;cam.near=1;cam.far=235;cam.updateProjectionMatrix();
  light.shadow.normalBias=.042;light.shadow.bias=-.00024;light.shadow.intensity=.88;light.shadow.radius=1.7;
  scene.add(light,light.target);return light;
}
export function aimSun(light,a){
  const x=Math.round(a.x/2)*2,z=Math.round((a.z-7)/2)*2;
  light.target.position.set(x,2,z);light.position.copy(light.target.position).addScaledVector(fieldLight.fieldSun.value,118.45);
}

// A display or remote desktop can deliver a 30 Hz RAF even for an empty scene.
// Read completed GPU queries without waiting on the render thread.
export class GpuCost {
  constructor(gl){this.gl=gl;this.ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');this.pending=null;this.active=false;this.frame=0;this.ms=0;this.samples=0;}
  begin(){
    const gl=this.gl,e=this.ext;if(!e)return;
    if(this.pending && gl.getQueryParameter(this.pending,gl.QUERY_RESULT_AVAILABLE)){
      if(!gl.getParameter(e.GPU_DISJOINT_EXT)){
        const ms=gl.getQueryParameter(this.pending,gl.QUERY_RESULT)/1e6;
        if(ms>0 && ms<150){this.ms=this.samples?this.ms*.82+ms*.18:ms;this.samples++;}
      }
      gl.deleteQuery(this.pending);this.pending=null;
    }
    if(++this.frame%10 || this.pending)return;
    this.pending=gl.createQuery();if(!this.pending)return;
    gl.beginQuery(e.TIME_ELAPSED_EXT,this.pending);this.active=true;
  }
  end(){if(this.active){this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);this.active=false;}}
}

// Preserve sharp ink edges while picking up the immediate halo around hot surfaces.
export class Film{
  constructor(){
    this.target=new T.WebGLRenderTarget(2,2,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true});
    const shader=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{image:{value:this.target.texture},pixel:{value:new T.Vector2()},
      sunUv:{value:new T.Vector2()},hotUv:{value:new T.Vector2()},flux:{value:new T.Vector2()},hotColor:{value:new T.Color()},exposure:{value:1},shutter:{value:0}},
      vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:['uniform sampler2D image;uniform vec2 pixel,sunUv,hotUv,flux;uniform vec3 hotColor;uniform float exposure,shutter;varying vec2 coord;',radialGather(9),
      'float lum(vec3 c){return dot(c,vec3(.22,.67,.11));}',
      'float lens(vec2 uv,vec2 at){vec2 d=(uv-at)*vec2(pixel.y/pixel.x,1.);float r2=dot(d,d);return .16*exp(-r2*26.)+.20*exp(-r2*445.)+.13*exp(-abs(d.y)*215.-abs(d.x)*10.);}',
      'void main(){vec3 c=texture2D(image,coord).rgb;vec3 a=texture2D(image,coord+pixel*vec2(1.3,0)).rgb;vec3 b=texture2D(image,coord-pixel*vec2(1.3,0)).rgb;',
      'vec3 d=texture2D(image,coord+pixel*vec2(0,1.3)).rgb;vec3 e=texture2D(image,coord-pixel*vec2(0,1.3)).rgb;',
      'float outline=smoothstep(.052,.24,max(max(lum(a),lum(b)),max(lum(d),lum(e)))-lum(c));',
      'c=radialColor(image,coord,vec4(0.,0.,1.,1.),pixel,vec2(.5),shutter,c);c*=1.-outline*.31*(1.-boostEdge(coord)*min(shutter*6.,.9));',
      'vec3 glare=vec3(0.);for(int i=0;i<4;i++){float an=float(i)*1.5708+.38;vec3 q=texture2D(image,coord+vec2(cos(an),sin(an))*pixel*4.).rgb;glare+=q*smoothstep(.64,1.,lum(q));}',
      'c=(c+glare*.045)*exposure;vec3 warm=vec3(1.,.72,.40);',
      'c+=warm*flux.x*lens(coord,sunUv)+hotColor*flux.y*lens(coord,hotUv);',
      'vec2 ghost=(coord-mix(sunUv,vec2(.5),1.42))*vec2(pixel.y/pixel.x,1.);float gr=length(ghost);',
      'c+=vec3(.32,.60,.56)*flux.x*.012*exp(-abs(gr-.034)*76.);',
      'c=max(vec3(0.),(c-.13)*1.035+.13);float edge=dot(coord-.5,coord-.5);c*=1.-.12*edge;',
      'gl_FragColor=vec4(c,1.);','#include <colorspace_fragment>','}'].join('\n')});
    const geometry=new T.PlaneGeometry(2,2);
    this.scene=new T.Scene();this.scene.add(new T.Mesh(geometry,shader));this.camera=new T.Camera();this.uniforms=shader.uniforms;
    const copy=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:shader.uniforms,vertexShader:shader.vertexShader,
      fragmentShader:['uniform sampler2D image;uniform vec2 pixel;uniform float shutter;varying vec2 coord;',radialGather(6),
        'void main(){vec3 c=radialColor(image,coord,vec4(0.,0.,1.,1.),pixel,vec2(.5),shutter,texture2D(image,coord).rgb);',
        'gl_FragColor=vec4(c,1.);','}'].join('\n')});
    this.fast=new T.Scene();this.fast.add(new T.Mesh(geometry,copy));
  }
  resize(w,h){if(this.target.width!==w||this.target.height!==h)this.target.setSize(w,h);this.uniforms.pixel.value.set(1/w,1/h);}
  drawScaled(renderer,scene,camera,amount){
    const {width,height}=this.target;
    if(!this.scaled){
      // sRGB storage preserves the display-space shadows and the low tier's antialiased contour.
      this.scaled=new T.WebGLRenderTarget(width,height,{colorSpace:T.SRGBColorSpace,samples:Math.min(2,renderer.capabilities.maxSamples)});
      const shader=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:this.uniforms,
        vertexShader:this.fast.children[0].material.vertexShader,
        fragmentShader:['uniform sampler2D image;uniform vec2 pixel;uniform float shutter;varying vec2 coord;',radialGather(6),
          'void main(){vec3 c=texture2D(image,coord).rgb;',
          'if(shutter>0.)c=radialColor(image,coord,vec4(0.,0.,1.,1.),pixel,vec2(.5),shutter,c);',
          'gl_FragColor=vec4(c,1.);','#include <colorspace_fragment>','}'].join('\n')});
      this.present=new T.Scene();this.present.add(new T.Mesh(this.fast.children[0].geometry,shader));
    }
    if(width!==this.scaled.width||height!==this.scaled.height)this.scaled.setSize(width,height);
    this.uniforms.image.value=this.scaled.texture;this.uniforms.shutter.value=amount*.238;
    renderer.setRenderTarget(this.scaled);renderer.render(scene,camera);
    // The scene's materials are already toned; this copy only stretches them.
    const tone=renderer.toneMappingExposure;renderer.toneMappingExposure=1;
    renderer.setRenderTarget(null);renderer.render(this.present,this.camera);
    renderer.toneMappingExposure=tone;
  }
  draw(renderer,scene,camera,optics,amount=0,fast=false){
    // A smaller framebuffer copy crops the lower left of the screen. Keep
    // the full frustum and the same sampling grid as the preceding frame.
    if(fast&&(this.target.width!==renderer.domElement.width||this.target.height!==renderer.domElement.height)){
      return this.drawScaled(renderer,scene,camera,amount);
    }
    const u=this.uniforms;u.sunUv.value.copy(optics.sunUv);u.hotUv.value.copy(optics.hotUv);u.hotColor.value.copy(optics.hotColor);
    u.flux.value.set(optics.sunFlux,optics.hotFlux);u.exposure.value=optics.exposure;
    u.shutter.value=amount*.238;
    if(fast){
      // Copy resolved display RGB on the GPU. The protected centre retains native antialiasing, additive light and colour encoding.
      const {width,height}=this.target;
      if(this.display?.image.width!==width||this.display?.image.height!==height){
        this.display?.dispose();this.display=new T.FramebufferTexture(width,height);this.display.minFilter=this.display.magFilter=T.LinearFilter;
      }
      renderer.setRenderTarget(null);renderer.render(scene,camera);renderer.copyFramebufferToTexture(this.display);
      u.image.value=this.display;renderer.render(this.fast,this.camera);return;
    }
    u.image.value=this.target.texture;
    renderer.setRenderTarget(this.target);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(this.scene,this.camera);
  }
}
