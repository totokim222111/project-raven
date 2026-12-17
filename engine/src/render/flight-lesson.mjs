import * as T from 'three';
import {makeRig,pose} from './rigs.mjs';
import {frontEpoch,frontPlacement,frontYaw} from './xr-front.mjs';

const W=1536,H=880,offset=new T.Vector3(0,-.035,-1.46),scale=1.76/W;
const ice='#dff4fa',cyan='#83e0e4',orange='#ffc076',muted='#a4bdca';
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
function rowsFor(id,page,frame){
  if(id==='boss-repair')return ['체력과 리페어','긴급 수복',[
    ['AP','왼쪽 계기에서 잔여 체력 확인'],
    ['왼손 Y','리페어 키트 1개 사용'],
    ['회복량',frame.repairAP.toLocaleString('ko-KR')+' AP  /  최대 '+frame.repairKits+'회'],
    ['오른쪽 스틱 클릭','공중의 수호자 추적']
  ],'착지하면 부스트 에너지가 회복됩니다.'];
  if(page===0)return ['표적 추적과 공격','조준 · 사격',[
    ['오른쪽 스틱 클릭','하드 록온 전환'],
    ['오른손 트리거',frame.weapons[0]?.id==='tk-01'?'카빈 사격 · 유효 거리 250 m':'오른손 무장 사용'],
    ['왼손 트리거',frame.weapons[1]?.id==='jb-01'?'블레이드로 접근해 베기':'왼손 무장 사용'],
    ['오른손 그립',frame.weapons[2]?.id==='api-4'?'미사일 다중 록온':'오른쪽 어깨 무장'],
    ['왼손 그립',frame.weapons?.[3]?.part?'왼쪽 어깨 무장':'왼쪽 어깨 · 미장착']
  ],'미사일은 그립을 눌러 조준하고 놓아 발사합니다.'];
  return ['회피와 공중 기동','퀵 부스트 · 상승',[
    ['왼쪽 스틱','기체 이동'],
    ['방향 + 오른손 B','퀵 부스트로 회피'],
    ['오른손 A','짧게 점프 · 길게 상승'],
    ['왼쪽 스틱 클릭','어설트 부스트'],
    ['왼쪽 스틱 ↓','어설트 부스트 해제']
  ],'붉은 경보에 맞춰 한 번만 회피하세요.'];
}

function letter(c,text,x,y,size,tint=ice,bold=600,limit=1400,right=false){
  c.fillStyle=tint;c.textAlign=right?'right':'left';c.textBaseline='middle';
  do{c.font=bold+' '+size+'px "Noto Sans KR", "Malgun Gothic", sans-serif';size--;}while(size>24&&c.measureText(text).width>limit);
  c.fillText(text,x,y,limit);
}
function paint(c,spec,frame,page){
  const [title,label,rows,tip]=rowsFor(spec.id,page,frame),first=spec.id==='combat-basics'&&!page;
  c.fillStyle='#0d1822';c.fillRect(0,0,W,H);c.fillStyle='#edaa60';c.fillRect(0,0,12,H);
  letter(c,'비행 교본      '+(spec.id==='boss-repair'?'03':'0'+(page+1))+'   /   03',58,65,32,orange);
  letter(c,'Ⅱ   작전 정지',1477,65,32,muted,600,420,true);
  letter(c,title,55,143,61,ice,760);
  const g=c.createLinearGradient(0,210,0,683);
  g.addColorStop(0,'#203a4b');g.addColorStop(1,'#0e2533');c.fillStyle=g;c.fillRect(54,209,562,480);
  c.strokeStyle='#325164';c.lineWidth=2;
  for(let x=100;x<616;x+=64){c.beginPath();c.moveTo(x,209);c.lineTo(x,689);c.stroke();}
  for(let y=243;y<689;y+=64){c.beginPath();c.moveTo(54,y);c.lineTo(616,y);c.stroke();}
  c.fillStyle='#213746';c.fillRect(54,689,562,65);
  letter(c,'시범',74,721,29,cyan);letter(c,label,594,721,32,ice,600,406,true);
  const x=661,d=440/rows.length;
  rows.forEach(([key,action],i)=>{
    const y=211+d*i;
    c.fillStyle='#334b5a';c.fillRect(x,y,819,2);
    letter(c,key,x+5,y+d/2,34,cyan,650,304);
    letter(c,action,x+334,y+d/2,37,ice,620,481);
  });
  c.fillStyle='#334b5a';c.fillRect(x,651,819,2);
  letter(c,tip,x+5,711,32,muted,520,814);
  c.fillStyle='#263944';c.fillRect(54,772,1426,2);
  if(page)letter(c,'B   이전',58,818,32,muted);
  else letter(c,'RAVEN   /   VR',58,818,28,muted);
  letter(c,'A  또는 트리거     '+(first?'다음   ›':'작전 재개   ›'),1477,818,37,orange,730,860,true);
}

// Separate XR scene: no live cockpit layers, game camera or terrain pass behind the guide.
export class FlightLesson{
  constructor(){
    this.scene=new T.Scene();this.scene.background=new T.Color(0x050c12);
    this.camera=new T.PerspectiveCamera(60,W/H,.04,12);
    this.anchor=new T.Group();this.scene.add(this.anchor);
    const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
    this.ctx=canvas.getContext('2d',{alpha:false});
    this.tex=new T.CanvasTexture(canvas);this.tex.colorSpace=T.SRGBColorSpace;
    this.tex.generateMipmaps=false;this.tex.minFilter=T.LinearFilter;
    const board=new T.Mesh(new T.PlaneGeometry(W*scale,H*scale),new T.MeshBasicMaterial({map:this.tex,toneMapped:false}));
    this.anchor.add(board);
    this.anchor.add(new T.HemisphereLight(0xe1f7ff,0x6586ab,1.75));
    const sun=new T.DirectionalLight(0xffe8c4,2.6);sun.position.set(3,5,3);this.anchor.add(sun,sun.target);
    this.stage=new T.Group();this.anchor.add(this.stage);
    this.shine=new T.PointLight(0x68dfff,0,.38);this.stage.add(this.shine);
    // A moving repair sweep and gauge live in 3D so the 1536px text texture remains static.
    const plane=(color,w,h)=>{
      const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color,toneMapped:false}));
      this.anchor.add(mesh);return mesh;
    };
    this.gauge=plane(0x082032,.50,.014);this.fill=plane(0x72f5d2,.50,.01);
    this.gauge.position.set(-.482,-.252,.026);
    this.sweep=plane(0x80ffe2,.37,.002);
    this.flash=new T.Mesh(new T.OctahedronGeometry(.016),new T.MeshBasicMaterial({color:0xffe6a5,toneMapped:false}));
    this.stage.add(this.flash);this.flash.visible=false;
    this.frame=null;
  }
  prepare(frame){
    if(this.frame===frame)return;
    this.clear();
    this.frame=frame;
    const outfit=frame.attachWeapon?{...frame,attachWeapon:(socket,i)=>{
      frame.attachWeapon(socket,i);
      if(i===0&&socket.children.length&&frame.weapons[0]?.id==='tk-01'){
        const bounds=new T.Box3().setFromObject(socket,true);
        if(!bounds.isEmpty()){
          this.grip=socket;this.tip=bounds.getCenter(new T.Vector3());this.tip.z=bounds.min.z;
          socket.worldToLocal(this.tip);
        }
      }
    }}:frame;
    const rig=this.rig=makeRig(frame.id,false,outfit);
    const box=new T.Box3().setFromObject(rig.root),size=box.getSize(new T.Vector3());
    const k=Math.min(.333/size.y,.39/Math.max(size.x,size.z));
    this.mount=new T.Group();this.mount.scale.setScalar(k);this.mount.add(rig.root);
    this.mount.position.y=-.154-box.min.y*k;
    this.stage.add(this.mount);this.stage.position.set(-.435,-.012,.229);
    this.body={x:0,y:0,z:0,vx:0,vy:0,vz:0,grounded:true,yaw:2.55,hp:1,seed:1,id:'player'};
    this.key=null;
  }
  clear(){
    if(!this.frame)return;
    this.mount.removeFromParent();
    // As in BattleView.dropActors, leave library-owned geometry and shared paint intact.
    if(!this.rig.sharedGeometry)this.mount.traverse(m=>{if(!m.userData.flightPlate)m.geometry?.dispose();});
    this.frame=null;this.grip=this.tip=this.rig=this.mount=this.body=null;this.key=null;this.spec=null;
  }
  draw(renderer,frame,spec,page,stamp){
    this.prepare(frame);
    const xr=renderer.xr,live=xr.isPresenting;
    if(live)xr.updateCamera(this.camera);
    const eyes=live?xr.getCamera().cameras:[this.camera];
    const yaw=live?frontYaw(xr):0,key=spec.id+'/'+page;
    if(this.key!==key){
      paint(this.ctx,spec,frame,page);this.tex.needsUpdate=true;
      this.start=this.prev=stamp;this.key=key;
    }
    if(this.spec!==spec||this.epoch!==frontEpoch()){
      if(live&&eyes.length)frontPlacement(eyes,yaw,offset,this.anchor.position,this.anchor.quaternion);
      else this.anchor.position.copy(offset);
      this.spec=spec;this.epoch=frontEpoch();
    }
    const t=(stamp-this.start)/1000,dt=Math.min(.06,(stamp-this.prev)/1000);this.prev=stamp;
    const a=this.body,repair=spec.id==='boss-repair',s=t%4.2;
    const shift=page?ease((s-.45)/.42)-ease((s-2.9)/.72):0;
    const lift=page?ease((s-1.12)/.64)-ease((s-2.13)/.62):0;
    const kick=!repair&&!page?Math.max(0,1-(s%.72)/.15):0;
    this.stage.position.x=-.462+shift*.103;
    this.stage.position.y=-.012+lift*.071;
    a.grounded=lift<.015;a.qb=page&&s>.45&&s<.9?.35:0;
    a.vx=a.qb?30:page&&s>2.9&&s<3.62?-8:0;a.vz=!repair&&!page?5:0;
    a.yaw=2.62+Math.sin(t*1.45)*.23;
    if(this.rig.arms?.[1])this.rig.arms[1].userData.kick=kick;
    pose(this.rig,a,t,dt,true,a.yaw+.32*Math.sin(t*2));
    this.rig.body.rotation.x+=kick*.115;
    this.gauge.visible=this.fill.visible=repair;
    this.sweep.visible=repair&&s>.6&&s<2.75;
    if(repair){
      const rise=ease((s-.6)/2.15),fraction=.22+.78*rise;
      this.fill.scale.x=fraction;
      this.fill.position.set(-.732+fraction*.25,-.252,.027);
      this.sweep.position.set(-.37,-.151+rise*.299,.42);
    }
    this.flash.visible=Boolean(this.grip&&kick>0);
    if(this.flash.visible){
      this.stage.worldToLocal(this.grip.localToWorld(this.flash.position.copy(this.tip)));
      this.flash.scale.set(kick,kick,2*kick);
    }
    this.shine.position.set(.08,repair?(s/4.2-.5)*.25:-.015,.16);
    if(this.flash.visible)this.shine.position.copy(this.flash.position);
    this.shine.intensity=repair?.062*Math.sin(s*Math.PI/4.2)**2:kick*.046+a.qb*.08;
    if(!live){renderer.render(this.scene,this.camera);return;}
    const auto=xr.cameraAutoUpdate;xr.cameraAutoUpdate=false;
    try{renderer.render(this.scene,this.camera);}finally{xr.cameraAutoUpdate=auto;}
  }
}

