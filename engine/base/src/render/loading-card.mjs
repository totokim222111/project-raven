import * as T from 'three';

const width=1280,height=864,physicalWidth=1.72,physicalHeight=physicalWidth*height/width;
const left=50,right=width-50,trackY=824;
const fillWidth=physicalWidth*(right-left)/width;
const font='system-ui,"Noto Sans KR","Malgun Gothic",sans-serif';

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
    this.scene=new T.Scene();this.scene.background=new T.Color(0x091820);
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
    this.middle.set(0,0,0);this.forward.set(0,0,0);
    for(const eye of eyes){
      this.middle.add(this.position.setFromMatrixPosition(eye.matrixWorld));
      this.forward.sub(this.position.setFromMatrixColumn(eye.matrixWorld,2));
    }
    if(eyes.length){this.middle.multiplyScalar(1/eyes.length);this.forward.normalize();}
    else{camera.getWorldPosition(this.middle);camera.getWorldDirection(this.forward);}
    // Keep the card upright when the pilot tilts their head. It stays in the initially observed part of the cabin.
    if(Math.abs(this.forward.y)>.97)this.anchor.up.setFromMatrixColumn((eyes[0]||camera).matrixWorld,1).normalize();
    else this.anchor.up.set(0,1,0);
    this.anchor.position.copy(this.middle).addScaledVector(this.forward,1.82);
    this.anchor.lookAt(this.middle);
  }
  draw(renderer,camera,card){
    const eyes=renderer.xr.getCamera().cameras;
    if(!this.active||!this.ready&&eyes.length){this.place(camera,eyes);this.ready=eyes.length>0;}
    this.active=true;
    const image=card.image?.complete&&card.image.naturalWidth>0?card.image:null;
    if(this.key!==card.key||this.image!==image||this.title!==card.name||this.caption!==card.caption||!this.painted){
      this.key=card.key;this.image=image;this.title=card.name;this.caption=card.caption;this.paint(card,image);this.painted=true;
    }
    const progress=T.MathUtils.clamp(Number.isFinite(card.progress)?card.progress:0,0,1);
    this.bar.visible=progress>0;this.bar.scale.x=fillWidth*progress;this.bar.position.x=-fillWidth*.5+this.bar.scale.x*.5;
    renderer.render(this.scene,camera);
  }
  leave(){this.active=false;this.ready=false;}
}
