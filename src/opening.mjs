import * as T from 'three';

export function registrationCard(){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=432;
  const g=canvas.getContext('2d');
  g.fillStyle='#0c262b';g.fillRect(0,0,768,432);
  g.strokeStyle='#83d6c7';g.lineWidth=4;g.strokeRect(18,18,732,396);
  g.fillStyle='#a6e9d8';g.font='bold 25px monospace';g.fillText('UNREGISTERED MODEL CARD',50,72);
  g.font='bold 91px monospace';g.fillText('RAVEN-00',45,196);
  const marks=[3,1,6,2,4,1,2,5,4,1,5,3,1,4,6,2,3,1,2,6,3,1,5,1,3,4];
  let x=53;for(const w of marks){g.fillRect(x,279,w*3,66);x+=w*3+4;}
  g.font='21px monospace';g.fillText('SIGNATURE PENDING',51,379);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  const card=new T.Group();
  const face=new T.Mesh(new T.BoxGeometry(1.35,.76,.018),new T.MeshBasicMaterial({map:tex,color:0xc3f6e7,transparent:true,opacity:.92,toneMapped:false}));
  card.add(face);return card;
}
