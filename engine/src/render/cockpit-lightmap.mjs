import * as T from 'three';

// Every fan is one manufactured face. Its planar chart stays fixed when the headset calibrates the tub.
export function cockpitLightUV(geometry,dimension=1024) {
  const position=geometry.attributes.position,ids=geometry.index.array,charts=[];
  const point=new T.Vector3(),delta=new T.Vector3(),origin=new T.Vector3(),u=new T.Vector3(),normal=new T.Vector3(),v=new T.Vector3();
  for(let at=0;at<ids.length;){
    const start=ids[at];let end=start,weight=-1;
    const a=point.fromBufferAttribute(position,ids[at]).clone();
    const b=point.fromBufferAttribute(position,ids[at+1]).clone();
    const c=point.fromBufferAttribute(position,ids[at+2]).clone();
    normal.crossVectors(b.sub(a),c.sub(a)).normalize();
    do{end=Math.max(end,ids[at+1],ids[at+2]);at+=3;}while(at<ids.length&&ids[at]===start);
    for(let i=start;i<=end;i++){
      const j=i===end?start:i+1;
      delta.fromBufferAttribute(position,j).sub(point.fromBufferAttribute(position,i));
      const length=Math.round(delta.lengthSq()*1e9);
      if(length>weight){u.copy(delta).normalize();weight=length;}
    }
    v.crossVectors(normal,u).normalize();origin.fromBufferAttribute(position,start);
    const coords=[];let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
    for(let i=start;i<=end;i++){
      point.fromBufferAttribute(position,i).sub(origin);
      const x=Math.round(point.dot(u)*1e5)*.00001,y=Math.round(point.dot(v)*1e5)*.00001;
      coords.push([x,y]);left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y);
    }
    charts.push({start,coords,left,bottom,w:Math.max(.00001,right-left),h:Math.max(.00001,top-bottom)});
  }
  const pad=2,ordered=charts.slice();
  function pack(density){
    for(const c of charts){c.width=Math.ceil(c.w*density)+2*pad+1;c.height=Math.ceil(c.h*density)+2*pad+1;}
    ordered.sort((a,b)=>b.height-a.height||b.width-a.width||a.start-b.start);
    let x=0,y=0,row=0;
    for(const c of ordered){
      if(c.width>dimension)return false;
      if(x+c.width>dimension){y+=row;x=0;row=0;}
      if(y+c.height>dimension)return false;
      c.x=x;c.y=y;x+=c.width;row=Math.max(row,c.height);
    }
    return true;
  }
  let low=1,high=1024;
  while(low<high){const mid=Math.ceil((low+high)/2);if(pack(mid))low=mid;else high=mid-1;}
  pack(low);
  const uv=new Float32Array(position.count*2);
  for(const c of charts)for(const [j,[x,y]] of c.coords.entries()){
    uv[(c.start+j)*2]=(c.x+pad+.5+(x-c.left)*low)/dimension;
    uv[(c.start+j)*2+1]=1-(c.y+pad+.5+(y-c.bottom)*low)/dimension;
  }
  return new T.BufferAttribute(uv,2);
}

