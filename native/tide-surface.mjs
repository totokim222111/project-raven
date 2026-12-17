// Salt, scale, ochre and signal glass. Metres in world space. Vertex colours are linear.
import * as T from 'three';
import {boardLight} from './court-material.mjs';
import {berthFinish,brine,movingShadows} from './quay-skin.mjs';
const V=()=>new T.Vector3(),a=V(),b=V(),c=V(),u=V(),v=V(),n=V(),p=V(),s=V(),rgb=new T.Color();
const PI=Math.PI;
export function sequence(seed=3105){
  let x=seed>>>0;
  return ()=>{x=Math.imul(x,1664525)+1013904223>>>0;return x/4294967296;};
}
let lookup;
export function fieldMap(){
  if(!lookup){
    lookup=new T.TextureLoader().load(new URL('../../assets/flight/tide/field.png',import.meta.url).href);
    lookup.wrapS=lookup.wrapT=T.RepeatWrapping;lookup.anisotropy=2;
  }
  return lookup;
}
// One indexed draw for an entire rigid subassembly, including its lights. The
// basis accepts a slant and a taper, so the profile survives even on headset.
export class Plates{
  constructor(detail=-1){
    this.detail=detail;this.bevels=detail>0?480:58;
    this.vertices=[];this.tex=[];this.normals=[];this.paint=[];this.index=[];
  }
  point(x,y,z,r,g,b,mode,dx,dy,w,h){
    this.vertices.push(x,y,z);this.normals.push(n.x,n.y,n.z);
    this.tex.push(dx,dy,w,h);this.paint.push(r,g,b,mode);
  }
  face(x,y,z,ux,uy,uz,vx,vy,vz,tint,mode=0,taper=1){
    u.set(ux,uy,uz);v.set(vx,vy,vz);n.crossVectors(u,v).normalize();
    const w=u.length(),h=v.length(),i=this.vertices.length/3,{r,g,b}=rgb.set(tint);
    const ax=ux*.5,ay=uy*.5,az=uz*.5;
    const x0=x-vx*.5,y0=y-vy*.5,z0=z-vz*.5,x1=x+vx*.5,y1=y+vy*.5,z1=z+vz*.5;
    this.point(x0-ax,y0-ay,z0-az,r,g,b,mode,0,0,w,h);
    this.point(x0+ax,y0+ay,z0+az,r,g,b,mode,w,0,w,h);
    this.point(x1+ax*taper,y1+ay*taper,z1+az*taper,r,g,b,mode,w,h,w,h);
    this.point(x1-ax*taper,y1-ay*taper,z1-az*taper,r,g,b,mode,0,h,w,h);
    this.index.push(i,i+1,i+2,i,i+2,i+3);return this;
  }
  // A chamfered solid with six flat faces, twelve bevel strips and eight
  // closed corner triangles. Trim inside the surveyed collision envelope.
  // X, Y and Z are full-length local axes, including the girder orientation.
  bevel(x,y,z,X,Y,Z,radius,tint,mode,lean=0,taper=1){
    const axes=[X,Y,Z],size=axes.map(q=>Math.hypot(...q));
    const edge=size.map(v=>.5-radius/v);
    const {r,g,b}=rgb.set(tint);
    const vector=(i,offset,j,d,k,e)=>{
      const w=[0,0,0];w[i]=offset;w[j]=d;w[k]=e;
      const h=w[1];w[0]*=1+(h+.5)*(taper-1);
      return new T.Vector3(x+X[0]*w[0]+Y[0]*h+Z[0]*w[2]+lean*h,
        y+X[1]*w[0]+Y[1]*h+Z[1]*w[2],z+X[2]*w[0]+Y[2]*h+Z[2]*w[2]);
    };
    const normal=new T.Vector3(),ac=new T.Vector3();
    const patch=(corners,axis,sign,w,h,strip=false)=>{
      const start=this.vertices.length/3;
      normal.subVectors(corners[1],corners[0]).cross(ac.subVectors(corners[2],corners[0])).normalize();
      const flip=normal.dot(ac.fromArray(axes[axis]))*sign<0;
      if(flip)normal.negate();
      for(let i=0;i<corners.length;i++){
        const q=corners[i];
        n.copy(normal);
        if(strip){
          // A rolled lip catches a narrow highlight at grazing angles.
          const h=i===0||i===3?axis:(axis+1)%3;
          const tangent=ac.fromArray(axes[h]).normalize();
          n.addScaledVector(tangent,Math.sign(tangent.dot(n))*.37).normalize();
        }
        this.point(q.x,q.y,q.z,r,g,b,mode,i===1||i===2?w:0,i>=2?h:0,w,h);
      }
      for(let j=1;j+1<corners.length;j++)
        this.index.push(start,start+j+(flip?1:0),start+j+(flip?0:1));
    };
    for(let i=0;i<3;i++){
      const j=(i+1)%3,k=(i+2)%3;
      for(const si of [-1,1]){
        const outer=.5*si,near=edge[i]*si;
        const face=(a,b)=>vector(i,outer,j,a*edge[j],k,b*edge[k]);
        // On upright walls, keep the second texture coordinate vertical.
        const vertical=k===1||i===1;
        patch([face(-1,-1),vertical?face(1,-1):face(-1,1),face(1,1),vertical?face(-1,1):face(1,-1)],
          i,si,size[vertical?j:k]-2*radius,size[vertical?k:j]-2*radius);
        for(const sj of [-1,1]){
          const outerJ=.5*sj,innerJ=edge[j]*sj;
          const a=side=>vector(i,outer,j,innerJ,k,side*edge[k]);
          const b=side=>vector(i,near,j,outerJ,k,side*edge[k]);
          patch([a(-1),b(-1),b(1),a(1)],i,si,radius*Math.SQRT2,size[k]-2*radius,true);
          if(i===0)for(const sk of [-1,1])
            patch([a(sk),b(sk),vector(i,near,j,innerJ,k,.5*sk)],i,si,radius,radius);
        }
      }
    }
    return this;
  }
  edgeSize(w,h,d){
    if(this.detail<0||this.bevels<=0)return 0;
    const slim=Math.min(w,h,d),wide=Math.max(w,h,d);
    if(slim<(this.detail?.17:.85)||wide<(this.detail?1.66:6.4))return 0;
    this.bevels--;
    return Math.min(.46,.19*slim,.022*wide+.018);
  }
  box(x,y,z,w,h,d,tint,mode=0,turn=0,lean=0,taper=1){
    const si=Math.sin(turn),co=Math.cos(turn),xx=w*co,zz=-w*si,dx=d*si,dz=d*co;
    const radius=mode<=1&&taper>.38?this.edgeSize(w*Math.min(1,taper),h,d):0;
    if(radius)return this.bevel(x,y,z,[xx,0,zz],[0,h,0],[dx,0,dz],radius,tint,mode,lean,taper);
    const fh=lean*.5,f=(taper-1)*.5,off=(1+taper)*.25;
    this.face(x+dx*.5,y,z+dz*.5,xx,0,zz,lean,h,0,tint,mode,taper);
    this.face(x-dx*.5,y,z-dz*.5,-xx,0,-zz,lean,h,0,tint,mode,taper);
    this.face(x+xx*off,y,z+zz*off,-dx,0,-dz,lean+xx*f,h,zz*f,tint,mode);
    this.face(x-xx*off,y,z-zz*off,dx,0,dz,lean-xx*f,h,-zz*f,tint,mode);
    this.face(x+fh,y+h*.5,z,xx*taper,0,zz*taper,-dx,0,-dz,tint,mode);
    this.face(x-fh,y-h*.5,z,xx,0,zz,dx,0,dz,tint,mode);
    return this;
  }
  beam(ax,ay,az,bx,by,bz,width,tint,mode=0,depth=width){
    a.set(ax,ay,az);b.set(bx,by,bz);b.sub(a);
    if(b.lengthSq()<1e-6)return this;
    c.copy(b).normalize();
    const ref=Math.abs(c.z)>.9?[1,0,0]:[0,0,1];
    p.set(...ref).cross(c).normalize().multiplyScalar(width);
    s.crossVectors(p,c).normalize().multiplyScalar(depth);
    a.addScaledVector(b,.5);
    const radius=mode<=1?this.edgeSize(width,b.length(),depth):0;
    if(radius)return this.bevel(a.x,a.y,a.z,p.toArray(),b.toArray(),s.toArray(),radius,tint,mode);
    for(const m of [1,-1]){
      this.face(a.x+s.x*m*.5,a.y+s.y*m*.5,a.z+s.z*m*.5,p.x*m,p.y*m,p.z*m,b.x,b.y,b.z,tint,mode);
      this.face(a.x-p.x*m*.5,a.y-p.y*m*.5,a.z-p.z*m*.5,s.x*m,s.y*m,s.z*m,b.x,b.y,b.z,tint,mode);
      // A severed girder ends in a solid web. Fine continuous cable
      // segments share end faces and do not need additional geometry.
      if(Math.max(width,depth)>=.18)
        this.face(a.x+b.x*m*.5,a.y+b.y*m*.5,a.z+b.z*m*.5,-p.x*m,-p.y*m,-p.z*m,s.x,s.y,s.z,tint,mode);
    }
    return this;
  }
  line(ax,ay,az,bx,by,bz,width,sag,tint,steps=12){
    let x=ax,y=ay,z=az;
    for(let i=1;i<=steps;i++){
      const t=i/steps,X=ax+(bx-ax)*t,Y=ay+(by-ay)*t-4*sag*t*(1-t),Z=az+(bz-az)*t;
      this.beam(x,y,z,X,Y,Z,width,tint);x=X;y=Y;z=Z;
    }
    return this;
  }
  tube(x,y,z,rad,h,tint,segments=12,mode=0,end=rad,cap=true){
    const fillet=cap&&mode<=1&&this.detail>=0&&this.bevels>0&&Math.min(rad,end)>(this.detail?.69:4)&&h>(this.detail?.41:3)?
      Math.min(.31,.16*h,.096*Math.min(rad,end)):0;
    if(fillet){
      this.bevels-=this.detail?2:5;
      segments=Math.max(segments,this.detail?Math.min(40,12+Math.floor(rad*2)):12);
    }
    for(let i=0;i<segments;i++){
      const q=(i+.5)*2*PI/segments,si=Math.sin(q),co=Math.cos(q),l=Math.cos(PI/segments);
      const w=rad*2*Math.sin(PI/segments),d=(rad+end)*l*.5;
      const halfAngle=Math.sin(PI/segments);
      const wallStart=this.normals.length;
      this.face(x+d*si,y,z+d*co,w*co,0,-w*si,(end-rad)*l*si,h-2*fillet,(end-rad)*l*co,tint,mode,end/rad);
      if(fillet){
        const slope=(rad-end)*l/(h-2*fillet);
        const f=1/Math.sqrt(1+slope*slope);
        for(let j=0;j<4;j++){
          const sign=j===1||j===2?1:-1,id=wallStart+3*j;
          this.normals[id]=f*(si*l+sign*co*halfAngle);
          this.normals[id+1]=f*slope;
          this.normals[id+2]=f*(co*l-sign*si*halfAngle);
        }
        for(const side of [-1,1]){
          const R=side>0?end:rad,L=side>0?R:R-fillet;
          const mid=(R-fillet*.5)*l,W=2*halfAngle*L;
          this.face(x+mid*si,y+side*(h-fillet)*.5,z+mid*co,W*co,0,-W*si,
            -side*fillet*l*si,fillet,-side*fillet*l*co,tint,mode,(L-side*fillet)/L);
        }
      }
      // Two true triangles use the same triangle budget as the old
      // degenerate top quad. A drum stays closed from either direction.
      if(cap){
        const {r,g,b}=rgb,half=Math.sin(PI/segments);
        for(const side of [-1,1]){
          const R=(side>0?end:rad)-fillet;
          if(R<=0)continue;
          const x0=x+R*l*si,z0=z+R*l*co,Y=y+side*h*.5,d=R*half*side;
          const k=this.vertices.length/3;
          n.set(0,side,0);
          this.point(x0-d*co,Y,z0+d*si,r,g,b,mode,0,0,R*2*half,R*l);
          this.point(x0+d*co,Y,z0-d*si,r,g,b,mode,R*2*half,0,R*2*half,R*l);
          this.point(x,Y,z,r,g,b,mode,R*half,R*l,R*2*half,R*l);
          this.index.push(k,k+1,k+2);
        }
      }
    }
    return this;
  }
  mesh(parent,material,name){
    const g=new T.BufferGeometry();
    for(const [key,data,size] of [['position',this.vertices,3],['normal',this.normals,3],['plates',this.tex,4],['alloy',this.paint,4]])
      g.setAttribute(key,new T.Float32BufferAttribute(data,size));
    g.setIndex(this.index);g.computeBoundingSphere();
    const mesh=new T.Mesh(g,material);mesh.name=name;parent.add(mesh);return mesh;
  }
}
const common=/*glsl*/`
uniform sampler2D field;
#ifdef LAUNCH_LANE
uniform vec3 launchLane;
#endif
uniform vec3 waterLight,air,skyLight,sunDir,portLight,lantern,spot;
uniform float time,fog,signal,wet,flash;
varying vec3 wp;
float sat(float x){return clamp(x,.0,1.);}
float pow3(float x){float v=max(.0,x);return v*v*v;}
float pow4(float x){float v=max(.0,x);v*=v;return v*v;}
float pow8(float x){float v=max(.0,x);v*=v;v*=v;return v*v;}
float pow9(float x){float v=max(.0,x);float v2=v*v,v4=v2*v2;return v4*v4*v;}
vec3 haze(vec3 rgb,vec3 dir,float depth,float height){
  float local=exp(-max(0.,height)*.040);
  float optical=max(.0,depth-7.)*fog;
  float weight=1.-exp(-optical*(.65+local*.81));
  float scatter=pow9(dot(dir,sunDir));
  return mix(rgb,air*(.83+local*.34)+waterLight*scatter*.68,weight);
}
float power(float x,float e){return pow(max(.0,x),e);}
`;
const whole=/*glsl*/`
varying vec3 wp;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;
}
`;
const platesVertex=/*glsl*/`
attribute vec4 plates,alloy;
varying vec4 tile,metal;
varying vec3 wp,normalW,rest;
void main(){
  #ifdef USE_INSTANCING
    mat4 m=modelMatrix*instanceMatrix;
    vec4 w=m*vec4(position,1.);
    vec3 nScale=vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz));
    wp=w.xyz;rest=w.xyz;
    normalW=normalize(mat3(m)*(normal/max(nScale,vec3(1e-6))));
  #else
    vec4 w=modelMatrix*vec4(position,1.);
    wp=w.xyz;rest=position;
    normalW=normalize(mat3(modelMatrix)*normal);
  #endif
  #ifdef USE_INSTANCING_COLOR
    metal=vec4(alloy.rgb*(alloy.w>1.?vec3(1.):instanceColor),alloy.w);
  #else
    metal=alloy;
  #endif
  tile=plates;
  gl_Position=projectionMatrix*viewMatrix*w;
  #ifdef MOBILE
    // Insets and lamp faces can quantize to the same depth as the steel behind
    // them. Pull only emissive faces forward by up to four D24 units. Cap the
    // view-space shift at long range so lights stay behind other buildings.
    if(metal.w>1.&&gl_Position.w>0.)gl_Position.z-=min(4.*1.1921e-7*gl_Position.w,.016/max(.24,gl_Position.w));
  #endif
}
`;
const platesFragment=common+brine+boardLight+/*glsl*/`
#ifdef COLLARS
uniform vec3 collarLight;
#endif
#ifdef QUAY_VIEW
uniform sampler2D harborView;
uniform float viewReady;
vec3 portScene(vec3 r,float rough){
  float lod=.7+rough*3.8;
  vec2 panel=vec2(.5+atan(r.x,-r.z)*.159154943,.5+asin(clamp(r.y,-1.,1.))*.318309886);
  vec2 pad=exp2(ceil(lod))*.55/vec2(256.,128.);
  vec2 uv=.5*clamp(panel,pad,1.-pad);
  vec2 blend=smoothstep(vec2(-48.,-65.),vec2(48.,35.),wp.xz);
  #ifdef MOBILE
    vec3 a=textureLod(harborView,uv,lod+.36).rgb;
  #else
    vec3 a=mix(mix(textureLod(harborView,uv,lod).rgb,
                   textureLod(harborView,uv+vec2(.5,0.),lod).rgb,blend.x),
               mix(textureLod(harborView,uv+vec2(0.,.5),lod).rgb,
                   textureLod(harborView,uv+vec2(.5),lod).rgb,blend.x),blend.y);
  #endif
  return 4.*a*a*viewReady;
}
#endif
#ifdef BERTH_LIGHT
uniform sampler2D berthLight;
uniform float berthBlend;
uniform vec2 berthSpan;
float receives(vec2 coord,float threshold){
  float height=dot(texture2D(berthLight,coord).rg,vec2(127.5,.498046875));
  return 1.-smoothstep(threshold,threshold+.28,height);
}
vec2 shelter(vec3 p,vec3 normal){
  vec2 span=vec2(320.,berthSpan.y);
  vec2 xz=p.xz+vec2(0.,berthSpan.x);
  vec2 w=(xz+.31*normal.xz)/span+.5;
  vec4 deckSample=texture2D(berthLight,w);
  float ao=deckSample.b;
  ao=mix(ao,1.,smoothstep(.0,4.9,p.y));
  // Re-project receivers of any elevation onto the deck along the sun.
  vec2 q=(xz-p.y*sunDir.xz/sunDir.y)/span+.5;
  float y=p.y+mix(.33,.068,max(0.,dot(sunDir,normal)));
  #ifdef MOBILE
    // A flat apron reads both AO and filtered visibility in the same tap.
    // Raised machinery must still compare its own depth along the sun ray.
    float light=abs(p.y)<.095&&normal.y>.975 ?
      clamp((deckSample.a*255.-128.)/127.,0.,1.) : receives(q,y+.19);
  #else
    vec2 d=vec2(.89,.27)/2048.;
    float light=receives(q,y)*.29;
    light+=.1775*(receives(q+d,y)+receives(q-d,y)+receives(q+vec2(d.y,-d.x),y)+receives(q+vec2(-d.y,d.x),y));
  #endif
  vec2 fade=smoothstep(vec2(.477),vec2(.5),abs(q-.5));
  light=mix(light,1.,max(fade.x,fade.y));
  vec2 margin=smoothstep(vec2(.4),vec2(.48),abs(w-.5));
  float blend=berthBlend*(1.-max(margin.x,margin.y))*smoothstep(-.23,.02,p.y);
  return mix(vec2(1.),vec2(.255+.745*ao,.096+.904*light),blend);
}
#endif
varying vec4 tile,metal;
varying vec3 normalW,rest;
void main(){
  vec3 delta=wp-cameraPosition;
  float depth=length(delta);
  vec3 dir=delta/depth;
  vec3 m=metal.rgb,N=normalize(normalW);
  float mode=metal.w;
  if(mode>1.){
    vec3 lit=m*(mode>20.?mix(.025,mode-20.,signal):mode);
    if(mode>50.5&&mode<52.5){
      // Ribbed glass, gasket and individually spaced bulbs. Average the
      // small features into one light before they fall below a pixel.
      vec2 st=tile.xy/max(tile.zw,vec2(.001));
      float span=mode<51.5?4.:2.;
      float detail=1.-smoothstep(.075,.34,max(fwidth(st.x)*span,fwidth(st.y)));
      vec2 lens=abs(st-.5);
      float gasket=1.-smoothstep(.38,.48,max(lens.x,lens.y));
      float bulb=1.-smoothstep(.16,.47,abs(fract(st.x*span)-.5));
      float hot=(.34+3.75*bulb*exp(-9.*lens.y*lens.y))*gasket;
      lit=mix(.017*skyLight+(m+.058)*mix(1.69,hot,detail),m*.038,step(.85,abs(N.y)));
    }
    gl_FragColor=vec4(haze(lit,dir,depth*.69,wp.y),1.);
  }else{
    vec3 axis=abs(N);
    vec2 uv=axis.y>.65?rest.xz:(axis.x>axis.z?rest.zy:rest.xy);
    vec4 dirt=texture2D(field,uv*.061);
    #ifdef LAUNCH_LANE
    // Filter in surface space. No extra geometry or coplanar decals in stereo.
    if(mode< -30.&&N.y>.92){
      vec2 road=rest.xz-launchLane.xy;
      float x=abs(road.x),along=-road.y;
      vec2 span=fwidth(road);
      float aa=max(.018,max(span.x,span.y)*.65);
      float zone=smoothstep(-9.,-6.,along)*(1.-smoothstep(26.,29.,along));
      float rail=abs(x-5.43),track=abs(x-4.34);
      float wear=smoothstep(.19,.66,.6*dirt.r+.5*dirt.a);
      float seam=1.-smoothstep(.08,.11+aa,abs(rail-.41));
      float ink=1.-smoothstep(.09,.12+aa,track);
      float ticks=1.-smoothstep(.32,.37+aa,abs(mod(road.y+.3,4.)-2.));
      float slash=1.-smoothstep(.41,.45+aa,abs(mod(road.y+x*.65,2.08)-1.04));
      float bars=slash*(1.-smoothstep(.32,.36+aa,rail));
      float stop=1.-smoothstep(.14,.18+aa,abs(abs(along-15.3)-.49));
      float pigment=max(max(bars,ink),stop*(1.-step(4.45,x)));
      float rim=max(seam,ticks*(1.-smoothstep(.48,.52+aa,track)));
      float fade=zone*(1.-smoothstep(.085,.53,aa));
      m*=1.-fade*.58*(1.-smoothstep(.43,.66,rail));
      vec3 varnish=mix(vec3(.77,.32,.049),vec3(.49,.17,.086),launchLane.z);
      m=mix(m,mix(varnish,vec3(.64,.64,.52),rim),max(rim,pigment)*fade*(.26+.67*wear));
    }
    #endif
    vec2 gap=min(tile.xy,tile.zw-tile.xy);
    float bevel=min(gap.x,gap.y);
    float edge=1.-smoothstep(.0,.037,bevel);
    float rise=smoothstep(-.4,.92,N.y);
    #ifdef BREAKWATER
    vec4 patina=texture2D(field,uv*.0127);
    vec2 finish=deckSkin(m,N,mode,tile,rest,dirt,patina,edge,depth,1.);
    #endif
    float key=max(.0,dot(N,sunDir));
    vec2 visibility=vec2(1.);
    #ifdef BERTH_LIGHT
      visibility=shelter(wp,N);
    #endif
    #ifdef BREAKWATER
    float occluder=movingShade(wp);
    visibility.y*=occluder;
    visibility.x*=.74+.26*occluder;
    #endif
    key*=visibility.y;
    float gloss=.0,paint=0.;
    vec3 lamp=lantern-wp;
    float distance2=dot(lamp,lamp);
    vec3 side=spot-wp;
    float nearSide=dot(side,side);
    vec3 R=reflect(dir,N);
    float fresnel=pow4(1.+dot(N,dir));
    float rib=.0;
    float stain=dirt.b*(1.-.64*rise)+dirt.g*.34;
    float grit=dirt.a;
    #ifndef MOBILE
      vec4 small=texture2D(field,uv*.248);
      #ifdef BREAKWATER
    vec4 large=patina;
    #else
    vec4 large=texture2D(field,uv*.0127);
    #endif
      float broken=smoothstep(.76,.9,large.g*.66+dirt.r*.38+small.g*.28);
      vec2 footprint=fwidth(tile.xy);
      float fine=1.-smoothstep(.012,.146,max(footprint.x,footprint.y));
      float joint=1.-smoothstep(.0,.023,abs(fract(tile.x*.345+.5)-.5));
      float bolt=1.-smoothstep(.016,.027,length(vec2(min(gap.x,gap.y)-.087,mod(max(gap.x,gap.y)+.071,.533)-.266)));
      float pressed=1.-smoothstep(.005,.012,abs(min(gap.x,gap.y)-.109));
      rib=fine*(.53*bolt+.28*pressed+joint*.27*step(4.,tile.z));
      stain=stain*.69+large.r*.34+small.b*.19+broken*.12;
      grit=mix(dirt.a,small.a,.56);
      m*=mix(.64,1.31,large.r);
      m=mix(m,vec3(.099,.041,.022),broken*smoothstep(.44,.79,dirt.b)*(mode< -30.?.09:.41));
      #ifdef BREAKWATER
    rib*=mode< -30.?.05:.87;
    #endif
    if(mode<-.5&&mode> -8.&&abs(normalW.y)<.47){
      bool plant=mode< -3.;
      vec2 spacing=plant?vec2(.54,.242):vec2(.41,.834);
      vec2 path=tile.xy*spacing,room=floor(path),pane=fract(path);
      float curtain=plant?step(.34,fract((room.y+.02)*.335+.12))*step(.19,fract((room.x+1.)*.143)):1.;
      float anti=max(.01,min(.23,.67*fwidth(path.x)));
      float frame=smoothstep(.047-anti,.071+anti,min(pane.x,1.-pane.x));
      float high=plant?.61:.77;
      frame*=smoothstep(.178,.244,pane.y)*(1.-smoothstep(high-.054,high,pane.y))*curtain;
      vec4 suites=texture2D(field,(room+floor(tile.zw*.481)+.5)*.107);
      float brightness=smoothstep(.527,.771,suites.g*.63+suites.b*.37+.064);
      vec3 transom=mix(vec3(.032,.043,.045),skyLight*.119,sat(R.y+.45));
      transom*=.57+1.18*suites.r;
      float sash=smoothstep(.05,.117,abs(pane.x-.53));
      float upper=smoothstep(.218,high,pane.y);
      m=mix(m,transom*(.42+.58*sash),frame*.88);
      m*=1.-.37*curtain*step(high,pane.y)*(1.-smoothstep(high,high+.073,pane.y));
      paint=frame*brightness*(.48+.52*sash)*(.47+.53*upper)*(.57+1.51*suites.b);
    }
    #endif
    float pit=smoothstep(.46,.84,stain);
    float water=smoothstep(-.24,.65,wp.y);
    float streak=smoothstep(.63,.89,stain);
    float damp=wet*(.62+.38*rise)*smoothstep(.31,.71,dirt.r*.53+grit*.47);
    m*=1.28-.37*pit-.17*damp-.44*rib+.344*(grit-.5);
    m=mix(m,vec3(.111,.053,.03),streak*.45*(1.-rise));
    m+=vec3(.048,.055,.058)*edge*(.27+.89*grit);
    #ifdef FROST
      // Snow settles on the lee side of the ties and in the corners of
      // service roads. Leave traffic-worn tracks and yellow signals legible.
      vec2 drift=texture2D(field,rest.xz*vec2(.037,.011)+.257).rg;
      float sweep=drift.r*.54+dirt.b*.36+grit*.22;
      float grainBank=smoothstep(.653,.798,sweep+.075*edge);
      if(mode< -30.)grainBank*=.41+.59*smoothstep(.4,2.21,abs(rest.x+2.));
      float frost=smoothstep(.86,.99,normalW.y)*(.044+.89*grainBank);
      m=mix(m,vec3(.52,.634,.728)*(.57+grit*.55),frost);
      damp*=1.-frost;
    #endif
    float fall=mix(.24,1.,smoothstep(-.85,1.5,wp.y))*(.55+rise*.6);
    vec3 color=m*fall*(skyLight*(.25+.72*rise)+waterLight*key*1.7+flash*.25);
    color*=visibility.x*mix(.635,1.,visibility.y);
    float bend=power(dot(R,sunDir),mix(14.,120.,damp))*visibility.y;
    float sky=pow3(R.y*.52+.52);
    float spec=(.008+.084*fresnel+.070*edge)*(.33+.67*grit);
    color+=spec*(.71+.73*damp)*visibility.x*(sky*skyLight*.88+waterLight*(bend*3.+.09));
    if(distance2<2500.){
      vec3 L=lamp*inversesqrt(max(distance2,.0001));
      float rl=max(.0,dot(R,L));rl*=rl;rl*=rl;rl*=rl;rl*=rl;rl*=rl;
      color+=portLight*(.5+.94*signal)*(m*(.24+max(.0,dot(N,L)))+.33*rl)*(28./(4.+distance2));
    }
    if(nearSide<4200.){
      color+=vec3(.77,.89,1.)*m*(.05+max(0.,dot(N,side*inversesqrt(max(nearSide,.0001)))))*68./(10.+nearSide);
    }
    #ifdef BREAKWATER
    color=wetLight(color,N,dir,R,visibility.x,visibility.y,finish.x,finish.y,depth,edge);
    #endif
    #ifdef QUAY_VIEW
    // Keep the apron on its planar reflection. Rigid cast metal samples
    // the precomputed world, with a rough lobe and a grazing sky reflection.
    if(mode> -30.&&wp.y>.12){
      #ifdef BREAKWATER
        float brushed=clamp(finish.x*.84+.08-.17*damp,.14,.89);
      #else
        float brushed=.6-.23*damp;
      #endif
      float glancing=pow3(1.-max(.0,-dot(N,dir)));
      float flake=clamp(grit*.63+.56-rib*.62,.16,1.23);
      float polished=(1.-brushed*.82)*flake;
      #ifdef OPTICAL
      bool optic=abs(mode+26.)<.1;
      if(optic)brushed=.085;
      #endif
      vec3 reflected=portScene(R,brushed);
      #ifdef OPTICAL
      if(optic){
        color=mix(color,reflected*vec3(.69,.92,1.13)+skyLight*.054,.89);
        color+=waterLight*pow(max(0.,dot(R,sunDir)),61.)*1.4;
      }
      #endif
      float painted=mode<-.5&&mode> -8.?.36:1.;
      color+=reflected*polished*painted*visibility.x*(.104+.51*glancing+.065*edge);
      float wrap=pow4(.5+.5*dot(N,sunDir));
      float sideLight=.03+.27*glancing+.028*edge;
      color+=waterLight*wrap*sideLight*flake*visibility.y*(.26+.74*wet);
      color+=skyLight*.019*rise*visibility.x*(.55+.74*grit);
    }
    #endif
    #ifdef COLLARS
    if(abs(mode+21.)<.1||abs(mode+22.)<.1){
      // Near-field bounce from a row of navigation lamps; falloff is in
      // physical metres, so the light stays on the wall as the eye moves.
      bool drum=mode> -21.5;
      float dz=drum?(fract((tile.y-1.58)*6./max(1.,tile.w))-.5)*tile.w/6.:
                     max(.0,tile.w-tile.y);
      float spill=drum?1./(1.+dz*dz*1.13):exp(-dz*2.2);
      if(drum&&tile.w<7.)spill=0.;
      float specStripe=pow4(1.-min(1.,abs(R.y+clamp(dz,-1.,1.)*.43)));
      color+=collarLight*spill*(.066+.105*specStripe+.06*edge)*(.36+grit);
      if(!drum)color*=.62+.38*smoothstep(.0,.48,tile.y);
    }
    #endif
    #ifdef GO_BOARD
      color=underGlass(color,N,dir,R,visibility,mode,dirt,grit);
    #endif
    color+=vec3(.25,.191,.118)*paint*(.4+.9*dirt.a);
    gl_FragColor=vec4(haze(color,dir,depth,wp.y),1.);
  }
  #include <colorspace_fragment>
}
`;

// Center the sky in each view, including XR subcameras parented to the rig.
// Project to the far depth value so the horizon never cuts into the dome.
const skyVertex=/*glsl*/`
varying vec3 wp;
void main(){
  wp=cameraPosition+position;
  gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
}
`;
const skyFragment=common+/*glsl*/`
void main(){
  vec3 d=normalize(wp-cameraPosition);
  float h=sat(d.y+.045);
  float arc=max(.0,dot(d,sunDir)),dawn=power(arc,12.);
  vec2 plane=d.xz/(h+.065);
  vec2 uv=plane*.057-vec2(.0011*time,.0);
  vec4 a=texture2D(field,uv);
  vec4 b=texture2D(field,uv*2.22+.52);
  float cloud=a.r*.53+b.r*.24+a.g*.17+b.g*.06;
  #ifndef MOBILE
    vec2 drift=vec2(-.008*time,.0);
    vec4 fast=texture2D(field,uv*6.37+drift);
    float tendrils=texture2D(field,uv*11.+vec2(fast.r,dawn)*.14+drift).g;
    cloud+=.080*(fast.r+fast.g-1.)+.076*(tendrils-.51);
    cloud+=.111*(texture2D(field,uv*.53+.226).r-.36);
  #endif
  float hole=smoothstep(.28,.695,cloud+h*.01);
  float rim=smoothstep(.29,.48,cloud)*(1.-smoothstep(.50,.58,cloud));
  vec3 bottom=air*1.19+waterLight*.72*dawn;
  vec3 high=skyLight*(.24+.22*h)+waterLight*(.064+1.57*dawn+power(arc,85.)*1.7);
  vec3 cover=skyLight*vec3(.119,.147,.196)*(.32+.7*cloud)+waterLight*rim*(.08+dawn*.37);
  vec3 shade=mix(high,cover,hole);
  vec3 color=mix(bottom,shade,smoothstep(.0,.39,h));
  if(flash>.001)color+=vec3(.65,.84,1.)*flash*hole*(.22+pow8(dot(d,normalize(vec3(-.39,.24,-1.)))));
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}
`;
const tideFragment=common+/*glsl*/`
uniform mat4 mirrorVP;
uniform sampler2D lake;
uniform float reflectance;
void main(){
  vec3 ray=wp-cameraPosition;float depth=length(ray);
  vec3 d=ray/depth;
  vec2 p=wp.xz;
  vec4 a=texture2D(field,p*vec2(.017,.036)+vec2(-time*.015,.009*time));
  vec4 b=texture2D(field,p*vec2(.048,.109)+vec2(.024*time,-.033*time));
  vec2 swell=(a.rg-.50)*vec2(.13,.21)+(b.rg-.5)*vec2(.075,.12);
  float chips=b.a;
  #ifndef MOBILE
    vec4 c=texture2D(field,p*vec2(.139,.211)+vec2(-time*.035,.047*time));
    swell+=(c.ra-.5)*vec2(.067,.114)*(1.-smoothstep(9.,108.,depth));
    chips=mix(chips,c.a,.73);
  #endif
  vec3 n=normalize(vec3(swell.x,1.,swell.y));
  vec3 r=reflect(d,n);
  float fresnel=power(sat(1.+dot(n,d)),3.4);
  vec3 base=skyLight*vec3(.009,.021,.031);
  vec3 refl=mix(air,skyLight*.22,sat(r.y*2.));
  #ifndef MOBILE
    if(reflectance>.0){
      vec4 t=mirrorVP*vec4(wp,1.);
      vec2 uv=t.xy/t.w*.5+.5;
      uv+=(swell+vec2(.0,.017))*vec2(.17,.52)*(1.-.57*smoothstep(8.,135.,depth));
      if(min(uv.x,uv.y)>.0&&max(uv.x,uv.y)<1.)refl=texture2D(lake,uv).rgb;
    }
  #endif
  vec3 bulb=lantern-wp;
  float bulb2=dot(bulb,bulb);
  vec3 color=mix(base,refl,.134+fresnel*.48);
  color+=waterLight*(.43*power(dot(r,sunDir),47.)+.13*pow9(dot(r,sunDir)));
  if(bulb2<9000.){
    float glint=power(dot(r,bulb*inversesqrt(max(bulb2,.0001))),69.);
    vec3 copper=portLight*glint*79./(60.+bulb2);
    color+=copper*(.78+signal*1.75);
  }
  color+=vec3(.14,.17,.19)*smoothstep(.84,.97,chips)*.38;
  gl_FragColor=vec4(haze(color,d,depth*.65,.0),1.);
  #include <colorspace_fragment>
}
`;
const rainVertex=/*glsl*/`
uniform float time;
varying float light;
void main(){
  vec3 w=position;
  float speed=19.+fract(w.x*.243)*11.;
  w.y-=time*speed;w.x-=time*3.6;
  w=mod(w+vec3(18.,12.,18.)-cameraPosition,vec3(36.,24.,36.))-vec3(18.,12.,18.);
  vec3 pin=w+cameraPosition;
  pin.y+=uv.y;pin.x+=uv.y*3.6/speed;
  float depth=length(w);
  light=step(.18,pin.y)*smoothstep(.46,2.8,depth)*(1.-smoothstep(5.,18.,depth))*(1.-abs(uv.x)*.33);
  vec4 mv=viewMatrix*vec4(pin,1.);
  mv.x+=uv.x*(.0023+.00029*depth);
  gl_Position=projectionMatrix*mv;
}
`;
const rainFragment=/*glsl*/`
varying float light;
void main(){
  gl_FragColor=vec4(.46,.59,.68,.137*light);
  #include <colorspace_fragment>
}
`;
// Each eye projects the same small wind-carried particle in world space.
// No streaks through the dashboard, no full-screen snow texture.
const spindriftVertex=/*glsl*/`
uniform float time;
varying float amount;
varying vec2 pointUV;
void main(){
  float seed=fract(position.x*.2423+position.z*.531);
  float turn=sin(time*(1.9+seed)+position.y*4.6);
  vec3 p=position;
  p.y-=time*(.94+.83*seed);
  p.x-=time*1.851+.48*turn;
  p.z+=time*.38+.38*sin(position.x+time+turn);
  vec3 size=vec3(36.,24.,36.);
  vec3 relative=mod(p+.5*size-cameraPosition,size)-.5*size;
  vec3 source=relative+cameraPosition;
  float dist=length(relative);
  amount=smoothstep(1.89,3.45,dist)*(1.-smoothstep(7.,12.,dist))*(.44+.31*turn+.25*seed);
  amount*=smoothstep(-13.,-5.,source.y);
  vec4 view=viewMatrix*vec4(source,1.);
  pointUV=vec2(uv.x,(uv.y*2.-1.));
  view.xy+=pointUV*(.013+.012*seed+dist*.00083);
  gl_Position=projectionMatrix*view;
}
`;
const spindriftFragment=/*glsl*/`
varying float amount;
varying vec2 pointUV;
void main(){
  gl_FragColor=vec4(.81,.89,.97,.72*amount*(1.-smoothstep(.0,1.,dot(pointUV,pointUV))));
  #include <colorspace_fragment>
}
`;
function rainfall(root,uniforms,compact){
  const snow=!!uniforms.frost?.value;
  const random=sequence(90),pos=[],tex=[],idx=[];
  for(let i=0;i<(compact?510:3990);i++){
    const x=random()*36,y=random()*24,z=random()*36,l=snow?1:.085+random()*.53,j=i*4;
    for(let k=0;k<4;k++)pos.push(x,y,z);
    tex.push(-1,0,1,0,1,l,-1,l);idx.push(j,j+1,j+2,j,j+2,j+3);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));g.setIndex(idx);
  const rain=new T.Mesh(g,new T.ShaderMaterial({vertexShader:snow?spindriftVertex:rainVertex,fragmentShader:snow?spindriftFragment:rainFragment,uniforms,transparent:true,depthWrite:false}));
  rain.name=snow?'blowing snow':'slant-rain';rain.frustumCulled=false;rain.renderOrder=4;root.add(rain);return rain;
}
export function dockAir(root,compact=false,config={}){
  const values={field:fieldMap(),time:0,signal:0,fog:.0082,wet:.86,flash:0,
    portLight:new T.Vector3(1.67,.475,.13),
    skyLight:new T.Vector3(.66,.803,.97),waterLight:new T.Vector3(.78,.615,.481),
    air:new T.Vector3(.165,.212,.257),sunDir:new T.Vector3(-.304,.195,-1.).normalize(),
    lantern:new T.Vector3(0,5,-17),spot:new T.Vector3(3,10,8),...config};
  const uniforms=Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{value}]));
  const defines=compact?{MOBILE:1}:{};
  const shelf={...defines};
  if(config.optical)shelf.OPTICAL=1;
  if(config.launchLane)shelf.LAUNCH_LANE=1;
  if(config.frost)shelf.FROST=1;
  if(config.lastPoint)shelf.GO_BOARD=1;
  if(config.berthLight)shelf.BERTH_LIGHT=1;
  if(config.harborView)shelf.QUAY_VIEW=1;
  if(config.collarLight)shelf.COLLARS=1;
  const alloy=new T.ShaderMaterial({uniforms,defines:shelf,vertexShader:platesVertex,fragmentShader:platesFragment});
  const sky=new T.Mesh(new T.SphereGeometry(580,32,14),new T.ShaderMaterial({uniforms,defines,
    side:T.BackSide,depthWrite:false,vertexShader:skyVertex,fragmentShader:skyFragment}));
  sky.name='salt-clouds';sky.frustumCulled=false;sky.renderOrder=2;root.add(sky);
  const wu={...uniforms,lake:{value:null},mirrorVP:{value:new T.Matrix4()},reflectance:{value:0}};
  const finish=Boolean(!compact&&config.berthLight);
  const shadows=finish?movingShadows(uniforms):null;
  if(finish){
    shelf.BREAKWATER=1;
    Object.assign(uniforms,{lake:wu.lake,mirrorVP:wu.mirrorVP,reflectance:wu.reflectance});
    root.userData.prepareEquipment=berthFinish(uniforms);
  }
  const water=new T.Mesh(new T.PlaneGeometry(1590,1590),new T.ShaderMaterial({uniforms:wu,defines,
    vertexShader:whole,fragmentShader:tideFragment}));
  water.rotation.x=-PI/2;water.name='floodplain';root.add(water);
  const rain=rainfall(root,uniforms,compact);
  const rainMax=rain.geometry.index.count;
  let reflection=null,mirror=null,reflectFrame=0;
  const f=new T.Vector3(),up=new T.Vector3(),surface=new T.Plane(),plane=new T.Vector4(),q=new T.Vector4();
  return {alloy,uniforms,water,sky,rain,shadows,
    tick(t,signal,at=null,flash=0){
      uniforms.time.value=t;uniforms.signal.value=signal;uniforms.flash.value=flash;
    },
    setRainDensity(ratio=1){
      const clamped=Math.max(0,Math.min(1,ratio));
      const quads=Math.floor((rainMax/6)*clamped);
      rain.geometry.setDrawRange(0,quads*6);
      rain.visible=quads>0&&rain.userData.enabled!==false;
    },
    reflect(renderer,scene,camera,pivot=0,scale=.45,stride=1){
      if(compact||renderer.xr.isPresenting||!water.visible||scale<=0||stride<=0||!renderer.extensions.has('EXT_color_buffer_float')){
        if(wu.reflectance.value){wu.reflectance.value=0;}
        return;
      }
      if(stride>1&&reflection&&wu.lake.value&&(reflectFrame%stride)!==0){
        reflectFrame++;wu.reflectance.value=1;return;
      }
      reflectFrame++;
      const w=Math.max(128,Math.min(940,Math.ceil(renderer.domElement.width*scale))),h=Math.max(72,Math.round(w/camera.aspect));
      if(!reflection){
        reflection=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,colorSpace:T.LinearSRGBColorSpace});
        mirror=new T.PerspectiveCamera();
      }
      reflection.setSize(w,h);
      camera.updateMatrixWorld();
      camera.getWorldPosition(mirror.position);
      const eye=mirror.position.y;
      mirror.position.y=2*(finish?0:pivot)-eye;
      camera.getWorldDirection(f);f.y*=-1;f.add(mirror.position);
      up.set(0,1,0).transformDirection(camera.matrixWorld);up.y*=-1;
      mirror.up.copy(up);mirror.lookAt(f);
      mirror.projectionMatrix.copy(camera.projectionMatrix);mirror.updateMatrixWorld();
      if(finish&&eye>.08){
        // Replace the mirror near plane with y=+0.018 in camera space.
        // Otherwise the undercroft fills every puddle when the eye is low.
        surface.normal.set(0,1,0);surface.constant=-.018;
        surface.applyMatrix4(mirror.matrixWorldInverse);
        plane.set(surface.normal.x,surface.normal.y,surface.normal.z,surface.constant);
        q.set(Math.sign(plane.x),Math.sign(plane.y),1,1).applyMatrix4(camera.projectionMatrixInverse);
        const dot=plane.dot(q);
        if(dot>.0001){
          plane.multiplyScalar(2/dot);
          const p=mirror.projectionMatrix.elements;
          p[2]=plane.x;p[6]=plane.y;p[10]=plane.z+1;p[14]=plane.w;
          mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
        }
      }
      wu.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
      wu.lake.value=null;wu.reflectance.value=0;
      const target=renderer.getRenderTarget(),wet=rain.visible;
      water.visible=rain.visible=false;
      try{renderer.setRenderTarget(reflection);renderer.render(scene,mirror);}
      finally{
        renderer.setRenderTarget(target);water.visible=true;rain.visible=wet;
        wu.lake.value=reflection.texture;wu.reflectance.value=1;
      }
    },
    clearMirror(){shadows?.clear();reflection?.dispose();reflection=mirror=null;wu.reflectance.value=0;wu.lake.value=null;}
  };
}


// All lenses of a rigid assembly share one additive impostor draw. The light
// centres are actual mesh locations and pass depth tests in each eye.
export class Lenses{
  constructor(){this.positions=[];this.radiance=[];this.extent=[];this.index=[];}
  add(x,y,z,col,w,h=w,signal=false){
    const i=this.positions.length/3,{r,g,b}=rgb.set(col);
    for(let k=0;k<4;k++){
      this.positions.push(x,y,z);this.radiance.push(r,g,b);
      this.extent.push(k===0||k===3?-w:w,k<2?-h:h,signal?1:0);
    }
    this.index.push(i,i+1,i+2,i,i+2,i+3);return this;
  }
  // Collect only opt-in fixtures. The ferry, service arms and other moving
  // assemblies keep their own transform and follow their original parent.
  collect(parent,env){
    if(!env.fixedLights)return;
    const pt=new T.Vector3(),local=new T.Matrix4();
    parent.updateWorldMatrix(true,false);
    const inv=parent.matrixWorld.clone().invert();
    for(const [host,lights] of env.fixedLights){
      host.updateWorldMatrix(true,false);local.multiplyMatrices(inv,host.matrixWorld);
      const base=this.positions.length/3;
      for(let i=0;i<lights.positions.length;i+=3){
        pt.fromArray(lights.positions,i).applyMatrix4(local);
        this.positions.push(pt.x,pt.y,pt.z);
      }
      this.radiance.push(...lights.radiance);this.extent.push(...lights.extent);
      for(const i of lights.index)this.index.push(i+base);
    }
    env.fixedLights=null;
  }
  mesh(parent,env,fixed=false){
    if(fixed&&env.fixedLights){env.fixedLights.push([parent,this]);return;}
    const geo=new T.BufferGeometry();
    for(const [name,array] of [['position',this.positions],['light',this.radiance],['extent',this.extent]])geo.setAttribute(name,new T.Float32BufferAttribute(array,3));
    geo.setIndex(this.index);
    const mesh=new T.Mesh(geo,new T.ShaderMaterial({uniforms:env.uniforms,transparent:true,blending:T.AdditiveBlending,
      depthWrite:false,vertexShader:/*glsl*/`
      attribute vec3 light,extent;
      varying vec3 power;
      varying vec2 off;
      uniform float signal;
      void main(){
        vec4 pt=modelViewMatrix*vec4(position,1.);
        pt.xy+=extent.xy;pt.z+=.084;
        gl_Position=projectionMatrix*pt;
        off=sign(extent.xy);
        power=light*mix(1.,signal,extent.z)*(.32+.68*smoothstep(-170.,.0,pt.z));
      }`,fragmentShader:/*glsl*/`
      varying vec2 off;
      varying vec3 power;
      void main(){
        float r=dot(off,off);
        float haze=(.012/(.018+r))*(1.-smoothstep(.28,1.,r));
        gl_FragColor=vec4(power,haze);
        #include <colorspace_fragment>
      }`}));
    mesh.name='mist-halos';mesh.renderOrder=3;parent.add(mesh);return mesh;
  }
}
export function stencil(parent,label,x,y,z,w,h,{tone='#e98a43',angle=0,glow=1,plate='#101417',weight=800}={}){
  const c=document.createElement('canvas');c.width=768;c.height=Math.max(92,Math.round(768*h/w));
  const g=c.getContext('2d');
  if(plate){g.fillStyle=plate;g.fillRect(0,0,c.width,c.height);}
  g.textBaseline='middle';g.textAlign='center';g.fillStyle=tone;
  g.font=weight+' '+Math.round(c.height*.789)+'px "Raven KR","Malgun Gothic",sans-serif';
  g.fillText(label,c.width*.5,c.height*.548,c.width*.92);
  if(glow>1){
    g.fillStyle='#14131da8';
    for(let j=0;j<c.height;j+=7)g.fillRect(0,j,c.width,2);
    for(let j=0;j<c.width;j+=7)g.fillRect(j,0,2,c.height);
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t,transparent:!plate,depthWrite:!!plate}));
  m.material.color.multiplyScalar(glow);m.position.set(x,y,z);m.rotation.y=angle;m.name='enamel '+label;parent.add(m);return m;
}
