// What stands across the water in the late chapters.
// A plot is composed in its own axes (u along the water front, v away from it, y up) and set down on any
// shore, so a yard keeps its layout whichever way it faces. All of it lies outside the flight limits:
// nothing here is surveyed for contact, and nothing carries a bevel. One unit is three metres.
import * as T from 'three';
const {PI,sin,cos,sqrt,max,min,round,abs,hypot}=Math,TAU=2*PI;
const red=0xff4a2a,soot=0x0a0d10,radome=0xb4bcbd;
// Finishes of quay-skin.mjs: a ship's welded side, and brickwork.
const PLATE=.75,BRICK=.35;
const ink=new T.Color(),A=new T.Vector3(),B=new T.Vector3(),N=new T.Vector3();

export class Plot{
  // dir: the way the land lies from here. 0 +x, 1 +z, 2 -x, 3 -z.
  constructor(b,l,low,rng,tone,plumes,x,z,dir,flip=1){
    Object.assign(this,{b,l,low,rng,tone,plumes,x,z});
    [this.ox,this.oz]=[[1,0],[0,1],[-1,0],[0,-1]][dir];
    this.ax=abs(this.oz)*flip;this.az=abs(this.ox)*flip;
    this.hand=this.ax*this.oz-this.az*this.ox;
  }
  at(u,v){return [this.x+this.ax*u+this.ox*v,this.z+this.az*u+this.oz*v];}
  // taper closes the head of the box along u, along v when `across` is set, or on all four sides ('hip'). lean pushes it sideways along u.
  box(u,y,v,du,h,dv,tint,mode=0,taper=1,across=false,lean=0){
    if(taper===1&&!lean){const [x,z]=this.at(u,v),wide=this.ox===0;return this.b.box(x,y,z,wide?du:dv,h,wide?dv:du,tint,mode);}
    const ku=across===true?1:taper,kv=across?taper:1,q=(e,g,t)=>[u+e*du/2*(t?ku:1)+(t?lean:0),y+(t?h:-h)/2,v+g*dv/2*(t?kv:1)];
    const wall=(a,b,c,d)=>flat(this,[q(a,b,0),q(c,d,0),q(c,d,1),q(a,b,1)],tint,mode);
    wall(1,-1,-1,-1);wall(-1,1,1,1);wall(1,1,1,-1);wall(-1,-1,-1,1);
    if(taper>.12)flat(this,[q(-1,1,1),q(1,1,1),q(1,-1,1),q(-1,-1,1)],tint,mode);
    if(y-h/2>7)flat(this,[q(-1,-1,0),q(1,-1,0),q(1,1,0),q(-1,1,0)],tint,mode);
  }
  tube(u,y,v,r,h,tint,seg=12,mode=0,end=r,cap=true){const [x,z]=this.at(u,v);this.b.tube(x,y,z,r,h,tint,seg,mode,end,cap);}
  turned(u,v,profile,tint,seg=20,mode=0){const [x,z]=this.at(u,v);this.b.turned(x,z,profile,tint,seg,mode);}
  line(u0,y0,v0,u1,y1,v1,w,sag,tint,steps=8){
    const [a,c]=this.at(u0,v0),[d,e]=this.at(u1,v1);this.b.line(a,y0,c,d,y1,e,w,sag,tint,this.low?max(2,round(steps*.5)):steps);
  }
  // A member without end plates. Eight triangles, and at this distance nobody misses them.
  strut(u0,y0,v0,u1,y1,v1,w,tint,mode=0,d=w){
    const [ax,az]=this.at(u0,v0),[bx,bz]=this.at(u1,v1);
    A.set(bx-ax,y1-y0,bz-az);const L=A.length();if(L<1e-4)return;
    N.copy(A).divideScalar(L);
    B.set(...(abs(N.y)>.93?[1,0,0]:[0,1,0])).cross(N).normalize();
    const px=B.x*w,py=B.y*w,pz=B.z*w;B.cross(N).normalize();
    const sx=B.x*d,sy=B.y*d,sz=B.z*d,x=(ax+bx)/2,y=(y0+y1)/2,z=(az+bz)/2;
    if(mode>=0&&mode<=1&&max(w,d)<min(.45,L/9)){this.b.wire(x,y,z,px,py,pz,sx,sy,sz,A.x,A.y,A.z,tint,mode);return;}
    for(const m of [1,-1]){
      this.b.face(x+sx*m/2,y+sy*m/2,z+sz*m/2,px*m,py*m,pz*m,A.x,A.y,A.z,tint,mode);
      this.b.face(x-px*m/2,y-py*m/2,z-pz*m/2,sx*m,sy*m,sz*m,A.x,A.y,A.z,tint,mode);
    }
  }
  // What tells the size of a big thing: a rail as high as a man's chest, a ladder in its cage, a door with its coaming. Desktop only.
  rail(u0,v0,u1,v1,y,tint,gap=2){
    if(this.low)return;const n=max(1,round(hypot(u1-u0,v1-v0)/gap));
    for(const h of [.24,.44])this.strut(u0,y+h,v0,u1,y+h,v1,.05,tint);
    for(let i=0;i<=n;i++){const u=u0+(u1-u0)*i/n,v=v0+(v1-v0)*i/n;this.strut(u,y,v,u,y+.45,v,.06,tint);}
  }
  ladder(u,v,y0,y1,out,tint){
    if(this.low)return;const n=round((y1-y0)/.42);
    for(const e of [-.17,.17])this.strut(u+e,y0,v+out*.12,u+e,y1,v+out*.12,.06,tint);
    for(let i=1;i<n;i++)this.strut(u-.17,y0+i*.42,v+out*.12,u+.17,y0+i*.42,v+out*.12,.045,tint);
  }
  door(u,y,v,out,tint,lamp=0){
    if(this.low)return;
    this.box(u,y+.36,v+out*.05,.42,.78,.12,tint);this.box(u,y+.36,v+out*.10,.30,.64,.10,soot);
    if(lamp)this.bulb(u,y+.92,v+out*.12,.26,.08,.14,lamp,3);
  }
  // A curved sheet through rows of [u,y,v], lit as the curve it stands for. side: which face is the front. opal: glows evenly.
  skin(rows,tint,side=1,{ring=false,mode=0,opal=false}={}){
    const {b}=this,m=rows.length,n=rows[0].length,s=side*this.hand,first=b.vertices.length/3;
    const P=rows.map(r=>r.map(([u,y,v])=>{const [x,z]=this.at(u,v);return [x,y,z];}));
    ink.set(tint);
    const wide=rows.map((r,i)=>{let t=0;return r.map((q,j)=>t+=j?hypot(...q.map((c,k)=>c-r[j-1][k])):0);});
    const tall=rows[0].map((_,j)=>{let t=0;return rows.map((r,i)=>t+=i?hypot(...r[j].map((c,k)=>c-rows[i-1][j][k])):0);});
    const W=max(.1,...wide.map(r=>r[n-1])),H=max(.1,...tall.map(r=>r[m-1]));
    for(let i=0;i<m;i++)for(let j=0;j<n;j++){
      const p=P[i][j],l=ring&&j===0?P[i][n-2]:P[i][max(0,j-1)],r=ring&&j===n-1?P[i][1]:P[i][min(n-1,j+1)],d=P[max(0,i-1)][j],u=P[min(m-1,i+1)][j];
      A.set(r[0]-l[0],r[1]-l[1],r[2]-l[2]);B.set(u[0]-d[0],u[1]-d[1],u[2]-d[2]);
      // Where a row closes to a point, the row beside it still knows which way round goes.
      if(A.lengthSq()<1e-8){const q=P[i?i-1:1];A.fromArray(q[min(n-1,j+1)]).sub(N.fromArray(q[max(0,j-1)]));}
      N.crossVectors(A,B).multiplyScalar(s);
      if(N.lengthSq()<1e-9)N.set(0,1,0);else N.normalize();
      b.vertices.push(...p);b.normals.push(N.x,N.y,N.z);
      b.tex.push(wide[i][j]/max(.01,wide[i][n-1])*W,tall[j][i]/max(.01,tall[j][m-1])*H,opal?-W:W,H);b.paint.push(ink.r,ink.g,ink.b,mode);
      if(i<m-1&&j<n-1){
        const k=first+i*n+j;
        if(s>0)b.index.push(k,k+1,k+n+1,k,k+n+1,k+n);else b.index.push(k,k+n+1,k+1,k,k+n,k+n+1);
      }
    }
  }
  // A round pipe through the corners of a path. Every corner is an elbow, or a clean mitre far away, and one frame is
  // carried along the whole run, so that no bend wrings or pinches it.
  pipe(path,r,tint,seg=this.low?5:10){
    const V=q=>new T.Vector3(...q),way=[];
    path.forEach((q,i)=>{
      const at=V(q),back=i?V(path[i-1]).sub(at):null,on=i<path.length-1?V(path[i+1]).sub(at):null;
      if(!back||!on||this.low){way.push(at);return;}
      const l0=back.length(),l1=on.length();back.divideScalar(l0);on.divideScalar(l1);
      const turn=Math.acos(max(-1,min(1,-back.dot(on))));
      // The bend takes up to two and a half radii of each side, never more than its half.
      const cut=min(r*2.5*Math.tan(turn/2),l0*.46,l1*.46);
      if(turn<.12||cut<r*.2){way.push(at);return;}
      const p0=at.clone().addScaledVector(back,cut),p1=at.clone().addScaledVector(on,cut),n=turn>.9?4:2;
      for(let k=0;k<=n;k++){const t=k/n;way.push(p0.clone().multiplyScalar((1-t)*(1-t)).addScaledVector(at,2*t*(1-t)).addScaledVector(p1,t*t));}
    });
    const dir=way.slice(1).map((q,i)=>q.clone().sub(way[i]).normalize()),turn=new T.Quaternion(),up=new T.Vector3(),n=new T.Vector3(),plane=new T.Vector3();
    n.set(...(abs(dir[0].y)>.8?[1,0,0]:[0,1,0])).cross(dir[0]).normalize();
    const rows=way.map((q,i)=>{
      const d=dir[max(0,i-1)],e=dir[min(dir.length-1,i)];
      if(i>1)n.applyQuaternion(turn.setFromUnitVectors(dir[i-2],d));
      up.crossVectors(d,n);plane.addVectors(d,e).normalize();
      return Array.from({length:seg+1},(_,j)=>{
        const t=j*TAU/seg,k=r*cos(t),m=r*sin(t),x=n.x*k+up.x*m,y=n.y*k+up.y*m,z=n.z*k+up.z*m;
        // Slid along the run until it meets the plane that halves the bend.
        const slide=(x*plane.x+y*plane.y+z*plane.z)/max(.2,d.dot(plane));
        return [q.x+x-d.x*slide,q.y+y-d.y*slide,q.z+z-d.z*slide];
      });
    });
    this.skin(rows,tint,1,{ring:true});
  }
  ball(u,y,v,r,tint,from=-1,mode=0){
    const rows=this.low?6:11,seg=this.low?10:22,a0=from*PI/2;
    this.turned(u,v,Array.from({length:rows+1},(_,i)=>{const a=a0+(PI/2-a0)*i/rows;return [i===rows?0:max(0,r*cos(a)),y+r*sin(a)];}),tint,seg,mode);
  }
  // Square lattice mast: four chords, one diagonal to a bay, a frame at each joint.
  mast(u,v,w0,w1,y0,y1,bays,tint,size=.36,paint=null){
    const low=this.low;if(low)bays=max(2,round(bays*.45));
    const half=t=>(w0+(w1-w0)*t)/2,y=t=>y0+(y1-y0)*t,cut=paint?bays:1;
    for(let i=0;i<cut;i++)for(const [p,q] of [[1,1],[1,-1],[-1,-1],[-1,1]]){
      const a=i/cut,c=(i+1)/cut;
      this.strut(u+p*half(a),y(a),v+q*half(a),u+p*half(c),y(c),v+q*half(c),size*1.5,paint&&i%2?paint:tint);
    }
    for(let i=0;i<bays;i++){
      const a=i/bays,c=(i+1)/bays,h=half(a),k=half(c),s=i%2?1:-1,col=paint&&i%2?paint:tint;
      for(const e of [-1,1]){
        this.strut(u+s*h,y(a),v+e*h,u-s*k,y(c),v+e*k,size,col);
        this.strut(u+e*h,y(a),v-s*h,u+e*k,y(c),v+s*k,size,col);
        if(low)continue;
        this.strut(u-k,y(c),v+e*k,u+k,y(c),v+e*k,size*.85,col);
        this.strut(u+e*k,y(c),v-k,u+e*k,y(c),v+k,size*.85,col);
      }
    }
  }
  lamp(u,y,v,w=3,h=w*.6,tint=this.tone.lit,signal=false){const [x,z]=this.at(u,v);this.l.add(x,y,z,tint,w,h,signal);}
  beacon(u,y,v,size=.62,glow=4.2){this.box(u,y,v,size,size*1.25,size,red,6);this.lamp(u,y+.1,v-.2,glow,glow,red,true);}
  bulb(u,y,v,du,h,dv,tint=this.tone.lit,power=3){this.box(u,y,v,du,h,dv,tint,power);}
  steam(u,y,v,r,weight=1,dark=0,rise=1){const [x,z]=this.at(u,v);this.plumes.push({x,y,z,r,weight,dark,rise});}
  // The made ground: a concrete slab with a steel nosing, rubber on its face and lamps along the edge.
  pier(len,depth,top=1.3,u=0,v=0){
    const {steel,pad,lit}=this.tone;
    this.box(u,top-3.6,v+depth/2,len,7.2,depth,pad);
    this.box(u,top-.24,v-.36,len+.7,.92,.74,steel);
    this.box(u,-1.86,v-.1,len+.24,1.3,.42,soot);
    const n=max(2,round(len/(this.low?30:14)));
    for(let i=0;i<=n;i++){
      const x=u+(i/n-.5)*(len-4);
      if(!this.low&&i<n)this.box(x+(len-4)/n/2,top-2.1,v-.8,1.5,3.3,1,soot);
      this.box(x,top+.42,v+.7,.5,.85,.5,lit,3.2);
      if(i%2===0)this.lamp(x,top+.7,v+.4,3.2,1.7);
    }
  }
  chimney(u,v,h,r,{top=r*.64,tint=this.tone.wall,hot=this.tone.trim,bands=3,y=0,smoke=1,dark=.55}={}){
    const seg=this.low?8:18,at=t=>r+(top-r)*t,{steel}=this.tone;
    this.tube(u,y+h/2,v,r,h,tint,seg,0,top);
    for(let i=0;i<bands;i++){const t=.965-i*.115,d=.055;this.tube(u,y+h*(t-d/2),v,at(t-d)+.08,h*d,hot,seg,0,at(t)+.08,false);}
    this.tube(u,y+h+.1,v,top-.42,.3,soot,seg);
    for(const t of this.low?[.62]:[.30,.62,.905]){
      this.tube(u,y+h*t,v,at(t)+1.3,.36,steel,seg);
      if(!this.low)for(let k=0;k<8;k++){const a=k*TAU/8,q=at(t)+1.2;this.strut(u+q*sin(a),y+h*t,v+q*cos(a),u+q*sin(a),y+h*t+1.2,v+q*cos(a),.16,steel);}
    }
    this.box(u,y+h*.45,v-at(.45)-.35,.7,h*.88,.5,steel);
    for(const e of [-1,1])this.beacon(u+e*(top+.5),y+h*.92+1,v,.66,4.6);
    if(smoke)this.steam(u,y+h,v,top*1.1,smoke,dark,1.25);
  }
}

// --- The works ----------------------------------------------------------------------------------------------------

export const works={
  // Hyperbolic cooling towers on their ring of raking legs.
  coolers(p,{n=2,h=58,r=20,gap=47,k=[1,.9,.96]}={}){
    const {wall,steel,dark,trim,pad}=p.tone,seg=p.low?18:40,rows=p.low?7:14;
    p.pier(n*gap+16,70);
    for(let i=0;i<n;i++){
      const s=k[i%k.length],u=(i-(n-1)/2)*gap,v=33+(i%2)*7,H=h*s,R=r*s,foot=5.6*s,neck=H*.77,c=(neck-foot)/1.33;
      const rad=y=>R*.6*sqrt(1+((y-neck)/c)**2),ring=(from,to,m,fat=0)=>Array.from({length:m+1},(_,j)=>{const y=from+(to-from)*j/m;return [rad(y)+fat,y];});
      p.turned(u,v,ring(foot,H,rows),wall,seg);
      p.turned(u,v,ring(H*.865,H*.925,2,.14),trim,seg);
      p.tube(u,H-.3,v,rad(H)+.6,1.2,steel,seg);
      p.tube(u,H+.36,v,rad(H)-.7,.16,soot,seg);
      p.tube(u,foot+.3,v,rad(foot)+.55,1,steel,seg,0,rad(foot)+.5,false);
      const legs=p.low?12:28;
      for(let j=0;j<legs;j++){
        const a=j*TAU/legs,q=(j+.5)*TAU/legs,z=(j+1)*TAU/legs,f=R*1.09,t=rad(foot);
        p.strut(u+f*sin(q),1,v+f*cos(q),u+t*sin(a),foot,v+t*cos(a),.95,pad);
        p.strut(u+f*sin(q),1,v+f*cos(q),u+t*sin(z),foot,v+t*cos(z),.95,pad);
      }
      p.tube(u,2,v,R*.94,2.4,dark,seg);p.tube(u,1.7,v,R*1.16,1.5,pad,seg);
      const face=y=>v-rad(y)-.35;
      for(let j=0;j<4;j++){const a=foot+(H-foot)*j/4,d=foot+(H-foot)*(j+1)/4;p.strut(u+3,a,face(a)+.4,u+3,d,face(d)+.4,.62,steel);}
      for(let j=0;j<3;j++){const a=j*TAU/3+.5;p.beacon(u+rad(H)*sin(a),H+1,v+rad(H)*cos(a),.7,5);}
      p.steam(u,H-2,v,rad(H)*.86,1.5,0,.8);
    }
    // Pump house between the basins, with the two mains that feed them.
    p.box(0,6.6,9.5,24,11,9,steel,-4);p.box(0,12.5,9.5,25,.8,10,dark);
    for(const e of p.low?[-1]:[-1,0,1])p.tube(e*7,14,9.5,1.9,2.4,dark,p.low?7:12);
    for(const e of [-1,1]){p.pipe([[e*11,4.2,9.5],[e*(gap*.5-8),4.2,9.5],[e*(gap*.5-3),4.2,13]],1.3,trim);}
  },
  // Turbine hall, bunker bay and the stacks behind it.
  power(p,{stacks=3,h=104}={}){
    const {wall,steel,dark,trim,cap,lit}=p.tone;
    p.pier(98,74);
    p.box(0,14,24,84,26,26,wall);
    p.box(0,18,24,84.3,13,26.3,wall,-4);
    for(let i=0;i<=(p.low?6:12);i++)p.box((i/(p.low?6:12)-.5)*83,14,10.7,1.5,26.6,1.2,steel);
    p.box(0,27.6,24,86,1.1,28,cap);p.box(0,30,24,74,4.2,8,dark);p.box(0,30.2,19.86,72,1.7,.24,lit,2.1);
    p.box(4,25,44,66,48,13,steel);p.box(4,49.6,44,67.5,1.1,14.4,cap);
    p.box(4,41,37.2,63,7,.5,steel,-4);
    // Precipitators and their hoppers, then the ducts to the stacks.
    for(let i=0;i<stacks;i++){
      const u=(i-(stacks-1)/2)*27+3;
      p.box(u,15,57.5,16,16,11,dark);p.box(u,24,57.5,17,1,12,cap);
      if(!p.low)for(const e of [-1,1])p.box(u+e*4,5.2,57.5,6,5,8,steel,0,.45);
      p.box(u,27,63,6,5.4,14,steel);
      p.chimney(u,68,h*(1-.09*((i*2)%3)),max(4.3,h*.048),{dark:.7});
    }
    // Coal comes up the inclined gallery.
    const foot=[-62,5,34],head=[-26,46,44];
    p.strut(...foot,...head,3.6,steel,0,3.4);
    for(const t of p.low?[.45]:[.22,.48,.74]){
      const u=foot[0]+(head[0]-foot[0])*t,y=foot[1]+(head[1]-foot[1])*t,v=foot[2]+(head[2]-foot[2])*t;
      for(const e of [-1,1])p.strut(u+e*3.4,0,v,u,y-1.6,v,.8,trim);
    }
    p.box(-62,4.4,34,11,8,12,dark);
  },
  // Horton spheres on their legs, and a row of flat tanks behind the bund.
  spheres(p,{n=4,r=9.4,flat=3}={}){
    const {wall,steel,dark,trim,cap,pad}=p.tone,gap=r*2.45;
    p.pier(n*gap+10,64);
    for(let i=0;i<n;i++){
      const u=(i-(n-1)/2)*gap,v=16+(i%2)*2,y=r+6.4;
      p.ball(u,y,v,r,cap,-1,PLATE);
      p.tube(u,y,v,r+.24,1.2,trim,p.low?10:22,0,r+.24,false);
      const m=p.low?6:11;
      for(let j=0;j<m;j++){const a=j*TAU/m;p.strut(u+r*.96*sin(a),0,v+r*.96*cos(a),u+r*.96*sin(a),y,v+r*.96*cos(a),.8,steel);
        if(!p.low){const q=(j+1)*TAU/m;p.strut(u+r*.96*sin(a),1.6,v+r*.96*cos(a),u+r*.96*sin(q),y-1.6,v+r*.96*cos(q),.24,dark);}}
      p.tube(u,y+r+.3,v,2,.5,steel,8);p.tube(u,y+r+1.3,v,.3,2,trim,5);
      p.pipe([[u,1.6,v],[u,1.6,3.4]],.62,trim);
      // The stair runs up round the shell.
      const st=p.low?4:9,arc=j=>{const t=j/st,b=-1.35+2.6*t,a=PI+1.5*(1-t);return [u+(r+.7)*cos(b)*sin(a),y+(r+.5)*sin(b),v+(r+.7)*cos(b)*cos(a)];};
      for(let j=0;j<st;j++)p.strut(...arc(j),...arc(j+1),.55,steel);
      p.beacon(u,y+r+2.6,v,.6,3.4);
    }
    for(const y of [1.7,3.1])p.pipe([[-n*gap/2,y,3.4],[n*gap/2,y,3.4]],y>2?.42:.7,y>2?cap:trim);
    for(let i=0;i<flat;i++){
      const u=(i-(flat-1)/2)*29,R=12.4,h=14+(i%2)*3.4,seg=p.low?14:32;
      p.tube(u,h/2+1,48,R,h,i%2?wall:cap,seg);
      p.turned(u,48,[[R+.2,h+1],[R*.55,h+2.5],[0,h+3.1]],steel,seg);
      p.tube(u,h+.6,48,R+.7,.4,steel,seg,0,R+.7,false);
      p.box(u-4,h*.5+1,48-R-.4,1.1,h,.8,steel);
      p.tube(u,h*.8,48,R+.1,1.5,trim,seg,0,R+.1,false);
    }
    p.box(0,1.9,33,n*gap,1.3,1,pad);
  },
  // Columns, pipe bridges, a furnace and the flare.
  refinery(p,{n=8,h=52}={}){
    const {wall,steel,dark,trim,cap,lit}=p.tone;
    p.pier(104,66);
    const col=(u,v,r,H,tint)=>{
      const seg=p.low?8:18;
      p.tube(u,1.8,v,r+.7,3.6,dark,seg,0,r+.2);p.tube(u,H/2+2,v,r,H-4,tint,seg,PLATE);
      p.ball(u,H,v,r,tint,0,PLATE);
      const m=p.low?2:max(2,round(H/11));
      for(let i=1;i<=m;i++){
        const y=H*i/(m+.4);
        p.tube(u,y,v,r+1.5,.34,steel,seg);
        if(!p.low){p.tube(u,y+1.15,v,r+1.5,.16,steel,seg,0,r+1.5,false);p.bulb(u+r+1.2,y+1.7,v-.8,.36,.5,.36);}
        if(i%2)p.lamp(u+r*.6,y+1.7,v-r-1.3,2.6,2);
      }
      p.box(u-r-.5,H*.48,v-.4,.62,H*.92,.62,steel);
      p.pipe([[u,H+r*.7,v],[u,H+r+1.6,v],[u+r+2.1,H+r+1.6,v],[u+r+2.1,6,v]],.55,cap);
    };
    for(let i=0;i<n;i++){
      const t=i/(n-1),H=h*(.52+.48*abs(sin(i*2.13+.7)));
      col((t-.5)*82,i%2?33:42,1.9+1.5*abs(cos(i*1.7)),H,i%3===1?cap:i%3?wall:steel);
    }
    // Two pipe bridges on portal frames.
    for(const [v,y] of [[12,8],[24,12.5]]){
      const m=p.low?4:9;
      for(let i=0;i<=m;i++){
        const u=(i/m-.5)*96;
        for(const e of [-1,1])p.strut(u,0,v+e*3,u,y+3.6,v+e*3,.8,trim);
        p.strut(u,y,v-3.6,u,y,v+3.6,.7,trim);p.strut(u,y+3.4,v-3.6,u,y+3.4,v+3.6,.7,trim);
        if(i%3===1)p.lamp(u,y+4.4,v-3.4,3,2);
      }
      for(let k=0;k<(p.low?3:6);k++){const c=v-2.5+k*(p.low?2.4:1);p.pipe([[-49,y+(k%2?.8:4.2),c],[49,y+(k%2?.8:4.2),c]],.36+.16*(k%3),k%3===0?cap:k%3===1?steel:dark,p.low?4:7);}
    }
    p.box(-38,9,55,18,17,14,steel);p.box(-38,18.2,55,19,1.2,15,dark);p.box(-38,6,47.8,14,1.6,.3,0xff9a4c,2.4);
    p.chimney(-38,56,34,2.6,{y:17,bands:2,dark:.35});
    // The flare burns day and night.
    p.mast(47,52,7,2,0,58,9,steel,.42);p.tube(47,61,52,.8,7,dark,7);
    p.turned(47,52,[[.5,64],[1.5,66.2],[1,69],[0,73]],0xffa23c,p.low?5:9,7);
    p.lamp(47,68,51,17,20,0xff8a3a);p.lamp(47,67,50.6,7,8,0xffd08a);
    p.steam(47,72,52,1.6,.9,.8,1.4);
  },
  // Cement or grain: a rank of silos under one headhouse, and the elevator that fills it.
  silos(p,{n=7,h=38,r=5.8,rows=2}={}){
    const {wall,steel,dark,trim,cap,lit}=p.tone,gap=r*2.03,seg=p.low?9:20,len=n*gap;
    p.pier(len+38,58);
    for(let k=0;k<rows;k++)for(let i=0;i<n;i++)p.tube((i-(n-1)/2)*gap,h/2+1,18+k*gap,r,h,k||i%4<3?wall:cap,seg);
    const mid=18+(rows-1)*gap/2,deep=rows*gap;
    for(const y of p.low?[.86]:[.12,.5,.86])p.box(0,h*y+1,18-r-.05,len,.7,.6,steel);
    p.box(0,h+2,mid,len+2,2,deep+2,steel);
    p.box(0,h+6.6,mid,len-3,7.4,deep*.52,cap,-1.4);p.box(0,h+10.8,mid,len-1.6,1,deep*.6,dark);
    const tower=-len/2-6.4;
    p.box(tower,h*.72+1,mid,10.4,h*1.44,12,wall);p.box(tower,h*1.44+1.8,mid,11.6,1.6,13.2,dark);
    p.box(tower,h*.8,mid-6.1,4,h*.9,.5,steel,-1.2);
    p.box(tower-2,h*1.44+4.8,mid,4,5,5,steel);p.beacon(tower-2,h*1.44+8,mid);
    p.box(tower+8.2,h*1.24,mid,10,3,4,steel);
    // The gallery runs out to the ship loader.
    const out=len/2+10;
    for(const e of [-1,1])p.strut(len/2-3,h+4.5,mid+e*1.7,out,17,-1+e*1.7,.42,steel);
    p.strut(len/2-3,h+5.4,mid,out,18,-1,3.2,trim,0,3.4);
    p.strut(out,0,1,out,20,1,2.6,trim);p.strut(out,18,2,out-17,26,-10,1.3,trim);p.strut(out-17,26,-10,out-17,9,-10,1.2,dark);
    p.box(out,21,1,5.4,4.4,5.4,steel);p.bulb(out,21.2,-1.8,4.4,1.5,.16,lit,2.4);p.lamp(out,21.2,-2.4,5,3);
    for(let i=0;i<n;i+=2){const u=(i-(n-1)/2)*gap;p.bulb(u,4.4,18-r-.7,1,2.1,.2,lit,1.05);p.lamp(u,4.4,18-r-1.1,2.8,3.2);}
  },
  // A guide-framed gasholder, one lift down.
  gasholder(p,{r=23,h=44,fill=.55}={}){
    const {wall,steel,dark,trim,cap}=p.tone,m=p.low?10:20,seg=p.low?18:44,v=r+7;
    p.pier(r*2+26,r*2+14);
    p.tube(0,2.4,v,r+1.2,3,dark,seg);
    const top=h*fill;
    p.tube(0,top*.31+2,v,r-1.1,top*.62,trim,seg,PLATE);p.tube(0,top*.81+2,v,r-2.4,top*.38,wall,seg,PLATE);
    for(const y of [.62,1])p.tube(0,top*y+2,v,r-(y<1?.9:2.2),.7,steel,seg,0,r-(y<1?.9:2.2),false);
    p.turned(0,v,[[r-2.4,top+2.1],[r*.62,top+4],[r*.28,top+5],[0,top+5.3]],cap,seg);
    for(let i=0;i<m;i++){
      const a=i*TAU/m,q=(i+1)*TAU/m,pt=(t,y,k=r+.9)=>[k*sin(t),y,v+k*cos(t)];
      p.strut(...pt(a,0),...pt(a,h),1.05,steel);p.strut(...pt(a,0,r+2.1),...pt(a,h*.96,r+1.1),.4,steel);
      for(const y of p.low?[.52,1]:[.27,.52,.77,1])p.strut(...pt(a,h*y),...pt(q,h*y),.62,steel);
      if(!p.low)for(const [lo,hi] of [[.02,.27],[.52,.77]])p.strut(...pt(i%2?a:q,h*lo),...pt(i%2?q:a,h*hi),.24,steel);
      if(i%(p.low?5:4)===0)p.beacon(...pt(a,h+.8),.6,3.6);
    }
    p.box(-r-6,5,12,9,9,12,wall,-1.4);p.box(-r-6,10.2,12,10,1.2,13,dark,0,.2,true);
    p.pipe([[-r-6,3,7],[-r-6,3,2.6],[r+8,3,2.6]],.9,trim);
  },
  // Old bonded warehouses, gable to the water.
  gables(p,{n=6,h=17}={}){
    const {wall,steel,dark,trim,cap,lit,brick=0x5b3c30,slate=0x2d343b}=p.tone;
    p.pier(n*14.6+14,54);
    for(let i=0;i<n;i++){
      const u=(i-(n-1)/2)*14.6,H=h*(1+.34*abs(sin(i*1.9+1))),w=13.4,d=32+4*(i%3),col=i%3===1?0x6a5747:i%3?brick:0x4c4038;
      p.box(u,H/2+1,6+d/2,w,H,d,col,-4);
      p.box(u,H+4.4,6+d/2,w+1,6.8,d+1.2,slate,0,.05);
      // Gable wall, its hoist beam and the lit loading doors under it.
      p.box(u,H+4,6.2,w*.96,6,.7,col,0,.10);p.strut(u,H+4.6,6.4,u,H+4.6,2.6,.5,steel);p.strut(u,H+4.4,2.9,u,H-3,2.9,.14,dark);
      for(let k=0;k<(p.low?1:3);k++){
        // Two leaves to a door. Where somebody still works, one of them stands open.
        const y=H*(.24+.27*k)+1,open=k===(i%3);
        p.box(u,y,5.86,2.5,2.7,.3,dark);p.box(u,y-1.5,5.7,3.1,.24,.7,steel);
        if(open){p.box(u+.55,y,5.68,.98,2.4,.1,lit,1.3);p.lamp(u+.55,y,5.3,3.2,3.6);}
      }
      p.box(u,1.9,5.6,w,1.4,.8,steel);
      if(!p.low)for(const e of [-1,1]){p.box(u+e*4.6,H+7.2,14+6*i%11,1.7,5,1.7,brick,BRICK);p.box(u+e*4.6,H+9.9,14+6*i%11,2.1,.6,2.1,dark);}
    }
  },
  // The customs quarter: a campanile over a hall with an arcade.
  campanile(p,{h=60}={}){
    const {steel,dark,trim,cap,lit,brick=0x5b3c30,slate=0x2d343b}=p.tone,w=9;
    p.pier(86,50);
    p.box(14,11,20,56,20,22,0x6a5a4c,-4);p.box(14,24.6,20,58,7.6,24,slate,0,.05,true);
    for(let i=0;i<(p.low?5:11);i++){const u=14+(i/(p.low?4:10)-.5)*52;p.box(u,6,8.1,1.5,10,1.4,0x8a7862);p.box(u,11.4,8.1,2.4,1.1,2,0x8a7862);}
    p.box(14,12.6,8,55,1.6,2.2,0x8a7862);p.bulb(14,8.4,8.9,51,2.2,.2,lit,1.1);
    p.box(-26,h*.4+1,18,w,h*.8,w,brick,BRICK);
    // Corner strips, and slits that light the stairs.
    for(const e of [-1,1])p.box(-26+e*(w/2-.55),h*.4+1,18-w/2-.12,1.1,h*.8,.4,0x6d4a3b,BRICK);
    if(!p.low)for(const t of [.10,.27,.44])p.box(-26,h*t+1,18-w/2-.05,.9,3.2,.2,t===.27?lit:dark,t===.27?1.2:0);
    for(let i=1;i<6;i++)p.box(-26,h*.8*i/6+1,18,w+.8,.8,w+.8,0x8a7862);
    p.box(-26,h*.8+2,18,w+2,1.8,w+2,0x8a7862);
    for(const e of [-1,1])for(const g of [-1,1])p.box(-26+e*3.5,h*.8+7,18+g*3.5,1.9,9,1.9,brick,BRICK);
    // The great bell in its open loft, then the spire.
    p.turned(-26,18,[[2.3,h*.8+4.4],[2.1,h*.8+4.8],[1.55,h*.8+6.2],[1.25,h*.8+7.8],[.95,h*.8+8.7],[.2,h*.8+9.1]],0x8d6636,p.low?8:16);
    p.strut(-29,h*.8+9.6,18,-23,h*.8+9.6,18,.8,dark);
    p.box(-26,h*.8+12,18,w+1.8,1.6,w+1.8,0x8a7862);
    p.box(-26,h*.8+20.6,18,w+1,15.6,w+1,slate,0,.02,'hip');p.tube(-26,h*.8+31,18,.24,6,cap,5);
    for(const e of [-1,1])p.bulb(-26+e*1.9,h*.8+9,17.4,.6,.6,.6,lit,3.6);p.lamp(-26,h*.8+9,17.2,6,4.4);
    clock(p,-26,h*.62,18-w/2-.3,3.7,lit,dark);
    p.lamp(-26,h*.62,12.6,8,8);p.steam(30,29,26,1.2,.5,.5);
  },
  // Towers on a podium. skyline: heights of the front rank, one per block.
  city(p,{skyline=[34,52,41,68,57,46,30],gap=15,windows=-1.4,crown=true,slant=0}={}){
    const {wall,steel,dark,cap,trim}=p.tone,n=skyline.length;
    p.pier(n*gap+16,62);
    p.box(0,4.6,30,n*gap+8,7.2,44,dark,-4);p.box(0,8.6,30,n*gap+9,.9,45,cap);
    skyline.forEach((H,i)=>{
      const u=(i-(n-1)/2)*gap,v=i%2?38:19,w=10.4+(i*7%5)*.7,d=11+(i*5%4),col=i%3===0?wall:i%3===1?steel:cap;
      const lift=.34+.32*((i*3)%4)/4,step=p.low?1:1+i%2;
      p.box(u,H*lift/2+8,v,w,H*lift,d,col,windows);
      p.box(u,8+H*(lift+(1-lift)/2),v,w*.82,H*(1-lift),d*.84,col,windows,1,false,0);
      p.box(u,8+H*lift+.35,v,w+.5,.8,d+.5,dark);
      p.box(u,8.4+H,v,w*.82+.6,1.1,d*.84+.6,dark);
      if(crown){
        p.box(u,8+H+3,v,w*.46,4.4,d*.5,steel);
        if(!p.low)for(const e of [-1,1])p.tube(u+e*w*.26,8+H+2,v+d*.22,.95,2.2,cap,8);
        if(i%2===0){p.strut(u+1,8+H+5,v,u+1,8+H+15,v,.4,steel);p.beacon(u+1,8+H+15.4,v,.56,3.6);}
      }
      if(!p.low&&i%3===1)for(const e of [-1,1])p.box(u+e*(w*.5+.1),8+H*lift*.5,v,.5,H*lift*.96,1.3,trim);
    });
  },
  // The same quarter after the water came up: leaning blocks, bare frames, a few lights that stayed on.
  drowned(p,{skyline=[30,56,22,48,64,34,40,18],gap=17}={}){
    const {wall,steel,dark,cap,lit}=p.tone,n=skyline.length;
    skyline.forEach((H,i)=>{
      const u=(i-(n-1)/2)*gap,v=i%3===1?44:i%3?28:12,w=11+(i*7%5)*.8,d=12,tip=[0,3.4,-1.8,0,2.2,-5.4,0,1.2][i%8],col=i%2?wall:steel;
      p.box(u,H/2-4,v,w,H+4,d,col,i%4===2?-4:-1.4,1,false,tip);
      p.box(u+tip*.94,H-2,v,w+.5,.9,d+.5,dark,0,1,false,0);
      // Slabs of the torn floors and the columns that still carry them.
      if(i%2){
        const m=p.low?2:4,x=u+tip;
        for(let k=0;k<m;k++){p.box(x+(k%2?.8:-.6),H+1.4+k*2.7,v,w*(.92-.17*k),.55,d*(.9-.13*k),cap);
          for(const e of [-1,1])for(const g of [-1,1])p.strut(x+e*w*(.36-.07*k),H-1.4+k*2.7,v+g*d*(.34-.06*k),x+e*w*(.36-.07*k),H+1.2+k*2.7+(k===m-1?1.6:0),v+g*d*(.34-.06*k),.5,wall);}
      }else{p.box(u+tip,H,v,w*.5,4,d*.5,steel);p.strut(u+tip,H,v,u+tip+1.4,H+12,v,.4,steel);}
      if(!p.low&&i%3===0)for(let k=0;k<4;k++)p.strut(u+w*.42+tip*k*.2,H*(.2+.19*k),v-d*.5-.2,u+w*.42+3.4,H*(.2+.19*k)-4-k,v-d*.5-1.4,.2,cap);
      p.box(u,-1.2,v,w+1.6,1.6,d+1.6,soot);
    });
    for(const i of [3,6])if(i<n){const u=(i-(n-1)/2)*gap+2,y=min(19,skyline[i]*.42);p.box(u,y,5.86,3.2,1.7,.4,lit,2.2);p.lamp(u,y,5.4,4,2.6);}
  },
  // Radomes. quilt: every panel its own colour, as the patchwork people left it.
  domes(p,{r=[17,11,8],quilt=null,base=9}={}){
    const {wall,steel,dark,trim,cap,lit}=p.tone,len=r.reduce((a,c)=>a+c*2.3,0);
    p.pier(len+18,58);
    let u=-len/2;
    r.forEach((R,i)=>{
      u+=R*1.15;
      const v=8+R+(i%2)*5,y=base*(1-.25*i)+1,rows=p.low?4:7,seg=p.low?10:R>12?18:14;
      p.box(u,y/2+.4,v,R*2.06,y+.4,R*1.9,steel,-1.4);p.box(u,y+.5,v,R*2.2,1,R*2.04,dark);
      const pt=(a,t)=>[u+R*cos(a)*sin(t),y+R*.34+R*sin(a),v+R*cos(a)*cos(t)];
      const a0=-.36,da=(PI/2-a0)/rows;
      for(let k=0;k<rows;k++)for(let j=0;j<seg;j++){
        const s=(k%2)*.5,t0=(j+s)*TAU/seg,t1=(j+1+s)*TAU/seg,a=a0+k*da,c=a+da;
        const q=[pt(a,t0),pt(a,t1),pt(c,t1),pt(c,t0)];
        const tint=quilt?quilt[(j*5+k*7+i*3+((j*k)%3))%quilt.length]:(j+k)%5===0?wall:cap;
        flat(p,q,tint);
        if(!p.low&&k<rows-1)p.strut(...pt(a,t0),...pt(c,t0),.26,steel);
      }
      p.tube(u,y+R*.34+R*sin(a0)+.3,v,R*cos(a0)+.5,1.2,trim,seg);
      p.beacon(u,y+R*1.34+.9,v,.6,4);
      p.bulb(u,y*.6,v-R*.95-.12,R*1.1,.5,.2,lit,2);
      u+=R*1.15;
    });
  },
  // A steerable dish on its turret, with two small ones listening the other way.
  dish(p,{r=21,tilt=.62,yaw=.45}={}){
    const {steel,dark,trim}=p.tone;
    p.pier(92,60);
    const bowl=(u,v,y,R,el,az)=>{
      const {wall,steel,dark,cap,trim}=p.tone,rows=p.low?3:6,seg=p.low?12:28,ce=cos(el),se=sin(el),ca=cos(az),sa=sin(az);
      // Dish axes: f looks out over the water and up, r to the side, w up the rim.
      const f=[sa*ce,se,-ca*ce],r=[ca,0,sa],w=[-sa*se,ce,ca*se];
      const pt=(rad,t,off=0)=>{const d=rad*rad/(R*1.5)+off,x=rad*cos(t),h=rad*sin(t);return [u+r[0]*x+w[0]*h+f[0]*d,y+r[1]*x+w[1]*h+f[1]*d,v+r[2]*x+w[2]*h+f[2]*d];};
      const grid=(off,lip=1)=>Array.from({length:rows+1},(_,i)=>Array.from({length:seg+1},(_,j)=>pt(R*lip*(.06+.94*i/rows),j*TAU/seg,off)));
      p.skin(grid(.14),cap,1,{ring:true});p.skin(grid(-.5),steel,-1,{ring:true});
      const rim=p.low?12:28;for(let j=0;j<rim;j++)p.strut(...pt(R,j*TAU/rim,-.2),...pt(R,(j+1)*TAU/rim,-.2),.7,wall);
      if(!p.low)for(let j=0;j<10;j++){const t=j*TAU/10;p.strut(...pt(R*.94,t,-.8),...pt(R*.2,t,-4.2),.42,steel);p.strut(...pt(R*.55,t,-.7),...pt(R*.2,t,-4.2),.32,steel);}
      const focus=R*.62,tip=[u+f[0]*focus,y+f[1]*focus,v+f[2]*focus];
      for(let j=0;j<4;j++)p.strut(...pt(R*.72,j*TAU/4+.78),...tip,.42,wall);
      p.strut(...tip,tip[0]+f[0]*2.4,tip[1]+f[1]*2.4,tip[2]+f[2]*2.4,1.9,dark);p.beacon(tip[0]+f[0]*3,tip[1]+f[1]*3+.6,tip[2]+f[2]*3,.6,3.8);
      const back=[u-f[0]*4.6,y-f[1]*4.6,v-f[2]*4.6];
      for(const e of [-1,1])p.strut(back[0]+r[0]*e*R*.24,3+(y-R)*.5,v+3+r[2]*e*R*.24,back[0]+r[0]*e*R*.2,back[1],back[2]+r[2]*e*R*.2,R*.13,trim);
      return back;
    };
    p.tube(-8,8,30,13,15,steel,p.low?10:24,0,10.4);p.tube(-8,16.2,30,11.4,1.4,dark,p.low?10:24);
    p.tube(-8,9,30,11.95,2.6,p.tone.lit,p.low?10:24,1.3,11.6,false);
    p.box(-8,20,32,11,7,9,steel);
    bowl(-8,27,31,r,tilt,yaw);
    for(const [u,k,a] of [[27,.42,-.6],[42,.3,.9]]){p.box(u,5,24,11,8.4,11,steel,-1.4);p.box(u,9.6,24,12,1,12,dark);bowl(u,23,9.6+r*k*1.1,r*k,.5,a);}
    p.lamp(-8,9,17.5,12,3.4);
  },
  // Guyed masts in aviation red and white, and the huts at their feet.
  masts(p,{h=[92,74,83],gap=34}={}){
    const {steel,dark,cap,trim}=p.tone;
    p.pier(h.length*gap+18,58);
    h.forEach((H,i)=>{
      const u=(i-(h.length-1)/2)*gap,v=20+(i%2)*14;
      p.mast(u,v,3.4,2.2,1.3,H,p.low?14:16,0xb9bdb8,.34,0xa8402c);
      for(const t of p.low?[.92]:[.48,.92])for(let k=0;k<3;k++){const a=k*TAU/3+.4;p.line(u+sin(a),H*t,v+cos(a),u+26*t*sin(a),1.4,v+26*t*cos(a),.16,1.6,dark,5);}
      for(const t of [.34,.67,1])p.beacon(u,H*t+.6,v,.8,5.2);
      // Drums, panels and whips on the upper third.
      for(let k=0;k<(p.low?2:5);k++){const y=H*(.58+.07*k),e=k%2?1:-1;p.box(u+e*2.3,y,v-1.2,1.5,2.8,.7,cap);if(k%2===0)disc(p,u-e*2.7,y+1,v-2,1.9,cap,0);}
      p.strut(u,H,v,u,H+9,v,.3,cap);
      p.box(u+7,3.6,v-6,8,4.6,7,steel,-1.4);p.box(u+7,6.3,v-6,8.8,.8,7.8,dark);p.bulb(u+7,4.4,v-9.6,2,1,.14);
    });
  },
  // A cable-stayed crossing far behind the harbour. broken: the middle span fell years ago.
  bridge(p,{span=108,h=84,deck=19,broken=false,ends=70}={}){
    const {wall,steel,dark,cap,trim,lit}=p.tone,stays=p.low?5:11;
    const edge=broken?.42:1;
    for(const e of [-1,1]){
      const u=e*span/2;
      // An A-frame pylon astride the road.
      for(const g of [-1,1]){p.strut(u,-4,g*13,u,deck+2,g*8.6,4.4,wall);p.strut(u,deck,g*8.8,u,h*.72,g*1.7,3.4,wall);}
      p.box(u,h*.86,0,3.6,h*.30,4.4,wall);p.box(u,deck-1.6,0,5,2.6,20,wall);p.box(u,0,0,12,5,38,dark);
      p.beacon(u,h*1.01+.8,0,.9,6);p.box(u,h*.94,-2.3,1,h*.1,.2,lit,1.7);
      for(const g of [-1,1])for(let i=1;i<=stays;i++){
        const y=h*(.74+.24*i/stays);
        for(const way of [-1,1]){
          const reach=(way===-e?span/2*edge:ends)*i/(stays+.4);
          if(broken&&way===-e&&i===stays){p.line(u,y,g*.8,u+way*reach*.7,deck-12,g*6,.24,-5,dark,7);continue;}
          p.strut(u,y,g*.8,u+way*reach,deck+.6,g*7.2,.26,cap);
        }
      }
      // Side span and the half of the main span that is left.
      p.box(u+e*ends/2,deck,0,ends,1.9,16,steel);p.box(u-e*span/4*edge,deck,0,span/2*edge,1.9,16,steel);
      for(const g of [-1,1]){p.box(u+e*(ends/2-span/4*edge)/1,deck+1.6,g*7.6,ends+span/2*edge,.9,.4,cap);}
      for(let i=0;i<4;i++)p.box(u+e*(ends*(.3+.22*i)),deck/2-2,0,3,deck,10,wall);
      const lamps=p.low?4:9;for(let i=0;i<lamps;i++){const q=u+e*(i/(lamps-1)*(ends+span/2*edge-6)-span/2*edge+3);p.strut(q,deck+1,-7,q,deck+7,-7,.28,dark);p.bulb(q,deck+7,-8,.7,.3,2,lit,3.4);if(i%2===0)p.lamp(q,deck+6.6,-8.4,3.4,2.2);}
      if(broken){
        // Torn deck: one section hangs in the stays, bars stand out of the end.
        const q=u-e*span/2*edge;
        p.strut(q,deck,0,q-e*13,deck-11,0,14,steel,0,1.6);
        for(let i=0;i<5;i++)p.strut(q,deck+.3,-6+i*3,q-e*(3+i%3),deck-.6-i%2,-6+i*3,.2,trim);
      }
    }
    if(broken){p.strut(-9,-4,3,7,6,-2,13,steel,0,1.7);p.strut(16,-4,-4,24,3,1,12,dark,0,1.6);}
  },
  // Stacks of boxes under two yard gantries.
  boxes(p,{bays=17,blocks=3,tall=6}={}){
    const {steel,dark,trim,lit}=p.tone,paint=[0x6e3226,0x274a63,0x51606a,0x7a6634,0x2f4a3f,0x86897f,0x49383c],L=5.3,H=1.16;
    p.pier(bays*L+16,66);
    for(let k=0;k<blocks;k++)for(let i=0;i<bays;i++){
      const u=(i-(bays-1)/2)*L,v=15+k*17.5,n=max(1,round(tall*(.45+.55*abs(sin(i*.9+k*2.1+sin(i*2.3))))));
      if((i+k*5)%8===6)continue;
      for(let j=0;j<n;j+=p.low?2:1){
        const m=p.low?min(2,n-j):1,w=10.8-(j===n-1?(i*3+k)%4*1.4:0);
        p.box(u,1.3+(j+m/2)*H,v-(10.8-w)/2,L-.42,m*H-.05,w,paint[(i*3+j*5+k*2+((i*j)%4))%7]);
      }
    }
    for(const [u,v] of [[-bays*L*.24,15],[bays*L*.2,32.5]]){
      const y=16.5;
      for(const e of [-1,1]){for(const g of [-1,1])p.strut(u+e*3.4,1,v+g*8,u+e*3,y,v+g*8,1,trim);p.box(u+e*3.1,y,v,1.5,1.9,20,trim);p.box(u,2,v+e*8,9,1.4,2,dark);}
      p.box(u,y-1,v-3,4.4,2.2,3.4,steel);p.bulb(u,y-1.4,v-4.8,3,1,.16);for(const e of [-1,1]){p.bulb(u+e*3.1,y-1.3,v-9.9,1.1,.6,.5,lit,3.4);p.lamp(u+e*3.1,y-1.3,v-10.4,4.4,2.6);}
      p.strut(u,y-2,v-3,u,8,v-3,.2,dark);p.box(u,7.6,v-3,L,.6,2.6,trim);
    }
    // Light masts over the yard.
    for(const e of [-1,1]){p.strut(e*bays*L*.42,0,60,e*bays*L*.42,34,60,.8,steel);p.box(e*bays*L*.42,34.5,59,6,1.1,1.6,dark);p.bulb(e*bays*L*.42,34.2,58,5.4,.8,.2,lit,4);p.lamp(e*bays*L*.42,34,57.4,9,5);}
  },
  // A floating dock with a hull on the blocks, spanned by a goliath gantry.
  drydock(p,{len=104,h=25}={}){
    const {wall,steel,dark,trim,cap,lit}=p.tone;
    p.box(0,-.4,30,len,4,58,dark);
    for(const v of [4,56]){
      p.box(0,h/2,v,len,h,6.6,wall);p.box(0,h+.4,v,len+1,.9,8,steel);
      const m=p.low?5:12;
      for(let i=0;i<=m;i++){p.box((i/m-.5)*(len-2),h/2,v-3.5,1,h,.7,steel);if(!p.low&&i<m&&i%2===0)p.bulb((i/m-.5)*(len-2)+4,h*.62,v-3.45,2,1,.2,lit,1.7);}
      p.box(-len*.34,h+4,v,12,6.4,6,cap,-1.4);p.box(-len*.34,h+7.6,v,13,.8,7,dark);
      for(let i=0;i<(p.low?4:10);i++)p.strut((i/(p.low?3:9)-.5)*len*.96,h+.8,v-3.4,(i/(p.low?3:9)-.5)*len*.96,h+2.4,v-3.4,.18,cap);
    }
    // The hull: stations from stern to stem.
    const st=p.low?6:11,rows=p.low?4:6,L=len*.86;
    const side=e=>Array.from({length:rows+1},(_,i)=>Array.from({length:st+1},(_,j)=>{
      const x=j/st,y=i/rows,full=min(1,3.2*(1-x))**.62*(.86+.14*min(1,x*5)),bilge=sqrt(max(0,1-(1-min(1,y*1.55))**2.6)),flare=1+.24*max(0,x-.72)*y*3;
      return [(x-.5)*L+(x>.9?(y*5)*(x-.9)*10:0),3+y*22*(1+.12*max(0,x-.7)),30+e*13.4*full*bilge*flare];}));
    p.skin(side(-1),trim,-1,{mode:.75});p.skin(side(1),trim,1,{mode:.75});
    p.box(-L*.03,25,30,L*.86,.8,24,steel);
    p.box(-L*.30,30,30,18,10,19,cap,-1.4);p.box(-L*.30,37,30,13,4.4,16,wall,-1.4);p.box(-L*.30,39.8,30,14,.8,21,dark);
    p.tube(-L*.40,41,30,2.4,9,trim,p.low?7:14,0,2.1);
    if(!p.low){
      // The ship is being fitted out: hatches with their coamings, rails, doors, a crane post, welding stages and shores against her side.
      const pale=0x9ba6aa,deck=25.42;
      for(const e of [-1,1]){
        p.rail(-L*.44,30+e*11.7,L*.36,30+e*11.7,deck,pale,2.4);
        for(let i=0;i<5;i++)p.box(-6+i*11,26.2,30+e*8.8,8.8,.5,.5,trim);
        for(const q of [-6.5,-1.5,5])p.door(-L*.30+q,deck,30+e*9.5,e,steel,lit);
        p.ladder(-L*.30+8.2,30+e*9.5,deck,35,e,pale);p.rail(-L*.30-9,30+e*9.4,-L*.30+9,30+e*9.4,35.05,pale);
        p.box(-L*.30,35.0,30+e*10.4,9,.16,2.2,dark);p.rail(-L*.30-4.5,30+e*11.4,-L*.30+4.5,30+e*11.4,35.05,pale);
        p.box(-L*.24,27.2,30+e*10.9,5.4,1.2,1.4,0xb4541f,0,.72);for(const q of [-2,2])p.strut(-L*.24+q,deck,30+e*10,-L*.24+q,29.2,30+e*11.2,.18,steel);
        // Staging hung along the plates, with the men's lamps on it.
        for(const [u,y] of [[-L*.10,15],[L*.12,19],[L*.24,12]]){p.box(u,y,30+e*14.6,9,.18,1.1,dark);p.rail(u-4.5,30+e*15.1,u+4.5,30+e*15.1,y,pale,1.8);for(const q of [-4,4])p.strut(u+q,y,30+e*14.6,u+q,deck,30+e*12,.06,soot);p.bulb(u+2,y+.8,30+e*14.7,.5,.24,.3,lit,3);}
        for(let i=0;i<6;i++)p.box(-L*.36+i*L*.13,14+3*(i%2),30+e*13.35,.22,9,.12,0x5a3b2a);
      }
      for(let i=0;i<4;i++){p.tube(-10.5+i*11,26.6,34+(i%2)*-8,.42,2.2,cap,8);p.box(-10.5+i*11,27.9,34+(i%2)*-8,.9,.5,.9,cap);}
      for(const u of [-11.5,10.4]){p.strut(u,deck,30,u,38,30,.7,trim);p.strut(u,36,30,u+9,33,30,.4,trim);p.strut(u,38,30,u+9,33.2,30,.1,soot);}
      for(let i=0;i<6;i++)p.box(L*(.02+.05*i),26.1,30+(i%3-1)*3.4,2.2,1.1,1.6,[trim,steel,cap][i%3]);
      for(const y of [36.2,38])for(let i=0;i<9;i++)p.box(-L*.30-5.6+i*1.4,y,21.9,.14,1.2,.12,dark);
    }
    for(let i=0;i<4;i++)p.box(-6+i*11,26.4,30,8.4,2,17,i%2?steel:dark);
    if(!p.low)for(let i=0;i<8;i++){const u=(i/7-.5)*L*.8;p.strut(u,1,14,u,22,15,.34,cap);p.strut(u,8+5*(i%3),14,u+L*.115,8+5*(i%3),14.6,.5,cap);}
    // Goliath.
    const y=58,u=len*.13;
    for(const e of [-1,1]){p.strut(u+e*7,0,-4,u+e*3.4,y,-1,2.6,trim);p.strut(u+e*6,0,65,u+e*3,y,62,1.7,trim);p.box(u+e*3.4,y+2.6,30.5,3,5.2,76,trim);p.strut(u-8,8,-3.6,u+8,8,-3.6,1.6,trim);}
    p.box(u,y+2.6,30.5,4,3.4,75,dark);p.box(u,y-1.6,20,9,3,7,steel);p.box(u,y-1.8,44,9,3,6,steel);
    p.strut(u,y-3,20,u,31,20,.3,dark);p.strut(u,y-3,44,u,33,44,.3,dark);p.box(u,y+6.2,-3,6,3,5,cap);
    p.box(u,y+2.7,-7.7,4.6,3.2,.2,lit,1.5);for(const v of [-4,20,62])p.beacon(u,y+8.4,v,.7,4.4);
    for(const q of [17,41.4]){p.bulb(u,y-3.35,q,6.4,.4,.8,lit,3.4);p.lamp(u,y-3.6,q-.5,8,4);}for(const e of [-1,1])p.lamp(e*len*.2,19.9,7.2,12,2.6);
    p.bulb(0,20,7.6,len*.7,.4,.2,lit,1.5);
  },
  // Grey ships nested at a finger pier.
  fleet(p,{n=3,len=72}={}){
    const {steel,dark,cap,trim,lit}=p.tone;
    p.pier(len+26,16);
    for(let k=0;k<n;k++){
      const v0=-9-k*13.6,L=len*(1-.07*k),s=k%2?-1:1,X=x=>s*(x-.5)*L,st=p.low?6:12,grey=k%2?0x4e5a62:0x59656c;
      // Red below the water, black where it comes and goes, grey above.
      const side=(e,ys)=>ys.map(y=>Array.from({length:st+1},(_,j)=>{
        const x=j/st,f=min(1,2.3*(1-x))**.7*(.82+.18*min(1,x*6));
        return [X(x)+s*(x>.82?y*7*(x-.82)*5.5:0),-2.6+y*(9.4+3.4*max(0,x-.55)*2),v0+e*5.4*f*(.78+.22*y)];}));
      for(const e of [-1,1]){p.skin(side(e,[0,.125]),0x6b2a20,s*e,{mode:.75});p.skin(side(e,[.125,.2]),0x14181a,s*e,{mode:.75});p.skin(side(e,p.low?[.2,1]:[.2,.6,1]),grey,s*e,{mode:.75});}
      p.box(X(.36),6.75,v0,L*.72,.3,9.6,dark);p.strut(X(.7),7.1,v0,X(.99),9.8,v0,8.4,dark,0,.3);
      p.box(X(.02),2.6,v0,.6,8.4,9,grey,PLATE);
      // Superstructure in steps, all of it welded plate: the deckhouse, the bridge with its one band of glass under a visor,
      // a closed mast with its flat panels, funnel, hangar and the gun.
      p.box(X(.60),10.4,v0,13,7,9,grey,PLATE);p.box(X(.585),15.2,v0,9,3.6,8,grey,PLATE,.86);
      p.box(X(.585),15.95,v0,8.5,.9,8.14,soot);p.box(X(.585),17.2,v0,8.7,.34,9,dark);
      if(!p.low)for(const e of [-1,1]){p.box(X(.60)-s*4.2,11.2,v0+e*4.56,1.2,2.6,.16,dark);p.strut(X(.60)-s*6.4,9.4,v0+e*4.9,X(.60)+s*6.4,9.4,v0+e*4.9,.12,steel);p.box(X(.60)+s*1.6,12.2,v0+e*4.58,5.4,.5,.12,soot);}
      p.box(X(.56),22,v0,5,11,5,grey,PLATE,.5);p.box(X(.56),24.4,v0,4.4,3.4,5.4,cap,PLATE);p.strut(X(.56),27,v0,X(.56),35,v0,.5,steel);p.strut(X(.56)-2.6,30.4,v0,X(.56)+2.6,30.4,v0,.3,steel);
      p.beacon(X(.56),35.5,v0,.5,3.4);
      p.box(X(.40),11.6,v0,8,9.4,6.6,grey,PLATE,.7);p.box(X(.40),16.6,v0,5.6,.8,5.4,soot);p.box(X(.25),10,v0,12,6.4,8.4,grey,PLATE);p.box(X(.25),13.4,v0,12.6,.5,9,dark);
      p.box(X(.25)-s*6.06,9.3,v0,.2,4.6,5.8,dark);p.tube(X(.80),9.6,v0,2,2.4,grey,8,PLATE,1.5);p.strut(X(.80),10,v0,X(.80)+s*6.4,11.6,v0,.42,steel);
      if(!p.low){for(let i=0;i<4;i++)p.box(X(.73)-s*i*1.4,8.2,v0,1,.6,5,steel);p.box(X(.31),15.1,v0,2,3,2,grey,PLATE);p.tube(X(.24),14.4,v0,.95,1.7,steel,8);p.ball(X(.24),16.3,v0,1.75,radome,-.6,PLATE);}
      for(const x of [.2,.45,.62])p.bulb(X(x),9,v0-4.8,.5,.4,.2,lit,3.4);
      p.lamp(X(.62),9,v0-5.1,3.4,2.2);
      if(!p.low){
        const pale=0x8d989d,half=x=>5.4*min(1,2.3*(1-x))**.7*(.82+.18*min(1,x*6));
        for(const e of [-1,1]){
          // Rails round the deck, following the sheer of the hull out to the bow.
          let last=[.02,half(.02)];for(const x of [.2,.4,.55,.7,.8,.88,.95]){const y=6.9+max(0,x-.55)*6.6;p.rail(X(last[0]),v0+e*last[1]*.97,X(x),v0+e*half(x)*.97,last[2]??6.9,pale,2.4);last=[x,half(x),y];}
          // The plating is stiffened by frames, and rust runs from every scupper.
          for(let i=0;i<9;i++)p.box(X(.10+i*.075),5.1,v0+e*(half(.10+i*.075)*.99+.02),.10,3.0,.12,0x424c53);
          for(let i=0;i<4;i++)p.box(X(.16+i*.17),4.4+.4*(i%2),v0+e*(half(.16+i*.17)*.97+.06),.16,1.9,.08,0x5a3b2a);
          // The deckhouse: doors, a ladder to the bridge, the walk round it, boats in their davits.
          for(const q of [-4.6,-.8,3.8])p.door(X(.60)+q,7.0,v0+e*4.5,e,0x7c868b,lit);
          p.ladder(X(.60)+5.6,v0+e*4.5,7,13.8,e,pale);p.rail(X(.60)-6.4,v0+e*4.45,X(.60)+6.4,v0+e*4.45,13.9,pale);
          p.box(X(.585),13.55,v0+e*5.3,3.2,.14,1.7,dark);p.rail(X(.585)-1.6,v0+e*6.1,X(.585)+1.6,v0+e*6.1,13.6,pale,1.6);
          p.box(X(.48),9.3,v0+e*4.3,4.4,1.0,1.1,0xb4541f,0,.72);p.box(X(.48),9.95,v0+e*4.3,3.8,.34,.96,pale);
          for(const q of [-1.7,1.7]){p.strut(X(.48)+q,7,v0+e*3.6,X(.48)+q,10.9,v0+e*3.8,.16,steel);p.strut(X(.48)+q,10.9,v0+e*3.8,X(.48)+q,10.7,v0+e*4.9,.14,steel);}
          // Hangar and funnel: louvres, a ladder, pipes.
          for(let i=0;i<5;i++)p.box(X(.40),9.2+i*.62,v0+e*(3.32-.10*i),4.6,.16,.14,soot);
          p.ladder(X(.25)+3.6,v0+e*4.2,7,13.2,e,pale);p.rail(X(.25)-6,v0+e*4.2,X(.25)+6,v0+e*4.2,13.65,pale);
          for(const q of [-4,-1.4])p.door(X(.25)+q,7.0,v0+e*4.2,e,0x7c868b,q>-2?lit:0);
          p.strut(X(.33),7.4,v0+e*4.0,X(.52),7.4,v0+e*4.4,.2,steel);
        }
        // Launch cells and hatches on the foredeck, bollards, the winch, whip aerials and the platforms of the mast.
        for(let i=0;i<4;i++)for(const e of [-1,0,1])p.box(X(.725)-s*i*1.4,8.56,v0+e*1.5,.86,.12,1.1,pale);
        for(const x of [.05,.12,.86,.90])for(const e of [-1,1])p.tube(X(x),x>.8?9.1:7.2,v0+e*half(x)*.7,.16,.5,soot,6);
        p.box(X(.885),9.5,v0,1.3,.8,1.7,steel);p.box(X(.10),7.3,v0,3.4,.8,3.2,steel,PLATE);p.box(X(.10),7.75,v0,3.0,.12,2.8,dark);
        for(const [x,z0,h] of [[.53,3.0,7],[.53,-3.0,7],[.22,2.6,5.4]])p.strut(X(x),13.5,v0+z0,X(x)+.5,13.5+h,v0+z0*1.05,.07,steel);
        for(const y of [20.6,26.6]){p.box(X(.56),y,v0,5.6-(y-20)*.35,.14,5.4-(y-20)*.35,dark);for(const e of [-1,1])p.rail(X(.56)-2.4,v0+e*2.5,X(.56)+2.4,v0+e*2.5,y,pale,1.6);}
        p.ladder(X(.56)+s*2.2,v0,17,26,-1,pale);for(const y of [28.6,31.8])p.strut(X(.56)-1.5,y,v0,X(.56)+1.5,y,v0,.16,steel);
        p.box(X(.56),32.8,v0,2.6,.34,.5,cap);p.line(X(.56),35,v0,X(.03),7.4,v0,.07,1.2,soot,8);p.line(X(.56),35,v0,X(.95),10,v0,.07,.9,soot,8);
        for(let i=0;i<7;i++)p.box(X(.585)-3.9+i*1.3,15.95,v0-4.12,.12,.96,.12,grey);
      }
    }
  },
  // Jack-up rig: three lattice legs, quarters, derrick, helideck, flare boom.
  rig(p,{h=80,y=26,w=46}={}){
    const {wall,steel,dark,trim,cap,lit}=p.tone,d=36,v=22;
    for(const [u,q] of [[-w*.42,v-d*.36],[w*.42,v-d*.36],[0,v+d*.44]]){
      p.mast(u,q,6.4,6.4,-8,h,p.low?16:13,trim,.6);p.beacon(u,h+1,q,.8,4.6);
      p.box(u,y+6,q,10,8,10,steel);
    }
    p.box(0,y,v,w,7.6,d,wall,PLATE);p.box(0,y+3.9,v,w+1.2,.6,d+1.2,dark);p.box(0,y-3.9,v,w+.6,.6,d+.6,trim);
    p.box(-w*.18,y+10,v-9,19,12,12,cap,-1.4);p.box(-w*.18,y+16.6,v-9,20,1,13,dark);
    // Helideck out over the water.
    p.tube(-w*.42,y+18.4,v-d*.58,8.8,.9,dark,8);p.tube(-w*.42,y+18.9,v-d*.58,8,.14,steel,8);
    for(const e of [-1,1])p.strut(-w*.42+e*4,y+18,v-d*.6,-w*.3+e*2,y+5,v-d*.42,.7,steel);
    for(let i=0;i<8;i+=p.low?4:2){const a=(i+.5)*TAU/8;p.bulb(-w*.42+8.7*sin(a),y+19.2,v-d*.58+8.7*cos(a),.5,.4,.5,0x9fe8c0,4);}
    p.mast(w*.2,v+2,9,2.6,y+4,y+46,p.low?12:10,cap,.44);p.box(w*.2,y+9,v+2,13,4,13,steel);p.beacon(w*.2,y+47,v+2,.7,4.4);
    p.strut(w*.5,y+3,v-6,w*.5+25,y+17,v-12,.9,steel);p.strut(w*.5,y+6,v-9,w*.5+25,y+17,v-12,.5,steel);
    p.turned(w*.5+25,v-12,[[.35,y+17],[1.15,y+18.8],[.8,y+21],[0,y+24]],0xffa23c,p.low?5:9,7);p.lamp(w*.5+25,y+19.6,v-12.6,11,13,0xff8a3a);p.lamp(w*.5+25,y+19,v-13.2,4.4,5,0xffd08a);p.steam(w*.5+25,y+19,v-12,1.2,.6,.85,1.2);
    for(let i=0;i<(p.low?3:7);i++){const u=-w*.44+i*w*.88/(p.low?2:6);p.bulb(u,y-4.4,v-d*.5,1,.4,.6,lit,4);if(i%2===0)p.lamp(u,y-4.8,v-d*.5-.6,4.4,3);}
    for(const [u,r] of [[w*.02,2.2],[w*.1,1.6],[w*.44,2]])p.tube(u,y+8,v+d*.3,r,8,cap,p.low?7:12);
    p.strut(-w*.02,y+5,v-d*.42,-w*.02,y+19,v-d*.42,1.6,trim);p.strut(-w*.02,y+18,v-d*.42,w*.32,y+30,v-d*.62,.9,trim);
    p.strut(-w*.2,-6,v-d*.2,-w*.2,y,v-d*.2,1.1,dark);p.strut(w*.12,-6,v,w*.12,y,v,1.4,dark);
  },
  // Resonators: ranks of pipes tuned by length, each with its lit mouth.
  organ(p,{n=17,h=78,r=2.5}={}){
    const {wall,steel,dark,trim,cap}=p.tone,gap=r*2.36,len=n*gap,c=p.tone.sig;
    p.pier(len+18,40);
    p.box(0,4.2,17,len+8,6,26,dark);p.box(0,7.5,17,len+9,.8,27,steel);
    for(let k=0;k<2;k++)for(let i=0;i<n-k;i++){
      const u=(i-(n-1-k)/2)*gap,t=abs(i/(n-1)-.5)*2,H=(k?h*.62:h)*(1-.68*t**.8)*(k?1.36:1)*(k&&t>.6?.7:1),v=10+k*8.4,seg=p.low?8:16;
      p.tube(u,12,v,.8,9,steel,seg,0,r*.94);p.tube(u,16.5+H/2,v,r,H,i%4===0?steel:cap,seg);
      p.tube(u,16.5+H+.12,v,r-.4,.3,soot,seg);p.tube(u,16.5+H-.8,v,r+.22,.8,trim,seg,0,r+.22,false);
      if(k===0){p.box(u,18.6,v-r-.02,r*1.1,1.8,.5,soot);p.bulb(u,17.9,v-r-.2,r*.9,.42,.3,c,3.2);if(i%3===1)p.lamp(u,18,v-r-.7,4.4,2.4,c);}
    }
    for(const y of p.low?[31]:[24,40])p.box(0,y,6.8,len*(y>30?.62:.94),1.1,1,steel);
    for(const e of [-1,1]){p.box(e*(len/2+2.4),13,14,2.6,18,18,wall);p.box(e*(len/2+2.4),22.6,14,3.6,1.1,19,steel);}
  },
  // Pad, vehicle, service tower and the lightning masts round them.
  launch(p,{h=62}={}){
    const {wall,steel,dark,trim,cap,lit,pad}=p.tone,v=40;
    p.pier(118,86);
    p.box(0,5,v,58,8,44,pad,0,.76);p.box(0,9.4,v,40,1.6,30,steel);p.box(0,5,v-19,9,7,10,soot);
    const seg=p.low?10:24,r=4.3,b=11.6;
    p.turned(-2,v,[[r*.7,b-1.4],[r,b],[r,b+h*.62],[r*.98,b+h*.64],[r*1.18,b+h*.69],[r*1.18,b+h*.80],[r*.86,b+h*.88],[r*.4,b+h*.95],[0,b+h]],cap,seg);
    for(const y of [.16,.41,.62])p.tube(-2,b+h*y,v,r+.12,1.4,y>.5?dark:trim,seg,0,r+.12,false);
    for(const [e,g] of [[-1,-.25],[1,-.25],[0,1]]){
      const u=-2+e*(r+2.3),q=v+g*(r+2.1)*(e?1:1);
      p.tube(u,b+h*.21,q,2,h*.42,cap,seg);p.turned(u,q,[[2,b+h*.42],[1.4,b+h*.46],[0,b+h*.52]],trim,seg);p.tube(u,b-.6,q,1.2,2.2,dark,8,0,2);
    }
    // Umbilical tower and its arms.
    p.mast(15,v+3,9,9,9,b+h*.98,p.low?14:12,trim,.62);
    for(let i=0;i<(p.low?3:6);i++){const y=b+h*(.14+.15*i);p.strut(10.6,y,v+2,r+(i<3?4:.4),y,v+.4,1.7,steel,0,1.3);if(!p.low)p.box(15,y-1.4,v+3,10,.4,10,steel);p.bulb(11,y+1.4,v-1.8,.5,.5,.4);}
    p.box(15,b+h,v+3,11,2,11,steel);p.strut(15,b+h,v+3,15,b+h*1.18,v+3,.8,trim);p.beacon(15,b+h*1.19,v+3,.8,5);
    p.lamp(10,b+h*.3,v-3,9,9);p.lamp(10,b+h*.62,v-3,8,8);for(const e of [-1,1]){p.bulb(-2+e*13,10.9,v-15.6,3.4,1.1,.6,lit,3.6);p.lamp(-2+e*13,10.9,v-16.1,6,3.4);}
    const mast=[[-38,v-14],[38,v-14],[0,v+38]];
    for(const [u,q] of mast){p.mast(u,q,5.4,1.2,0,h*1.34,p.low?14:11,cap,.36);p.beacon(u,h*1.34+1,q,.8,5);}
    for(let i=0;i<3;i++){const [a,c]=mast[i],[d,e]=mast[(i+1)%3];p.line(a,h*1.34,c,d,h*1.34,e,.16,6,dark,8);}
    // Water tower for the deluge, and the propellant spheres.
    p.ball(-46,33,v+18,6,cap,-1,PLATE);for(let k=0;k<6;k++){const a=k*TAU/6;p.strut(-46+6.6*sin(a),0,v+18+6.6*cos(a),-46+4.6*sin(a),31,v+18+4.6*cos(a),.7,steel);}p.tube(-46,14,v+18,1.1,28,steel,8);
    for(const [u,q] of [[46,v+20],[46,v+4]]){p.ball(u,8,q,5.4,cap,-1,PLATE);for(let k=0;k<6;k++){const a=k*TAU/6;p.strut(u+5.2*sin(a),0,q+5.2*cos(a),u+5.2*sin(a),8,q+5.2*cos(a),.5,steel);}}
    p.steam(1.4,b+h*.55,v-3,1.2,.8,0,.35);p.steam(-6,b+2,v-4,2,.9,0,.4);
  },
  // Assembly hall: one huge room with doors as high as itself.
  hall(p,{w=58,h=62,d=48,stripe=true}={}){
    const {wall,steel,dark,trim,cap,lit}=p.tone;
    p.pier(w+58,d+18);
    p.box(0,h/2+1,8+d/2,w,h,d,wall);
    for(const e of [-1,1]){
      p.box(e*(w*.24),h*.46+1,7.8,w*.27,h*.90,.7,dark);
      for(let i=0;i<(p.low?4:8);i++)p.box(e*(w*.24),h*(.05+.112*i*(p.low?2:1))+1.4,7.3,w*.255,.5,.5,steel);
      p.bulb(e*(w*.24)-e*w*.12,h*.46,7.1,.4,h*.8,.3,lit,2.4);
    }
    p.box(0,h*.46+1,7.4,w*.19,h*.92,1.6,cap);p.box(0,h+1.6,8+d/2,w+1.4,1.4,d+1.4,steel);
    if(stripe){p.box(-w*.42,h*.62,7.6,w*.09,h*.5,.6,trim);p.box(w*.42,h*.62,7.6,w*.09,h*.5,.6,trim);}
    p.box(-w/2-14,12,8+d*.42,28,22,d*.7,steel,-1.4);p.box(-w/2-14,23.4,8+d*.42,29,.9,d*.72,dark);
    p.box(w/2+13,8,8+d*.5,24,14,d*.8,wall,-4);p.box(w/2+13,15.6,8+d*.5,25,.9,d*.82,dark);
    for(const e of [-1,1])for(const g of [0,1])p.beacon(e*(w/2-1),h+3.4,9+g*(d-2),.7,4.4);
    if(!p.low)for(let i=0;i<5;i++)p.box((i-2)*10,h+3.4,8+d*.6,5,2.8,7,steel);
    for(const e of [-1,1])p.lamp(e*w*.12,h*.46,6.7,3.6,h*.42);
  },
  // High-voltage line going away over the water.
  pylons(p,{n=5,gap=46,h=52,drift=16}={}){
    const {steel,cap,dark}=p.tone,arm=[[.62,9.4],[.77,7.4],[.91,5.6]],at=i=>[(i-(n-1)/2)*gap,10+drift*i];
    for(let i=0;i<n;i++){
      const [u,v]=at(i);
      p.box(u,-.6,v,15,5,15,p.tone.pad);p.mast(u,v,9,2.1,1.8,h,p.low?12:9,cap,.4);p.strut(u,h,v,u,h+4,v,.4,cap);
      for(const [t,r] of arm){for(const e of [-1,1]){p.strut(u,h*t+1.6,v,u,h*t,v+e*r,.42,cap);p.strut(u,h*t-1.2,v,u,h*t,v+e*r,.42,cap);if(!p.low)p.strut(u,h*t,v+e*r,u,h*t-3,v+e*r,.42,dark);}}
      p.beacon(u,h+4.6,v,.7,4.4);
      if(i<n-1){const [a,c]=at(i+1);for(const [t,r] of arm)for(const e of [-1,1])p.line(u,h*t-3,v+e*r,a,h*t-3,c+e*r,p.low?.2:.15,6.5,dark,7);}
    }
  },
  // Switchyard: transformers in their bays under a bus gantry.
  yard(p,{n=5}={}){
    const {wall,steel,dark,trim,cap,lit}=p.tone;
    p.pier(n*19+12,60);
    for(let i=0;i<n;i++){
      const u=(i-(n-1)/2)*19,v=18;
      p.box(u-9.2,6.5,v,1,11,18,wall);p.box(u,6,v,10,8,8,trim);p.box(u,1.9,v,13,1.4,12,dark);
      for(let k=0;k<(p.low?2:5);k++)for(const e of [-1,1])p.box(u-4+k*(p.low?7:2),6,v+e*5.6,p.low?5:.8,7,2.6,steel);
      p.tube(u-2,12.8,v,1.3,2.2,cap,8);
      for(const e of [-1,0,1])p.tube(u+e*3,12.6,v-1.8,.5,6,cap,p.low?5:8,0,.24);
      if(!p.low)for(const e of [-1,0,1])p.line(u+e*3,15.6,v-1.8,u+e*3,26.6,34,.14,1.5,dark,5);
      // The line gantry: lattice legs that close towards the top, a lattice girder, strings of insulators under it.
      const m=p.low?2:5,g=p.low?4:8;
      for(const e of [-1,1]){
        p.strut(u+e*8.4,0,34,u+e*6.4,29.3,34,.55,steel);p.strut(u+e*6.1,0,34,u+e*6.1,29.3,34,.55,steel);
        for(let k=0;k<m;k++){const a=k/m,c=(k+1)/m,s=k%2;p.strut(u+e*(s?6.1:8.4-2*a),29*a,34,u+e*(s?8.4-2*c:6.1),29*c,34,.26,steel);}
      }
      p.strut(u-9.5,29.5,34,u+9.5,29.5,34,.6,steel);p.strut(u-9.5,27.4,34,u+9.5,27.4,34,.5,steel);
      for(let k=0;k<g;k++){const a=u-9.5+19*k/g,s=k%2?1:-1;p.strut(a,28.45-s,34,a+19/g,28.45+s,34,.28,steel);}
      if(!p.low)for(const e of [-1,0,1])p.tube(u+e*3,26.9,33.8,.27,2,cap,6);
      if(i%2){p.bulb(u+1.5,27,33.5,1.4,.5,.5,lit,3.4);p.lamp(u+1.5,26.9,33.1,4,2.6);}
    }
    p.box(0,10,50,n*19-10,17,13,wall,-4);p.box(0,19,50,n*19-9,1,14,dark);
    for(let k=0;k<3;k++)p.line(-n*9.5,26.4-k*.1,32.6+k*1.6,n*9.5,26.4-k*.1,32.6+k*1.6,.2,2,dark,10);
    p.bulb(0,20.2,43.2,n*12,.4,.3,lit,1.6);
  },
  // Cable factory: drums taller than a house waiting for the ship.
  drums(p,{r=[12,9.5,12,8]}={}){
    const {wall,steel,dark,trim,cap,lit}=p.tone,len=r.reduce((a,c)=>a+2*c+5,0);
    p.pier(len+16,56);
    let u=-len/2;
    r.forEach((R,i)=>{
      u+=R+2.5;const y=R+2.6,m=p.low?14:32,w=10;
      for(const e of [-1,1]){
        const v=20+e*w*.5,ring=(q,k)=>Array.from({length:m+1},(_,j)=>[u+q*sin(j*TAU/m),y+q*cos(j*TAU/m),v+k]);
        p.skin([ring(R,-.7),ring(R,.7)],trim,-1,{ring:true});
        p.skin([ring(R,e*.7),ring(R*.3,e*.7)],i%2?steel:cap,-e,{ring:true});p.skin([ring(R,-e*.7),ring(R*.3,-e*.7)],steel,e,{ring:true});
        if(!p.low)for(let j=0;j<8;j++){const a=j*TAU/8;p.strut(u+R*.3*sin(a),y+R*.3*cos(a),v+e*.8,u+R*.95*sin(a),y+R*.95*cos(a),v+e*.8,.8,dark);}
        p.box(u-R*.55,2.4,v,3,3.6,3,dark);p.box(u+R*.55,2.4,v,3,3.6,3,dark);
      }
      // The coil, wound in lays.
      const lay=p.low?2:5;for(let k=0;k<lay;k++){const v0=20-w*.5+.7+(w-1.4)*k/lay,v1=v0+(w-1.4)/lay*.92,q=R*(.82-.05*(i%2)),ring=v=>Array.from({length:m+1},(_,j)=>[u+q*sin(j*TAU/m),y+q*cos(j*TAU/m),v]);p.skin([ring(v0),ring(v1)],soot+0x0a0a0a*(k%2),-1,{ring:true});}
      if(i%2===0){p.box(u,2.3,11,.4,2.2,.4,steel);p.bulb(u,3.6,10.9,1.3,.5,.8,lit,3.2);p.lamp(u,3.6,10.4,4.6,2.6);}
      u+=R+2.5;
    });
    p.box(0,12,46,len*.86,21,15,wall,-4);p.box(0,24.6,46,len*.88,5.2,17,steel,0,.1,true);
    p.pipe([[len*.3,10,20],[len*.36,20,14],[len*.44,22,5],[len*.48,12,-3],[len*.49,-3,-7]],.62,soot,p.low?4:8);
    p.strut(len*.44,0,5,len*.44,20,5,1.4,trim);p.box(len*.44,21,5,3,1.6,5,trim);
  },
  // Tide barrier: hooded piers with the gates hung between them. up: how far each gate is raised.
  barrier(p,{n=5,gap=29,h=40,up=[1,.62,1,.2,.8]}={}){
    const {wall,steel,dark,trim,cap,lit}=p.tone;
    for(let i=0;i<n;i++){
      const u=(i-(n-1)/2)*gap,m=p.low?6:12;
      p.box(u,3,22,8,14,42,wall);p.box(u,10.4,22,9,1,43,steel);
      p.box(u,-1.7,22,9.6,1.4,44,soot);
      for(const v of [10,31])p.box(u,h*.5+4,v,6,h-8,5.6,wall);
      // The hood over the machinery, bright metal, open toward the sea.
      const hood=Array.from({length:p.low?4:7},(_,k,)=>{const q=k/((p.low?4:7)-1);return Array.from({length:m+1},(_,j)=>{const a=j*PI/m;return [u+(5.6-1.6*q*q)*cos(a),h-2+(10.5-5.6*q*q)*sin(a),4+q*34];});});
      p.skin(hood,cap,1);p.box(u,h-2.6,21,11.4,1.4,35,steel);
      p.box(u,h+1.2,4.4,7.6,3.4,.6,lit,1.6);p.box(u,h+1.2,4.1,8.4,.5,.6,dark);p.lamp(u,h+1,3.2,9,5);
      p.beacon(u,h+10,14,.7,4.4);
      if(i===n-1)continue;
      const y=2+(h-17)*up[i%up.length],mid=u+gap/2,w=gap-8;
      p.box(mid,y+6,18,w,13,2.2,trim);p.box(mid,y+12.8,18,w,1,3.4,steel);p.box(mid,y-.2,18,w,1,3.4,steel);
      const k=p.low?3:6;for(let j=0;j<=k;j++)p.box(mid+(j/k-.5)*(w-1),y+6,16.6,.8,12.6,1,steel);
      for(const e of [-1,1])p.strut(mid+e*w*.42,y+12,18,mid+e*w*.42,h-3,18,.34,dark);
      p.box(mid,h-1.2,24,gap-6,4,5,steel,-1.4);p.box(mid,h+1.2,24,gap-6,.7,6,dark);
    }
  },
  // The bones of a ship. Frames stand where the plating has gone.
  ribs(p,{n=17,len=124,r=25,list=.08}={}){
    const {steel,dark,lit}=p.tone,rust=0x4a2c20,m=p.low?4:8,v=26,wide=x=>r*sin(PI*(.1+.82*x))**.55;
    // x along the keel, a round the turn of the bilge, e which side.
    const at=(x,a,e,R=wide(x))=>{const w=R*sin(min(a,1.5))*(1+.1*a);return [(x-.5)*len+w*.02,R*(1-cos(a))*.98-5+e*w*list,v+e*w];};
    if(p.low)n=round(n*.6);
    for(let i=0;i<n;i++)for(const e of [-1,1]){
      const x=i/(n-1),last=round(m*(.62+.38*abs(sin(i*2.7+(e>0?1.4:0))))*(e>0?.86:1));
      for(let k=0;k<last;k++)p.strut(...at(x,k/m*1.92,e),...at(x,(k+1)/m*1.92,e),2.1-.9*k/m,i%4===1?rust:steel,0,1.4);
    }
    // Keel, bilge stringers and what is left of the deck edge.
    p.box(0,-4.4,v,len,3,4,dark);
    for(const [a,cut] of [[.7,1],[1.15,.8],[1.6,.55]])for(const e of [-1,1])for(let i=0;i<n-1;i++){
      if(i/n>cut&&e>0||(i*7+round(a*10))%9===0)continue;
      p.strut(...at(i/(n-1),a,e),...at((i+1)/(n-1),a,e),.8,rust);
    }
    // Stem post, stern post and a rag of plating that held on.
    p.strut(len*.5,-5,v,len*.5+15,r*1.35,v,3.4,rust,0,2.4);p.strut(-len*.5,-5,v,-len*.5-5,r*.9,v,3.2,rust,0,2.4);
    const plate=Array.from({length:5},(_,i)=>Array.from({length:4},(_,j)=>at(j*.075,i*.4,-1,wide(j*.075)+.9)));
    p.skin(plate,rust,-1,{mode:.75});p.skin(plate,dark,1);
    // The salvors left a lamp on one of her ribs.
    {const [q,y,z]=at(round((n-1)*.3)/(n-1),1.02,-1);p.bulb(q,y+.6,z-1.4,1.1,.7,.7,lit,3.4);p.lamp(q,y+.6,z-1.9,4.6,3);}
  },
  // Half a ship on end, and the superstructure of another awash.
  wreck(p,{h=52}={}){
    const {steel,dark,trim,cap}=p.tone,rust=0x4f3024,lead=0x5a2a22,st=p.low?5:10,rows=p.low?3:6;
    // Bow section standing out of the water at sixty degrees.
    const c=cos(1.04),s=sin(1.04),place=(x,y,z)=>[x*c-y*s,x*s+y*c-9,24+z];
    const side=e=>Array.from({length:rows+1},(_,i)=>Array.from({length:st+1},(_,j)=>{
      const x=j/st,y=i/rows,f=min(1,1.5*(1-x))**.6,g=sqrt(max(0,1-(1-min(1,y*1.6))**2.4));
      return place(x*h*1.25+(x>.7?y*4*(x-.7)*3:0),(y-.5)*20,e*9.6*f*g*(1+.2*x*y));}));
    p.skin(side(-1),rust,-1,{mode:.75});p.skin(side(1),steel,1,{mode:.75});p.skin(side(-1),dark,1);p.skin(side(1),dark,-1);
    const deck=Array.from({length:st+1},(_,j)=>{const x=j/st,f=min(1,1.5*(1-x))**.6*(1+.2*x);return [-1,1].map(e=>place(x*h*1.25+(x>.7?4*(x-.7)*3:0),9.8,e*9.6*f));});
    p.skin(deck,0x3b4247,1);
    for(let i=0;i<3;i++)p.strut(...place(12+i*13,10,0),...place(12+i*13,14,0),6,i%2?trim:steel,0,8);
    p.strut(...place(30,10,0),...place(33,27,0),1.2,cap);p.line(...place(33,27,0),...place(h*1.2,10,0),.18,-2,dark,6);
    for(const e of [-1,1])p.line(...place(h*1.1,6,e*5),14+e*9,-3,6,.34,6,dark,8);
    // Wheelhouse of the second one, down by the stern.
    p.box(-52,4,34,30,15,20,cap,-1.4,1,false,3);p.box(-50,14,34,20,7,17,steel,-1.4,1,false,2);p.box(-49,18.2,34,22,.9,21,dark);
    p.tube(-60,17,34,3.1,11,rust,p.low?8:14,0,2.8);p.strut(-46,17,34,-42,34,34,.8,steel);p.strut(-44.6,28,30,-43,29,38,.4,steel);
    p.beacon(-42,34.6,34,.6,4);
  },
  // Low houses climbing an island, and the light at its point.
  village(p,{n=22,h=20}={}){
    const {cap}=p.tone,seg=p.low?12:26,rnd=p.rng;
    const hill=(u,v)=>{const x=u/58,z=(v-34)/30;return max(0,1-x*x-z*z)**.8*h;};
    const rows=p.low?5:9;
    p.skin(Array.from({length:rows+1},(_,i)=>Array.from({length:seg+1},(_,j)=>{
      const q=1-i/rows,a=j*TAU/seg,k=1+.1*sin(a*3+1)+.06*sin(a*7);
      return [q*62*k*sin(a),-3+(1-q*q)**.8*(h+3)*(1+.06*sin(a*5+i)),34+q*33*k*cos(a)];})),0x3c4338,1,{ring:true});
    for(let i=0;i<(p.low?round(n*.5):n);i++){
      const t=(i+.5)/n,u=(t-.5)*92+4*sin(i*5.1),v=7+((i*37)%23)*1.05,y=hill(u,v)-1.4,w=5+((i*7)%4)*.7,k=[0x9a8f80,0x7f776c,0xa89a84,0x6d6e70][i%4];
      p.box(u,y+2.7,v,w,5,6,k,-1.4);p.box(u,y+6.3,v,w+.9,2.7,6.8,i%3?0x5c3b2e:0x39424a,0,.05,i%2===0);
      if(i%4===0){p.box(u+w*.3,y+7.6,v+1,.9,2.6,.9,0x5c3b2e);if(i%8===0)p.steam(u+w*.3,y+9,v+1,.55,.35,.15,.6);}
      if(i%3===0)p.lamp(u,y+3,v-3.6,2.8,2);
    }
    // The light.
    const u=-52,v=16,s2=p.low?9:18;
    p.tube(u,1,v,9,7,0x4a4f4a,s2,0,6);p.tube(u,17,v,3.3,27,0xb9b4a6,s2,0,2.2);for(const y of [12,22])p.tube(u,y,v,3.45-(y-4)*.04,4.6,0x8a3b2c,s2,0,3.25-(y-4)*.04,false);
    p.tube(u,30.9,v,3.4,.7,0x3a4148,s2);p.tube(u,33,v,1.8,3.6,0xffe2ae,s2,4.4);p.turned(u,v,[[2.5,34.8],[1.7,36.4],[0,37.4]],0x3a4148,s2);
    p.lamp(u,33,v-1,17,10,0xffdca0);
    p.box(20,.6,1,26,3,4,0x6a6a62);p.box(30,.4,-6,4,2.4,14,0x6a6a62);
  },
  // A tower that catches the sun from a field of mirrors.
  mirrors(p,{h=86,rows=5,cols=11}={}){
    const {wall,steel,dark,cap,lit}=p.tone,seg=p.low?8:20;
    p.pier(26,28,1.3,0,40);
    p.tube(0,h/2,54,5.2,h,wall,seg,0,2.9);p.box(0,h+3,54,9,9,9,dark);p.box(0,h+8,54,10,1,10,steel);
    p.bulb(0,h+3,49.3,7.4,6.6,.4,0xdff4ff,7);p.lamp(0,h+3,48.6,26,24,0xbfe6ff);p.lamp(0,h+3,48.4,10,10,0xffffff);
    for(let i=1;i<5;i++)p.tube(0,h*i/5,54,5.2-2.3*i/5+.7,.7,steel,seg);
    p.beacon(0,h+11,54,.8,5);
    for(let j=0;j<rows;j++)for(let i=0;i<(p.low?round(cols*.6):cols);i++){
      const m=p.low?round(cols*.6):cols,u=(i/(m-1)-.5)*(96-j*4),v=2+j*10,a=.55+.1*j,w=7,g=4.6,y=5.4;
      if(abs(u)<9&&v>32)continue;
      const e=[[u-w/2,y-g/2*sin(a),v-g/2*cos(a)],[u+w/2,y-g/2*sin(a),v-g/2*cos(a)],[u+w/2,y+g/2*sin(a),v+g/2*cos(a)],[u-w/2,y+g/2*sin(a),v+g/2*cos(a)]];
      flat(p,[...e].reverse(),0xa9c4d6);flat(p,e,0x39444e);
      p.strut(u,-3,v,u,y-.3,v,.6,steel);
      if(!p.low)p.strut(u-w/2,y,v,u+w/2,y,v,.3,steel);
    }
  },
  // Glass terraces stepping back from the water, with vaulted houses at their feet.
  terraces(p,{steps=6,w=74}={}){
    const {wall,steel,dark,cap,sig}=p.tone;
    p.pier(w+30,72);
    for(let i=0;i<steps;i++){
      const W=w*(1-.13*i),y=1+i*9.4,v=18+i*5.6,d=62-v+4;
      p.box(0,y+4.7,v+d/2,W,8.8,d,i%2?wall:cap,-1.4);p.box(0,y+9.3,v+d/2-1.2,W+1.8,.9,d+3,dark);
      p.box(0,y+10.2,v-2.4,W+1,1.1,.4,steel);p.bulb(0,y+8.6,v-.7,W*.94,.36,.3,sig,1.8);
      if(!p.low)for(let k=0;k<5;k++)p.box((k/4-.5)*W*.92,y+4.8,v-.6,.9,9,1.6,steel);
      if(!p.low)for(let k=0;k<6;k++)p.box((k/5-.5)*W*.8+3,y+10.8,v-.6,5,1.3,1.6,0x2c3a2c);
    }
    p.box(w*.29,steps*4.7+3,24,5,steps*9.4+4,12,steel);p.beacon(w*.29,steps*9.4+6,24);
    const m=p.low?6:12;
    for(const u of [-w*.36,-w*.12,w*.12,w*.36]){
      const vault=Array.from({length:p.low?2:5},(_,k)=>Array.from({length:m+1},(_,j)=>{const a=j*PI/m;return [u+7*cos(a),1.3+8*sin(a),3+k*13/((p.low?2:5)-1)];}));
      p.skin(vault,0x6f8f96,1);for(let k=0;k<(p.low?2:5);k++)for(let j=0;j<m;j++)p.strut(...vault[k][j],...vault[k][j+1],.34,steel);
      p.bulb(u,3.6,2.9,10.4,3,.2,sig,1.12);p.lamp(u,4,2.2,8,4,sig);
    }
  },
  // Polar station: modules on legs, coupled like a train.
  stilts(p,{n=6}={}){
    const {steel,dark,cap,trim,lit}=p.tone,gap=17;
    for(let i=0;i<n;i++){
      const u=(i-(n-1)/2)*gap,big=i===2,w=big?17:13.4,h=big?13:8.6,y=big?14:12,v=26,tint=big?0x9a3527:0x2f5f86;
      const m=p.low?8:16,body=[-1,-.86,-.6,0,.6,.86,1].map(s=>{const k=s===-1||s===1?.72:abs(s)>.8?.93:1;return Array.from({length:m+1},(_,j)=>{const a=j*TAU/m,c=cos(a),q=sin(a),e=(abs(c)**4+abs(q)**4)**-.25;return [u+s*w/2,y+h/2*k*q*e,v+7*k*c*e];});});
      p.skin(body,tint,-1,{ring:true});
      for(const e of [-1,1])for(const g of [-1,1]){p.strut(u+e*w*.32,-3,v+g*6,u+e*w*.32,y-1,v+g*5,1,cap);p.box(u+e*w*.32,-1.6,v+g*6,4.6,1.2,3,steel);}
      p.bulb(u,y+1,v-7.12,w*(big?.62:.42),big?4:1.7,.2,lit,1.7);p.lamp(u,y+.6,v-8,7,4);
      if(i<n-1)p.pipe([[u+w/2-.4,y,v],[u+gap-6.3,y,v]],2.3,dark);
      if(i%2)p.strut(u,y+h/2,v,u,y+h/2+9,v,.36,cap);
    }
    p.ball(44,8,52,9,radome,-.5,PLATE);p.box(44,2,52,16,5,14,steel);
    p.mast(-50,44,4,1.6,-2,62,p.low?12:10,0xb9bdb8,.34,0xa8402c);p.beacon(-50,63,44,.8,5);
    for(let k=0;k<3;k++){const a=k*TAU/3;p.line(-50,58,44,-50+22*sin(a),-1,44+22*cos(a),.16,2,dark,5);}
  },
  // Wind machines. The rotors turn on their own mesh (see `rotors`).
  wind(p,{n=4,h=62,gap=32}={}){
    for(let i=0;i<n;i++){
      const u=(i-(n-1)/2)*gap,v=16+(i%2)*26,H=h*(1-.1*(i%3)),seg=p.low?8:16;
      p.tube(u,-.4,v,5,6,p.tone.pad,seg,0,3.4);p.tube(u,H/2,v,2.1,H,0xa9b0b2,seg,0,1.2);
      p.box(u,H+.8,v+1.6,3,3,7.6,0xb9bec0);p.beacon(u,H+3,v+3,.6,4.4);
      const [x,z]=p.at(u,v-3);p.plumes.rotors?.push({x,y:H+.8,z,r:H*.46,ox:p.ox,oz:p.oz,rate:.5+.13*i});
    }
  },
  // Hardened shelters and a battery on its rails.
  bunkers(p,{n=4}={}){
    const {wall,steel,dark,trim,lit,cap}=p.tone;
    p.pier(n*25+14,62);
    for(let i=0;i<n;i++){
      const u=(i-(n-1)/2)*25,v=22;
      p.box(u,6.6,v,23,11,24,wall,0,.66);p.box(u,12.6,v,16,1.4,22,cap);
      p.box(u,4.8,9.6,11,7.4,1.4,dark);p.box(u,8.8,9.2,12.6,1.3,2,steel);p.bulb(u,8,8.9,9,.4,.3,lit,2.6);
      if(i%2===0){
        // Quad launcher on the roof, trained seaward.
        p.tube(u,14.6,v,3.4,3,steel,p.low?8:14);
        for(const e of [-1,1])for(const g of [0,1])p.strut(u+e*1.7,15.6+g*3.1,v+5,u+e*1.7,22+g*3.1,v-6,2.6,g?cap:steel);
      }else{p.strut(u,13,v,u,25,v,1,steel);p.box(u,26.4,v-1,11,6,1.2,dark);p.box(u,26.4,v-1.7,10,5,.3,steel);p.beacon(u,30.4,v,.6,4);}
      p.lamp(u,7.6,8,8,4);
    }
    // Command block behind, with a phased-array face.
    p.box(0,18,48,46,34,20,wall,0,.62);p.box(0,20,36.6,17,17,3,dark);p.box(0,20,34.9,15,15,.5,steel);
    p.box(0,36,48,30,2,19,cap);p.strut(9,36,48,9,56,48,.8,steel);p.strut(6,50,48,12,50,48,.4,steel);p.beacon(9,57,48,.8,5);
    for(const e of [-1,1])p.bulb(e*13,30,38.4,7,.9,.3,lit,1.8);
  },
  // Windowless data blocks: fins, one seam of light, chillers on the roof.
  servers(p,{hs=[44,62,36,52],w=21}={}){
    const {wall,steel,dark,cap,sig}=p.tone,n=hs.length,gap=w+4.6;
    p.pier(n*gap+14,60);
    hs.forEach((h,i)=>{
      const u=(i-(n-1)/2)*gap,v=10+(i%2)*12,d=30,col=i%2?wall:cap;
      p.box(u,h/2+1,v+d/2,w,h,d,col);
      const m=p.low?5:11;for(let k=0;k<m;k++)p.box(u+(k/(m-1)-.5)*(w-1.4),h/2+1.6,v-.6,.56,h*.94,1.7,steel);
      p.box(u,h*.5+1,v-.12,w*.98,h*.98,.3,dark);
      p.bulb(u+(i%2?-1:1)*w*.30,h*.5+1,v-.5,.5,h*.86,.3,sig,2.6);p.lamp(u+(i%2?-1:1)*w*.30,h*.5,v-1.6,3,h*.4,sig);
      p.box(u,h*.72,v-1.7,w+.8,1.5,.6,cap);p.box(u,h+1.5,v+d/2,w+1,1.3,d+1,dark);
      for(let k=0;k<(p.low?2:3);k++)for(const g of p.low?[0]:[-1,1]){p.box(u+(k-(p.low?.5:1))*6,h+3.8,v+d/2+g*6,5,3.2,6,steel);p.tube(u+(k-(p.low?.5:1))*6,h+5.7,v+d/2+g*6,2,.7,soot,p.low?6:12);}
      if(i%2===0)p.steam(u,h+6,v+d/2,3.2,.45,0,.6);
      if(i<n-1)p.box(u+gap/2,h*.3+6,v+14,8,3.4,5,steel,-1.4);
    });
    p.beacon(gap*.5-gap*(n-1)/2+gap*.5,max(...hs)+4,25,.8,5);
  },
  // Slag heaps, the stacker over them and the conveyor that never stops.
  heaps(p,{n=4,h=27}={}){
    const {steel,dark,trim,lit}=p.tone,rows=p.low?4:8,seg=p.low?12:28;
    p.pier(n*31+16,74);
    for(let i=0;i<n;i++){
      const u=(i-(n-1)/2)*31,v=40+(i%2)*8,H=h*(1-.24*((i*2)%3)/2),R=H*1.12,a0=i*2.1;
      const slope=(a,q,out=0)=>{const e=1+.07*sin(a*4+a0)+.05*sin(a*9+a0*2)*q;return [u+(R*q*e+out)*sin(a),1+H*(1-q)*(.94+.06*cos(a*3))+out,v+(R*.94*q*e+out)*cos(a)];};
      p.skin(Array.from({length:rows+1},(_,k)=>Array.from({length:seg+1},(_,j)=>{
        const q=1-k/rows,at=slope(j*TAU/seg,q);if(k===rows)at[1]-=.8;return at;})),i%2?0x2a211d:0x352a24,1,{ring:true});
      p.steam(u,H*.9,v,3.4,.55,.35,.55);
      // Where the crust has slipped the slag still glows.
      if(!p.low)for(const [da,q,w,t] of [[-.86,.74,.05,.030],[-.30,.46,.07,.022],[.34,.63,.04,.036],[.92,.55,.06,.020]]){
        const a=PI+da+.2*sin(a0*3);
        flat(p,[slope(a-w,q+t,.14),slope(a+w,q+t*.6,.14),slope(a+w*.4,q-t,.14),slope(a-w*.7,q-t*.7,.14)],0xff5a1c,1.5);
      }
    }
    const len=n*31+4;
    for(const e of [-1,1])p.strut(-len/2,17,9+e*1.6,len/2,30,9+e*1.6,.5,trim);
    p.strut(-len/2,18.4,9,len/2,31.4,9,3,steel,0,2.2);
    for(let i=0;i<=(p.low?4:9);i++){const t=i/(p.low?4:9),u=(t-.5)*len;for(const e of [-1,1])p.strut(u+e*2.6,0,9,u,16.4+13*t,9,.6,trim);}
    p.box(len/2-3,34,10,11,9,10,steel,-4);p.beacon(len/2-3,40,10);
    // Stacker: slewing boom and its counterweight.
    p.strut(-10,0,16,-10,34,16,3.4,trim);p.strut(-10,33,16,14,40,42,1.7,trim,0,2.2);p.strut(-10,33,16,-24,31,4,1.7,trim,0,2.2);p.box(-25,30,3,6,5,5,dark);
    p.strut(-10,34,16,-10,46,16,1,trim);p.strut(-10,46,16,14,41,42,.34,dark);p.strut(-10,46,16,-24,32,4,.34,dark);
    p.lamp(-10,34,14,8,5);p.bulb(-10,34,13.8,3,1.4,.3,lit,2.6);
  },
  // Chapter 27 keeps the old boiler houses: they belong to its yard.
  boilers(p,{n=5,h=38}={}){
    const {wall,steel,dark,trim,cap,lit}=p.tone;
    for(let i=0;i<n;i++){
      const u=(i-(n-1)/2)*25,v=14+((i*17)%5)*7,H=h*(.62+.5*abs(sin(i*2.4+.6))),w=15+(i*5)%7,top=H-2;
      p.box(u,H/2-2,v,18,H,w,i%2?steel:wall,0,.91);p.box(u,top+.4,v,18.6,.8,w+.7,cap);p.box(u-1,top+2,v+3,11,3.4,w*.56,steel,0,.7);
      const y=top-min(5,H*.2),f=v-w/2;
      p.box(u,y,f,14,3.6,3.8,dark);p.box(u,y+1.9,f-.3,15,.5,4.2,cap);p.box(u,y-1.8,f,15,.6,4.2,trim);
      for(let k=-3;k<=3;k++)if((i*11+k+31)%7>1)p.bulb(u+k*1.8,y+.3,f-1.95,1.4,.9,.14,(i*7+k+13)%4?0xffbc74:0x93cbee,52);
      p.lamp(u,y+.3,f-2.4,10,3);
      p.chimney(u+(i%2?4:-4),v+w*.18,14,2.1,{y:top,top:1.5,bands:1,smoke:.7});
      for(const e of p.low?[]:[-1,1])p.tube(u+e*7.7,top*.47,f+.9,.6,top*.94,e>0?trim:cap,8);
    }
  },
  // Launch-loop anchor: a block the size of a hill and the cables that leave it for the sky.
  anchor(p,{h=34,reach=150}={}){
    const {wall,steel,dark,trim,cap,lit,sig}=p.tone;
    p.pier(96,70);
    p.box(0,h/2,38,70,h,46,wall,0,.62);p.box(0,h+1,38,44,3,40,cap);p.box(0,h*.3,15.6,62,1.2,1.4,steel);
    for(const e of [-1,0,1]){
      const u=e*13;
      p.tube(u,h+6,32,5,9,steel,p.low?10:20,0,3.8);p.tube(u,h+11.2,32,4.4,1.6,trim,p.low?10:20);
      p.pipe([[u,h+8,32],[u*1.1,h+reach*.5,46],[u*1.24,h+reach,70]],1.1,dark,p.low?5:9);
      for(let k=1;k<(p.low?3:6);k++){const t=k/6,y=h+8+(reach-8)*t;p.tube(u*(1+.24*t),y,32+38*t*t,1.9,1.6,trim,8);p.beacon(u*(1+.24*t),y+1.8,31+38*t*t,.6,4.6);}
      p.bulb(u,h+3.2,26.6,6,1,.3,sig,3);p.lamp(u,h+4,26,9,5,sig);
    }
    // Stay blocks and the chain to each of them.
    for(const e of [-1,1]){
      p.box(e*41,7,20,15,14,19,steel,0,.7);
      const m=p.low?5:11;for(let k=0;k<m;k++){const t=(k+.5)/m;p.box(e*(38-16*t),13+(h-12)*t,20+6*t,k%2?1.2:3,3.2,k%2?3:1.2,dark);}
    }
    for(let i=0;i<3;i++)p.box((i-1)*20,5.4,14,9,8,2,dark);p.bulb(0,10.4,13.8,50,.5,.3,lit,2);
  }
};
// A face through four corners, given counter-clockwise from the front.
function flat(p,q,tint,mode=0){
  const w=q.map(([u,y,v])=>{const [x,z]=p.at(u,v);return [x,y,z];});if(p.hand<0)w.reverse();
  const m=(i,j)=>[0,1,2].map(k=>(w[i][k]+w[j][k])/2),lo=m(0,1),hi=m(2,3),c=[0,1,2].map(k=>(lo[k]+hi[k])/2);
  const U=[0,1,2].map(k=>w[1][k]-w[0][k]),t=[0,1,2].map(k=>w[2][k]-w[3][k]),L=hypot(...U);
  if(L<1e-4){const R=t.map(k=>k);p.b.face(...c,...R,...[0,1,2].map(k=>hi[k]-lo[k]),tint,mode,1);return;}
  p.b.face(...c,...U,...[0,1,2].map(k=>hi[k]-lo[k]),tint,mode,hypot(...t)/L);
}
// A clock of opal glass in an iron ring: the hours and the hands stand dark against it.
function clock(p,u,y,v,r,lit,iron){
  const at=(q,a,out)=>[u+q*r*sin(a),y+q*r*cos(a),v-out];
  disc(p,u,y,v+.12,r*1.16,iron);disc(p,u,y,v,r,lit,1.35,true);
  for(let i=0,m=p.low?4:12;i<m;i++){const a=i*TAU/m,main=i%(m/4)===0;p.strut(...at(main?.70:.80,a,.12),...at(.95,a,.12),main?r*.085:r*.045,iron,0,.12);}
  for(const [a,q,w] of [[-.32,.86,.055],[2.02,.56,.085]])p.strut(...at(-.14,a,.24),...at(q,a,.24),r*w,iron,0,.12);
}
// A round plate facing the water.
function disc(p,u,y,v,r,tint,mode=0,opal=false){
  const seg=p.low?8:24;
  p.skin([Array.from({length:seg+1},(_,j)=>[u+r*sin(j*TAU/seg),y+r*cos(j*TAU/seg),v]),Array.from({length:seg+1},()=>[u,y,v])],tint,1,{ring:true,mode,opal});
}
