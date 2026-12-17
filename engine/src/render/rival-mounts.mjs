// Paired actuators sit behind the four shared equipment mounts. Give each
// pilot a recognizable profile at long range, while keeping the hands free.
import * as T from 'three';
import {node,addBatch} from './geometry.mjs';
const iron=0x36404a,seal=0x131820,steel=0x838d99,brass=0xb59255;
const flat=(b,x,y,z,w,h,d,t,rz=0,glow=0)=>b.part('box',x,y,z,w,h,d,t,0,0,rz,glow);
function rail(b,s,x,y,toX,toY,depth,color,width=.11){
  b.link([s*x,y,depth],[s*toX,toY,depth],width,color,width*.78);
}
// All cheek guards, radiator housings, gaskets and moving platens use the
// field skeleton. The selection of joint is explicit even for the lowest LOD.
const basalt=0x192533,chrome=0x889dac,ebony=0x0e141c,sealant=0x273442;
const blueSteel=0x2a405c,oldGold=0xb48c57;
const near=b=>!b.detail||b.detail==='hangar';
const mobile=b=>b.detail==='patrol';
const slab=(b,x,y,z,w,h,d,c,rz=0,rx=0,ry=0)=>b.part('plate',x,y,z,w,h,d,c,rx,ry,rz);
const bar=(b,x,y,z,w,h,d,c,rz=0,lit=0)=>b.part('box',x,y,z,w,h,d,c,0,0,rz,lit);
const drum=(b,x,y,z,size,thick,c,em=0)=>b.part('round',x,y,z,size,thick,size,c,Math.PI*.5,0,0,em);

// Warped, clipped plate with a raised ridge, chamfer, inset underside and
// closed ends. The sweep curves back in Z as it leaves the hinge.
function scute(b,s,points,z,depth,skew,coat,lining=sealant){
  const count=points.length,mid=points.reduce((r,[x,y])=>[r[0]+x/count,r[1]+y/count],[0,0]);
  const loop=(k,h)=>points.map(([x,y])=>{
    const a=mid[0]+(x-mid[0])*k;
    return new T.Vector3(a*s,mid[1]+(y-mid[1])*k,z+skew*(a-mid[0])+depth*h);
  });
  const back=loop(.94,.5),edge=loop(1,-.18),front=loop(.84,-.48);
  const origin=new T.Vector3(s*mid[0],mid[1],z),ridge=origin.clone();
  ridge.z-=depth*.62;
  const normal=new T.Vector3(),tangent=new T.Vector3(),pt=new T.Vector3(),ink=new T.Color();
  function tri(a,d,c,col){
    normal.subVectors(d,a).cross(tangent.subVectors(c,a)).normalize();
    if(normal.dot(pt.subVectors(a,origin))<0){normal.negate();[d,c]=[c,d];}
    ink.setHex(col);
    for(const p of [a,d,c])b.vertex(p.x,p.y,p.z,normal.x,normal.y,normal.z,ink,0);
  }
  for(let i=0;i<count;i++){
    const j=(i+1)%count;
    tri(front[i],front[j],ridge,coat);
    if(i>0&&j>0)tri(back[0],back[i],back[j],lining);
    for(const [a,d,col] of [[back,edge,lining],[edge,front,coat]]){
      tri(a[i],d[i],a[j],col);tri(d[i],d[j],a[j],col);
    }
  }
}

function astraRadiator(b,f,s){
  const a=f.armorColor,c=f.sensor,t=f.trim,early=f.model.endsWith('62');
  const hi=near(b),far=mobile(b);
  // Inboard yoke and a split, backwards-swept cooling plane.
  b.link([0,0,0],[s*.81,.29,.22],.22,basalt,.27);
  scute(b,s,[[.05,.13],[.33,.44],[1.04,.48],[1.34,.22],[.79,-.41],[.28,-.36]],.18,.46,.22,t);
  const blades=early?3:4;
  for(let i=0;i<blades;i++){
    const y=.11-.24*i,reach=(early?2.32:2.61)-i*.24,dy=(early?1.64:2.03)-i*.91;
    const pts=[[.43,y],[.78,y+.32],[reach-.33,y+dy+.13],[reach,y+dy+.024],[reach-.21,y+dy-.22],[.91,y-.24]];
    const z=.31+i*.22;
    scute(b,s,pts,z,.307,.54,i===0?a:i===1?t:early?chrome:a,basalt);
    if(far)continue;
    const dx=reach-.79,angle=-s*Math.atan2(dx,dy-.17);
    const stripe=(q,offset,w,color,glow=0)=>{
      const x=.79+dx*q;
      b.part('box',s*x,y+.14+(dy-.17)*q+offset,z-.179+(x-(.43+.78+reach*3-.54+.91)/6)*.54,
        w,.39,.064,color,-.41,0,angle,glow);
    };
    stripe(.26,0,.109,ebony);stripe(.29,.008,.035,c,.87);
    if(hi){
      b.link([s*.73,y-.028,z+.02],[s*(reach-.26),y+dy-.2,z+.28],.055,chrome,.057);
      for(let j=0;j<4;j++){
        const x=.83+j*.122;
        bar(b,s*x,y-.034+j*.09,z+.162+j*.059,.055,.29,.081,ebony,s*.32);
      }
      stripe(.61,.015,.052,early?oldGold:a);
    }
  }
  if(far)return;
  if(!hi){
    drum(b,s*.678,.037,-.064,.58,.165,sealant);
    drum(b,s*.678,.037,-.155,.19,.04,c,.85);
    return;
  }
  for(const [r,z,col] of [[.73,-.03,basalt],[.59,-.106,chrome],[.495,-.148,ebony],[.295,-.21,t]]){
    drum(b,s*.678,.037,z,r,.14,col);
  }
  drum(b,s*.678,.037,-.293,.171,.029,c,.96);
  for(const side of [-1,1]){
    const z=side<0?-.16:.481;
    for(let i=0;i<14;i++){
      const a=i*Math.PI/7;
      bar(b,s*(.678+Math.sin(a)*.223),.037+Math.cos(a)*.223,z,.065,.125,.044,i%4?sealant:oldGold,-s*(a+.42));
    }
  }
}
// Keep the pilot's silhouette at patrol distance. Each shoulder shell and
// visor follows its own joint even when only its outer bevels survive.
const signatures={
  'rival-gem-neon':{
    brow:[[.105,.24],[.25,.395],[.807,.653],[.677,.446],[.314,.132]],
    shoulder:[[.05,.218],[.44,.515],[1.94,.956],[1.31,.217],[.72,-.064],[.271,-.11]],
    blade:[[.397,.04],[.731,.242],[1.55,.335],[1.213,-.025],[.792,-.2]],
    inlay:[.54,.392,1.43,.692],lean:.46
  },
  'rival-gem-carbon':{
    brow:[[.013,.265],[.189,.42],[.416,.356],[.545,.156],[.26,.124],[.021,.183]],
    shoulder:[[.05,.29],[.32,.574],[.709,.571],[1.736,.024],[1.707,-.311],[.563,-.241]],
    blade:[[.413,-.038],[1.175,-.111],[1.047,-.726],[.763,-.61],[.51,-.34]],
    inlay:[.619,.399,1.392,.023],lean:.172
  },
  'rival-claude-fable':{
    brow:[[.219,.195],[.31,.61],[.407,.751],[.436,.285],[.35,.009]],
    shoulder:[[.115,.266],[.587,.839],[1.082,.714],[1.319,.195],[1.052,-.871],[.428,-.426]],
    blade:[[.755,.324],[1.183,.421],[1.49,.078],[1.36,-.641],[1.018,-.229]],
    inlay:[.516,.621,.977,.518],lean:.05
  },
  'rival-claude-mythos':{
    brow:[[.066,.227],[.23,.52],[.598,.71],[.386,.192],[.157,.11]],
    shoulder:[[.049,.223],[.553,.736],[1.445,1.213],[1.222,.003],[.991,-.353],[.407,-.201]],
    blade:[[.729,-.361],[1.043,.272],[1.584,.689],[1.284,-.429],[1.038,-.592]],
    inlay:[.659,.597,1.166,.882],lean:.242
  },
  'rival-doseon-prime':{
    brow:[[.061,.206],[.178,.677],[.226,.76],[.318,.244],[.177,.035]],
    shoulder:[[.126,.204],[.407,.731],[.536,1.393],[.853,.86],[1.079,-.19],[.573,-.283]],
    blade:[[.579,-.08],[.949,1.061],[1.217,.628],[1.27,-.01],[.902,-.339]],
    inlay:[.56,1.014,.722,.254],lean:.22
  }
};
function mantle(b,s,f,sig){
  const {armorColor:a,trim:t,sensor:c}=f;
  const dark=f.model==='rival-gem-carbon',hi=near(b);
  scute(b,s,sig.shoulder,-.346,.509,sig.lean,a,t);
  scute(b,s,sig.blade,-.087,.347,sig.lean,dark?sealant:t,basalt);
  if(mobile(b))return;
  const [u,v,x,y]=sig.inlay;
  const mid=sig.shoulder.reduce((sum,[d])=>sum+d,0)/sig.shoulder.length;
  const at=(p,h=0,z=0)=>{
    const q=u+p*(x-u);
    return [s*q,v+(y-v)*p+h,-.636+sig.lean*(q-mid)+z];
  };
  b.link(at(0),at(1),.106,ebony,.075);
  b.link(at(.09,0,-.04),at(.7,0,-.04),.032,c,.043,.75);
  if(!hi)return;
  for(let i=0;i<5;i++){
    const p=.052+i*.186;
    b.link(at(p,-.12,.011),at(p+.108,-.12,.011),.032,i===4?oldGold:t,.062);
    b.link(at(p,-.068,-.021),at(p,.072,-.021),.028,chrome,.032);
  }
  for(const end of [0,1]){
    const [x,y,z]=at(end);
    drum(b,x,y,z,.119,.101,basalt);
    drum(b,x,y,z-.047,.069,.044,chrome);
  }
}
function pilotTrim(rig,f){
  const sig=signatures[f.model];
  const a=f.armorColor,t=f.trim,c=f.sensor;
  const astra=f.model.startsWith('rival-gpt-astra'),early=f.model.endsWith('62');
  const heavy=['breaker','bastion','ledger'].includes(f.motif),prism=f.family==='spark';
  if(prism)return;
  function on(name,draw){
    const mesh=addBatch(rig.bones[name],draw,'armor',true);
    if(mesh)mesh.userData.fittingJoint=name;
  }
  on('head',b=>{
    if(sig){
      for(const s of [-1,1])scute(b,s,sig.brow,-.364,.173,.417,f.armorColor,f.trim);
      if(!mobile(b)){
        bar(b,0,.188,-.518,.512,.127,.079,ebony);
        bar(b,0,.208,-.565,.346,.026,.033,c,0,.8);
      }
    }
    if(mobile(b)&&!astra)return;
    if(astra){
      scute(b,1,[[-.39,.32],[-.245,.523],[.14,.553],[.391,.347],[.214,.263],[0,.174],[-.267,.263]],-.434,.22,.01,a);
      bar(b,0,.207,-.473,.557,.144,.137,ebony);
      bar(b,0,.215,-.555,.382,.027,.025,c,0,.54);
    }
    if(!near(b))return;
    for(const s of [-1,1]){
      slab(b,s*.268,.137,-.354,.117,.261,.318,t,s*.237,.13);
      bar(b,s*.212,.19,-.533,.043,.061,.051,c,0,.81);
      if(astra){
        scute(b,s,[[.25,.245],[.486,.53],[.665,.878],[.64,.557],[.402,.111],[.29,.099]],-.052,.125,.21,t);
        b.link([s*.357,.29,-.165],[s*.57,.667,-.033],.034,chrome);
        drum(b,s*.311,.249,-.343,.135,.06,chrome);
      }
    }
    drum(b,0,.195,-.552,.124,.064,basalt);
    drum(b,0,.196,-.595,.072,.026,c,1.15);
  });
  on('core',b=>{
    const hi=near(b);
    if(astra){
      for(const s of [-1,1]){
        scute(b,s,[[.026,.686],[.251,.931],[.77,.928],[.931,.642],[.58,.342],[.231,.151]],-.729,.324,.318,a,t);
        if(!mobile(b)){
          bar(b,s*.477,.663,-.921,.505,.177,.1,basalt,s*.241);
          if(hi){
            for(let j=0;j<3;j++)bar(b,s*(.388+j*.087),.39+j*.022,-.884,.054,.073,.059,sealant,s*.234);
            b.link([s*.292,.833,-.818],[s*.514,.874,-.764],.024,chrome);
          }
          bar(b,s*.466,.688,-.979,.34,.021,.026,c,s*.241,.36);
        }
        if(hi){
          for(let i=0;i<6;i++)bar(b,s*(.274+i*.078),.609+.019*i,-.981,.025,.101,.029,chrome,-s*.307);
          b.link([s*.105,.235,-.793],[s*.55,.411,-.786],.057,t,.104);
        }
      }
      if(!mobile(b))drum(b,0,.435,-.952,.427,.124,basalt);
      if(hi){
        for(const [r,z,k] of [[.36,-1.021,early?oldGold:chrome],[.309,-1.042,ebony],[.18,-1.068,chrome],[.145,-1.083,c]])
          drum(b,0,.435,z,r,.049,k,k===c?.53:0);
        for(let i=0;i<12;i++){
          const angle=i*Math.PI/6;bar(b,.124*Math.sin(angle),.435+.124*Math.cos(angle),-1.078,.022,.067,.034,chrome,-angle-.4);
        }
      }
    }
    if(!hi)return;
    for(const s of [-1,1]){
      for(let i=0;i<3;i++)bar(b,s*.244,.053+i*.087,-.517,.305,.044,.106,sealant,s*.18);
      b.link([s*.209,-.074,-.267],[s*.521,.395,-.422],.078,chrome);
      b.link([s*.31,.091,-.306],[s*.56,.431,-.462],.111,ebony);
    }
  });
  for(const s of [-1,1]){
    const end=s>0?'.R':'.L';
    on('upper'+end,b=>{
      const x=.434*s;
      if(sig)mantle(b,s,f,sig);
      if(astra){
        scute(b,s,[[.016,.15],[.321,.508],[.865,.477],[1.16,.076],[.97,-.237],[.483,-.17]],-.39,.548,.181,a,t);
      }
      if(!near(b))return;
      if(!astra&&!sig){
        const tall=['scope','watch'].includes(f.motif),wing=['sail','fins','racer'].includes(f.motif);
        const h=heavy?.66:tall?.53:.31,w=heavy?1.11:wing?1.23:.867;
        scute(b,s,[[.032,.19],[.249,h],[w-.17,h-.079],[w,wing?.376:-.016],[w-.02,-.318],[.39,-.177]],-.234,.465,.14,heavy?t:a);
        if(heavy)for(let j=0;j<3;j++)slab(b,s*(.719+j*.042),.01-j*.173,-.201,.437,.327,.67,j===1?t:a,s*.066);
        if(tall){
          drum(b,s*.549,.322,-.514,.288,.194,basalt);
          drum(b,s*.549,.322,-.62,.197,.052,chrome);
          drum(b,s*.549,.322,-.65,.119,.036,c,.94);
        }
        if(wing)b.link([s*.541,.18,-.377],[s*(w+.29),.473,-.017],.091,t,.13);
        if(f.motif==='crown')for(let j=0;j<3;j++)slab(b,s*(.51+j*.153),.25+j*.088,-.04,.125,.68+j*.247,.329,j===1?t:a,-s*.27);
      }else if(astra&&!early){
        scute(b,s,[[.005,.285],[.289,.726],[1.123,.839],[1.45,.736],[1.073,.438],[.295,.293]],-.249,.479,.33,t);
        b.link([s*.19,.412,-.46],[s*1.24,.604,-.118],.047,c,.092,.61);
      }
      const z=astra?-.71:sig?-.698:-.543;
      if(!astra)slab(b,x,.025,z+.091,.541,.281,.206,heavy?t:a,.108*s);
      bar(b,x,.064,z,.429,.143,.087,ebony,s*.108);
      for(let j=0;j<5;j++)bar(b,s*(.283+j*.073),.058,z-.052,.029,.112,.04,chrome,-s*.211);
      bar(b,x,.162,z-.033,.358,.024,.022,c,s*.108,.73);
      if(astra){
        slab(b,s*.83,.009,-.293,.39,.49,.614,blueSteel,s*.146,.105);
        for(let i=0;i<4;i++){
          bar(b,s*.831,.024+i*.064,-.631,.211,.041,.127,i===3?chrome:sealant,s*.106);
          bar(b,s*(.243+i*.095),.282,-.613,.047,.06,.044,basalt,s*.238);
        }
        slab(b,s*.63,-.19,-.393,.361,.191,.275,sealant,-s*.23);
      }
      // Offset collar, visible from both side and behind.
      for(const [w,dx,col] of [[.439,.715,basalt],[.352,.751,chrome],[.272,.78,ebony],[.181,.801,t]])
        b.part('round',s*dx,-.01,.037,w,.078,w,col,0,0,Math.PI*.5);
      for(let i=0;i<3;i++)bar(b,s*.61,.261-i*.07,.441,.284,.035,.192,sealant);
    });
    on('lower'+end,b=>{
      if(!near(b))return;
      const x=s*.312;
      slab(b,x,-.33,-.091,.361,.815,.511,t,-s*.076,-.151);
      slab(b,x+s*.06,-.379,-.239,.294,.68,.351,a,-s*.095,-.302);
      for(let i=0;i<4;i++)bar(b,x,-.213-.073*i,-.395,.231,.027,.075,basalt,s*.21);
      b.link([s*.241,-.075,.162],[s*.231,-.595,.015],.055,chrome);
    });
    on('shin'+end,b=>{
      if(astra&&!mobile(b)){
        scute(b,s,[[-.195,.084],[.023,.291],[.247,.132],[.323,-.52],[.109,-.803],[-.121,-.638]],-.328,.211,.077,a);
      }
      if(!near(b))return;
      const z=astra?-.443:-.349;
      slab(b,s*.037,.018,z,.364,.31,.228,t,.072*s,.185);
      bar(b,s*.037,.053,z-.117,.19,.03,.046,c,0,.68);
      b.part('round',s*.303,.007,-.012,.329,.205,.329,basalt,0,0,Math.PI*.5);
      b.part('hex',s*.42,.007,-.012,.177,.066,.177,chrome,0,0,Math.PI*.5);
      for(const x of [.202,.302]){
        b.link([s*x,-.15,.176],[s*x,-.789,.151],.072,chrome);
        b.link([s*x,-.13,.181],[s*x,-.49,.168],.109,sealant);
      }
      for(let i=0;i<4;i++)bar(b,s*.126,-.38-i*.063,z+.043,.221,.024,.047,blueSteel,s*.15);
    });
    on('foot'+end,b=>{
      if(!near(b))return;
      for(let j=0;j<3;j++)bar(b,s*.036,-.163-.028*j,-.541-j*.095,.477,.045,.054,basalt,0);
      bar(b,s*.048,-.293,-.851,.414,.049,.082,t);
    });
  }
}
function vanes(b,f,s){
  if(f.model.startsWith('rival-gpt-astra'))return astraRadiator(b,f,s);
  const {motif,armorColor:a,sensor:c,trim:t}=f;
  const metal=motif==='prism'||motif==='ledger'?brass:steel;
  // Hinge spindle, recessed socket, bright inspection tick.
  b.part('round',0,0,0,.348,.266,.348,seal,Math.PI/2);
  b.part('round',0,0,-.079,.226,.154,.226,metal,Math.PI/2);
  b.part('round',0,0,-.167,.147,.039,.147,iron,Math.PI/2);
  rail(b,s,0,0,.48,.137,.037,iron,.185);
  rail(b,s,.14,-.02,.412,.094,-.061,metal,.057);
  if(['prism','fins','crown','sail'].includes(motif)){
    const count=motif==='sail'?4:3;
    for(let i=0;i<count;i++){
      const x=.246+i*.162,y=.083-i*.104;
      const angle=(motif==='sail'?1.077:motif==='crown'?.52:.869)+.435*i;
      const length=(motif==='fins'?1.034:motif==='sail'?1.436:1.224)-i*.12;
      const k=Math.sin(angle),v=Math.cos(angle);
      const X=x+k*length,Y=y+v*length,z=.099+i*.142;
      rail(b,s,x,y,X,Y,z,iron,.143);
      rail(b,s,x+.154*k,y+.154*v,X-.174*k,Y-.174*v,z-.057,i===0?a:t,.201);
      rail(b,s,x+.203*k-.116*v,y+.203*v+.116*k,X-.059*k-.116*v,Y-.059*v+.116*k,z-.064,metal,.035);
      rail(b,s,X-.145*k,Y-.145*v,X+.227*k,Y+.227*v,z-.067,steel,.052);
      b.part('box',s*(X-.306*k),Y-.306*v,z-.155,.036,.196,.028,c,0,0,-s*angle,.88);
    }
    if(motif==='prism'){
      // Three independent rim segments around a smoked broadcast lens.
      for(let i=0;i<10;i++){
        const theta=Math.PI*(.07+i*.129);
        const x=s*(.986+.54*Math.sin(theta)),y=.094+.54*Math.cos(theta);
        flat(b,x,y,.064,.206,.056,.097,i%4===0?steel:brass,-s*theta);
        if(i%4)flat(b,x,y,-.002,.124,.022,.03,c,-s*theta,1);
      }
    }
  }else if(['bastion','ledger','breaker'].includes(motif)){
    const page=motif==='ledger';
    for(let i=0;i<(page?4:3);i++){
      const x=.362+i*(page?.157:.215),y=.192-i*.202;
      const h=(page?1.87:1.44)-i*.129,w=page?.145:.235;
      b.part('plate',s*x,y,.062+i*.08,w,h,.45,i===0?t:a,-.179,0,-s*(page?.083:.209));
      flat(b,s*(x+.02),y+.45*h,-.218+i*.086,w*.84,.16,.286,metal);
      flat(b,s*x,y+.13,-.201+i*.081,w*.44,h*.41,.04,seal);
      flat(b,s*x,y+.215,-.223+i*.081,w*.164,h*.24,.018,c,0,.81);
      flat(b,s*x,y-.355*h,-.127+i*.079,w*.729,.088,.09,steel);
    }
    rail(b,s,.078,-.031,.779,-.368,.284,steel);
    if(page)rail(b,s,.246,.71,.39,1.342,.22,brass,.067);
  }else{
    const high=motif==='scope'||motif==='watch';
    const reach=motif==='racer'?1.256:high?.414:.868;
    for(let j=0;j<2;j++){
      const angle=(high?.375:.763)+j*.426,len=1.437-j*.283,X=reach*Math.sin(angle),Y=len*Math.cos(angle);
      rail(b,s,.253,0,.32+X,Y,.136+j*.225,iron,.243);
      rail(b,s,.383,.065,.32+X,Y,.01+j*.225,j?t:a,.184);
      rail(b,s,.449,.174,.372+X,Y+.165,-.052+j*.225,metal,.047);
      rail(b,s,.32+X,Y,.409+X,Y+.241,j*.225,seal,.064);
      flat(b,s*(.389+X),Y+.203,-.044+j*.225,.032,.086,.043,c,-s*.33,.9);
    }
    for(let i=0;i<4;i++)flat(b,s*(.475+i*.028),.025-i*.068,-.083,.35,.036,.111,steel,s*.18);
    if(high){
      const x=s*.625;
      b.part('round',x,.711,-.08,.364,.425,.364,seal,Math.PI/2);
      b.part('round',x,.711,-.31,.246,.061,.246,metal,Math.PI/2);
      b.part('round',x,.711,-.355,.169,.057,.169,c,Math.PI/2,0,0,.88);
    }
  }
}
export function installActuators(rig,fit){
  pilotTrim(rig,fit);
  const spark=fit.family==='spark';
  rig.fins=[-1,1].map(s=>{
    const g=node(rig.body,s*.691,spark?.666:1.017,.676);
    g.name='actuator-'+fit.motif+'-'+(s>0?'R':'L');
    addBatch(g,b=>vanes(b,fit,s),'armor',true);
    return g;
  });
}
