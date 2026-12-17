import {barrier,flight,hull,station,wave,delay,control,clamp} from '../routing.mjs';
import {carrier,carrierSave,reserveTender} from '../carrier.mjs';
import {rivalSpec,trackPilot} from '../rival-flight.mjs';
import {enemies} from '../../content/stages.mjs';
import {center,wallEntry} from '../../engine/space.mjs';

const black={id:'ebony',paint:0x242831,rim:0xffb564};
const white={id:'shell',paint:0xe7e5d7,rim:0xa0e4ff};
const boardSide=19,mid=9;
export const pitch=9;
const index=(i,j)=>(j+mid)*boardSide+i+mid;
const links=Array.from({length:361},(_,i)=>[i-19,i+19,i-1,i+1]
  .filter(q=>q>=0&&q<361&&Math.abs(q%19-i%19)<2));
// Local reading of the two atari positions. No scoring or end-game adjudication.
function chain(board,first){
  const side=board[first],members=new Set([first]),liberties=new Set();
  for(const q of members)for(const p of links[q]){
    if(board[p]===side)members.add(p);
    else if(!board[p])liberties.add(p);
  }
  return {members,liberties};
}
export function tryStone(grid,i,j,side){
  const q=index(i,j);
  if(Math.abs(i)>9||Math.abs(j)>9||grid[q])return null;
  const board=grid.slice(),taken=[];
  board[q]=side;
  for(const n of links[q])if(board[n]===-side){
    const {members,liberties}=chain(board,n);
    if(!liberties.size)for(const v of members){board[v]=0;taken.push(v);}
  }
  const free=chain(board,q).liberties.size;
  return free?{board,taken,free,q,side,i,j}:null;
}
const hand=first=>first?1:-1;
export function layout(){
  const moves=[];
  for(const h of [-1,1]){
    // Shell has three stones in atari on the right. On the other shore the
    // same three stones belong to the other clock.
    for(const j of [-1,0,1]){
      moves.push([h*4,j,h],[h*3,j,-h],[h*5,j,-h]);
    }
    moves.push([h*4,-2,-h]);
    for(const [i,j,d] of [[7,6,1],[6,6,-1],[6,5,-1],[6,-5,1],[7,-5,-1],[1,-4,1],[2,-5,-1]])moves.push([h*i,j,h*d]);
  }
  return moves;
}
export function review(first){
  let grid=new Int8Array(361);
  for(const [i,j,c] of layout())grid[index(i,j)]=c;
  const h=hand(first);
  // Find the best local capture, replay with colours exchanged. The side
  // that lost now plays on its own last liberty before the other can take it.
  const candidates=(board,side)=>[-4,4].map(i=>tryStone(board,i,2,side)).filter(Boolean);
  const a=candidates(grid,h).sort((p,q)=>q.taken.length-p.taken.length)[0];
  const threats=candidates(a.board,-h).filter(p=>p.taken.length);
  const replies=threats.map(t=>tryStone(a.board,t.i,t.j,h)).filter(Boolean);
  const b=replies.sort((p,q)=>q.free-p.free)[0];
  return [a,b];
}
export const groups=['go-drop-w','go-drop-e','go-lift-w','go-lift-e'];
export const wing=i=>i<0?'w':'e';
export function depth(s,id,t){
  const change=s?.stones?.[id],initial=id.startsWith('go-drop-');
  if(change==null)return initial?0:-5.15;
  const a=clamp((t-change)/.931),q=a*a*(3-2*a);
  return (initial?-q:q-1)*5.15;
}

// A board press closes the four orthogonal liberties. The target is frozen
// when the warning starts. Movement during the tell always beats the press.
const dirs=[[-1,0],[1,0],[0,-1],[0,1]];
const occupied=new Set([...layout(),[-4,2],[4,2]].map(([i,j])=>index(i,j)));
export const topOfPress=14.23;
export function stonePulse(r,s){
  const t=r.time,reply=s.step?.id==='gote';
  const boss=r.units.find(o=>o.id===(reply?'game-b':'game-a')&&o.hp>0);
  if(!boss||s.step?.id!==(reply?'gote':'sente')){
    if(s.net&&s.net.release==null)s.net.release=t;
    s.nextPress=null;return;
  }
  s.nextPress??=t+(reply?2.87:4.12);
  if(t>=s.nextPress&&boss.stagger<=0&&boss.recoil<=0){
    const a=r.actor,velocity=a.travelVelocity;
    const lead=reply?.394:.102;
    const i=Math.max(-8,Math.min(8,Math.round((a.x+velocity.x*lead)/pitch)));
    const j=Math.max(-8,Math.min(6,Math.round((a.z+velocity.z*lead)/pitch)));
    const holes=dirs.map(([u,v])=>{
      const x=i+u,z=j+v;
      if(occupied.has(index(x,z))||Math.abs(x)===8&&Math.abs(z)===5||
         Math.abs(z)>=7&&Math.abs(x)<=3)return null;
      return {x:x*pitch,z:z*pitch};
    });
    const tell=reply?1.153:1.526;
    s.net={at:t,fire:t+tell,off:t+tell+(reply?4.33:4.18),holes,x:i*pitch,z:j*pitch};
    s.nextPress=t+(reply?7.614:9.151);
    r.emit('machine',{action:'knock',id:'clock'});
  }
  const net=s.net;
  if(!net||net.fired||t<net.fire||net.release!=null)return;
  net.fired=true;
  const a=r.actor;
  const p={x:net.x,y:.13,z:net.z},reach=reply?9.35:7.94;
  r.emit('machine',{action:'join',id:'stone'});
  if(a.y<7.2&&a.y>-.74&&Math.hypot(a.x-p.x,a.z-p.z)<reach&&wallEntry(p,center(a),r.stage)>=1){
    r.hit(a,reply?1020:710,reply?498:363,'enemy',center(a),1,'ring',p,null,boss.id);
    r.emit('projectileImpact',{pos:p,normal:{x:0,y:1,z:0},owner:'enemy',action:'ring',force:.84});
  }
}
function ease(t){const x=clamp(t);return x*x*(3-2*x);}
export function liftAt(net,t){
  if(!net||t<net.fire)return 0;
  const opened=Math.min(net.off,net.release??Infinity);
  return ease((Math.min(t,opened)-net.fire)/.586)*(1-ease((t-opened)/.792));
}
function followPress(r,s,links){
  const raise=liftAt(s.net,r.time);
  for(let i=0;i<4;i++){
    const q=links['go-press-'+i];if(!q)continue;
    const hole=s.net?.holes[i];
    const high=hole?topOfPress*raise:0;
    if(q.body.enabled&&q.origin.top>0||high>0){
      const prev=q.origin.top??0,up=high>prev;
      const x=hole?.x??q.origin.x,z=hole?.z??q.origin.z;
      // A falling plunger carries the body down. A rising one can lift
      // it mid-jump but never captures the pilot once the feet clear.
      for(const body of [r.actor,...r.units]){
        if(!(body.hp>0))continue;
        const delta=body.y-prev;
        if(delta<-.27||Math.abs(delta)>.28&&(!up||body.y>high))continue;
        if(Math.hypot(body.x-x,body.z-z)>3.723+body.radius*.26)continue;
        if(body.vy>0&&body.y>=high)continue;
        if(body.y>high+.015&&!body.grounded)continue;
        body.y=high;body.vy=Math.max(0,body.vy);
      }
      Object.assign(q.origin,{x,z,y:high-topOfPress,top:high});
    }
    q.body.enabled=q.fine.enabled=high>.005;
  }
}

function moveCourt(r,s,links){
  followPress(r,s,links);
  const a=r.actor;
  for(const id of groups){
    const link=links?.[id];if(!link)continue;
    const y=depth(s,id,r.time),prior=link.origin.y;
    const side=id.endsWith('w')?-1:1,drop=id.startsWith('go-drop-');
    const dy=y-prior;
    if(dy&&a.grounded&&Math.abs(a.x-side*4*pitch)<3.2&&
       Math.abs(a.z-(drop?0:2*pitch))<(drop?pitch+3.2:3.2)&&
       Math.abs(a.y-Math.max(0,4.27+prior))<.123){
      a.y=Math.max(0,4.27+y);
    }
    link.origin.y=y;link.body.enabled=link.fine.enabled=y> -4.27;
  }
}
function sink(run,move,count,now){
  const s=run.route,at=now?run.time-40:run.time;
  s.stones??={};
  s.lastPoint={x:move.i*pitch,z:move.j*pitch,at};
  s.stones['go-lift-'+wing(move.i)]=at;
  if(move.taken.length)s.stones['go-drop-'+wing(move.i)]=at+.74;
  if(!now){
    run.route.stoneAt=run.time;run.route.flash={text:count===1?'세 점 따냄':'한 수 빠른 응수',until:run.time+2.4};
    run.emit('machine',{action:count===1?'capture':'stone',id:'game'});
  }
  run.route.move=count;
}
const base={x:0,z:-5,width:70,depth:59,orbit:.715,height:6.423,amplitude:4.733,rate:.86,intro:1.46};
function verdict(r,s){
  let last=s.first??0;
  for(let n=0;n<4;n++)if(s.loss[n]>s.loss[last])last=n;
  s.quadrant=last;
  r.zones.add('kifu-'+last);
}
function afterHit(r,u,before){
  if(u.id!=='game-a'||before<=u.hp)return;
  // Damage from the first bout is sampled only when an impact arrives.
  // Forecast the most costly sector. Never look up upcoming pilot inputs.
  const a=r.actor,dx=a.x-u.x,dz=a.z-u.z;
  const n=Math.abs(dx)>Math.abs(dz)?(dx<0?0:1):(dz<0?2:3);
  r.route.loss[n]+=before-Math.max(0,u.hp);
}
const evasions=[[-.25,-1],[.25,1],[1,-.25],[-1,.25]];
function pilot(r,u,dt){
  if(u.id!=='game-a'&&u.id!=='game-b')return false;
  const s=r.route,reply=u.id==='game-b',sector=s.quadrant??0;
  const side=hand(s.first)*(reply?-1:1);
  if(!u.started){
    u.started=true;u.flight.side=side;
    u.strategy=reply?{...base,height:12.8,orbit:1.036,rate:1.22,amplitude:7.491,intro:.92}:base;
  }
  const t=trackPilot(r,u,dt,u.strategy);
  if(u.stagger>0||u.recoil>0||u.duelCombat?.attack)return true;
  if(t>=(u.change??(reply?1.373:3.42))){
    u.change=t+(reply?4.25:7.34);
    const [dx,dz]=reply?evasions[sector]:[side,.38];
    const turn=u.x*dx+u.z*dz>44?-1:1;
    u.flight.side*=-1;
    u.vx+=turn*dx*36;u.vz+=turn*dz*36;
    if(reply)u.flight.climbUntil=r.time+.67;
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx:turn*dx,dz:turn*dz});
  }
  return true;
}
function dial(n){
  const label=n?'백':'흑';
  return {...station(n?'white':'black',label+' 시계',label+' 누르기',hand(n)*8.6,71,2.486,-hand(n)*.265),
    legend:label,readout:'계시',kind:'gauge',seconds:.357};
}
const courtPiece=(id,x,z)=>({...barrier(id,x,z,10.82,12.45,18.3),bottom:-3.62});
export function operation(){
  const clocks=[dial(0),dial(1)],decks=[{...hull(0,0,172,172),goban:true},hull(0,134,179,22),hull(0,-113.5,143,25),hull(0,-93.5,16,15)];
  for(const x of [-54,0,54])decks.push(hull(x,104.5,14.3,37));
  const bridges=[],towers=[];
  for(const side of [-1,1]){
    decks.push(hull(100*side,0,28,44));
    for(const z of [-33,33])towers.push(courtPiece('gallery-'+side+'-'+z,side*100,z));
    for(const z of [-49,49])bridges.push(barrier('lamp-'+side+'-'+z,side*75,z,6,5.6,10.76));
  }
  const slips=[-1,1].map(side=>({...station(side<0?'seal-w':'seal-e',side<0?'서편 접수대':'동편 접수대','입회패 수령',side*99,33,20.46,-side*1.034),
    legend:'접수',readout:'발급',kind:'tape',seconds:.652}));
  const reader=side=>({...station(side===-1?'west':'east',side===-1?'서편 기록실':'동편 기록실','기보 판독',side*99,-33,20.463,-side*1.086),
    legend:side===-1?'서편':'동편',readout:'기보',kind:'tape',seconds:.71});
  const logs=[reader(-1),reader(1)];
  const seat={...station('seat','입회인석','입회 서명',0,-113.1,2.21),legend:'입회',readout:'공석',seconds:.637};
  const lost={...station('record','기보 보관함','접힌 기보 회수',-38,-111,2.185,.771),
    legend:'기보',readout:'유실',short:'접힌 기보'};
  const plates=[-1,1].map(side=>({id:'last-'+wing(side),x:side*36,y:.02,z:18,height:.02,w:6.54,d:6.54,passive:true,name:'빈 교점'}));
  const send=side=>({...station(side<0?'send-w':'send-e',side<0?'서편 검토대':'동편 검토대','답수 전송',side*98,0,2.12,-side*1.57),
    legend:'검토',readout:'복기',kind:'wheel',seconds:.648});
  const terminals=[send(-1),send(1)];
  const jack=carrier(0,34);
  const variants=[black,white];
  return {
    landscape:'byoyomi',inscription:'99　／　100',atStart:'a',syncMoving:moveCourt,
    limits:{x:116,z:143,ceiling:85},start:{x:0,z:139},blocks:[...towers,...bridges],
    decks,sites:[...clocks,...logs,seat,lost,...plates,...slips,...terminals,jack],optional:lost,
    checkpoints:[{id:'review',beforeWave:'review',x:0,z:59,height:0,yaw:0,name:'복기'},carrierSave(jack)],
    enemies:{
      spam:{...enemies.spam,hp:1264,stability:430,name:'입회 경비기'},
      drone:{...enemies.drone,hp:772,stability:354,name:'기록 정찰기'},
      bulwark:{...enemies.bulwark,name:'기원 집행기',hp:5440,stability:1063},
      koala:rivalSpec('코알라 · 첫 대국','rival-koala',15860,1710,[4,1,1.18,2,1.29],{range:37,speed:29.48,liveries:variants}),
      koala2:rivalSpec('코알라 · 재대국','rival-koala',18840,1890,[4,1,1.31,3,1.45],{range:30.46,speed:32.12,liveries:variants})
    },
    livery:(r,id)=>id==='game-a'?variants[r.route.first??0]:id==='game-b'?variants[1-(r.route.first??0)]:null,
    bounties:{koala:21800,koala2:25900},
    look:{direction:[-.625,.34,-.71],key:0xffdfb6,ground:0x20222e,fog:0x87918c},
    steps:[
      {kind:'approach',label:'기원으로 진입',pin:'대국장',site:{id:'cross',x:0,y:.06,z:101.48,passive:true},
        test:r=>r.actor.z<=113},
      wave('witnesses',[flight('attendant-a','drone',-47,98,12),flight('attendant-b','drone',52,88,17),
        flight('attendant-c','spam',0,91),flight('attendant-d','drone',-21,28,11)],'기원 입구 경비 격파'),
      {kind:'use',label:'상층 접수대에서 입회패 수령',choices:()=>slips,perform(r,s,o){r.zones.add(o.id);}},
      wave('access',[flight('steward','bulwark',4,-20),flight('keeper-a','drone',-48,17,15),
        flight('keeper-b','spam',21,38),flight('keeper-c','drone',52,-13,14)],'입회패를 추적하는 집행기 격파'),
      {kind:'use',label:'흑백 시계 중 하나 선택',choices:()=>clocks,
        perform(r,s,o){
          s.first=clocks.indexOf(o);r.zones.add('clock-'+o.id);r.zones.add('start-'+o.id);
          sink(r,review(s.first)[0],1,false);
        }},
      {...delay(1.92,'첫 착수'),observe:true},
      {...wave('sente',[flight('game-a','koala',0,-16,14)],'첫 대국　코알라 격파','b'),
        leave(r,s){verdict(r,s);}},
      {kind:'use',label:'패자 측 상층 기록실에서 기보 판독',choices:s=>[logs[1-s.first]],line:'c',
        perform(r,s){s.readScore=true;r.zones.add('evidence');}},
      wave('review',[flight('corrector-a','spam',-11,0),flight('corrector-b','drone',40,-37,18),
        flight('corrector-c','drone',-42,18,17),flight('corrector-d','drone',62,24,25),
        flight('corrector-e','bulwark',15,-51)],'복기 장치 수비대 격파'),
      {kind:'stamp',label:'빈 교점에 착지',choices:s=>[plates[s.first]],
        test(r,s,dt){
          const a=r.actor,o=plates[s.first];
          s.siteAge=a.grounded&&Math.abs(a.y)<.23&&Math.hypot(a.x-o.x,a.z-o.z)<3.27?s.siteAge+dt:0;
          if(s.siteAge<.42)return false;
          sink(r,review(s.first)[1],2,false);r.zones.add('reply');return true;
        }},
      {kind:'use',label:'검토대에서 답수 전송',choices:s=>[terminals[s.first]],perform(r,s,o){r.zones.add(o.id);}},
      wave('objection',[flight('objection-a','bulwark',0,39),flight('objection-b','drone',-28,-31,18),
        flight('objection-c','drone',50,-43,25),flight('objection-d','spam',8,-20)],'재대국을 거부한 기체 격파','g'),
      reserveTender(jack,'dock'),
      {kind:'use',label:'반대쪽 대국 시계 작동',choices:s=>[clocks[1-s.first]],perform(r,s,o){r.zones.add('clock-'+o.id);}},
      wave('gote',[flight('game-b','koala2',7,-45,19)],'재대국　코알라 격파','d'),
      control(seat,'e'),{...delay(4.97,'입회 기록 인계','f'),radioWait:true,observe:true}
    ],
    init(r,s,record){
      s.loss=[0,0,0,0];
      if(!record)return;
      s.first=r.zones.has('start-white')?1:0;
      s.quadrant=s.loss.findIndex((_,i)=>r.zones.has('kifu-'+i));
      if(s.quadrant<0)s.quadrant=s.first;
      for(const o of [...slips,...terminals])if(r.zones.has(o.id))s.used[o.id]=r.time-31;
      for(const o of clocks)if(r.zones.has('clock-'+o.id))s.used[o.id]=r.time-31;
      if(r.zones.has('evidence'))s.used[logs[1-s.first].id]=r.time-31;
      const pair=review(s.first);
      sink(r,pair[0],1,true);
      if(r.zones.has('reply'))sink(r,pair[1],2,true);
    },
    tick:stonePulse,
    hint(r,s){
      const q=s.net;
      if(q&&q.release==null&&q.fire>=r.time&&r.actor.y<8&&Math.hypot(q.x-r.actor.x,q.z-r.actor.z)<12)return {text:'단수　｜　이탈',color:'#ff835a'};
      return null;
    },
    pilot,afterHit
  };
}
