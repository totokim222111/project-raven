import assert from 'node:assert/strict';
import test from 'node:test';
import {installMobileWake} from '../dist/src/raven/mobile-wake.mjs';
function app(){
  const win=new EventTarget(),doc=new EventTarget();
  const ctx=Object.assign(new EventTarget(),{state:'running',currentTime:1,resumes:0,
    async resume(){this.resumes++;this.state='running';this.currentTime+=.1;},
    async suspend(){this.state='suspended';}});
  const score={starts:0,visibility(v){this.hidden=v;},ensure(){if(!this.hidden)this.starts++;}};
  const sound={ctx,score,muted:false};
  installMobileWake(sound,win,doc);
  sound.wakeMobile();
  const signal=name=>win.dispatchEvent(new Event(name));
  return {win,doc,ctx,score,sound,signal};
}
test('Background audio survives repeated suspended and interrupted returns',async()=>{
  const {signal,sound,ctx,score}=app();
  for(let i=0;i<8;i++){
    signal('pagehide');ctx.state=i%2?'interrupted':'suspended';signal('pageshow');await Promise.resolve();
    assert.equal(ctx.state,'running');assert.equal(score.hidden,false);assert.equal(sound.muted,false);
  }
  assert.equal(ctx.resumes,8);signal('pagehide');
});
test('A pending WebKit resume cannot consume the next real touch',async()=>{
  const {ctx,signal}=app();signal('pagehide');ctx.state='interrupted';
  const resume=ctx.resume;
  ctx.resume=()=>new Promise(()=>{});
  signal('pageshow');ctx.resume=resume;
  signal('touchend');await Promise.resolve();assert.equal(ctx.state,'running');signal('pagehide');
});
test('An intentional mute survives an app switch',()=>{
  const {ctx,sound,signal}=app();sound.muted=true;ctx.state='suspended';
  signal('pagehide');signal('pageshow');signal('pointerup');
  assert.equal(ctx.resumes,0);assert.equal(sound.muted,true);
});
test('A stalled running clock is recovered only once on the visible page',async()=>{
  const {ctx,signal}=app();signal('pagehide');signal('pageshow');
  await new Promise(resolve=>setTimeout(resolve,600));assert.equal(ctx.resumes,1);signal('pagehide');
});
