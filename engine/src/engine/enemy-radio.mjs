import {fieldTake,radioPortrait,radioSpeaker} from './radio-voice.mjs';
import {bossTransmission} from '../content/campaign/boss-radio.mjs';

const canAnswer=unit=>unit.hp>0&&!unit.departed&&(!unit.faction||unit.faction==='enemy'||unit.faction==='third'&&unit.contestedRadio);

// Enemy traffic has its own receiver so a hostile call never cuts off the copilot.
export const fieldChannels={
  contact:['항만 경비망',['미확인 기동체, 검역선 돌파! 부두로 들어온다.','외곽 경비대, 접촉. 표적의 진행 방향을 봉쇄하라.']],
  sector:['전장 경비망',['지상반 접촉. 표적이 다음 차단선을 넘는다.','상공 전개! 저 기체의 진행 방향을 가로막아.']],
  patrol:['초계 편대',['초계장이다. 항로를 가로지른다, 위쪽을 맡아!','선두기는 내려붙어. 엄호기는 상공을 지켜!']],
  armor:['기갑 분대',['전면 장갑에 걸렸다. 양쪽 포문, 전개!','방패 각도 유지. 옆으로 돌지 못하게 해!']],
  loss:['편대 지휘기',['편대기 응답이 없다. 간격 벌려!','한 기 이탈! 남은 기체는 서로 엄호해.']],
};
export class EnemyRadio{
  constructor(random=Math.random,enqueue=null){
    this.random=random;this.current=null;this.next=0;this.history=new Map();this.serial=0;
    this.enqueue=enqueue;
    this.rivalCalls=new Set();this.pendingRivals=new Map();this.speakingRival=null;
  }
  transmit(now,kind,speaker,text,image,priority=1,takeId=null,speakerId=null){
    if(priority<3&&(now<this.next||now<(this.history.get(kind)?.cool??0)||this.pendingRivals.size||this.current?.priority>=3&&now<this.current.until))return;
    if(!text){
      const entry=fieldChannels[kind];if(!entry)return;
      speaker=entry[0];speakerId='intercept-'+kind;const lines=entry[1],prev=this.history.get(kind)?.text;
      const pool=lines.filter(line=>line!==prev);text=pool[Math.floor(this.random()*pool.length)];takeId='intercept-'+kind+'-'+(lines.indexOf(text)+1);
    }
    const duration=Math.min(6,Math.max(3.1,1.55+text.length*.088));
    speakerId??=radioSpeaker(speaker,kind);takeId??=fieldTake(speakerId,text);
    image=radioPortrait(speakerId,image??'./assets/radio/intercept.svg');
    if(this.enqueue){
      if(this.enqueue({key:kind,takeId,speakerId,team:'enemy',speaker,text,image,color:'#ffa47c',hostile:true,priority})){
        this.history.set(kind,{text,cool:now+23});this.next=now+6;
      }
      return;
    }
    // A scripted interruption can arrive while the previous recording is still
    // decoding. Its most recent living pilot may retake the frequency afterwards.
    if(this.speakingRival&&now<this.current?.until&&!this.pendingRivals.has(this.speakingRival.unit.id))
      this.pendingRivals.set(this.speakingRival.unit.id,this.speakingRival);
    this.speakingRival=null;
    this.current={seq:++this.serial,key:kind,takeId,speakerId,team:'enemy',speaker,text,image,color:'#ffa47c',hostile:true,start:now,until:now+duration,priority};
    this.history.set(kind,{text,cool:now+23});this.next=now+duration+(priority>=3?5:6);
  }
  tick(now){
    if(this.current&&now>=this.current.until){this.current=null;this.speakingRival=null;}
    if(this.pendingRivals.size)this.nextRival(now);
  }
  nextRival(time){
    if(this.current?.priority>=3&&time<this.current.until)return;
    let next=null;
    for(const [id,entry] of this.pendingRivals){
      const {unit,line}=entry;
      if(!canAnswer(unit)||unit.bossPhase!==line.phase)this.pendingRivals.delete(id);
      else if(!next||line.phase>next.line.phase)next=entry;
    }
    if(!next)return;
    const {unit,line}=next;this.pendingRivals.delete(unit.id);
    this.transmit(time,line.key,line.speaker,line.text,'./assets/radio/'+line.face+'.webp',3,line.takeId,line.speakerId);
    this.speakingRival=next;
  }
  rival(run,unit,phase){
    if(!unit?.spec?.boss||!canAnswer(unit)||unit.bossPhase!==phase)return;
    const identity=unit.id+'/'+phase;
    if(this.rivalCalls.has(identity))return;
    const line=bossTransmission(run.stage,unit.spec,phase);
    this.rivalCalls.add(identity);if(!line)return;
    this.pendingRivals.set(unit.id,{line,unit});
    this.nextRival(run.time);
  }
  event(e,run){
    const now=run.time;
    if(e.type==='warning'||e.type==='bossPhase')this.rival(run,run.units?.find(u=>u.id===e.id),e.type==='warning'?1:e.phase);
    if(e.type==='hit'&&run.stage?.episode===6){
      // The crown fights the whale. She acknowledges the player personally
      // only if they actually fire on her before the battle is decided.
      const fleet=run.units?.find(u=>u.id===e.id&&u.faction==='third');
      if(fleet?.spec.boss&&!fleet.contestedRadio){
        fleet.contestedRadio=true;this.rival(run,fleet,fleet.bossPhase);
      }
    }
    if(e.type==='radio'&&(e.hostile||e.face==='shrimp')){
      this.transmit(now,e.key,e.speaker,e.text,e.face==='shrimp'&&!e.key.startsWith('convoy')?'./assets/radio/shrimp.webp':e.hostile?'./assets/radio/'+e.face+'.webp':null,3,e.takeId,radioSpeaker(e.speaker,e.face));
      return true;
    }
    if(e.type==='patrolContact')this.transmit(now,'patrol');
    if(e.type==='enemyFire'&&e.pos&&Math.hypot(e.pos.x-run.actor.x,e.pos.z-run.actor.z)<155)this.transmit(now,run.stage?.episode>1?'sector':'contact');
    if(e.type==='hit'&&e.guarded)this.transmit(now,'armor');
    if(e.type==='destroy'&&!e.boss&&e.id!=='player'&&run.kills>0)this.transmit(now,'loss');
    if(e.type==='end'){this.current=null;this.speakingRival=null;this.pendingRivals.clear();}
    return false;
  }
}
