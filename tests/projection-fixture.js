// IWER's desktop device supplies poses and a base layer. Exercise r187's other
// attachment path with real WebGL textures, keeping the emulator's pose loop.
function installProjectionFixture() {
  const update=XRSession.prototype.updateRenderState;
  const layers=new WeakMap();
  window.projectionRequests=[];
  XRSession.prototype.updateRenderState=function(state) {
    const base=layers.get(state.layers?.[0]);
    return update.call(this,base?{baseLayer:base}:state);
  };
  window.XRWebGLBinding=class extends XRWebGLBinding {
    constructor(session,gl){super(session,gl);this.session=session;this.gl=gl;}
    createProjectionLayer(init){
      const gl=this.gl;
      const base=new XRWebGLLayer(this.session,gl,{framebufferScaleFactor:1,depth:true});
      // IWER resizes its canvas after session entry. The projection textures
      // keep their allocated size, so their subimages must use that same size.
      const scale=init.scaleFactor??1;
      const width=2*Math.max(1,Math.round(base.framebufferWidth*scale/2));
      const height=Math.max(1,Math.round(base.framebufferHeight*scale));
      const saved=gl.getParameter(gl.TEXTURE_BINDING_2D);
      const allocate=format=>{
        const texture=gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texStorage2D(gl.TEXTURE_2D,1,format,width,height);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
        return texture;
      };
      this.color=allocate(init.colorFormat);
      this.depth=init.depthFormat?allocate(init.depthFormat):null;
      gl.bindTexture(gl.TEXTURE_2D,saved);
      const layer={textureWidth:width,textureHeight:height,ignoreDepthValues:!this.depth,fixedFoveation:0};
      layers.set(layer,base);projectionRequests.push(init);
      this.session.addEventListener('end',()=>{gl.deleteTexture(this.color);gl.deleteTexture(this.depth);},{once:true});
      return layer;
    }
    getViewSubImage(layer,view){
      const width=layer.textureWidth/2;
      const viewport={x:view.eye==='right'?width:0,y:0,width,height:layer.textureHeight};
      return {viewport,colorTexture:this.color,depthStencilTexture:this.depth};
    }
  };
}
