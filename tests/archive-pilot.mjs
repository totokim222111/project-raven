import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const yawTo=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const station=a=>1080-a.z;
const p=(s,x=0,height=-30)=>({x,z:1080-s,height});

// This pilot reads the same objective and movement data presented on the glass.
function archivePilotInput(run,state){
  const a=run.actor,v=run.view,t=run.time,s=station(a),i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,
    boost:!a.glide&&!a.ab,lock:false,repair:a.repair>0&&a.hp<a.maxHp*.45,cycle:0,interactHeld:false,
    fire:[false,false,false,false]};
  function face(yaw,pitch=0){
    i.lookX=clamp(angle(yaw-v.yaw),-.15,.15);
    i.lookY=clamp(pitch-v.pitch,-.13,.13);
  }
  function move(yaw,pace){
    i.x=Math.sin(yaw-v.yaw)*pace;
    i.z=Math.cos(yaw-v.yaw)*pace;
  }
  function steer(dest,pace=1){
    const yaw=yawTo(a,dest),d=range(a,dest),height=dest.height??-30;
    face(d<2?v.yaw:yaw,clamp(Math.atan2(height-a.y,Math.max(8,d)),-1.12,1.12));
    move(yaw,Math.min(pace,d/7));
    i.fly=height>a.y+.9;
    if(state.fast&&d>95&&Math.abs(i.lookX)<.05&&a.en>a.maxEn*.60&&a.abPhase==='idle'&&!i.fly)i.ab=true;
    if(a.ab&&(d<30||Math.abs(i.lookX)>.15||i.fly))i.z=-1;
  }
  function fight(u){
    const d=range(a,u),b=u.travelVelocity??{},lead=Math.min(.23,d/430);
    const dest={x:u.x+(b.x??0)*lead,z:u.z+(b.z??0)*lead,height:u.y+u.center+(b.y??0)*lead};
    const yaw=yawTo(a,dest),pitch=Math.atan2(dest.height-a.y-2.45,Math.max(1,range(a,dest)));
    face(yaw,pitch);
    const since=t-run.archive.duelAt;
    const close=since<2||state.forceMelee&&!state.refusalContact&&since>22&&since<29;
    const keep=close?12:state.fast?29:39;
    const drift=close?0:Math.sign(Math.sin(t*.67))*(state.strafe??.8);
    const forward=clamp((d-keep)/14,-.9,1);
    let dx=Math.sin(yaw)*forward+Math.cos(yaw)*drift;
    let dz=-Math.cos(yaw)*forward+Math.sin(yaw)*drift;
    if(a.x>54||a.x< -54)dx-=clamp(a.x/65,-1,1);
    if(s<1287||s>1416)dz+=clamp((s-1350)/67,-1,1);
    move(Math.atan2(dx,-dz),Math.min(1,Math.hypot(dx,dz)));
    if(a.ab){i.z=-1;return;}
    const attack=u.archiveAttack;
    if(attack?.kind==='refusal'&&d<25){
      if(state.forceMelee)state.refusalContact=true;
      else if(attack.at-t<.24)i.qb=true;
    }
    if(attack?.kind==='laser'&&attack.at-t<.30&&attack.at>t&&d>13)i.qb=true;
    evadeBossFire(run,i,state);
    i.fly=(!close&&t%7<2.4&&a.y<u.y+15&&a.en>a.maxEn*.35)||close&&a.y<u.y-8;
    if(Math.abs(i.lookX)>.14||Math.abs(i.lookY)>.12||!run.visible(a,u)||state.noFire)return;
    if(state.live&&!run.hard&&run.target?.id===u.id)i.lock=true;
    const meleeRange=run.frame.weapons[1].engageRange??30;
    i.fire=[d<115,close?d<Math.min(24,meleeRange):d<meleeRange&&state.fast,d<113,d<111&&state.fast];
    if(!state.fast&&run.archive.duelAt+18>t){
      i.fire[0]=false;i.fire[2]=false;
    }
    if(!state.fast&&t%2.85<.85)i.fire[0]=false;
    for(const slot of [0,1,2,3])if(i.fire[slot]&&run.frame.weapons[slot].part?.charged)
      i.fire[slot]=(run.mounts[slot].charge??0)<.77;
  }
  function sweep(waves,max=142){
    if(!state.engage)return false;
    const field=state.sweep??={skipped:new Map()};
    const visible=run.units.filter(u=>waves.includes(u.waveId)&&u.hp>0&&!u.departed&&
      range(a,u)<max&&Math.abs(u.y-a.y)<77&&run.visible(a,u)&&
      (field.skipped.get(u.id)??0)<=t);
    const u=visible.find(v=>v.id===field.id)??visible.sort((aUnit,bUnit)=>range(a,aUnit)-range(a,bUnit))[0];
    if(!u)return false;
    if(field.id!==u.id)Object.assign(field,{id:u.id,at:t});
    if(t-field.at>9){
      field.skipped.set(u.id,t+38);field.id=null;
      return false;
    }
    const dy=u.y+u.center-a.y-2.45,d=range(a,u),yaw=yawTo(a,u);
    face(yaw,Math.atan2(dy,Math.max(1,d)));
    move(yaw,clamp((d-46)/24,-.45,.67));
    i.fly=u.y>a.y+10&&a.en>a.maxEn*.35;
    if(Math.abs(i.lookX)<.11&&Math.abs(i.lookY)<.11){
      if(state.live&&!run.hard&&run.target?.id===u.id)i.lock=true;
      i.fire=[true,d<19,true,true];
      for(const slot of [0,1,2,3])if(i.fire[slot]&&run.frame.weapons[slot].part?.charged)
        i.fire[slot]=(run.mounts[slot].charge??0)<.77;
    }
    return true;
  }
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(run.cinematic){i.skipCinematic=Boolean(state.fast);return i;}
  if(dockForSupply(run,i,state))return i;
  if(s<580){
    if((s>168||!state.alarm)&&sweep(['archive-a','archive-alarm']))return i;
    steer(p(603,state.alarm?0:50, s<35?-.8:-30));
    if(s<118&&a.x<45&&!state.alarm)steer(p(s+8,50,-30));
    return i;
  }
  const terminal=run.stage.mission.guide(run);
  if(terminal?.id?.startsWith('archive-terminal-')){
    if(sweep(['archive-b'],117))return i;
    if(!state.terminal||state.terminal!==terminal.id){state.terminal=terminal.id;state.scanning=false;}
    const d=range(a,terminal);
    // Gain roof clearance in the aisle before moving above the stack.
    if(!state.scanning&&a.y<31.9&&d>12){
      const aisle=terminal.x+(terminal.x>0?-1:1)*16;
      const near=range(a,p(station(a),aisle));
      const altitude=near>18&&d>100?17:36;
      steer(p(station(terminal),aisle,altitude),.96);
      if(a.en<a.maxEn*.12&&a.y<24&&d>16)i.fly=false;
    }else{
      if(a.y>31.9)state.scanning=true;
      steer({...terminal,height:31.4},.85);
    }
    if(run.interaction?.action==='scan')i.interactHeld=true;
    return i;
  }
  const boss=run.units.find(u=>u.id==='archive-claude');
  if(!boss){
    // The +45 m upper floor has alternate longitudinal aisles between stacks.
    steer(p(1322,0));return i;
  }
  if(run.archive.escapeAt==null){
    if(!state.noFire){fight(boss);return i;}
    // Keep the closest outer marble pillar between the two hulls as the pilot circles it.
    state.pillar??=run.stage.blocks.filter(b=>b.id.startsWith('archive-marble-'))
      .sort((l,r)=>range(a,l)-range(a,r))[0];
    const column=state.pillar;
    const behind=yawTo(boss,column),edge={x:column.x+Math.sin(behind)*13,z:column.z-Math.cos(behind)*13,height:-30};
    if(!run.visible(a,{...edge,y:a.y,center:a.center})){
      const turn=yawTo(column,a)+(Math.sin(behind-yawTo(column,a))>0?1:-1)*.43;
      steer({x:column.x+Math.sin(turn)*15,z:column.z-Math.cos(turn)*15,height:-30});
    }else steer(edge);
    evadeBossFire(run,i,state);
    return i;
  }
  if(s<1778)steer(p(1785,0,-26));
  const points=[[1848,-19,33],[1940,19,86],[2024,-19,139],[2095,0,180],[2165,0,180]];
  const next=points.find(([at,x,y])=>s<at+9);
  // COLLIDE-5: each shutter frame is solid now (side rails, end beams and braces 23-30 m around the shutter height;
  // the opening between its bars runs from 17 m before the shutter to 18 m after it). Before the opening the frame's
  // near beam is ahead under the rising shaft ceiling: stay under the beam, rise once inside the opening.
  const frame={1848:26,1940:79,2024:132};
  const under=next&&frame[next[0]]!=null&&s<next[0]-14?frame[next[0]]-2.8-2*a.center-1:null;
  if(s>=1778&&next){
    const [at,x,y]=next;
    // Soar in the gap. For the next deck, shift fully to its slot as it comes up.
    let targetS=a.y<y-2?at-3:at+16;
    // COLLIDE-5: the extraction deck (from s 2070, top 180.3 m) is solid: rise over its lip before crossing it.
    if(at>=2095&&s<2066&&a.y<180.6)targetS=Math.min(targetS,2064);
    steer(p(targetS,x,y),1);
    if(a.y<y+3)i.fly=true;
    if(a.y>=y+3&&a.y<178)i.fly=(Math.floor(t*10)%2)===0;
  }else if(s>=1778)steer(p(2165,0,180));
  if(s>=1620&&(!run.archive.sniper||!state.engage))sweep(['archive-d'],75);
  if(under!=null&&a.y>under-1.5)i.fly=false;
  const shot=run.archive.sniper;
  if(shot){
    // Keep the narrow approach into the second shaft opening clear of sideways QB.
    if(state.lastSniper!==shot.start){state.lastSniper=shot.start;state.snipers=(state.snipers??0)+1;}
    if(!state.noSniperDodge&&state.snipers%3!==1&&shot.fire-t<.39&&!(state.fast&&state.alarm&&s>1880&&s<1930)){
      i.x=i.x>.2?-1:i.x<-.2?1:a.x<0?1:-1;
      i.z=.10;
      i.qb=true;
    }
  }
  return i;
}

// WEAPON-CLASS: guided triggers are held while the pilot wants to fire and released once the salvo is charged.
export const archivePilot=(run,...rest)=>salvoTrigger(run,archivePilotInput(run,...rest));
