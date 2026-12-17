import {RavenSortie,harborUnit} from './raven-sortie.mjs';
import {incomingThreat} from './incoming.mjs';
import {frameStats} from './parts.mjs';
import {displayMeters} from '../engine/src/engine/space.mjs';
import {scanSites,zones,wreck,arena,groups,unitTypes,terrainHeight,surface,standingSurface,obstruction} from './field.mjs';
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const wrap=n=>Math.atan2(Math.sin(n),Math.cos(n));
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const mix=(a,b,t)=>a+(b-a)*t;
const asPoint=(x,y,z)=>({x,y,z});
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
function axis(a,b){const d=dist(a,b)||1;return {x:(b.x-a.x)/d,y:(b.y-a.y)/d,z:(b.z-a.z)/d};}
const neutral={moveX:0,moveY:0,turn:0,tilt:0,shoot:[],press:[]};
export class Battle{
  constructor(profile,id=globalThis.crypto?.randomUUID?.()??String(Date.now())){
    this.id=id;this.assembly={...profile.assembly};this.stats=frameStats(profile.assembly,profile.up);
    this.events=[];this.flags={};this.spawned={};this.serial=0;this.scan=0;this.scanCount=0;
    this.phase='scan';this.bounty=0;this.ammoCost=0;this.box=null;this.checkpoint=null;this.rings=[];
    this.core=new RavenSortie(this);this.warning=null;this.warnBeat=-Infinity;
    this.radio('t01');
  }
  get p(){return this.core.pilot;}
  get racks(){return this.core.mounts;}
  get units(){return this.core.units;}
  get shots(){return this.core.projectiles;}
  get hard(){return this.core.hard;}
  get targetUnit(){return this.core.target;}
  get lockTime(){return this.core.aimTime;}
  get status(){return this.core.status;}
  get time(){return this.core.time;}
  set time(t){this.core.time=t;}
  get kills(){return this.core.kills;}
  emit(type,data={}){this.events.push({type,...data});}
  radio(key){if(!this.flags[key]){this.flags[key]=true;this.emit('radio',{key});}}
  spawn(group){
    if(this.spawned[group])return;this.spawned[group]=true;
    for(const [kind,x,d,h] of groups[group]){
      this.units.push(harborUnit(++this.serial,kind,group,x,-d,h));
    }
  }
  get marker(){
    if(this.phase==='scan'){const s=scanSites[this.scanCount];return {...s,y:terrainHeight(s.x,s.z)+7,label:s.tag};}
    if(this.phase==='alarm')return {x:34,y:15,z:-565,label:'여수로 진입'};
    if(this.phase==='canal')return {x:18,y:23,z:-995,label:'검역 방벽으로'};
    if(this.phase==='wall'){const u=this.units.find(u=>u.kind==='wall'&&u.hp>0);return u?{x:u.x,y:u.y+4,z:u.z,label:'방벽기 격파 · 측면 우회'}:{x:0,y:15,z:-1395,label:'게이트 진입'};}
    if(this.phase==='gate')return {x:0,y:15,z:-1500,label:'게이트 광장'};
    const boss=this.units.find(u=>u.kind==='boss');return boss?{x:boss.x,y:boss.y+12,z:boss.z,label:'새우 예수 골렘'}:{x:0,y:19,z:-1790,label:'항만 게이트'};
  }
  get zone(){return zones.find(z=>-this.p.z<z.end)||zones[3];}
  get boss(){return this.units.find(u=>u.kind==='boss'&&u.hp>0);}
  scanNow(){
    if(this.scan>0)return false;
    this.scan=this.stats.scanCycle;
    this.emit('scan',{pos:asPoint(this.p.x,standingSurface(this.p.x,this.p.z,this.p.y)+.65,this.p.z)});
    if(this.phase==='scan'){
      const s=this.marker;const d=dist(this.p,s),bearing=Math.abs(wrap(heading(this.p,s)-this.p.yaw));
      if(d<=112&&(d<46||bearing<.54)){
        this.radio('t0'+(this.scanCount+3));this.scanCount++;
        if(this.scanCount===4){this.phase='alarm';this.emit('identity');this.radio('t07');this.spawn('alarm');}
        return true;
      }
      this.emit('notice',{text:d<=this.stats.scanRange&&d>112?'신호 탐지 · '+displayMeters(112)+' m 이내로 접근해 해독':'표적을 조준선 안에 두고 스캔'});return false;
    }
    if(this.box&&!this.flags.box&&dist(this.p,this.box)<70){this.flags.box=true;this.emit('notice',{text:'검역관 블랙박스 회수  +20,000 CR'});return true;}
    if(this.spawned.canal&&!this.flags.relic&&dist(this.p,wreck)<70){this.flags.relic=true;this.radio('t09');this.spawn('wreck');this.radio('t10');return true;}
    this.emit('notice',{text:'스캔 펄스 발신'});return false;
  }
  progression(){
    if(this.status!=='active')return;
    this.constrain();
    const d=-this.p.z;
    if(this.time>2.4)this.radio('t02');
    if(this.phase==='alarm'&&d>=495){this.phase='canal';this.spawn('canal');this.radio('t08');}
    if(this.phase==='canal'&&d>=982){
      this.phase='wall';this.spawn('wall');this.radio('t11');
      this.checkpoint=this.snapshot();this.emit('notice',{text:'검역 방벽 · 체크포인트 기록'});
    }
    if(this.phase==='wall'){
      const open=this.units.every(u=>u.kind!=='wall'||u.hp<=0);
      if(open||d>=1280&&Math.abs(this.p.x)>85&&this.p.y>30){this.phase='gate';this.flags.flank=!open;this.emit('notice',{text:'항만 게이트 접근 허가'});}
    }
    if(this.phase==='gate'&&d>=1430){this.phase='boss';this.spawn('boss');this.radio('t12');this.emit('boss');}
  }
  snapshot(){
    return structuredClone({flight:this.core.snapshot(),spawned:this.spawned,flags:this.flags,phase:this.phase,
      scanCount:this.scanCount,bounty:this.bounty,ammoCost:this.ammoCost,serial:this.serial,box:this.box});
  }
  retry(){
    if(!this.checkpoint)return false;
    const {flight,...stage}=structuredClone(this.checkpoint);
    Object.assign(this,stage);this.core=new RavenSortie(this);this.core.restore(flight);
    this.scan=0;this.rings=[];this.events=[];this.warning=null;this.warnBeat=-Infinity;
    this.emit('notice',{text:'체크포인트 재개'});return true;
  }
  salvoTargets(first,range){
    const p=this.p;
    return [first,...this.units.filter(u=>u!==first&&u.hp>0&&dist(p,u)<range&&
      Math.abs(wrap(heading(p,u)-p.yaw))<.70&&this.core.visible(this.core.actor,u))];
  }
  constrain(){
    const p=this.p,ceiling=this.phase==='scan'?486:this.phase==='alarm'?998:this.phase==='canal'?1400:this.phase==='wall'?1374:1835;
    p.z=clamp(p.z,-ceiling,22);
    if(this.phase!=='boss')return;
    const dx=p.x-arena.x,dz=p.z-arena.z,d=Math.hypot(dx,dz);
    if(d<arena.r-3&&!this.flags.sealed){this.flags.sealed=true;this.emit('notice',{text:'수문 폐쇄 · 제1 항만 교전 구역'});}
    if(this.flags.sealed&&d>arena.r){p.x=arena.x+dx/d*arena.r;p.z=arena.z+dz/d*arena.r;}
  }
  afterHit(u){
    if(u.hp<=0){
      this.bounty+=unitTypes[u.kind].reward;this.emit('kill',{pos:{...u},kind:u.kind});
      if(u.kind==='courier'){this.box={x:u.x,y:terrainHeight(u.x,u.z)+7,z:u.z,name:'검역관 블랙박스'};this.emit('notice',{text:'운반기 격파 · 블랙박스 신호 발견'});}
      if(u.kind==='ace'){this.flags.ace=true;this.radio('ace-down');}
      if(u.kind==='boss'){this.phase='clear';this.core.status='won';this.radio('t14');this.emit('clear');}
    }else if(u.kind==='boss'&&!this.flags.phase2&&u.hp<=unitTypes.boss.ap*.5){
      this.flags.phase2=true;this.core.cancelPattern(u);u.cooldown=1.3;u.pattern=0;this.radio('t13');this.spawn('reinforcements');this.emit('phase2');
    }
  }
  hit(amount,impact,action='bolt',source=null){
    this.core.hit(this.core.actor,amount,impact,'enemy',this.p,1,action,source);
  }
  damage(u,amount,impact,from,kind,direct=1){this.core.hit(u,amount,impact,'player',u,direct,kind,from);}
  enemyShot(u,from,dir,speed,kind,damage,impact,life,guide=null){
    const w=guide?{...guide,directHit:1}:{directHit:1};
    const p=this.core.shot('enemy',from,dir,speed,damage,impact,speed*life,kind,guide?'player':null,-1,0,w);
    p.ownerId=u.id;return p;
  }
  advanceRings(dt){
    for(const ring of this.rings){
      const before=ring.radius;ring.radius+=105*dt;ring.life-=dt;
      const d=Math.hypot(this.p.x-ring.x,this.p.z-ring.z);
      if(!ring.crossed&&d<ring.radius+4&&d>before-4&&this.p.y<ring.y+14){this.hit(ring.damage,280,'ring',ring);ring.crossed=true;}
    }
    this.rings=this.rings.filter(r=>r.life>0);
  }
  attack(u){
    const p=this.p,kind=u.kind,boss=kind==='boss',t=unitTypes[kind],mark=u.mark||p,at={x:u.x,y:u.y+2,z:u.z};
    const d=axis(at,mark);u.pattern++;
    if(boss&&u.action==='ring'){
      this.rings.push({x:u.x,y:terrainHeight(u.x,u.z)+2,z:u.z,radius:0,life:2.25,damage:690});
    }else if(boss&&u.action==='slam'||kind==='ace'&&u.action==='lunge'){
      const h=heading(u,mark),distance=Math.min(Math.hypot(u.x-mark.x,u.z-mark.z),boss?60:55);
      u.rush={x:Math.sin(h),z:-Math.cos(h),distance,elapsed:0,duration:boss?.52:.46};
      u.yaw=h;
    }else{
      const turn=(a,elevation=0)=>{const x=d.x*Math.cos(a)-d.z*Math.sin(a),z=d.x*Math.sin(a)+d.z*Math.cos(a),y=d.y+elevation;
        const len=Math.hypot(x,y,z);return {x:x/len,y:y/len,z:z/len};};
      if(u.action==='fan'){
        // A horizontal guided fan leaves a central gap for a committed approach.
        for(let j=0;j<12;j++){
          const a=(j<6?j-6:j-5)*.14;
          this.enemyShot(u,at,turn(a,.24+Math.abs(a)*.22),78,'barrage',80,62,3.5,{turnRate:1.15,ignition:.32,guidanceSeconds:1.8,terminalDistance:13});
        }
        // The heavy anchor is a slower, separate projectile. Only it trips the danger ring.
        this.enemyShot(u,at,d,79,'heavyOrb',610,205,4.1);
      }else if(u.action==='cross'){
        // Crossed rows travel at different speeds. Gain altitude or slip between the arms.
        for(const sign of [-1,1])for(let j=1;j<=4;j++){
          this.enemyShot(u,at,turn(sign*j*.073,0),118,'bolt',95,44,2.7);
          this.enemyShot(u,at,turn(0,sign*j*.077),86,'barrage',110,60,3.3);
        }
        this.enemyShot(u,at,d,108,'heavyOrb',530,240,3.4);
      }else if(u.action==='spiral'){
        u.volley={dx:d.x,dy:d.y,dz:d.z,wait:0,left:5};
      }else if(u.action==='beam'||u.action==='rail'){
        this.enemyShot(u,at,d,boss?172:142,'redbeam',boss?710:520,boss?260:182,2.6);
      }else if(u.action==='mortar'){
        this.enemyShot(u,at,d,68,'heavyOrb',560,300,3.55);
      }else{
        const count=kind==='wall'?5:kind==='courier'?2:1;
        for(let j=0;j<count;j++)this.enemyShot(u,at,turn((j-(count-1)/2)*(kind==='wall'?.076:.032)),kind==='drone'?100:134,
          'bolt',kind==='wall'?t.attack/3:t.attack,52,2.5);
      }
      this.emit('enemyFire',{pos:at,kind:u.action==='beam'||u.action==='rail'?'laser':u.action==='fan'?'missile':'carbine'});
    }
    u.cooldown=boss?(this.flags.phase2?1.95:2.35):t.period;
  }
  advancePattern(u,dt){
    const rush=u.rush;
    if(rush){
      const step=Math.min(dt,rush.duration-rush.elapsed);rush.elapsed+=step;
      const travel=step*rush.distance/rush.duration;
      const dest={x:clamp(u.x+rush.x*travel,-183,183),y:u.y,z:clamp(u.z+rush.z*travel,-1812,3)};
      if(!obstruction(u,dest)){u.x=dest.x;u.z=dest.z;}else rush.elapsed=rush.duration;
      if(rush.elapsed+1e-8>=rush.duration){
        const boss=u.kind==='boss',p=this.p;u.rush=null;
        if(Math.hypot(p.x-u.x,p.z-u.z)<(boss?35:17)&&Math.abs(p.y-u.y)<(boss?27:18))this.hit(boss?780:620,360,'smash',u);
        this.emit('slam',{pos:{x:u.x,y:u.y,z:u.z},boss});
      }
      return true;
    }
    const v=u.volley;
    if(!v)return false;
    v.wait-=dt;if(v.wait>0)return true;
    // Rotate three open lanes around the initially telegraphed axis. The origin moves with the boss.
    const at={x:u.x,y:u.y+2,z:u.z},flat=Math.hypot(v.dx,v.dz)||1;
    for(let j=0;j<3;j++){
      const a=(5-v.left)*.44+j*Math.PI*2/3,side=.24*Math.cos(a),rise=.24*Math.sin(a);
      const dx=v.dx-v.dz/flat*side,dy=v.dy+rise,dz=v.dz+v.dx/flat*side,n=Math.hypot(dx,dy,dz);
      this.enemyShot(u,at,{x:dx/n,y:dy/n,z:dz/n},96,'spiral',125,55,3.0);
    }
    this.emit('enemyFire',{pos:at,kind:'missile'});v.wait+=.18;
    if(!--v.left)u.volley=null;
    return true;
  }
  flyContact(u,dt){
      const t=unitTypes[u.kind],p=this.p,boss=u.kind==='boss',d=dist(u,p);
      if(d>600)return;
      if(this.advancePattern(u,dt))return;
      if(u.wind>0){u.wind-=dt;if(u.wind<=0)this.attack(u);return;}
      if(this.evade(u,dt))return;
      const a=heading(u,p);u.yaw+=clamp(wrap(a-u.yaw),-dt*(u.kind==='wall'?.44:2.9),dt*(u.kind==='wall'?.44:2.9));
      const high=u.kind==='drone'||u.kind==='courier'||u.kind==='ace'||boss&&this.flags.phase2;
      const keep=boss?90:u.kind==='ace'?90:u.kind==='wall'?140:116,travel=u.kind==='wall'?2.7:boss?19:u.kind==='ace'?44:high?24:13;
      const strafe=Math.sin(this.time*(u.kind==='ace'?1.8:.69)+u.id)*travel*(u.kind==='wall'?.14:.87);
      const approach=clamp((d-keep)/90,-.45,1)*travel;
      let x=clamp(u.x+(Math.sin(a)*approach+Math.cos(a)*strafe)*dt,-183,183);
      let z=clamp(u.z+(-Math.cos(a)*approach+Math.sin(a)*strafe)*dt,-1812,3);
      if(boss){x=clamp(x,-106,106);z=clamp(z,-1705,-1490);}
      if(high||surface(x,z)<=u.y+2){u.x=x;u.z=z;}
      const altitude=high?(u.kind==='boss'?37:(u.alt||32))+Math.sin(this.time*1.2+u.id)*6:t.size*.62;
      u.y=mix(u.y,surface(u.x,u.z)+altitude,Math.min(1,dt*(high?1.5:5)));
      u.cooldown-=dt;
      if(u.cooldown<=0&&d<t.range&&!obstruction(u,p)){
        const sequence=boss?(this.flags.phase2?['fan','ring','spiral','beam','cross','slam']:['beam','slam','cross']):
          u.kind==='ace'?['shot','rail','lunge']:u.kind==='wall'?['shot','mortar']:['shot'];
        u.action=sequence[u.pattern%sequence.length];
        u.mark={x:p.x+clamp(p.vx*.12,-15,15),y:p.y,z:p.z+clamp(p.vz*.12,-15,15)};
        u.wind=boss?(u.action==='beam'?.86:1.15):u.action==='mortar'?.80:u.action==='rail'?.68:u.kind==='ace'?.45:.32;
        if(boss||['lunge','rail','mortar'].includes(u.action))this.emit('tell',{pos:{...u},target:u.mark,kind:u.action});
      }
  }
  evade(u,dt){
    if(!['drone','ace','courier'].includes(u.kind)&&!(u.kind==='boss'&&this.flags.phase2))return false;
    u.dodgeWait=Math.max(0,u.dodgeWait-dt);
    if(!u.dodge&&!u.dodgeWait){
      const shot=this.shots.find(s=>{
        if(s.owner!=='player'||s.age<.06||s.speed<1)return false;
        const dx=u.x-s.x,dy=u.y-s.y,dz=u.z-s.z,vv=s.vx*s.vx+s.vy*s.vy+s.vz*s.vz;
        const t=(dx*s.vx+dy*s.vy+dz*s.vz)/vv;
        return t>.16&&t<.56&&Math.hypot(dx-s.vx*t,dy-s.vy*t,dz-s.vz*t)<u.radius+2;
      });
      if(shot){
        const sign=(u.id+u.pattern+Math.floor(this.time))%2?1:-1,n=Math.hypot(shot.vx,shot.vz)||1;
        u.evasionX=-shot.vz/n*sign;u.evasionZ=shot.vx/n*sign;
        u.dodge=u.kind==='ace'?.32:.26;u.dodgeWait=u.kind==='ace'?2.15:u.kind==='boss'?3.1:3.8;
        this.emit('enemyDash',{pos:{x:u.x,y:u.y,z:u.z}});
      }
    }
    if(!u.dodge)return false;
    const step=Math.min(dt,u.dodge),speed=u.kind==='ace'?85:u.kind==='boss'?57:65;
    const x=clamp(u.x+u.evasionX*speed*step,-183,183),z=clamp(u.z+u.evasionZ*speed*step,-1812,3);
    if(!obstruction(u,{x,y:u.y,z})){u.x=u.kind==='boss'?clamp(x,-106,106):x;u.z=u.kind==='boss'?clamp(z,-1705,-1490):z;}
    u.dodge=Math.max(0,u.dodge-step);return true;
  }
  step(dt,controls=neutral){
    if(this.status!=='active'||dt<=0)return;
    this.scan=Math.max(0,this.scan-dt);if(controls.scan)this.scanNow();
    this.core.tick(dt,controls);
    this.warning=this.status==='active'?incomingThreat(this.core,this.rings):null;
    if(!this.warning){this.warnBeat=-Infinity;return;}
    if(this.time-this.warnBeat>=this.warning.period){
      this.warnBeat=this.time;this.emit('incoming',{eta:this.warning.eta});
    }
  }
}
