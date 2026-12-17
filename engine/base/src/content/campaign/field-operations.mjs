import {fieldOrders} from './field-orders.mjs';
import {originalOrders,teams} from './field-teams.mjs';
import {boxEntry} from '../../engine/space.mjs';
import {activeCombatant,battlefields,reserveOrders} from './route-reinforcements.mjs';
import {paceOperation} from './mission-rhythm.mjs';

const round=n=>Math.round(n*10)/10;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const offset=([x,z],[tx,tz],ahead,side)=>[round(x+tx*ahead-tz*side),round(z+tz*ahead+tx*side)];
const near=(at,c,h=0,pad=2)=>h<c.size[2]+pad&&h>=(c.bottom||0)-pad&&Math.abs(at[0]-c.at[0])<c.size[0]/2+pad&&Math.abs(at[1]-c.at[1])<c.size[1]/2+pad;
function stationed(points){
  let chainage=0;
  return points.map((q,i)=>({...q,chainage:i?(chainage+=distance(points[i-1].at,q.at)):0}));
}
function sample(points,m){
  const n=points.findIndex((q,i)=>i&&q.chainage>=m-.0001);
  const b=points[n<0?points.length-1:n],a=points[n<0?points.length-2:n-1],len=b.chainage-a.chainage;
  const t=Math.max(0,Math.min(1,(m-a.chainage)/len));
  return {at:a.at.map((v,i)=>round(v+(b.at[i]-v)*t)),height:round(a.height+(b.height-a.height)*t),tangent:b.at.map((v,i)=>(v-a.at[i])/len)};
}
function clearPosition(at,tangent,ahead,side,alt,cover){
  for(const [df,ds] of [[0,0],[11,9],[-12,-15],[21,-26],[-31,23],[40,13],[-40,-27],[20,42]]){
    const p=offset(at,tangent,ahead+df,side+ds);
    if(!cover.some(c=>near(p,c,alt)))return p;
  }
  throw new Error('No clear slot near '+at);
}
const dispositions={
  cross:[[30,-36,2],[45,35,21],[-27,42,13]],
  low:[[29,-28,0],[44,23,4],[-25,-36,15]],
  pin:[[30,-40,3],[57,29,19],[-29,38,10],[-32,-29,22]],
};
function addGuards(site,spec,theme,tangent,cover){
  const positions=dispositions[spec.team],have=site.groups.reduce((n,g)=>n+(activeCombatant(g)?g.count:0),0);
  for(let n=have;n<positions.length;n++){
    const [forward,side,relative]=positions[n],alt=Math.max(0,Math.min(54,site.height+relative)),high=relative>=10;
    site.groups.push({unit:high?theme.wing:theme.front,count:1,alt,at:clearPosition(site.at,tangent,forward,side,alt,cover),
      added:true,when:'현장 진입 신호',behavior:high?theme.high:theme.low});
  }
}
function task(spec,site){
  return {kind:spec.kind,name:spec.name,at:site.at,height:site.height,radius:spec.kind==='recover'?13:22,
    vertical:spec.kind==='recover'?8:13,seconds:spec.seconds,done:spec.done,optional:!!spec.optional,requiresClear:false};
}
function fieldSite(spec,p,theme,id){
  const site={id,name:spec.name,at:p.at,height:p.height,groups:[],field:true,radio:spec.brief,
    space:theme.terrain+'의 '+(spec.side===0?'낮은 통로':spec.side<0?'좌측 굽이':'우측 굽이')+'로 들어간다. '+theme.cover+' 뒤에서 추력을 회복할 수 있다.'};
  site.task=task(spec,site);
  site.trigger='방호 편대 '+dispositions[spec.team].length+'기가 현장 접근에 대응한다. '+(spec.kind==='recover'?'회수 접점':'조사 반경')+'에서 '+spec.seconds+'초 접속하면 '+spec.done;
  return site;
}
// The identity of each small detachment survives regrouping and checkpoint restores.
function fieldRoster(plan,legs,theme){
  const orders=reserveOrders[plan.episode],ranged=legs.map((leg,i)=>({leg,i})).filter(({leg})=>leg.metres>=300);
  const parties=[],reserves=[];
  for(const [j,{i}] of ranged.entries()){
    const site=plan.sites[i],id='patrol-'+site.id,n=i%3===1?2:1;
    parties.push({id,leg:site.id,name:site.name+' 접근 초계',behavior:theme.patrol,
      units:Array.from({length:n},(_,k)=>({id:id+'-'+(k+1),type:k?theme.front:theme.wing}))});
    const count=orders.perLeg[j],flights=Math.ceil(count/4);
    for(let f=0;f<flights;f++){
      const length=Math.floor(count/flights)+(f<count%flights?1:0),name=orders.stations[(j+f)%orders.stations.length];
      const flight='reserve-'+site.id+'-'+(f+1);
      reserves.push({id:flight,leg:site.id,name:name+' '+(j+1)+'-'+(f+1)+'편대',behavior:orders.action,
        units:Array.from({length},(_,k)=>({id:flight+'-'+(k+1),type:(f+j+k)%3?theme.wing:theme.front}))});
    }
  }
  return parties.concat(reserves);
}

// Fill the front exactly using complete detachments. A memo on the remaining 1–4-hull sizes
// avoids allocating a lone scout needed by a later five-hull escort.
function partition(parties,orders){
  const sizes=Array.from({length:5},(_,n)=>parties.filter(p=>p.units.length===n).length);
  const failures=new Set(),chosen=[];
  function distribute(i,remaining){
    if(i===orders.length)return remaining.every(n=>n===0);
    const key=i+'/'+remaining.join(',');
    if(failures.has(key))return false;
    const want=orders[i].count;
    for(let fours=Math.min(remaining[4],Math.floor(want/4));fours>=0;fours--){
      const a=want-fours*4;
      for(let threes=Math.min(remaining[3],Math.floor(a/3));threes>=0;threes--){
        const b=a-threes*3;
        for(let twos=Math.min(remaining[2],Math.floor(b/2));twos>=0;twos--){
          const ones=b-twos*2;if(ones>remaining[1])continue;
          const use=[0,ones,twos,threes,fours];chosen[i]=use;
          if(distribute(i+1,remaining.map((n,k)=>n-use[k])))return true;
        }
      }
    }
    failures.add(key);return false;
  }
  if(!distribute(0,sizes))throw Error('Insufficient detachments for '+orders.map(o=>o.count));
  return chosen;
}

function formationLane(place,shape,slot,count,limits,blocks,occupied){
  const row=Math.floor(slot/4),col=slot%4,hand=slot%2?1:-1;
  const spread=shape==='pincer'?hand*(53+row*9+Math.floor(col/2)*14):shape==='column'?(col-1.5)*17:(col-1.5)*29;
  const ahead=shape==='pincer'?3+row*18:shape==='column'?-8+row*28:9+row*23;
  const angle=(slot+.5)*2*Math.PI/count;
  const forward=shape==='escort'?Math.cos(angle)*59:ahead,side=shape==='escort'?Math.sin(angle)*57:spread;
  const tier=shape==='armor'?6+slot%3*9:shape==='escort'?13+slot%3*11:6+((row+col)%3)*14;
  const altitude=Math.max(4,place.height+tier);
  for(const rise of [0,10,24,42,64]){
    const y=Math.min(limits.ceiling-6,altitude+rise);
    for(const shift of [0,10,-13,24,-27,41,-46]){
      const a=offset(place.at,place.tangent,forward+shift*.45,side+shift);
      const start={x:a[0],y,z:a[1]};
      if(Math.abs(start.x)>limits.x-6||Math.abs(start.z)>limits.z-6||occupied.some(p=>Math.hypot(p.x-start.x,p.y-y,p.z-start.z)<8))continue;
      for(const [advance,cross] of [[32,-11],[21,0],[0,19],[-17,-11],[-27,0]]){
        const b=offset(a,place.tangent,advance,cross*hand),end={x:b[0],y:Math.min(y+2,limits.ceiling-3),z:b[1]};
        if(Math.abs(end.x)>limits.x-6||Math.abs(end.z)>limits.z-6||blocks.some(v=>boxEntry(start,end,v,3.3)!==Infinity))continue;
        occupied.push(start);return [[start.x,start.z,y],[end.x,end.z,end.y]];
      }
    }
  }
  throw Error('Obstructed formation slot at '+place.at+' / '+slot);
}

function assembleFronts(plan,legs,theme){
  const parties=fieldRoster(plan,legs,theme),orders=battlefields[plan.episode],sizes=partition(parties,orders);
  const remaining=new Set(parties),encounters=[];
  const blocks=plan.cover.flatMap(c=>c.volumes||[c]).map(c=>({x:c.at[0],z:c.at[1],w:c.size[0],d:c.size[1],h:c.size[2],bottom:c.bottom}));
  for(const [index,order] of orders.entries()){
    const branch=order.branch&&plan.detours[order.branch-1],legIndex=branch?branch.to-1:plan.sites.findIndex(s=>s.key===order.site);
    const leg=legs[legIndex],site=plan.sites[legIndex];
    const path=branch?[branch.from?plan.sites[branch.from-1].at:plan.start,...branch.via,site.at]:leg.points;
    const line=stationed(path.map((at,i)=>({at,height:branch?0:leg.heights[i]})));
    const place=sample(line,Math.max(.01,line.at(-1).chainage*order.along));
    const id='ep'+plan.episode+'-front'+(index+1);
    const radius=order.shape==='escort'?146:branch?80:118;
    const e={id,leg:site.id,at:place.at,height:place.height,tangent:place.tangent,radius,release:radius+101,shape:order.shape,frontage:order.count,
      ...(branch&&{branch:branch.name}),...(order.seconds!=null&&{seconds:order.seconds}),squads:[]};
    const eligible=[...remaining].sort((a,b)=>Math.abs(legIndex-plan.sites.findIndex(s=>s.id===a.leg))-Math.abs(legIndex-plan.sites.findIndex(s=>s.id===b.leg)));
    const used=[],needed=sizes[index].slice();
    for(const p of eligible){
      const count=p.units.length;if(!needed[count])continue;
      needed[count]--;remaining.delete(p);e.squads.push(p.id);
      p.at=place.at;p.leg=site.id;p.radius=radius;if(branch)p.branch=branch.name;
      p.deployment={encounter:id,once:true};
      p.when=order.shape==='escort'?'보스가 이 구역에 진입하면 호위 전개':order.seconds!=null?order.seconds+'초에 한파 방면으로 요격':(branch?branch.name:site.name)+'의 편대 진입선';
      for(const u of p.units){
        const slot=used.length,lane=formationLane(place,order.shape,slot,order.count,plan.field.limits,blocks,used);
        Object.assign(u,{x:lane[0][0],z:lane[0][1],altitude:lane[0][2],course:lane,formation:id,formationSlot:slot,
          ...(order.shape==='armor'&&{lineCaptain:true}),fireLanes:order.shape==='escort'||order.seconds!=null?2:plan.episode<4?3:4,
          ...(order.seconds!=null&&{winterScreen:true}),salvoSpacing:order.seconds!=null?2.15:order.shape==='escort'?.95:.45});
      }
    }
    encounters.push(e);
  }
  return {patrols:parties,encounters};
}

// Architectural shells, bridge decks and relief meshes are compiled after the route plan.
// A stored firing position must also clear the collision volumes the actual pilot will encounter.
export function clearFormationLanes(plan,blocks){
  const byId=new Map(plan.patrols.map(p=>[p.id,p]));
  for(const e of plan.encounters){
    const close=blocks.filter(b=>Math.abs(b.x-e.at[0])<b.w/2+222&&Math.abs(b.z-e.at[1])<b.d/2+222),used=[];
    for(const id of e.squads)for(const u of byId.get(id).units){
      const lane=formationLane(e,e.shape,u.formationSlot,e.frontage,plan.field.limits,close,used);
      Object.assign(u,{x:lane[0][0],z:lane[0][1],altitude:lane[0][2],course:lane});
    }
  }
}
function taskTerrain(site,tangent,theme,covers,features,paths,actors) {
  const wide=site.task.radius+10;
  features.push({name:site.name+' 작업면',kind:'deck',height:site.height,polygon:[[-24,-wide],[25,-wide],[31,wide-4],[-25,wide]].map(([f,s])=>offset(site.at,tangent,f,s)),effect:site.task.done});
  const size=[12,14,site.height+8];
  for(const [ahead,side] of [[12,39],[-9,-45],[27,54],[-32,56],[32,-57],[-47,-65],[57,72],[-61,76]]){
    const at=offset(site.at,tangent,ahead,side),box={x:at[0],z:at[1],w:size[0],d:size[1],h:size[2]},candidate={at,size};
    if(covers.some(c=>Math.abs(c.at[0]-at[0])<(size[0]+c.size[0])/2+3&&Math.abs(c.at[1]-at[1])<(size[1]+c.size[1])/2+3))continue;
    if(actors.some(a=>near(a.at,candidate,a.height,3)))continue;
    if(paths.some(path=>path.slice(1).some((b,i)=>boxEntry({x:path[i][0],y:0,z:path[i][1]},{x:b[0],y:0,z:b[1]},box,3)!==Infinity)))continue;
    covers.push({...candidate,name:site.name+'의 '+theme.cover});return;
  }
}
export function deployFieldOperations(plan,routeLegs){
  const config=fieldOrders[plan.episode],theme=teams[config.theme],originals=originalOrders[plan.episode];
  const baseLegs=routeLegs(plan),sites=[],gates=[0],newTerrain=[];
  for(const [i,original] of plan.sites.entries()){
    const leg=baseLegs[i],approach=original.approach,from=i?plan.sites[i-1]:{at:plan.start,height:0};
    const primary={...original,id:'ep'+plan.episode+'-story'+(i+1),key:String(i+1),storyIndex:i+1,groups:[...original.groups]};
    const spec=originals[i],base=stationed([{at:from.at,height:from.height},...(approach.via||[]),{at:original.at,height:original.height}]);
    if(spec){
      primary.field=true;primary.task=task(spec,primary);
      addGuards(primary,spec,theme,sample(base,leg.metres).tangent,plan.cover);
      const guards=primary.groups.filter(activeCombatant).reduce((n,g)=>n+g.count,0);
      let prelude='';
      if(plan.episode===3&&i===0)prelude='검문선을 넘으면 6분 20초 시계가 시작된다. ';
      if(plan.episode===7&&i===0)prelude='셔터 거리 진입 때 첫 수프 드론 2기는 즉시 배송을 시작한다. ';
      if(plan.episode===9&&i===1)prelude='문라이트 클론이 원판으로 넘어가고 복제 경비가 남는다. ';
      primary.trigger=prelude+'현장 경비 '+guards+'기가 접근을 견제한다. '+spec.name+(spec.kind==='scan'?' 조사 ':' 회수 ')+'접점에서 '+spec.seconds+'초 유지하면 '+spec.done;
      if(spec.optional)primary.trigger=original.trigger+' 피난턱에서 호위 '+guards+'기를 뚫고 예비 전지를 회수할 수 있다. 선택 회수 여부와 관계없이 철수는 180초에 실행된다.';
    }
    const entries=base.slice(1,-1);
    for(const [k,order] of (config.main[i+1]||[]).entries()){
      const m=leg.metres*order.fraction,p=sample(base,m),id='ep'+plan.episode+'-field'+(i+1)+'-'+(k+1);
      const activity=fieldSite(order,{at:offset(p.at,p.tangent,0,order.side),height:order.height},theme,id);
      activity.key=(i+1)+'-c'+(k+1);
      addGuards(activity,order,theme,p.tangent,plan.cover);
      newTerrain.push([activity,p.tangent]);
      for(const sign of [-1,1]){
        const t=m+sign*Math.min(125,leg.metres*.05),pos=sample(base,t);
        entries.push({name:theme.terrain+(sign<0?' 진입 모서리':' 복귀 모서리'),at:offset(pos.at,pos.tangent,0,order.side*.28),height:round(pos.height*.55+order.height*.45),chainage:t,align:true});
      }
      entries.push({site:activity,chainage:m});
    }
    entries.push({site:primary,chainage:leg.metres});
    let via=[];
    for(const entry of entries.sort((a,b)=>a.chainage-b.chainage)){
      if(!entry.site){const {chainage,...f}=entry;via.push(f);continue;}
      const site=entry.site;
      site.approach={...approach,via,flight:site===primary?approach.flight:site.space};via=[];
      sites.push(site);
    }
    gates.push(sites.length);
  }
  const detours=plan.detours.map((d,i)=>{
    const from=gates[d.from],to=gates[d.to],base=stationed([from?sites[from-1].at:plan.start,...d.via,sites[to-1].at].map(at=>({at,height:0})));
    const activities=(config.side[i+1]||[]).map((spec,k)=>{
      const p=sample(base,base.at(-1).chainage*spec.fraction),s=fieldSite(spec,{at:p.at,height:0},theme,'ep'+plan.episode+'-detour'+(i+1)+'-'+(k+1));
      addGuards(s,spec,theme,p.tangent,plan.cover);newTerrain.push([s,p.tangent]);return {...s,chainage:base.at(-1).chainage*spec.fraction};
    });
    return {...d,from,to,activities,events:(d.events||[]).map(e=>({...e,chainage:base.find(q=>q.at===e.at)?.chainage}))};
  });
  const traffic=plan.traffic.map(t=>({...t,site:gates[t.site]}));
  const result={...plan,sites,detours,traffic,cover:[...plan.cover],features:[...plan.features]};
  const legs=routeLegs(result);
  Object.assign(result,assembleFronts(result,legs,theme));
  const pathEnds=[result.start,...sites.map(s=>s.at)];
  const paths=[...legs.map(l=>l.points),...detours.map(d=>[pathEnds[d.from],...d.via,pathEnds[d.to]]),...traffic.map(t=>t.points),...result.patrols.flatMap(p=>p.units.map(u=>u.course))];
  const all=[...sites,...detours.flatMap(d=>d.activities)],actors=all.flatMap(s=>[{at:s.at,height:s.height},...s.groups.flatMap(g=>(g.offsets||[[0,0]]).map(([x,z])=>({at:[g.at[0]+x,g.at[1]+z],height:g.alt})))]);
  for(const [s,dir] of newTerrain)taskTerrain(s,dir,theme,result.cover,result.features,paths,actors);
  return paceOperation(result);
}
