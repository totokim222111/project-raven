import * as T from 'three';
import {PlasmaRibbons} from './plasma-ribbons.mjs';
import {puffCode} from './air-dust.mjs';

const capacity=14;
const origin=new T.Vector3(),end=new T.Vector3(),scorch=new T.Color();
const up=new T.Vector3(0,1,0),oriented=new T.Quaternion(),eyePosition=new T.Vector3();
const span=new T.Vector3(),sight=new T.Vector3(),side=new T.Vector3(),bellyA=new T.Vector3(),bellyB=new T.Vector3(),tip=new T.Vector3();

function stream(geometry,name,size){
  const attr=new T.InstancedBufferAttribute(new Float32Array(capacity*size),size);
  attr.setUsage(T.DynamicDrawUsage);geometry.setAttribute(name,attr);return attr;
}

export class ContactEffects{
  constructor(scene){
    const quad=new T.PlaneGeometry(1,1),geo=new T.InstancedBufferGeometry();
    geo.index=quad.index;geo.setAttribute('position',quad.attributes.position);geo.setAttribute('uv',quad.attributes.uv);
    this.centers=stream(geo,'centerSize',4);this.axes=stream(geo,'axisAngle',4);this.tiles=stream(geo,'tileOpacity',2);this.team=stream(geo,'contactTone',1);
    // A burst is drawn, not looked up: a white pressure flash, needles thrown off the
    // struck face and a thin front. `tileOpacity.x` is 0..8 through its life, +8 when heavy.
    const material=new T.ShaderMaterial({
      transparent:true,premultipliedAlpha:true,depthTest:true,depthWrite:false,toneMapped:false,
      vertexShader:`
        attribute vec4 centerSize,axisAngle;attribute vec2 tileOpacity;attribute float contactTone;
        varying vec2 at;varying float opacity,tone,seed,facingOff;
        void main(){
          vec4 mv=viewMatrix*vec4(centerSize.xyz,1.);
          vec2 projected=(viewMatrix*vec4(axisAngle.xyz,0.)).xy;
          float angle=axisAngle.w;facingOff=smoothstep(.10,.62,length(projected));
          if(dot(projected,projected)>.01)angle=atan(projected.y,projected.x);
          float c=cos(angle),s=sin(angle);
          float size=min(centerSize.w,max(.01,-mv.z)*.25);
          mv.xy+=mat2(c,s,-s,c)*position.xy*size;
          at=position.xy*2.;tone=contactTone+tileOpacity.x*.01;seed=fract(axisAngle.w*.1713)*97.;
          opacity=tileOpacity.y*smoothstep(.8,3.2,-mv.z);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`
        varying vec2 at;varying float opacity,tone,seed,facingOff;
        float pick(float n){return fract(sin(n*12.9898+seed)*43758.5453);}
        float needles(float a,float r,float count,float reach,float salt){
          float q=a/6.28318*count,i=mod(floor(q),count),long_=pick(i+salt);
          // Metal leaves along the outward face. Little of it goes back through the armour.
          float lean=mix(1.,mix(.34,1.12,.5+.5*cos((i+.5)/count*6.28318-3.14159)),facingOff);
          float L=reach*mix(.38,1.,long_*long_)*lean,off=(pick(i*1.7+salt)-.5)*.46;
          float k=clamp(r/L,0.,1.),width=(.30+.12*long_)*(1.-k)*min(1.,.16/r);
          return smoothstep(width,width*.25,abs(fract(q)-.5-off))*(1.-k*k)*step(r,L);
        }
        void main(){
          float r=length(at);if(r>=1.)discard;
          float team=floor(tone+.02),frame=fract(tone+.02)*100.-2.,heavy=step(7.995,frame),t=clamp((frame-8.*heavy)*.125,0.,1.);
          float a=atan(at.y,at.x)+3.14159,open=1.-pow(1.-t,3.4),cool=pow(1.-t,2.2);
          float flash=exp(-t*mix(13.,8.5,heavy)),core=exp(-r*r*mix(120.,62.,heavy)*(1.+t*6.))*flash*1.9;
          float burst=needles(a,r,mix(11.,17.,heavy),.26+.72*open,1.)+.62*needles(a,r,mix(19.,29.,heavy),.16+.56*open,41.);
          // The roots go dark first, so the needles travel outward instead of shrinking.
          burst*=smoothstep(open*.62-.20,open*.62+.16,r+.10*(1.-t))*cool;
          float front=exp(-pow((r-.88*open)*17.,2.))*(1.-t)*(.10+.17*heavy);
          float glow=exp(-r*r*11.)*flash*.30;
          vec3 ink=team>2.5?vec3(1.,.50,.13):team>1.5?vec3(1.,.66,.34):team>.5?vec3(1.,.20,.055):vec3(1.,.42,.085);
          vec3 color=ink*(glow+front)+mix(ink,vec3(1.,.95,.84),clamp(core+cool*.55-r*.35,0.,1.))*(core+burst*1.15);
          float alpha=clamp(core+burst*.8+glow*.35,0.,1.)*opacity;
          color*=opacity;if(max(alpha,color.r+color.b)<.012)discard;
          gl_FragColor=vec4(color,1.);
          #include <colorspace_fragment>
          gl_FragColor=vec4(gl_FragColor.rgb*clamp(max(alpha,max(color.r,color.b)),0.,1.),alpha*.62);
        }`,
    });
    this.mesh=new T.Mesh(geo,material);this.mesh.name='armour contact bursts';this.mesh.frustumCulled=false;
    this.mesh.renderOrder=6;this.mesh.visible=false;scene.add(this.mesh);
    this.sparks=new PlasmaRibbons(scene,'tapered-contact-ejecta',208,false);
    this.contacts=Array.from({length:capacity},()=>({
      position:new T.Vector3(),normal:new T.Vector3(),side:new T.Vector3(),cross:new T.Vector3(),life:0,age:1,
    }));
    this.serial=0;this.reset();
  }
  reset(){
    for(const c of this.contacts)c.life=0;
    this.mesh.geometry.instanceCount=0;this.mesh.visible=false;this.sparks.finish();
  }
  strike(e,stagger=false){
    const id=e.id,close=e.melee||['blade','lash','smash','charge'].includes(e.action);
    const heavy=stagger||e.breaker||e.direct||close;
    const recent=this.contacts.find(c=>c.life>c.age&&c.id===id&&c.age<.062&&(!close||e.swingId==null||c.swingId===e.swingId));
    if(recent&&(!heavy||recent.heavy))return;
    const c=recent||this.contacts.find(p=>p.age>=p.life)||this.contacts.reduce((a,b)=>a.age/a.life>b.age/b.life?a:b);
    if(!recent){
      c.position.copy(e.pos);c.normal.copy(e.normal||{x:0,y:.35,z:1}).normalize();
      c.position.addScaledVector(c.normal,.12);
    }
    c.guard=!!e.guarded;c.ricochet=!!e.ricochet;c.fracture=stagger||e.feedback?.grade==='weak';
    c.id=id;c.heavy=heavy&&!c.ricochet;c.close=close;c.swingId=e.swingId;c.surface=e.impactClass;c.action=e.action;
    c.tone=e.guarded?2:id==='player'?1:close?3:0;c.age=0;c.life=c.ricochet?.15:close?.43:heavy ? .35 : .235;c.seed=++this.serial*2.39996;
    c.size=c.ricochet?2.1:close?(e.guarded?7.7:9.2)+1.85*(e.force||.5):heavy?6.8+1.5*(e.force||.5):3.8+1.4*(e.force||.3);
    c.side.set(0,1,0);if(Math.abs(c.normal.y)>.88)c.side.set(1,0,0);
    c.side.cross(c.normal).normalize();c.cross.crossVectors(c.normal,c.side);
  }
  update(dt,low,reduced,streaks,view=null){
    let count=0;
    if(view?.eyeCenter)eyePosition.copy(view.eyeCenter);else if(view)view.camera.getWorldPosition(eyePosition);
    const max=reduced?3:low?7:capacity;
    for(const c of this.contacts){
      if(c.age>=c.life)continue;
      const t=c.age/c.life;c.age+=dt;
      if(count>=max)continue;
      this.centers.setXYZW(count,c.position.x,c.position.y,c.position.z,c.size);
      this.axes.setXYZW(count,c.normal.x,c.normal.y,c.normal.z,c.seed);
      this.tiles.setXY(count,(c.heavy?8:0)+Math.min(7.96,t*8),(reduced ? .56 : .97)*Math.min(1,(1-t)*5));
      this.team.setX(count,c.tone);
      count++;
      if(view&&c.guard&&t<.91){
        // A short, projected fan across the armour, tangent to the contact.
        const span=low?6:11,arc=c.close?.95:1.36,r=(c.heavy?2.6:1.7)*(.4+Math.sqrt(t));
        for(let j=0;j<=span;j++){
          const a=c.seed*.73+(j/span-.5)*arc*Math.PI;
          end.copy(c.position).addScaledVector(c.side,Math.cos(a)*r).addScaledVector(c.cross,Math.sin(a)*r).addScaledVector(c.normal,-r*.22);
          if(j>0)streaks.line(origin,end,(1-t)*.18+.035,0x76ecff,'edge',.85*(1-t),c.seed);
          origin.copy(end);
        }
      }
      if(view&&c.heavy&&!c.guard&&!c.close&&t<.79){
        const size=(c.fracture?3.95:2.26)*Math.sqrt(t+.18);
        tip.copy(c.position).addScaledVector(c.normal,t*1.3);tip.y+=t*t*.74;
        view.vapor.add(tip.x,tip.y,tip.z,size*1.25,size*1.08,puffCode(c.seed*.159,.12+t),c.fracture?0x9b8876:0x736c67,view.facing);
      }
      if(c.close&&view){
        const guard=c.tone===2,barrier=c.surface==='barrier',core=c.surface==='warden'&&!guard;
        const radius=(guard?2.9:c.action==='smash'||c.action==='charge'?3.9:3.2)*Math.sqrt(Math.max(.01,t));
        oriented.setFromUnitVectors(up,c.normal);
        const color=guard?(barrier?0xffaf58:0xffcd83):core?0xffdb9b:0xffc793;
        view.rings.add(c.position.x,c.position.y,c.position.z,radius,1,radius,color,oriented);
        if(t<.56){
          const flare=(guard?7.4:core?9.6:8.4)*(1-t*1.4)*(reduced?.62:1);
          const size=Math.min(flare,c.position.distanceTo(eyePosition)*(low||reduced?.22:.42));
          view.flares.add(c.position.x,c.position.y,c.position.z,size,size,1,color,view.facing);
        }
      }
      if(t<.025||t>.90)continue;
      const guard=c.tone===2;
      const rays=c.close?(reduced?3:low?6:12):reduced?1:c.heavy?(low?4:c.fracture?15:10):low?2:6;
      const reach=c.close?(c.surface==='warden'&&!guard?10.4:guard?8.4:9.3):c.heavy?3.4:2.15;
      for(let i=0;i<rays;i++){
        const angle=c.seed+i*2.39996,r=reach*(.77+.23*Math.cos(i+c.seed));
        const clock=c.close?1-Math.pow(1-t,2.9):t*(1-.24*t);
        const normal=c.ricochet?.22:guard?.39:.60;
        const dx=c.normal.x*normal+c.side.x*Math.cos(angle)*.83+c.cross.x*Math.sin(angle)*.83;
        const dy=c.normal.y*normal+c.side.y*Math.cos(angle)*.83+c.cross.y*Math.sin(angle)*.83;
        const dz=c.normal.z*normal+c.side.z*Math.cos(angle)*.83+c.cross.z*Math.sin(angle)*.83;
        end.set(c.position.x+dx*clock*r,c.position.y+dy*clock*r-(c.close?.78:1.75)*t*t,c.position.z+dz*clock*r);
        const trail=Math.min(clock*r,(1-t)*r*(c.close?.43:c.ricochet?.34:.20));
        origin.set(end.x-dx*trail,end.y-dy*trail+.06*t,end.z-dz*trail);
        const warm=i%3===0?0xffdf92:i%3===1?0xff8a44:0xffba68;
        if(view&&!c.ricochet&&(c.close||c.heavy&&!guard)){
          // A molten fragment has a thin cooling tail, a hot belly and a pointed
          // tip. This tapered profile stays readable without a flat star sprite.
          span.subVectors(end,origin);sight.subVectors(eyePosition,end);side.crossVectors(span,sight).normalize();
          const width=(.11+.10*((i*7)%5)/4)*(c.surface==='barrier'?1.17:1)*(1-t*.58);
          tip.lerpVectors(origin,end,.74);
          bellyA.copy(tip).addScaledVector(side,-width);bellyB.copy(tip).addScaledVector(side,width);
          this.sparks.quad(origin,origin,bellyA,bellyB,warm,0,.74,.25,1);
          this.sparks.quad(bellyA,bellyB,end,end,0xffe3a3,.74,1,1,.75);
          tip.lerpVectors(origin,end,.61);
          bellyA.copy(tip).addScaledVector(side,-width*.43);bellyB.copy(tip).addScaledVector(side,width*.43);
          this.sparks.quad(bellyA,bellyB,end,end,0xffefba,.61,1,.91,.42);
        }else streaks.line(origin,end,(c.heavy?.135:c.ricochet?.075:.092)*(1-t*.7),c.ricochet?0xfff0d2:guard?0x9fe2ff:c.tone===1?0xff7950:warm);
        if((c.close||c.fracture)&&view&&i%3===0){
          const size=(guard?.52:.38)*(1-t*.68);
          view.chips.add(end.x,end.y,end.z,size,size*.75,size*.49,scorch.setHex(guard?0xc8a579:0xff8a48).multiplyScalar((1-t)*(1-t)*.8),oriented);
          if(!reduced&&t<.55)view.flares.add(end.x,end.y,end.z,size*3.3,size*3.3,1,0xffa74d,view.facing);
        }
      }
    }
    this.mesh.geometry.instanceCount=count;this.mesh.visible=count>0;
    this.sparks.finish();
    if(count){this.centers.needsUpdate=true;this.axes.needsUpdate=true;this.tiles.needsUpdate=true;this.team.needsUpdate=true;}
  }
}

const local=new T.Vector3(),inverse=new T.Quaternion();
export class CockpitDamage{
  constructor(cabin){
    this.cabin=cabin;
    this.sectors=[[-.673,.145,-.801,.018,.25,.034],[.673,.145,-.801,.018,.25,.034],
      [0,.515,-.951,.27,.013,.026],[0,-.38,-.842,.20,.014,.038]].map(([x,y,z,w,h,d])=>{
      const material=new T.MeshBasicMaterial({color:0xff795c,transparent:true,depthWrite:false,toneMapped:false});
      const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);mesh.name='canopy-damage-direction';
      mesh.visible=false;cabin.add(mesh);return {mesh,time:0};
    });
  }
  hit(normal){
    if(!normal)return;
    this.cabin.getWorldQuaternion(inverse).invert();local.copy(normal).applyQuaternion(inverse);
    const index=Math.abs(local.x)>Math.max(.4,Math.abs(local.z)*.75)?(local.x<0?0:1):local.z<0||local.y>.45?2:3;
    this.sectors[index].time=.48;
  }
  update(dt,reduced){
    for(const light of this.sectors){
      light.time=Math.max(0,light.time-dt);light.mesh.visible=light.time>0;
      light.mesh.material.opacity=Math.min(1,light.time*4)*(reduced?.47:.87);
    }
  }
  reset(){for(const s of this.sectors){s.time=0;s.mesh.visible=false;}}
}
