import {ratio} from './sounder.mjs';

// The granite shelving outside the working dock runs below the tide on all
// four sides. Physics and rendering read the same triangulated height field.
const west=-560,north=-564,cell=8,nx=140,nz=53,stride=nx+1;
const size=stride*(nz+1),south=north+nz*cell,east=west+nx*cell;
const sat=x=>Math.min(1,Math.max(0,x));
const ease=x=>{const q=sat(x);return q*q*(3-2*q);};
function hash(i,j){
  let n=Math.imul(i,15823)^Math.imul(j,99487);
  n=Math.imul(n^(n>>>16),0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function relief(x,z){
  const i=Math.floor(x),j=Math.floor(z),a=ease(x-i),b=ease(z-j);
  return (1-b)*((1-a)*hash(i,j)+a*hash(i+1,j))+b*((1-a)*hash(i,j+1)+a*hash(i+1,j+1));
}

// The same field for the headset: whole near the quay, every other line of it farther out. The row between the two
// keeps the middle point of each long edge, so it closes.
export function lightIndex(){
  const seam=40,out=[];
  for(let j=0;j<seam;j+=2)for(let i=0;i<nx;i+=2){
    const a=i+j*stride,b=a+2,c=a+2*stride,m=c+1,d=c+2;
    if(j+2<seam)out.push(a,c,b,b,c,d);else out.push(a,c,m,a,m,b,b,m,d);
  }
  for(let j=seam;j<nz;j++)for(let i=0;i<nx;i++){const k=i+j*stride;out.push(k,k+stride,k+1,k+1,k+stride,k+stride+1);}
  return new Uint16Array(out);
}

export function makeShelf(){
  const points=new Float32Array(3*size),slope=new Float32Array(3*size);
  const base=new Float32Array(size),rubble=new Float32Array(size),mask=new Float32Array(size);
  const influence=new Float32Array(size),scar=new Float32Array(size),fresh=new Float32Array(size);
  const index=new Uint16Array(nx*nz*6);
  let h=0;
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const x=west+i*cell,z=north+j*cell,k=i+j*stride;
    const inlet=relief(x*.013,z*.004)*51+relief(x*.045,z*.025)*13;
    const edge=ease(Math.min(x-west,east-x,(z-north)*.85,south-z-inlet)/54);
    const strata=relief(x*.014,z*.034+x*.004);
    const split=relief(x*.065,z*.082);
    const rim=relief(x*.007,z*.009);
    mask[k]=edge;
    rubble[k]=.55+split*.6+hash(i,j)*.31;
    base[k]=-6+edge*(2+strata*8+split*4+rim*10);
    points[3*k]=x;points[3*k+1]=base[k];points[3*k+2]=z;
    if(i<nx&&j<nz){
      index[h++]=k;index[h++]=k+stride;index[h++]=k+1;
      index[h++]=k+1;index[h++]=k+stride;index[h++]=k+stride+1;
    }
  }

  // The diagonal is identical to the mesh index. In particular, the height
  // under a falling fragment must not be a bilinear average across a fold.
  function height(x,z){
    if(x<=west||x>=east||z<=north||z>=south)return -6;
    const u=(x-west)/cell,v=(z-north)/cell,i=Math.floor(u),j=Math.floor(v);
    const s=u-i,t=v-j,k=3*(i+j*stride)+1;
    const b=points[k+3],c=points[k+3*stride];
    return s+t<=1?points[k]*(1-s-t)+b*s+c*t:points[k+3*stride+3]*(s+t-1)+b*(1-t)+c*(1-s);
  }
  // Check every crossed grid line and diagonal. The gap is linear within each
  // triangle, so even a very long frame cannot skip a ridge.
  function entry(a,b){
    if(Math.min(a.z,b.z)>=south||Math.max(a.z,b.z)<=north||
      Math.min(a.y,b.y)>52||Math.min(a.x,b.x)>east||Math.max(a.x,b.x)<west)return Infinity;
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
    const crossing=(x,d)=>{
      if(Math.abs(d)<1e-9)return Infinity;
      const g=x/cell;
      return ((d>0?Math.floor(g+1e-8)+1:Math.ceil(g-1e-8)-1)-g)*cell/d;
    };
    let t=0,dist=a.y-height(a.x,a.z);
    if(dist<=0)return 0;
    while(t<1){
      const x=a.x-west+dx*t,z=a.z-north+dz*t;
      const next=Math.min(1,t+Math.min(crossing(x,dx),crossing(z,dz),crossing(x+z,dx+dz)));
      const gap=a.y+dy*next-height(a.x+dx*next,a.z+dz*next);
      if(gap<=0)return t+(next-t)*dist/(dist-gap);
      if(next<=t)break;
      t=next;dist=gap;
    }
    return Infinity;
  }

  let revision=0,previous=-1,impact=null;
  const nose={x:0,y:0,z:0};
  function cross(p,t,dt){
    const reach=(p.s1-p.s0)*.5*ratio;
    const x=p.c.x*ratio+p.f.x*reach,y=p.c.y*ratio+p.f.y*reach,z=p.c.z*ratio+p.f.z*reach;
    const h=7;
    if(!dt){impact=null;}
    else if((nose.y<h)!==(y<h)&&z>north-32&&Math.abs(x)<east&&Math.abs(y-nose.y)>dt*24){
      const u=(h-nose.y)/(y-nose.y);
      impact={x:nose.x+(x-nose.x)*u,y:h,z:nose.z+(z-nose.z)*u,at:t-(1-u)*dt,
        rise:y>nose.y,dx:p.f.x,dz:p.f.z};
    }
    nose.x=x;nose.y=y;nose.z=z;
  }
  // Only the chase camera samples this displacement. Stereo receives chassis
  // and controller vibration, never an offset of the tracked head.
  function shake(camera,t){
    if(!impact)return;
    const age=t-impact.at;
    if(age<0||age>1.55)return;
    const power=(impact.rise?1:.86)*(Math.exp(-age*4.5)+.26*Math.exp(-((age-.32)**2)/.009)+.11*(1-age/1.55));
    camera.x+=power*(Math.sin(age*73)*.28+Math.sin(age*117)*.13);
    camera.y+=power*(Math.cos(age*51)*.49+Math.cos(age*95)*.19);
    camera.z+=power*Math.sin(age*34)*.52;
  }
  function update(spine,time,force=false){
    if(!force&&time>=previous&&time-previous<1/36-.00001)return;
    const dt=previous<0||time<previous?0:Math.min(.1,time-previous);
    if(time<previous||time>previous+1)scar.fill(0);
    if(spine[0])cross(spine[0],time,previous<0||time-previous>.35?0:time-previous);
    previous=time;influence.fill(0);
    // Stamp a continuous furrow along each moving link, including the nose.
    for(let f=0;f<spine.length;f++){
      const p=spine[f];if(p.film)continue;
      const q=spine[f+1]&&!spine[f+1].film?spine[f+1]:p;
      const nose=f===0?(p.s1-p.s0)*.46:0;
      const ax=(p.c.x+p.f.x*nose)*ratio,ay=(p.c.y+p.f.y*nose)*ratio,az=(p.c.z+p.f.z*nose)*ratio;
      const bx=q.c.x*ratio,by=q.c.y*ratio,bz=q.c.z*ratio,r=p.r*ratio,range=r*1.5;
      if(Math.min(ay,by)>range||Math.max(ay,by)<-range||Math.max(az,bz)<north-range)continue;
      const dx=bx-ax,dy=by-ay,dz=bz-az,inv=1/Math.max(1,dx*dx+dy*dy+dz*dz);
      const left=Math.max(0,Math.floor((Math.min(ax,bx)-west-range)/cell));
      const right=Math.min(nx,Math.ceil((Math.max(ax,bx)-west+range)/cell));
      const lo=Math.max(0,Math.floor((Math.min(az,bz)-north-range)/cell));
      const hi=Math.min(nz,Math.ceil((Math.max(az,bz)-north+range)/cell));
      for(let j=lo;j<=hi;j++)for(let i=left;i<=right;i++){
        const k=i+j*stride,x=west+i*cell-ax,y=base[k]-ay,z=north+j*cell-az;
        const u=sat((x*dx+y*dy+z*dz)*inv);
        const rx=x-u*dx,ry=y-u*dy,rz=z-u*dz;
        const d2=(rx*rx+ry*ry+rz*rz)/(r*r);
        if(d2<2.25)influence[k]=Math.max(influence[k],1.5-Math.sqrt(d2));
      }
    }
    const decay=Math.exp(-dt*.047);
    for(let k=0;k<size;k++){
      const d=influence[k],cut=ease((d-.39)*5),face=ease((d-.06)*3.3)*(1-cut);
      scar[k]=Math.max(scar[k]*decay,cut);
      points[k*3+1]=base[k]+mask[k]*(face*rubble[k]*19-21*scar[k]-16*cut);
      fresh[k]=Math.max(scar[k]*.56,face);
    }
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
      const k=3*(j*stride+i);
      slope[k]=i&&i<nx?points[k-2]-points[k+4]:0;
      slope[k+1]=2*cell;
      slope[k+2]=j&&j<nz?points[k+1-3*stride]-points[k+1+3*stride]:0;
    }
    revision++;
  }
  return {points,slope,index,fresh,height,entry,update,shake,get impact(){return impact;},get revision(){return revision;}};
}

