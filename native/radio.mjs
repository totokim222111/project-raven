import {EnemyRadio} from '../engine/enemy-radio.mjs';
import {radioSpeaker} from '../engine/radio-voice.mjs';
import {radioTakeSeconds as archiveLengths} from '../content/campaign/radio-audio.mjs';
import {takeLengths} from './season.mjs';
const radioTakeSeconds={...archiveLengths,...takeLengths};
import {radioArt} from './portraits.mjs';
import {radioLines} from './script.mjs';
import {flow} from './flow-log.mjs';

const tail=.35;
const readTime=text=>Math.max(2.5,1.2+Array.from(text).length*.085);
export const radioEventBudget=(...ids)=>ids.reduce((seconds,id)=>seconds+(radioTakeSeconds[id]??0)*1.25+tail,0);
const captionPages=new Map(radioLines.filter(line=>line.pages).map(line=>[line.id,line.pages]));
// A voiced exchange inherits its event's priority. This keeps a reply and the
// setup it refers to in order even when the next event arrives during the take.
const eventLines=new Set(['t01','t02','t03','t04','t05','t06','t07','t08','t09','t10','t11','t12','t13','t14','ace-down','boss','bossDown',
  's04-t04','s04-t05',
  's06-t02','s06-t03','s06-t04','s06-t05','s06-t06','s06-t07','s06-t08','s06-t09','s06-t10','s06-t11','s06-t12','s06-t13',
  's08-t02','s08-t03','s08-t04','s08-t05','s08-t06','s08-t07','s08-t08','s08-t09','s08-t10','s08-t11','s08-t12',
  's09-t02','s09-t03','s09-t04','s09-t05','s09-t06','s09-t07','s09-t08','s09-t09','s09-t10',
  's10-t02','s10-t03','s10-t04','s10-t05','s10-t06','s10-t07','s10-t08','s10-t09','s10-t10','s10-t11','s10-t12',
  's11-t02','s11-t03','s11-t04','s11-t05','s11-t06','s11-t07','s11-t08','s11-t09','s11-t10',
  's12-t02','s12-t03','s12-t04','s12-t05','s12-t06','s12-t07','s12-t08','s12-t09','s12-t10',
  's13-t02','s13-t03','s13-t04','s13-t05','s13-t06','s13-t07','s13-t08','s13-t09','s13-t10',
  's14-t02','s14-t03','s14-t04','s14-t05','s14-t06','s14-t07','s14-t08','s14-t09','s14-t10',
  's15-t02','s15-t03','s15-t04','s15-t05','s15-t06','s15-t07','s15-t08','s15-t09','s15-t10',
  's16-t02','s16-t03','s16-t04','s16-t05','s16-t06','s16-t07','s16-t08',
  's17-t02','s17-t03','s17-t04','s17-t05','s17-t06','s17-t07','s17-t08','s17-t09',
  's18-t02','s18-t03','s18-t04','s18-t05','s18-t06','s18-t07','s18-t08','s18-t09','s18-t10',
  's19-t02','s19-t03','s19-t04','s19-t05','s19-t06','s19-t07','s19-t08',
  's20-t02','s20-t03','s20-t04','s20-t05','s20-t06','s20-t07','s20-t08','s20-t09','s20-t10','s20-t11','s20-t12']);
export const priorityRadioEvent=(type,data)=>type==='destroy'||type==='spawn'?Boolean(data.boss):
  ['bossPhase','fieldDone','fieldStart','objective','cinematic','warning','shieldBreak'].includes(type);

export class ContractRadio {
  constructor(run){
    this.run=run;
    this.time=0;
    this.nextAt=0;
    this.serial=0;
    this.queue=[];
    this.scheduled=new Set();
    this.enemy={current:null};
    this.current=this.narrator=this.active=null;
    this.field=new EnemyRadio(Math.random,call=>this.offer({...call,incidental:true}));
  }
  get busy(){return Boolean(this.active||this.queue.length);}
  get closingPending(){return Boolean(this.active?.closing||this.queue.some(call=>call.closing));}
  get storyPending(){return Boolean(this.active&&!this.active.incidental||this.queue.some(c=>!c.incidental));}
  get onAir(){return this.current??this.enemy.current??this.narrator;}
  log(event,call,extra={}){
    flow(event,{id:call.takeId,chapter:this.run.stage.episode,runId:this.run.runId,
      simS:this.run.time,channel:'story',lane:call.team,incidental:!!call.incidental,
      closing:!!call.closing,priority:call.priority,chainOf:call.chainOf,replyTo:call.replyTo,...extra});
  }
  portrait(speaker,face,mood){
    return radioArt(speaker,face,mood);
  }
  finishCombat(){this.queue=this.queue.filter(call=>!call.incidental);}
  retire(reason){
    for(const call of this.queue)this.log('voice_drop',call,{skipped:true,reason});
    this.queue.length=0;
    const call=this.active;
    if(call&&(reason==='abandon'||call.start==null)){
      if(!call.audioEnded)this.log(call.start==null?'voice_drop':'voice_end',call,
        {skipped:call.start==null,natural:false,reason,boundary:'end'});
      this.active=this.current=this.enemy.current=this.narrator=null;
      this.stop?.();
    }
  }
  skip(key){
    const call=this.active;
    if(call?.key===key){
      if(!call.audioEnded)this.log('voice_end',call,{boundary:'end',natural:false,skipped:true,reason:'player'});
      this.stop?.();this.release();
    }
    this.queue=this.queue.filter(call=>call.key!==key);
  }
  attach(sound,previous){
    this.play=(...args)=>sound.playStory(...args);
    this.prefetch=id=>{if(!sound.muted)sound.radio?.buffer(id);};
    for(const call of this.queue.slice(0,2))if(!call.captionOnly)this.prefetch(call.takeId);
    this.stop=()=>sound.stopVoice?.('story');
    this.previous=previous;
  }
  wait(){
    if(!this.busy)return Promise.resolve();
    return new Promise(resolve=>(this.waiters??=[]).push(resolve));
  }
  tick(){} // Contract time also advances through the debrief and hangar.
  offer(call){
    if(call.incidental&&(this.storyPending||this.queue.some(c=>c.key===call.key)))return false;
    if(!call.incidental){
      if(this.scheduled.has(call.takeId))return false;
      this.scheduled.add(call.takeId);
      this.queue=this.queue.filter(c=>!c.incidental);
    }
    const item={...call,queued:this.time,duration:radioTakeSeconds[call.takeId]??readTime(call.text)};
    const position=this.queue.findIndex(c=>c.priority<item.priority);
    this.queue.splice(position<0?this.queue.length:position,0,item);
    if(!item.captionOnly&&this.queue.indexOf(item)<2)this.prefetch?.(item.takeId);
    this.log('voice_request',item);
    this.observeRequest?.(item,this.time);
    return true;
  }
  event(e,run){
    const mission=run.stage.mission;
    if(e.type==='end'){
      this.queue=this.queue.filter(c=>!c.incidental);
      return;
    }
    if(e.type==='radio'){
      const speakerId=radioSpeaker(e.speaker,e.face),team=e.hostile?'enemy':e.face==='raven-narrator'||e.speaker==='서술자'?'narrator':'ally';
      const closing=(mission.closingRadio??['clear']).includes(e.key)||mission.endingRadio?.includes(e.key);
      const chainOf=mission.chainOf?.[e.key]??mission.radioReplies?.[e.key];
      const replyTo=chainOf;
      const duringCut=mission.cutRadio?.(run,e.key);
      const priority=e.urgent==='next'||duringCut?9:e.urgent||run.stage.sounding||eventLines.has(e.key)||eventLines.has(e.takeId?.replace(/^raven-/,''))?7:5;
      const art=e.speaker==='실버핸드'||team==='narrator'?{image:null}:this.portrait(e.speaker,e.face,e.mood);
      const captionOnly=!!run.stage.sounding&&run.stage.radio[e.key]?.[4]===null;
      return this.offer({...e,captionOnly,speakerId,team,closing,chainOf,replyTo,priority,...art,color:e.hostile?'#ffa47c':'#bde6dc'});
    }
    if(mission.fieldRadio!==false&&!this.storyPending&&['enemyFire','patrolContact','hit'].includes(e.type))this.field.event(e,run);
  }
  atStart(call,duration){
    if((this.run.stage.mission.radioStarted||this.run.stage.mission.liveRadioDuration)&&duration>0)call.duration=duration;
    call.start=this.time;
    call.until=this.time+call.duration+tail;
    if(this.run.stage.mission.callsign)call.receiver=this.run.callsign;
    const pages=this.run.stage.mission.pagedRadio&&captionPages.get(call.key);
    if(pages){
      const total=pages.reduce((n,text)=>n+text.length,0);
      let start=call.start;
      call.pages=pages.map(text=>{
        const duration=call.duration*text.length/total, page={text,start,duration};
        start+=duration;
        return page;
      });
    }
    this.showPage(call,0);
    this.log('voice_start',call,{boundary:'start',recorded:duration>0,durationMs:call.duration*1000});
    this.observe?.('start',call,this.time);
  }
  showPage(call,index){
    call.pageIndex=index;
    const page=call.pages?.[index];
    const packet=page?{...call,...page,seq:++this.serial}:Object.assign(call,{seq:++this.serial});
    if(call.team==='enemy')this.enemy.current=packet;
    else if(call.team==='narrator')this.narrator=packet;
    else this.current=packet;
  }
  release(){
    const call=this.active;
    this.active=this.current=this.enemy.current=this.narrator=null;
    this.lastFinished=call.takeId;
    const mission=this.run.stage.mission;
    this.nextAt=this.time+(mission.radioPauseAfter?.(call)??mission.radioGap??0);
    this.observe?.('finish',call,this.time);
    this.run.stage.mission.radioFinished?.(this.run,call);
  }
  advance(dt){
    this.time+=dt;
    if(this.active?.releaseAt<=this.time+1e-8){
      if(!this.active.audioEnded){
        if(this.active.closing)this.closingEndedAt=this.time;
        this.log('voice_end',this.active,{boundary:'end',natural:true,recorded:false});
      }
      this.release();
    }
    if(this.active){
      const call=this.active,index=call.pages?.findLastIndex(page=>page.start<=this.time)??-1;
      if(index>=0&&index!==call.pageIndex)this.showPage(call,index);
      return;
    }
    if(this.previous?.busy)return;
    // A boss entrance owns the air until its theme has landed.
    if(this.run.stage.mission.holdsRadio?.(this.run))return;
    this.previous=null;
    if(this.time<this.nextAt-1e-8&&this.queue.length)return;
    const current=this.run.stage.mission.keepQueuedRadio;
    if(current&&this.queue.length){
      for(let i=this.queue.length-1;i>=0;i--){
        const line=this.queue[i];
        if(current(this.run,line.key))continue;
        this.log('voice_drop',line,{skipped:true,reason:'operation-complete'});
        this.queue.splice(i,1);
      }
    }
    while(this.queue[0]?.incidental&&this.time-this.queue[0].queued>4)this.queue.shift();
    const reply=this.lastFinished?this.queue.findIndex(call=>call.chainOf===this.lastFinished):-1;
    const call=reply>=0?this.queue.splice(reply,1)[0]:this.queue.shift();
    if(!call){
      for(const resolve of this.waiters?.splice(0)??[])resolve();
      return;
    }
    this.active=call;
    // SORTIE-SKY-SHOP: the deck launch already played this chapter's briefing line in the cockpit. The field does not
    // play or caption it again; it passes through at once so the chapter's radio order (radioDone counters) holds.
    if(this.briefed?.delete(call.takeId)){
      call.start=call.until=this.time;call.briefed=true;(this.briefedPassed??=new Set()).add(call.takeId);
      this.log('voice_drop',call,{skipped:true,reason:'briefed'});
      this.run.stage.mission.radioStarted?.(this.run,call);
      this.release();
      return;
    }
    const start=duration=>{
      if(this.active!==call)return;
      this.atStart(call,duration);
      this.run.stage.mission.radioStarted?.(this.run,call);
    };
    const finish=()=>{
      if(this.active!==call)return;
      call.audioEnded=true;call.releaseAt=this.time+tail;
      if(call.closing)this.closingEndedAt=this.time;
      this.log('voice_end',call,{boundary:'end',natural:true,recorded:true});
    };
    const fallback=()=>{
      if(this.active!==call)return;
      start();
      call.releaseAt=call.until;
    };
    if(this.play&&!call.captionOnly)this.play(call,start,finish,fallback);
    else fallback();
  }
}
