import * as T from 'three';
import {Plates,sequence} from './tide-surface.mjs';
import {deckGrid} from './footfall.mjs';
import {weatherMap,cloudVertex,cloudFragment,spallVertex,solid,pool} from './leviathan-surge.mjs';
import {giantPose,sole} from './cast-rig.mjs';

// Retain the metre coordinates and panel seams used by deckSkin. Only the
// apron under the feet is subdivided; its diagonal matches pressureDeck.
export function flexibleQuay(root,material,o){
  const {nx,nz,stride,x,z,dx,dz}=deckGrid(o);
  const ids=[],b=new Plates();
  function tile(i,j,tint){
    const start=b.vertices.length/3,c=new T.Color(tint);
    for(let k=0;k<=4;k++)for(let q=0;q<=4;q++){
      const u=i*4+q,v=j*4+k;
      ids.push(u+v*stride);
      b.vertices.push(x+u*dx,o.y,z+v*dz);b.normals.push(0,1,0);
      b.tex.push(q*dx,(4-k)*dz,dx*4,dz*4);b.paint.push(c.r,c.g,c.b,-31);
      if(q<4&&k<4){
        const a=start+5*k+q;
        b.index.push(a,a+5,a+1,a+1,a+5,a+6);
      }
    }
  }
  function finish(){
    const g=b.mesh(root,material,'quay · articulated plates').geometry;
    const {position,normal,alloy}=g.attributes,paint=alloy.array.slice();
    for(const attr of [position,normal,alloy])attr.setUsage(T.DynamicDrawUsage);
    g.boundingSphere.radius+=1.5;
    let last,rev=0;
    return deck=>{
      if(deck===last&&rev===(deck?.revision??0))return;
      last=deck;
      if(rev===0&&!deck?.revision)return;
      rev=deck?.revision??0;
      const h=deck?.heights;
      for(let i=0;i<ids.length;i++){
        const k=ids[i],y=h?.[k]??0;
        position.setY(i,o.y+y);
        const sx=h&&k%stride&&k%stride<nx?(h[k-1]-h[k+1])/(2*dx):0;
        const sz=h&&k>=stride&&k<nz*stride?(h[k-stride]-h[k+stride])/(2*dz):0;
        const d=1/Math.hypot(sx,1,sz);
        normal.setXYZ(i,sx*d,d,sz*d);
        const v=Math.max(.19,1+.86*y);
        alloy.setXYZ(i,paint[4*i]*v,paint[4*i+1]*v,paint[4*i+2]*v);
      }
      position.needsUpdate=normal.needsUpdate=alloy.needsUpdate=true;
    };
  }
  return {tile,finish};
}

function ripples(root,low,map,giant){
  const count=low?8:16;
  const geometry=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2);
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{vapour:{value:map}},
    vertexShader:`varying vec2 p;varying vec3 fade;
      void main(){p=uv*2.-1.;fade=instanceColor;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p; varying vec3 fade;uniform sampler2D vapour;
      void main(){
        float r=length(p);
        if(r>1.)discard;
        float n=texture2D(vapour,p*.8).r;
        vec3 c=mix(vec3(.91,.78,.62),vec3(.48,.79,.96),fade.z);
        if(fade.y<0.){
          // A hot leading edge on the mechanical front, turbulence only behind it.
          float d=(r-.85)*(-fade.y/.85);
          float tip=1.-smoothstep(.08,.56,abs(d));
          float mist=smoothstep(-5.8,-.35,d)*smoothstep(-.22,.12,-d);
          float tail=1.-smoothstep(0.,.4,abs(d+2.25+n*.92));
          vec3 glow=mix(vec3(1.24,.30,.043),vec3(.12,.68,1.32),fade.z);
          gl_FragColor=vec4(mix(glow,vec3(1.95,1.76,1.52),tip*.77),
            min(1.,tip+mist*(.16+.54*n)+tail*.51)*fade.x);
        }else{
          float rim=abs(r-.85+(n-.5)*.11);
          float a=mix(.35*exp(-rim*17.)+.55*exp(-rim*78.),1.-smoothstep(.14,.99,r),fade.y);
          gl_FragColor=vec4(mix(c,vec3(.006,.009,.014),fade.y),a*fade.x);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const mesh=new T.InstancedMesh(geometry,material,count);mesh.frustumCulled=false;
  mesh.name='ground pressure';mesh.renderOrder=2;root.add(mesh);
  const m=new T.Matrix4(),color=new T.Color();
  let i=0;
  function patch(x,y,z,w,d,alpha,shade,blue){
    mesh.setMatrixAt(i,m.makeScale(w,1,d).setPosition(x,y,z));
    mesh.setColorAt(i++,color.setRGB(alpha,shade,blue));
  }
  function draw(run,hits){
    i=0;
    const s=run.route;
    const front=s?.deckFront;
    if(front?.radius>0){
      const radius=front.radius,width=radius/.85;
      patch(front.x,.34,front.z,width,width,Math.min(1,(front.limit+4-radius)*.25),-radius,+front.cold);
    }
    if(giant&&(s?.step?.cast||s?.step?.cut)){
      const state=s.step.cut?giantPose(s.hitAt,s.elapsed,s.failedDrive):giantPose(s.elapsed,0,s.failedDrive);
      for(const side of [-1,1]){
        const p=sole(state,side),height=Math.max(0,p.y);
        const w=18+height*.39;
        patch(p.x,p.z< -100?-1.81:.21,p.z,w,w*1.21,(1-state.sink)*.85/(1+height*.069),1,0);
      }
    }
    for(let k=hits.length-1;k>=0&&i<count;k--){
      const q=hits[k],age=(run.time-q.at)/.86;
      if(age>=1)break;
      const water=q.kind==='wash',w=q.radius*(.68+Math.sqrt(Math.max(age,0))*3.74);
      patch(q.x,water?-1.63:.48,q.z,w,w,(1-age)**2*.64,0,+(water||q.kind==='ice'));
    }
    mesh.count=i;mesh.visible=i>0;
    if(i)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
  }
  return {draw,dispose(){mesh.dispose();}};
}

export function footprints(root,low,episode){
  const rand=sequence(58247),map=weatherMap(low),cold=episode!==12;
  const veil=cold?cloudFragment.replace('float rim=', 'col=mix(vec3(.1,.152,.204),vec3(.78,1.,1.18),lit+.21*fade.z);float rim=')
    .replace('vec3(1.,.56,.28)','vec3(.48,.77,1.)'):cloudFragment;
  const shard=cold?spallVertex.replace('vec3(.38,.2,.085)','vec3(.54,.82,1.06)'):spallVertex;
  const dust=pool(root,'contact · pressure front',low?76:196,new T.PlaneGeometry(),cloudVertex,veil,map);
  const chips=pool(root,'contact · scree',low?104:362,new T.IcosahedronGeometry(1),shard,solid);
  const waves=ripples(root,low,map,episode===28);
  let previous,then=0,serial=0;
  function impact(q){
    const water=q.kind==='wash',r=q.radius,scale=Math.sqrt(r/5),y=water?-2:0;
    const count=(low?12:29)*(r>9?2:1);
    for(let i=0;i<count;i++){
      const a=i*2.39996+rand()*.74,dx=Math.sin(a),dz=Math.cos(a);
      const radius=r*(.52+.61*rand()),x=q.x+dx*radius,z=q.z+dz*radius;
      const speed=scale*(6+rand()*16),vy=scale*(6+rand()*15);
      chips.emit(x,y+.18,z,speed*dx,vy,speed*dz,(.09+rand()*.42)*scale,1.3+rand()*1.32,rand(),water?2:0);
      if(i%3===0)continue;
      const high=water||i%4===0,blast=speed*(high?.68:1.41);
      dust.emit(x,y+.63,z,blast*dx,high?vy*.72:1.05+rand()*2,blast*dz,
        (.48+.61*rand())*r,1.13+rand()*1.37,rand(),high?2:1,high?.64:.78);
    }
  }
  return {update(run){
    const track=run.route?.contacts,hits=track?.hits??[];
    if(previous!==track||run.time<then){
      dust.clear();chips.clear();serial=0;previous=track;then=run.time;
    }
    const dt=Math.max(0,run.time-then);then=run.time;
    if(dt>0)for(const system of [dust,chips])for(const a of system.points)if(a.active){
      a.elapsed+=dt;
      if(a.elapsed>=a.life){a.active=false;continue;}
      a.x+=a.vx*dt;a.y+=a.vy*dt;a.z+=a.vz*dt;
      if(system===dust){
        const drag=Math.exp(-dt*1.73);
        a.vx*=drag;a.vz*=drag;a.vy*=Math.exp(-dt*1.25);
        a.x+=dt*2.16;
      }else{
        a.vy-=dt*32;
        if(a.y<=0&&a.vy<0){
          if(a.mode===2||a.vy> -6){a.active=false;continue;}
          a.y=0;a.vy*= -.24;a.vx*=.57;a.vz*=.57;
        }
        if(a.elapsed>a.life-.27)a.scale*=Math.exp(-dt*9);
      }
    }
    for(const q of hits)if(q.serial>serial){
      serial=q.serial;if(run.time-q.at<.29)impact(q);
    }
    dust.draw();chips.draw();waves.draw(run,hits);
  },dispose(){map.dispose();waves.dispose();}};
}

