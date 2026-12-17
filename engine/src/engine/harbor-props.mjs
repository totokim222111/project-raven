import {at,boxEntry,clamp,touchSolids,wallEntry} from './space.mjs';

const sourceStage=new WeakMap();
// Props are ordinary pieces of cover until they break. Each sortie owns its block list so
// two concurrent games and the immutable stage description never share damage.
export function prepareHarbor(run,stage){
  stage=sourceStage.get(stage)??stage;
  const terrain=stage.harbor??stage.fragile;
  if(!terrain)return stage;
  const props=new Map(),bands=new Map();
  for(const p of terrain.props){
    const box={...p,id:'prop/'+p.id,propId:p.id};
    props.set(p.id,{spec:p,box,hp:p.hp,strikes:[]});
    const index=Math.floor(p.z/128);if(!bands.has(index))bands.set(index,[]);
    bands.get(index).push(props.get(p.id));
  }
  const permanent=[...stage.blocks,...(terrain.installations??[]).flatMap(y=>y.volumes)];
  const collision={...stage,blocks:[...permanent,...[...props.values()].map(p=>p.box)],
    overhangs:permanent.filter(p=>p.bottom!=null)};
  sourceStage.set(collision,stage);
  run.harbor={props,bands,permanent,revision:0,breaks:[]};return collision;
}
function nearestProp(run,from,to,pad){
  const harbor=run.harbor;if(!harbor)return null;
  const lo=Math.floor((Math.min(from.z,to.z)-pad-5)/128),hi=Math.floor((Math.max(from.z,to.z)+pad+5)/128);
  let first=null,fraction=Infinity;
  for(let k=lo;k<=hi;k++)for(const prop of harbor.bands.get(k)||[]){
    if(prop.hp<=0)continue;
    let entry=boxEntry(from,to,prop.box,pad);
    // A ray clipped by the world can end a few ulps outside a decimal panel face.
    // Accept only that endpoint. Wide melee and ram sweeps keep their precise volume.
    if(entry===Infinity&&pad===0&&boxEntry(to,to,prop.box,.000001)===0)entry=1;
    if(entry<fraction){fraction=entry;first=prop;}
  }
  if(!first)return null;
  const obstruction=wallEntry(from,to,{blocks:harbor.permanent});
  if(obstruction+1e-6<fraction)return null;
  return {prop:first,pos:at(from,to,fraction)};
}
function damageProp(run,state,pos,damage,action,sourceId,attackId){
  if(state.hp<=0)return;
  if(attackId!=null){
    const key=String(sourceId)+'/'+attackId;
    if(state.strikes.includes(key))return;
    state.strikes.push(key);if(state.strikes.length>8)state.strikes.shift();
  }
  state.hp=Math.max(0,state.hp-Math.ceil(damage));run.harbor.revision++;
  const p=state.spec,beat={id:p.id,kind:p.kind,action,sourceId,pos:{x:pos.x,y:pos.y,z:pos.z},remaining:state.hp};
  if(state.hp>0){
    state.scar=[clamp(pos.x-p.x,-p.w/2,p.w/2),clamp(pos.y,0,p.h),clamp(pos.z-p.z,-p.d/2,p.d/2)];
    run.emit('propHit',beat);return;
  }
  const i=run.stage.blocks.indexOf(state.box);
  if(i>=0){run.stage.blocks.splice(i,1);touchSolids(run.stage);}
  const debris=run.harbor.breaks;
  debris.push({...beat,time:run.time});if(debris.length>12)debris.shift();
  run.emit('propBreak',beat);
}

// Accept the physical sweep or ray up to its first body/wall hit. Replaying the same
// melee contact samples or an explosion's direct hit charges a single prop only once.
export function strikeTerrain(run,{from,to,action,damage,sourceId,attackId,breadth=0}){
  if(!run.harbor||!(damage>0))return null;
  const contact=nearestProp(run,from,to,Math.max(0,breadth));if(!contact)return null;
  damageProp(run,contact.prop,contact.pos,damage,action,sourceId,attackId);
  return contact.prop.spec.id;
}
export function ramHarbor(run,a,dt,thrust){
  if(!run.harbor||!thrust||Math.hypot(a.vx,a.vz)<34)return;
  const from={x:a.x,y:a.y+Math.min(a.center,1.65),z:a.z};
  const to={x:a.x+a.vx*dt,y:from.y,z:a.z+a.vz*dt};
  strikeTerrain(run,{from,to,action:'ram',damage:Math.hypot(a.vx,a.vz)*4.3,sourceId:a.id,
    attackId:'ram-'+Math.floor(run.time/.45),breadth:a.radius*.64});
}
export function blastHarbor(run,point,radius,damage,owner,skip){
  if(!run.harbor)return;
  const {props}=run.harbor;
  for(const [id,state] of props){
    if(id===skip||state.hp<=0)continue;
    const b=state.box,contact={x:clamp(point.x,b.x-b.w/2,b.x+b.w/2),y:clamp(point.y,0,b.h),z:clamp(point.z,b.z-b.d/2,b.z+b.d/2)};
    const distance=Math.hypot(contact.x-point.x,contact.y-point.y,contact.z-point.z);
    if(distance>=radius)continue;
    const hit=nearestProp(run,point,contact,.01);
    if(hit?.prop===state)damageProp(run,state,contact,damage*(1-.6*distance/radius),'blast',owner);
  }
}
export function captureHarbor(run){
  if(!run.harbor)return [];
  return [...run.harbor.props].filter(([,p])=>p.hp<p.spec.hp).map(([id,p])=>p.hp&&p.scar?[id,p.hp,p.scar.slice()]:[id,p.hp]);
}
export function restoreHarbor(run,rows){
  if(!run.harbor||!Array.isArray(rows))return;
  for(const state of run.harbor.props.values()){
    state.hp=state.spec.hp;state.scar=null;state.strikes.length=0;
  }
  for(const row of rows){
    if(!Array.isArray(row))continue;
    const [id,hp]=row,p=run.harbor.props.get(id);
    if(!p||!Number.isFinite(hp))continue;
    p.hp=clamp(Math.round(hp),0,p.spec.hp);
    if(p.hp&&Array.isArray(row[2])&&row[2].length===3&&row[2].every(Number.isFinite)){
      const [x,y,z]=row[2];p.scar=[clamp(x,-p.spec.w/2,p.spec.w/2),clamp(y,0,p.spec.h),clamp(z,-p.spec.d/2,p.spec.d/2)];
    }
  }
  run.stage.blocks=[...run.harbor.permanent,...[...run.harbor.props.values()].filter(p=>p.hp>0).map(p=>p.box)];
  run.harbor.breaks.length=0;run.harbor.revision++;
}
