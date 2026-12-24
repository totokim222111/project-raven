import test from 'node:test';import assert from 'node:assert/strict';
globalThis.document??={createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>{}})}),createElementNS:()=>({addEventListener(){}})};
const {nightfall}=await import('../dist/src/raven/leg28/scenery.mjs');
const world=()=>{
  const drawRange={start:0,count:600};
  return {uniforms:{clearing:{value:0}},rain:{visible:true,userData:{},geometry:{index:{count:600},drawRange,setDrawRange(start,count){drawRange.start=start;drawRange.count=count;}}}};
};
const play=(step,run,seconds)=>{for(let i=0;i<seconds*60;i++){run.time+=1/60;step(run);}};
test('chapter 28: the ceiling opens and the rain stops once the fourteenth light is out and the fight is over',()=>{
  const env=world(),step=nightfall(env),run={time:3,units:[],route:{branch:'sovereign',step:{}}};
  play(step,run,30);assert.equal(env.uniforms.clearing.value,0,'nothing opens before the last fight');
  run.units=[{type:'neon'}];play(step,run,40);
  assert.ok(env.uniforms.clearing.value>.2&&env.uniforms.clearing.value<.35,'the ceiling thins during the fight');assert.equal(env.rain.visible,true);
  run.route.step={observe:true};play(step,run,2);
  assert.ok(env.uniforms.clearing.value>.95,'open while the closing line is spoken');assert.equal(env.rain.visible,false);assert.equal(env.rain.userData.enabled,false);
});
test('chapter 28: the other ways keep their ceiling and their rain',()=>{
  for(const branch of ['frontier','true-agi']){
    const env=world(),step=nightfall(env),run={time:0,units:[{type:'neon'}],route:{branch,step:{observe:true}}};
    play(step,run,10);assert.equal(env.uniforms.clearing.value,0);assert.equal(env.rain.visible,true);
  }
});
