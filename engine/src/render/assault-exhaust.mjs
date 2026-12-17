import * as T from 'three';
import {uploadActive} from './instances.mjs';
import {exhaustIrradiance} from './armor-finish.mjs';
import {terrainHeight} from '../engine/space.mjs';

const axis=new T.Vector3(0,0,1),socket=new T.Vector3();
const outlet=new T.Vector3(),stream=new T.Vector3(),wake=new T.Vector3(),orientation=new T.Quaternion(),form=new T.Object3D();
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
const plumeVertex=/* glsl */`
attribute float shell;attribute vec4 thrust;attribute vec2 surface;
uniform float clock,seated;uniform vec3 cabinEye;
varying vec2 sampleUV,terrain;varying vec3 P;
varying float layer,u,power,cell,phase,axial;
void main(){
  bool cabin=seated>.5;
  layer=cabin?0.:shell;power=thrust.w;u=position.z*(cabin?2.:1.);terrain=surface;sampleUV=position.xy;
  float seed=float(cabin?gl_InstanceID:gl_InstanceID/3)*1.713;
  vec3 mouth=instanceMatrix[3].xyz;
  vec3 initial=normalize(instanceMatrix[2].xyz),desired=thrust.xyz;
  float throat=length(instanceMatrix[0].xyz),lengthM=length(instanceMatrix[2].xyz);
  float extent=layer>1.5?.68:layer>.5?.88:1.,t=u*extent,decay=exp(-t*14.);
  vec3 center=mouth+lengthM*(desired*t+(initial-desired)*(1.-decay)/14.);
  vec3 tangent=normalize(mix(desired,initial,decay));
  vec3 ray=normalize((cabin?cabinEye:cameraPosition)-center);axial=abs(dot(ray,tangent));
  vec3 across=cross(tangent,ray);
  if(length(across)<.001)across=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
  across=normalize(across);
  vec3 along=normalize(cross(ray,across));
  phase=clock*(2.6+1.7*power)-seed;
  cell=.5+.5*cos(t*(28.+10.*power)-phase*2.4);
  float open=smoothstep(0.,.28,u),tail=1.-.55*smoothstep(.42,1.,u);
  float spread=layer>1.5?.65+open*(.44+.50*power):layer>.5?1.02+open*(1.12+1.36*power):1.25+open*(1.88+2.20*power);
  float radius=throat*tail*spread*(1.+open*.11*(cell-.5));
  float wander=sin(14.*t+seed-phase)*sin(9.*t+seed*.35+.7*phase);
  center+=across*(wander*throat*open*(layer<.5?.39:.13));
  // The overlapping sample length follows the jet tangent in metres. A side-on jet never breaks into separate dots.
  vec3 slice=along*radius+tangent*(lengthM*extent*(cabin?.10:.05)*1.40);
  P=center+across*(position.x*radius)+slice*position.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const plumeFragment=/* glsl */`
uniform float seated;uniform vec3 cabinEye,cabinForward;
varying vec2 sampleUV,terrain;varying vec3 P;
varying float layer,u,power,cell,phase,axial;
void main(){
  float r2=dot(sampleUV,sampleUV);
  if(r2>=1.)discard;
  float eyeDistance=distance(seated>.5?cabinEye:cameraPosition,P);
  float safe=smoothstep(.76,1.52,eyeDistance)*smoothstep(terrain.x+.012,terrain.x+.10,P.y);
  float density=exp(-2.25*r2)*(1.-smoothstep(.65,1.,r2));
  float diamond=pow(cell,2.6),hostile=terrain.y,tail=1.-smoothstep(.06,1.,u);
  float vein=.5+.5*sin(sampleUV.x*5.+u*28.-phase*2.+1.75*sin(u*17.+phase+sampleUV.y));
  vec3 blue=mix(vec3(.011,.30,1.14),vec3(1.22,.135,.020),hostile);
  vec3 hot=mix(vec3(.095,1.02,1.39),vec3(1.55,.74,.19),hostile);
  vec3 color;float shellDensity;
  if(seated>.5){
    // Reconstruct the hot core inside one cross section. The player's own plume can move across
    // the entire windshield during a locked flyby; fade the common near volume before eye projection.
    float core=exp(-9.*r2)*tail;
    color=mix(mix(blue,hot,.34+.29*vein),vec3(1.47,1.51,1.49),core*(.47+.32*diamond));
    shellDensity=.42+.48*core;
    if(hostile<.5){
      safe*=smoothstep(2.8,8.,eyeDistance)*.32;
      float forward=dot((P-cabinEye)/max(eyeDistance,.001),cabinForward);
      safe*=1.-smoothstep(.78,.94,forward);
    }
  }else if(layer>1.5){
    color=mix(hot,vec3(1.63,1.69,1.67),.39+.51*tail);
    shellDensity=.53*(.65+.35*diamond);
  }else if(layer>.5){
    color=mix(blue,hot,.48+.34*diamond+.14*vein);
    shellDensity=.35*(.60+.40*diamond);
  }else{
    color=mix(blue,hot,.16+.32*vein);
    shellDensity=.22*(.54+.46*vein);
  }
  float opacity=(1.-exp(-density*shellDensity*tail*(.21+power*1.99)))*safe*mix(1.,.45,axial);
  if(opacity<.002)discard;
  gl_FragColor=vec4(color,opacity);
  #include <colorspace_fragment>
  gl_FragColor.rgb*=opacity*(1.+power*.22);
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
  add(run,body,rig,reduced){
    const player=body===run.actor,velocity=body.travelVelocity;
    const speed=velocity?Math.hypot(velocity.x,velocity.y,velocity.z):0;
    const charging=player&&body.abPhase==='charge'&&!body.enDepleted;
    const drive=rig.drive??={first:0,count:0,speed:0,power:0,length:0,mode:'idle'};
    drive.first=this.emitters.length;drive.count=0;drive.speed=speed;drive.power=drive.length=0;
    drive.mode=charging?'charge':'idle';
    if(run.status!=='active'||body.hp<=0)return;
    if(rig.motor?.mode==='walk'&&!charging)return;
    const floating=rig.legKind==='quad'&&(body.hovering||(!player&&rig.motor?.hover>.34));
    if(charging||speed>.045||floating)rig.root.updateWorldMatrix(true,true);
    if(charging)this.preheat(rig,clamp(body.abCharge||0,0,1));
    if(player)this.mode=drive.mode;
    if(!(speed>.045||floating))return;
    if(speed>.045)stream.set(-velocity.x,-velocity.y,-velocity.z).multiplyScalar(1/speed);
    else stream.set(0,-1,0);
    wake.copy(stream);
    const quick=body.qb>0||body.flight?.dash>0||!!body.bossMotion||rig.signal?.quick;
    drive.mode=body.ab?'assault':quick?'quick':floating?'hover':charging?'charge':velocity.y>3?'lift':velocity.y< -3?'descent':body.glide?'glide':'travel';
    const unitScale=player?1:clamp(body.radius/2.4,.77,1.75);
    const portSpeed=player?run.frame.speed:body.spec?.speed||20;
    const response=T.MathUtils.smoothstep(speed,.045,2.1);
    const reserve=player&&body.enDepleted?.48:1;
    const demand=clamp(speed/(portSpeed*2.65),0,1);
    drive.power=response*(.17+.83*Math.sqrt(demand))*reserve;
    drive.length=Math.min(18.5,(.125*speed+.125*Math.sqrt(speed))*(body.ab?1.09:quick?1.02:1))*unitScale*reserve;
    const floor=player?(body.abFloor??terrainHeight(body,run.stage)):terrainHeight(body,run.stage);
    const ports=rig.watched?.plumes??rig.exhaustPorts;
    let best=0;
    for(const port of ports){
      outlet.copy(axis).transformDirection(port.matrixWorld);
      port.userData.driveAlignment=outlet.dot(stream);
      best=Math.max(best,port.userData.driveAlignment);
    }
    for(const port of ports){
      const alignment=port.userData.driveAlignment;
      const heel=port.userData.role==='lift',sustain=heel&&floating;
      if(!sustain&&(speed<=.045||alignment<Math.max(.29,best*.53)))continue;
      if(sustain)stream.set(wake.x*.23,-1,wake.z*.23).normalize();
      else stream.copy(wake);
      const coupling=clamp(alignment/Math.max(.01,best),0,1);
      const pressure=Math.max(sustain?.412:0,drive.power*(.34+.66*coupling*coupling));
      const length=Math.max(sustain?1.67*unitScale:0,drive.length*(.37+.63*coupling)*(heel&&stream.y>-.55?.74:1));
      const i=this.emitters.length;this.emitters.push(port);drive.count++;
      const radius=port.userData.throatRadius;
      socket.setFromMatrixPosition(port.matrixWorld);orientation.setFromRotationMatrix(port.matrixWorld);
      outlet.copy(axis).transformDirection(port.matrixWorld);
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
      const reaches=hit<length,fade=reaches?1:Math.max(0,1-drop/(1.35+pressure*2.3))*.46;
      if(fade*pressure<.027)continue;
      const reach=reaches?hit:Math.min(length*.36,1.2);
      form.rotation.set(0,Math.atan2(stream.x,stream.z),0);
      form.position.set(socket.x+stream.x*reach,floor+.057,socket.z+stream.z*reach);
      const width=radius*4.0+.36+pressure*1.62+drop*.13;
      form.scale.set(width,1,width*(1.15+.35*(1-Math.abs(stream.y))));form.updateMatrix();
      const n=this.wash.count++;this.wash.setMatrixAt(n,form.matrix);
      this.wash.geometry.attributes.irradiance.setXY(n,fade*pressure*(reduced?.5:.80),player?0:1);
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
