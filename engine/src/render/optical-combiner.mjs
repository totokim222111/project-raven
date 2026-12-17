import * as T from 'three';
import {cockpitLayout,physicalSlots,radioFootprint,visorDepth,visorWidth} from '../ui/visor-layout.mjs';
import {glyphSize} from '../ui/target-sight.mjs';
import {cockpitWeaponArcs,cooldownFraction,restoreInk,restoreRing,restoreRingGap,restoreRingSpan} from '../ui/cockpit-glass.mjs';

// Each eye still focuses on the virtual text at 18 m. Project its rays onto the
// physical pane to keep the display aligned as the pilot leans.
const paneDepth=1.17;
const projectorVertex=/* glsl */`
  uniform vec4 pane;
  uniform vec3 paneRight,paneUp;
  varying vec2 st;
  void main(){
    st=uv;
    #ifdef FLAT
      gl_Position=vec4(2.*uv-1.,0.,1.);
    #else
      // modelViewMatrix already contains the double-precision scene-to-eye
      // subtraction from Three. Reconstructing a near-pane world position at
      // kilometre coordinates would quantise both eyes' tiny tracking motion.
      vec3 ray=(modelViewMatrix*vec4(position,1.)).xyz;
      float span=dot(ray,mat3(viewMatrix)*pane.xyz);
      float reach=pane.w-dot(cameraPosition,pane.xyz);
      #ifdef CURVED
        vec2 offset=vec2(dot(ray,mat3(viewMatrix)*paneRight),dot(ray,mat3(viewMatrix)*paneUp))*reach/min(span,-.0001);
        reach+=.095*dot(offset,offset);
      #endif
      if(span>=-.0001||reach>=0.)gl_Position=vec4(0.,0.,2.,1.);
      else gl_Position=projectionMatrix*vec4(ray*(reach/span),1.);
    #endif
  }`;

const sampleLight=/* glsl */`
  uniform sampler2D marks;

  uniform float scatter;
  uniform float hudGain;
  uniform vec4 friendlyRadio,hostileRadio;
  #ifdef FLAT
    uniform vec4 contactWindow;
    uniform vec4 warningEdges;
    uniform sampler2D contactMark;
  #endif
  #ifdef COOLDOWNS
    uniform vec2 arcAngles[4],arcField;
    uniform vec4 remaining,spent,ringAlpha,ringFill,ringReady;
    uniform vec3 ringWait,ringDone;
    uniform float arcRadius,ringGap;
    uniform vec2 ringSpan;
    vec4 cooldownInk(vec2 uv){
      vec2 p=(uv-.5)*vec2(arcField.x,-arcField.y);
      float radius=length(p),px=fwidth(radius),pixel=clamp(px*.55,.45,2.);
      if(radius<arcRadius-4.7||radius>arcRadius+ringGap+4.2)return vec4(0.);
      int slot=(p.y<0.?2:0)+(p.x<0.?1:0);
      vec2 span=arcAngles[slot];
      float t=(atan(p.y,p.x)-span.x)/(span.y-span.x);
      float edge=.012;
      float track=smoothstep(-edge,edge,t)*(1.-smoothstep(1.-edge,1.+edge,t));
      vec4 ink=vec4(0.);
      // An empty slot keeps its dim orange weapon arc. MISSILE-2 moved the reload and cooldown sweep off the weapon arc
      // to the restore ring below, so the same wait is not shown twice.
      float offset=abs(radius-arcRadius);
      if(spent[slot]>.5&&offset<=4.7){
        float core=1.-smoothstep(.95-pixel,.95+pixel,offset);
        float glow=(1.-smoothstep(.9,4.7,offset))*.17*scatter;
        float opacity=(core+glow)*track*.63;
        ink=vec4(vec3(1.,.68,.30)*opacity,opacity);
      }
      // MISSILE-2 restore ring: about 2.5 eye pixels wide (fwidth gives the units per pixel in each eye), just outside
      // the weapon arc. Orange fills from the arc's start and pulses while the weapon waits; green when it is ready.
      float alpha=ringAlpha[slot],ringHalf=clamp(1.25*px,.45,3.2);
      float ringOffset=abs(radius-arcRadius-ringGap);
      if(alpha>.001&&ringOffset<ringHalf+px){
        float fill=ringFill[slot],ready=ringReady[slot];
        // The ring keeps to ringSpan degrees from the horizontal and fills from the arc's start: the horizontal end for
        // the lower slots, the vertical end for the upper ones.
        float rise=(degrees(atan(abs(p.y),abs(p.x)))-ringSpan.x)/(ringSpan.y-ringSpan.x);
        float rt=slot<2?rise:1.-rise;
        float rtrack=smoothstep(-edge,edge,rt)*(1.-smoothstep(1.-edge,1.+edge,rt));
        float lit=rtrack*(1.-smoothstep(fill-edge,fill+edge,rt));
        float core=1.-smoothstep(ringHalf-.5*px,ringHalf+.5*px,ringOffset);
        // The unfilled part of a waiting ring is a faint orange track, so the fill reads as a share of the wait.
        float opacity=core*(lit*alpha+max(0.,rtrack-lit)*.18*(1.-ready));
        vec3 hue=mix(ringWait,ringDone,ready);
        ink=vec4(ink.rgb*(1.-opacity)+hue*opacity,ink.a+opacity*(1.-ink.a));
      }
      return ink;
    }
  #endif
  varying vec2 st;
  vec4 inkAt(vec2 uv){
    #ifdef TILED
      uv.y=1.-uv.y;
    #endif
    return texture2D(marks,uv);
  }
  vec4 marksAt(vec2 uv){
    vec4 s=inkAt(uv);
    #ifdef FLAT
      if(all(greaterThanEqual(uv,contactWindow.xy))&&all(lessThanEqual(uv,contactWindow.zw))){
        vec4 target=texture2D(contactMark,(uv-contactWindow.xy)/(contactWindow.zw-contactWindow.xy));
        // Apply the moving contact behind the stationary glass, including its two full-colour radio channels.
        float visible=target.a*(1.-s.a),alpha=s.a+visible;
        s=vec4((s.rgb*s.a+target.rgb*visible)/max(alpha,.0001),alpha);
      }
    #endif
    return s;
  }
  bool radioWindow(vec4 bounds){
    return all(greaterThanEqual(st,bounds.xy))&&all(lessThanEqual(st,bounds.zw));
  }
  void main(){
    #ifdef FLAT
      vec4 border=1.-smoothstep(vec4(0.),vec4(.095),vec4(st.x,1.-st.x,1.-st.y,st.y));
      float alarm=dot(warningEdges,border*border)*.30;
    #else
      float alarm=0.;
    #endif
    if(radioWindow(friendlyRadio)||radioWindow(hostileRadio)){
      vec4 s=inkAt(st);
      vec3 pigment=linearToOutputTexel(vec4(s.rgb,1.)).rgb;
      if(s.a<.001)discard;
      gl_FragColor=vec4(pigment*s.a,s.a);
      return;
    }
    vec4 s=marksAt(st);
    vec3 pigment=linearToOutputTexel(vec4(s.rgb,1.)).rgb;
    vec4 restoring=vec4(0.);
    #ifdef COOLDOWNS
      restoring=cooldownInk(st);
    #endif
    float alpha=s.a+restoring.a*(1.-s.a);
    if(alpha+alarm<.003)discard;
    // The canvas supplies both the soft emission and the dark edge. The edge
    // attenuates daylight while the coloured core adds light to the glass.
    float core=max(pigment.r,max(pigment.g,pigment.b));
    #ifdef FLAT
      float opacity=s.a+restoring.a*(1.-s.a);
      vec3 signal=pigment*s.a*(1.-restoring.a)+restoring.rgb;
      gl_FragColor=vec4(signal*clamp(.27+.828*hudGain,.75,1.23)+vec3(.88,.31,.07)*alarm,max(opacity,alarm*.396));
      return;
    #endif
    float extinction=s.a*mix(.97,.61,smoothstep(.14,.73,core));
    vec3 emission=pigment*s.a*(.67+.085*scatter);
    emission=emission*(1.-restoring.a*.86)+restoring.rgb*.71;
    extinction=mix(extinction,.76,restoring.a);
    gl_FragColor=vec4(emission*hudGain+vec3(.85,.40,.12)*alarm,max(extinction,alarm*.30));
  }`;

function material(uniforms,{flat=false,cooldowns=false,curved=false,tiled=false}={}){
  const defines={};
  if(flat)defines.FLAT=1;
  if(cooldowns)defines.COOLDOWNS=1;
  if(curved)defines.CURVED=1;
  if(tiled)defines.TILED=1;
  return new T.ShaderMaterial({uniforms,defines,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
    blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
    vertexShader:projectorVertex,fragmentShader:sampleLight});
}

// Intersect the forward optical field with both actual headset frusta.
// Eye transforms here are relative to the neutral cyclopean basis, independent of head tracking.
export function binocularWidth(optics,limit=visorWidth){
  const q=new T.Quaternion(),p=new T.Vector3();
  function fits(w){
    for(const [fx,fy,cx,cy,ex,ey,ez,qx,qy,qz,qw] of optics){
      if(!Number.isFinite(fx))continue;
      q.set(qx,qy,qz,qw).invert();
      for(const sx of [-.5,.5])for(const sy of [-.3125,.3125]){
        p.set(sx*w-ex,sy*w-ey,-visorDepth-ez).applyQuaternion(q);
        if(p.z>=0||Math.abs(fx*p.x/-p.z-cx)>.91||Math.abs(fy*p.y/-p.z-cy)>.87)return false;
      }
    }
    return true;
  }
  if(fits(limit))return limit;
  let lo=0,hi=limit;
  for(let i=0;i<12;i++){const mid=(lo+hi)*.5;if(fits(mid))lo=mid;else hi=mid;}
  return lo;
}

// Share a sparse optical mesh and one texture between both eyes. Canvas rows
// are top-down. Texture copies use those same row coordinates without a flip.
class VisorTiles{
  constructor(){
    const width=800,height=500,tile=12;
    const cols=Math.ceil(width/tile),rows=Math.ceil(height/tile);
    const geometry=new T.BufferGeometry(),position=[],uv=[];
    for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
      const px=Math.min(x*tile,width),py=Math.min(y*tile,height);
      position.push(px/width-.5,(height/2-py)/width,0);
      uv.push(px/width,1-py/height);
    }
    const index=new T.BufferAttribute(new Uint16Array(cols*rows*6),1).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(index);geometry.setDrawRange(0,0);
    // The optical test harness uses geometry parameters to recover the carrier.
    geometry.parameters={width:1,height:.625};
    const pixels=new Uint8Array(width*height*4);
    const texture=new T.DataTexture(pixels,width,height);
    texture.colorSpace=T.SRGBColorSpace;texture.magFilter=texture.minFilter=T.LinearFilter;
    texture.needsUpdate=true;
    Object.assign(this,{width,height,tile,cols,rows,geometry,index,texture,pixels});
    this.active=new Uint8Array(cols*rows);this.dirty=new Uint8Array(cols*rows);
    this.changed=new Uint8Array(cols*rows);
    this.previous=new Uint32Array(pixels.buffer);
    this.coverage=[];geometry.userData.tiles=this.coverage;
  }
  // XR-TRANSITION: a frame compares at most ~2.5 ms of dirty tiles. A large HUD change (mission
  // complete, radio sheets) finishes over the next frames instead of one long frame; `pending`
  // keeps the remaining tiles and `view.draw` calls `read` again while it is set.
  read(context,regions){
    const {width,height,tile,cols,rows,dirty,active,changed,previous}=this;
    for(const [x,y,w,h] of regions){
      const right=Math.min(cols,Math.ceil((x+w+1)/tile)),bottom=Math.min(rows,Math.ceil((y+h+1)/tile));
      const left=Math.max(0,Math.floor((x-1)/tile)),top=Math.max(0,Math.floor((y-1)/tile));
      if(right<=left||bottom<=top)continue;
      for(let row=top;row<bottom;row++)dirty.fill(1,row*cols+left,row*cols+right);
      const box=this.pendingBox??=[cols,rows,0,0];
      box[0]=Math.min(box[0],left);box[1]=Math.min(box[1],top);box[2]=Math.max(box[2],right);box[3]=Math.max(box[3],bottom);
    }
    const box=this.pendingBox;
    if(!box||box[2]<=box[0]||box[3]<=box[1]){this.pendingBox=null;this.pending=false;return;}
    const [minX,minY,maxX,maxY]=box;
    // Read a bounded rectangle from the CPU-backed canvas and compare the
    // invalidated tiles. Unchanged markings require no GL upload.
    const left=minX*tile,top=minY*tile;
    const rasterWidth=Math.min(width,maxX*tile)-left;
    const data=context.getImageData(left,top,rasterWidth,Math.min(height,maxY*tile)-top).data;
    const next=new Uint32Array(data.buffer);
    const clock=globalThis.performance,start=clock.now();
    let layoutChanged=false,stopped=false,count=0;
    scan:for(let j=minY;j<maxY;j++)for(let i=minX;i<maxX;i++){
      const at=j*cols+i;
      if(!dirty[at])continue;
      if(++count%24===0&&clock.now()-start>2.5){stopped=true;break scan;}
      dirty[at]=0;
      const x=i*tile,y=j*tile,right=Math.min(width,x+tile),bottom=Math.min(height,y+tile);
      let ink=0,different=false;
      for(let row=y;row<bottom;row++)for(let col=x;col<right;col++){
        const p=row*width+col,value=next[(row-top)*rasterWidth+col-left];
        ink|=value;
        if(value!==previous[p]){different=true;previous[p]=value;}
      }
      if(different)changed[at]=1;
      const occupied=Number(Boolean(ink>>>24));
      if(occupied!==active[at]){active[at]=occupied;layoutChanged=true;}
    }
    if(stopped){
      let a=cols,b=rows,c=0,d=0;
      for(let j=minY;j<maxY;j++)for(let i=minX;i<maxX;i++)if(dirty[j*cols+i]){a=Math.min(a,i);b=Math.min(b,j);c=Math.max(c,i+1);d=Math.max(d,j+1);}
      this.pendingBox=c>a?[a,b,c,d]:null;this.pending=c>a;
    }else{this.pendingBox=null;this.pending=false;}
    if(layoutChanged)this.rebuild();
  }
  rebuild(){
    const {cols,rows,tile,width,height,index,active,coverage}=this;
    let n=0;coverage.length=0;
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      if(!active[j*cols+i])continue;
      const a=j*(cols+1)+i,b=a+cols+1;
      index.array.set([a,b,a+1,b,b+1,a+1],n);n+=6;
      const x=i*tile,y=j*tile;
      coverage.push([x,y,Math.min(width,x+tile),Math.min(height,y+tile)]);
    }
    this.geometry.setDrawRange(0,n);index.needsUpdate=true;
  }
  prepare(renderer){
    const {tile,cols,rows,changed,texture,pixels,width,height}=this;
    const properties=renderer.properties.get(texture);
    // The backing array also restores the current atlas after context loss.
    if(properties.__version!==texture.version){
      renderer.initTexture(texture);changed.fill(0);return;
    }
    if(!changed.includes(1))return;
    const gl=renderer.getContext(),state=renderer.state;
    const unpack=[gl.UNPACK_ROW_LENGTH,gl.UNPACK_SKIP_PIXELS,gl.UNPACK_SKIP_ROWS,
      gl.UNPACK_FLIP_Y_WEBGL,gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,gl.UNPACK_ALIGNMENT];
    const values=[width,0,0,false,false,4],previous=unpack.map(name=>state.getParameter(name));
    state.bindTexture(gl.TEXTURE_2D,properties.__webglTexture,gl.TEXTURE0);
    unpack.forEach((name,i)=>state.pixelStorei(name,values[i]));
    try{
      // Set the GL upload state once for the whole atlas update. A run
      // of adjacent dirty tiles, including matching rows, is a single copy.
      for(let j=0;j<rows;j++)for(let i=0;i<cols;){
        if(!changed[j*cols+i]){i++;continue;}
        const start=i,first=j*cols;
        do{i++;}while(i<cols&&changed[first+i]);
        let end=j+1;
        while(end<rows){
          const next=end*cols;
          let x=start;
          while(x<i&&changed[next+x])x++;
          if(x<i)break;
          end++;
        }
        for(let y=j;y<end;y++)changed.fill(0,y*cols+start,y*cols+i);
        const x=start*tile,y=j*tile;
        gl.texSubImage2D(gl.TEXTURE_2D,0,x,y,Math.min(width,i*tile)-x,Math.min(height,end*tile)-y,
          gl.RGBA,gl.UNSIGNED_BYTE,pixels,(y*width+x)*4);
      }
    }finally{
      unpack.forEach((name,i)=>state.pixelStorei(name,previous[i]));
      state.unbindTexture();
    }
  }

}

export function opticalInscription(canvas){
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=false;map.minFilter=T.LinearFilter;
  const uniforms={marks:{value:map},scatter:{value:1},hudGain:{value:1.17},
    friendlyRadio:{value:new T.Vector4(1,1,0,0)},hostileRadio:{value:new T.Vector4(1,1,0,0)},
    pane:{value:new T.Vector4(0,0,1,0)},paneRight:{value:new T.Vector3(1,0,0)},paneUp:{value:new T.Vector3(0,1,0)}};
  return new T.Mesh(new T.PlaneGeometry(12,4.5,8,4),material(uniforms,{curved:true}));
}

export class OpticalCombiner{
  constructor(canvas,curved=false){
    this.canvas=canvas;
    this.curved=curved;
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=false;map.minFilter=T.LinearFilter;
    this.uniforms={marks:{value:map},scatter:{value:1},hudGain:{value:1},
      friendlyRadio:{value:new T.Vector4(1,1,0,0)},hostileRadio:{value:new T.Vector4(1,1,0,0)},
      pane:{value:new T.Vector4()},paneRight:{value:new T.Vector3()},paneUp:{value:new T.Vector3()},
      remaining:{value:new T.Vector4()},spent:{value:new T.Vector4()},
      ringAlpha:{value:new T.Vector4()},ringFill:{value:new T.Vector4()},ringReady:{value:new T.Vector4()},ringGap:{value:restoreRingGap},ringSpan:{value:new T.Vector2(...restoreRingSpan)},
      ringWait:{value:new T.Vector3(...restoreInk.wait)},ringDone:{value:new T.Vector3(...restoreInk.ready)},
      arcField:{value:new T.Vector2(800,500)},arcRadius:{value:cockpitLayout.boreRadius},arcAngles:{value:cockpitWeaponArcs.map(({from,to})=>new T.Vector2(from,to).multiplyScalar(Math.PI/180))}};
    this.normal=new T.Vector3();
    const geometry=new T.PlaneGeometry(1,.625,curved?12:1,curved?8:1);
    this.windshield=new T.Mesh(geometry,material(this.uniforms,{cooldowns:true,curved}));this.windshield.name='helmet-sight';
    this.windshield.frustumCulled=false;this.windshield.renderOrder=900;this.windshield.visible=false;
    this.fullSight={geometry,material:this.windshield.material};
    if(curved){
      const tiles=this.tiles=new VisorTiles();
      this.tileSight={geometry:tiles.geometry,material:material({...this.uniforms,marks:{value:tiles.texture}},
        {cooldowns:true,curved,tiled:true})};
    }
    this.scene=new T.Scene();this.camera=new T.Camera();
    this.flat=new T.Mesh(new T.PlaneGeometry(1,.625),material({...this.uniforms,contactMark:{value:map},warningEdges:{value:new T.Vector4()},
      contactWindow:{value:new T.Vector4(1,1,0,0)}},{flat:true,cooldowns:true}));this.flat.frustumCulled=false;this.scene.add(this.flat);
    this.neutralWidth=visorWidth;this.screenOn=false;
    // The source remains a device-resolution raster and accessible layout anchor.
    // A single optical composite renders it into the game frame and each XR eye.
    canvas.style.opacity='0';
  }
  inscription(map){
    return material({...this.uniforms,marks:{value:map},
      friendlyRadio:{value:new T.Vector4(1,1,0,0)},hostileRadio:{value:new T.Vector4(1,1,0,0)}},{curved:this.curved});
  }
  track(point,texture,box){
    const u=this.flat.material.uniforms;
    if(!point?.visible){u.contactWindow.value.set(1,1,0,0);return;}
    const x=point.x*.01,y=1-point.y*.01,half=glyphSize*box.sightScale*.5;
    u.contactWindow.value.set(x-half/box.width,y-half/box.height,x+half/box.width,y+half/box.height);
    u.contactMark.value=texture;
  }
  cool(run,order=physicalSlots){
    const {remaining,spent,ringAlpha,ringFill,ringReady}=this.uniforms;
    if(run.arrival||run.stage?.mission?.hudOff?.(run)){
      for(const u of [remaining,spent,ringAlpha,ringFill,ringReady])u.value.set(0,0,0,0);
      return;
    }
    // MISSILE-2: the ready flare is timed per weapon slot (not per quadrant), so a swapped sight order keeps it.
    if(this.ringRun!==run){this.ringRun=run;this.ringMemo=run.mounts.map(()=>({}));}
    for(let q=0;q<4;q++){
      const slot=order[q];
      remaining.value.setComponent(q,cooldownFraction(run,slot));
      spent.value.setComponent(q,run.mounts[slot].mode==='empty'?1:0);
      const ring=restoreRing(run.frame.weapons[slot],run.mounts[slot],run.time,this.ringMemo[slot]);
      ringAlpha.value.setComponent(q,ring.alpha);ringFill.value.setComponent(q,ring.fill);ringReady.value.setComponent(q,ring.ready?1:0);
    }
  }
  expose(optics,reduced,xr,brightness,alerts,pulse,ambient=.6){
    const u=this.uniforms,light=optics.strength;
    u.scatter.value=(reduced?.52:light==='soft'?.70:light==='bold'?1.13:.91)*(xr?.88:1);
    u.hudGain.value=(brightness==='low'?.78:brightness==='high'?1.24:1)*(.86+.23*ambient);
    const edges=alerts?.edges,shot=alerts?.shotEdges;
    // TURRET-VISUAL: an announced shot off the screen lights its edge with the shot's blink.
    const edge=side=>Math.max(edges?.has(side)?pulse:0,reduced?Math.min(.78,shot?.get(side)??0):shot?.get(side)??0);
    this.flat.material.uniforms.warningEdges.value.set(edge('left'),edge('right'),edge('top'),edge('bottom'));
  }
  useTiles(enabled){
    const sight=enabled&&this.tileSight?this.tileSight:this.fullSight;
    if(this.windshield.geometry!==sight.geometry)Object.assign(this.windshield,sight);
  }
  prepare(renderer){
    if(this.windshield.geometry===this.tiles?.geometry)this.tiles.prepare(renderer);
  }
  upload(glass=this.glass){
    if(glass){
      this.glass=glass;
      const box=glass.layout;
      this.uniforms.arcField.value.set(box.width/box.sightScale,box.height/box.sightScale);
      this.uniforms.arcRadius.value=box.boreRadius;
      for(const [channel,uniform] of [['ally',this.uniforms.friendlyRadio],['enemy',this.uniforms.hostileRadio]]){
        const packet=glass.channels[channel].packet;
        if(!packet?.image||packet.face==='raven-handler'){uniform.value.set(1,1,0,0);continue;}
        const [x,y,w,h]=radioFootprint(box,channel);
        const right=x+4+Math.min(w*.23,h-8);
        uniform.value.set((x+4-box.x)/box.width,1-(y+h-4-box.y)/box.height,(right-box.x)/box.width,1-(y+4-box.y)/box.height);
      }
    }
    if(this.windshield.visible&&this.windshield.geometry===this.tiles?.geometry){
      this.tiles.read(glass.ctx,glass.changedRegions);return;
    }
    const {width,height}=this.canvas,map=this.uniforms.marks.value;
    const stereo=glass?.layout===cockpitLayout;
    if(width!==this.width||height!==this.height||map.generateMipmaps!==stereo){
      map.dispose();map.generateMipmaps=stereo;map.minFilter=stereo?T.LinearMipmapLinearFilter:T.LinearFilter;
      this.width=width;this.height=height;
    }
    map.needsUpdate=true;
  }
  seat(cabin,aperture){
    if(this.lastSpan!==aperture.span){
      this.lastSpan=aperture.span;this.neutralWidth=binocularWidth(aperture.optics,this.curved?20.8:visorWidth);
    }
    const sight=this.windshield;
    // The apparent display is collimated down the chassis axis. Looking sideways reveals the actual cabin.
    cabin.getWorldQuaternion(sight.quaternion);cabin.getWorldPosition(sight.position);sight.translateZ(-visorDepth);
    sight.scale.setScalar(this.neutralWidth);
    sight.updateMatrixWorld(true);
    const n=this.normal.set(0,0,1).applyQuaternion(sight.quaternion);
    this.uniforms.pane.value.set(n.x,n.y,n.z,n.dot(sight.position)+visorDepth-(this.curved?1.16:paneDepth));
    this.uniforms.paneRight.value.set(1,0,0).applyQuaternion(sight.quaternion);
    this.uniforms.paneUp.value.set(0,1,0).applyQuaternion(sight.quaternion);
  }
  drawFlat(renderer){
    if(!this.screenOn)return;
    const clear=renderer.autoClear,reset=renderer.info.autoReset;renderer.autoClear=false;renderer.info.autoReset=false;
    try{renderer.render(this.scene,this.camera);}finally{renderer.info.autoReset=reset;renderer.autoClear=clear;}
  }
}
