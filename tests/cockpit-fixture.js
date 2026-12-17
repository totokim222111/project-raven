async (pgMode)=>{
  const T=await import('three');
  const {collectThreats}=await import('./src/engine/threats.mjs');
  const {cockpit}=await import('./src/render/cockpit-interior.mjs');
  const {canopyPanes,canopyClearance}=await import('./src/render/cockpit-housing.mjs');
  const v=testView,run=testRun,draw=v.draw;
  const step=Object.getOwnPropertyDescriptor(run,'step');
  let scene='flight',frames=0;
  const ctx=v.glass.ctx,gradients=new WeakMap(),paint={fills:0,glow:0,opaque:[]},restore=[];
  const wrap=(name,check)=>{
    const original=ctx[name];
    ctx[name]=function(...args){return check(original,args);};
    restore.push(()=>{ctx[name]=original;});
  };
  const alpha=color=>{
    if(typeof color!=='string')return gradients.get(color)?.alpha??1;
    return Number(/^rgba\([^,]*,[^,]*,[^,]*,\s*([\d.]+)\)$/.exec(color)?.[1]??1);
  };
  for(const name of ['createLinearGradient','createRadialGradient'])wrap(name,(original,args)=>{
    const gradient=original.apply(ctx,args),add=gradient.addColorStop;
    const data={alpha:0,portrait:name==='createLinearGradient'};gradients.set(gradient,data);
    gradient.addColorStop=function(index,color){data.alpha=Math.max(data.alpha,alpha(color));return add.call(this,index,color);};
    return gradient;
  });
  for(const name of ['fillRect','fill'])wrap(name,(original,args)=>{
    const style=ctx.fillStyle;
    const portrait=gradients.get(style)?.portrait&&Object.values(v.glass.radios).some(([x,y,w,h])=>
      name==='fillRect'&&args[0]===x+4&&args[1]===y+4&&args[2]===Math.min(w*.23,h-8)&&args[3]===h-8);
    paint.fills++;
    if(!portrait&&alpha(style)*ctx.globalAlpha>.35)paint.opaque.push([name,String(style),args]);
    return original.apply(ctx,args);
  });
  wrap('stroke',(original,args)=>{
    if(ctx.shadowBlur>0)paint.glow++;
    return original.apply(ctx,args);
  });
  const flight=new T.Quaternion(),old=new T.Quaternion();
  if(pgMode==='xr')old.set(head.quaternion.x,head.quaternion.y,head.quaternion.z,head.quaternion.w);

  // The warning contacts are synthetic. Hold the live sortie at the checkpoint
  // while screenshots and head poses wait for real presentation frames.
  run.step=()=>{};

  function contact(id,right,up,forward,aim=false,boss=false){
    const a=run.actor,{yaw}=a;
    return {id,x:a.x+right*Math.cos(yaw)+forward*Math.sin(yaw),y:a.y+a.center+up,
      z:a.z+right*Math.sin(yaw)-forward*Math.cos(yaw),center:0,hp:100,faction:'enemy',
      yaw:yaw+1.4,spec:{boss},aim:aim?{targetId:a.id,volley:{ray:scene==='lock'}}:null};
  }
  v.draw=function(...args){
    const saved=run.threats,hits=run.directionalHits,incoming=run.incoming;
    try{
      if(scene!=='flight'){
        const units=[contact('qa-left',-44,4,-3,true),contact('qa-right',40,12,1,false,true),
          contact('qa-rear',-18,0,-53,true),contact('qa-over',6,65,1)];
        run.threats=collectThreats({...run,units,projectiles:[]});
        if(scene==='impact'){
          const p=units[2],a=run.actor;
          run.directionalHits=[{time:run.time-.09,damage:1650,vector:{x:p.x-a.x,y:0,z:p.z-a.z}}];
        }
        if(scene==='lock')run.incoming={...units[1],eta:.42,period:.28,damage:750};
      }
      return draw.apply(this,args);
    }finally{run.threats=saved;run.directionalHits=hits;run.incoming=incoming;frames++;}
  };

  function clippedArea(vertices){
    let polygon=vertices;
    for(const axis of ['x','y','z'])for(const sign of [-1,1]){
      const next=[];
      for(let i=0;i<polygon.length;i++){
        const a=polygon[i],b=polygon[(i+1)%polygon.length],s=a.w+sign*a[axis],t=b.w+sign*b[axis];
        if(s>=0)next.push(a);
        if((s>=0)!==(t>=0))next.push(a.clone().lerp(b,s/(s-t)));
      }
      polygon=next;
    }
    let twice=0;
    polygon.forEach((a,i)=>{
      const b=polygon[(i+1)%polygon.length];
      twice+=(a.x/a.w)*(b.y/b.w)-(a.y/a.w)*(b.x/b.w);
    });
    return Math.abs(twice)/8;
  }
  function coverage(mesh,eye){
    const clip=new T.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse).multiply(mesh.matrixWorld);
    const pos=mesh.geometry.attributes.position;
    let sum=0;
    for(let i=0;i<pos.count;i+=3)sum+=clippedArea([i,i+1,i+2].map(k=>
      new T.Vector4(pos.getX(k),pos.getY(k),pos.getZ(k),1).applyMatrix4(clip)));
    return sum;
  }
  function seats(){
    const count=root=>{
      let calls=0,triangles=0;
      root.traverse(o=>{
        if(!o.isMesh)return;
        calls++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
      });
      return {calls,triangles};
    };
    const old=cockpit(),baseline=count(old),current=count(v.cabin.userData.hull);
    old.traverse(o=>o.geometry?.dispose());
    const glass=v.canopy.glass;
    return {panes:canopyPanes.length,...canopyClearance,baseline,current,
      visorTriangles:v.sight.geometry.index.count/3,oldVisorTriangles:2,
      coverage:v.renderer.xr.getCamera().cameras.map(eye=>coverage(glass,eye)),
      lamps:v.canopy.lamps.material.uniforms.pulse.value.slice()};
  }
  window.cockpitQA={
    get frames(){return frames;},
    state(){const display=v.glass.threats;return display&&{arrows:display.arrows.map(a=>[a.id,a.rear,a.angle,a.boss]),
      hits:display.hits.map(h=>[h.angle,h.damage]),locks:display.locks.map(l=>l.id),bullet:Boolean(display.bullet),lamps:[...display.lamps]};},
    pose(yaw,pitch){
      const q=flight.setFromEuler(new T.Euler(pitch*Math.PI/180,-yaw*Math.PI/180,0,'YXZ')).premultiply(old);
      head.quaternion.set(q.x,q.y,q.z,q.w);
    },
    mode(value){scene=value;v.glass.next=-1;},
    seats,paint,
    stop(){
      if(step)Object.defineProperty(run,'step',step);else delete run.step;
      v.draw=draw;restore.forEach(fn=>fn());
      if(pgMode==='xr')head.quaternion.set(old.x,old.y,old.z,old.w);
      delete window.cockpitQA;
    }
  };
  v.glass.dirty=true;
}
