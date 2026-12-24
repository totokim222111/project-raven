import * as T from 'three';
import {sightState} from '../ui/target-sight.mjs';
import {mountInstrument,ravenScanner,scanner} from './cockpit-interior.mjs';
import {placeCourseCallout,projectBearing,rangeLabel} from '../engine/navigation.mjs';
import {displayMeters} from '../engine/space.mjs';
import {drawRadar,radarInkKey} from '../ui/course-hud.mjs';
import {courseColor,courseGlyph} from '../ui/aux-optics.mjs';
import {cockpitLayout,radioFootprint,visorDepth} from '../ui/visor-layout.mjs';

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

// VR-HUD-SIZE: the reading may use the whole clear glass between the top blocks and the vitals.
const safe={left:12,right:788,top:98,bottom:398};
// VR-HUD-SIZE: the reading is 220 x 95 logical units so its range (51 px atlas type, 30 units) and name
// (40 px, 23.7 units) meet E-07 (14 eye px).
const labelBox={w:220,h:95},glyphSize=26;
// The pin, its reading and the connecting hairline share one small atlas
// and one stereo draw. Changing direction only moves vertices.
const atlasW=480,atlasH=160,readingW=372,iconX=390,atlasScale=.5;
const regions={reading:[0,0,readingW,160],pin:[iconX,0,80,80],line:[iconX,90,80,16]};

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

// VR-HUD-SIZE: 8 / 6 units of air around every reserved box so the reading never sits flush against text.
function reservation([x,y,w,h]){
  return {left:x-8,right:x+w+8,top:y-6,bottom:y+h+6};
}
const fixed=cockpitLayout.footprints.filter(({kind})=>kind!=='ally'&&kind!=='enemy'&&kind!=='threats')
  .map(({rect})=>reservation(rect));
const neighbor=Object.fromEntries(['enemy','ally'].map(kind=>[kind,reservation(radioFootprint(cockpitLayout,kind))]));

// The reading hangs in the open, often against a white sky: gold on white needs the same broad dark edge as the rest of
// the headset glass (sight-glass.mjs), and the coloured glow must not paint over it.
function reading(c,text,x,y,size,color,max){
  c.save();c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
  c.shadowColor='rgba(1,6,10,.9)';c.shadowBlur=size*.16;c.lineWidth=size*.22;
  c.strokeStyle='rgba(2,9,14,.88)';c.strokeText(text,x,y,max);
  c.shadowBlur=0;c.fillStyle=color;c.fillText(text,x,y,max);c.restore();
}

export class CockpitCourse{
  constructor(combiner,cabin){
    Object.assign(this,canvasPlane(atlasW*atlasScale,atlasH*atlasScale,1,1));
    this.texture.generateMipmaps=false;this.texture.minFilter=T.LinearFilter;this.texture.anisotropy=1;
    this.mesh.geometry.dispose();this.mesh.geometry=calloutGeometry();
    this.mesh.material.dispose();this.mesh.material=combiner.inscription(this.texture);
    this.mesh.name='cockpit-course';this.mesh.visible=false;this.mesh.frustumCulled=false;
    this.mesh.renderOrder=902;this.mesh.scale.setScalar(1/800);
    this.mesh.userData.pin=new T.Vector2();this.mesh.userData.reading=new T.Vector2();
    this.compact=combiner.curved;this.glass=combiner.windshield;this.glass.add(this.mesh);
    const socket=cabin.userData.hull.userData.canopy?ravenScanner:scanner;
    this.radar=canvasPlane(192,192,socket.w,socket.h);this.radar.mesh.name='cockpit-radar';
    Object.assign(this.radar.mesh.material,{transparent:true,depthTest:false,depthWrite:false,fog:false});
    this.radar.mesh.renderOrder=910;
    mountInstrument(this.radar.mesh,socket);cabin.add(this.radar.mesh);
    this.obstacles=fixed.slice();this.inverse=new T.Matrix4();this.key='';this.paintAt=0;this.nextRadar=0;
  }
  hide(){this.mesh.visible=false;this.radar.mesh.visible=false;this.paintAt=0;this.nextRadar=0;this.side=1;}
  paint(contact,pin,time){
    const metres=Math.round(displayMeters(contact.distance));
    const identity=[contact.id,contact.kind,contact.name,pin.edge,pin.rear].join('|'),key=identity+'|'+metres;
    if(key===this.key||identity===this.identity&&time<this.paintAt)return;
    this.identity=identity;this.key=key;this.paintAt=time+.12;
    this.mesh.userData.metres=metres;this.mesh.userData.contact=contact.id;
    const c=this.canvas.getContext('2d'),color=courseColor(contact.kind);
    c.setTransform(atlasScale,0,0,atlasScale,0,0);c.clearRect(0,0,atlasW,atlasH);
    c.font='700 54px "Gulf Instruments",system-ui,sans-serif';
    reading(c,rangeLabel(metres),readingW/2,32,54,color,readingW-24);
    c.font='650 40px system-ui,sans-serif';
    // HUD-TOP: a boss already named in the top column keeps only its range here.
    const name=contact.kind==='boss'?(pin.rear?'후방':''):(pin.rear?'후방 · ':'')+contact.name,max=readingW-24;
    if(!name);
    else if(c.measureText(name).width<=max)reading(c,name,readingW/2,95,40,'#fff2c6',max);
    else {
      const words=name.split(' ');
      let first=words.shift();
      while(words.length>1&&c.measureText(first+' '+words[0]).width<=max)first+=' '+words.shift();
      reading(c,first,readingW/2,86,40,'#fff2c6',max);
      reading(c,words.join(' '),readingW/2,132,40,'#fff2c6',max);
    }
    courseGlyph(c,iconX+40,40,contact.kind,pin.edge?0:null,46,color);
    // Each tap sees a dark optical edge behind the gold even over bright fog.
    c.beginPath();c.moveTo(iconX+3,98);c.lineTo(iconX+77,98);
    c.strokeStyle='rgba(37,26,9,.62)';c.lineWidth=8;c.stroke();
    c.strokeStyle=color;c.lineWidth=4;c.stroke();
    this.texture.needsUpdate=true;
  }
  place({pin,reading,leader,side},obstacles=[]){
    this.side=side;
    // With no clear spot left for the 220 x 95 reading, show the pin alone rather than cover the HUD.
    const box={left:reading.x-labelBox.w/2,right:reading.x+labelBox.w/2,top:reading.y-labelBox.h/2,bottom:reading.y+labelBox.h/2};
    const hidden=obstacles.some(r=>box.left<r.right&&box.right>r.left&&box.top<r.bottom&&box.bottom>r.top);
    this.mesh.userData.readingHidden=hidden;
    this.mesh.userData.pin.set(pin.x,pin.y);this.mesh.userData.reading.set(reading.x,reading.y);
    const l=Math.min(reading.x-labelBox.w/2,pin.x-glyphSize*.71),r=Math.max(reading.x+labelBox.w/2,pin.x+glyphSize*.71);
    const t=Math.min(reading.y-labelBox.h/2,pin.y-glyphSize*.71),b=Math.max(reading.y+labelBox.h/2,pin.y+glyphSize*.71);
    const x=(l+r)/2,y=(t+b)/2,geometry=this.mesh.geometry,p=geometry.attributes.position;
    geometry.parameters.width=r-l;geometry.parameters.height=b-t;
    this.mesh.position.set((x-400)/800,(250-y)/800,0);
    const lineLength=Math.min(leader.length,42),lineX=leader.x-Math.cos(leader.angle)*lineLength*.5,lineY=leader.y-Math.sin(leader.angle)*lineLength*.5;
    quad(p,0,lineX-x,lineY-y,hidden?0:lineLength,hidden?0:5.4,leader.angle);
    quad(p,4,reading.x-x,reading.y-y,hidden?0:labelBox.w,hidden?0:labelBox.h);
    quad(p,8,pin.x-x,pin.y-y,glyphSize,glyphSize,pin.edge?pin.angle:0);
    p.needsUpdate=true;
    this.mesh.userData.placement=pin.edge?'edge':'field';this.mesh.userData.angle=pin.angle;this.mesh.userData.rear=pin.rear;
  }
  update(run,contact,time,channels,reserved=[]){
    this.radar.mesh.visible=!this.compact;
    if(this.radar.mesh.visible&&time>=this.nextRadar){
      const key=radarInkKey(run,contact,run.actor.yaw);
      if(this.radarRun!==run||key!==this.radarKey){
        drawRadar(this.radar.canvas,run,contact,run.actor.yaw);
        this.radar.texture.needsUpdate=true;this.radarRun=run;this.radarKey=key;
      }
      this.nextRadar=time+.16;
    }
    const lockedContact=contact&&contact.id===run.fireControl?.id&&(contact.kind==='hostile'||contact.kind==='boss');
    this.mesh.visible=Boolean(contact)&&!lockedContact&&contact.id!==run.target?.id&&!run.fireControl?.engaged&&sightState(run)!=='locked'&&!(run.fireControl&&run.target)&&run.interaction?.action!=='scan';
    if(!this.mesh.visible)return;
    this.inverse.copy(this.glass.matrixWorld).invert();
    local.copy(contact.anchor).applyMatrix4(this.inverse);
    const width=this.glass.scale.x,depth=visorDepth-local.z*width;
    // Aim from the neutral cockpit axis. The renderer applies each eye's real view after placing the mark.
    const bearing=projectBearing(local.x*width,local.y*width,-depth,2*visorDepth/width,2*visorDepth/(width*.625));
    const obstacles=this.obstacles;obstacles.length=fixed.length;
    if(channels.ally.packet)obstacles.push(neighbor.ally);
    if(channels.enemy.packet)obstacles.push(neighbor.enemy);
    // The top column, target tag, reading line, prompt and coach come from the glass of this frame.
    for(const rect of reserved)obstacles.push(reservation(rect));
    const pinObstacles=reserved.column?[reservation(reserved.column)]:[];
    const layout=placeCourseCallout(bearing,800,500,safe,labelBox,obstacles,this.side,glyphSize,pinObstacles);
    // A boss ahead is in view and named in the top column; only a boss behind keeps its edge pin.
    if(contact.kind==='boss'&&!layout.pin.rear){this.mesh.visible=false;return;}
    this.place(layout,obstacles);this.paint(contact,layout.pin,time);
  }
}

