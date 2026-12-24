import {center,clamp,solidAt,solidBetween,terrainHeight,wallEntry} from '../engine/space.mjs';

// One cut between two stationary reference spaces. The headset supplies the
// entire gaze and six-axis motion in both spaces, even under the shutter.
export const lastFlightSeconds=4.32;
const exposed=.21,rupture=1.59;
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const flanks=[2.48,-2.48,1.79,-1.79,.81,-.81,0,Math.PI,1.21,-1.21];
export function lossSeat(run){
  const {actor:a,stage}=run,c=center(a),bearing=run.view?.yaw??a.yaw;
  let fallback=null,best=-Infinity;
  // Prefer a view of the face and one side. Test both the sight line and
  // room for a leaning headset. A bulkhead on one side can reverse the cut.
  for(const range of [6.76,5.72,4.9])for(const offset of flanks){
    const yaw=bearing+offset;
    const p={x:c.x-range*Math.sin(yaw),y:c.y+.28,z:c.z+range*Math.cos(yaw),yaw,radius:.56};
    const floor=terrainHeight(p,stage);
    if(floor>p.y-1.22)p.y=floor+1.22;
    if(p.y-c.y>3||solidAt(stage,p,.62))continue;
    const entry=wallEntry(c,p,stage);
    if(entry<1)continue;
    const edge=Math.min(stage.limits.x-Math.abs(p.x),stage.limits.z-Math.abs(p.z));
    const penalty=solidBetween(stage,c,p,.54)||edge<0||run.units.some(u=>u.hp>0&&
      Math.hypot(u.x-p.x,u.y+u.center-p.y,u.z-p.z)<u.radius+2.2);
    if(!penalty)return p;
    if(range>best){best=range;fallback=p;}
  }
  if(fallback)return fallback;
  // A very narrow channel. Move up a little and use the longest open ray.
  for(let i=0;i<24;i++){
    const yaw=bearing+i*Math.PI/12,s=Math.sin(yaw),z=Math.cos(yaw);
    const end={x:c.x-8*s,y:c.y+1.2,z:c.z+8*z};
    const d=Math.min(8,wallEntry(c,end,stage)*8-.65);
    if(d>best){fallback={x:c.x-d*s,y:c.y+.15*d,z:c.z+d*z,yaw};best=d;}
  }
  return fallback;
}

export class LastFlight{
  constructor(run,events){
    this.seat=lossSeat(run);
    const a=run.actor;
    this.hit={...events.find(e=>e.type==='destroy'&&e.id===a.id),type:'destroy',id:a.id,model:run.frame.id,
      yaw:a.yaw,pos:center(a),radius:a.radius,heavy:true};
    this.stage=run.stage;this.floor=terrainHeight(a,run.stage);
    this.drop=Math.max(0,a.y-this.floor);
    this.hit.floor=this.floor;this.colors=[run.frame.armorColor??0x737c83,0x45464a,run.frame.trim??0x303332];
    this.elapsed=0;this.external=false;this.beat=0;this.pivots=[];
  }
  get hullVisible(){return this.external&&(this.drop<10||this.fall()<11);}
  get shade(){
    return smooth((this.elapsed-.025)/.135)*(1-smooth((this.elapsed-.27)/.24));
  }
  advance(dt,view){
    this.elapsed+=dt;
    if(!this.external&&this.elapsed>=exposed){
      this.external=true;
      // Use the last submitted gaze only for this instant. Subsequent head
      // turns never steer the view back to the hull.
      this.seat.yaw-=view.gazeOffset();
    }
    const {hit}=this;
    while(this.beat<4&&this.elapsed>=[.73,1.18,rupture,rupture+.31][this.beat]){
      const i=this.beat++,core=i===2,side=[1,-1,0,.43][i];
      const p={x:hit.pos.x+side*Math.cos(hit.yaw),z:hit.pos.z+side*Math.sin(hit.yaw),
        y:hit.pos.y+[.78,.21,-.18,-1.00][i]-this.fall()};
      const burst={...hit,pos:p,radius:[.36,.45,1.41,.82][i],heavy:core};
      view.wrecks.reactors.ignite(burst,null);
      view.optics.emit('blast',p,core?1.45:.52);
      view.onWreckImpact?.(core?hit:{type:'wreckGround',pos:p,shield:i<2});
      view.puff(p,core?0xffd492:0xff8d42,core?26:10,core?.87:.59,core?8.4:5.6,'chips');
      if(core){
        view.wrecks.scatter?.({...burst,clearSeat:this.seat},this.colors);
        view.fx.push({kind:'flash',p,size:view.lowMotion?2.5:5.3,life:.16,max:.16,color:0xffdfaa});
        if(this.drop<1)this.dust(view);
      }
    }
  }
  dust(view){
    for(let i=0;i<(view.lowMotion?4:10);i++){
      const a=i*2.4,d=.9+.55*Math.sin(i*7.13),life=1.38+d*.57;
      const p={x:this.hit.pos.x+Math.cos(a)*d,y:this.floor+.26,z:this.hit.pos.z+Math.sin(a)*d};
      view.fx.push({kind:'smoke',p,v:{x:Math.cos(a)*1.35,y:.4+d*.3,z:Math.sin(a)*1.35},
        size:2.4+d,life,max:life,color:i%2?0x5a554f:0x403e3a,deck:this.floor});
    }
  }
  fall(){
    const d=Math.max(0,this.elapsed-.69);
    return Math.min(this.drop,d*d*(.53+Math.max(0,d-1)*2.75));
  }
  restore(){
    for(const {node,p,q,s} of this.pivots){node.position.copy(p);node.quaternion.copy(q);node.scale.copy(s);}
  }
  animate(rig){
    // Reuse this sortie's actual joints. Racks, tools, decals and gripped
    // equipment remain attached to the same arm throughout separation.
    if(!this.pivots.length){
      const keep=(node,part,side=0)=>{
        if(node)this.pivots.push({node,part,side,p:node.position.clone(),q:node.quaternion.clone(),s:node.scale.clone()});
      };
      keep(rig.root,'hull');keep(rig.body,'spine');keep(rig.head,'head');
      for(let i=0;i<(rig.arms?.length??0);i++)keep(rig.arms[i],'arm',i?1:-1);
      for(let i=2;i<4;i++)keep(rig.grips?.[i],'rack',i===2?1:-1);
    }
    this.restore();
    const t=this.elapsed,fold=smooth((t-.62)/1.17),dt=Math.max(0,t-rupture);
    const sink=smooth(dt/1.05);
    for(const piece of this.pivots){
      const {node:n,part,side}=piece;
      if(part==='hull'){
        n.position.y-=this.fall()+.16*fold+1.04*sink;
        n.rotation.x-=.055*fold+.43*sink;n.rotation.z+=.1*fold+.68*sink;
      }else if(part==='spine'){
        n.position.y-=fold*.45;
        n.rotation.x-=.31*fold;n.rotation.z+=.12*fold;
      }else{
        const delay=part==='head'?.23:part==='rack'?.057:side>0?0:.16;
        const d=dt-delay;
        if(part==='head')n.rotation.x-=.39*fold;
        else n.rotation.z+=side*.12*fold;
        if(d<=0)continue;
        if(!piece.flight){
          const start=n.getWorldPosition(n.position.clone()),yaw=this.hit.yaw;
          const along=part==='rack'?2.8:part==='head'?-2.9:-.4;
          const across=side*(part==='rack'?2.05:2.96);
          const drift=start.clone().set(across*Math.cos(yaw)-along*Math.sin(yaw),0,across*Math.sin(yaw)+along*Math.cos(yaw));
          const dx=this.seat.x-start.x,dz=this.seat.z-start.z;
          const distance=Math.hypot(dx,dz),projection=(dx*drift.x+dz*drift.z)/distance;
          if(projection>0)drift.multiplyScalar(clamp((distance-3.55)/projection,.08,1));
          const end=start.clone().add(drift);
          const stop=clamp(wallEntry(start,end,this.stage)-.16,0,1);
          drift.multiplyScalar(stop);end.copy(start).add(drift);
          const floor=terrainHeight({...end,radius:.48},this.stage)+(part==='arm'?.45:.32);
          const v=part==='rack'?3.13:part==='arm'?2:3.6;
          const land=(v+Math.sqrt(v*v+24*Math.max(0,start.y-floor)))/12;
          const q=n.getWorldQuaternion(n.quaternion.clone());
          piece.flight={start,drift,point:end,floor,v,land,q,tmp:q.clone()};
        }
        const f=piece.flight,k=Math.min(f.land,d),after=d-f.land;
        f.point.copy(f.start).addScaledVector(f.drift,Math.min(1.07,1.15*k-.22*k*k));
        f.point.y=after<0?f.start.y+k*(f.v-6*k):f.floor+Math.max(0,after*(1.69-5.1*after));
        n.position.copy(n.parent.worldToLocal(f.point));
        n.parent.getWorldQuaternion(f.tmp);n.quaternion.copy(f.tmp.invert().multiply(f.q));
        n.rotateX(k*(2.95+side));n.rotateZ(k*(side||-1)*3.52);
      }
    }
    rig.airframe?.bindUpdate();
  }
}
