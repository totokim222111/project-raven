// Observe only the application's XR animation callback. The runtime can use the
// same context for compositing after that callback returns.
export function observeXRSubmission(renderer, hooks = {}) {
  const gl = renderer.getContext(), undo = [];
  let frame, xrBuffer, lastEye, object, draws, finalDiscard, delayed;
  function wrap(owner, name, before) {
    const original = owner[name];
    if (typeof original !== 'function') return;
    const own = Object.hasOwn(owner, name);
    owner[name] = function (...args) {
      if (frame) before(...args);
      return original.apply(this, args);
    };
    undo.push(() => { if (own) owner[name] = original; else delete owner[name]; });
  }
  function record(call, detail) {
    if (!draws) return;
    frame.events.push({call, eye:lastEye, pass:frame.renders, object, detail,afterDraw:draws});
  }
  wrap(renderer, 'render', () => {
    frame.renders++;
    if (!draws && renderer.getRenderTarget()?.isXRRenderTarget)
      xrBuffer=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
  });
  // The viewport is selected before Three invokes the first right-eye material
  // or object hook. Inject the test delay there, including its clock reads.
  function count(call,side=lastEye){
    const key=frame.renders+'/'+(side<0?'prep':side===0?'L':'R');
    const pass=frame.calls[key]??={};
    pass[call]=(pass[call]??0)+1;
  }
  wrap(gl,'viewport',(x,y,w,h)=>{
    const eyes=renderer.xr.getCamera().cameras;
    const side=eyes.findIndex(({viewport:v})=>v&&x===v.x&&y===v.y&&w===v.z&&h===v.w);
    if(hooks.eye && draws && lastEye===0 && side===1){
      hooks.eye(1,0);delayed=true;
    }
    lastEye=side;count('viewport');
  });
  for(const name of ['bufferData','bufferSubData','scissor','clear'])wrap(gl,name,()=>count(name));
  wrap(renderer, 'renderBufferDirect', (camera, scene, geometry, material, mesh) => {
    const side = renderer.xr.getCamera().cameras.indexOf(camera);
    if (side !== lastEye && !(side===1 && delayed)) hooks.eye?.(side, lastEye);
    delayed=false;
    lastEye = side;
    object = mesh.name || mesh.type;
  });
  for (const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
    wrap(gl, name, () => {
      if (!draws && (xrBuffer===undefined || gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)!==xrBuffer)) return;
      draws++;
      finalDiscard = null;
    });
  }
  for (const name of ['texImage2D','texSubImage2D','texImage3D','texSubImage3D','texStorage2D','texStorage3D',
    'copyTexImage2D','copyTexSubImage2D','copyTexSubImage3D','compressedTexImage2D','compressedTexSubImage2D',
    'compressedTexImage3D','compressedTexSubImage3D','generateMipmap','readPixels','compileShader','linkProgram','clear']) {
    const transfer=/^(tex(Sub)?Image|compressedTex|copyTex)/.test(name);
    wrap(gl, name, (...args) => {
      if(draws)record(name, name==='clear'?args[0]:name==='texStorage2D'?args.slice(2,5):undefined);
      if (draws && hooks.upload && transfer)
        hooks.upload(gl,xrBuffer,args.at(-1));
    });
  }
  wrap(gl, 'bindFramebuffer', (target, buffer) => {
    if (!draws || buffer === xrBuffer) return;
    record('bindFramebuffer',target);
    hooks.discard?.(gl,xrBuffer);
  });
  wrap(gl, 'invalidateFramebuffer', (target, attachments) => {
    if (!draws) return;
    const binding = target === gl.READ_FRAMEBUFFER ? gl.READ_FRAMEBUFFER_BINDING : gl.DRAW_FRAMEBUFFER_BINDING;
    const isDepth = a =>
      a === gl.DEPTH_ATTACHMENT || a === gl.DEPTH_STENCIL_ATTACHMENT || a === gl.STENCIL_ATTACHMENT ||
      (xrBuffer === null && (a === gl.DEPTH || a === gl.STENCIL));
    const local = gl.getParameter(binding) === xrBuffer;
    record('invalidateFramebuffer',Array.from(attachments));
    if (local && attachments.some(isDepth)) {
      if(attachments.every(isDepth))finalDiscard=frame.events.at(-1);
      hooks.discard?.(gl,xrBuffer);
    }
  });
  return {
    begin() { frame = {renders:0, events:[],calls:{}}; xrBuffer=undefined; draws=0; finalDiscard=null; delayed=false; lastEye = -1; object = ''; },
    end() {
      const result = frame;
      frame = null;
      result.finalDiscards=Number(finalDiscard?.eye===1 && finalDiscard.pass===result.renders && result.events.at(-1)===finalDiscard);
      if (result.finalDiscards) result.events.pop();
      result.post=result.events.filter(e=>e.afterDraw===draws);
      return result;
    },
    dispose() { frame = null; for (const restore of undo.reverse()) restore(); }
  };
}
