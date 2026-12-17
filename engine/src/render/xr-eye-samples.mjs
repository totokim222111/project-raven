import {layerSettings} from './xr-budget.mjs';

const side=64, degrees=180/Math.PI;
export function eyeAngles(m){
  return [(1-m[8])/m[0],(1+m[8])/m[0],(1+m[9])/m[5],(1-m[9])/m[5]]
    .map(t=>Math.round(Math.atan(t)*degrees*10)/10);
}
export function sessionInfo(r,frame,pose=frame.getViewerPose(r.xr.getReferenceSpace())){
  const xr=r.xr,session=frame.session,layer=xr.getBaseLayer(),gl=r.getContext();
  const target=r.getRenderTarget();
  if(!layer||pose?.views.length!==2)return null;
  const views=Array.from(pose.views),cameras=xr.getCamera().cameras;
  const debug=gl.getExtension('WEBGL_debug_renderer_info');
  const projection='textureWidth' in layer,info=layerSettings.get(layer);
  const p=views.map(v=>v.transform.position);
  const sub=projection?views.map(v=>xr.getBinding().getViewSubImage(layer,v)):null;
  const extensions=r.extensions.enabledXR?.()??[];
  if(debug)extensions.push('WEBGL_debug_renderer_info');
  if(gl.getExtension('EXT_disjoint_timer_query_webgl2'))extensions.push('EXT_disjoint_timer_query_webgl2');
  return {layer:projection?'projection':'base',ignoreDepthValues:layer.ignoreDepthValues??null,
    colorLayout:sub?(sub[0].colorTexture===sub[1].colorTexture?'shared':'separate'):'framebuffer',
    imageIndices:sub?.map(v=>v.imageIndex??null)??null,
    depthFormat:info?.depthFormat??null,localDepthBits:gl.getParameter(gl.DEPTH_BITS),
    resolveDepth:target?.resolveDepthBuffer??null,samples:gl.getParameter(gl.SAMPLES),
    targetSamples:projection?target?.samples:null,antialias:projection?null:layer.antialias,
    foveation:layer.fixedFoveation??null,rate:session.frameRate??null,scale:info?.scale??null,
    framebuffer:projection?[layer.textureWidth,layer.textureHeight]:[layer.framebufferWidth,layer.framebufferHeight],
    eyes:views.map((v,i)=>({eye:v.eye,viewport:cameras[i].viewport.toArray(),fov:eyeAngles(v.projectionMatrix)})),
    ipdMm:Math.round(10000*Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y,p[0].z-p[1].z))/10,
    gpu:gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
    extensions,available:gl.getSupportedExtensions()?.filter(s=>/multiview|multisampl/i.test(s))??[],
    multisampledRTT:projection&&target.samples>0&&extensions.includes('WEBGL_multisampled_render_to_texture')&&
      r.properties.get(target).__useRenderToTexture!==false,drawPath:'two viewports',supportedRates:Array.from(session.supportedFrameRates??[])};
}

// Copy the actual submitted color after the last eye, within the active XRFrame.
// A multisampled framebuffer must resolve 1:1 before a scaled WebGL2 blit.
export class EyeSampler{
  constructor(gl,size=side){this.gl=gl;this.side=size;this.targets=[];this.pixels=new Uint8Array(2*size*size*4);}
  target(index,w,h){
    const g=this.gl,old=this.targets[index];
    if(old?.w===w&&old.h===h)return old.fb;
    if(old){g.deleteFramebuffer(old.fb);g.deleteRenderbuffer(old.rb);}
    const fb=g.createFramebuffer(),rb=g.createRenderbuffer();
    this.targets[index]={fb,rb,w,h};
    g.bindRenderbuffer(g.RENDERBUFFER,rb);g.renderbufferStorage(g.RENDERBUFFER,g.RGBA8,w,h);
    g.bindFramebuffer(g.DRAW_FRAMEBUFFER,fb);
    g.framebufferRenderbuffer(g.DRAW_FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.RENDERBUFFER,rb);
    if(g.checkFramebufferStatus(g.DRAW_FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('표본 버퍼 불완전');
    return fb;
  }
  read(r,views){
    const g=this.gl,side=this.side,layer=r.xr.getBaseLayer(),cameras=r.xr.getCamera().cameras;
    const eyes=['left','right'].map(side=>cameras[views.findIndex(v=>v.eye===side)]);
    if(eyes.some(e=>!e))throw Error('양안 뷰 없음');
    const read=g.getParameter(g.READ_FRAMEBUFFER_BINDING),draw=g.getParameter(g.DRAW_FRAMEBUFFER_BINDING);
    const rb=g.getParameter(g.RENDERBUFFER_BINDING),clip=g.isEnabled(g.SCISSOR_TEST);
    const pack=g.getParameter(g.PIXEL_PACK_BUFFER_BINDING);
    try{
      g.disable(g.SCISSOR_TEST);g.bindBuffer(g.PIXEL_PACK_BUFFER,null);
      const reduced=this.target(0,side*2,side);
      const projection='textureWidth' in layer;
      if(projection)this.sourceFB??=g.createFramebuffer();
      let source=projection?this.sourceFB:layer.framebuffer;
      if(source===undefined)throw Error('XR 색상 버퍼 없음');
      g.bindFramebuffer(g.FRAMEBUFFER,source);
      if(source===null){
        // Some base layers expose the canvas default buffer. Its implementation
        // color format may differ from RGBA8, making an MSAA blit illegal.
        const w=layer.framebufferWidth,h=layer.framebufferHeight;
        if(this.atlas?.length!==w*h*4)this.atlas=new Uint8Array(w*h*4);
        g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,this.atlas);
        const err=g.getError();if(err!==g.NO_ERROR)throw Error('기본 XR 버퍼 읽기 GL '+err);
        for(let i=0;i<2;i++){
          const v=eyes[i].viewport;
          for(let y=0;y<side;y++)for(let x=0;x<side;x++){
            const src=(Math.floor(v.y+(y+.5)*v.w/side)*w+Math.floor(v.x+(x+.5)*v.z/side))*4;
            const dst=(y*side*2+i*side+x)*4;
            for(let k=0;k<4;k++)this.pixels[dst+k]=this.atlas[src+k];
          }
        }
        return this.pixels;
      }
      if(!projection&&g.getParameter(g.SAMPLES)>0){
        // WebGL2 requires identical source and destination bounds for MSAA,
        // including the origin of the right eye. Resolve the atlas only once.
        const w=layer.framebufferWidth??layer.textureWidth,h=layer.framebufferHeight??layer.textureHeight;
        const resolved=this.target(1,w,h);g.bindFramebuffer(g.DRAW_FRAMEBUFFER,resolved);
        g.blitFramebuffer(0,0,w,h,0,0,w,h,g.COLOR_BUFFER_BIT,g.NEAREST);
        source=resolved;
      }
      for(let i=0;i<2;i++){
        const {x,y,z:w,w:h}=eyes[i].viewport;
        g.bindFramebuffer(g.READ_FRAMEBUFFER,source);
        if(projection){
          // Read the runtime's submitted subimage, even if the compositor has
          // allocated different textures/slices for left and right views.
          const v=views.find(v=>v.eye===(i===0?'left':'right'));
          const sub=r.xr.getBinding().getViewSubImage(layer,v);
          if(layer.textureArrayLength>1)g.framebufferTextureLayer(g.READ_FRAMEBUFFER,g.COLOR_ATTACHMENT0,sub.colorTexture,0,sub.imageIndex);
          else g.framebufferTexture2D(g.READ_FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,sub.colorTexture,0);
          if(g.checkFramebufferStatus(g.READ_FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('XR 색상 연결 불완전');
        }
        g.bindFramebuffer(g.DRAW_FRAMEBUFFER,reduced);
        g.blitFramebuffer(x,y,x+w,y+h,i*side,0,(i+1)*side,side,g.COLOR_BUFFER_BIT,g.LINEAR);
      }
      g.bindFramebuffer(g.READ_FRAMEBUFFER,reduced);
      g.readPixels(0,0,2*side,side,g.RGBA,g.UNSIGNED_BYTE,this.pixels);
      const err=g.getError();
      if(err!==g.NO_ERROR)throw Error('XR 읽기 GL '+err);
      return this.pixels;
    }finally{
      if(this.sourceFB){
        g.bindFramebuffer(g.READ_FRAMEBUFFER,this.sourceFB);
        g.framebufferTexture2D(g.READ_FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,null,0);
      }
      g.bindFramebuffer(g.READ_FRAMEBUFFER,read);g.bindFramebuffer(g.DRAW_FRAMEBUFFER,draw);
      g.bindRenderbuffer(g.RENDERBUFFER,rb);g.bindBuffer(g.PIXEL_PACK_BUFFER,pack);
      if(clip)g.enable(g.SCISSOR_TEST);
    }
  }
  dispose(){for(const {fb,rb} of this.targets){this.gl.deleteFramebuffer(fb);this.gl.deleteRenderbuffer(rb);}
    this.gl.deleteFramebuffer(this.sourceFB??null);this.targets=[];}
}

export function measureEyes(rgba,previous,size=side){
  const eyes=[];
  for(let eye=0;eye<2;eye++){
    const luma=new Float32Array(size*size);let sum=0,squares=0,edge=0;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const n=y*size+x,i=(y*size*2+eye*size+x)*4;
      const value=Math.fround(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2]);
      luma[n]=value;
      if(x)edge+=Math.abs(value-luma[n-1]);
      if(y)edge+=Math.abs(value-luma[n-size]);
      if(previous){const delta=value-previous[eye][n];sum+=delta;squares+=delta*delta;}
    }
    eyes.push({luma,mean:sum/luma.length,square:squares/luma.length,edge:edge/(2*size*(size-1))});
  }
  return eyes;
}
