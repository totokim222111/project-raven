// Mass-produced field units. All coordinates are joint-local except for
// hull plating, authored in the same deck frame as the common nozzle rig.
import * as T from 'three';
import {node,addBatch} from './geometry.mjs';
import {skin} from './raven-frame.mjs';
import {driveJoints} from './kinematics.mjs';

const rubber=0x11171e,carbon=0x232c34,iron=0x3b474e,alloy=0x687379,nickel=0x96a2a2;
const brassy=0xb79364,amber=0xeb9538,vermilion=0xc1583b,slate=0x474f56;
const box=(b,x,y,z,w,h,d,c,rx=0,ry=0,rz=0,glow=0)=>b.part('box',x,y,z,w,h,d,c,rx,ry,rz,glow);
const fluted=(b,x,y,z,w,h,d,c,rx=0,ry=0,rz=0)=>b.part('plate',x,y,z,w,h,d,c,rx,ry,rz);
const drum=(b,x,y,z,d,l,c,axis='x',glow=0)=>b.part('hex',x,y,z,d,l,d,c,axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0,glow);
const fins=(b,x,y,z,w,count,c=iron)=>{
  box(b,x,y,z,w,.093*count,.098,rubber);
  for(let i=0;i<count;i++)box(b,x,y+(i-(count-1)*.5)*.088,z-.053,w*.94,.048,.073,c,.37);
};
function swivel(b,x,y,z,size,s){
  drum(b,x,y,z,size,size*.96,carbon);
  drum(b,x+s*size*.41,y,z,size*.83,size*.214,alloy);
  drum(b,x+s*size*.502,y,z,size*.572,size*.116,rubber);
  drum(b,x+s*size*.581,y,z,size*.247,size*.087,nickel);
}
function stripe(b,x,y,z,n,s=1){
  for(let i=0;i<n;i++)box(b,x+(i-(n-1)*.5)*.085,y,z,.041,.106,.025,brassy,0,0,s*.44);
}
function optic(b,lens,paint,wide=false){
  const w=wide?1.19:.847;
  drum(b,0,-.187,.073,.663,.29,carbon,'y');
  skin(b,0,carbon,[[-.16,w*.69,.801,-.026],[0,w,.955,-.021],[.184,w,1.026,-.021],[.338,w*.76,.798,.041]]);
  skin(b,0,paint,[[.107,w+.082,1.04,-.085],[.261,w*.97,1.104,-.115],[.389,w*.647,.69,.031]]);
  box(b,0,.013,-.527,w*.821,.19,.186,rubber);
  box(b,.029,.027,-.633,w*.622,.049,.028,lens,0,0,0,.69);
  drum(b,-.141,.012,-.651,.224,.127,iron,'z');
  drum(b,-.141,.012,-.721,.141,.033,lens,'z',.93);
  drum(b,-.141,.012,-.743,.068,.018,0xffedc7,'z',1);
  for(const x of [.077,.212,.347]){
    box(b,x,.018,-.657,.089,.038,.021,0xffc492,0,0,0,.9);
    box(b,x,-.037,-.621,.124,.016,.074,0x8f471d,.39,0,0,.19);
  }
  for(const s of [-1,1]){
    box(b,s*w*.488,.053,.04,.133,.361,.672,alloy,-.212,0,-s*.113);
    box(b,s*w*.491,.138,-.303,.144,.12,.337,paint,-.105);
    const high=s>0?.695:.391;
    b.link([s*w*.399,.161,.25],[s*w*.539,high,.468],.054,iron);
    box(b,s*w*.539,high,.468,.052,.104,.055,nickel,-.31);
  }
}
function lowerRig(rig,heavy,tint,trim){
  const {root,bindY:y}=rig;
  for(const s of [-1,1]){
    const hip=node(root,s*(heavy?.695:.504),y,.053);
    const shin=node(hip,.088*s,heavy?-.783:-.708,heavy?-.089:.096);
    const ankle=node(shin,.103*s,heavy?-.755:-.691,heavy?.124:-.077);
    hip.name='drive-hip-'+s;shin.name='drive-knee-'+s;ankle.name='drive-sole-'+s;
    rig.legs.push({hip,shin,ankle,side:s,base:hip.position.clone(),calf:shin.position.clone(),
      heel:ankle.position.clone(),bindY:y});
    const factor=heavy?1.266:1,h=shin.position.y,h2=ankle.position.y;
    addBatch(hip,b=>{
      swivel(b,0,0,0,.447*factor,s);
      b.link([0,0,0],shin.position.toArray(),.301*factor,carbon,.382*factor);
      skin(b,.098*s,tint,[[h+.074,.279*factor,.402,shin.position.z],[h+.255,.483*factor,.542,.012],[h+.473,.518*factor,.476,.023],[h+.629,.343*factor,.321,.037]],-.092*s);
      b.link([.278*s,-.041,.064],[.342*s,h,.151],.081,nickel);
      b.link([.278*s,-.041,.064],[.308*s,h*.604,.103],.153,iron);
    });
    addBatch(shin,b=>{
      swivel(b,0,0,0,.332*factor,s);
      b.link([0,0,0],ankle.position.toArray(),.33,iron,.32*factor);
      const f=.098*s;
      skin(b,f,carbon,[[h2-.055,.477*factor,.431,ankle.position.z],[h2+.161,.533*factor,.687,.047],
        [-.283,.444*factor,.566,.086],[-.018,.344*factor,.446,.029]]);
      skin(b,f,trim,[[h2+.013,.353*factor,.313,-.174],[h2+.242,.486*factor,.323,-.216],
        [-.051,.432*factor,.376,-.228],[.134,.31*factor,.205,-.116]],s*.165);
      box(b,f,-.073,-.42,.331*factor,.056,.058,amber,.11);
      box(b,f,-.144,-.423,.327*factor,.032,.042,rubber);
      if(heavy){
        fluted(b,s*.392,-.277,.075,.212,.739,.671,tint,-.22,.106,.03*s);
        box(b,s*.445,-.22,-.252,.129,.268,.128,alloy,-.22);
      }
    });
    addBatch(ankle,b=>{
      const height=rig.footHeight,w=(heavy?.885:.693),d=heavy?1.414:1.128;
      skin(b,0,rubber,[[-height,w*.941,d,.042],[-height+.11,w,d*1.04,.018],[-height+.183,w*.96,d*.91,.022]]);
      skin(b,0,tint,[[-height+.127,w*.956,d*.976,.03],[-.106,w,d*.786,.011],
        [.051,w*.566,d*.457,.041]]);
      for(const k of [-1,1])box(b,k*.233*w,-height+.151,-.432*d,.381*w,.163,d*.277,iron,-.283);
      drum(b,.053*s,-.028,.011,.214,w*.923,alloy);
    });
  }
}

function plating(rig,heavy,tone,trim,lens,squad){
  const a=heavy?1.245:1;
  addBatch(rig.body,b=>{
    // Collar, recessed waist and shoulders bolt to a separate load-bearing truss.
    const y=rig.bindY;
    drum(b,0,y,.036,.994,.547,rubber,'y');
    drum(b,0,y+.063,.036,1.176,.156,alloy,'y');
    skin(b,0,carbon,[[y-.127,.837*a,.92,.11],[y+.346,1.326*a,1.36,.082],
      [y+.797,1.508*a,1.525,.046],[y+1.189,1.237*a,1.343,.139],[y+1.311,.898*a,.963,.086]]);
    skin(b,0,iron,[[y+.227,.544*a,.488,-.44],[y+.411,.724*a,.594,-.593],
      [y+.914,.64*a,.487,-.65],[y+1.091,.512*a,.426,-.487]]);
    fins(b,.008,y+.586,-.881,.447*a,4,slate);
    box(b,0,y+.862,-.913,.337,.064,.05,lens,0,0,0,.8);
    for(const s of [-1,1]){
      const x=s*.693*a;
      skin(b,x,tone,[[y+.206,.301*a,.584,-.292],[y+.521,.742*a,.946,-.326,.036*s],
        [y+.986,.835*a,1.289,-.255],[y+1.295,.671*a,1.004,-.16],[y+1.328,.475*a,.72,-.157]],-.146*s);
      skin(b,x,trim,[[y+.646,.373*a,.352,-.744],[y+.941,.731*a,.488,-.682],[y+1.063,.619*a,.337,-.635]],-.183*s);
      box(b,x,y+.683,-.948,.431*a,.063,.11,iron,-.111,0,-s*.106);
      if(s===1)stripe(b,x,y+.84,-.941,4,s);
      else box(b,x,y+.842,-.943,.336,.073,.064,nickel,0,0,.12);
      // An offset shoulder mantle shelters the articulated carrier. It
      // stays within the swivel envelope when the arm rises to aim.
      const sx=s*(heavy?1.355:1.063);
      skin(b,sx+s*.095,slate,[[y+.925,.53*a,1.06,-.17],[y+1.26,.77*a,1.27,-.15],
        [y+1.52,.52*a,.89,.04],[y+1.58,.245*a,.62,.135]],-.21*s);
      fluted(b,sx+s*.192,y+1.365,-.55,.38,.101,.53,tone,-.54,0,-s*.26);
      b.link([sx*.55,y+1.2,.66],[sx*.95,y+1.46,.34],.074,nickel);
      b.link([sx*.46,y+1.13,.67],[sx*.91,y+1.39,.36],.052,rubber);
      if(s===-1){
        b.link([sx,y+1.415,.31],[sx-.105,y+2.046,.63],.027,carbon);
        box(b,sx-.101,y+2.027,.62,.036,.067,.045,amber,0,0,0,.51);
      }
      swivel(b,sx,y+.882,.014,.572*a,s);
      fluted(b,sx,y+1.099,.172,.752*a,.408,1.236,trim,-.246,0,-.148*s);
      box(b,sx,y+1.318,-.07,.236,.055,.444,iron,-.247);
      // Angled exhaust fairings match the common flight ports.
      const back=s*(heavy?.64:1.03),z=heavy?1.625:1.004;
      fluted(b,back,heavy?2.59:2.373,z-.225,.676,.949,.985,iron,-.196);
      box(b,back,heavy?2.89:2.647,z-.126,.733,.274,1.058,tone,-.106);
      if(squad)box(b,sx,y+1.304,-.227,.535,.051,.121,brassy,-.268);
    }
  });
  rig.head=node(rig.body,0,rig.bindY+1.365,-.27);
  rig.head.name='tracking-array';
  addBatch(rig.head,b=>optic(b,lens,tone,heavy));
}
function carriers(rig,heavy,tone,trim,lens){
  // Socket transforms stay constant across all field variants.
  const arm=node(rig.body,heavy?1.42:1.216,rig.bindY+.703,-.249);
  arm.name=heavy?'paired-cannons':'medium-cannon-cradle';
  const slide=node(arm,.132,-.166,-.24);
  addBatch(arm,b=>{
    swivel(b,.168,.016,.151,heavy?.872:.652,1);
    b.link([.074,.068,.121],[.19,-.274,-.397],.36,carbon,.451);
  });
  addBatch(slide,b=>{
    const w=heavy?.968:.714;
    skin(b,.063,carbon,[[-.408,w*.688,1.14,.057],[-.11,w,1.572,-.143],[.214,w,1.743,-.158],[.383,w*.91,1.456,-.063]]);
    fluted(b,.063,.288,-.247,w+.071,.371,1.741,tone,-.087);
    fluted(b,w*.512+.07,.057,-.206,.227,.517,1.167,trim,-.059);
    fins(b,w*.367+.016,.193,-.968,.261,3);
    if(heavy){
      for(const x of [-.182,.286]){
        drum(b,x,-.066,-1.031,.398,1.723,iron,'z');
        drum(b,x,-.066,-1.735,.429,.423,alloy,'z');
        drum(b,x,-.066,-1.981,.314,.102,rubber,'z');
        drum(b,x,-.066,-2.046,.167,.076,lens,'z',.659);
      }
    }else{
      box(b,.018,.054,-1.19,.346,.399,1.515,carbon);
      for(const s of [-1,1])box(b,.018+s*.193,.056,-1.229,.093,.293,1.337,s<0?iron:alloy);
      box(b,.018,.054,-1.981,.208,.136,.083,lens,0,0,0,.64);
    }
  });
  const counter=node(rig.body,heavy?-1.4:-1.185,rig.bindY+.708,-.421);
  counter.name=heavy?'composite-shield':'stabilizer';
  addBatch(counter,b=>{
    swivel(b,-.162,.022,.143,.621,-1);
    if(heavy){
      const rows=[[-1.744,.802,.347,-.377],[-1.282,1.032,.547,-.367],[.101,1.412,.608,-.62],
        [1.076,1.288,.472,-.542],[1.503,.864,.434,-.491]];
      skin(b,-.281,iron,rows,.098);
      for(const s of [-1,1]){
        const x=-.288+s*.314;
        const shell=rows.map(([y,w,d,z])=>[y,.503*w,.68*d,z-.292]);
        skin(b,x,tone,shell,.174);
        fluted(b,x,.783,-.91,.633,.822,.318,trim,.176,0,-s*.153);
        box(b,x,.705,-1.106,.49,.111,.1,vermilion,.212);
        box(b,x,.454,-1.057,.532,.055,.081,nickel,.212);
        for(let i=0;i<4;i++)box(b,x,-.169-.291*i,-.982+.063*i,.494,.065,.092,carbon,-.175);
      }
      box(b,-.265,.176,-1.169,.167,.485,.127,rubber);
      box(b,-.266,.156,-1.238,.071,.358,.03,lens,0,0,0,1);
    }else{
      skin(b,-.187,tone,[[-.921,.454,.591,-.11],[-.614,.613,.893,-.16],
        [.165,.817,1.131,-.108],[.464,.664,.843,-.07]],.221);
      fluted(b,-.211,.081,-.575,.64,.715,.332,trim,.14);
      fins(b,-.224,.065,-.768,.416,3);
      b.link([-.071,-.114,.151],[-.248,-.929,-.11],.197,alloy);
      drum(b,-.221,-.877,-.197,.291,.434,carbon);
    }
  });
  rig.carrier=arm;rig.slide=slide;rig.counter=counter;rig.dropParts=[arm,counter];
  if(heavy){rig.shield=counter;rig.guns=arm;}
}
export function patrolFrame(heavy=false,captain=false){
  const root=new T.Group();
  const tone=heavy?(captain?0x69413b:0x505f66):0x535e61;
  const trim=heavy?(captain?0xad6445:0x909995):0x955443,lens=captain?0xffc453:0xff6632;
  const rig={root,body:node(root),bindY:heavy?1.912:1.734,footHeight:heavy?.368:.317,
    legKind:heavy?'heavy':'reverse',rotors:[],walkers:[],arms:[],legs:[],nozzles:[],patrol:heavy?'bulwark':'spam'};
  root.name=heavy?'bulwark-heavy':'industrial-walker';rig.body.name='heavy-hull';
  plating(rig,heavy,tone,trim,lens,captain);
  carriers(rig,heavy,tone,trim,lens);
  lowerRig(rig,heavy,tone,trim);
  return rig;
}

// A recessed compressor in each gimbal leaves the intake and exhaust clear.
export function scoutFrame(){
  const root=new T.Group(),body=node(root),rotors=[],nacelles=[];
  const tone=0x6f797c,trim=0xac623d,dark=0x30373f;
  root.name='ducted-scout';body.name='scout-strut';
  addBatch(body,b=>{
    skin(b,0,carbon,[[.889,.816,1.216,-.075],[1.155,1.131,2.164,.117],
      [1.641,1.528,2.386,.092],[1.833,.947,1.375,.143]]);
    skin(b,0,tone,[[1.512,1.563,2.337,-.072],[1.771,1.319,2.033,.004],[1.954,.756,1.509,.203]]);
    fluted(b,0,1.715,-.987,.697,.176,.712,trim,.246);
    fins(b,0,1.56,1.175,.685,4);
    for(const s of [-1,1]){
      const x=s*.664;
      skin(b,x,dark,[[1.061,.271,1.13,.12],[1.257,.584,2.026,.025],[1.517,.506,1.82,-.046]],-.13*s);
      skin(b,x,slate,[[1.55,.315,.59,.67],[1.795,.17,.561,.91],[2.045,.11,.213,1.14]],s*.27);
      b.link([x,1.76,.68],[x+s*.092,1.957,1.152],.042,trim);
      box(b,x,1.394,-.556,.534,.387,1.16,tone,.031,0,-s*.213);
      box(b,x,1.564,.492,.475,.335,.841,iron,-.074,0,-s*.199);
      box(b,x,1.649,-.456,.142,.077,.907,trim);
      box(b,x,1.511,-1.119,.393,.127,.07,rubber);
      box(b,x,1.505,-1.172,.24,.041,.037,amber,0,0,0,.6);
      box(b,.98*s,1.682,.077,.814,.247,.588,alloy,0,0,.173*s);
      drum(b,.962*s,1.741,.08,.326,.625,carbon);
      b.link([x*.41,1.821,.521],[x*.546,2.158,.859],.047,nickel);
    }
  });
  const head=node(body,0,1.129,-.731);head.name='survey-optics';
  addBatch(head,b=>{
    fluted(b,0,0,0,.737,.523,.636,iron);
    drum(b,0,-.023,-.22,.544,.364,rubber,'z');
    drum(b,0,-.023,-.408,.396,.083,alloy,'z');
    drum(b,0,-.023,-.461,.331,.056,carbon,'z');
    drum(b,0,-.023,-.501,.185,.053,0xff7136,'z',1);
    for(const s of [-1,1])drum(b,s*.349,.019,0,.324,.128,trim);
  });
  for(const s of [-1,1]){
    const pod=node(body,s*1.63,1.76,.08),rotor=node(pod);
    pod.name='lift-unit-'+s;rotor.name='compressor-'+s;
    rotors.push(rotor);nacelles.push(pod);
    addBatch(pod,b=>{
      for(let k=0;k<10;k++){
        const a=k*Math.PI/5,x=Math.sin(a),z=Math.cos(a);
        box(b,x*.677,-.026,z*.677,.463,.347,.195,k===2||k===7?trim:k%5===0?tone:iron,0,a);
        box(b,x*.671,.141,z*.671,.448,.086,.152,k%5===0?brassy:alloy,0,a);
        box(b,x*.675,-.198,z*.675,.439,.078,.14,carbon,0,a);
      }
      for(let j=0;j<3;j++){
        const a=j*2*Math.PI/3;
        box(b,Math.sin(a)*.353,.116,Math.cos(a)*.353,.056,.065,.552,carbon,0,a);
      }
    });
    addBatch(rotor,b=>{
      drum(b,0,0,0,.363,.303,iron,'y');
      for(let k=0;k<4;k++){
        const a=k*Math.PI*.5;
        box(b,Math.sin(a)*.332,-.034,Math.cos(a)*.332,.142,.041,.448,slate,0,a,s*.311);
      }
    });
  }
  return {root,body,rotors,head,nacelles,walkers:[],dropParts:nacelles,arms:[],legs:[],nozzles:[],patrol:'drone'};
}

const clamp=T.MathUtils.clamp;
export function posePatrol(rig,body,time,dt,params){
  const {fly,walk}=params,{patrol,head}=rig;
  const point=body.aim?.point,damp=1-Math.exp(-14*dt);
  const kick=rig.patrolKick??0;rig.patrolKick=kick*Math.exp(-17*dt);
  const y=patrol==='drone'?1.129:rig.bindY+.703;
  const pitch=Number.isFinite(point?.y)?clamp(Math.atan2(point.y-body.y-y,Math.hypot(point.x-body.x,point.z-body.z)),-.34,.51):0;
  const scan=Math.sin(time*1.7+(body.seed||0));
  const aim=point||body.pattern||rig.aimPulse>0;
  if(patrol==='drone'){
    const climb=clamp((body.vy??0)*.008,-.158,.177);
    rig.body.rotation.x-=walk*.174;
    rig.body.rotation.z+=rig.bank*.511;
    for(let i=0;i<2;i++){
      const s=i?1:-1,n=rig.nacelles[i];
      n.rotation.x+=(-walk*.343+climb+s*rig.bank*.296-n.rotation.x)*damp;
      n.rotation.z=(-rig.bank*.611+s*.058);
      rig.rotors[i].rotation.y=(rig.rotors[i].rotation.y+s*(34+walk*16+climb*23)*dt)%(2*Math.PI);
    }
    head.rotation.y+=((aim?0:.44*scan)-head.rotation.y)*damp;
    head.rotation.x+=((aim?pitch:-.121+.066*scan)-rig.body.rotation.x-head.rotation.x)*damp;
    head.position.z=-.731+.084*kick;
    return;
  }
  driveJoints(rig,body,time,dt,params);
  const heavy=patrol==='bulwark',guard=(body.guarded||body.shielded||aim)?1:0;
  const bob=fly?0:rig.motor.pace*Math.sin(rig.motor.phase)*.169;
  rig.carrier.rotation.x+=((aim?pitch:-.123+bob)-rig.body.rotation.x+.165*kick-rig.carrier.rotation.x)*damp;
  rig.slide.position.z=-.24+(heavy?.332:.235)*kick;
  rig.counter.rotation.x+=((heavy?.127*guard:-.261-bob)-rig.counter.rotation.x)*damp;
  rig.counter.rotation.y+=((heavy?.16+.307*guard:.074)-rig.counter.rotation.y)*damp;
  rig.counter.rotation.z=heavy?-.09+.12*guard:.063;
  head.rotation.x+=pitch*.583;
  head.rotation.y+=aim?0:.122*scan*dt;
}
