// Local review sessions only. Half-millisecond bins avoid retaining one sample per frame.
export class FlightSamples{
  constructor(){this.groups=new Map();}
  frame(episode,device,quality,boost,ms,hz,stereoCalls){
    if(!(ms>0&&Number.isFinite(ms)))return;
    const key=[episode,device,quality,boost,hz??0].join('/');
    let row=this.groups.get(key);
    if(!row){
      row={episode,device,quality,boost,refreshHz:hz||null,frames:0,elapsedMs:0,overBudget:0,bins:new Uint32Array(1001),drawCounts:new Map()};
      this.groups.set(key,row);
    }
    row.frames++;row.elapsedMs+=ms;row.bins[Math.min(1000,Math.round(ms*2))]++;
    if(device==='xr'&&Number.isInteger(stereoCalls)&&stereoCalls>0)row.drawCounts.set(stereoCalls,(row.drawCounts.get(stereoCalls)??0)+1);
    if(hz&&ms>1000/hz*1.5)row.overBudget++;
  }
  report(){
    return [...this.groups.values()].map(({bins,drawCounts,elapsedMs,overBudget,...row})=>{
      let sum=0,median=null,p95=null;
      for(let i=0;i<bins.length;i++){
        sum+=bins[i];if(median===null&&sum>=row.frames*.5)median=i/2;
        if(sum>=row.frames*.95){p95=i/2;break;}
      }
      let stereoDraws=null;
      if(drawCounts.size){
        const count=[...drawCounts.values()].reduce((a,b)=>a+b,0);
        let total=0,p50=null;
        for(const [calls,n] of [...drawCounts].sort((a,b)=>a[0]-b[0])){
          total+=n;if(total>=count*.5&&p50===null)p50=calls;
          if(total>=count*.95){stereoDraws={p50,p95:calls,frames:count};break;}
        }
      }
      return {...row,seconds:+(elapsedMs/1000).toFixed(2),meanFps:+(row.frames*1000/elapsedMs).toFixed(1),medianMs:median,p95Ms:p95,overBudget:row.refreshHz?overBudget:null,stereoDraws};
    });
  }
}

