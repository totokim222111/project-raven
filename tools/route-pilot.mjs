// Shared virtual input device for repeatable local checks. No mutations to the game.
import {center,wrap,bearing,horizontal,clamp,wallEntry,flightCeiling} from '../dist/src/engine/space.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
const pos=a=>[a.x,a.y,a.z].map(x=>Math.round(x));
export function driver(r,{fast=false,first=0,trace=false,solo=false}={}){
  const decide=fast?3:9;
  let dt=1/60;
  const a=r.actor,note=r.route,report=[];
  let next=0,steer=idleInput(),section,lastTime=0,n=0,observed=null,repairAt=0;
  let climbOut=null;
  let sideways=first?-1:1,evade=0,lock=null,lastGoal=Infinity,retreat=0,stuck=0,flightUntil=0,triggerAt=0;
  const eye=()=>({x:a.x,y:a.y+a.center,z:a.z});
  function view(o){
    const yaw=bearing(a,o),pitch=Math.atan2(o.y-a.y-a.center,Math.max(horizontal(a,o),.04));
    const dx=wrap(yaw-r.view.yaw),dy=pitch-r.view.pitch;
    const speed=fast?4.2:2.86;
    steer.lookX=clamp(dx/decide,-dt*speed,dt*speed);
    steer.lookY=clamp(dy/decide,-dt*speed*.74,dt*speed*.74);
    return Math.hypot(dx,dy);
  }
  function drive(dx,dz){
    const c=Math.cos(r.view.yaw),b=Math.sin(r.view.yaw),m=Math.max(1,Math.hypot(dx,dz));
    steer.x=(c*dx+b*dz)/m;steer.z=(b*dx-c*dz)/m;
  }
  function over(o,goal,near){
    const ahead=Math.hypot(a.travelVelocity?.x??a.vx,a.travelVelocity?.z??a.vz);
    if(near>3&&ahead<3.5)stuck+=dt*decide;
    else stuck=Math.max(stuck-.42,0);
    if(stuck>.35){
      flightUntil=r.time+.65;stuck=0;
      if(Math.abs(a.vy)<.28&&a.y>7)sideways*=-1;
    }
    if(a.y<goal-.63||r.time<flightUntil)steer.fly=true;
    if(a.enDepleted||a.awaitFlyRelease||a.grounded&&a.flyHeld)steer.fly=false;
  }
  function navigate(o,aim,height=0,exact=false){
    // A waypoint on a gantry may be directly above the vehicle. Leave
    // the covered part of the deck before ascending to the platform.
    if(height>a.y+3&&horizontal(a,o)<9&&flightCeiling(a,r.stage)<height-1&&!climbOut){
      const yaw=aim.yaw??0;
      climbOut={x:o.x+Math.sin(yaw)*14,z:o.z+Math.cos(yaw)*14,until:r.time+4};
    }
    if(climbOut&&(a.y>height+.84||r.time>climbOut.until))climbOut=null;
    if(climbOut){o=climbOut;height+=2;}
    const d=horizontal(a,o),v=view(aim);
    if(d<lastGoal-1.3){lastGoal=d;observed=r.time;}
    if(d>3&&r.time-observed>2.24&&r.time>=retreat){
      sideways*=-1;retreat=r.time+.91;observed=r.time;
      lastGoal=Infinity;
    }
    drive((o.x-a.x-a.vx*.143)*.143,(o.z-a.z-a.vz*.143)*.143);
    const useBoost=fast||r.time-note.since>1;
    over(o,height+(d>15&&useBoost?5:0),d);
    if(r.time<retreat){steer.x=sideways*.92;steer.z=-.61;steer.fly=retreat-r.time<.48;return d;}
    if(v>.69&&!exact){steer.x*=.3;steer.z*=.3;}
    return d;
  }
  function pilot(){
    const st=note.step,t=r.time;
    steer=idleInput();
    if(!st||r.combatComplete)return;
    if(a.hp<.48*a.maxHp&&a.repair>0&&t>repairAt){steer.repair=true;repairAt=t+.7;}
    if(st.kind==='service'&&note.haul?.insert!=null)return;
    const guard=st.kind==='defense'||st.kind==='guard';
    if(st.kind==='flight'||st.kind==='survive'||guard){
      const ally=guard&&note.guards?.length?r.units.find(u=>u.id===note.guards[0]):null;
      const close=ally&&horizontal(a,ally);
      const foes=r.units.filter(u=>u.hp>0&&!u.departed&&!u.departing&&!u.untargetable&&u.faction==='enemy');
      if(st.escort&&ally&&(close>39||!foes.length&&close>17)){
        navigate(ally,center(ally),ally.y);
        return;
      }
      if(!foes.length)return;
      const visible=u=>wallEntry(eye(),center(u),r.stage)>=1;
      const mark=u=>st.mark?.(r,note,u)?.color;
      const giant=foes.find(u=>u.type==='c01Boss'||u.type==='c02Boss');
      const exposed=giant&&(giant.hatchOpen||giant.coreOpen||giant.stagger>0);
      const weight=u=>horizontal(a,u)+(mark(u)===0x76efde||mark(u)===0x71fbe5?-69:0)
        +(giant&&(u.type==='c01Leg'||u.type==='c02Leg')&&!exposed?-75:0)
        +(exposed&&u===giant?-90:0)+(u.id===lock?-31:0)+(visible(u)?0:91)
        +(u.id.startsWith('recall-')?-170:0)
        +(guard&&u===note.threat?-46:0)+(guard&&u.inbound?40:0);
      const u=foes.sort((a,b)=>weight(a)-weight(b))[0];
      if(!u)return;
      if(u.id!==lock){lock=u.id;triggerAt=t+(fast?.08:.32);}
      const d=horizontal(a,u),focus=center(u),v=view(focus),blocked=!visible(u);
      const plan=t-note.since,ready=plan>(fast?.22:.66);
      if(!ready)return;
      const finalPilot=u.id==='doseon-prime';
      const lean=finalPilot?.94:u.spec.boss?.56:.29;
      const unsafe=u.duelCombat?.attack||u.aim||u.attackWarningUntil>t;
      const isChief=u.id==='chief';
      if(!solo&&unsafe&&evade<t&&a.en>260){
        if(!(isChief||finalPilot)||!u.duelCombat?.attack||(u.duelCombat.attack.at-t)<=.34){
          sideways*=-1;steer.qb=true;evade=t+(isChief||finalPilot?1.45:2.6);
        }
      }
      const open=isChief&&(u.stagger>0||u.bossOpeningUntil>t);
      const want=blocked?12:open?12:isChief?26:u.type==='emitter'?21:finalPilot?32:u.spec.boss?46:36;
      steer.x=sideways*(steer.qb?1:blocked&&isChief?.9:v>.37?.03:lean);
      steer.z=v<.82?clamp((d-want)/14,-.35,1):0;
      if(isChief&&!blocked&&d>(open?24:46)&&!steer.qb&&!unsafe&&a.en>850&&!a.ab)steer.ab=true;
      if(blocked||d>want+7||isChief&&u.y>a.y+4)over(u,Math.min(27,blocked?Math.max(a.y+3,18):u.y+1.06),d);
      if(d<8&&v>1.2)steer.z=-.73;
      const front=note.deckFront;
      if(front&&!front.crossed&&horizontal(a,front)-front.radius<33&&a.y<8)steer.fly=true;
      if(st.witness&&ally&&close<23){
        const radial=bearing(a,ally)-a.yaw;
        steer.x=-Math.sin(radial);steer.z=-Math.cos(radial);
      }
      if(!blocked&&v<(fast?.31:.24)&&triggerAt<=t){
        const fire=fast||isChief||Math.sin(t*4.1)>-.76;
        const cycle=t%(fast?1.04:1.55);
        const blade=isChief?(d<(open?24:18)&&Math.abs(u.y-a.y)<12&&v<.42):(d<9&&v<.18);
        steer.fire=[fire,blade,isChief||cycle<.68,fast?cycle<.71:cycle>.61&&cycle<1.26];
      }
      if(trace&&n%180<decide)console.log('duel',Math.round(t),pos(a),u.id,pos(u),u.hp,'line',!blocked,'angle',+v.toFixed(2),'AP',a.hp);
      return;
    }
    if(st.kind==='wait'||st.kind==='negative')return;
    if(st.kind==='approach'){
      const o=st.site;navigate(o,{x:o.x,y:o.y+2.86,z:o.z},o.y,true);return;
    }
    if(st.kind==='release'){
      const o=st.site;
      navigate({x:o.x+o.w*.5+5,z:o.z},{x:o.x+o.w+20,y:a.y+2,z:o.z});return;
    }
    if(st.kind==='escort'){
      const car=r.stage.blocks[0];
      const goal=note.joined?st.site:{x:car.x,z:car.z-1};
      navigate(goal,{...goal,y:6},note.joined?0:car.h+1.72,true);return;
    }
    const available=st.choices?.(note);
    const o=st.marker?.(note)??available?.[first%available.length]??st.site??r.stage.mission.contact(r);
    if(!o)return;
    if(st.kind==='weigh'||st.kind==='stamp'){
      navigate(o,{x:o.x,y:o.y+1.3,z:o.z},o.y,true);return;
    }
    const angle=o.yaw??0,range=o.carrier?8:7;
    const dest={x:o.x+range*Math.sin(angle),z:o.z+range*Math.cos(angle)};
    const height=Math.max(-1.7,o.y-(o.carrier?2.62:2.13));
    // When the console sits under a transverse beam, approach from below it.
    // A straight descent over the marker ends on the roof.
    const ceiling=o.id?.startsWith('tap-')?
      flightCeiling({...dest,y:height,center:a.center,radius:a.radius},r.stage):r.stage.limits.ceiling;
    const d=navigate(dest,o,height);
    if(ceiling<r.stage.limits.ceiling-1){
      if(a.hovering)steer.fly=!a.flyHeld;
      else if(d<34||a.y>ceiling-8)steer.fly=false;
      if(a.y>ceiling&&d<26){
        const back=bearing(a,dest)-a.yaw;
        steer.x=-Math.sin(back);steer.z=-Math.cos(back);
      }
    }
    // Approach the supply port from the quay. Let go of the switch on
    // transfer so a broken connection can be armed again.
    if(!note.consumed&&(d<1.8||!o.carrier&&r.interaction?.physical))steer.interactHeld=true;
    if(trace&&n%180<decide)console.log('approach',Math.round(t),o.id,pos(a),d.toFixed(2),steer.interactHeld,r.interaction?.physical,steer.fly,a.grounded,Math.round(a.en),a.awaitFlyRelease,Math.round(a.travelVelocity?.x));
  }
  return {report,get since(){return lastTime;},read(delay=1/60){
    dt=delay;
    if(section!==note.step){
      if(report.length)report.at(-1).seconds=+(r.time-lastTime).toFixed(1);
      climbOut=null;section=note.step;lastTime=r.time;stuck=0;flightUntil=0;lock=null;
      next=n;observed=r.time;lastGoal=Infinity;retreat=0;
      report.push({id:section?.id??section?.label,at:+lastTime.toFixed(1),ap:a.hp,repair:a.repair,where:pos(a)});
      if(trace)console.log('leg',report.at(-1));
    }
    if(n===next){next=n+decide;pilot();}
    const input={...steer,fire:[...steer.fire]};
    if(n!==next-decide){input.qb=false;input.repair=false;}
    n++;return input;
  }};
}
