import {prepareCanvas} from './xr-budget.mjs';
import {renderStereoScene,warmStereoScene} from './xr-resources.mjs';
import * as T from 'three';
import {frames} from '../content/frames.mjs';
import {Batch} from './geometry.mjs';
import {packField} from './field-batches.mjs';
import {makeRig} from './rigs.mjs';
import {mountArmor,releaseArmor} from './articulated-armor.mjs';
import {MissionBoard} from './mission-board.mjs';
import {HangarPointers,boardSurface,handTracking} from './hangar-pointer.mjs';
import {deckPlates} from './yard-deck.mjs';
import {frontEpoch,frontYaw,headPose,seatEye} from './xr-front.mjs';
import {RavenHangarFinish,loadRavenHangarFinish} from './raven-hangar-finish.mjs';

// The cradle stands to the right of the lectern, near enough that the machine shows past the edge of the report.
const dockX=4.3,dockZ=-4.3,dockY=-2.05,dockTurn=-.52,rail=3.2;
const steel=0x516674,iron=0x344550,shadow=0x202d37,brushed=0x93a7aa;
const oxide=0x955235,ochre=0xd49c53,lamp=0xc3fbff,amber=0xffb664;
const box=(b,x,y,z,w,h,d,c,em=0)=>b.part('box',x,y,z,w,h,d,c,0,0,0,em);
const deck=(b,x,y,z,w,d,c)=>box(b,x,y,z,w,.04,d,c);
const light=(b,x,y,z,w,h,d,c)=>box(b,x,y,z,w,h,d,c,1);
const pi=Math.PI;

function cladding(b,finish,draw){
  const first=b.glow.length;draw();
  (b.cladding??=[]).push([first,b.glow.length,finish]);
}

// The room is lit by the lamps that hang in it, like the hangar next door (native/hall-headset.mjs), folded into closed
// forms: four trusses of roof fittings count as four long strips, the lamps on the ribs as the nearest one, and the
// screen on the lectern lights what stands in front of it. The polish looks at the room itself, wall band by wall band.
let dust;
function grainSheet(){
  if(typeof document==='undefined')return null;
  dust??=new T.TextureLoader().load(new URL('../../assets/flight/tide/field.png',import.meta.url).href);
  dust.wrapS=dust.wrapT=T.RepeatWrapping;dust.anisotropy=2;return dust;
}
export function workshopSteel(){
  const material=new T.ShaderMaterial({name:'result-bay-steel',
    uniforms:{roomFromWorld:{value:new T.Matrix4()},paint:{value:null},equipment:{value:null},deckPlate:{value:deckPlates},grain:{value:grainSheet()},
      release:{value:0},lectern:{value:new T.Vector3(0,.045,-2.2)}},
    vertexShader:`
      uniform mat4 roomFromWorld;
      attribute vec3 tint,edgeDistance;attribute float glow,finish;
      varying vec3 P,N,V,ink,border;varying float lit,surface;varying vec2 panel;
      void main(){
        mat4 local=roomFromWorld*modelMatrix;
        P=(local*vec4(position,1.)).xyz;N=normalize(mat3(local)*normal);V=(roomFromWorld*vec4(cameraPosition,1.)).xyz-P;
        ink=tint;lit=glow;panel=uv;border=edgeDistance;surface=finish;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D paint,equipment,deckPlate,grain;uniform float release;uniform vec3 lectern;
      varying vec3 P,N,V,ink,border;varying float lit,surface;varying vec2 panel;
      float sat(float x){return clamp(x,0.,1.);}
      // What a polished face sees along r: the washed walls, the band of windows, the dark roof and its fittings.
      vec3 roomLook(vec3 r,float rough,vec3 hue){
        vec2 s=vec2(r.x<0.?-1.:1.,r.z<0.?-1.:1.);
        float tx=(8.18*s.x-P.x)/(r.x+s.x*.0001),tz=((s.y<0.?-13.5:7.76)-P.z)/(r.z+s.y*.0001),t=max(0.,min(tx,tz));
        float y=P.y+r.y*t,soft=.10+rough*1.5;
        vec3 c=mix(vec3(.013,.015,.018),vec3(.082,.094,.106),smoothstep(-2.9,1.,y)*smoothstep(6.4,3.4,y));
        c+=vec3(.075,.105,.130)*smoothstep(2.04-soft,2.04+soft,y)*smoothstep(3.26+soft,3.26-soft,y)*step(tx,tz);
        float roof=(4.62-P.y)/max(.0001,r.y);
        if(r.y>.03&&roof>0.){
          vec3 k=P+r*roof;
          float dz=k.z+10.5-5.5*clamp(floor((k.z+10.5)/5.5+.5),0.,3.),dx=min(abs(k.x+4.65),min(abs(k.x-1.35),abs(k.x-5.15)))-.75;
          float w=.13+(.035+rough*rough)*roof*1.15;
          c=mix(c,vec3(.017,.019,.022),smoothstep(t,t*.8,roof));
          c+=hue*6.4*(.13/w)*exp(-dz*dz/(w*w))*smoothstep(w,-w,dx)*smoothstep(t*1.06,t*.96,roof);
        }
        return c;
      }
      void main(){
        vec3 g=normalize(N),n=g,view=V;float range=length(view);view/=range;
        vec3 an=abs(g);vec2 plane=an.y>max(an.x,an.z)?P.xz:an.x>an.z?vec2(P.z,P.y):P.xy;
        float tone=dot(ink,vec3(.25,.60,.15)),warm=smoothstep(.02,.10,ink.r-ink.b);
        float ground=step(1.5,surface)*step(surface,2.5)*step(.7,g.y),rack=step(.5,surface)*step(surface,1.5),hull=step(2.5,surface)*step(surface,3.5);
        vec4 big=texture2D(grain,plane*.053+.17),fine=texture2D(grain,plane*.57);
        vec3 base,swell=g;float metal=0.,rough=.5,open=1.;
        if(ground>.5){
          // Coated plates, polished where boots and carts run and scraped down to the primer between.
          vec3 plate=texture2D(deckPlate,P.xz*.225+vec2(.17,.34)).rgb;
          float wear=smoothstep(.17,.62,plate.g);
          base=mix(plate*plate,vec3(plate.g*plate.g),.45)*mix(.20,.50,big.r)*vec3(.95,1.,1.05);
          rough=clamp(mix(.10,.42,smoothstep(.34,.70,plate.g+.8*(big.g-.5)))+.12*(fine.r-.5),.09,.8);
          open=mix(.45,1.,wear);
          swell=normalize(g+vec3(big.g-.5,0.,big.b-.5)*.016);
          n=normalize(g+vec3(fine.g-.5,0.,fine.b-.5)*.05*(1.-smoothstep(4.,14.,range)));metal=.06;
        }else if(rack>.5){
          vec3 box=texture2D(equipment,(an.x>.78?P.zy:P.xy)*vec2(.245,.30)+vec2(.22,.34)).rgb;
          base=mix(box*box,vec3(dot(box*box,vec3(.3,.5,.2))),.35)*mix(.42,.66,big.r)*vec3(.97,1.,1.02);
          open=mix(.35,1.,smoothstep(.10,.42,box.g));metal=.25;rough=.46+.2*(fine.r-.5);
        }else{
          float bare=smoothstep(.24,.38,tone)*(1.-warm)*(1.-hull);
          vec3 drawn=texture2D(paint,mix(plane*.235+vec2(.07,.21),panel*.81,hull)).rgb;
          float line=dot(drawn,vec3(.3,.5,.2)),broad=(1.-smoothstep(.22,.36,tone))*(1.-hull),gap=(1.-smoothstep(.40,.72,line))*mix(broad*.8,.5,hull);
          base=mix(mix(ink,vec3(tone),.72)*vec3(.94,1.,1.05),ink*vec3(.80,.70,.58),warm)*mix(.60,.74,bare)*mix(.74,1.16,big.r);
          base=mix(base,ink*mix(.62,.88,big.r),hull);
          base=mix(base,vec3(.010,.010,.011),gap*.8);
          base=mix(base,vec3(.30,.16,.045),smoothstep(.10,.26,drawn.r-drawn.b)*broad*.5);
          // Drips below every ledge and grime that climbs from the floor.
          float streak=smoothstep(.54,.86,big.b*.6+fine.a*.45)*(1.-smoothstep(.55,.85,an.y))*(1.-hull);
          base=mix(base,base*vec3(.46,.40,.35)+vec3(.006,.004,.002),streak*.5);
          base*=mix(.60,1.,smoothstep(-2.6,-1.1,P.y+(1.-step(.5,an.y))*.3));
          metal=mix(mix(.12,.85,bare),.18,hull);rough=clamp(mix(.50,.36,bare)-.08*hull+.15*(big.g-.5)+.14*(fine.r-.5)+.12*gap,.2,.9);
          open=1.-.4*gap;
        }
        base=max(base,vec3(.006));
        n=normalize(n-view*min(0.,dot(n,view)-.05)*1.01);
        float nv=sat(dot(n,view)),e=1.-nv,e2=e*e,lean=mix(smoothstep(.02,.16,dot(g,view)),1.,ground);
        vec3 F0=mix(vec3(.045),base,metal),coat=base*(1.-metal),sheen=F0+(max(vec3(1.-rough),F0)-F0)*e2*e2*e*lean;
        // Corners, the space below the bridge, the feet of the lectern and of the machine.
        vec4 near=exp(-vec4(1.6*max(0.,8.18-abs(P.x)),1.05*max(0.,5.82-P.y),1.4*max(0.,P.y+2.67),1.5*max(0.,min(P.z+13.5,7.76-P.z))))*(1.-an.xyyz);
        open*=(1.-.52*near.x)*(1.-.62*near.y)*(1.-.5*near.z)*(1.-.5*near.w);
        vec2 below=max(abs(P.xz-vec2(-1.02,1.86))-vec2(3.84,5.11),vec2(0.));
        open*=1.-.82*exp(-2.6*dot(below,below))*step(P.y,-1.45);
        vec2 stand=(P.xz-lectern.xz-vec2(0.,-.22))/vec2(1.15,.46),foot=(P.xz-vec2(${dockX.toFixed(2)},${dockZ.toFixed(2)}))*vec2(.76,.76);
        open*=1.-.60*exp(-dot(stand,stand))*ground*step(-1.5,P.y);
        open*=1.-.58*exp2(-1.5*dot(foot,foot))*step(P.y,-1.92)*sat(g.y);

        vec3 hue=mix(vec3(.82,.95,1.),vec3(1.,.80,.56),smoothstep(-.5,5.,P.x));
        vec4 dz=vec4(-10.5,-5.,.5,6.)-P.z;float up=4.62-P.y;vec4 dd=dz*dz+up*up+.3;
        vec3 fall=hue*dot(max(n.z*dz+n.y*up,0.)*max(up,0.)/(dd*sqrt(dd)),vec4(3.3));
        vec3 q=vec3(P.x<0.?-6.46:6.46,5.06,clamp(floor((P.z+2.9)/5.05+.5),-2.,2.)*5.05-2.9)-P;float qq=dot(q,q)+.02,qi=inversesqrt(qq);
        fall+=vec3(.84,.95,1.)*15.*sat(dot(n,q)*qi)*sat(q.y*qi*1.1)/(.7+qq);
        q=vec3(clamp(P.x,lectern.x-1.1,lectern.x+1.1),clamp(P.y,lectern.y-.5,lectern.y+.6),lectern.z)-P;qq=dot(q,q)+.02;qi=inversesqrt(qq);
        fall+=vec3(.13,.30,.34)*sat(dot(n,q)*qi)*sat(-q.z*qi)/(.5+qq);
        vec3 rgb=(coat+base*metal*.4)*(mix(vec3(.050,.053,.058),vec3(.135,.152,.170),n.y*.5+.5)*open+fall*mix(.42,1.,open)*mix(1.,.6,metal));
        // Two work floods over the cradle.
        float reach=1.-smoothstep(2.4,6.0,length(P.xz-vec2(${dockX.toFixed(2)},${dockZ.toFixed(2)})));
        if(reach>.001&&P.y<4.){
          const vec3 key=vec3(-.3580,.8054,.4720);
          float nh=sat(dot(n,normalize(key+view))),r2=rough*rough*rough*rough,den=nh*nh*(r2-1.)+1.;
          rgb+=vec3(1.05,.96,.84)*1.7*sat(dot(n,key))*reach*open*(coat+min(vec3(4.),F0*r2/max(.00001,3.14159*den*den)*.25));
        }
        rgb+=roomLook(reflect(-view,ground>.5?swell:n),rough,hue)*sheen*open*(1.15-.45*rough);
        if(hull>.5){
          vec3 pixels=border/max(fwidth(border),vec3(.0001));
          rgb+=base*.55*(1.-smoothstep(.2,1.4,min(min(pixels.x,pixels.y),pixels.z)))*open;
        }
        rgb=mix(rgb,vec3(.026,.033,.041),1.-exp(-max(0.,range-4.)*.013));
        // Panes to the harbour at dusk, then whatever shines by itself.
        float pane=step(.1,lit)*step(lit,.5);
        rgb=mix(rgb,mix(vec3(.155,.115,.088),vec3(.042,.072,.104),sat((P.y-2.15)/.8))+sheen*roomLook(reflect(-view,n),.12,hue)*.8,pane);
        float lane=smoothstep(-12.,-2.,-P.z-15.*(1.-release));
        rgb=mix(rgb,mix(ink,vec3(1.),.42*smoothstep(.2,.42,ink.b))*(1.24+.45*release*lane)*mix(.35,1.,smoothstep(.02,.22,dot(g,view))),step(.5,lit));
        if(surface>3.5){
          float along=clamp((-P.z-3.)/10.,0.,1.);
          rgb=mix(ink*.69,vec3(.39,.99,.89),smoothstep(along,along+.12,release*1.15));
        }
        gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
        #include <colorspace_fragment>
      }`
  });
  material.defaultAttributeValues.finish=[0];material.defaultAttributeValues.edgeDistance=[1,1,1];
  return material;
}

function shell(b){
  cladding(b,2,()=>box(b,0,-2.82,-3.7,17,.3,24,iron));
  box(b,0,5.97,-3.7,17,.30,24,iron);
  for(const side of [-1,1]){
    const x=side*8.3;
    box(b,x,1.5,-3.7,.23,8.8,24,steel);
    for(const z of [-13,-7.95,-2.9,2.15,7.2]){
      box(b,x-side*.12,-.14,z,.43,5.4,.48,iron);
      b.link([x-side*.15,2.36,z],[x-side*1.19,4.96,z],.47,steel,.43);
      b.link([x-side*1.19,4.96,z],[x-side*2.65,5.67,z],.37,brushed,.39);
      box(b,x-side*.24,-1.7,z,.51,.92,.80,oxide);
      box(b,x-side*.31,.59,z,.34,1.08,.89,steel);
      box(b,x-side*.51,1.11,z,.11,.24,.64,ochre);
      box(b,x-side*1.84,5.18,z,.85,.18,.53,shadow);
      light(b,x-side*1.84,5.08,z,.71,.033,.42,lamp);
      if(z<7){
        box(b,x-side*.14,2.65,z+2.47,.1,1.23,3.86,shadow);
        for(let j=0;j<3;j++)box(b,x-side*.20,2.65,z+1.22+j*1.23,.05,.92,1.12,0x78999f,.23);
        cladding(b,1,()=>box(b,x-side*.15,-.03,z+2.48,.16,2.46,3.76,0x4c6068));
        for(const offset of [-1.97,1.97])box(b,x-side*.30,-.09,z+2.48+offset,.15,2.51,.12,brushed);
        for(const y of [-.91,-.67])box(b,x-side*.28,y,z+2.47,.145,.145,5.04,brushed);
      }
    }
    box(b,x-side*.51,4.24,-3.1,.20,.31,21,oxide);
  }
  box(b,0,1.4,7.92,16.8,8.7,.3,steel);
  for(const x of [-6,-3.8,-1.6,.6,2.8,5,7.2]){
    cladding(b,1,()=>box(b,x,1.45,7.66,1.94,3.36,.18,iron));
    for(let j=0;j<4;j++)box(b,x,2.43+j*.17,7.53,1.49,.075,.14,brushed);
  }
  for(const z of [-10.5,-5.0,.5,6]){
    for(const y of [4.92,5.64])box(b,0,y,z,15.1,.18,.23,steel);
    for(let x=-7;x<7;x+=1.5)b.link([x,4.99,z],[x+.75,5.57,z],.09,brushed,.12).link([x+.75,5.57,z],[x+1.50,4.99,z],.09,brushed,.12);
    for(const x of [-4.65,1.35,5.15]){
      box(b,x,4.77,z,1.7,.22,.37,iron);
      light(b,x,4.64,z,1.5,.035,.27,x>2?0xffdcaf:lamp);
    }
  }
  // Northern bulkhead has an actual aperture. Its doors reveal the harbour beyond.
  box(b,-5.62,.88,-13.81,5.42,7.65,.63,iron);
  box(b,7.23,.88,-13.81,2.20,7.65,.63,iron);
  box(b,1.60,4.99,-13.81,11.7,2.11,.63,steel);
  for(const x of [-5.45,.34,3.16,7.23]){
    const outer=x< -3||x>6;
    cladding(b,1,()=>box(b,x,outer?1.24:4.59,-13.40,outer?1.78:2.55,outer?2.07:.79,.20,iron));
  }
  for(const x of [-2.95,6.17]){
    box(b,x,.28,-13.37,.52,6.48,.74,steel);
    b.link([x,2.34,-13.2],[x+(x<0?.99:-.99),3.84,-13.2],.42,brushed,.42);
    for(const y of [-.65,.80,2.25])light(b,x,y,-12.95,.12,.66,.06,amber);
  }
  for(let i=0;i<9;i++)box(b,-7.78+i*.47,-.72,-13.39,.18,3.29,.17,i%3?steel:brushed);
}

function serviceDeck(b){
  // The officer stands on the raised bridge. The chassis is grounded in a recessed service well.
  box(b,-1.02,-1.58,2.39,7.68,.34,9.16,steel);
  cladding(b,2,()=>{for(let k=0;k<13;k++)deck(b,-1.03,-1.388,-1.82+k*.69,7.36,.636,k%3?iron:steel);});
  box(b,-.81,-1.59,-2.63,3.12,.32,1.24,steel);
  cladding(b,2,()=>deck(b,-.81,-1.41,-2.62,2.99,1.20,iron));
  for(const x of [-1.85,.21]){
    b.link([x,-1.73,-3.13],[x,-2.35,-1.74],.15,brushed,.17);
    box(b,x,-1.375,-2.77,.52,.067,.38,steel);
    for(const side of [-1,1])box(b,x+side*.18,-1.326,-2.77,.067,.035,.12,ochre);
  }
  for(const x of [-4.72,2.68]){
    for(const z of [-1.61,.5,2.6,4.7,6.48]){
      box(b,x,-.97,z,.084,.86,.09,brushed);
      box(b,x,-1.34,z,.19,.13,.18,ochre);
    }
    for(const y of [-.88,-.56])box(b,x,y,2.43,.077,.071,8.2,brushed);
  }
  for(const x of [-4.57,-3.80,-3.04,1.65,2.40]){
    box(b,x,-1.075,-2.12,.075,.62,.075,brushed);
  }
  for(const [x,w] of [[-3.80,1.59],[2.05,.86]]){
    box(b,x,-.74,-2.12,w,.066,.06,ochre);
    box(b,x,-1.02,-2.12,w,.042,.045,brushed);
  }
  for(const x of [-3.90,1.96])deck(b,x,-1.36,1.7,.065,7.42,ochre);
  b.part('round',dockX,-2.38,dockZ,6.28,.55,6.28,shadow);
  b.part('round',dockX,-2.18,dockZ,5.92,.21,5.92,brushed);
  cladding(b,2,()=>b.part('round',dockX,-2.105,dockZ,5.64,.12,5.64,iron));
  for(let i=0;i<20;i++){
    const a=i*pi/10,x=dockX+Math.sin(a)*2.72,z=dockZ+Math.cos(a)*2.72;
    b.part('box',x,-2.031,z,.31,.034,.095,i%5?ochre:lamp,0,a,0,i%5?0:1);
  }
  for(const side of [-1,1]){
    box(b,dockX+side*rail,-2.49,-8.25,.43,.28,10.3,steel);
    for(let i=0;i<8;i++){
      const z=-12.8+i*1.12;
      box(b,dockX+side*rail,-2.31,z,.48,.12,.46,shadow);
      cladding(b,4,()=>light(b,dockX+side*rail,-2.24,z,.16,.018,.35,0xffc58a));
    }
    const x=dockX+side*2.70;
    box(b,x,-.65,dockZ-1.35,.28,3.10,.31,oxide);
    b.link([x,-1.98,dockZ-.46],[x,-.53,dockZ-1.35],.17,brushed);
    box(b,x,.94,dockZ-1.35,.51,.65,.57,steel);
    light(b,x,.98,dockZ-1.05,.29,.13,.025,lamp);
  }
}

// Drawn about its own middle: it hangs over the cradle and turns with the machine.
function hoist(b){
  for(const sign of [-1,1]){
    const x=sign*1.31;
    box(b,x,3.15,0,.043,2.45,.045,brushed);
    box(b,x+sign*.10,3.21,-.06,.031,2.33,.038,iron);
    box(b,x,1.91,0,.25,.31,.27,ochre);
    b.link([x,1.85,0],[x-sign*.23,1.52,0],.11,brushed,.13);
    b.part('round',x,1.91,.139,.19,.06,.19,iron,pi/2);
    b.part('round',x,4.08,0,.45,.56,.45,brushed,0,0,pi/2);
    light(b,x,2.02,.15,.11,.038,.025,amber);
  }
  box(b,0,4.36,0,3.17,.40,.85,oxide);
  box(b,0,4.13,0,2.78,.13,.64,steel);
  for(let j=0;j<6;j++)b.part('box',-.77+j*.31,4.37,.432,.105,.28,.035,ochre,0,0,-.46);
  for(const x of [-.75,.75])light(b,x,4.055,0,.52,.025,.28,0xffdda6);
}

function door(b,side){
  const x=side*2.24;
  box(b,x,.48,0,4.42,6.81,.39,iron);
  for(let i=0;i<5;i++){
    box(b,x,-2.10+i*1.30,.229,4.24,1.17,.10,i%2?steel:0x5f7480);
    box(b,x,-2.50+i*1.30,.298,3.93,.052,.048,brushed);
    if(i===1||i===3)cladding(b,1,()=>box(b,side*3.52,-2.10+i*1.30,.292,1.18,.65,.04,iron));
  }
  for(let i=0;i<3;i++){
    const sx=side*(.37+i*.47);
    b.link([sx,-.40,.322],[sx+side*.48,.08,.322],.149,ochre,.042);
    b.link([sx+side*.48,.08,.322],[sx,.56,.322],.149,ochre,.042);
  }
  box(b,side*.10,.46,.28,.14,6.13,.16,shadow);
  light(b,side*.12,2.05,.373,.046,.90,.025,amber);
}

function pedestal(b){
  for(const side of [-1,1]){
    box(b,side*1.247,0,0,.081,1.55,.13,iron);
    b.link([side*.92,-.72,-.06],[side*.69,-1.40,-.34],.114,brushed,.145);
    b.link([side*.62,-1.37,-.42],[side*.94,-1.37,-.02],.13,iron,.12);
    for(const y of [-.66,.67])box(b,side*1.25,y,.074,.10,.18,.035,ochre);
  }
  box(b,0,0,-.036,2.51,1.50,.14,shadow);
  box(b,0,.754,.025,2.53,.073,.14,steel);
  box(b,0,-.748,.026,2.53,.09,.16,steel);
  light(b,0,-.757,.113,.44,.017,.015,lamp);
}

function steelMesh(parent,name,material,build,fixtures=false){
  const batch=new Batch(fixtures?'structure':'interior');batch.fittings=null;build(batch);
  const mesh=batch.mesh(parent);
  if(batch.cladding){
    const slots=new Uint8Array(batch.glow.length);
    for(const [first,end,finish] of batch.cladding)slots.fill(finish,first,end);
    mesh.geometry.setAttribute('finish',new T.BufferAttribute(slots,1));
  }
  const sampler=fixtures?'equipment':'paint';
  material.uniforms[sampler].value??=mesh.material.uniforms.paint.value;
  mesh.material=material;mesh.castShadow=mesh.receiveShadow=false;mesh.name=name;
  return mesh;
}

export function displayFrame(id,material,outfit=null,inspect=null){
  const rig=makeRig(id,false,outfit);
  rig.body.rotation.y=-.065;rig.head.rotation.y=.10;
  for(const [i,arm] of rig.arms.entries()){
    arm.rotation.x=.09;arm.rotation.z=i?.055:-.055;
  }
  rig.root.updateMatrixWorld(true);
  const panels=rig.airframe?.hold();
  const inspection=inspect?.(rig);
  const rows=[],attachments=[];
  rig.root.traverse(mesh=>{if(mesh.isMesh)(mesh.userData.hardpoint?attachments:rows).push({mesh});});
  const geometry=packField(rows,{position:3,normal:3,tint:3,glow:1,uv:2,edgeDistance:3});
  geometry.setAttribute('finish',new T.BufferAttribute(new Uint8Array(geometry.attributes.position.count).fill(3),1));
  for(const {mesh} of rows)mesh.geometry.dispose();
  const mesh=new T.Mesh(geometry,material);
  mesh.name='berthed-'+id;
  const root=new T.Group();root.add(mesh);
  if(panels)root.add(panels);
  for(const {mesh:part} of attachments){part.matrixWorld.decompose(part.position,part.quaternion,part.scale);root.add(part);}
  root.name='mission-bay-docked-frame';
  root.position.set(dockX,dockY,dockZ);
  // Model forward is -Z. Present the chest and the weapon shoulders to the bridge.
  root.rotation.y=pi+dockTurn;
  const display={root,mesh,inspection,airframe:rig.airframe};
  if(id==='luna')mountArmor(display,id,true);
  return display;
}

export class MissionBay{
  constructor(){
    this.scene=new T.Scene();this.scene.name='mission-bay';this.scene.background=new T.Color(0x647e89);
    this.camera=new T.PerspectiveCamera(64,1,.08,55);
    this.anchor=new T.Group();this.anchor.name='mission-bay-bridge';this.scene.add(this.anchor);
    this.material=workshopSteel();
    steelMesh(this.anchor,'mission-bay-structure',this.material,b=>{shell(b);serviceDeck(b);},true);
    this.hoist=steelMesh(this.anchor,'mission-bay-service-hoist',this.material,hoist);
    this.hoist.position.set(dockX,0,dockZ);this.hoist.rotation.y=dockTurn;
    // The machine wears the armour it wears in the hangar. Its maps were read there, so this answers at once.
    this.stageFrom={value:new T.Matrix4()};
    this.dressed=loadRavenHangarFinish().then(asset=>{
      if(!asset||this.closed)return;
      const still={neck:{value:new T.Vector3()},yaw:{value:0},swapPoint:{value:new T.Vector3(0,-99,0)},swapPulse:{value:0}};
      this.finish=new RavenHangarFinish(asset,{uniforms:still},this.stageFrom);this.frameId=null;
    }).catch(()=>{});
    this.doors=[-1,1].map(side=>{
      const m=steelMesh(this.anchor,'mission-bay-door-'+(side<0?'left':'right'),this.material,b=>door(b,side));
      m.position.set(1.6,0,-13.6);return m;
    });

    const windowMaterial=new T.MeshBasicMaterial({color:0xabc1c8,toneMapped:false});
    this.outlook=new T.Mesh(new T.PlaneGeometry(23,10),windowMaterial);
    this.outlook.name='mission-bay-harbour';this.outlook.position.set(1.6,1.15,-18);this.anchor.add(this.outlook);
    this.exteriorReady=new Promise(resolve=>{
      this.exterior=new T.TextureLoader().load(new URL('../../assets/art/quay-horizon.webp',import.meta.url).href,texture=>{
        if(!this.closed){
          texture.colorSpace=T.SRGBColorSpace;windowMaterial.color.setHex(0xccd8da);
          windowMaterial.map=texture;windowMaterial.needsUpdate=true;
        }
        resolve();
      },undefined,resolve);
    });

    const stand=this.stand=new T.Group();stand.position.set(-.64,.045,-2.84);stand.rotation.y=.16;
    this.anchor.add(stand);steelMesh(stand,'mission-bay-lectern',this.material,pedestal);
    this.dispatch=new MissionBoard();this.board=this.dispatch.mesh;this.board.position.z=.097;stand.add(this.board);
    this.panelTargets=[boardSurface(this.dispatch)];this.pointers=new HangarPointers(this.scene);
    const hemi=new T.HemisphereLight(0xe1f5ff,0x68625e,1.9);
    const key=new T.DirectionalLight(0xe8fcff,2.5),work=new T.DirectionalLight(0xffbe85,1.6);
    key.position.set(-2,4.6,-2);work.position.set(7.2,2.1,-3.9);
    for(const light of [key,work]){light.target.position.set(dockX,.18,dockZ);this.anchor.add(light,light.target);}
    this.scene.add(hemi);
    this.center=new T.Vector3();this.heading=new T.Vector3();this.point=new T.Vector3();
    this.recenter=()=>{this.placed=false;};
    this.elapsed=0;this.closed=false;this.placed=false;
  }
  align(xr){
    const reference=xr.getReferenceSpace();
    const hand=handTracking(xr);
    if(hand!==this.hand){this.hand=hand;this.placed=false;}
    if(reference!==this.reference){
      this.reference?.removeEventListener?.('reset',this.recenter);
      this.reference=reference;reference?.addEventListener?.('reset',this.recenter);
      this.placed=false;
    }
    if(this.placed&&this.frontEpoch===frontEpoch())return;
    const eyes=xr.getCamera().cameras;
    if(!eyes.length)return;
    // Place the whole lectern inside the overlap of the two forward eye frusta, once at docking.
    const tangent=Math.min(...eyes.map(eye=>{
      const p=eye.projectionMatrix.elements;
      return (1-Math.abs(p[8]))/Math.max(.01,p[0]);
    }));
    this.frustumTangent=tangent;
    this.stand.scale.setScalar(hand ? .31 : 1);
    this.stand.rotation.y=hand?0:.16;
    this.stand.position.set(hand?0:-.64,hand?-.12:.045,hand?-.60:-Math.max(2.84,.34+1.93/(.91*Math.max(.40,tangent))));
    // The room faces the aligned XR front. A turned head is swung back about the
    // neck pivot, so the lectern sits where a front-facing pilot would see it.
    const yaw=frontYaw(xr),head=this.headRotation??=new T.Quaternion();
    seatEye(headPose(eyes,this.center,head),head,yaw,this.anchor.position);
    this.anchor.rotation.y=yaw;this.frontEpoch=frontEpoch();
    this.anchor.updateMatrixWorld(true);
    this.material.uniforms.roomFromWorld.value.copy(this.anchor.matrixWorld).invert();
    this.panelTargets[0].sync();
    this.placed=true;
  }
  clearFrame(){
    if(!this.display)return;
    releaseArmor(this.display);this.display.root.removeFromParent();this.display.root.traverse(o=>o.geometry?.dispose());this.display=null;
  }
  mountFrame(frameId,outfit){
    const id=Object.hasOwn(frames,frameId)?frameId:'commander';
    if(id!==this.frameId||outfit!==this.outfit){
      this.outfit=outfit;
      this.clearFrame();this.frameId=id;
      const finish=id==='commander'&&outfit?this.finish:null;
      this.display=displayFrame(id,this.material,finish?finish.palette(outfit):outfit);
      try{finish?.mount(this.display,outfit);}
      catch(error){
        // Better the plain paint than no report.
        console.warn('Result bay armour',error);this.finish=null;
        this.clearFrame();this.display=displayFrame(id,this.material,outfit);
      }
      this.anchor.add(this.display.root);
    }
  }
  async warm(renderer,frameId,outfit){
    await this.dressed;if(this.closed)return;
    this.mountFrame(frameId,outfit);
    // Compile the small button program and allocate its backing buffers under
    // the cover. The real report replaces this card on the next room entry.
    this.dispatch.update({screen:'result',buttons:[{action:'confirm',label:''},{action:'back',label:''}],
      interactionDevice:'xr',interactionTime:0,interactionReduced:true});
    await this.exteriorReady;
    if(!this.closed&&renderer.xr.isPresenting)await warmStereoScene(renderer,this.scene,this.camera,null,{paced:true});
    this.placed=false;this.screen=null;
  }
  draw(renderer,p,dt,reduced){
    this.align(renderer.xr);
    if(p.settlement&&this.placed){
      this.stand.position.x=0;this.stand.rotation.y=0;
      const depth=1.21/(.76*Math.max(.40,this.frustumTangent));
      const scale=this.hand?.60/depth:1;
      this.stand.scale.setScalar(scale);
      this.stand.position.y=this.hand?-.12:.045;
      this.stand.position.z=(.097-depth)*scale;
      this.panelTargets[0].sync();
    }else if(p.screen==='result'&&Number.isFinite(p.ravenProgress)){
      this.stand.position.x=0;this.stand.rotation.y=0;
      this.panelTargets[0].sync();
    }
    this.material.uniforms.lectern.value.copy(this.stand.position).z+=.097*this.stand.scale.z;
    // Heights on the armour count from the cradle.
    this.stageFrom.value.makeTranslation(-dockX,-dockY,-dockZ).multiply(this.material.uniforms.roomFromWorld.value);
    this.mountFrame(p.frameId,p.outfit);
    if(p.screen!==this.screen){
      this.screen=p.screen;
      if(p.screen==='result')this.arrived=0;
    }
    this.elapsed=Math.min(.12,Math.max(0,dt||0));this.arrived=Math.min(1,(this.arrived??1)+this.elapsed/.92);
    const progress=p.screen==='launch'?T.MathUtils.clamp(p.departure||0,0,1):0;
    const release=reduced?Number(progress>.46):progress*progress*(3-2*progress);
    const settling=reduced?0:Math.pow(1-this.arrived,2);
    this.display.root.position.y=dockY+.09*settling;
    this.hoist.position.y=.30*settling+release*.90;
    this.hoist.position.z=dockZ-release*.40;
    for(let i=0;i<2;i++)this.doors[i].position.x=1.6+(i?1:-1)*release*3.86;
    this.material.uniforms.release.value=release;
    const {left,right}=this.pointers.hands;
    this.dispatch.update(p,left.hover,right.hover);
    this.pointers.update(renderer.xr,null,this.panelTargets,p.screen);
    this.dispatch.update(p,left.hover,right.hover);
    // XR-TRANSITION: a settlement count-up tick uploads only its changed rectangles.
    this.dispatch.flush(renderer);
    if(renderer.xr.isPresenting)prepareCanvas(renderer,this.dispatch.texture);
    renderStereoScene(renderer,this.scene,this.camera);
  }
  dispose(){
    this.closed=true;this.reference?.removeEventListener?.('reset',this.recenter);
    this.clearFrame();this.finish?.dispose();this.pointers.dispose();this.dispatch.dispose();this.board.removeFromParent();
    this.exterior.dispose();this.outlook.material.dispose();
    this.anchor.traverse(m=>{if(m.isMesh)m.geometry.dispose();});
    this.material.dispose();this.scene.clear();
  }
}
