import * as T from 'three';
import {uploadActive} from './instances.mjs';
import {exhaustIrradiance} from './armor-finish.mjs';
import {terrainHeight} from '../engine/space.mjs';
import {fires} from './fire-light.mjs';

const axis=new T.Vector3(0,0,1),socket=new T.Vector3(),fireAt=new T.Vector3();
const outlet=new T.Vector3(),stream=new T.Vector3(),wake=new T.Vector3(),need=new T.Vector3(),wind=new T.Vector3(),orientation=new T.Quaternion(),form=new T.Object3D();
const clamp=T.MathUtils.clamp,layers=3;

// Cross-sections are soft gas samples placed along the physical world-space wake.
// The renderer projects the same sample centres through the current eye, the main camera and the deck mirror.
function plumeGeometry(capacity){
  const positions=[],indices=[],stations=20;
  for(let i=0;i<stations;i++){
    const u=(i+.38)/stations,base=4*i;
    positions.push(-1,-1,u,1,-1,u,1,1,u,-1,1,u);
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);
  g.setAttribute('shell',new T.InstancedBufferAttribute(Float32Array.from({length:capacity*layers},(_,i)=>i%layers),1));
  g.setAttribute('thrust',dynamic(capacity*layers,4));
  g.setAttribute('surface',dynamic(capacity*layers,2));
  return g;
}
// Three nested volumes: a needle core with shock cells, the burning sheath and a
// thin outer glow. All lengths inside the shader are measured in throat radii, so
// a wingtip thruster and an assault booster share one flame at two sizes.
const plumeVertex=/* glsl */`
attribute float shell;attribute vec4 thrust;attribute vec2 surface;
uniform float clock,seated;uniform vec3 cabinEye;
varying vec2 sampleUV,terrain;varying vec3 P;
varying float layer,u,power,reach,phase,axial,cells;
void main(){
  bool cabin=seated>.5;
  layer=cabin?0.:shell;u=position.z*(cabin?2.:1.);terrain=surface;sampleUV=position.xy;
  float seed=float(cabin?gl_InstanceID:gl_InstanceID/3)*1.713;
  // Combustion never holds still: two incommensurate beats on pressure and reach.
  float beat=.60*sin(clock*63.+seed*5.)+.40*sin(clock*101.+seed*9.);
  power=thrust.w*(1.+.055*beat);
  vec3 mouth=instanceMatrix[3].xyz;
  vec3 initial=normalize(instanceMatrix[2].xyz),desired=thrust.xyz;
  float throat=length(instanceMatrix[0].xyz),lengthM=length(instanceMatrix[2].xyz)*(1.+.07*beat);
  float extent=layer>1.5?.44+.14*power:layer>.5?.80:1.,t=u*extent,decay=exp(-t*7.);
  vec3 center=mouth+lengthM*(desired*t+(initial-desired)*(1.-decay)/7.);
  vec3 tangent=normalize(mix(desired,initial,decay));
  vec3 ray=normalize((cabin?cabinEye:cameraPosition)-center);axial=abs(dot(ray,tangent));
  vec3 across=cross(tangent,ray);
  if(length(across)<.001)across=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
  across=normalize(across);
  vec3 along=normalize(cross(ray,across));
  phase=clock*(24.+15.*power)-seed*3.;
  float d=t*lengthM/max(throat,.001),open=smoothstep(0.,.22,u);
  cells=6.2832/(2.7+2.3*power);
  float swell=1.+.26*cos(d*cells-.7)*exp(-d*.10);
  float spread=layer>1.5?mix(.76,.13,u)*swell:layer>.5?(1.+.26*open)*(1.-.82*u)*mix(1.,swell,.35):(1.18+(.55+.50*power)*open)*(1.-.62*smoothstep(.30,1.,u));
  float radius=throat*spread;
  // The tail whips with the air. The first few throats stay locked to the bell.
  float whip=sin(d*.31-phase*.34+seed)*.6+sin(d*.73-phase*.61)*.4;
  center+=across*(whip*throat*u*u*(layer>1.5?.25:.62));
  // The overlapping sample length follows the jet tangent in metres. A side-on jet never breaks into separate dots.
  vec3 slice=along*radius+tangent*(lengthM*extent*(cabin?.10:.05)*1.40);
  reach=d+position.y*dot(slice,tangent)/max(throat,.001);
  P=center+across*(position.x*radius)+slice*position.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const plumeFragment=/* glsl */`
uniform float seated;uniform vec3 cabinEye,cabinForward;
varying vec2 sampleUV,terrain;varying vec3 P;
varying float layer,u,power,reach,phase,axial,cells;
void main(){
  float r2=dot(sampleUV,sampleUV);
  if(r2>=1.)discard;
  float eyeDistance=distance(seated>.5?cabinEye:cameraPosition,P);
  float safe=smoothstep(.76,1.52,eyeDistance)*smoothstep(terrain.x+.012,terrain.x+.10,P.y);
  // Looked at from behind, the slices of the core stack up into one white disc. There only its middle is white hot.
  float needle=layer>1.5&&seated<.5?mix(2.4,8.5,smoothstep(.45,.95,axial)):2.4;
  float density=exp(-needle*r2)*(1.-smoothstep(.60,1.,r2)),hostile=terrain.y;
  // Standing shock cells, brightest just outside the bell.
  float knot=.5+.5*cos(reach*cells-.7),diamond=knot*knot*knot*exp(-reach*.075);
  // Rolling gas tears the envelope into tongues toward the tail.
  float f=reach*.62-phase,x=sampleUV.x;
  float roll=sin(f*.83+x*2.1+1.2*sin(f*.31))*.46+sin(f*1.9-x*4.3)*.32+sin(f*4.1+x*7.7+sin(f))*.22;
  float torn=smoothstep(-.06,.52,1.-r2+roll*(.08+.62*u)-.82*u*u);
  vec3 edge=mix(vec3(.014,.155,.90),vec3(.95,.115,.004),hostile);
  vec3 burn=mix(vec3(.13,.78,1.38),vec3(1.38,.47,.030),hostile);
  vec3 white=mix(vec3(1.42,1.62,1.72),vec3(1.60,1.16,.56),hostile);
  vec3 color;float gain;
  if(seated>.5){
    // Reconstruct the hot core inside one cross section. The player's own plume can move across
    // the entire windshield during a locked flyby; fade the common near volume before eye projection.
    float core=exp(-8.*r2)*(1.-smoothstep(.04,.72,u));
    color=mix(mix(edge,burn,.40+.34*torn*(1.-u)),white,core*(.52+.48*diamond));
    gain=(.24*torn*(1.-u*.6)+.74*core)*(.72+.28*diamond);
    if(hostile<.5){
      safe*=smoothstep(2.8,8.,eyeDistance)*.32;
      float forward=dot((P-cabinEye)/max(eyeDistance,.001),cabinForward);
      safe*=1.-smoothstep(.78,.94,forward);
    }
  }else if(layer>1.5){
    color=mix(burn,white,.56+.44*max(diamond,1.-u*1.4));
    gain=.60*(.30+1.15*diamond)*(1.-smoothstep(.16,1.,u));
  }else if(layer>.5){
    color=mix(edge,burn,clamp(.92-.74*u+.34*diamond+.16*roll,0.,1.));
    gain=.40*torn*(.66+.70*diamond)*exp(-1.7*u)*(1.-smoothstep(.62,1.,u));
  }else{
    color=mix(edge,burn,.22*(1.-u)+.10*roll+.08);
    gain=.125*mix(torn,1.,.35)*exp(-1.35*u)*(1.-smoothstep(.45,1.,u));
  }
  float opacity=(1.-exp(-density*gain*(.22+power*2.05)))*safe*mix(1.,.42,axial);
  if(opacity<.0025)discard;
  gl_FragColor=vec4(color,opacity);
  #include <colorspace_fragment>
  // Emission mostly adds. A little coverage keeps the core readable against a bright sky.
  gl_FragColor=vec4(gl_FragColor.rgb*opacity*(1.06+power*.34),opacity*mix(layer>1.5?.72:.40,.84,hostile));
}`;

const deckVertex=`attribute vec2 irradiance;varying vec2 at;varying vec2 source;
void main(){at=uv*2.-1.;source=irradiance;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`;
const deckFragment=`varying vec2 at;varying vec2 source;
void main(){float r=length(at),spot=exp(-4.9*r*r),alpha=spot*(1.-smoothstep(.69,1.,r))*source.x;
  if(alpha<.006)discard;
  vec3 cool=mix(vec3(.018,.43,.68),vec3(.33,.91,1.),spot);
  vec3 warm=mix(vec3(.69,.17,.024),vec3(1.04,.55,.21),spot);
  gl_FragColor=vec4(mix(cool,warm,source.y),alpha);
  #include <colorspace_fragment>
}`;
const valveVertex=`attribute float preheat;varying vec2 aperture;varying float charge;
void main(){aperture=position.xy;charge=preheat;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`;
const valveFragment=`varying vec2 aperture;varying float charge;
void main(){float r=length(aperture);
  float iris=(1.-smoothstep(.63,.99,r))*(.54+.46*exp(-4.*r*r));
  float alpha=iris*(.09+.76*charge);if(alpha<.008)discard;
  gl_FragColor=vec4(mix(vec3(.045,.50,.72),vec3(.68,.98,1.12),charge),alpha);
  #include <colorspace_fragment>
}`;

function dynamic(count,size){
  return new T.InstancedBufferAttribute(new Float32Array(count*size),size).setUsage(T.DynamicDrawUsage);
}
function washGeometry(capacity){
  const g=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  g.setAttribute('irradiance',dynamic(capacity,2));return g;
}
function valveGeometry(){
  const g=new T.CircleGeometry(1,24);g.setAttribute('preheat',dynamic(2,1));return g;
}
function instances(scene,geometry,material,count,name){
  const mesh=new T.InstancedMesh(geometry,material,count);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;mesh.visible=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);return mesh;
}
function resizeInstances(mesh,geometry,capacity){
  mesh.dispose();mesh.geometry.dispose();mesh.geometry=geometry;mesh.instanceMatrix=dynamic(capacity,16);
}

export class AssaultExhaust{
  constructor(scene){
    this.clock={value:0};this.seated={value:0};this.eye={value:new T.Vector3()};this.forward={value:new T.Vector3(0,0,-1)};this.capacity=64;
    this.flow=instances(scene,plumeGeometry(this.capacity),new T.ShaderMaterial({
      vertexShader:plumeVertex,fragmentShader:plumeFragment,uniforms:{clock:this.clock,seated:this.seated,cabinEye:this.eye,cabinForward:this.forward},transparent:true,
      premultipliedAlpha:true,depthTest:true,depthWrite:false,toneMapped:false
    }),this.capacity*layers,'assault-nozzle-jets');
    this.flow.renderOrder=4;
    this.wash=instances(scene,washGeometry(this.capacity),new T.ShaderMaterial({
      vertexShader:deckVertex,fragmentShader:deckFragment,transparent:true,depthTest:true,depthWrite:false,
      blending:T.AdditiveBlending,toneMapped:false
    }),this.capacity,'assault-deck-heat');
    this.igniters=instances(scene,valveGeometry(),new T.ShaderMaterial({
      vertexShader:valveVertex,fragmentShader:valveFragment,transparent:true,depthTest:true,depthWrite:false,
      blending:T.AdditiveBlending,toneMapped:false
    }),2,'nozzle-valve-preheat');
    this.emitters=[];this.length=0;this.mode='idle';this.playerSockets=0;
  }
  clear(){
    for(const mesh of [this.flow,this.wash,this.igniters]){mesh.count=0;mesh.visible=false;}
    this.emitters.length=0;this.length=0;this.mode='idle';this.playerSockets=0;
    for(const emitter of exhaustIrradiance.value)emitter.w=0;
  }
  begin(run,reduced,seated=false,displayTime=run.time){
    this.clear();
    this.clock.value=reduced?0:displayTime;
    this.dt=clamp(displayTime-(this.shown??displayTime),0,.05);this.shown=displayTime;
    this.seated.value=seated?1:0;this.shells=seated?1:layers;
    const possible=(run.units.length+1)*12;
    if(possible>this.capacity){
      this.capacity=T.MathUtils.ceilPowerOfTwo(possible);
      resizeInstances(this.flow,plumeGeometry(this.capacity),this.capacity*layers);
      resizeInstances(this.wash,washGeometry(this.capacity),this.capacity);
    }
    // Ten common cross sections per nozzle in stereo. Exterior cameras keep all three twenty-section layers.
    this.flow.geometry.setDrawRange(0,seated?60:120);
  }
  preheat(rig,charge){
    const levels=this.igniters.geometry.attributes.preheat;
    for(const port of rig.nozzles){
      const i=this.igniters.count++,r=port.userData.throatRadius;
      outlet.copy(axis).transformDirection(port.matrixWorld);
      form.position.setFromMatrixPosition(port.matrixWorld).addScaledVector(outlet,-r*.38);
      form.quaternion.setFromRotationMatrix(port.matrixWorld);form.scale.setScalar(r*.79);form.updateMatrix();
      this.igniters.setMatrixAt(i,form.matrix);levels.setX(i,charge);
    }
  }
  // Each motor owns its temperature. The demand is a force: drag to overcome, a change
  // of velocity to produce and, off the deck, the weight of the machine. A bell burns
  // only as far as it points along that force, lights with a pop and cools on its own.
  add(run,body,rig,reduced){
    const player=body===run.actor,velocity=body.travelVelocity,dt=this.dt??0;
    const speed=velocity?Math.hypot(velocity.x,velocity.y,velocity.z):0;
    const charging=player&&body.abPhase==='charge'&&!body.enDepleted;
    const drive=rig.drive??={first:0,count:0,speed:0,power:0,length:0,mode:'idle',seen:-1,quick:false,last:new T.Vector3(),push:new T.Vector3()};
    drive.first=this.emitters.length;drive.count=0;drive.speed=speed;drive.power=drive.length=0;
    drive.mode=charging?'charge':'idle';
    const ports=rig.watched?.plumes??rig.exhaustPorts;
    if(run.status!=='active'||body.hp<=0){for(const port of ports)port.userData.heat=0;return;}
    const walking=rig.motor?.mode==='walk'&&!charging;
    const floating=!walking&&rig.legKind==='quad'&&(body.hovering||(!player&&rig.motor?.hover>.34));
    const driven=!walking&&(speed>.045||floating);
    if(!rig.watched&&(charging||driven||drive.warm))rig.root.updateWorldMatrix(true,true);
    if(charging)this.preheat(rig,clamp(body.abCharge||0,0,1));
    if(player)this.mode=drive.mode;
    if(!driven&&!drive.warm)return;
    const quick=body.qb>0||body.flight?.dash>0||!!body.bossMotion||!!rig.signal?.quick;
    if(driven)drive.mode=body.ab?'assault':quick?'quick':floating?'hover':charging?'charge':velocity.y>3?'lift':velocity.y< -3?'descent':body.glide?'glide':'travel';
    const vx=velocity?.x??0,vy=velocity?.y??0,vz=velocity?.z??0;
    if(run.time-drive.seen>.12||run.time<drive.seen){drive.push.set(0,0,0);drive.last.set(vx,vy,vz);}
    else if(dt>0){
      need.set(vx,vy,vz).sub(drive.last).multiplyScalar(1/dt).clampLength(0,150);
      drive.push.lerp(need,1-Math.exp(-15*dt));drive.last.set(vx,vy,vz);
    }
    drive.seen=run.time;
    const unitScale=player?1:clamp(body.radius/2.4,.77,1.75);
    const portSpeed=player?run.frame.speed:body.spec?.speed||20;
    const reserve=player&&body.enDepleted?.48:1;
    need.set(vx*.80,vy*.80,vz*.80).addScaledVector(drive.push,.30);
    if(!body.grounded||floating)need.y+=8.6;
    const demand=need.length();
    if(demand>.01)wake.copy(need).multiplyScalar(-1/demand);else wake.set(0,-1,0);
    drive.power=!driven?0:Math.max(body.ab?1:quick?.94:0,.15*T.MathUtils.smoothstep(speed,.045,2.1)+.85*clamp(demand/(portSpeed*1.22+11),0,1)**.8)*reserve;
    const floor=player?(body.abFloor??terrainHeight(body,run.stage)):terrainHeight(body,run.stage);
    let best=0,heart=0;fireAt.set(0,0,0);
    for(const port of ports){
      outlet.copy(axis).transformDirection(port.matrixWorld);
      port.userData.driveAlignment=outlet.dot(wake);
      best=Math.max(best,port.userData.driveAlignment);
    }
    const burst=quick&&!drive.quick||body.ab&&!drive.ab;drive.quick=quick;drive.ab=!!body.ab;drive.warm=false;
    // A thruster a hundred metres away would be thinner than one pixel. Widen it just enough to stay a line.
    const range=player?0:Math.hypot(body.x-run.actor.x,body.y-run.actor.y,body.z-run.actor.z);
    for(const port of ports){
      const data=port.userData,alignment=data.driveAlignment,heel=data.role==='lift',sustain=driven&&heel&&floating;
      const trimmer=data.role==='side'||data.role==='brake'||data.role==='dorsal';
      // The main bells never go dark while the boosters are on: a short pilot flame stays lit under any vector.
      const pilot=driven&&(data.role==null||data.role==='main')&&speed>2.1?.17+.20*drive.power:0;
      const lit=driven&&(sustain||pilot>0||alignment>=Math.max(.24,best*.46));
      const coupling=alignment<Math.max(.24,best*.46)?0:clamp(alignment/Math.max(.01,best),0,1);
      const target=!lit?0:Math.max(sustain?.412:0,pilot*reserve,(coupling>0?1:0)*drive.power*(.26+.74*coupling*coupling)*(trimmer&&!quick&&!body.ab?.72:1)*(heel&&rig.watched?.model==='tern'?.30:1));
      const before=data.heat??0,heat=before+(target-before)*(1-Math.exp(-dt*(target>before?25:9.5)));
      if(lit&&(burst||before<.05&&target>.24))data.pop=1;
      data.pop=Math.max(0,(data.pop??0)-dt*6.4);
      data.heat=dt>0?heat:Math.max(before,target);
      const pressure=Math.min(1.25,data.heat*(1+.40*data.pop*data.pop));
      if(pressure<.034)continue;
      drive.warm=true;
      outlet.copy(axis).transformDirection(port.matrixWorld);
      // Gas leaves along the bell, then the slipstream bends it.
      if(sustain)stream.set(-vx*.012,-1,-vz*.012).normalize();
      else stream.copy(outlet).multiplyScalar(30+44*pressure).addScaledVector(wind.set(vx,vy,vz),-.72).normalize();
      const radius=data.throatRadius*clamp(range*.0015/data.throatRadius,1,2.);
      const length=Math.min(18.5,Math.max(sustain?1.67*unitScale:0,data.throatRadius*(3.2+15.5*pressure+7*data.pop)*(body.ab?1.62:quick?1.30:1)*(trimmer?.66:heel?.84:1)*Math.sqrt(radius/data.throatRadius)));
      drive.length=Math.max(drive.length,length);
      const i=this.emitters.length;this.emitters.push(port);drive.count++;
      socket.setFromMatrixPosition(port.matrixWorld);orientation.setFromRotationMatrix(port.matrixWorld);
      const share=pressure*data.throatRadius;heart+=share;fireAt.addScaledVector(socket,share).addScaledVector(stream,share*length*.30);
      form.position.copy(socket);form.quaternion.copy(orientation);form.scale.set(radius,radius,length);form.updateMatrix();
      const {thrust,surface}=this.flow.geometry.attributes;
      for(let k=0;k<this.shells;k++){
        const j=i*this.shells+k;this.flow.setMatrixAt(j,form.matrix);
        thrust.setXYZW(j,stream.x,stream.y,stream.z,pressure);surface.setXY(j,floor,player?0:1);
      }
      if(player&&drive.count<=exhaustIrradiance.value.length){
        const along=Math.min(length*.36,radius*3.5);
        exhaustIrradiance.value[drive.count-1].set(socket.x+outlet.x*along,socket.y+outlet.y*along,socket.z+outlet.z*along,pressure*(heel?.61:.94));
      }
      const drop=socket.y-floor;
      if(drop<.015||drop>5.5)continue;
      const hit=stream.y<-.05?drop/-stream.y:Infinity;
      const reaches=hit<length*1.25,fade=reaches?1:Math.max(0,1-drop/(1.35+pressure*2.3))*.46;
      if(fade*pressure<.027)continue;
      const reach=reaches?hit:Math.min(length*.36,1.2);
      form.rotation.set(0,Math.atan2(stream.x,stream.z),0);
      form.position.set(socket.x+stream.x*reach,floor+.057,socket.z+stream.z*reach);
      const width=radius*4.0+.36+pressure*1.62+drop*.13;
      form.scale.set(width,1,width*(1.15+.35*(1-Math.abs(stream.y))));form.updateMatrix();
      const n=this.wash.count++;this.wash.setMatrixAt(n,form.matrix);
      this.wash.geometry.attributes.irradiance.setXY(n,Math.min(1,fade*pressure)*(reduced?.5:.80),player?0:1);
    }
    if(heart>0){
      // The bells of one machine are one lamp behind its back.
      fireAt.multiplyScalar(1/heart);
      const glow=Math.min(1.25,heart*(player?.62:.50)/unitScale)*(reduced?.6:1);
      fires.add(fireAt.x,fireAt.y,fireAt.z,player?0x6fbcff:0xff9445,.25+2.3*glow,8+9*glow);
    }
    if(player){this.mode=drive.mode;this.length=drive.length;this.playerSockets=drive.count;}
  }
  end(){
    this.flow.count=this.emitters.length*this.shells;
    for(const mesh of [this.flow,this.wash,this.igniters]){
      mesh.visible=mesh.count>0;
      uploadActive(mesh.instanceMatrix,mesh.count);
    }
    uploadActive(this.flow.geometry.attributes.thrust,this.flow.count);
    uploadActive(this.flow.geometry.attributes.surface,this.flow.count);
    uploadActive(this.wash.geometry.attributes.irradiance,this.wash.count);
    uploadActive(this.igniters.geometry.attributes.preheat,this.igniters.count);
  }
}
