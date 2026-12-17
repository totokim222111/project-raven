import {prepareCanvas} from './xr-budget.mjs';
import {renderStereoScene} from './xr-resources.mjs';
import * as T from 'three';
import {frontEpoch,frontPlacement,frontYaw} from './xr-front.mjs';

const width=1280,height=864,physicalWidth=1.72,physicalHeight=physicalWidth*height/width;
const left=50,right=width-50,trackY=824;
const fillWidth=physicalWidth*(right-left)/width;
const font='system-ui,"Noto Sans KR","Malgun Gothic",sans-serif';
const standOffset=new T.Vector3(0,0,-1.82);
const rigNow=new T.Matrix4(),rigDelta=new T.Matrix4();
// XR-TRANSITION shutter: dark navy; a sortie load shows the still loading tunnel and the card on the aligned front.
// A navy veil (`draw(..., veil)`) lets the tunnel come up from the navy and go back to it, never popping on or off.
export const shutterColor=0x060b17;

function loadingTunnel(){
  const room=new T.Group();
  room.name='xr-loading-tunnel';
  const surface=new T.Mesh(new T.BoxGeometry(7.8,4.5,18),new T.ShaderMaterial({
    side:T.BackSide,toneMapped:false,
    vertexShader:`
      varying vec3 p;
      void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec3 p;
      // HANGAR-SHOP: the colours below are display (sRGB) values. Decode them and let Three encode for the target,
      // so a headset frame and an sRGB render target show the same tunnel (it was written raw before).
      vec3 displayToLinear(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
      float line(float coord,float halfWidth){
        float aa=fwidth(coord)*.5;
        float d=abs(fract(coord+.5)-.5);
        return 1.-smoothstep(max(0.,halfWidth-aa),halfWidth+aa,d);
      }
      void main(){
        float bay=0.5+0.5*cos((p.z-1.)*2.6);
        float glow=0.52+0.48*cos(p.z*0.47+p.y*0.8);
        float ribs=1.-smoothstep(.028,.072,abs(fract((p.z-.8)/2.4)-.5));
        float wall=step(3.86,abs(p.x));
        float edge=exp(-24.*abs(abs(p.x)-2.55))*(1.-wall);
        float strips=exp(-22.*abs(abs(p.y)-1.72))*wall;
        float rail=edge*(.25+.75*bay)+strips*(.34+.66*bay);
        vec3 color=mix(vec3(.063,.105,.139),vec3(.19,.285,.338),glow*.79+bay*.19);
        color*=1.-.29*ribs;
        color+=rail*vec3(.28,.40,.43)+vec3(.035,.048,.052)*sin(p.y*2.+p.z*.16);
        if(p.y<-2.23){
          float column=floor(p.x/1.27+.5);
          float row=p.z/1.85+mod(column,2.)*.5;
          float joints=max(line(p.x/1.27,.014),line(row,.017));
          float bevel=max(line((p.x-.031)/1.27,.012),line(row-.021,.014));
          float panel=.95+.08*cos(column*2.1+floor(row+.5)*1.6);
          color=(color*panel+bevel*vec3(.049,.061,.064))*(1.-joints*.52);
          float railX=abs(p.x)-1.96;
          float emitter=1.-smoothstep(.024,.038+fwidth(railX),abs(railX));
          float segment=.18+.82*smoothstep(.08,.22,abs(fract(p.z*.54)-.5));
          vec3 cyan=vec3(.15,.56,.62);
          color+=cyan*segment*(emitter*.68+exp(-abs(railX)*6.4)*.17);
          color+=vec3(.11,.18,.21)*exp(-abs(railX+.21)*2.1)*(.41+.59*bay);
        }
        gl_FragColor=vec4(displayToLinear(clamp(color,0.,1.)),1.);
        #include <colorspace_fragment>
      }
    `
  }));
  surface.position.set(0,1,-7);room.add(surface);
  const rib=new T.BoxGeometry(1,1,1);
  const material=new T.MeshBasicMaterial({color:0x273e49,toneMapped:false});
  const structure=new T.InstancedMesh(rib,material,20),frame=new T.Object3D();
  for(let i=0;i<5;i++){
    const z=-2.5-i*2.65;
    for(const [j,[x,y,w,h]] of [[-3.72,.88,.31,4.1],[3.72,.88,.31,4.1],[0,2.94,7.7,.31],[0,-1.18,7.7,.19]].entries()){
      frame.position.set(x,y,z);frame.scale.set(w,h,.23);frame.updateMatrix();
      structure.setMatrixAt(i*4+j,frame.matrix);
    }
  }
  room.add(structure);
  return room;
}

function photo(c,image,x,y,w,h){
  const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight),sw=w/scale,sh=h/scale;
  c.drawImage(image,(image.naturalWidth-sw)/2,(image.naturalHeight-sh)/2,sw,sh,x,y,w,h);
}

function lines(ctx,text,maxWidth){
  const out=[];
  for(const paragraph of String(text||'').split(/\r?\n/)){
    let line='';
    for(const char of paragraph){
      if(line&&ctx.measureText(line+char).width>maxWidth){
        const wrap=line.lastIndexOf(' ');
        if(wrap>0){out.push(line.slice(0,wrap));line=line.slice(wrap+1);}
        else{out.push(line);line='';}
      }
      line+=char;
    }
    if(line.trim())out.push(line.trim());
  }
  return out;
}

export class LoadingCard{
  constructor(){
    this.scene=new T.Scene();this.scene.background=new T.Color(shutterColor);
    // The tunnel is the same still space as before (shape, light and shader unchanged), placed with the card.
    this.room=loadingTunnel();this.scene.add(this.room);
    this.veil=new T.Mesh(new T.SphereGeometry(2,16,8),new T.MeshBasicMaterial({color:shutterColor,side:T.BackSide,transparent:true,
      opacity:1,depthTest:false,depthWrite:false,toneMapped:false}));
    this.veil.name='xr-shutter-veil';this.veil.renderOrder=10;this.veil.frustumCulled=false;this.scene.add(this.veil);
    this.veilAmount=1;
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    this.ctx=canvas.getContext('2d',{alpha:false});this.texture=new T.CanvasTexture(canvas);this.texture.colorSpace=T.SRGBColorSpace;
    this.texture.generateMipmaps=false;this.texture.minFilter=T.LinearFilter;
    this.anchor=new T.Group();this.anchor.name='xr-loading-stand';this.scene.add(this.anchor);
    this.panel=new T.Mesh(new T.PlaneGeometry(physicalWidth,physicalHeight),new T.MeshBasicMaterial({map:this.texture,toneMapped:false}));
    this.panel.name='xr-loading-art';this.anchor.add(this.panel);
    this.bar=new T.Mesh(new T.PlaneGeometry(1,physicalHeight*10/height),new T.MeshBasicMaterial({color:0x77e4e7,toneMapped:false}));
    this.bar.name='xr-loading-progress';this.bar.position.set(0,physicalHeight*(.5-(trackY+5)/height),.001);
    this.anchor.add(this.bar);
    this.middle=new T.Vector3();this.forward=new T.Vector3();this.position=new T.Vector3();this.active=false;this.ready=false;
  }
  paint(card,image){
    const c=this.ctx;c.fillStyle='#10252e';c.fillRect(0,0,width,height);
    if(card.arena){
      if(image)photo(c,image,0,0,width,height);
      const shade=c.createLinearGradient(0,500,0,height);
      shade.addColorStop(0,'#09182000');shade.addColorStop(.52,'#091820eb');shade.addColorStop(1,'#091820');
      c.fillStyle=shade;c.fillRect(0,500,width,height-500);
      let x=left;
      if(card.face){
        c.fillStyle='#182e36';c.fillRect(left,602,170,170);photo(c,card.face,left,602,170,170);
        c.fillStyle='#8fcec5';c.fillRect(left,770,170,2);x+=201;
      }
      c.fillStyle='#eff8f4';c.textBaseline='alphabetic';c.font='740 57px '+font;
      c.fillText(card.name,x,696,right-x);
      c.fillStyle='#d5e7e6';c.font='550 33px '+font;c.fillText(card.caption,x,750,right-x);
      c.fillStyle='#3a5159';c.fillRect(left,trackY,right-left,10);
      this.texture.needsUpdate=true;
      return;
    }
    const frameHeight=605;
    if(image){
      const scale=Math.min(width/image.naturalWidth,frameHeight/image.naturalHeight);
      const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
      c.fillStyle='#091820';c.fillRect(0,0,width,frameHeight);
      c.drawImage(image,(width-w)*.5,(frameHeight-h)*.5,w,h);
    }
    c.fillStyle='#eef7f3';c.textBaseline='alphabetic';c.font='650 54px '+font;
    c.fillText(card.name||'',left,677,right-left);
    c.fillStyle='#cfdee0';let size=35,captions;
    do {c.font='400 '+size+'px '+font;captions=lines(c,card.caption,right-left);size-=1;}
    while(captions.length*(size+9)>116&&size>15);
    const gap=Math.min(44,116/Math.max(1,captions.length));
    for(const [i,line] of captions.entries())c.fillText(line,left,721+gap*i,right-left);
    c.fillStyle='#3a5159';c.fillRect(left,trackY,right-left,10);
    this.texture.needsUpdate=true;
  }
  place(camera,eyes){
    if(eyes.length){
      // Stand level at eye height, 1.82 m ahead on the aligned XR front. Head
      // pitch and head yaw at the moment of loading do not move the card.
      const facing=this.anchor.quaternion;
      frontPlacement(eyes,frontYaw(),standOffset,this.anchor.position,facing);
      this.middle.copy(standOffset).negate().applyQuaternion(facing).add(this.anchor.position);
      this.room.position.copy(this.middle);this.veil?.position.copy(this.middle);
      this.forward.set(0,0,-1).applyQuaternion(facing);
      this.room.rotation.y=Math.atan2(-this.forward.x,-this.forward.z);
      this.frontEpoch=frontEpoch();
      // The reference space's place in the world (the camera rig) at placement; see follow().
      this.rig=(this.rig??new T.Matrix4()).copy(eyes[0].matrix).invert().premultiply(eyes[0].matrixWorld);
      return;
    }
    camera.getWorldPosition(this.middle);camera.getWorldDirection(this.forward);
    // Keep the card upright when the pilot tilts their head. It stays in the initially observed part of the cabin.
    if(Math.abs(this.forward.y)>.97)this.anchor.up.setFromMatrixColumn((eyes[0]||camera).matrixWorld,1).normalize();
    else this.anchor.up.set(0,1,0);
    this.anchor.position.copy(this.middle).addScaledVector(this.forward,1.82);
    this.anchor.lookAt(this.middle);
    this.room.position.copy(this.middle);this.veil?.position.copy(this.middle);
    this.room.rotation.y=Math.atan2(-this.forward.x,-this.forward.z);
  }
  update(card){
    const image=card.image?.complete&&card.image.naturalWidth>0?card.image:null;
    if(this.key!==card.key||this.image!==image||this.face!==card.face||this.title!==card.name||this.caption!==card.caption||!this.painted){
      this.key=card.key;this.image=image;this.face=card.face;this.title=card.name;this.caption=card.caption;
      this.anchor.scale.setScalar(card.arena?1.24:1);
      this.paint(card,image);this.painted=true;
    }
    const progress=T.MathUtils.clamp(Number.isFinite(card.progress)?card.progress:0,0,1);
    this.bar.visible=progress>0;this.bar.scale.x=fillWidth*progress;this.bar.position.x=-fillWidth*.5+this.bar.scale.x*.5;
  }
  // Compile and upload once when the session starts (card, tunnel shader and veil), so the first shutter frame does no GPU work.
  prepare(renderer,camera,card){
    if(card)this.update(card);
    prepareCanvas(renderer,this.texture);
    return this.everything(()=>renderer.compileAsync(this.scene,camera));
  }
  everything(fn){
    const parts=[this.room,this.anchor,this.veil],shown=parts.map(o=>o.visible);
    parts.forEach(o=>{o.visible=true;});
    try{return fn();}finally{parts.forEach((o,i)=>{o.visible=shown[i];});}
  }
  // Only a sortie load (a card) opens the tunnel; a short scene change behind the shutter stays navy.
  show(card,veil=0){
    this.anchor.visible=this.room.visible=!!card;
    this.veilAmount=card?Math.min(1,Math.max(0,veil)):0;
    this.veil.material.opacity=this.veilAmount;this.veil.visible=this.veilAmount>.001;
  }
  draw(renderer,camera,card,veil=0,shutter=null){
    const eyes=renderer.xr.getCamera().cameras;
    // Each shutter places the tunnel and the card again at the current eyes (aligned front), so a pilot who walked
    // or teleported in the hangar since the last shutter is inside the tunnel, facing the card.
    if(shutter!=null&&shutter!==this.shutter){this.shutter=shutter;this.active=false;this.ready=false;}
    this.show(card,veil);
    frontYaw(renderer.xr);
    if(!this.active||!this.ready&&eyes.length||this.ready&&this.frontEpoch!==frontEpoch()){
      camera.parent?.updateWorldMatrix(true,false);
      if(eyes.length)renderer.xr.updateCamera(camera);
      this.place(camera,eyes);this.ready=eyes.length>0;
    }
    else if(eyes.length){camera.parent?.updateWorldMatrix(true,false);renderer.xr.updateCamera(camera);this.follow(eyes);}
    this.active=true;
    if(card){this.update(card);prepareCanvas(renderer,this.texture);}
    renderStereoScene(renderer,this.scene,camera);
  }
  // Preparation behind the shutter can move the camera rig (the seat is taken for the battle). The tunnel and the card
  // belong to the reference space, so they move with the rig and stay where the pilot sees them (aligned front).
  follow(eyes){
    if(!this.rig)return;
    rigNow.copy(eyes[0].matrix).invert().premultiply(eyes[0].matrixWorld);
    const a=rigNow.elements,b=this.rig.elements;
    if(a.every((v,i)=>Math.abs(v-b[i])<1e-7))return;
    rigDelta.copy(this.rig).invert().premultiply(rigNow);
    for(const o of [this.anchor,this.room,this.veil])o.applyMatrix4(rigDelta);
    this.middle.applyMatrix4(rigDelta);this.forward.transformDirection(rigDelta);
    this.rig.copy(rigNow);
  }
  leave(){this.active=false;this.ready=false;}
}
