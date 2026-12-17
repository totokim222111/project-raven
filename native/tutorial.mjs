// ONB-2. Chapter 1 opening tutorial: seven steps along the first stretch and four one-off
// notes that appear when they are first needed. It only observes the sortie: no input lock,
// no wave hold, no change to enemies. A step completes from the result of an action (a paid
// quick boost, a hit on a drill target, a target switch while the previous one still lives),
// never from a button press alone. Leaving a step's stretch closes it without counting it seen.
import {keyName,padName,padFamily} from '../engine/bindings.mjs';
import {tutorialCore,tutorialSteps} from './profile.mjs';
import {lockTerms,stepNames,terms,touchButtons} from '../ui/control-terms.mjs';

export const tutorialNotes=['repair','supply','boss-scan','telegraph'];
// ONB-2b: the check names the step it confirms and stays 1.2 s.
const startDelay=1,doneFlash=1.2,switchNote=2;
const hostile=u=>u.hp>0&&!u.departed&&!u.spec?.friendly&&u.faction!=='ally'&&u.faction!=='delivery';
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

export class TutorialTracker{
  constructor(run,{seen=[],mode='auto',onComplete=null}={}){
    this.run=run;this.mode=mode;this.onComplete=onComplete;
    this.skip=new Set(mode==='always'?[]:seen.filter(id=>tutorialSteps.includes(id)));
    this.completed=[];this.closed=new Set();this.shown=new Set();this.active=true;this.stopped=false;
    this.state={travel:0,turn:0,qb:0,lifted:false,hits:[0,0,0,0],armed:false,switches:0,abTravel:0,
      lastTarget:null,lastPos:{x:run.actor.x,z:run.actor.z},lastYaw:run.view.yaw,repairSeen:false};
    this.flash=null;this.note=null;this.warning=null;this.startAt=null;
    const loadout=run.frame.weapons;
    this.leftShoulder=Boolean(loadout[3]?.part&&loadout[3].action!=='empty');
    this.targets=new Set(run.stage.tutorial?.targets??[]);
  }
  get finished(){return tutorialSteps.every(id=>this.skip.has(id)||this.completed.includes(id)||this.closed.has(id));}
  stop(){this.active=false;this.stopped=true;}
  pending(id){return this.active&&!this.skip.has(id)&&!this.completed.includes(id)&&!this.closed.has(id);}
  complete(id){
    if(!this.pending(id))return;
    this.completed.push(id);
    // The brief check only follows a line the player has actually seen.
    if(this.shown.has(id))this.flash={id,at:this.run.time};
    if(id==='hard-lock')this.note={text:lockTerms.hard+' 중 시점 입력 = 표적 전환',until:this.run.time+doneFlash+switchNote};
    this.onComplete?.(id);
  }
  close(id){if(this.pending(id))this.closed.add(id);}
  slotOf(action){
    const weapons=this.run.frame.weapons;
    if(action==='blast')return weapons.findIndex(w=>w.blastRadius);
    return weapons.findIndex(w=>w.action===action||w.style===action);
  }
  // Called from ContractSortie.emit for every event, after the engine handled it.
  observe(type,data){
    if(!this.active)return;
    const r=this.run,s=this.state;
    if(type==='boost'&&data.kind==='qb'){
      s.qb++;
      if(this.warning&&r.time<=this.warning.until)this.complete('telegraph');
    }
    if(type==='boost'&&data.kind==='ab'){s.abFrom={x:r.actor.x,z:r.actor.z};s.abTravel=0;}
    if((type==='propHit'||type==='propBreak')&&data.sourceId==='player'&&this.targets.has(data.id)){
      const slot=this.slotOf(data.action);
      if(slot>=0)s.hits[slot]++;
    }
    if(type==='hit'&&!r.hard&&r.fireControl?.phase==='ready'&&data.id===r.targetId)this.complete('soft-lock');
    if(type==='lock'&&data.hard)s.armed=true;
    if(type==='repair')this.complete('repair');
    if(type==='service'||type==='resupply')this.complete('supply');
    if(type==='bossScan')this.complete('boss-scan');
    if(type==='warning'&&data.arsenal&&this.pending('telegraph')&&!this.warning)
      this.warning={until:r.time+(data.windup??.6)+.15,closeAt:r.time+(data.windup??.6)+.75,hurt:false,id:data.id};
    if(type==='hurt'&&this.warning&&r.time<=this.warning.closeAt)this.warning.hurt=true;
  }
  // Called at the end of every simulation step.
  tick(){
    if(!this.active)return;
    const r=this.run,a=r.actor,s=this.state;
    const dx=a.x-s.lastPos.x,dz=a.z-s.lastPos.z,moved=Math.hypot(dx,dz);
    if(moved<30){s.travel+=moved;if(a.ab&&s.abFrom)s.abTravel+=moved;}
    s.lastPos={x:a.x,z:a.z};
    s.turn+=Math.abs(wrap(r.view.yaw-s.lastYaw));s.lastYaw=r.view.yaw;
    const ground=r.stage.groundHeight?.(a.x,a.z)??0;
    if(a.y-ground>=8)s.lifted=true;
    // T5: a switch counts only while the previous target is still alive.
    const target=r.targetId,previous=s.lastTarget;
    if(r.hard&&s.armed&&target&&previous&&target!==previous){
      const before=r.units.find(u=>u.id===previous),after=r.units.find(u=>u.id===target);
      if(before&&before.hp>0&&after&&after.hp>0)s.switches++;
    }
    if(!r.hard)s.armed=false;
    s.lastTarget=target;
    if(this.startAt==null&&!r.arrival&&!r.cinematic&&!r.comms?.narrator)this.startAt=r.time+startDelay;
    // Results.
    if(s.travel>=40&&s.turn>=Math.PI/3)this.complete('look-move');
    if(s.lifted&&s.qb>=2)this.complete('jump-qb');
    const [hand,melee,shoulder,left]=[s.hits[0],s.hits[1],s.hits[2],s.hits[3]];
    if(hand>=5&&shoulder>=1&&melee>=1&&(!this.leftShoulder||left>=1))this.complete('fire-static');
    if(s.switches>=1)this.complete('hard-lock');
    const cards=r.stage.tutorial?.cards??{};
    if(cards.first&&r.completedTasks?.has(cards.first))this.complete('card-scan');
    if(s.abTravel>=100)this.complete('assault');
    if(this.warning&&r.time>this.warning.closeAt){
      if(!this.warning.hurt)this.complete('telegraph');
      this.close('telegraph');this.warning=null;
    }
    // Stretch limits (the course runs toward -z). The opening three wait out the narrator and
    // close when the first card's guards are reached; the drill targets are behind by then.
    if(a.z<760){this.close('look-move');this.close('jump-qb');this.close('fire-static');}
    if(!this.targets.size)this.close('fire-static');
    if(cards.first&&r.completedTasks?.has(cards.first))this.close('soft-lock');
    if(cards.second&&r.completedTasks?.has(cards.second)){this.close('hard-lock');this.close('assault');}
    if(this.finished)this.active=false;
  }
  hostilesNear(range=170){
    const a=this.run.actor;
    return this.run.units.filter(u=>hostile(u)&&Math.hypot(u.x-a.x,u.z-a.z)<range);
  }
  // The step shown now: the first open core step whose stretch is current, else a one-off note.
  current(){
    if(!this.active||this.startAt==null||this.run.time<this.startAt)return null;
    const r=this.run,a=r.actor,cards=r.stage.tutorial?.cards??{};
    const firstDone=cards.first&&r.completedTasks?.has(cards.first);
    const foes=this.hostilesNear();
    const order=[
      ['look-move',true],
      ['jump-qb',!this.pending('look-move')],
      ['fire-static',!this.pending('jump-qb')],
      ['soft-lock',a.z<760&&foes.length>0],
      ['hard-lock',foes.length>=2&&!this.pending('soft-lock')],
      ['card-scan',!firstDone&&a.z<760&&!foes.length&&!!cards.first],
      ['assault',firstDone],
    ];
    const step=order.find(([id,ready])=>this.pending(id)&&ready)?.[0];
    // One-off notes beside existing prompts, or on their own when first needed.
    const note=this.warning&&this.pending('telegraph')?{id:'telegraph',note:true}:
      r.repairPrompt&&this.pending('repair')?{id:'repair',note:true,companion:true}:
      r.interaction?.action==='supply'&&this.pending('supply')?{id:'supply',note:true,companion:true}:
      r.bossTraitScanReady&&this.pending('boss-scan')&&!r.cinematic&&bossIntroOver(r)?{id:'boss-scan',note:true}:null;
    if(note)return note;
    if(!step)return null;
    const s=this.state;
    const sub={
      'jump-qb':s.lifted?1:0,
      'fire-static':s.hits[0]<5?0:s.hits[2]<1?1:s.hits[1]<1?2:3,
      'hard-lock':s.armed?1:0,
    }[step]??0;
    return {id:step,sub,companion:step==='card-scan'};
  }
  progress(id,sub){
    const s=this.state;
    if(id==='jump-qb')return sub?[Math.min(2,s.qb),2]:[0,1];
    if(id==='fire-static')return sub===0?[Math.min(5,s.hits[0]),5]:null;
    if(id==='look-move')return [Math.min(2,(s.travel>=40)+(s.turn>=Math.PI/3)),2];
    if(id==='assault')return [Math.min(4,Math.floor(s.abTravel/25)),4];
    return null;
  }
}

function bossIntroOver(r){
  return (r.bosses??[]).every(b=>!b.intro||r.time>=b.intro.fillAt+b.intro.fillSeconds+.2);
}

// ---- device text and highlights (design 3.3) ----
const firstKey=(bindings,id)=>(bindings?.key?.[id]??[]).find(Boolean);
const keyLabel=(bindings,id)=>{const code=firstKey(bindings,id);return code?keyName(code,true):'—';};
const keyIcon=(bindings,id)=>{
  const code=firstKey(bindings,id);
  if(!code)return null;
  return code.startsWith('Mouse')?{device:'mouse',control:Number(code.at(-1))}:{device:'key',control:keyName(code,true)};
};
const padIcon=(bindings,id)=>Number.isInteger(bindings?.pad?.[id])?{device:'pad',control:bindings.pad[id]}:null;
const padLabel=(bindings,id)=>{const i=bindings?.pad?.[id];return !padFamily(bindings)&&[10,11].includes(i)?(i===10?'L3':'R3'):padName(i,true,bindings);};
const move=b=>['forward','left','back','right'].map(id=>keyLabel(b,id)).join(' ');

// One line (with an optional companion flag) and the control to light, per device. Words come from
// the shared term table (ui/control-terms.mjs), so the coach, the controls guide, the VR legend and
// the prompts say the same thing.
export function coachLine(entry,device,bindings,run){
  if(!entry)return null;
  const {id,sub=0}=entry;
  const xr=device==='xr',pad=device==='pad',touch=device==='touch';
  const pick=(key,padText,touchText,xrText)=>xr?xrText:pad?padText:touch?touchText:key;
  let text,icon=null,act=[],stick=[],assist=null;
  const left=run?.tutorial?.leftShoulder,t=terms,b=touchButtons;
  if(id==='look-move'){
    text=pick(move(bindings)+' — '+t.move+' · 마우스 — '+t.look,'왼쪽 스틱 — '+t.move+' · 오른쪽 스틱 — '+t.look,
      '왼쪽 밀기 — '+t.move+' · 오른쪽 밀기 — '+t.look,'왼쪽 스틱 — '+t.move+' · 오른쪽 스틱 — '+t.heading);
    icon=pick({device:'key',control:'WASD'},{device:'pad',control:10},null,{device:'xr',hand:'left',control:'stick'});
    assist={hand:'right',control:'stick'};stick=['move','aim'];
  }else if(id==='jump-qb'&&!sub){
    text=pick(keyLabel(bindings,'fly')+' — '+t.fly,padLabel(bindings,'fly')+' — '+t.fly,b.fly+' 버튼 — '+t.fly,'A — '+t.fly);
    icon=pick(keyIcon(bindings,'fly'),padIcon(bindings,'fly'),null,{device:'xr',hand:'right',control:'A'});act=['fly'];
  }else if(id==='jump-qb'){
    text=pick(keyLabel(bindings,'qb')+' + 방향 — '+t.qb+' · EN 소모',padLabel(bindings,'qb')+' + 방향 — '+t.qb+' · EN 소모',
      b.qb+' + 방향 — '+t.qb+' · EN 소모','B + 왼쪽 스틱 — '+t.qb+' · EN 소모');
    icon=pick(keyIcon(bindings,'qb'),padIcon(bindings,'qb'),null,{device:'xr',hand:'right',control:'B'});act=['qb'];
    assist={hand:'left',control:'stick'};
  }else if(id==='fire-static'){
    const rows=[
      ['w0',t.w0,b.w0,'오른쪽 트리거',{hand:'right',control:'trigger'}],
      ['w2',t.w2,b.w2,'오른쪽 그립',{hand:'right',control:'grip'}],
      ['w1',t.melee,b.w1,'왼쪽 트리거',{hand:'left',control:'trigger'}],
      ['w3',t.w3,b.w3,'왼쪽 그립',{hand:'left',control:'grip'}],
    ];
    const [action,named,touchName,xrName,xrIcon]=rows[left?sub:Math.min(sub,2)];
    // WEAPON-CLASS: a guided shoulder weapon locks while held and fires on release.
    const guided=run?.frame?.weapons?.[{w2:2,w3:3}[action]]?.salvoSeconds,label=guided?named+' · 길게 → 놓기':named;
    text=(sub===0?'표적 잔해 · ':'')+pick(keyLabel(bindings,action)+' — '+label,padLabel(bindings,action)+' — '+label,touchName+' — '+label,xrName+' — '+label);
    icon=pick(keyIcon(bindings,action),padIcon(bindings,action),null,{device:'xr',...xrIcon});act=[action];
  }else if(id==='soft-lock'){
    text='조준선 가까이 — '+lockTerms.soft+' 자동 조준';
  }else if(id==='hard-lock'&&!sub){
    const keys=(bindings?.key?.lock??[]).filter(Boolean).map(code=>keyName(code,true)).join('·');
    const on=' — '+lockTerms.hard+' 켜기 · 끄기';
    text=pick((keys||'—')+on,padLabel(bindings,'lock')+on,b.lock+on,'R3'+on);
    icon=pick(keyIcon(bindings,'lock'),padIcon(bindings,'lock'),null,{device:'xr',hand:'right',control:'stick',click:true});act=['lock'];
  }else if(id==='hard-lock'){
    const cycle=keyLabel(bindings,'cycle');
    text=pick('마우스 좌우 튕기기 · '+cycle+' — '+t.cycle,'오른쪽 스틱 튕기기 — '+t.cycle,'오른쪽 좌우 밀기 · '+b.cycle+' — '+t.cycle,'오른쪽 스틱 튕기기 — '+t.cycle);
    icon=pick({device:'mouse',control:null},{device:'pad',control:11},null,{device:'xr',hand:'right',control:'stick'});act=['cycle'];stick=touch?[]:['aim'];
  }else if(id==='card-scan'){
    // ONB-2b: name the key on every device (the desktop line had none).
    const hold=' '+t.hold+' — '+t.scan;
    text=pick(keyLabel(bindings,'scan')+hold,padLabel(bindings,'scan')+hold,b.scan+hold,'X'+hold);
    icon=pick(keyIcon(bindings,'scan'),padIcon(bindings,'scan'),null,{device:'xr',hand:'left',control:'X'});act=['scan'];
  }else if(id==='assault'){
    const release=(back,cancel)=>' · '+back+' 뒤로 또는 '+cancel+' — '+t.release;
    text=pick(keyLabel(bindings,'ab')+' — '+t.ab+release(keyLabel(bindings,'back'),keyLabel(bindings,'qb')),
      padLabel(bindings,'ab')+' — '+t.ab+release('왼쪽 스틱',padLabel(bindings,'qb')),
      b.ab+' — '+t.ab+release('왼쪽 화면',b.qb),'L3 — '+t.ab+release('왼쪽 스틱','B'));
    icon=pick(keyIcon(bindings,'ab'),padIcon(bindings,'ab'),null,{device:'xr',hand:'left',control:'stick',click:true});act=['ab'];
  }else if(id==='repair'){
    text='남은 '+t.repair+' '+(run?.actor.repair??0);
  }else if(id==='supply'){
    text='탄약·'+t.repair+' 보충 · 체크포인트';
  }else if(id==='boss-scan'){
    const scan=' — '+t.scan+' · 내성·취약 표시';
    text=pick(keyLabel(bindings,'scan')+scan,'십자 ↓'+scan,b.scan+scan,'X'+scan);
    icon=pick(keyIcon(bindings,'scan'),padIcon(bindings,'scan'),null,{device:'xr',hand:'left',control:'X'});act=['scan'];
  }else if(id==='telegraph'){
    const dodge=key=>'발광 예고 — '+key+' '+t.qb+'로 옆으로';
    text=pick(dodge(keyLabel(bindings,'qb')),dodge(padLabel(bindings,'qb')),dodge(b.qb),dodge('B'));
    icon=pick(keyIcon(bindings,'qb'),padIcon(bindings,'qb'),null,{device:'xr',hand:'right',control:'B'});act=['qb'];
  }else return null;
  if(icon?.device==='pad')icon.family=padFamily(bindings);
  const hand=xr&&icon?.device==='xr'?{hand:icon.hand,control:icon.control,click:!!icon.click,
    ...(assist&&assist.hand!==icon.hand?{assist}:{})}:null;
  return {id,sub,text,icon:touch?null:icon,companion:!!entry.companion,act,stick,hand};
}

// The full coach state for one frame: the line, progress boxes, the brief check after a step.
export function coachFor(run,device,bindings){
  const t=run?.tutorial;
  if(!t||t.stopped||!t.active&&!t.flash)return null;
  if(t.hint)return t.hint(device,bindings);
  const time=run.time,flash=t.flash&&time-t.flash.at<doneFlash?t.flash:null;
  if(t.note&&time>t.note.until)t.note=null;
  const entry=t.current();
  const line=coachLine(entry,device,bindings,run);
  if(flash&&(!line||line.id!==flash.id))return {id:flash.id,text:'✓ '+(stepNames[flash.id]??'완료'),check:true,flash:true,companion:false};
  if(!line&&t.note)return {id:'hard-lock-note',text:t.note.text,companion:false};
  if(!line)return null;
  // Only a line that reaches the screen earns its brief check later.
  t.shown.add(line.id);
  const progress=t.progress(line.id,line.sub);
  return {...line,progress,boxes:progress?'■'.repeat(progress[0])+'□'.repeat(Math.max(0,progress[1]-progress[0])):''};
}
export {tutorialCore,tutorialSteps};
