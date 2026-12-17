const sumFields=['frames','trackingGaps','staleLeft','staleRight','poseMismatch','ipdJumps','angleJumps',
  'renderCalls','multiRender','multiSubmit','zeroRender','drawLeft','drawRight','unequalDraws','compile','upload','lateCompile','lateUpload','delayed','missed'];
const maxFields=['intervalMs','renders','renderCallsPerFrame','drawDelta','leftOnly','rightOnly','ipdChangeMm','angleChangeDeg'];
const makeTotals=()=>Object.fromEntries([...sumFields,...maxFields].map(key=>[key,0]));
const clear=totals=>{for(const key of sumFields)totals[key]=0;for(const key of maxFields)totals[key]=0;};
const radToDeg=180/Math.PI;
const distance=(a,b,i=0)=>Math.hypot(a[12]-b[i+12],a[13]-b[i+13],a[14]-b[i+14]);
function angle(a,b,i=0){
  let sum=0;
  for(let col=0;col<12;col+=4)for(let row=0;row<3;row++)sum+=(a[col+row]-b[i+col+row])**2;
  return 2*Math.asin(Math.min(1,Math.sqrt(sum/8)))*radToDeg;
}
function matrixMatches(actual,local,parent,scratch){
  if(parent){
    for(let col=0;col<16;col+=4)for(let row=0;row<3;row++)
      scratch[col+row]=parent[row]*local[col]+parent[4+row]*local[col+1]+parent[8+row]*local[col+2]+parent[12+row]*local[col+3];
    local=scratch;
  }
  return distance(actual,local)<.0003&&angle(actual,local)<.06;
}
const combinedFields=['staleLeft','staleRight','multiRender','unequalDraws','poseMismatch','compile','upload','delayed'];
export function healthCode(summary){
  return 'L1'+combinedFields.map(key=>Math.min(1295,summary[key]).toString(36).padStart(2,'0')).join('').toUpperCase();
}

export class StereoHealthWindow{
  constructor(){
    this.bins=Array.from({length:60},()=>({second:-Infinity,totals:makeTotals()}));
    this.row=makeTotals();this.previous=new Float64Array(32);this.scratch=new Float64Array(16);
    this.submission={renders:0,events:[]};
    this.reset();
  }
  reset(){
    for(const bin of this.bins)bin.second=-Infinity;
    this.previousValid=false;this.lastStamp=null;this.ipdMm=this.angleDeg=null;
  }
  begin(stamp,rate,pose){
    const row=this.row;clear(row);row.frames=1;
    this.stamp=stamp;this.left=this.right=null;
    if(this.lastStamp!==null){
      const ms=Math.max(0,stamp-this.lastStamp);
      row.intervalMs=ms;row.delayed=Number(ms>1500/rate);row.missed=Math.max(0,Math.round(ms*rate/1000)-1);
    }
    this.lastStamp=stamp;
    if(!pose){row.trackingGaps=1;this.previousValid=false;return;}
    const views=pose.views,leftFirst=views[0].eye==='left';
    const left=this.left=views[leftFirst?0:1].transform.matrix,right=this.right=views[leftFirst?1:0].transform.matrix;
    this.leftIndex=leftFirst?0:1;
    const ipdMm=distance(left,right)*1000,angleDeg=angle(left,right);
    if(this.previousValid){
      const lMove=distance(left,this.previous),rMove=distance(right,this.previous,16);
      const lTurn=angle(left,this.previous),rTurn=angle(right,this.previous,16);
      row.ipdChangeMm=Math.abs(ipdMm-this.ipdMm);row.angleChangeDeg=Math.abs(angleDeg-this.angleDeg);
      row.ipdJumps=Number(row.ipdChangeMm>4);row.angleJumps=Number(row.angleChangeDeg>.5);
      const suspect=row.ipdChangeMm>.5||row.angleChangeDeg>.12;
      row.staleLeft=Number(suspect&&lMove<.00015&&lTurn<.035&&(rMove>.00075||rTurn>.15));
      row.staleRight=Number(suspect&&rMove<.00015&&rTurn<.035&&(lMove>.00075||lTurn>.15));
    }
    this.previous.set(left);this.previous.set(right,16);this.previousValid=true;
    this.ipdMm=ipdMm;this.angleDeg=angleDeg;
  }
  compareEyes(eyes,parent){
    if(!this.left||eyes.length!==2)return;
    const parentMatrix=parent?.matrixWorld.elements;
    const left=eyes[this.leftIndex].matrixWorld.elements,right=eyes[1-this.leftIndex].matrixWorld.elements;
    const row=this.row;
    const badLeft=!matrixMatches(left,this.left,parentMatrix,this.scratch);
    const badRight=!matrixMatches(right,this.right,parentMatrix,this.scratch);
    if(badLeft||badRight)row.poseMismatch=1;
    // A mismatch against this XRFrame is stronger evidence than a motion heuristic.
    if(badLeft&&!badRight)row.staleLeft=1;
    if(badRight&&!badLeft)row.staleRight=1;
  }
  end(){
    const second=Math.floor(this.stamp/1000),bin=this.bins[second%60],row=this.row;
    if(bin.second!==second){bin.second=second;clear(bin.totals);}
    row.renderCallsPerFrame=row.renderCalls;row.multiRender=Number(row.renderCalls>1);
    row.multiSubmit=Number(row.renders>1);row.zeroRender=Number(!row.renders&&!row.trackingGaps);
    row.drawDelta=Math.abs(row.drawLeft-row.drawRight);row.unequalDraws=Number(row.drawDelta>0);
    for(const key of sumFields)bin.totals[key]+=row[key];
    for(const key of maxFields)bin.totals[key]=Math.max(bin.totals[key],row[key]);
    const result=this.submission;result.renders=row.renderCalls;result.events.length=0;
    if(row.lateCompile)result.events.push({call:'compileShader',count:row.lateCompile});
    if(row.lateUpload)result.events.push({call:'textureUpload',count:row.lateUpload});
    return result;
  }
  summary(){
    const data=makeTotals(),since=Math.floor(this.stamp/1000)-59;
    let seconds=0;
    for(const bin of this.bins)if(bin.second>=since){
      seconds++;
      for(const key of sumFields)data[key]+=bin.totals[key];
      for(const key of maxFields)data[key]=Math.max(data[key],bin.totals[key]);
    }
    return {...data,seconds,ipdMm:this.ipdMm,angleDeg:this.angleDeg,code:healthCode(data)};
  }
}

// Hook actual renders only while the meter is enabled. Use Three's CPU-side
// draw counter at eye boundaries, without any synchronous GL queries.
export function observeStereoHealth(renderer){
  const window=new StereoHealthWindow(),gl=renderer.getContext(),undo=[];
  let row=null,eyes=null,side=-1,eyeCalls=0,layerLeft=0,layerRight=0;
  function hook(owner,key,make){
    const original=owner[key],own=Object.hasOwn(owner,key);
    if(typeof original!=='function')return;
    owner[key]=make(original);
    undo.push(()=>{if(own)owner[key]=original;else delete owner[key];});
  }
  function finishEye(){
    if(side<0)return;
    const calls=renderer.info.render.calls-eyeCalls;
    if(side===window.leftIndex)row.drawLeft+=calls;else row.drawRight+=calls;
  }
  hook(renderer,'render',render=>function(scene,camera){
    if(!row)return render.call(this,scene,camera);
    row.renderCalls++;
    if(!this.xr.enabled||!this.getRenderTarget()?.isXRRenderTarget)return render.call(this,scene,camera);
    row.renders++;eyes=this.xr.getCamera().cameras;side=-1;
    try{return render.call(this,scene,camera);}
    finally{
      finishEye();window.compareEyes(eyes,camera.parent);eyes=null;side=-1;
    }
  });
  hook(renderer,'renderBufferDirect',render=>function(camera,scene,geometry,material,object,group){
    if(eyes){
      const next=camera===eyes[0]?0:camera===eyes[1]?1:-1;
      if(next!==side){finishEye();side=next;eyeCalls=this.info.render.calls;}
    }
    return render.call(this,camera,scene,geometry,material,object,group);
  });
  const compile=['compileShader','linkProgram'];
  const textures=['texImage2D','texSubImage2D','texImage3D','texSubImage3D','compressedTexImage2D','compressedTexSubImage2D',
    'compressedTexImage3D','compressedTexSubImage3D','copyTexImage2D','copyTexSubImage2D','copyTexSubImage3D'];
  for(const name of [...compile,...textures]){
    const isCompile=compile.includes(name);
    hook(gl,name,original=>function(...args){
      if(row){
        if(isCompile){row.compile++;if(side>=0)row.lateCompile++;}
        else{row.upload++;if(side>=0)row.lateUpload++;}
      }
      return original.apply(this,args);
    });
  }
  return {
    window,
    begin(stamp,rate,pose){window.begin(stamp,rate,pose);row=window.row;},
    end(){row=null;return window.end();},
    startScene(){layerLeft=layerRight=0;},
    inspect(mesh){
      const mask=mesh.layers.mask&7;
      if((mask!==2&&mask!==4)||!(mesh.geometry||mesh.isLight||mesh.isSprite))return;
      if(mask===2)layerLeft++;else if(mask===4)layerRight++;
    },
    endScene(){if(row){row.leftOnly=Math.max(row.leftOnly,layerLeft);row.rightOnly=Math.max(row.rightOnly,layerRight);}},
    dispose(){row=eyes=null;for(const restore of undo.reverse())restore();}
  };
}
