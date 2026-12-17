import {EnemyRadio} from './enemy-radio.mjs';
import {calls,patternCalls,portraitUrl} from '../content/partners.mjs';
import {fieldTake,radioPortrait,radioSpeaker} from './radio-voice.mjs';

const courseCall={priority:5,cooldown:0,moods:['serious','default']};
function pick(pool, previous, random) {
  const other=pool.filter(value=>value!==previous);
  const items=other.length?other:pool;
  return items[Math.floor(random()*items.length)];
}

export function candidateMoods(member,key){
  const spec=calls[key]??courseCall;
  const moods=spec.moods.concat(member.signature[key]??[]).map(m=>
    member.id==='pico'?({attack:'laugh',serious:'default',angry:'shock',shy:'smile'}[m]??m):m);
  return [...new Set(moods)];
}

export class CrewRadio {
  constructor(partner,random=Math.random){
    this.partner=partner;this.random=random;this.enemy=new EnemyRadio(random);this.current=null;this.queue=[];
    this.cooldowns=new Map();this.previous=new Map();this.serial=0;
  }
  offer(key,now,payload={}){
    const spec=payload.course?courseCall:calls[key];
    const priority=payload.priority??spec?.priority??(payload.storyKey==='boss'||payload.storyKey==='enrage'?6:5);
    if(now<(this.cooldowns.get(key)??-1)||this.queue.some(m=>m.key===key))return;
    this.cooldowns.set(key,now+(spec?.cooldown??2));
    const briefing=!!payload.storyKey||key==='launch'||!!payload.briefing;
    const msg={key,priority,briefing,expires:now+(briefing?21:priority>=4?6:4),...payload};
    const speaking=this.current&&this.current.until>now;
    if(speaking&&this.current.briefing&&payload.incidental)return;
    if(!this.current||this.current.until<=now||priority>=7||key==='critical'&&this.current.key==='launch'||
       (!this.current.briefing&&priority>this.current.priority&&(priority>=5||now-this.current.start>=1.2))){
      this.display(msg,now);return;
    }
    this.queue=this.queue.filter(m=>m.expires>now);
    this.queue.push(msg);this.queue.sort((a,b)=>b.priority-a.priority);
    this.queue.length=Math.min(3,this.queue.length);
  }
  display(msg,now){
    const {key,priority}=msg, member=this.partner, spec=msg.course?courseCall:calls[key];
    let takeId=msg.takeId,speaker=msg.speaker, text=msg.text, image='./assets/radio/'+msg.face+'.webp', mood='',id=msg.face;
    if(spec){
      const previous=this.previous.get(key)||{};
      const lines=msg.lines??member.lines[key]??spec.lines;
      text=pick(lines,previous.text,this.random);mood=pick(candidateMoods(member,key),previous.mood,this.random);
      if(msg.course&&takeId&&member.id!=='gpi')takeId+='-'+member.id;
      else if(!takeId&&!msg.course){
        if(msg.warningKind)takeId='warning-'+msg.warningKind+'-'+(lines.indexOf(text)+1)+(member.id==='gpi'?'':'-'+member.id);
        else if(!msg.lines)takeId='crew-'+member.id+'-'+key+'-'+(lines.indexOf(text)+1);
      }
      this.previous.set(key,{text,mood});speaker=member.name;id=member.id;image=portraitUrl(id,mood);
    }
    const duration=Math.min(5.5,Math.max(2.8,1.45+text.length*.081));
    const speakerId=spec?member.id:radioSpeaker(speaker,id);
    if(!spec)image=radioPortrait(speakerId,image);
    takeId??=fieldTake(speakerId,text);
    this.current={seq:++this.serial,key,takeId,speakerId,team:'ally',priority,speaker,text,mood,id,image,color:spec?member.color:'#ffbd8e',briefing:!!msg.briefing,
      partner:!!spec,course:!!msg.course,completion:!!msg.completion,sourceId:msg.sourceId,start:now,until:priority>=7?Infinity:now+duration};
    if(priority>=7)this.queue=[];
  }
  tick(now,quiet=false){
    this.enemy.tick(now);
    if(this.current&&this.current.until>now)return;
    this.current=null;
    this.queue=this.queue.filter(m=>m.expires>now);
    if(this.queue.length)this.display(this.queue.shift(),now);
    else if(quiet&&now>=15)this.offer('quiet',now);
  }
  event(e,run){
    const time=run.time,hostile=this.enemy.event(e,run);
    switch(e.type){
      case 'radio': {
        if(e.key==='boss'){
          this.queue=this.queue.filter(m=>!m.course);
        }
        if(run.story&&e.key==='clear'){this.display({key:'clear-story',speaker:e.speaker,text:e.text,face:e.face,takeId:e.takeId,priority:7},time);break;}
        const key=run.stage.crewCues?.[e.key];
        if(key)this.offer(key,time,{lines:run.stage.crewLines?.[e.key]});
        else if(!hostile)this.offer('story/'+e.key,time,{storyKey:e.key,speaker:e.speaker,text:e.text,face:e.face,takeId:e.takeId});
        break;
      }
      case 'fieldReady':
        if(e.announced)break;
        this.queue=this.queue.filter(m=>!m.course||m.completion);
        this.offer('work/'+e.id,time,{course:true,briefing:true,lines:[e.name+(e.kind==='scan'?' 신호 확보. 표식 안에서 위치를 유지하면 내가 조사할게.':' 확인. 표식 가까이 붙어 줘. 회수 장치를 연결할게.')]});
        break;
      case 'fieldDone':
        this.queue=this.queue.filter(m=>!m.course);
        this.offer('secured/'+e.id,time,{course:true,briefing:true,completion:true,lines:[e.text||e.name+' 확보 완료.']});
        break;
      case 'patrolContact':
        this.offer('patrol/'+e.id,time,{course:true,incidental:true,priority:2,expires:time+3.5,lines:[e.name+' 접근 중. 요격하거나 선회해서 통과해.']});
        break;
      case 'waypoint':
        this.queue=this.queue.filter(m=>!m.course||m.completion);
        this.offer('course/'+e.id,time,{course:true,briefing:true,takeId:e.takeId,lines:[e.text]});
        break;
      case 'warning': if(patternCalls[e.kind])this.offer('warning',time,{lines:patternCalls[e.kind],warningKind:e.kind,sourceId:e.id,expires:time+(e.windup??run.boss?.pattern?.windup??1.4)});break;
      case 'interrupt':
        this.queue=this.queue.filter(m=>m.key!=='warning'||e.id&&m.sourceId!==e.id);
        if(this.current?.key==='warning'&&(!e.id||this.current.sourceId===e.id))this.current=null;
        break;
      case 'assist': this.offer('assist',time);break;
      case 'repair': if(e.id==='player')this.offer('repair',time);break;
      case 'hurt': this.offer(run.actor.hp<run.actor.maxHp*.35?'critical':'hit',time);break;
      case 'boost': if(e.kind==='ab')this.offer('boost',time);break;
      case 'fire': if(e.slot>=2)this.offer('attack',time);break;
      case 'stagger': if(e.id!=='player')this.offer('opening',time);break;
      case 'destroy': if(e.id!=='player'&&!e.boss)this.offer('kill',time);break;
      case 'end': if(run.status==='lost')this.offer('lost',time);else if(!['clear','clear-story'].includes(this.current?.key))this.offer('clear',time);break;
    }
  }
}
