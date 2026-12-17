// Native GL calls bypass the observer so injected depth loss is never counted
// as an application clear. Preserve the exact WebGL state tracked by Three.
function installTileGPU(observe) {
  window.tileSubmission = renderer => {
    const gl = renderer.getContext();
    const native = WebGL2RenderingContext.prototype;
    let gaps = 0, discards = 0;
    function discard(gl, xrBuffer) {
      if (window.tileLoss === false) return;
      const buffer = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
      const mask = gl.getParameter(gl.DEPTH_WRITEMASK);
      const clear = gl.getParameter(gl.DEPTH_CLEAR_VALUE);
      const scissor = gl.isEnabled(gl.SCISSOR_TEST);
      native.bindFramebuffer.call(gl,gl.DRAW_FRAMEBUFFER,xrBuffer);
      gl.disable(gl.SCISSOR_TEST);gl.depthMask(true);gl.clearDepth(1);
      native.clear.call(gl,gl.DEPTH_BUFFER_BIT);
      gl.clearDepth(clear);gl.depthMask(mask);
      if (scissor) gl.enable(gl.SCISSOR_TEST);
      native.bindFramebuffer.call(gl,gl.DRAW_FRAMEBUFFER,buffer);
      discards++;
    }
    const watch = observe(renderer,{
      eye(side,prev) {
        if (side !== 1 || prev !== 0) return;
        const until = performance.now()+5;
        while (performance.now()<until) { /* emulate left-eye submission time */ }
        gaps++;
      },
      discard,
      // Stress model: every mid-draw texture transfer can spill tile depth.
      // Canvas uploads can use an internal FBO that JavaScript cannot observe.
      upload:discard
    });
    return {...watch,begin(){gaps=discards=0;watch.begin();},end() { return {...watch.end(),gaps,discards}; }};
  };
}
