import * as T from 'three';
import {titleInstructions,flightHint} from './dispatch.mjs';
import {returning} from './season.mjs';
import {HangarPointers,HangarSurface} from '../render/hangar-pointer.mjs';
import {frontEpoch,frontYaw} from '../render/xr-front.mjs';

const bright='#e8fbf7',cyan='#83e5d8',quiet='#8fb0ae',amber='#ffc17a';
const smooth=t=>t*t*(3-2*t);
const clamp=t=>Math.min(1,Math.max(0,t));
const radians=n=>n*Math.PI/180;
const holdMs=600;
const bootCues=[[1.2,'actuator'],[2.2,'step'],[3.6,'select'],
  [6.2,'armLock'],[6.34,'armLock'],[6.48,'armLock'],[6.62,'armLock'],[7.6,'move'],
  [8.6,'step'],[10.4,'fieldReady'],[10.8,'radio'],[12.03,'fieldReady']];
const calls=[[1.20,'portHorn'],[2.65,'portBell'],[5.55,'portHorn'],[6.65,'launchLatch'],[7.61,'actuator'],[8.59,'launchDoor'],[9.98,'armLock'],[11.58,'select']];
const bitAt=t=>t<.3?'confirm':t<1.2?'dim':t<12.03?'hudBoot':t<12.9?'wake':'handoff';
const panelFill='rgba(13,26,33,.88)';

function art(svg){
  return {box:svg.viewBox.baseVal,paths:[...svg.querySelectorAll('path')].map(p=>({
    line:new Path2D(p.getAttribute('d')),length:p.getTotalLength(),width:Number(p.getAttribute('stroke-width')),
    small:p.closest('#rv-project')!==null,eye:p.getAttribute('fill')==='currentColor'
  }))};
}
function trace(c,art,x,y,width,elapsed,glow=8){
  const {box,paths}=art,scale=width/box.width;
  c.save();c.translate(x,y);c.scale(scale,scale);c.translate(-box.x,-box.y);
  c.strokeStyle=c.fillStyle=bright;c.lineJoin='miter';c.miterLimit=1.5;
  c.shadowColor=cyan;c.shadowBlur=glow;
  for(const [i,p] of paths.entries()){
    const duration=p.small?.26:.42,lag=p.small?.04*i:.07*Math.max(0,i-8);
    const f=clamp((elapsed-lag)/duration);
    if(!f)continue;
    c.lineWidth=p.width;c.setLineDash(f<1?[p.length*f,p.length]:[]);
    if(p.eye)c.fill(p.line);else c.stroke(p.line);
  }
  c.restore();
}
function layer(width,height,px,py){
  const canvas=document.createElement('canvas');canvas.width=px;canvas.height=py;
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.minFilter=T.LinearFilter;map.generateMipmaps=false;
  const mesh=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,toneMapped:false,side:T.FrontSide
  }));
  mesh.renderOrder=35;mesh.frustumCulled=false;
  return {mesh,canvas,c:canvas.getContext('2d'),map};
}
function position(mesh,distance,x,y){
  mesh.position.set(distance*Math.tan(radians(x)),distance*Math.tan(radians(y)),-distance);
}
function text(c,line,x,y,size,color=bright,weight=650,align='left',maxWidth){
  c.font=weight+' '+size+'px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans CJK KR",sans-serif';
  c.fillStyle=color;c.textAlign=align;
  if(maxWidth==null)c.fillText(line,x,y);else c.fillText(line,x,y,maxWidth);
}
function wrap(c,line,size,width){
  c.font='500 '+size+'px "Malgun Gothic","Noto Sans CJK KR",sans-serif';
  const lines=[];
  for(const char of line){
    const last=lines.at(-1)??'';
    if(!lines.length||char==='\n'||c.measureText(last+char).width>width)lines.push(char==='\n'?'':char);
    else lines[lines.length-1]+=char;
  }
  return lines;
}
const summaries=s=>s?[
  Math.max(1,Math.ceil(s.chapter/6))+'막 · '+s.chapter+'장  '+s.title,
  '다음 의뢰  '+s.next,
  s.credits+' CR · '+s.b+' B · '+s.loop+'회차 · '+s.time
]:[];

export class TitleFlight{
  constructor({root,sound,flow,saveToken,summary,hasBackup,start,proceed,openSettings,enterXR,changeSave}){
    Object.assign(this,{root,sound,flow,saveToken,summary,hasBackup,start,proceed,openSettings,enterXR,changeSave});
    this.menu=['continue','new','replay','settings'];this.focus='new';this.xr=false;this.active=false;
    this.motion=matchMedia('(prefers-reduced-motion: reduce)');
    this.mark=art(root.querySelector('.raven-title-mark'));
    this.emblem=art(root.querySelector('.raven-title-emblem'));
    this.boot=document.getElementById('raven-boot');
    const transfer=root.querySelector('.return-transfer');
    if(transfer){
      this.transfer=transfer;transfer.dataset.titleAction='transfer';
      transfer.href=returning?'./?archive=1':'./';
      transfer.textContent=returning?'이전 캠페인':'회송선으로';
      try{transfer.hidden=returning&&localStorage.getItem('project-raven.campaign30.v1')===null;}catch{}
    }
    this.fieldCard=new T.Group();
    this.side=layer(1.89,1.06,384,216);this.reverse=layer(1.89,1.06,384,216);
    this.reverse.mesh.rotation.y=Math.PI;this.fieldCard.add(this.side.mesh,this.reverse.mesh);
    this.side.mesh.position.z=.002;this.reverse.mesh.position.z=-.002;this.paintFieldCard();
    root.addEventListener('pointerover',e=>{
      const button=e.target.closest('button[data-title-action]');
      if(e.pointerType==='mouse'&&button&&this.actions().includes(button.dataset.titleAction))this.select(button.dataset.titleAction,true);
    });
    root.addEventListener('focusin',e=>{
      const action=e.target.dataset.titleAction;
      if(this.active&&this.actions().includes(action))this.select(action);
    });
    root.addEventListener('pointerdown',e=>{
      const button=e.target.closest('button[data-title-action]');
      if(!button||!this.active)return;
      const action=button.dataset.titleAction;
      if(e.pointerType==='touch'&&action!=='hold'&&e.isPrimary!==false){
        this.tap={id:e.pointerId,button,action,x:e.clientX,y:e.clientY};
        button.setPointerCapture?.(e.pointerId);
        return;
      }
      this.firstInput();
      if(!this.needsHold(action))return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);this.press(button.dataset.titleAction,'pointer');
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(event,()=>this.release('pointer'));
    root.addEventListener('pointercancel',()=>{this.tap=null;});
    root.addEventListener('pointerup',e=>{
      const tap=this.tap;
      if(!tap||tap.id!==e.pointerId)return;
      this.tap=null;
      this.lastTap={button:tap.button,at:performance.now()};
      if(!this.active||tap.button.disabled||Math.hypot(tap.x-e.clientX,tap.y-e.clientY)>22)return;
      if(tap.action==='skip'&&this.phase==='intro'){
        if(!this.pending&&this.skipAt==null){this.firstInput();this.acceptHold('skip');}
      }else this.press(tap.action);
    });
    root.addEventListener('click',e=>{
      if(e.detail&&this.lastTap?.button===e.target.closest('button')&&performance.now()-this.lastTap.at<750){
        e.preventDefault();return;
      }
      const action=e.target.closest('button[data-title-action]')?.dataset.titleAction;
      if(action&&!this.needsHold(action))this.press(action);
    });
    window.addEventListener('keydown',e=>this.key(e),true);
    window.addEventListener('keyup',e=>{if(['Enter','Space'].includes(e.code))this.release('key');},true);
    window.addEventListener('blur',()=>this.release());
  }
  syncHints(input,touch,bindings){
    const device=input.device==='pad'||input.pad?.index!=null?'pad':touch?'touch':'key';
    this.touchSkip=touch&&!this.xr;
    const line=titleInstructions(device,bindings);
    if(this.instructions===line)return;
    this.instructions=line;
    this.root.querySelector('.raven-title-controls').textContent=line;
    const tip=this.root.querySelector('.ferry-loading small');
    if(tip)tip.textContent=flightHint({episode:1},device,bindings);
  }
  progress(value){
    const el=this.root.querySelector('.ferry-loading');
    if(!el)return;
    this.loadPercent=Math.floor(100*value);
    el.querySelector('progress').value=value;
    el.querySelector('output').textContent=Math.floor(100*value)+'%';
    el.querySelector('span').textContent=value<.42?'항로 연결 중':value<.73?'부두 복원 중':'기체 준비 중';
  }
  async prepareCrossing(compact){
    try{
      const {Crossing}=await import('./inlet.mjs');
      if(!this.active)return;
      this.crossing?.close();
      return this.crossing=new Crossing(compact);
    }catch(error){console.warn('부두 장면 초기화 실패',error);}
  }
  render(view,run,dt){
    if(this.crossing){
      try{this.crossing.direct(view,this,run,dt);}
      catch(error){
        console.error('회송선 장면 표시 실패',error);
        this.detachXR();this.crossing.close();this.crossing=null;
      }
    }
    if(!this.crossing)view.draw(run,dt,dt,this.phase==='intro'&&this.age>=1.2);
    if(this.loadPercent!==100)this.progress(1);
    const screen=this.root.querySelector('.ferry-loading');if(!screen.hidden)screen.hidden=true;
  }
  show(){
    this.active=true;this.phase='title';this.started=performance.now();this.cueIndex=0;
    this.root.hidden=false;delete this.root.dataset.complete;delete this.root.dataset.background;
    this.skipAt=null;this.root.dataset.phase='title';this.root.dataset.xr=String(this.xr);
    this.refresh(true);this.boot.dataset.ready='true';
    this.root.querySelector('.ferry-reel').hidden=true;
    this.root.querySelector('.ferry-loading').hidden=!!this.crossing;
    if(this.used){this.sound.score.shade(.5,900,1);this.sound.music('title');}
    this.flow('title_ready',{stage:'title',lock:'L0',focus:this.focus});
  }
  refresh(initial=false){
    const token=this.saveToken();
    if(initial||token!==this.token){
      this.token=token;this.lines=token===null?[]:summaries(this.summary());
      const summary=this.root.querySelector('.raven-title-save');summary.replaceChildren();
      for(const [i,line] of this.lines.entries()){
        const row=document.createElement(i?'span':'b');row.textContent=line;summary.append(row);
      }
      this.root.querySelector('[data-title-action="continue"]').disabled=token===null;
      if(initial||token===null&&this.focus==='continue')this.select(token===null?'new':'continue',false,true);
    }
  }
  setXRAvailable(available){
    this.xrAvailable=available;this.root.querySelector('[data-title-action="vr"]').hidden=!available;
  }
  // MID-RELEASE: standalone headset browsers enter VR on the first press anywhere on the title
  // (a menu button pressed on purpose keeps its own meaning).
  setAutoXR(on){
    this.autoXR=on;this.root.dataset.autoxr=String(on);
    if(on&&this.active&&this.phase==='title'&&!this.xr&&!this.dialog)this.select('vr',false,true);
    if(!on||this.autoListener)return;
    this.autoListener=e=>{
      if(!this.autoXR||!this.active||this.xr||this.phase!=='title'||this.dialog||this.externalSettings||this.pending)return;
      if(e.target.closest?.('a,button[data-title-action],#panel,dialog,[role=dialog],[role=alertdialog]'))return;
      this.firstInput();this.enterXR();
    };
    window.addEventListener('click',this.autoListener,true);
  }
  setXR(value){
    this.xr=value;this.root.dataset.xr=String(value);delete this.root.dataset.complete;
    this.started=performance.now();this.select(this.token===null?'new':'continue',false,true);
    if(!value)this.detachXR();
  }
  actions(){
    if(this.dialog==='settings')return this.settingsRows?.map(row=>row.key)??[];
    if(this.dialog)return ['cancel','hold'];
    if(this.phase==='intro')return ['skip'];
    const menu=this.token===null?this.menu.filter(action=>action!=='continue'):this.menu;
    if(!this.xr&&this.transfer&&!this.transfer.hidden)return [...(this.xrAvailable?['vr']:[]),...menu,'transfer'];
    return this.xrAvailable&&!this.xr?['vr',...menu]:menu;
  }
  select(action,cue=false,domFocus=false,source=null){
    if(action==='continue'&&this.token===null)return;
    if(this.focus!==action&&cue){
      this.sound.cue('move');source?.gamepad?.hapticActuators?.[0]?.pulse(.15,20)?.catch?.(()=>{});
    }
    this.focus=action;this.root.dataset.focus=action;
    for(const b of this.root.querySelectorAll('[data-title-action]'))b.setAttribute('aria-current',String(b.dataset.titleAction===action));
    if(domFocus&&!this.xr)this.root.querySelector('[data-title-action="'+action+'"]')?.focus({preventScroll:true});
  }
  firstInput(){
    this.finishReveal();
    if(!this.used||this.sound.ctx?.state!=='running')this.sound.unlock();
    if(this.used)return;
    this.used=true;this.sound.cue('launchLatch');
    this.sound.score.shade(.50,900,1);this.sound.music('title');
  }
  finishReveal(){if(this.phase==='title')this.root.dataset.complete='true';}
  key(e){
    if(!this.active||this.xr||this.externalSettings||e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;
    const key=({ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',Escape:'back',Enter:'confirm',Space:'confirm'})[e.code];
    if(!key)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat)this.input(key,'key');
  }
  input(key,source){
    if(source==='pad'){
      if(key==='left'||key==='previousControl'||key==='section-')key='up';
      if(key==='right'||key==='nextControl'||key==='section+')key='down';
    }
    this.firstInput();
    if(this.pending)return;
    if(key==='back'){
      if(this.dialog)this.closeDialog();
      else if(this.phase==='intro')this.press('pause');
      return;
    }
    if(key==='up'||key==='down'){
      if(this.phase!=='title')return;
      const actions=this.actions(),index=actions.indexOf(this.focus);
      this.select(actions[Math.max(0,Math.min(actions.length-1,index+(key==='up'?-1:1)))],true,true);
    }
    if(key==='confirm')this.press(this.phase==='intro'?'skip':this.focus,source);
  }
  needsHold(action){return action==='hold'||action==='skip';}
  press(action,source){
    if(!this.active||this.pending)return;
    this.firstInput();
    if(action==='pause'&&this.phase==='intro'){if(this.skipAt==null)this.pause();return;}
    if(!this.actions().includes(action))return;
    this.select(action,false);
    if(this.needsHold(action)){
      if(source&&!this.hold&&!(action==='skip'&&(this.skipAt!=null))){
        this.hold={source,action,at:performance.now()};
      }
      return;
    }
    if(action==='cancel'){this.closeDialog();return;}
    if(this.dialog==='settings'){this.useSetting?.(action);return;}
    if(action==='transfer'){this.transfer.click();return;}
    if(action==='vr'){this.enterXR();return;}
    if(action==='settings'){this.openSettings();return;}
    if(action==='replay'){this.replay=true;this.confirm('new');return;}
    if(action==='new'&&this.token!==null){this.ask('new');return;}
    this.confirm(action);
  }
  ask(kind,onClose){
    this.dialog=kind;this.dialogToken=this.saveToken();this.onDialogClose=onClose;
    const sheet=this.root.querySelector('.raven-title-confirm');
    sheet.hidden=false;this.root.dataset.dialog=kind;
    sheet.querySelector('h2').textContent=kind==='restore'?'백업 되살리기':kind==='reset'?'캠페인 초기화':'새 출격';
    sheet.querySelector('p').textContent=kind==='restore'?'현재 기록을 자동 백업으로 바꿉니다.':'지금 기록 위에 처음부터 시작합니다.';
    sheet.querySelector('output').textContent=this.lines.join('\n');
    sheet.querySelector('small').textContent=kind==='restore'?'복원하면 현재 캠페인 진행이 바뀝니다.':
      '지금 기록은 자동 백업 1칸으로 옮깁니다. 이전 백업은 지워집니다. 되살리기: 설정 › 저장';
    sheet.querySelector('[data-title-action="hold"]').textContent=kind==='new'?'길게 눌러 새로 시작':'길게 눌러 확정';
    this.select('cancel',false,true);this.sound.cue('open');this.sound.cue('overload');this.release();
  }
  closeDialog(after=false){
    const restoreFocus=this.dialog==='settings'?'settings':'new';
    this.dialog=null;delete this.root.dataset.dialog;this.root.querySelector('.raven-title-confirm').hidden=true;
    this.release();this.select(restoreFocus,false,true);if(!after)this.sound.cue('hangarBack');
    const closed=this.onDialogClose;this.onDialogClose=null;closed?.(after);
  }
  release(source){
    if(source&&this.hold?.source!==source)return;
    this.hold=null;this.root.style.setProperty('--hold','0');
  }
  async acceptHold(action){
    this.release();
    if(action==='skip'){
      if(this.phase!=='intro'||this.skipAt!=null)return;
      if(this.paused)this.pause();
      this.skipAt=this.age;this.skipLight=this.brightness;
      this.run.comms.skip('t01');this.flow('intro_skip',{stage:'intro',skipped:true,skip:'S2'});return;
    }
    const kind=this.dialog;
    this.pending=true;
    const saved=await this.changeSave(this.dialogToken,kind==='restore');
    this.pending=false;
    if(!saved){this.sound.cue('hangarDenied');this.flow('save_change_failed',{stage:'title'});return;}
    this.refresh();this.closeDialog(true);
    if(kind==='new')this.confirm('new');
  }
  confirm(action){
    if(this.pending)return;
    this.sound.cue('confirm');this.pending=true;
    if(action==='new')this.start();else this.proceed();
  }
  startIntro(run){
    this.root.querySelector('[data-title-action="skip"]').textContent=this.touchSkip?'건너뛰기':'길게 눌러 건너뛰기';
    this.root.querySelector('[data-title-action="pause"]').textContent='일시정지';
    this.pending=false;this.run=run;this.phase='intro';this.root.dataset.phase='intro';this.root.dataset.paused='false';
    this.cueIndex=0;this.age=0;this.prev=null;this.bit=null;this.paused=false;this.brightness=.66;this.skipAt=null;
    this.sound.score.shade(.98,16500,.36);this.flow('intro_start',{stage:'intro',lock:'L2',runId:run.runId});
  }
  pause(){
    this.release();this.paused=!this.paused;this.root.dataset.paused=String(this.paused);
    this.run.openingPaused=this.paused;
    this.root.querySelector('[data-title-action="pause"]').textContent=this.paused?'계속':'일시정지';
    if(this.paused)this.sound.radio?.pause('story');else this.sound.resumeStory();
    if(this.paused)this.stopHum(.15);
    else if(this.age>=.3&&this.age<12.03&&this.skipAt==null)this.startHum();
    return this.paused;
  }
  startHum(){
    const {ctx,interface:bus,muted}=this.sound;
    if(!ctx||muted||this.hum)return;
    const clock=ctx.currentTime,master=ctx.createGain();
    master.gain.value=0;master.connect(bus);
    const loop=this.sound.playMachinery?.('mHangarHum',master,clock,{loop:true,gain:.42});
    if(!loop){master.disconnect();this.sound.loadMachinery?.();return;}
    master.gain.linearRampToValueAtTime(.42,clock+.6);
    this.hum={master,nodes:[loop.source]};
  }
  stopHum(seconds=1){
    if(!this.hum)return;
    const {master,nodes}=this.hum,clock=this.sound.ctx.currentTime;
    this.hum=null;
    if(master.gain.cancelAndHoldAtTime)master.gain.cancelAndHoldAtTime(clock);
    else master.gain.cancelScheduledValues(clock);
    master.gain.linearRampToValueAtTime(0,clock+seconds);
    for(const node of nodes)try{node.stop(clock+seconds+.02);}catch{}
    nodes[0].onended=()=>master.disconnect();
  }
  tick(stamp,finish){
    const tb=this.hold?.source?.gamepad?.buttons?.[0];
    if(this.xr&&typeof this.hold?.source==='object'&&!(tb?.pressed||(tb?.value??0)>=.55))this.release();
    if(!this.xr&&this.hold?.source==='pad'&&!this.padPressed?.())this.release('pad');
    if(this.hold){
      const progress=clamp((performance.now()-this.hold.at)/holdMs);
      this.root.style.setProperty('--hold',String(progress));
      if(progress===1)this.acceptHold(this.hold.action);
    }
    if(this.phase!=='intro')return;
    const dt=this.prev==null?0:Math.max(0,(stamp-this.prev)/1000);this.prev=stamp;
    if(this.paused)return;
    this.age+=dt;
    const t=this.age,skipping=this.skipAt!=null,blend=skipping?clamp((t-this.skipAt)/.4):0;
    const bit=skipping?'skip':bitAt(t);
    if(bit!==this.bit){
      this.bit=bit;this.root.dataset.bit=bit;
      if(bit==='dim')this.startHum();
      if(bit==='wake'||bit==='skip')this.stopHum(bit==='skip'?.4:1);
      this.flow('intro_bit',{stage:'intro',bit,age:t,lock:bit==='handoff'?'L0':'L2',simS:this.run.time});
    }
    this.brightness=skipping?this.skipLight+(1-this.skipLight)*smooth(blend):
      t<1.2?.66-.56*smooth(clamp((t-.3)/.6)):.10+.90*smooth(clamp((t-12.03)/.87));
    this.root.style.setProperty('--intro-light',String(1-this.brightness));
    const cues=this.crossing?calls:bootCues;
    while(!skipping&&this.cueIndex<cues.length&&t>=cues[this.cueIndex][0]){
      const [at,cue]=cues[this.cueIndex++];
      this.sound.cue(cue);
      if(at===1.2&&!this.replay&&!this.crossing)this.run.radio('t01');
      if(at===12.03){this.sound.score.shade(1,22000,1.5);this.sound.music('title');}
    }
    if(t>=12.9||skipping&&blend===1){
      this.sound.cue('service');
      this.sound.score.shade(1,22000,skipping?.4:0);finish(this.run);return;
    }
    const caption=this.root.querySelector('.raven-title-caption'),line=this.run.comms.narrator?.text??'';
    if(caption.textContent!==line)caption.textContent=line;
    const sync=this.root.querySelector('.raven-title-sync');
    sync.hidden=!!this.crossing||skipping||t<8.6||t>11;
    const reel=this.root.querySelector('.ferry-reel');
    reel.hidden=skipping||!this.crossing||t<.63||t>=3.39;
    if(!reel.hidden&&!reel.firstElementChild.textContent){
      reel.firstElementChild.textContent='03:17';reel.lastElementChild.textContent='제1 로그인항　폐쇄 부두';
    }
    sync.querySelector('span').textContent=t>=10.4?'동기화 완료':'신경망 동기화';
    sync.querySelector('progress').value=clamp((t-8.6)/1.8);
    this.root.dataset.hud=String(skipping?7:[1.2,2.2,3.6,6.2,7.6,8.6,10.8].filter(at=>t>=at).length);
  }
  conceal(){
    this.active=false;this.pending=false;this.root.hidden=true;this.release();this.detachXR();this.stopHum(.4);
    this.fieldCard.removeFromParent();this.crossing?.close();this.crossing=null;delete this.root.dataset.inlet;
    this.standby=null;
  }
  paintFieldCard(){
    const {c,map}=this.side;
    c.clearRect(0,0,384,216);c.fillStyle='rgba(5,12,16,.28)';c.fillRect(0,0,384,216);
    c.strokeStyle=cyan;c.globalAlpha=.62;c.lineWidth=2;
    c.strokeRect(2,2,380,212);c.beginPath();c.moveTo(16,52);c.lineTo(368,52);c.stroke();
    for(let i=0;i<17;i++){const x=24+i*7;c.fillStyle=cyan;c.fillRect(x,170,1+i%4,22);}
    c.globalAlpha=1;
    text(c,'RAVEN-00',17,38,31);text(c,'UNREGISTERED',17,94,22,cyan);
    text(c,'신경 링크 대기',17,126,17,quiet);map.needsUpdate=true;
    const back=this.reverse.c;back.fillStyle='rgba(5,12,16,.30)';back.fillRect(0,0,384,216);
    back.fillStyle=cyan;for(let i=0;i<52;i++)back.fillRect(46+i*5.5,92,1+i%4,34);
    this.reverse.map.needsUpdate=true;
  }
  waiting(renderer,state){
    const yaw=frontYaw(renderer.xr);
    if(this.standby&&this.standby.frontEpoch!==frontEpoch()){this.detachXR();this.standby=null;}
    if(!this.standby){
      const scene=new T.Scene(),rig=new T.Group(),cabin=new T.Group(),camera=new T.PerspectiveCamera(65,1,.12,20);
      const pose=renderer.xr.getFrame()?.getViewerPose(renderer.xr.getReferenceSpace());
      if(!pose)return;
      // The title faces the aligned XR front, not the head direction at entry.
      cabin.position.copy(pose.transform.position);cabin.rotation.y=yaw;
      rig.add(cabin,camera);scene.add(rig);scene.background=new T.Color(0x071017);
      this.standby={scene,rig,cabin,camera,renderer,canvasPanels:[],frontEpoch:frontEpoch()};
    }
    const view=this.standby;
    this.attachXR(view);this.paintXR();renderer.render(view.scene,view.camera);
    if(state)this.xrInput(view,state);
  }
  attachXR(view){
    if(this.group?.parent===view.cabin)return;
    this.detachXR();
    this.group=new T.Group();this.group.name='title-canopy-projection';view.cabin.add(this.group);
    this.brand=layer(.86,.55,768,492);position(this.brand.mesh,1.6,0,10);
    this.rows=layer(.58,.50,480,414);position(this.rows.mesh,1.38,-21,-8);
    this.board=layer(1.20,.69,900,520);position(this.board.mesh,1.30,-6,-5);
    this.caption=layer(.78,.23,780,230);position(this.caption.mesh,1.6,0,-14);
    for(const layer of [this.brand,this.rows,this.board,this.caption])layer.mesh.material.depthTest=false;
    this.group.add(this.brand.mesh,this.rows.mesh,this.board.mesh,this.caption.mesh);
    this.xrView=view;
    view.canvasPanels.push(...this.group.children);
    this.rows.surface=new HangarSurface(this.rows.mesh,.58,.50,(u,v)=>{
      const action=this.menu[Math.floor(((1-v)*414-113)/63)];
      return this.actions().includes(action)?action:'';
    });
    this.board.surface=new HangarSurface(this.board.mesh,1.20,.69,(u,v)=>{
      if(this.dialog==='settings')return this.settingsRows?.[Math.floor(((1-v)*520-94)/40)]?.key??'';
      return v<.22?(u<.5?'cancel':'hold'):'';
    });
    this.pointers=new HangarPointers(view===this.standby?view.scene:(this.crossing?.space??view.scene));
  }
  detachXR(){
    if(!this.group)return;
    const panels=this.xrView.canvasPanels;
    panels.splice(panels.length-this.group.children.length,this.group.children.length);
    this.xrView=null;
    this.pointers.dispose();this.group.removeFromParent();this.group=null;
    for(const layer of [this.brand,this.rows,this.board,this.caption]){
      layer.mesh.geometry.dispose();layer.mesh.material.dispose();layer.map.dispose();
    }
    this.captionLine=null;this.lastXRPaint=null;
  }
  xrInput(view,state){
    if(!this.group)return;
    const menu=state.menu;
    const navigation={prev:'up',next:'down',up:'up',down:'down',back:'back',cancel:'back',pause:'back'};
    for(const key of menu)if(navigation[key])this.input(navigation[key],'xr');
    const active=this.phase==='title';
    const layers=active?(this.dialog?[this.board]:[this.rows]):[];
    for(const layer of layers)layer.surface.sync();
    this.pointers.update(view.renderer.xr,view.rig.matrixWorld,layers.map(layer=>layer.surface),this.dialog??this.phase,true);
    for(const hand of Object.values(this.pointers.hands))if(hand.hover&&hand.hover!==this.focus)this.select(hand.hover,true,false,hand.source);
    const source=this.pointers.actionSource??(state.confirmHand&&Object.values(this.pointers.hands).find(hand=>hand.source?.handedness===state.confirmHand)?.source);
    if(active&&this.pointers.action)this.press(this.pointers.action,source);
    else if(menu.includes('confirm'))this.input('confirm',source);
  }
  paintXR(){
    const intro=this.phase==='intro',dialog=this.dialog;
    this.brand.mesh.visible=!intro;this.rows.mesh.visible=!intro&&!dialog;
    this.board.mesh.visible=Boolean(!intro&&dialog);
    this.caption.mesh.visible=Boolean(intro&&this.run?.comms.narrator);
    if(intro){
      const line=this.run?.comms.narrator?.text??'';
      if(line!==this.captionLine){
        const {c,map,canvas}=this.caption,{width,height}=canvas;c.clearRect(0,0,width,height);
        const lines=wrap(c,line,30,width-60);
        c.fillStyle='rgba(5,12,16,.35)';c.fillRect(0,112-lines.length*23,width,lines.length*46+18);
        for(const [i,value] of lines.entries())text(c,value,width/2,120+(i-(lines.length-1)/2)*46,30,bright,500,'center');
        map.needsUpdate=true;this.captionLine=line;
      }
      return;
    }
    const age=(performance.now()-this.started)/1000,done=this.root.dataset.complete==='true';
    const progress=this.hold?clamp((performance.now()-this.hold.at)/holdMs):0;
    const inputReadout=dialog==='settings'?this.buttonReadout?.():'';
    const preparing=this.standby&&this.group?.parent===this.standby.cabin;
    const signature=JSON.stringify([preparing&&this.loadPercent,this.focus,dialog,this.lines,Math.round(progress*32),dialog==='settings'&&this.settingsRows,inputReadout]);
    if((done||age>=1.2)&&signature===this.lastXRPaint)return;
    this.lastXRPaint=done||age>=1.2?signature:null;
    let {c,map}=this.brand;
    c.clearRect(0,0,768,492);c.globalAlpha=dialog?.22:1;
    c.globalAlpha*=done?1:smooth(clamp(age/.56));
    const shade=c.createLinearGradient(0,0,768,0);
    shade.addColorStop(0,'#09101a00');shade.addColorStop(.21,'#09101aab');shade.addColorStop(.79,'#09101aab');shade.addColorStop(1,'#09101a00');
    c.fillStyle=shade;c.fillRect(0,98,768,303);c.fillStyle='#f2f5f3';c.textAlign='center';
    c.font='500 47px "Chakra Petch", sans-serif';c.fillText('P R O J E C T',383,167);
    c.font='600 154px "Chakra Petch",sans-serif';c.fillText('RAVEN',384,310);
    text(c,'프로젝트 레이븐',384,373,37,'#d1dade',500,'center');
    c.fillStyle=amber;c.fillRect(151,333,82,4);
    c.fillStyle='#bcc5ca';c.fillRect(234,334,381,2);
    if(preparing){
      const percent=this.loadPercent??15;
      c.fillStyle='#071423';c.fillRect(41,397,686,92);
      c.fillStyle=amber;c.fillRect(41,397,6.86*percent,7);
      text(c,percent+'%　왼쪽 스틱 이동　·　오른쪽 스틱 시점',384,457,32,bright,650,'center',660);
    }
    map.needsUpdate=true;c.globalAlpha=1;
    ({c,map}=this.rows);c.clearRect(0,0,480,414);
    if(done||age>.9){
      c.fillStyle='rgba(8,16,24,.84)';
      c.fillRect(0,this.lines.length?0:113,480,this.lines.length?414:301);
      for(const [i,line] of this.lines.entries())text(c,line,19,32+i*34,31,i?'#b6c4cc':'#fff',550,'left',441);
      for(const [i,label] of ['이어하기','새 출격','오프닝 감상','설정'].entries()){
        const y=113+i*63,selected=this.focus===this.menu[i]&&!dialog;
        if(selected){c.fillStyle='#ecede6';c.fillRect(0,y,480,61);c.fillStyle=amber;c.fillRect(0,y,9,61);}
        else {c.fillStyle='#3a4851';c.fillRect(18,y+61,443,1);}
        text(c,label,23,y+46,43,i===0&&this.token===null?'#859196':selected?'#10202a':'#e3e9ea',selected?700:500);
      }
      text(c,'스틱 선택　트리거 확정',22,402,31,'#acc1cc',500,'left',443);
    }
    map.needsUpdate=true;
    if(!dialog)return;
    ({c,map}=this.board);c.clearRect(0,0,900,520);c.fillStyle=panelFill;
    c.beginPath();c.moveTo(0,0);c.lineTo(880,0);c.lineTo(900,20);c.lineTo(900,520);
    c.lineTo(20,520);c.lineTo(0,500);c.closePath();c.fill();
    c.strokeStyle=amber;c.stroke();c.fillStyle=amber;c.fillRect(20,82,105,3);
    if(dialog==='settings'){
      text(c,'설정',24,61,41);
      for(const [i,row] of (this.settingsRows??[]).entries()){
        const y=94+i*40;
        if(row.key===this.focus){c.fillStyle='rgba(245,163,91,.16)';c.fillRect(12,y,876,38);}
        text(c,row.label,24,y+29,35,row.key===this.focus?amber:bright);
        text(c,row.value??'',875,y+29,34,quiet,500,'right');
      }
      text(c,'X 스캔 · Y 리페어 · ≡ 메뉴 · L3+R3 예비',24,463,25,quiet,500);
      if(inputReadout)text(c,inputReadout,24,498,24,quiet,500);
    }else{
      const sheet=this.root.querySelector('.raven-title-confirm');
      text(c,sheet.querySelector('h2').textContent,24,61,46);
      text(c,sheet.querySelector('p').textContent,24,126,39);
      c.fillStyle='rgba(9,19,26,.92)';c.fillRect(24,145,852,132);
      for(const [i,line] of this.lines.entries())text(c,line,40,185+i*38,35,i?quiet:bright,650,'left',812);
      for(const [i,line] of wrap(c,sheet.querySelector('small').textContent,35,850).entries())text(c,line,24,316+i*34,35,amber,500);
      for(const [i,label] of ['취소',sheet.querySelector('[data-title-action="hold"]').textContent].entries()){
        const selected=this.focus===['cancel','hold'][i];
        c.fillStyle=selected?'#392c22':'#192832';c.fillRect(24+i*430,418,420,76);
        text(c,label,45+i*430,468,39,selected?amber:bright);
      }
      if(progress){c.fillStyle=amber;c.fillRect(454,489,420*progress,5);}
    }
    map.needsUpdate=true;
  }
  scene(view,run,touch){
    const intro=this.phase==='intro',age=intro?this.age:(performance.now()-this.started)/1000;
    const presentation=view.renderer.xr.isPresenting;
    if(this.fieldCard.parent!==view.scene)view.scene.add(this.fieldCard);
    this.fieldCard.position.set(run.actor.x+Math.tan(radians(17))*7.5,
      run.actor.y+run.actor.center-Math.tan(radians(3))*7.5,run.actor.z-7.5);
    if(!presentation)this.fieldCard.position.set(run.actor.x+8.2,run.actor.y+4.5,run.actor.z-1);
    this.fieldCard.position.y+=Math.sin(age*2*Math.PI/5.2)*.015;
    this.fieldCard.rotation.y=Math.max(0,age-1.1)*radians(this.motion.matches?6:22.5);
    this.fieldCard.visible=(!intro||age<.54)&&!this.dialog;
    const size=presentation?1:2.15;
    const open=intro?1-clamp((age-.3)/.24):clamp((age-.8)/.3);
    this.fieldCard.scale.set(size,size*open,size);
    const cover=this.coverAt==null?0:smooth(clamp((performance.now()-this.coverAt)/250));
    if(presentation){
      this.attachXR(view);this.paintXR();
      for(const mesh of this.group.children)mesh.material.opacity=1-cover;
    }
    else{
      this.target??=new T.Vector3();this.aim??=new T.Vector3();this.goal??=new T.Quaternion();
      if(!intro){
        view.camera.position.set(this.motion.matches?0:1.2*Math.sin(age*2*Math.PI/46),
          5.4+(this.motion.matches?0:.25*Math.sin(age*2*Math.PI/31)),1140);
        view.camera.lookAt(0,10,1060);view.camera.fov=touch?40:52;
        this.target.copy(view.camera.position);this.goal.copy(view.camera.quaternion);this.titleFov=view.camera.fov;
      }else{
        const elapsed=this.skipAt==null?clamp((age-.3)/3.2):clamp((age-this.skipAt)/.4);
        const t=smooth(elapsed);
        if(this.target&&this.titleFov){view.camera.position.lerp(this.target,1-t);view.camera.quaternion.slerp(this.goal,1-t);view.camera.fov+=(this.titleFov-view.camera.fov)*(1-t);}
      }
      view.camera.updateProjectionMatrix();
    }
    this.root.dataset.background='true';
    const light=intro?this.brightness:.66*clamp((performance.now()-(this.fieldAt??=performance.now()))/1200);
    view.shadeScene(view.scene,1-light*(1-cover));
    if(view.shade)view.shade.renderOrder=20;
  }
}
