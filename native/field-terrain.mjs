/** Level geometry shared by collision and the deck renderer. Coordinates are metres. */
export function deckRamp(x,zNear,zFar,width,from,to,color){
  const a={x,z:zNear,height:from}, b={x,z:zFar,height:to},length=Math.abs(zNear-zFar),depth=1.25;
  return {a,b,width,depth,color,length,dx:0,dz:Math.sign(zFar-zNear),grade:(to-from)/length,
    bottom:Math.min(from,to)-depth,top:Math.max(from,to),local:{x:0,z:0,w:width,d:length,h:0,bottom:-depth}};
}

export const spillway={left:-119,right:-27,far:291,near:473,depth:-20,water:-19.6};
export const drydock={left:-160,right:160,far:-108,near:166,depth:-8,rampEnd:127};

export function cutGround(cut){
  const {left,right,far,near,depth,rampEnd}=cut;
  const inside=(x,z)=>x>=left&&x<=right&&z>=far&&z<=near;
  const level=z=>rampEnd===undefined?depth:depth*Math.min(1,(near-z)/(near-rampEnd));
  function groundHeight(x,z){return inside(x,z)?level(z):0;}
  function groundEntry(a,b){
    const t=[0,1],dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y;
    for(const edge of [left,right])if(dx){const f=(edge-a.x)/dx;if(f>0&&f<1)t.push(f);}
    for(const edge of [far,rampEnd??near,near])if(dz){const f=(edge-a.z)/dz;if(f>0&&f<1)t.push(f);}
    t.sort((x,y)=>x-y);
    for(let i=1;i<t.length;i++){
      const u=t[i-1],v=t[i],middle=(u+v)/2;
      const inCut=inside(a.x+dx*middle,a.z+dz*middle);
      const d0=a.y+dy*u-(inCut?level(a.z+dz*u):0);
      const d1=a.y+dy*v-(inCut?level(a.z+dz*v):0);
      if(d0<=0)return u;
      if(d1<=0)return u+(v-u)*d0/(d0-d1);
    }
    return Infinity;
  }
  return {deckCut:cut,groundHeight,groundEntry};
}

const containerColor=[0x704c41,0x495d61,0x525c50,0x65524d,0x535662];
const cargoWidth=2.6,cargoLength=12.2,cargoHeight=2.9;

// Leave the center route open. The side rows form connected longitudinal lanes and cross aisles.
export function containerMaze(spawns){
  const rows=[];
  for(const [bay,base] of [1418,1291,1164,1037,910].entries()){
    const stacks=[];
    for(const side of [-1,1])for(const [column,offset] of [6.5,18.5,30.5,42.5].entries()){
      for(const [row,dz] of [0,-12.2,-34.4,-46.6].entries()){
        if(column>0&&(column+row+bay+(side>0?1:0))%4===0)continue;
        const x=side*offset,z=base+dz+(bay%2&&side<0?4:0);
        if(spawns.some(p=>Math.abs(p.x-x)<4.5&&Math.abs(p.z-z)<8.5))continue;
        stacks.push({x,z,column,row});
      }
    }
    // Distribute each run of walls across both flanks before selecting the bay's forty-foot loads.
    stacks.sort((a,b)=>(a.column*.95+a.row*.77+(a.x>0?.3:0))-(b.column*.95+b.row*.77+(b.x>0?.3:0)));
    stacks.slice(0,10).forEach(({x,z},i)=>{
      for(let level=0;level<3;level++){
        const bottom=level*cargoHeight;
        rows.push({id:'iso/'+bay+'/'+i+'/'+level,kind:'container',x,z,bottom,h:bottom+cargoHeight,w:cargoWidth,d:cargoLength,
          pigment:containerColor[(bay*2+i+level*3)%containerColor.length]});
      }
    });
  }
  return rows;
}

export function serverRackRows(){
  const rows=[];
  for(const side of [-1,1])for(let i=0;i<28;i++){
    const z=1140-i*31,inlet=z<555;
    const x=inlet?(side<0?-139:42)+8*Math.sin(i*.9):side*(38+7*Math.sin(i*.8));
    rows.push({x,z,y:0,w:10+i%4*2,h:21+i%5*5,d:24+i%4*3,side,i});
    if(i%2===0)rows.push({x:x+side*18,z:z-9,y:0,w:15,h:32+i%4*9,d:34,side,i:i+1});
  }
  return rows;
}
