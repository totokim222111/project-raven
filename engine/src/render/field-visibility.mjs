import * as T from 'three';

// Keep both eyes in one submission. Each cell owns the bounds of its whole triangles, including long bridge spans.
export class FieldVisibility {
  constructor(geometry,sectors=null,progressive=false) {
    this.geometry=geometry;
    this.switches=(sectors??[]).filter(row=>row.movable).map(({sector})=>({sector,visible:sector.visible}));
    const positions=geometry.attributes.position,index=geometry.index.array,cells=new Map();
    const points=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
    let sector=0,fitting=0,lastFitting=null,partRange=Infinity,partX=0,partZ=0;
    const midpoint=new T.Vector3();
    const detail=progressive?new Float32Array(positions.count*4):null;
    for(let i=0;i<index.length;i+=3){
      if(sectors)while(sector<sectors.length-1&&i>=sectors[sector].last){sector++;fitting=0;lastFitting=null;}
      const owner=sectors?.[sector];
      const [a,b,c]=points;
      for(let j=0;j<3;j++)points[j].fromBufferAttribute(positions,index[i+j]);
      let x=Math.floor((a.x+b.x+c.x)/144),z=Math.floor((a.z+b.z+c.z)/144);
      let range=owner?.range??Infinity,part=null,newPart=false;
      // Batch.part emits a contiguous unindexed primitive. Treat its bevels and caps as one
      // fitting even across cell borders. Custom terrain and building shells retain every face.
      const parts=owner?.mesh?.geometry.userData.fittings;
      if(parts&&!owner.mesh.geometry.index&&owner.range==null){
        const offset=i-owner.first;
        while(fitting<parts.length&&offset>=parts[fitting].last)fitting++;
        const next=parts[fitting];
        if(next&&offset>=next.first){
          part=next;
          if(part!==lastFitting){
            lastFitting=part;newPart=true;midpoint.set(part.x,part.y,part.z).applyMatrix4(owner.mesh.matrixWorld);
            partX=Math.floor(midpoint.x/48);partZ=Math.floor(midpoint.z/48);
            partRange=part.reach<95?110:part.reach<160?200:part.reach<310?370:680;
          }
          x=partX;z=partZ;range=partRange;
        }
      }
      const key=sector+'/'+x+','+z+','+range+(part?.distant?'d':'');
      let cell=cells.get(key);
      if(!cell){cell={range,farLimit:owner?.farLimit??Infinity,owner:owner?.sector,bounds:new T.Box3(),parts:[],far:[]};cells.set(key,cell);}
      if(newPart&&part.distant)for(const k of part.distant)cell.far.push(index[owner.first+part.first+k]);
      for(const point of points)cell.bounds.expandByPoint(point);
      cell.parts.push(index[i],index[i+1],index[i+2]);
    }
    if(detail&&sectors)for(const row of sectors){
      const parts=row.mesh.geometry.userData.fittings;
      if(!parts||row.mesh.geometry.index)continue;
      for(const part of parts){
        midpoint.set(part.x,part.y,part.z).applyMatrix4(row.mesh.matrixWorld);
        const reach=part.reach<95?110:part.reach<160?200:part.reach<310?370:680;
        const silhouette=part.distant?new Set(part.distant):null;
        for(let i=part.first;i<part.last;i++){
          if(silhouette?.has(i-part.first))continue;
          const vertex=index[row.first+i]*4;
          detail.set([midpoint.x,midpoint.y,midpoint.z,reach],vertex);
        }
      }
    }
    if(detail)geometry.setAttribute('fieldDetail',new T.BufferAttribute(detail,4));
    this.cells=[];
    for(const c of cells.values()){
      const sphere=c.bounds.getBoundingSphere(new T.Sphere());
      const far=c.far.length?new index.constructor(c.far):null;
      this.cells.push({range:c.range,farLimit:c.farLimit,owner:c.owner,sphere,indices:new index.constructor(c.parts),far,active:null,inRange:false});
    }
    this.fresh=true;this.origin=new T.Vector3(Infinity,Infinity,Infinity);this.look=new T.Quaternion();this.testSphere=new T.Sphere();
    geometry.index.setUsage(T.DynamicDrawUsage);
  }
  update(origin,rotation,frusta,count){
    let switched=false;
    for(const row of this.switches)if(row.visible!==row.sector.visible){row.visible=row.sector.visible;switched=true;}
    if(!this.fresh&&!switched&&this.origin.distanceToSquared(origin)<36&&this.look.angleTo(rotation)<.07)return;
    this.origin.copy(origin);this.look.copy(rotation);
    let dirty=this.fresh?0:Infinity,end=0;
    const index=this.geometry.index;
    for(const c of this.cells){
      const distance=c.sphere.center.distanceTo(origin);
      const sphere=this.testSphere.copy(c.sphere);
      c.inRange=distance-c.sphere.radius<c.range*(c.inRange?1.12:1);
      // A six-metre step, IPD, and unsampled head-turn angle fit inside this extra margin.
      sphere.radius+=8+distance*.095;
      let visibleIndices=c.inRange?c.indices:c.far;
      if(distance-c.sphere.radius>=c.farLimit||c.owner?.visible===false)visibleIndices=null;
      if(visibleIndices&&!(frusta[0].intersectsSphere(sphere)||(count>1&&frusta[1].intersectsSphere(sphere))))visibleIndices=null;
      if(visibleIndices!==c.active){c.active=visibleIndices;dirty=Math.min(dirty,end);}
      if(visibleIndices){
        if(end>=dirty)index.array.set(visibleIndices,end);
        end+=visibleIndices.length;
      }
    }
    if(dirty===Infinity)return;
    this.geometry.setDrawRange(0,end);
    // Retain any pending upload when the mesh was outside both eye frusta on the preceding frame.
    if(end>dirty){index.addUpdateRange(dirty,end-dirty);index.needsUpdate=true;}
    this.fresh=false;
  }
}
