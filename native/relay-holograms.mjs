import * as T from 'three';

// Guide the eye from the far bridge mast to the projectors on the spire.
const pink=0xf43f5e,rose=0xfa304a,cyan=0x42ccff;
const panels=[
  [-76,57,257,72,47,.29,rose], [91,91,210,72,48,-.31,rose],
  [-54,72,119,29,21,.35,cyan], [38,72,93,32,23,-.24,pink],
  [30,136,-13,46,38,1.22,rose], [21,151,-122,53,32,.84,rose],
  [-18,125,-118,38,21,1.07,cyan], [-42,156,-97,28,21,1.14,pink],
  [-62,206,-105,30,23,.44,pink], [2,210,-121,37,25,-.12,pink],
  [65,184,-92,56,35,-.48,rose], [76,209,-70,31,21,-.80,cyan],
  [180,118,50,67,48,-1.18,rose], [211,177,106,62,48,-1.31,rose],
];

const vertexShader=`
  uniform float ceilings[PANEL_COUNT];
  attribute vec3 tint;
  attribute float pattern,panel;
  varying vec3 P,ink;
  varying vec2 q;
  varying float symbol,ceiling;
  varying vec4 clip;
  void main(){
    q=uv;P=position;ink=tint;symbol=pattern;ceiling=ceilings[int(panel)];
    clip=projectionMatrix*viewMatrix*vec4(P,1.);
    gl_Position=clip;
  }`;

function projection(name,clock,count,fragmentShader){
  const position=[],uv=[],tint=[],pattern=[],panel=[],ink=new T.Color();
  const bounds=Array.from({length:count},()=>new T.Box3());
  const ceilings=new Float32Array(count).fill(1),point=new T.Vector3();
  function patch(a,b,c,d,color,kind,index){
    ink.setHex(color);
    for(const [p,q] of [a,b,c,a,c,d]){
      position.push(...p);uv.push(...q);tint.push(...ink);pattern.push(kind);panel.push(index);
      bounds[index].expandByPoint(point.fromArray(p));
    }
  }
  function mesh(){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setAttribute('tint',new T.Float32BufferAttribute(tint,3));
    geometry.setAttribute('pattern',new T.Float32BufferAttribute(pattern,1));
    geometry.setAttribute('panel',new T.Float32BufferAttribute(panel,1));
    const material=new T.ShaderMaterial({uniforms:{clock,ceilings:{value:ceilings}},
      defines:{PANEL_COUNT:count},vertexShader,fragmentShader,
      side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,
      toneMapped:false,blending:T.AdditiveBlending});
    const result=new T.Mesh(geometry,material);
    result.name=name;result.renderOrder=4;
    return result;
  }
  return {patch,mesh,bounds,ceilings};
}

export function projectedBounds(box,camera,out,point){
  const {min,max}=box;
  out.left=out.bottom=out.near=Infinity;
  out.right=out.top=out.far=-Infinity;
  for(let i=0;i<8;i++){
    point.set(i&1?max.x:min.x,i&2?max.y:min.y,i&4?max.z:min.z).applyMatrix4(camera.matrixWorldInverse);
    const depth=-point.z;
    out.near=Math.min(out.near,depth);out.far=Math.max(out.far,depth);
    if(depth<=camera.near)continue;
    point.applyMatrix4(camera.projectionMatrix);
    out.left=Math.min(out.left,point.x);out.right=Math.max(out.right,point.x);
    out.bottom=Math.min(out.bottom,point.y);out.top=Math.max(out.top,point.y);
  }
  if(out.far<=camera.near)return false;
  if(out.near<=camera.near){
    out.left=out.bottom=-1;out.right=out.top=1;
  }
  return out.left<=1&&out.right>=-1&&out.bottom<=1&&out.top>=-1;
}

function separation(a,b){
  return Math.max(a.left-b.right,b.left-a.right,a.bottom-b.top,b.bottom-a.top);
}

const alphaLimit=.15,fadeSeconds=.18,guard=.075;
const hudClearance=`
  vec2 screen=clip.xy/clip.w;
  float clear=(1.-smoothstep(.61,.64,abs(screen.x)))*(1.-smoothstep(.68,.72,screen.y));
`;

export function relayHolograms(clock){
  const signs=projection('raven-relay-advertisements',clock,panels.length,`
    uniform float clock;
    varying vec3 P,ink;
    varying vec2 q;
    varying float symbol,ceiling;
    varying vec4 clip;
    float line(float d,float w){
      return 1.-smoothstep(w,w+max(.003,fwidth(d)),abs(d));
    }
    void main(){
      vec2 p=q-.5;
      float chamfer=.89-abs(p.x)-abs(p.y);
      float inset=min(.5-max(abs(p.x),abs(p.y)),chamfer);
      ${hudClearance}
      float range=length(cameraPosition-P);
      float visible=clear*smoothstep(25.,78.,range)*(1.-smoothstep(265.,620.,range));
      float border=line(inset-.022,.010)+.46*line(inset-.052,.004);
      vec2 emblem=p*vec2(1.30,1.);
      float r=length(emblem),angle=atan(emblem.y,emblem.x);
      float graphic;
      if(symbol<.5){
        graphic=line(r-.245,.021)+.65*line(r-.177,.011);
        graphic=max(graphic,line(r-.30,.010)*step(.38,cos(angle*5.)));
      }else if(symbol<1.5){
        float diamond=abs(emblem.x)+abs(emblem.y);
        graphic=line(diamond-.29,.020)+.68*line(diamond-.178,.013);
      }else if(symbol<2.5){
        float wave=.12*sin(emblem.x*31.)*(1.-smoothstep(.05,.33,abs(emblem.x)));
        graphic=line(emblem.y-wave,.027)*(1.-smoothstep(.30,.38,abs(emblem.x)));
        graphic=max(graphic,line(r-.275,.012));
      }else{
        graphic=line(r-.24,.024)*step(.05,sin(angle*4.));
        graphic=max(graphic,.76*line(abs(emblem.x)+abs(emblem.y)-.14,.015));
      }
      graphic=max(graphic,.75*line(r-.040,.012));
      float scan=pow(.5+.5*cos(q.y*153.-clock*7.5),3.);
      float sweep=1.-smoothstep(.015,.13,abs(q.y-fract(clock*.31+symbol*.19)));
      float grid=line(fract(q.x*11.)-.5,.012)+line(fract(q.y*8.)-.5,.012);
      float field=mix(.44,.60,smoothstep(142.,178.,P.z))+.06*grid+.22*scan+.18*sweep;
      float pulse=.85+.15*sin(clock*2.7+symbol*1.72)+.05*sin(clock*15.+symbol*3.);
      float alpha=visible*pulse*smoothstep(0.,.014,inset)*(field+.49*border+.54*graphic);
      if(alpha<.008)discard;
      gl_FragColor=vec4(ink,min(.94,alpha)*ceiling);
      #include <colorspace_fragment>
    }`);
  for(const [i,[x,y,z,w,h,yaw,color]] of panels.entries()){
    const corner=(u,v)=>{
      const dx=(u-.5)*w;
      return [[x+dx*Math.cos(yaw),y+(v-.5)*h,z-dx*Math.sin(yaw)],[u,v]];
    };
    signs.patch(corner(0,0),corner(1,0),corner(1,1),corner(0,1),color,i%4,i);
  }
  const rings=projection('raven-relay-projection-rings',clock,36,`
    uniform float clock;
    varying vec3 P,ink;
    varying vec2 q;
    varying float symbol,ceiling;
    void main(){
      float slot=fract(q.x*12.-clock*(symbol==1.?-.34:.39)+symbol*.37);
      float rail=pow(.5+.5*cos(q.y*18.8496),4.);
      float packet=smoothstep(.06,.22,slot)*(1.-smoothstep(.66,.84,slot));
      float alpha=rail*(.13+.68*packet)*(1.-smoothstep(210.,530.,length(P-cameraPosition)));
      gl_FragColor=vec4(ink,alpha*ceiling);
      #include <colorspace_fragment>
    }`);
  for(const [i,[y,r,color]] of [[83,43,0xff8c47],[132,54,pink],[203,44,cyan]].entries()){
    const rim=(j,v)=>{
      const turn=j/48,a=turn*Math.PI*2;
      return [[Math.sin(a)*r,y+(v-.5)*2.6,Math.cos(a)*r-18],[turn,v]];
    };
    for(let j=0;j<48;j++)rings.patch(rim(j,0),rim(j+1,0),rim(j+1,1),rim(j,1),color,i,i*12+Math.floor(j/4));
  }
  const layers=[signs,rings],meshes=layers.map(layer=>layer.mesh());
  const targets=layers.map(layer=>new Float64Array(layer.ceilings.length));
  const projected=layers.map(layer=>layer.bounds.map(()=>({})));
  const enemyView={},enemy=new T.Box3(),point=new T.Vector3();
  function update(run,cameras,dt,canvasHeight){
    targets.forEach(target=>target.fill(1));
    for(const camera of cameras){
      const height=camera.viewport?.w||canvasHeight;
      for(const [i,layer] of layers.entries())for(const [j,bounds] of layer.bounds.entries()){
        const panelView=projected[i][j];
        panelView.visible=projectedBounds(bounds,camera,panelView,point);
      }
      for(const body of run.units){
        if(body.hp<=0||body.departed||body.faction==='ally'||body.faction==='neutral')continue;
        const r=Math.max(2,body.radius*1.7),y=body.y+body.center;
        enemy.min.set(body.x-r,Math.min(body.y,y-r),body.z-r);
        enemy.max.set(body.x+r,y+r,body.z+r);
        if(!projectedBounds(enemy,camera,enemyView,point))continue;
        if(body.spec.boss){
          // Keep the space above the hull clear for the existing V marker as well.
          enemyView.top+=Math.max(.24,176/height);
          enemyView.left-=.035;enemyView.right+=.035;
        }
        for(const [i,layer] of projected.entries())for(const [j,panelView] of layer.entries()){
          if(targets[i][j]<=alphaLimit||!panelView.visible||
            panelView.near>enemyView.far)continue;
          const gap=separation(panelView,enemyView);
          if(gap<guard)targets[i][j]=Math.min(targets[i][j],
            alphaLimit+(1-alphaLimit)*T.MathUtils.smoothstep(gap,0,guard));
        }
      }
    }
    for(const [i,layer] of layers.entries())for(let j=0;j<layer.ceilings.length;j++){
      const cap=targets[i][j],old=layer.ceilings[j],step=dt*(1-alphaLimit)/fadeSeconds;
      // A crossing that enters the guard in one frame must already be clear in both eyes.
      layer.ceilings[j]=cap<=alphaLimit?alphaLimit:old+T.MathUtils.clamp(cap-old,-step,step);
    }
  }
  return {meshes,update};
}
