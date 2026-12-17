import test from 'node:test';
import assert from 'node:assert/strict';
import {attachStereoSession,alignStereoViews,stereoCorrections,stereoViewerPose} from '../dist/src/render/xr-budget.mjs';
import {XRGovernor} from '../dist/src/render/perf-governor.mjs';
import {ArrayCamera,PerspectiveCamera,Vector4} from '../dist/vendor/three.module.js';

test('Quest standalone prefers the browser stereo layer and restores constructors on success and failure',async()=>{
  class Binding {createProjectionLayer(){}}
  class Layer {constructor(session,context,options){this.init=options}}
  const runtime={navigator:{userAgent:'Android Quest 2 OculusBrowser/34.0'},XRWebGLBinding:Binding,XRWebGLLayer:Layer};
  const gl={},session={};let fail=false;
  const renderer={getContext:()=>gl,xr:{async setSession(s){
    assert.equal(s,session);
    assert.equal('createProjectionLayer' in runtime.XRWebGLBinding.prototype,false);
    const base=new runtime.XRWebGLLayer(s,gl,{antialias:true});
    assert.equal(base.init.ignoreDepthValues,true);
    assert.equal(base.init.antialias,true);
    if(fail)throw Error('fixture');
    return s;
  }}};
  assert.equal(await attachStereoSession(renderer,session,runtime,true),session);
  assert.equal(runtime.XRWebGLBinding,Binding);assert.equal(runtime.XRWebGLLayer,Layer);
  fail=true;await assert.rejects(attachStereoSession(renderer,session,runtime,true),/fixture/);
  assert.equal(runtime.XRWebGLBinding,Binding);assert.equal(runtime.XRWebGLLayer,Layer);
});
test('stereo repair uses the current view per eye, including asymmetric viewports and recenter',()=>{
  const eyes=[new PerspectiveCamera(),new PerspectiveCamera()],pair=new ArrayCamera(eyes);
  const views=eyes.map((e,i)=>{
    e.viewport=new Vector4();e.position.x=i===0?-.032:.032;e.updateMatrix();
    return {eye:i?'right':'left',transform:{matrix:Float32Array.from(e.matrix.elements)},
      projectionMatrix:Float32Array.from(e.projectionMatrix.elements),rect:{x:i?983:0,y:3,width:i?991:983,height:900}};
  });
  const layer={getViewport:v=>v.rect};
  const xr={getBaseLayer:()=>layer,getCamera:()=>pair,getReferenceSpace:()=>({})};
  alignStereoViews(xr,views);const n=stereoCorrections(xr);
  assert.equal(alignStereoViews(xr,views),0);
  eyes[1].matrix.copy(eyes[0].matrix);eyes[1].viewport.copy(eyes[0].viewport);
  eyes[1].projectionMatrix.elements[8]=.4;
  assert.equal(alignStereoViews(xr,views),7);assert.equal(stereoCorrections(xr),n+1);
  assert.deepEqual(eyes[1].viewport.toArray(),[983,3,991,900]);
  assert.equal(eyes[1].matrix.elements[12],views[1].transform.matrix[12]);
  assert.equal(eyes[1].projectionMatrix.elements[8],views[1].projectionMatrix[8]);
  views[0].transform.matrix[12]=7;views[1].transform.matrix[12]=7.064;
  const pose={views};
  assert.equal(stereoViewerPose({xr},{getViewerPose:()=>pose}),pose);
  assert.equal(pair.position.x,7);assert.equal(eyes[1].position.x,views[1].transform.matrix[12]);
  for(const list of [[],[views[0]],[views[0],views[0]]])
    assert.equal(stereoViewerPose({xr},{getViewerPose:()=>({views:list})}),null);
  assert.equal(stereoViewerPose({xr},{getViewerPose:()=>null}),null);
});
test('repeated missed intervals trigger relief even below 8% average, one miss does not, 72Hz recovers',()=>{
  const g=new XRGovernor(true);
  const tick=(n,gap=Infinity)=>{for(let i=1;i<=n;i++)g.sample((i%gap===0?2:1)/72,72);};
  tick(120);g.sample(2/72,72);tick(120);assert.equal(g.relief,0);
  tick(180,16);assert.ok(g.avgMs<1.08*1000/72);assert.ok(g.relief>0);
  tick(72*21);assert.equal(g.relief,0);
  g.reset();tick(200,20);assert.ok(g.relief<=1);
});
