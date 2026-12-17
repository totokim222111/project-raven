import first from './episode-01.mjs';
import early from './episodes-02-07.mjs';
import late from './episodes-08-15.mjs';
import reference from './reference.mjs';
import {flightPlans} from './flight-plans.mjs';
import {deployFieldOperations} from './field-operations.mjs';
import {forceRoster} from './route-reinforcements.mjs';
import {planFieldSupport} from './support-plans.mjs';
import {maximumAssaultSpeed,maximumFieldSpan} from '../world-scale.mjs';

export const referenceAssaultSpeed=maximumAssaultSpeed;

// Transport a whole close-combat pocket as a rigid group. Asset ownership is explicit:
// a dock on the far side of a basin can belong to a different site than its nearest marker.
function placePockets(template,flight){
  const stops=[flight.start,flight.first,...flight.legs.map(l=>l.gate)];
  const translate=(point,n)=>point.map((v,k)=>v+stops[n][k]-template.sites[n-1].at[k]);
  const sites=template.sites.map((s,i)=>{
    const leg=flight.legs[i-1];
    const approach=leg?{via:leg.via,width:leg.width,kind:leg.kind,flight:leg.flight,recovery:leg.recovery}:{via:[],flight:flight.launch};
    return {...s,at:stops[i+1],approach,groups:s.groups.map(g=>({...g,at:translate(g.at,i+1)}))};
  });
  const cover=template.cover.map((c,i)=>({...c,at:translate(c.at,flight.coverSites[i])}));
  for(const leg of flight.legs)if(leg.shelter)cover.push(leg.shelter);
  const features=template.features.map((f,i)=>({...f,polygon:f.polygon.map(p=>translate(p,flight.featureSites[i]))})).concat(flight.extraFeatures||[]);
  const detours=template.detours.map((d,i)=>{
    const via=flight.detours[i];
    const events=(flight.events||[]).filter(([detour])=>detour===i).map(([,index,name])=>({name,at:via[index]}));
    return {...d,via,events};
  });
  const traffic=(flight.traffic||[]).map(t=>{
    const g=sites[t.site-1].groups[t.group],start=[...g.at,g.alt];
    const points=[start,...t.course];if(t.loop)points.push(start);
    return {name:t.name,site:t.site,group:t.group,faction:g.faction||'enemy',speed:t.speed,loop:!!t.loop,points,order:t.order};
  });
  const [width,depth,ceiling]=flight.dimensions;
  const field={limits:{x:width/2,z:depth/2,ceiling},description:flight.description};
  return {...template,start:flight.start,minutes:flight.minutes,sites,field,cover,features,detours,traffic};
}

export function horizontalDistance(points){
  let metres=0;
  for(let i=1;i<points.length;i++)metres+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
  return metres;
}
const flightDistance=(a,b)=>Math.hypot(a.at[0]-b.at[0],a.at[1]-b.at[1],a.height-b.height);
const taskOffset=site=>site?.task?flightDistance(site,site.task):0;

// A sea crossing or a gap in the sky has physical landing decks. Roads and ice provide continuous footing.
function recoveryPads(points,metres,gap) {
  if(!gap)return [];
  const count=Math.ceil(metres/gap),pads=[];
  let segment=1,before=0;
  for(let n=1;n<count;n++){
    const chainage=metres*n/count;
    let length=horizontalDistance([points[segment-1],points[segment]]);
    while(before+length<chainage&&segment<points.length-1){
      before+=length;segment++;length=horizontalDistance([points[segment-1],points[segment]]);
    }
    const a=points[segment-1],b=points[segment],fraction=(chainage-before)/length;
    pads.push({at:a.map((v,i)=>v+(b[i]-v)*fraction),chainage,size:[18,18],top:2});
  }
  return pads;
}

export function routeLegs(plan){
  return plan.sites.map((site,i)=>{
    const prev=plan.sites[i-1],via=site.approach?.via||[];
    const from=prev?.at||plan.start;
    const points=[from,...via.map(v=>v.at),site.at];
    const metres=horizontalDistance(points);
    // An altitude explicitly specified for a straight approach is maintained through its centreline.
    const heights=via.length?[prev?.height||0,...via.map(v=>v.height),site.height]:[prev?.height||0,site.height];
    const pads=recoveryPads(points,metres,site.approach?.recovery?.gap);
    const flight=points.reduce((sum,p,n)=>n?sum+flightDistance({at:points[n-1],height:heights[n-1]},{at:p,height:heights[n]}):sum,0);
    return {points,heights,metres,activityMetres:flight+taskOffset(prev)+taskOffset(site),seconds:metres/referenceAssaultSpeed,pads};
  });
}

function branchGaps(plan,d){
  const stops=[{at:plan.start,height:0},...plan.sites],from=stops[d.from],to=stops[d.to],path=[from.at,...d.via,to.at];
  let last=0;
  const events=(d.events||[]).map(e=>{
    if(Number.isFinite(e.chainage))return e.chainage;
    const i=path.findIndex(p=>p[0]===e.at[0]&&p[1]===e.at[1]);return i<0?null:horizontalDistance(path.slice(0,i+1));
  }).filter(Number.isFinite);
  const marks=[...events,...(d.activities||[]).map(a=>a.chainage),horizontalDistance(path)].sort((a,b)=>a-b);
  return marks.map((m,i)=>{
    // Ground branch centreline plus the vertical transfer to/from each story interaction.
    const dist=m-last+(i===0?from.height+taskOffset(from):0)+(i===marks.length-1?to.height+taskOffset(to):0);last=m;return dist;
  });
}
export const campaign=[first,...early,...late].map((template,i)=>{
  const source=reference[i];
  const deployed=flightPlans[template.episode]?deployFieldOperations(placePockets(template,flightPlans[template.episode]),routeLegs):template;
  const plan=template.episode===1?deployed:planFieldSupport(deployed,routeLegs(deployed));
  if(plan.episode!==i+1||source?.episode!==plan.episode)throw new Error('Campaign reference mismatch at '+(i+1));
  const legs=routeLegs(plan),metres=legs.reduce((n,l)=>n+l.metres,0);
  const {x,z,ceiling}=plan.field.limits;
  const extent={width:x*2,depth:z*2,diagonal:Math.hypot(x*2,z*2),ceiling};
  if(extent.diagonal>maximumFieldSpan+.01)throw new Error('Operation exceeds field limit: '+plan.episode);
  const detours=plan.detours.map(d=>({...d,activityGaps:branchGaps(plan,d)}));
  const longestActivityGap=Math.max(...legs.map(l=>l.activityMetres),...detours.flatMap(d=>d.activityGaps));
  return {...plan,detours,source,extent,forces:forceRoster(plan),route:{legs,metres,seconds:metres/referenceAssaultSpeed,longestActivityGap}};
});
