// The art builders produce the collision layout, independent of WebGL and
// texture loading. Never use one enclosing AABB for a truss, window or arch.
import * as T from 'three';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
const root=path.resolve(import.meta.dirname,'..');
const src=path.resolve(process.argv[2]??path.join(root,'dist'),'src');
const target=path.join(src,'raven','dock-solids.mjs');
const inspect=process.argv.includes('--info');
const url=f=>pathToFileURL(path.join(src,f)).href;
const served=pathToFileURL(path.join(root,'dist','src')).href;
// For the fast local preview the staging tree is an overlay. Resolve only
// missing inherited engine modules from the previously built tree.
registerHooks({resolve(specifier,ctx,next){
  if(specifier.startsWith('.')&&ctx.parentURL?.startsWith(url('')+'/')){
    const full=new URL(specifier,ctx.parentURL);
    if(!fs.existsSync(full)&&full.href.startsWith(url('')+'/')){
      const fallback=full.href.replace(url(''),served);
      if(fallback!==full.href&&fs.existsSync(new URL(fallback)))return {shortCircuit:true,url:fallback};
    }
  }
  return next(specifier,ctx);
}});
process.env.RAVEN_SERIES='return';
const io={noop(){},getContext(){return new Proxy({},{get(){return io.noop;}});}};
globalThis.document={createElement:()=>({...io}),createElementNS:()=>({...io,addEventListener(){}})};
T.TextureLoader.prototype.load=()=>new T.Texture();
const read=globalThis.fetch;
globalThis.fetch=(input,init)=>{
  if(!String(input).startsWith('file:'))return read(input,init);
  const file=new URL(input);
  if(fs.existsSync(file))return Promise.resolve(new Response(fs.readFileSync(file)));
  const base=new URL(file.href.replace(url(''),served));
  if(fs.existsSync(base))return Promise.resolve(new Response(fs.readFileSync(base)));
  return Promise.resolve(new Response(null,{status:404}));
};
const {Plates}=await import(url('raven/tide-surface.mjs'));
const {stages}=await import(url('raven/missions.mjs'));
const marks=new WeakMap(),meshes=new WeakMap();
for(const op of ['box','beam','tube','turned','face','line','mesh']){
  const fn=Plates.prototype[op];
  Plates.prototype[op]=function(...args){
    let record=marks.get(this);
    if(!record){record={depth:0,parts:[]};marks.set(this,record);}
    if(!record.depth&&op!=='mesh')record.parts.push([op,...args]);
    record.depth++;
    const result=fn.apply(this,args);record.depth--;
    if(op==='mesh')meshes.set(result,record.parts);
    return result;
  };
}

// Props of the harbour kit are instanced art without plates. From chapter 9 on nothing else stands where they do, so what
// can be walked into is given here in the prop's own axes: centre, then width, height and depth ('post': diameter).
const {KitPlacer}=await import(url('raven/harbor-kit.mjs'));
const props={
  floodlight_mast:[['box',0,.98,0,1.2,2,1.2],['box',0,5.3,0,.64,6.64,.64],['box',0,11.8,0,.5,6.36,.5],['box',1,15.2,0,2.1,.64,.36],['box',2.86,15.86,0,2.06,.64,1.14]],
  bollard_heavy:[['post',0,.82,0,1.16,1.64,1.16]],
  container_40:[['box',0,1.31,0,2.64,2.64,12.2]],
  container_20:[['box',0,1.31,0,2.64,2.64,6.22]],
  barrier_jersey:[['box',0,.22,0,.86,.44,4.2],['box',0,.88,0,.36,.92,4.2]],
  cargo_tanks:[['box',0,.18,0,3.6,.36,6.4],['box',0,1.48,0,3.24,1.9,5.72],
    ...[-1,1].flatMap(e=>[['box',e*1.7,2.98,0,.24,.24,6.4],['box',0,2.98,e*3.1,3.6,.24,.24],...[-1,1].map(d=>['box',e*1.7,1.6,d*3.1,.24,2.8,.24])])]
};
let placed=[];
const place=KitPlacer.prototype.add;
KitPlacer.prototype.add=function(name,x,y,z,options={}){
  if(!options.parent)placed.push([name,x,y,z,options]);
  return place.call(this,name,x,y,z,options);
};
function propRows(){
  return placed.flatMap(([name,x,y,z,{ry=0,sx=1,sy=1,sz=1}])=>(props[name]??[]).map(([kind,a,b,c,w,h,d])=>{
    const turn=new T.Matrix4().compose(vec(x,y,z),quat(0,ry,0),vec(sx,sy,sz)),sizes=vec(w*sx,h*sy,d*sz),q=quat(0,ry,0),center=vec(a,b,c).applyMatrix4(turn);
    const aabb=new T.Box3(sizes.clone().multiplyScalar(-.5),sizes.clone().multiplyScalar(.5)).applyMatrix4(new T.Matrix4().compose(center,q,vec(1,1,1)));
    return {name:'prop/'+name,kind:kind==='post'?'tube':'box',center,sizes,q:kind==='post'?new T.Quaternion():q,mode:0,aabb,...(kind==='post'?{cap:true,segments:12,r0:sizes.x/2,r1:sizes.x/2}:{lean:0,taper:1})};
  }));
}

const vec=(...p)=>new T.Vector3(...p);
const transformed=(m,x,y,z)=>vec(x,y,z).applyMatrix4(m);
const quat=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'XYZ'));
function rowsFor(field){
  field.updateMatrixWorld(true);
  const pieces=[];
  field.traverse(obj=>{
    if(!meshes.has(obj))return;
    const path=[];
    let joint;
    for(let p=obj;p&&p!==field;p=p.parent){
      if(p.name)path.unshift(p.name);
      if(!joint&&p.userData.solidJoint)joint=p;
    }
    const name=path.join('/');
    // These assemblies are authored about their own pivot.
    const m=joint?joint.matrixWorld.clone().invert().multiply(obj.matrixWorld):name.endsWith('tender / lift fans and fuselage')||name.startsWith('rail shuttle ')?
      new T.Matrix4():obj.matrixWorld;
    const origin=vec(),rotation=new T.Quaternion(),scale=vec();
    m.decompose(origin,rotation,scale);
    function add(kind,center,sizes,q=rotation,mode=0,extra={}){
      const rect=new T.Matrix4().compose(center,q,vec(1,1,1));
      const extent=sizes.clone();
      if(extra.taper!=null){
        extent.x=extent.x*Math.max(1,extra.taper)+Math.abs(extra.shiftX);
        extent.z+=Math.abs(extra.shiftZ);
      }
      const aabb=new T.Box3(extent.clone().multiplyScalar(-.5),extent.multiplyScalar(.5)).applyMatrix4(rect);
      pieces.push({name,joint:joint?.userData.solidJoint,kind,center,sizes,q,mode,aabb,...extra});
    }
    const point=(x,y,z)=>transformed(m,x,y,z);
    function beam(ax,ay,az,bx,by,bz,width,tint,mode=0,depth=width,kind='beam'){
      const start=vec(ax,ay,az),dir=vec(bx,by,bz).sub(start),height=dir.length();
      if(height<.001)return;
      const mid=start.addScaledVector(dir,.5).applyMatrix4(m);
      dir.normalize();
      const a=(Math.abs(dir.z)>.9?vec(1,0,0):vec(0,0,1)).cross(dir).normalize();
      const b=vec().crossVectors(a,dir);
      const basis=new T.Matrix4().makeBasis(a,dir,b);
      add(kind,mid,vec(width,height,depth).multiply(scale),
        rotation.clone().multiply(new T.Quaternion().setFromRotationMatrix(basis)),mode);
    }
    for(const [op,...p] of meshes.get(obj)){
      if(op==='box'){
        const [x,y,z,w,h,d,tint,mode=0,turn=0,lean=0,taper=1]=p;
        add(op,point(x,y,z),vec(Math.abs(w),Math.abs(h),Math.abs(d)).multiply(scale),rotation.clone().multiply(quat(0,turn,0)),mode,{lean,taper,shiftX:Math.cos(turn)*lean*scale.x,shiftZ:Math.sin(turn)*lean*scale.z});
      }else if(op==='beam')beam(...p);
      else if(op==='tube'){
        const [x,y,z,r,h,tint,segments=12,mode=0,end=r,cap=true]=p,diam=2*Math.max(r,end);
        if(cap){
          add(op,point(x,y,z),vec(diam,h,diam).multiply(scale),rotation,mode,{cap,segments,r0:r*scale.x,r1:end*scale.x});
        }else{
          // Uncapped drums are steel rings. Leave the bore open. Each
          // panel spans the same pair of chords as Plates.tube().
          const half=Math.PI/segments,l=Math.cos(half),d=(r+end)*l*.5;
          const w=2*Math.sin(half)*r,dr=(end-r)*l;
          for(let i=0;i<segments;i++){
            const a=(2*i+1)*half,c=Math.cos(a),s=Math.sin(a);
            const q=rotation.clone().multiply(new T.Quaternion().setFromAxisAngle(vec(0,1,0),a))
              .multiply(quat(Math.atan2(dr,h),0,0));
            add('box',point(x+s*d,y,z+c*d),vec(w,Math.hypot(dr,h),.00006).multiply(scale),q,mode,
              {taper:end/r,shiftX:0,shiftZ:0,rim:true});
          }
        }
      }else if(op==='turned'){
        // A turned skin carries weight as two solid drums: foot to girdle, and girdle to the rim of its crown.
        const [x,z,profile,,segments=24,mode=0]=p;
        const wide=profile.reduce((m,q)=>q[0]>m[0]?q:m),top=Math.max(...profile.map(q=>q[1])),rim=profile.find(q=>q[1]===top);
        for(const [lo,hi] of [[profile[0],wide],[wide,rim]]){
          const h=hi[1]-lo[1],diam=2*Math.max(lo[0],hi[0]);
          if(h>0)add('tube',point(x,(lo[1]+hi[1])*.5,z),vec(diam,h,diam).multiply(scale),rotation,mode,{cap:true,segments,r0:lo[0]*scale.x,r1:hi[0]*scale.x});
        }
      }else if(op==='face'){
        const [x,y,z,ux,uy,uz,vx,vy,vz,tint,mode=0,taper=1]=p;
        // A ruled plate can lean or taper. Project its second vector onto
        // the first to recover shear before constructing an orthogonal basis.
        const a=vec(ux,uy,uz),b=vec(vx,vy,vz),len=a.length();
        const norm=vec().crossVectors(a,b).normalize();
        if(norm.lengthSq()<.99)continue;
        a.normalize();
        const shear=a.dot(b);b.addScaledVector(a,-shear);
        const size=vec(len,b.length(),.00006).multiply(scale);
        const local=new T.Matrix4().makeBasis(a,b.normalize(),norm);
        add(op,point(x,y,z),size,rotation.clone().multiply(new T.Quaternion().setFromRotationMatrix(local)),mode,
          {lean:Math.abs(shear)>.0001?shear:0,taper,shiftX:shear*scale.x,shiftZ:0});
      }else if(op==='line'){
        const [ax,ay,az,bx,by,bz,w,sag,tint,steps=12]=p;
        let x=ax,y=ay,z=az;
        for(let i=1;i<=steps;i++){
          const t=i/steps,X=ax+(bx-ax)*t,Y=ay+(by-ay)*t-4*sag*t*(1-t),Z=az+(bz-az)*t;
          beam(x,y,z,X,Y,Z,w,tint,0,w,op);x=X;y=Y;z=Z;
        }
      }
    }
  });
  return pieces;
}

// Only solid construction is exported. Lamps, labels, flare cards, painted
// strips and the animated carriers/door leaves have separate representations.
const motion=/^(?:S-\d+ \/ support|lock-[IV]+$|K-17|mooring cables|rail shuttle |station\/|turning indicator|folded classification slip|swinging bell|signal strip|active border|gate leaf|.*light trap|.*indicator)/i;
// Centimetre-scale rails can be seen edge-on for the length of a dock.
const mm=x=>Math.round(x*1e5)/100,angle=x=>Math.round(x*1e7)/10;
// Rounds in flight can leave the navigable box. Retain the nearest apron.
const border=22;
function within(o,b){
  const {min,max}=o.aabb;
  return min.x<b.x+border&&max.x>-b.x-border&&min.z<b.z+border&&max.z>-b.z-border&&max.y> -16&&min.y<b.ceiling+4;
}
function envelope(o,rows,rays){
  const {kind,name,sizes:s,center:c,q,mode}=o;
  const [thin,w,l]=s.toArray().sort((a,b)=>a-b);
  const height=o.aabb.max.y-o.aabb.min.y;
  if(motion.test(name)||thin<(o.rim||kind==='face'?.00002:.007)||mode>=2||!o.joint&&o.aabb.max.y>=-.064&&o.aabb.max.y<=.062&&height<.18)return;
  // Vertex colours and illuminated lettering have no physical thickness.
  if(kind==='face'&&(w<.038||l<.16))return;
  const cable=kind==='line'||kind==='beam';
  if(!o.rim&&!cable&&kind!=='face'&&thin<.035&&height<.15&&w<.21)return;
  if(cable?(l<.15||w<.026):(l<.105||w<.039))return;
  const slender=kind==='line'||w<.22||thin<.07&&w<.48||height<.32&&w<.76;
  const out=slender?rays:rows;
  const upright=Math.abs(q.x)+Math.abs(q.z)<.00001;
  const pos=[mm(c.x),mm(c.y),mm(c.z)];
  const dims=s.toArray().map(mm);
  if((kind==='box'||kind==='face')&&(o.lean||o.taper!==1)||kind==='tube'&&(!upright||o.r0!==o.r1||s.x>=.17||o.oriented)){
    const rot=new T.Euler().setFromQuaternion(q);
    const frustum=kind==='tube'?[o.segments,mm(o.r0),mm(o.r1),0,0]:
      [0,mm(.5*s.x),mm(.5*s.x*o.taper),mm(o.shiftX),mm(o.shiftZ)];
    out.push([3,...pos,...dims,angle(rot.x),angle(rot.y),angle(rot.z),...frustum]);
    return;
  }
  if(kind==='tube'&&upright){
    out.push([1,...pos,mm(.5*s.x),mm(s.y)]);
    return;
  }
  if(upright){
    const a=angle(2*Math.atan2(q.y,q.w));
    const box=[0,...pos,...dims];
    if(a)box.push(a);
    out.push(box);
    return;
  }
  const rot=new T.Euler().setFromQuaternion(q);
  out.push([2,...pos,...dims,angle(rot.x),angle(rot.y),angle(rot.z)]);
}
function unique(arr){
  const set=new Set();
  return arr.filter(row=>{
    if(row.some(n=>!Number.isFinite(n)))throw Error(String(row));
    const k=row.join(',');
    if(set.has(k))return false;
    set.add(k);return true;
  });
}
function assembly(o){
  if(o.joint)return o.joint;
  if(o.name.startsWith('station/')&&o.name.endsWith('/interlock housing'))return '@'+o.name.split('/')[1];
  if(o.name==='sea-gate'||o.name==='lift-basket'||/^lock-[IV]+$/.test(o.name)||/^go-((drop|lift)-[we]|press-[0-3])$/.test(o.name))return o.name;
  if(o.name.startsWith('rail shuttle '))return 'car-'+o.name.split(' ')[2][0];
  if(o.name.endsWith('tender / lift fans and fuselage'))return 'supply';
  if(o.name==='mooring cables')return 'lines';
  if(!o.name.startsWith('K-17 / Last Boat/'))return '';
  if(o.name.endsWith('sliding door'))return o.center.x<0?'port':'starboard';
  if(o.name.endsWith('boarding ramp'))return 'slip';
  return 'ferry';
}
function survey(stage,compact){
  placed=[];
  const field=stage.buildWorld(stage,compact,compact);
  const objects=rowsFor(field),rows=[],rays=[],groups={};
  if(stage.episode>=9)objects.push(...propRows());
  for(const obj of objects){
    const name=assembly(obj);
    if(name){
      const [body,fine]=groups[name]??=[[],[]];
      envelope({...obj,name:'transport',oriented:!!obj.joint||name==='supply'||name.startsWith('car-')},body,fine);
      continue;
    }
    if(!within(obj,stage.limits))continue;
    // Skip sealed interiors of existing static solids and quay decks.
    const {min,max}=obj.aabb;
    if(stage.blocks.some(b=>b.physics!==false&&!b.dynamic&&min.y>=(b.bottom??0)-.002&&max.y<=b.h+.002&&
      min.x>=b.x-b.w*.5-.002&&max.x<=b.x+b.w*.5+.002&&min.z>=b.z-b.d*.5-.002&&max.z<=b.z+b.d*.5+.002))continue;
    if(stage.berth.decks.some(d=>min.y>=d.y-3.626&&min.y<d.y&&max.y<=d.y+.04&&min.x>=d.x-d.w/2-.005&&max.x<=d.x+d.w/2+.005&&
      min.z>=d.z-d.d/2-.005&&max.z<=d.z+d.d/2+.005))continue;
    envelope(obj,rows,rays);
  }
  for(const name in groups)groups[name]=groups[name].map(unique);
  const items=[unique(rows),unique(rays),groups];
  if(inspect)fs.writeFileSync(path.join(root,'out','structural-'+stage.episode+(compact?'-m':'')+'.json'),JSON.stringify({items,objects}));
  field.userData.dispose?.();
  return items;
}
// A low-detail panel may have fewer slats or use different cable spans.
// Store differences rather than a duplicate copy of the entire harbour.
function difference(full,low){
  const a=new Set(full.map(s=>s.join(','))),b=new Set(low.map(s=>s.join(',')));
  const remove=[];
  full.forEach((s,i)=>{if(!b.has(s.join(',')))remove.push(i);});
  return [remove,low.filter(s=>!a.has(s.join(',')))];
}
let summary=[],byStage={};
for(const stage of stages){
  const [body,fine,groups]=survey(stage,false),[coarse,slender,mini]=survey(stage,true);
  byStage[stage.episode]=[body,fine,difference(body,coarse),difference(fine,slender)];
  if(Object.keys(groups).length||Object.keys(mini).length){
    byStage[stage.episode].push(groups);
    if(JSON.stringify(groups)!==JSON.stringify(mini))byStage[stage.episode].push(mini);
  }
  summary.push(stage.episode+'='+body.length+'/'+fine.length+' ('+coarse.length+'/'+slender.length+')');
}
const body='// Derived from Plates in tools/dock_structures.mjs, in millimetres and microradians.\nexport const dockSurvey='+JSON.stringify(byStage)+';\n';
if(!inspect)fs.writeFileSync(target,body);
console.log('Structural solids / fine occluders',summary.join(' '),body.length);
