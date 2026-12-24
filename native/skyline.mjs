// The land beyond the flight perimeter. Two mountain rings, worn down by running water (tools/range_relief.py), stand for
// all later chapters. Turn, height and handedness differ, so no two chapters look out on the same crest.
// Each ring comes as two nets of the same land. A load change swaps the net, never the picture on it. The full picture setting
// adds a second range behind the first and firs on the lower slopes.
import * as T from 'three';
import {airShader,veilVertex,sequence} from './tide-surface.mjs';
import {nextSlot} from '../render/frame-budget.mjs';
export const reach=300,foot=-19;
// ring, height, turn, mirrored, how far out it begins. The train of chapter 20 needs the whole bay to turn in.
const views={
  9:['coast',.90,.08],10:['coast',1.05,.41,1],11:['coast',.80,.66],12:['alp',.55,.22],13:['coast',1.10,.12,1],14:['alp',.50,.71],15:['coast',.95,.87],
  16:['alp',1,.02],17:['alp',.92,.36,1],18:['alp',1.10,.58],19:['coast',1,.55,1],20:['alp',1.2,.90,1,640],21:['coast',.85,.30],22:['alp',.60,.47],
  23:['coast',1,.74],24:['alp',.50,.13,1],25:['coast',.90,.93,1],26:['coast',1.10,.49],27:['alp',.55,.80],28:['coast',1.15,.20,1],29:['alp',.75,.64,1],30:['coast',.80,.02]
};
export const vista=episode=>{const [land,tall,turn,mirror=0,out=204]=views[episode]??views[9];return {land,tall,turn,mirror:mirror?-1:1,out};};

const vs=/*glsl*/`
varying vec3 wp;
#ifdef WOOD
attribute float crown;
varying float tip;
#endif
`+veilVertex+/*glsl*/`
void main(){
  wp=position;
  #ifdef WOOD
    tip=crown;
  #endif
  #ifdef VEIL_VERTEX
    vec3 ray=normalize(wp-cameraPosition);veilSky=ray.y>.0?skyOver(ray,4.5):air;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  #ifdef BEYOND
    // Past the far plane. It keeps its true place on the screen and its own order in the last sliver of depth.
    gl_Position.z=gl_Position.w*mix(.99990,.999998,clamp(length(position-cameraPosition)/1400.,0.,1.));
  #endif
}`;
const fs=airShader+/*glsl*/`
uniform sampler2D relief;
uniform vec4 ring; // radius, turn, handedness, height
uniform float span,detail,ice;
#ifdef WOOD
varying float tip;
#endif
void main(){
  vec3 ray=wp-cameraPosition;float depth=length(ray);vec3 d=ray/depth;
  float r=length(wp.xz);vec2 out2=wp.xz/r;
  // Two ways round the ring; the one that does not jump here is used, so the chart keeps its sharpness across the join.
  float a=atan(wp.x,-wp.z)*.159154943,b=fract(a+1.);
  float turn=abs(dFdx(a))+abs(dFdy(a))<abs(dFdx(b))+abs(dFdy(b))+1e-5?a:b,inland=(r-ring.x)/span;
  vec3 chart=texture2D(relief,vec2(turn*ring.z+ring.y,inland)).rgb;
  vec2 lean=(chart.rg*2.-1.)*ring.w;
  float stand=sqrt(max(.03,1.-min(.97,dot(chart.rg*2.-1.,chart.rg*2.-1.)))),open=chart.b;
  // Along the ring, up, and away from its centre.
  vec3 n=normalize(vec3(-out2.y,0.,out2.x)*lean.x*ring.z+vec3(0.,stand,0.)+vec3(out2.x,0.,out2.y)*lean.y);
  vec2 q=vec2(turn*6.2831853*r,wp.y*1.15+r*.55);
  vec4 broad=texture2D(field,q*.0061);
  float grain=broad.g-.5,patch2=broad.r-.5,bed=0.;
  #ifndef MOBILE
    vec4 near=texture2D(field,q*.031+grain*.05);
    if(detail>.5){
      vec4 fine=texture2D(field,q*vec2(.128,.094)+near.r*.04);
      n=normalize(n+vec3(near.r-.5,(near.g-.5)*.5,near.b-.5)*.40+vec3(fine.g-.5,.0,fine.r-.5)*.38);
      grain=grain*.4+(near.g-.5)*.75+(fine.g-.5)*.62;
      // Tilted beds of harder and softer rock, seen only where the wall is bare.
      bed=smoothstep(.30,.72,texture2D(field,vec2(q.x*.0009,(wp.y+q.x*.055)*.052+grain*.035)).r)-.5;
    }else grain=grain*.5+(near.g-.5)*.7;
  #endif
  float steep=1.-clamp(n.y,0.,1.);
  #ifdef WOOD
    // A fir: nearly black below, a little sky and sometimes snow on its upper boughs.
    n=normalize(vec3(-out2.x*.3,.75,-out2.y*.3)+n*.5);
    vec3 paint=mix(vec3(.011,.015,.013),mix(vec3(.030,.040,.030),vec3(.50,.55,.60),ice*.55),tip*tip);
    open=.55+.45*tip;
  #else
    vec3 rock=mix(vec3(.040,.043,.050),vec3(.176,.158,.138),clamp(.46+patch2*.9+grain*.72,0.,1.))*(1.+bed*.85*smoothstep(.25,.6,steep));
    // Loose stone fans out under the walls, paler than what it broke from.
    float fan=smoothstep(.76,.54,open)*smoothstep(.14,.28,steep)*smoothstep(.62,.42,steep);
    rock=mix(rock,vec3(.166,.157,.146)*(.85+grain),fan*.55);
    // Thin turf on the old hills, rubble under the walls.
    vec3 ground=mix(mix(vec3(.048,.055,.040),vec3(.108,.100,.075),clamp(.5+grain*1.3,0.,1.)),rock,smoothstep(.20,.44,steep+grain*.16));
    // Woods keep to the lower and gentler slopes. They end in a ragged line.
    float edge=mix(36.,22.,ice),wood=smoothstep(.52,.36,steep+grain*.10)*smoothstep(edge+8.,edge-8.,wp.y+patch2*34.+grain*9.)*smoothstep(-.12,.05,patch2*.8+grain*.30+.03);
    ground=mix(ground,vec3(.017,.023,.018)*max(.35,1.+1.7*grain),wood*.92);
    // Snow keeps to what is flat enough to hold it, deeper in the hollows, blown off the edges.
    float cover=ice*smoothstep(.44,.62,n.y+(.62-open)*.30+grain*.24+patch2*.16+wp.y*.0007)*smoothstep(-6.,16.,wp.y+grain*22.)*(1.-.62*wood);
    // Wind leaves a dusting on bare rock too: snow country is never black and white.
    ground=mix(ground,vec3(.30,.33,.37)*(.8+.5*grain),ice*.34*(1.-.7*wood));
    vec3 paint=mix(ground,vec3(.69,.73,.77)*(.93+.16*grain),cover);
  #endif
  float lit=max(0.,dot(n,sunDir));
  // Where the hollow sees little sky the ridge above it stands in front of the sun as well.
  float shade=smoothstep(.30,.78,open);
  // Most of what a pilot sees turns its back to the sun. The bright half of the sky behind it is what gives these slopes their shape.
  float glow=.5+.5*dot(n,normalize(vec3(sunDir.x,.38,sunDir.z)));glow*=glow;
  vec3 light=skyLight*(.070+.225*(.5+.5*n.y))*(.20+.80*open*open)+waterLight*(lit*(.18+.82*shade)*.80+glow*open*.135+.010);
  vec3 rgb=paint*light+flash*vec3(.05,.065,.08)*(.4+.6*n.y);
  // A coast farther out is drawn larger, and the air before it is no thicker for that.
  #ifdef BEYOND
    rgb=haze(rgb,d,depth*.80,wp.y*.42);
    float foot=26.,rise=62.;
  #else
    rgb=haze(rgb,d,depth*.98*min(1.,260./ring.x),wp.y*.7);
    float foot=-8.,rise=24.;
  #endif
  // Sea mist lies along the shore, creeps into the valleys and stands deeper behind the first hills: each range rises out of it.
  float drift=texture2D(field,wp.xz*.0031+vec2(time*.00072,.13)).r;
  float bank=(1.-smoothstep(foot,rise+20.*drift+ice*8.+30.*smoothstep(.26,.60,inland),wp.y+patch2*16.))*(.26+.60*drift);
  vec3 low=air*1.19+waterLight*.72*power(dot(d,sunDir),12.);
  gl_FragColor=vec4(mix(rgb,low,bank),1.);
  #include <colorspace_fragment>
}`;

const shelf=new Map(),url=file=>'./assets/flight/tide/'+file;
async function half(image){
  const w=image.width>>1,h=image.height>>1;
  if(globalThis.createImageBitmap)try{return await createImageBitmap(image,{resizeWidth:w,resizeHeight:h,resizeQuality:'medium',colorSpaceConversion:'none'});}catch{/* older browser */}
  const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(image,0,0,w,h);return c;
}
// One land for all worlds that look at it. The last one to leave puts it away.
function land(name,low){
  const key=name+(low?'-m':'');
  let entry=shelf.get(key);
  if(!entry){
    entry={users:0,chart:null};shelf.set(key,entry);
    entry.loaded=Promise.all([
      Promise.all((low?['-m']:['','-m']).map(part=>fetch(url('range-'+name+part+'.bin')).then(r=>{if(!r.ok)throw new Error('range '+r.status);return r.arrayBuffer();}))),
      new T.ImageLoader(new T.LoadingManager()).loadAsync(url('range-'+name+'.webp')).then(async image=>{
        const t=new T.Texture(low?await half(image):image);
        t.flipY=false;t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
        t.anisotropy=low?1:4;t.name='range '+key;t.needsUpdate=true;return t;
      })
    ]).then(([data,chart])=>{entry.chart=chart;if(entry.users<=0)chart.dispose();return {data,chart};});
  }
  entry.users++;let held=true;
  return {loaded:entry.loaded,release(){if(!held)return;held=false;if(--entry.users<=0){entry.chart?.dispose();shelf.delete(key);}}};
}
function unpack(data){
  const head=new DataView(data);if(head.getUint32(0,true)!==0x32474e52)throw new Error('not a mountain ring');
  const n=head.getUint32(4,true),m=head.getUint32(8,true);
  return {points:new Uint16Array(data,12,n*3),faces:new Uint16Array(data,12+n*6,m*3)};
}
const place=(points,k,{radius,turn,mirror,tall,span=reach},out,p)=>{
  const a=(points[k]/65535-turn)*mirror*2*Math.PI,r=radius+points[k+1]/65535*span;
  out[p]=Math.sin(a)*r;out[p+1]=foot+points[k+2]/65535*256*tall;out[p+2]=-Math.cos(a)*r;
};
// All nets in one buffer: the fine one first, the lean one behind it. The headset has the lean one alone.
export function ringGeometry(data,view){
  const nets=data.map(unpack),total=nets.reduce((s,n)=>s+n.points.length,0),position=new Float32Array(total);
  const index=new (total/3<65536?Uint16Array:Uint32Array)(nets.reduce((s,n)=>s+n.faces.length,0)),mirror=view.mirror;
  let p=0,i=0;
  for(const {points,faces} of nets){
    const base=p/3;
    for(let k=0;k<points.length;k+=3,p+=3)place(points,k,view,position,p);
    for(let k=0;k<faces.length;k+=3){
      index[i++]=base+faces[k];index[i++]=base+faces[k+(mirror>0?1:2)];index[i++]=base+faces[k+(mirror>0?2:1)];
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(position,3));g.setIndex(new T.BufferAttribute(index,1));
  g.computeBoundingSphere();
  const fine=nets[0].faces.length,lean=nets[1]?.faces.length??0;
  g.setDrawRange(0,fine);
  return {geometry:g,fine,lean};
}
// Single firs, a few pixels high each. Against them the eye reads how large the hills are. One upright triangle apiece,
// turned to the yard: nobody ever sees them from anywhere else.
export function firs(g,fine,count,line,seed){
  const p=g.attributes.position.array,ids=g.index.array,sums=new Float32Array(fine/3),rnd=sequence(seed);let total=0;
  for(let k=0;k<fine;k+=3){
    const a=ids[k]*3,b=ids[k+1]*3,c=ids[k+2]*3,ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,area=Math.hypot(nx,ny,nz),y=(p[a+1]+p[b+1]+p[c+1])/3,r=Math.hypot(p[a],p[a+2]);
    // Fewer towards the top of the wood and far inland, none in the sea and on the walls.
    if(ny>area*.60&&y>1.2&&y<line)total+=area*(1-.75*y/line)*Math.min(1,(260/r)**2);
    sums[k/3]=total;
  }
  if(!total)count=0;
  const position=new Float32Array(count*9),crown=new Uint8Array(count*3);
  for(let i=0;i<count;i++){
    // They stand in groups: two of three grow beside the one before.
    const near=i%3&&i>0,want=rnd()*total;let lo=0,hi=sums.length-1;
    if(!near)while(lo<hi){const m=(lo+hi)>>1;if(sums[m]<want)lo=m+1;else hi=m;}
    let x,y,z;const o=i*9;
    if(near){const e=o-9,s=rnd()*6.28,w=.9+rnd()*1.7;x=(position[e]+position[e+3])/2+Math.cos(s)*w;z=(position[e+2]+position[e+5])/2+Math.sin(s)*w;y=position[e+1]+(rnd()-.5)*.8;}
    else{
      let u=rnd(),v=rnd();if(u+v>1){u=1-u;v=1-v;}
      const a=ids[lo*3]*3,b=ids[lo*3+1]*3,c=ids[lo*3+2]*3,at=j=>p[a+j]+(p[b+j]-p[a+j])*u+(p[c+j]-p[a+j])*v;
      x=at(0);y=at(1)-.35;z=at(2);
    }
    const r=Math.hypot(x,z),h=1.25+rnd()*1.5,w=h*(.16+rnd()*.08),sx=-z/r*w,sz=x/r*w;
    position.set([x-sx,y,z-sz,x+sx,y,z+sz,x,y+h,z],o);crown[i*3+2]=255;
  }
  const wood=new T.BufferGeometry();
  wood.setAttribute('position',new T.BufferAttribute(position,3));wood.setAttribute('crown',new T.BufferAttribute(crown,1,true));
  wood.computeBoundingSphere();return wood;
}

export function coastalRange(root,env,stage,low){
  if(stage.episode<9)return null;
  const {x,z}=stage.berth.limits,view0=vista(stage.episode),radius=Math.max(view0.out,Math.hypot(x,z)+23);
  const ice=stage.episode>=16&&stage.episode<=18,detail={value:low?0:1},relief={value:null};
  const defines={...(low?{MOBILE:1}:{}),...(env.uniforms.clouds?{CLOUDSCAPE:1,...(low?{VEIL_VERTEX:1}:{})}:{})};
  const layer=(name,view,extra={},own=detail)=>{
    const uniforms={...env.uniforms,relief,ice:{value:ice?1:0},detail:own,span:{value:view.span??reach},ring:{value:new T.Vector4(view.radius,view.turn,view.mirror,view0.tall)}};
    const mesh=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({vertexShader:vs,fragmentShader:fs,uniforms,defines:{...defines,...extra},side:extra.WOOD?T.DoubleSide:T.FrontSide}));
    mesh.name=name;mesh.renderOrder=1;mesh.visible=false;root.add(mesh);return mesh;
  };
  const here={radius,...view0},range=layer('outer coastline',here);
  // Behind it, on a PC, stands a second and larger range of the same land, seen from its other side. The one of chapter 20 is far out already.
  const back={radius:radius+reach*.86,span:reach*2.1,turn:view0.turn+.37,mirror:-view0.mirror,tall:view0.tall*2.3};
  const beyond=low||view0.out>400?null:layer('range beyond',back,{BEYOND:1},{value:0}),wood=low?null:layer('fir woods',here,{WOOD:1});
  if(beyond)beyond.frustumCulled=false;
  let held=null,net=null,gone=false,reduced=false;
  const update=view=>{
    if(!net)return;
    const xr=view?.renderer?.xr?.isPresenting;
    const trim=xr?(view.xrGovernor?.relief??0)>0:(view?.governor?.tier??3)<2;
    detail.value=low||trim||xr?0:1;
    if(wood)wood.visible=detail.value>0;
    if(beyond)beyond.visible=detail.value>0;
    if(trim===reduced||!net.lean)return;
    reduced=trim;
    range.geometry.setDrawRange(trim?net.fine:0,trim?net.lean:net.fine);
  };
  // In the water the far land is a blur. The lean net does for that, without the second range and the firs.
  const kept=[false,false,0,0];
  update.mirrored=on=>{
    if(!net?.lean||reduced)return;
    const g=range.geometry;
    if(on){
      kept[0]=wood?.visible;kept[1]=beyond?.visible;kept[2]=g.drawRange.start;kept[3]=g.drawRange.count;
      if(wood)wood.visible=false;if(beyond)beyond.visible=false;g.setDrawRange(net.fine,net.lean);
    }else{if(wood)wood.visible=kept[0];if(beyond)beyond.visible=kept[1];g.setDrawRange(kept[2],kept[3]);}
  };
  update.show=(data,chart)=>{
    if(gone)return;
    net=ringGeometry(data,here);range.geometry.dispose();range.geometry=net.geometry;
    if(wood){wood.geometry.dispose();wood.geometry=firs(net.geometry,net.fine,15000,(ice?20:33)*Math.min(1.1,view0.tall+.15),stage.episode*733);wood.visible=true;}
    if(beyond){beyond.geometry.dispose();beyond.geometry=ringGeometry(data.slice(0,1),back).geometry;beyond.visible=true;}
    relief.value=chart;range.visible=true;
  };
  // A chapter opens without its mountains rather than not at all.
  update.prepare=async renderer=>{
    held??=land(view0.land,low);
    const got=await Promise.race([held.loaded.catch(e=>{console.warn('Range unavailable',e);return null;}),new Promise(done=>setTimeout(done,6000))]);
    const raise=async land=>{if(!land||gone||net)return;await nextSlot(120);if(gone||net)return;renderer?.initTexture?.(land.chart);update.show(land.data,land.chart);};
    // Late is still better than never: they rise behind the haze as soon as they are in.
    if(!got){held.loaded.then(raise,()=>{});return;}
    await raise(got);
  };
  update.retire=()=>{gone=true;held?.release();for(const m of [range,wood,beyond])m?.geometry.dispose();};
  return update;
}
