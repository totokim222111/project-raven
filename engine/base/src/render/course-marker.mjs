import * as T from 'three';
import {mountInstrument,scanner} from './cockpit-interior.mjs';
import {placeCourseCallout,projectBearing,rangeLabel} from '../engine/navigation.mjs';
import {drawRadar} from '../ui/course-hud.mjs';
import {courseCaption,courseColor,courseGlyph} from '../ui/aux-optics.mjs';
import {cockpitLayout,cockpitThreats,visorDepth} from '../ui/visor-layout.mjs';

const local=new T.Vector3();
export function cameraBearing(camera,anchor){
  local.copy(anchor).applyMatrix4(camera.matrixWorldInverse);
  const p=camera.projectionMatrix.elements;
  return projectBearing(local.x,local.y,local.z,p[0],p[5],p[8],p[9]);
}

function canvasPlane(width,height,planeWidth,planeHeight){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.minFilter=T.LinearMipmapLinearFilter;texture.anisotropy=2;
  const mesh=new T.Mesh(new T.PlaneGeometry(planeWidth,planeHeight),
    new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false}));
  return {mesh,canvas,texture};
}

const safe={left:86,right:714,top:98,bottom:404};
const labelBox={w:120,h:40},glyphSize=26;
// The pin, its reading and the connecting hairline share one small atlas
// and one stereo draw. Changing direction only moves vertices.
const atlasW=384,atlasH=128;
const regions={reading:[0,0,288,96],pin:[300,0,80,80],line:[300,90,80,16]};

function calloutGeometry(){
  const geometry=new T.BufferGeometry(),uv=[],index=[];
  for(const [i,[x,y,w,h]] of [regions.line,regions.reading,regions.pin].entries()){
    const l=(x+.5)/atlasW,r=(x+w-.5)/atlasW,t=1-(y+.5)/atlasH,b=1-(y+h-.5)/atlasH;
    uv.push(l,t,l,b,r,b,r,t);const n=i*4;index.push(n,n+1,n+3,n+1,n+2,n+3);
  }
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(36),3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(index);
  geometry.parameters={width:1,height:1};
  return geometry;
}

function quad(position,first,x,y,w,h,angle=0){
  const dx=Math.cos(angle)*w*.5,dy=Math.sin(angle)*w*.5,ex=-Math.sin(angle)*h*.5,ey=Math.cos(angle)*h*.5;
  position.setXYZ(first,  x-dx-ex,-(y-dy-ey),0);position.setXYZ(first+1,x-dx+ex,-(y-dy+ey),0);
  position.setXYZ(first+2,x+dx+ex,-(y+dy+ey),0);position.setXYZ(first+3,x+dx-ex,-(y+dy-ey),0);
}

function reservation([x,y,w,h]){
  return {left:x-3,right:x+w+3,top:y-2,bottom:y+h+2};
}
const fixed=cockpitLayout.footprints.filter(({kind})=>kind!=='ally'&&kind!=='enemy'&&kind!=='threats')
  .map(({rect})=>reservation(rect));
const neighbor=Object.fromEntries(Object.entries(cockpitLayout.radios).map(([kind,rect])=>[kind,reservation(rect)]));
const threats=reservation(cockpitThreats);

export class CockpitCourse{
  constructor(combiner,cabin){
    Object.assign(this,canvasPlane(atlasW,atlasH,1,1));
    this.mesh.geometry.dispose();this.mesh.geometry=calloutGeometry();
    this.mesh.material.dispose();this.mesh.material=combiner.inscription(this.texture);
    this.mesh.name='cockpit-course';this.mesh.visible=false;this.mesh.frustumCulled=false;
    this.mesh.renderOrder=17;this.mesh.scale.setScalar(1/800);
    this.mesh.userData.pin=new T.Vector2();this.mesh.userData.reading=new T.Vector2();
    this.glass=combiner.windshield;this.glass.add(this.mesh);
    this.radar=canvasPlane(192,192,scanner.w,scanner.h);this.radar.mesh.name='cockpit-radar';
    mountInstrument(this.radar.mesh,scanner);cabin.add(this.radar.mesh);
    this.inverse=new T.Matrix4();this.key='';this.paintAt=0;this.nextRadar=0;
  }
  hide(){this.mesh.visible=false;this.radar.mesh.visible=false;this.paintAt=0;this.nextRadar=0;this.side=1;}
  paint(contact,pin,time){
    const metres=Math.round(contact.distance);
    const identity=[contact.id,contact.kind,contact.name,pin.edge,pin.rear].join('|'),key=identity+'|'+metres;
    if(key===this.key||identity===this.identity&&time<this.paintAt)return;
    this.identity=identity;this.key=key;this.paintAt=time+.12;
    this.mesh.userData.metres=metres;this.mesh.userData.contact=contact.id;
    const c=this.canvas.getContext('2d'),color=courseColor(contact.kind);
    c.clearRect(0,0,atlasW,atlasH);
    c.font='700 51px "Gulf Instruments",system-ui,sans-serif';
    courseCaption(c,rangeLabel(metres),144,32,color,270);
    c.font='650 30px system-ui,sans-serif';
    let name=contact.name;
    if(pin.rear)name='후방 · '+name;
    if(c.measureText(name).width>278){
      while(name.length&&c.measureText(name+'…').width>278)name=name.slice(0,-1);
      name+='…';
    }
    courseCaption(c,name,144,77,'#fff2c6',280);
    courseGlyph(c,340,40,contact.kind,pin.edge?0:null,46,color);
    // Each tap sees a dark optical edge behind the gold even over bright fog.
    c.fillStyle='rgba(37,26,9,.80)';c.fillRect(301,94,78,8);
    c.fillStyle=color;c.fillRect(301,96,78,4);
    this.texture.needsUpdate=true;
  }
  place({pin,reading,leader,side}){
    this.side=side;
    this.mesh.userData.pin.set(pin.x,pin.y);this.mesh.userData.reading.set(reading.x,reading.y);
    const l=Math.min(reading.x-labelBox.w/2,pin.x-glyphSize*.71),r=Math.max(reading.x+labelBox.w/2,pin.x+glyphSize*.71);
    const t=Math.min(reading.y-labelBox.h/2,pin.y-glyphSize*.71),b=Math.max(reading.y+labelBox.h/2,pin.y+glyphSize*.71);
    const x=(l+r)/2,y=(t+b)/2,geometry=this.mesh.geometry,p=geometry.attributes.position;
    geometry.parameters.width=r-l;geometry.parameters.height=b-t;
    this.mesh.position.set((x-400)/800,(250-y)/800,0);
    const lineLength=Math.min(leader.length,42),lineX=leader.x-Math.cos(leader.angle)*lineLength*.5,lineY=leader.y-Math.sin(leader.angle)*lineLength*.5;
    quad(p,0,lineX-x,lineY-y,lineLength,5.4,leader.angle);
    quad(p,4,reading.x-x,reading.y-y,labelBox.w,labelBox.h);
    quad(p,8,pin.x-x,pin.y-y,glyphSize,glyphSize,pin.edge?pin.angle:0);
    p.needsUpdate=true;
    this.mesh.userData.placement=pin.edge?'edge':'field';this.mesh.userData.angle=pin.angle;this.mesh.userData.rear=pin.rear;
  }
  update(run,contact,time,channels){
    this.radar.mesh.visible=true;
    if(time>=this.nextRadar){
      drawRadar(this.radar.canvas,run,contact,run.actor.yaw);
      this.radar.texture.needsUpdate=true;this.nextRadar=time+.16;
    }
    this.mesh.visible=Boolean(contact);
    if(!contact)return;
    this.inverse.copy(this.glass.matrixWorld).invert();
    local.copy(contact.anchor).applyMatrix4(this.inverse);
    const width=this.glass.scale.x,depth=visorDepth-local.z*width;
    // Aim from the neutral cockpit axis. The renderer applies each eye's real view after placing the mark.
    const bearing=projectBearing(local.x*width,local.y*width,-depth,2*visorDepth/width,2*visorDepth/(width*.625));
    const obstacles=fixed.slice();
    if(channels.ally.packet)obstacles.push(neighbor.ally);
    if(channels.enemy.packet)obstacles.push(neighbor.enemy);
    if(run.bosses.length||run.actor.stagger||run.target?.spec?.elite)obstacles.push(threats);
    const layout=placeCourseCallout(bearing,800,500,safe,labelBox,obstacles,this.side,glyphSize);
    this.place(layout);this.paint(contact,layout.pin,time);
  }
}

