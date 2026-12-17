// Each external frame part has its own plate section, silhouette and finish.
// Dimensions affect the cladding alone. All interchangeable mounts stay on rig axes.
import {skin,face as facet} from './raven-frame.mjs';
const shell=0xff00ff,trim=0x00ff00,sensor=0x00ffff;
const soot=0x131c22,basalt=0x2f3a44,iron=0x535f68,titanium=0x89969b,amber=0xcf792e,ivory=0xb7b6ae;
const copper=0x916346,blue=0x4b6578,olive=0x586056,arctic=0xacc0ca;
const kits={
  head:{
    'ecm-01':['dish',1.05,1.09,1.08,blue],
    'hd-03':['siege',1.21,1.13,1.04,olive],
    'hd-04':['bathys',1.10,1.18,.94,blue],
    'hd-05':['array',1.12,1.12,1.12,arctic],
    'hd-06':['crown',.93,1.05,1.07,copper],
    'hd-07':['blade',.94,1.28,.84,basalt]
  },
  core:{
    'cr-02':['swept',.87,.92,1,blue],
    'cr-04':['bunker',1.12,1.16,1,olive],
    'cr-05':['notch',.97,1.06,1,titanium],
    'cr-06':['ribbed',1.05,1.14,1,ivory],
    'cr-07':['swept',1.02,1.09,1,copper],
    'cr-08':['bunker',1.16,1.24,1,iron],
    'cr-09':['carbon',.86,.91,1,basalt],
    'cr-10':['notch',1.03,1.12,1,blue],
    'cr-11':['carbon',.89,.95,1,arctic],
    'cr-12':['asymmetric',1.07,1.04,1,amber],
    'cr-13':['ribbed',1.14,1.22,1,arctic],
    'cr-14':['bunker',1.09,1.17,1,basalt],
    'cr-15':['reactor',1.02,1.18,1,copper],
    'cr-16':['ribbed',1.09,1.14,1,blue],
    'cr-17':['notch',.944,1.15,1,amber],
    'cr-18':['reactor',1.15,1.21,1,olive]
  },
  arms:{
    'ar-02':['swept',.79,.82,1,blue],
    'ar-04':['knuckle',1.13,1.08,1,iron],
    'ar-05':['vane',.98,1,1,titanium],
    'ar-06':['bastion',1.17,1.23,1,olive],
    'ar-07':['sensor',.87,.99,1,blue],
    'ar-08':['knuckle',.95,1.04,1,copper],
    'ar-09':['bastion',1.24,1.16,1,basalt],
    'ar-10':['vane',1.04,1.09,1,arctic]
  },
  legs:{
    'kv-01':['heavy',1.24,1.15,1,iron],
    'rj-01':['reverse',.88,.96,1,iron],
    'qd-01':['quad',.81,.87,1,titanium],
    'lg-03':['runner',.81,.90,1,blue],
    'qd-02':['quad',1.17,1.14,1,olive],
    'lg-05':['heavy',1.20,1.25,1,blue],
    'tk-07':['tracks',1,1,1,basalt],
    'lg-06':['model',1,1,1,iron],
    'lg-07':['runner',.84,.94,1,basalt],
    'lg-08':['reverse',.96,.99,1,arctic],
    'lg-09':['reverse',.76,.87,1,copper],
    'lg-10':['quad',1.01,1.05,1,arctic],
    'lg-11':['reverse',1.17,1.27,1,iron],
    'lg-12':['quad',.73,.81,1,blue],
    'lg-13':['runner',.96,1.07,1,arctic]
  }
};
export function plateDesign(slot,id){
  const code=Number(id?.split('-')[1])||0;
  const [family,width,depth,height,accent]=kits[slot]?.[id]??['standard',1,1,1,titanium];
  return {slot,id,family,width,depth,height,accent,code,cover:family==='quad'};
}
const bar=(b,x,y,z,w,h,d,c,rx=0,ry=0,rz=0,lit=0)=>b.part('box',x,y,z,w,h,d,c,rx,ry,rz,lit);
const cap=(b,x,y,z,w,h,d,c,rx=0,ry=0,rz=0)=>b.part('plate',x,y,z,w,h,d,c,rx,ry,rz);
const disc=(b,x,y,z,w,d,c,r=0,lit=0)=>b.part('round',x,y,z,w,d,w,c,Math.PI*.5,0,r,lit);
const light=(b,x,y,z,w=.16,h=.028,rz=0)=>{
  bar(b,x,y,z,w+.042,h+.044,.029,soot,0,0,rz);
  bar(b,x,y,z-.017,w,h,.016,sensor,0,0,rz,.84);
};
function louvre(b,x,y,z,w,h,count){
  bar(b,x,y,z,w,h,.045,soot);
  for(let i=0;i<count;i++)bar(b,x,y+((i+.5)/count-.5)*h,z-.018,w*.94,h/count*.29,.047,i===0?titanium:iron,.31);
}
function headSet(d,draw){
  draw('head',b=>{
    const {family:f,accent:c,width:w}=d;
    if(f==='standard'){
      // A low eye cage and comms hinge seat the single strip within the brow.
      skin(b,0,trim,[[.166,.437,.322,-.161],[.266,.555,.453,-.143],[.341,.45,.321,-.113]],0);
      cap(b,0,.28,-.317,.465,.105,.151,iron,.123);
      light(b,0,.213,-.377,.353,.03);
      cap(b,0,.11,-.273,.226,.122,.162,basalt,-.42);
      for(const s of [-1,1]){
        bar(b,s*.221,.153,-.231,.047,.124,.066,iron,.01,0,s*.16);
        bar(b,s*.234,.265,.011,.045,.167,.081,trim);
      }
      bar(b,-.223,.37,.034,.017,.24,.028,iron,-.13);
      skin(b,0,trim,[[.085,.249,.292,.113],[.169,.464,.34,.137],[.234,.381,.282,.127]],-.07);
      bar(b,0,.166,.304,.19,.069,.02,soot);
      bar(b,0,.166,.316,.146,.021,.009,sensor,0,0,0,.52);
      bar(b,.206,.329,.026,.015,.257,.022,trim,-.356,.1,-.151);
      cap(b,-.216,.268,.119,.061,.175,.157,basalt,.087);
      cap(b,.214,.249,.122,.063,.155,.147,basalt,.087);
      return;
    }
    for(const s of [-1,1]){
      cap(b,s*.246*w,.168,-.018,.114,.235,.321,c,.18,0,-.12*s);
      bar(b,s*.28*w,.209,-.198,.031,.089,.053,trim);
      if(f==='dish'||f==='array'||f==='crown'){
        const height=f==='crown'?.392:f==='dish'?.184:.309;
        cap(b,s*.277*w,.292,.031,.085,height,.211,trim,.12,0,-s*.31);
        cap(b,s*.299*w,.385,.078,.127,height,.19,c,-.17,0,-s*.31);
        bar(b,s*.303*w,.384,-.051,.031,height*.57,.021,sensor,0,0,-s*.31,.65);
        bar(b,s*.338*w,.461,.036,.022,height,.032,iron,-.24,0,-s*.235);
      }
    }
    if(f==='siege'||f==='blade'){
      const long=f==='blade';
      skin(b,0,trim,[[.134,.504,.357,-.164],[.253,.724,.594,long?-.211:-.089],[.366,.603,.54,-.082],[.421,.394,.389,-.039]]);
      cap(b,0,.32,long?-.382:-.309,long?.449:.586,.125,.269,shell,.395);
      light(b,0,.225,long?-.51:-.393,.415,.024);
      if(!long)louvre(b,0,.131,-.337,.239,.134,4);
    }else if(f==='bathys'||f==='dish'){
      disc(b,0,.191,-.268,.442,.157,trim);
      disc(b,0,.191,-.355,.374,.06,c);
      disc(b,0,.191,-.394,.268,.046,soot);
      disc(b,0,.191,-.421,.151,.021,sensor,0,.81);
      if(f==='dish')bar(b,0,.425,0,.756,.065,.129,c);
    }else{
      bar(b,0,.197,-.271,.496,.169,.118,trim);
      for(const s of [-1,1]){
        light(b,.135*s,.208,-.335,.181,.047,-.18*s);
        light(b,.134*s,.156,-.336,.116,.021,-.18*s);
      }
      if(f==='crown')cap(b,0,.399,-.088,.113,.29,.355,c,-.36);
    }
  });
}

const axle=(b,x,y,z,r,w,c)=>b.part('round',x,y,z,r,w,r,c,0,0,Math.PI/2);
function coreSet(d,draw,compact){
  const {width:w,depth:p,accent:c,code:n,family:f}=d;
  draw('core',b=>{
    // Tie the narrow central chassis to both shoulder and collar fulcra.
    axle(b,0,.812,.046,.328,1.86,soot);
    axle(b,0,.812,.046,.406,1.5,iron);
    bar(b,0,.993,-.09,.387,.28,.336,basalt);
    if(f==='standard'){
      skin(b,0,trim,[[.29,.184,.128,-.39],[.53,.539,.223,-.506],[.786,.693,.255,-.536],[.893,.547,.185,-.468]]);
      bar(b,0,.706,-.655,.413,.095,.021,soot);
      bar(b,0,.705,-.668,.387,.034,.017,amber);
      skin(b,0,shell,[[.273,.134,.178,-.42],[.476,.32,.236,-.528],[.568,.322,.21,-.571],[.636,.257,.144,-.563]]);
      bar(b,0,.852,-.57,.438,.021,.091,iron,.51);
      if(!compact){
        for(let i=0;i<3;i++)bar(b,0,.513+.029*i,-.68,.155,.016,.018,basalt,.16);
        for(const side of [-1,1])cap(b,side*.221,.762,-.647,.045,.158,.038,titanium,-.258,0,-.176*side);
      }
      for(const t of [-1,1]){
        skin(b,.375*t,trim,[[.322,.169,.194,-.277,-.113*t],[.673,.368,.293,-.463],[.869,.42,.335,-.39,.066*t]],-.109*t,-.34*t);
        cap(b,.354*t,.745,-.581,.247,.199,.113,iron,.192,-.211*t,-.24*t);
      }
    }
    for(const s of [-1,1]){
      b.link([s*.26,.385,.287],[s*.712,.88,.083],.102,iron);
      cap(b,s*.539*w,.693,-.209*p,.222,.267,.384,trim,-.12,-.38*s,-s*.15);
      // Back stays and split collar behind the pilot's optics.
      skin(b,s*.338,trim,[[.78,.17,.322,.264],[.935,.204,.574,.207],[1.102,.171,.341,.205],[1.164,.096,.15,.222]],-.141*s);
      cap(b,s*.344,1.077,.329,.127,.105,.302,iron,-.285,0,.148*s);
      if(!compact){
        b.link([s*.42,.219,.083],[s*.511,.608,.015],.054,copper);
        b.link([s*.42,.219,.083],[s*.46,.414,.045],.094,iron);
        cap(b,s*.712,.941,.029,.161,.094,.34,trim,.22,.072*s);
      }
      if(f==='standard'){
        cap(b,s*.433,.79,-.368,.189,.331,.226,iron,-.09,.073*s,.17*s);
        light(b,s*.43,.857,-.491,.107,.032,.13*s);
        if(!compact)louvre(b,s*.438,.73,-.486,.174,.117,4);
        continue;
      }
      const x=s*.425*w,z=-.414*p;
      if(f==='bunker'||f==='ribbed'||(f==='asymmetric'&&s===1)){
        const band=f==='ribbed'?4:2;
        skin(b,x,trim,[[.143,.261,.309,-.23],[.521,.598,.474,z+.067],[.89,.647,.601,z+.104],[1.041,.441,.38,-.185]],-.168*s,.11*s);
        for(let i=0;i<band;i++)
          cap(b,x,.512+.405*i/band,z-.162,.493,.383/band,.173,i===0?c:shell,.122,.072*s,-s*.195);
        cap(b,x,.957,z-.122,.556,.152,.311,c,.095,.148*s,-s*.19);
        if(!compact||n===8)louvre(b,x,.395,z-.156,.348,.145,4);
        if(n===8||n===16)disc(b,s*.647,.755,z-.238,.19,.12,titanium);
      }else if(f==='carbon'||f==='swept'){
        const sweep=f==='carbon'?.079:.311;
        skin(b,x,trim,[[.237,.194,.288,-.34,-s*.216],[.652,.412,.231,z-.094],[.934,.345,.564,-.201,s*sweep*.438],[1.175,.119,.452,.119,s*sweep]],-.2*s,.42*s);
        cap(b,x,.77,z-.14,.312,.279,.159,c,.243,.302*s,-s*.41);
        b.link([s*.309,.693,z-.164],[s*.719,1.043,z+.012],.058,n===7?amber:iron,.139);
        light(b,s*.316,.787,z-.208,.132,.026,.324*s);
      }else if(f==='reactor'){
        for(const [r,k,col] of [[.466,0,trim],[.402,.102,c],[.32,.171,soot],[.225,.188,amber]])
          disc(b,x,.715,z-k,r,.165,col);
        for(let i=0;i<4;i++)bar(b,x,.609+i*.067,z-.274,.249,.028,.066,iron,.26);
        cap(b,x,.963,z,.523,.106,.287,shell,.179,0,-s*.167);
      }else{
        cap(b,x,.821,z-.043,.418,.311,.422,c,.11,.253*s,-s*.305);
        cap(b,x,.618,z-.007,.288,.204,.325,trim,.09,-.07*s,-s*.305);
        louvre(b,x,.769,z-.247,.302,.214,n===17?6:3);
        light(b,x,.92,z-.257,.285,.026,-s*.252);
      }
    }
    if(f!=='standard'){
      const peak=n===14?.27:n===5||n===15?.02:.109;
      skin(b,0,n===11?arctic:trim,[[.188,.137,.213,-.338],[.49,.449,.305,-.38-peak],[.878,.346,.336,-.469-peak],[.989,.25,.185,-.355-peak]]);
      cap(b,0,.687,-.595-peak,.267,.3,.111,c,-.208);
      if(n===10||n===14||n===17)light(b,0,.724,-.66-peak,.179,.027);
      if(!compact)for(const s of [-1,1])bar(b,.11*s,.643,-.651-peak,.025,.134,.02,iron,-.208);
    }
  });
  draw('pelvis',b=>{
    axle(b,0,-.014,0,.353,1.134,basalt);
    for(const s of [-1,1]){
      axle(b,.43*s,-.035,.007,.393,.207,iron);
      cap(b,.372*s,-.031,-.213,.327,.316,.263,trim,.167,-.071*s,-.14*s);
    }
    for(const s of [-1,1]){
      const x=s*.435*w;
      cap(b,x,.094,-.198,.282,.198,.338,trim,.074,0,-.14*s);
      if(f==='bunker'||f==='reactor'||f==='ribbed'){
        cap(b,x,-.103,-.319,.351,.467,.195,c,.13,0,.18*s);
        bar(b,x,-.099,-.423,.269,.042,.038,trim,.17,0,.18*s);
      }
    }
  });
}
function armSet(d,draw,compact){
  const {width:w,depth:p,accent:c,code:n,family:f}=d;
  for(const s of [-1,1]){
    const end=s>0?'.R':'.L';
    draw('upper'+end,b=>{
      axle(b,s*.02,0,0,.319,.387,iron);
      axle(b,s*.146,-.637,.023,.263,.332,soot);
      if(f==='standard'){
        skin(b,s*.278,trim,[[-.103,.319,.477,.002,s*.102],[.112,.531,.744,.033],[.279,.499,.68,.073],[.368,.229,.543,.109]],-.223*s);
        cap(b,s*.263,.168,-.192,.497,.159,.324,iron,.043,-.12*s,-s*.158);
        cap(b,s*.434,.12,.043,.224,.156,.65,titanium,-.193,.071*s,-s*.346);
        louvre(b,s*.33,.018,-.327,.241,.126,compact?2:4);
        bar(b,s*.339,.175,-.352,.078,.103,.013,amber,0,0,-.152*s);
        const x=.463*s;
        skin(b,x,shell,[[-.156,.155,.432,.181,.01*s],[-.052,.287,.599,.148,.032*s],[.123,.331,.714,.129],[.316,.284,.531,.14,-.061*s],[.369,.196,.248,.146,-.117*s]],-.348*s,.042*s);
        skin(b,s*.323,trim,[[-.144,.34,.154,.35],[-.047,.51,.206,.367],[.189,.45,.215,.357],[.278,.312,.178,.319]],-.246*s);
        bar(b,.329*s,.068,.473,.294,.117,.023,soot,.086,0,-s*.19);
        const blades=compact?2:4;
        for(let i=0;i<blades;i++)bar(b,.329*s,(i+.5)*.11/blades+.012,.486,.297,.012,.039,i===blades-1?iron:basalt,-.216,0,-s*.19);
        cap(b,.565*s,-.108,.119,.125,.253,.388,trim,-.132,-.199*s,-s*.319);
        axle(b,s*.162,-.275,.039,.289,.316,basalt);
        bar(b,.312*s,-.393,.031,.094,.254,.189,iron,.29,0,s*.055);
        if(!compact){
          bar(b,.525*s,.178,.391,.102,.037,.122,amber,.077,0,-s*.249);
          for(let j=0;j<3;j++)bar(b,.611*s,-.018+j*.046,.161,.037,.017,.253,trim,.26,-.042*s,s*.22);
          axle(b,.337*s,-.285,.048,.165,.081,iron);
          b.link([s*.152,-.287,.207],[s*.111,-.6,.146],.057,copper);
        }
        return;
      }
      const x=s*.285*w;
      const spike=f==='swept'||f==='vane',siege=f==='bastion';
      skin(b,x,trim,[[-.155,.328,.389,0],[.068,.522,.746,.046],[.274,.53,.567,.087],[.38,.355,.424,.064]],-.168*s);
      if(spike){
        const rise=n===2?.461:n===5?.562:.692;
        skin(b,x,c,[[.009,.449,.314,-.052],[.219,.4,.443,.051,s*.124],[rise,.08,.25,.347,s*.327]],-.18*s);
        cap(b,s*.51,.113,-.049,.162,.42,.345,shell,.61,0,-s*.496);
        if(f==='vane')cap(b,s*.531,.221,.278,.132,rise*1.1,.274,trim,.754,0,-s*.39);
      }else if(siege||f==='knuckle'){
        skin(b,x,c,[[siege?-.44:-.26,.32,.589,.018,s*.21],[-.11,.507,.793,-.039,s*.136],[.231,.682,.869,.041],[.427,.406,.498,.136]],-.18*s);
        cap(b,x,.151,-.335*p,.582,.288,.291,shell,.123,.07*s,-s*.126);
        louvre(b,x,.147,-.503*p,.359,.146,4);
        if(siege)axle(b,x+s*.311,-.089,0,.409,.132,iron);
        if(n===9)cap(b,x,.422,.038,.496,.154,.789,trim,-.213);
      }else{
        cap(b,x,.084,-.179,.412,.462,.279,c,.109);
        for(const t of [-1,1])disc(b,x+.096*t,.149,-.32,.136,.066,soot);
        light(b,x,-.034,-.334,.245,.036);
      }
      if(!compact)for(const j of [-1,1])
        b.link([s*.184,-.135,.096*j],[s*.134,-.625,.174*j],.051,titanium);
    });
    draw('lower'+end,b=>{
      axle(b,s*.087,0,0,.183,.311,iron);
      bar(b,s*.079,-.627,-.279,.19,.193,.186,soot,.431);
      if(f==='standard'){
        cap(b,s*.242,-.342,-.187,.143,.467,.369,trim,.352,.153*s,.117*s);
        skin(b,.195*s,trim,[[-.609,.127,.192,-.201],[-.437,.268,.44,-.134],[-.207,.326,.557,-.042],[.024,.182,.346,.034]],.076*s);
        cap(b,s*.241,-.156,.15,.205,.262,.183,iron,.293,.197*s);
        bar(b,s*.228,-.187,.247,.112,.03,.02,amber,.101);
        if(!compact){
          for(let i=0;i<3;i++)bar(b,s*.324,-.27-i*.048,-.111,.054,.029,.197,basalt,.257,.068*s);
          axle(b,.313*s,-.105,.094,.106,.149,trim);
        }
        return;
      }
      const long=f==='knuckle',wide=f==='bastion';
      const x=s*(long?.305:wide?.348:.279)*w;
      cap(b,x,-.334,-.177,.192,long?.752:.518,wide?.515:.371,c,.305,.099*s,.067*s);
      if(long||wide){
        skin(b,x,trim,[[-.639,.231,.265,-.403],[-.472,.354,.574,-.301],[-.192,.316,.683,-.138],[-.044,.211,.309,-.019]],.103*s);
        for(const k of [-1,1]){
          bar(b,x+k*.077,-.394,-.443,.069,.469,.158,titanium,.433);
          if(long)cap(b,x+k*.091,-.579,-.589,.087,.278,.28,n===4?shell:amber,.399);
        }
      }else{
        cap(b,x,-.238,-.223,.226,.534,.302,shell,.363);
        bar(b,x,-.274,-.391,.097,.189,.04,soot,.36);
      }
      if(f==='sensor'||n===10)disc(b,x,-.322,-.433,.139,.071,sensor,0,.8);
    });
    draw('hand'+end,b=>{
      axle(b,0,-.018,0,.192,.239,basalt);
      if(f==='knuckle')cap(b,.13*s,-.156,-.166,.207,.299,.329,c,.052);
    });
  }
}
function legSet(d,draw,compact,rear){
  const {width:w,depth:p,accent:c,code:n,family:f}=d;
  const quad=f==='quad',heavy=f==='heavy',rev=f==='reverse',lightweight=f==='runner';
  if(quad&&!rear)draw('pelvis',b=>{
    // The aft hip pair is supported by an actual articulated bogie.
    skin(b,0,trim,[[-.25,.73,.941,.446],[-.018,1.13,1.194,.428],[.169,.909,.998,.41]]);
    axle(b,0,0,.61,.332,1.18,iron);
    for(const s of [-1,1]){
      b.link([.37*s,-.021,.072],[.682*s,.077,.74],.145,c);
      cap(b,.46*s,.05,.46,.379,.201,.751,shell,-.18,0,.21*s);
    }
  });
  for(const s of [-1,1]){
    const end=s>0?'.R':'.L',k=s*(rear?.43:.073),z=rear?.354:-.067;
    draw('thigh'+end,b=>{
      axle(b,0,-.018,0,.324,.371,soot);
      if(!quad)cap(b,s*.088,-.178,-.068,.32,.371,.39,trim,.183,.035*s,.102*s);
      axle(b,k,-.844,z,.331*w,.356*w,iron);
      if(quad){
        b.link([0,0,0],[k,-.844,z],.274*w,basalt,.35*p);
        skin(b,0,c,[[-.696,.264*w,.314*p,z*.88,k*.95],[-.454,.436*w,.491*p,z*.61,k*.774],[-.169,.381*w,.453*p,z*.35,k*.42],[-.07,.262*w,.293*p,0,k*.21]],s*.105);
        b.link([s*.147,0,-.093],[s*.191+k,-.786,z-.077],.073,titanium);
        b.link([s*.147,0,-.093],[s*.168+k*.6,-.528,z*.61-.086],.125,trim);
        if(n===2||n===10)cap(b,k*.86,-.52,z*.73-.17,.319,.42,.269,shell,.19,0,.122*s);
      }else if(rev||heavy){
        cap(b,.224*s*w,-.306,-.076,.221,.591,.43,c,.103,0,-.021*s);
        if(heavy)cap(b,s*.134,-.352,-.279,.397*w,.43,.241,trim,.193);
        if(rev)b.link([s*.201,-.185,.239],[s*.264,-.762,.021],.086,titanium);
      }else if(!lightweight){
        // A split fauld leaves flexion space between hip and knee.
        skin(b,.221*s,trim,[[-.51,.151,.366,.025,.067*s],[-.31,.293,.528,.029,.055*s],[-.074,.298,.538,.003],[.031,.21,.347,.019]],-.169*s,-.137*s);
        cap(b,s*.347,-.152,.011,.169,.278,.379,iron,.062,.16*s,s*.204);
        cap(b,s*.231,-.294,.213,.254,.234,.154,shell,.264,.03*s);
        bar(b,s*.211,-.344,.289,.111,.04,.024,basalt,.212);
        b.link([s*.284,-.41,.107],[s*.226,-.763,.012],.063,titanium);
        if(!compact){
          axle(b,s*.426,-.151,.02,.148,.029,basalt);
          axle(b,s*.442,-.151,.02,.064,.041,titanium);
          b.link([s*.282,-.396,.107],[s*.249,-.596,.059],.104,trim);
          for(let i=0;i<2;i++)bar(b,s*.319,-.105-i*.048,.252,.06,.019,.061,i?amber:soot,.107,.159*s);
        }
      }
    });
    draw('shin'+end,b=>{
      const foot=s*(rear?.21:.085),last=rear?.183:.086;
      axle(b,s*.194*w,0,0,.258*w,.111,trim);
      if(!compact)axle(b,s*.249*w,0,0,.139*w,.031,titanium);
      if(quad){
        const offset=s*(n===10?.244:.151);
        b.link([0,0,0],[foot,-.924,last],.229*w,iron,.221*p);
        skin(b,0,trim,[[-.934,.287*w,.32*p,last,foot],[-.711,.378*w,.447*p,last*.68,foot*.71+offset*.6],[-.28,.379*w,.475*p,0,offset],[-.107,.199*w,.257*p,-.009,offset*.33]]);
        skin(b,0,shell,[[-.738,.168*w,.253,-.06,offset],[-.281,.382*w,.336,-.139,offset],[-.092,.297*w,.228,-.098,offset*.39]],s*.079);
        cap(b,offset,-.378,-.269,.285*w,.209,.117,c,.161);
        // Travel stop and a folded shin guard. The forward and aft pairs
        // have different clearance envelopes during a wide lateral slide.
        const edge=offset+s*.212*w;
        skin(b,edge,shell,[[-.715,.103,.256,.009],[-.586,.154,.474,.012],
          [-.28,.178,.618,-.063],[-.111,.112,.59,-.04],[-.036,.074,.214,.082]],s*.073);
        if(!compact){
          cap(b,edge+.091*s,-.316,-.121,.061,.395,.298,trim,-.054,0,.017*s);
          for(let k=0;k<4;k++)bar(b,edge+.12*s,-.21-k*.056,-.123,.043,.018,.181,k===0?c:soot);
          b.link([offset+.074*s,-.642,last+.096],[foot,-.869,last+.368],.052,iron);
        }
        if(n===12)cap(b,offset*1.93,-.29,.169,.14,.743,.229,c,-.449,0,.231*s);
        b.link([s*-.072,-.049,.129],[foot,-.861,last+.116],.079,titanium);
      }else if(heavy){
        skin(b,0,trim,[[-.883,.452,.349,.097,s*.07],[-.656,.672,.65,.098,s*.064],[-.211,.593,.687,-.078,s*.053],[.085,.417,.577,-.089]],.065*s);
        for(let i=0;i<3;i++)cap(b,s*.059,-.477+.177*i,-.311-.044*i,.522*w,.162,.287,i===2?c:shell,.146,0,-.035*s);
        louvre(b,s*.078,-.574,-.373,.32,.168,n===5?6:3);
        axle(b,.323*s,-.601,-.014,.401,.171,c);
      }else if(rev){
        const projection=n===9?.494:n===11?.411:.316;
        skin(b,0,c,[[-.831,.154*w,.307,last+.071,foot],[-.529,.266*w,.451*p,projection*.55,foot],[-.18,.318*w,.342*p,projection,foot],[.08,.232,.32,projection*.86,0]]);
        b.link([s*.14,-.825,last],[s*.191,-.115,projection],.113,trim);
        b.link([s*.123,-.891,last-.033],[s*.156,-.536,projection*.59],.064,titanium);
        cap(b,s*.045,.025,projection,.252*w,.264,.449,trim,.886);
        if(n===11)cap(b,s*.036,-.319,-.211,.453,.469,.241,shell,.116);
      }else if(lightweight){
        const span=n===13?.7:n===7?.56:.421;
        skin(b,s*.211,c,[[-.71,.088,.204,.069],[-.392,.177,.302,.15],[-.09,.116,.233,span],[.04,.036,.086,span+.079]]);
        light(b,.102*s,-.249,-.275,.131,.026);
      }else{
        cap(b,s*.044,-.141,-.219,.301,.279,.167,trim,.03,0,-.091*s);
        bar(b,s*.045,-.071,-.305,.157,.028,.023,amber);
        skin(b,s*.204,trim,[[-.768,.098,.214,.09,.047*s],[-.539,.223,.414,.065,.057*s],[-.314,.218,.549,.028,.066*s],[-.137,.144,.406,.056]],.136*s,.038*s);
        cap(b,.293*s,-.371,.163,.158,.329,.396,shell,-.248,.248*s,-.064*s);
        cap(b,.25*s,-.271,.287,.114,.132,.268,iron,.484);
        bar(b,.248*s,-.272,.405,.089,.046,.021,amber,.428);
        if(!compact){
          for(let i=0;i<4;i++)bar(b,.363*s,-.246-.054*i,.123,.025,.023,.177,basalt,.106,.185*s);
          b.link([s*.16,-.502,.147],[s*.175,-.892,.244],.046,iron);
          b.link([s*.175,-.892,.244],[s*.167,-.657,.187],.071,trim);
        }
      }
      if(!rear){
        // The last vanes share the lift emitter's axis and travel with the shin.
        const angle=-.792;
        b.part('round',.033*s,-.479,.291,.247,.232,.247,trim,angle);
        b.part('round',.033*s,-.551,.367,.172,.026,.172,soot,angle);
        if(!compact)b.part('round',.033*s,-.566,.378,.104,.023,.104,0xad5127,angle,0,0,.137);
      }
    });
    draw('foot'+end,b=>{
      axle(b,0,0,0,.256,.31*w,basalt);
      if(quad){
        const heel=rear?.255:.067;
        const port=rear?.569:.365;
        // The underside of the heel carries the level-flight outlet.
        b.part('round',.034*s,-.235,port,.407,.273,.407,basalt);
        b.part('round',.034*s,-.376,port,.387,.149,.387,iron);
        b.part('round',.034*s,-.45,port,.271,.018,.271,soot);
        if(!compact){
          b.part('round',.034*s,-.366,port,.41,.027,.41,titanium);
          cap(b,.035*s,-.127,port,.272,.237,.362,trim,.012);
          bar(b,.19*s,-.244,port,.041,.048,.178,amber);
        }
        skin(b,0,iron,[[-.516,.454*w,.912*p,heel-.104],[-.394,.494*w,.979*p,heel-.144],[-.308,.471*w,.769*p,heel-.077],[-.063,.305*w,.364*p,0]]);
        cap(b,0,-.31,heel-.327,.435*w,.195,.471,c,-.163);
        for(const side of [-1,1]){
          bar(b,.165*w*side,-.438,heel-.313,.142*w,.152,.663*p,trim);
          cap(b,.143*w*side,-.371,heel-.523,.132*w,.134,.271,shell,-.071);
        }
      }else if(heavy){
        cap(b,.069*s,-.311,-.412,.659,.251,.528,c,-.21);
        bar(b,.039*s,-.438,-.579,.646,.141,.412,trim);
      }else if(rev||lightweight){
        for(const k of [-1,1])cap(b,.18*k*w,-.36,-.455,.163,.143,.478,trim,-.24);
        cap(b,s*.016,-.283,.268,.238,.429,.322,c,-.302);
      }else{
        cap(b,s*.022,-.196,.203,.423,.317,.247,trim,.046);
        bar(b,s*.023,-.373,.243,.368,.159,.224,iron);
        cap(b,s*.21,-.26,-.123,.182,.213,.534,trim,-.344,-.17*s,.032*s);
        if(!compact){
          for(let k=0;k<4;k++)bar(b,s*.026,-.238-.042*k,.328,.268,.026,.061,k===0?amber:soot);
          bar(b,s*.269,-.401,-.467,.069,.06,.327,basalt,.025,-s*.083);
        }
      }
    });
  }
}
// Dorsal booster equipment sits on the waist. An identical nozzle exit is
// preserved on each kit, so existing particle and glow sockets remain valid.
// Both the outlet and its plume follow the core hinge, including the shorter
// pilot chassis. Keep one mouth for every field-replaceable thrust pack.
export const outlet=Object.freeze({x:.371,y:.556,z:1.099,r:.143});
function diffuser(b,x,scale,compact,color){
  const y=outlet.y,z=outlet.z,far=b.detail==='patrol';
  const blades=far?6:compact?8:24;
  // The cooling jacket grows outwards on larger packs. Its socket, bore
  // and exit plane stay fixed when the workshop swaps an individual kit.
  const outer=.19*scale;
  const point=(a,r,h)=>[x+Math.cos(a)*r,y+Math.sin(a)*r,z+h];
  const span=Math.PI*2/blades;
  function wall(a,d,ri,hi,ro,ho,metal,glow=0){
    const l=point(a,ri,hi),m=point(a,ro,ho),n=point(d,ro,ho),r=point(d,ri,hi);
    facet(b,l,m,n,metal,glow,6);facet(b,l,n,r,metal,glow,3);
  }
  if(compact){
    // The inner sleeve is occluded behind the jacket in both mobile LODs.
    b.part('hex',x,y,.879,.452*scale,.194,.452*scale,soot,Math.PI*.5);
  }else{
    disc(b,x,y,.854,.452*scale,.162,iron);
    disc(b,x,y,.93,.409*scale,.092,soot);
  }
  for(let i=0;i<blades;i++){
    const a=span*(i+.5),d=a+span;
    wall(a,d,.023,-.121,.076,-.121,0xfd8b3c,.65);
    wall(a,d,.076,-.121,.101,-.127,0x753423,.15);
    wall(a,d,.101,-.127,.121,-.058,0x3a231d,.035);
    if(!far){
      wall(a,d,.121,-.058,.126,-.055,0xe96829,.58);
      wall(a,d,.126,-.055,outlet.r,-.009,0x231d19,.033);
    }else wall(a,d,.121,-.058,outlet.r,-.009,soot);
    wall(a,d,outlet.r,-.009,.149,0,i%2?iron:copper);
    wall(a,d,.149,0,outer,-.006,compact?iron:basalt);
    wall(a,d,outer,-.006,outer+.027,-.171,soot);
    if(!compact){
      // Staggered overlapping petals, their polished leading edges and
      // the dark clearance slot running back under the housing.
      const end=i%2?-.004:-.001;
      wall(a+.013,d-.013,.152,.002,outer+.003,end,i%3?iron:titanium);
      wall(a+.013,d-.013,outer+.003,end,outer+.04,-.156,i%2?basalt:color);
      wall(a+.013,d-.013,.076,-.118,.115,-.079,i%3?0x54291a:0xa14a1a,.086);
      wall(a,d,.024,-.121,.039,-.075,iron);
      wall(a,d,.039,-.075,.022,-.058,copper);
    }
  }
  if(!compact)disc(b,x,y,1.035,.044,.012,soot);
  if(far)return;
  for(let i=-1;i<=1;i+=2){
    const cheek=x+i*.218*scale;
    if(compact)bar(b,cheek,y+.014,.816,.096,.244,.365,trim,.094,i*.102,0);
    else cap(b,cheek,y+.014,.816,.096,.244,.38,trim,.094,i*.102,0);
    if(!compact){
      bar(b,cheek,y-.012,.996,.038,.092,.044,basalt);
      bar(b,cheek,y+.026,1.016,.045,.022,.021,amber);
      for(const t of [-1,1])disc(b,cheek,y+t*.062,1.006,.031,.029,iron);
    }
  }
}
function thrusterSet(d,draw,compact){
  const style=d.code/2;
  const [size,length,vanes,col]=[
    [1,.55,0,iron],[.95,.61,1,titanium],[.92,.68,2,blue],[1.14,.74,2,copper],
    [.948,.53,3,iron],[1.16,.55,0,blue],[1.08,.85,4,titanium],[1.04,.62,3,arctic],
    [1.14,.72,1,arctic],[.89,.63,3,copper],[1.07,.81,2,basalt],[.94,.76,1,amber],[.92,.54,4,blue]
  ][style]??[1,.55,0,iron];
  draw('core',b=>{
    bar(b,0,.556,.445,.957,.673,.294,soot);
    for(const s of [-1,1]){
      const x=outlet.x*s;
      skin(b,x,trim,[[.188,.299*size,.324,.48],[.477,.502*size,length,.576],
        [.755,.496*size,length*.866,.545],[.933,.324*size,.364,.453]],-.183*s);
      cap(b,x,.813,.672,.456*size,.141,.441,col,-.399,0,-s*.106);
      diffuser(b,x,size,compact,col);
      skin(b,x,shell,[[.734,.455*size,.32,.756],[.846,.51*size,.475,.703],[.929,.354*size,.414,.641],[.976,.268*size,.296,.61]],-.15*s);
      bar(b,x,.872,.925,.274,.069,.04,soot,-.449);
      if(!compact){
        for(let i=0;i<6;i++)bar(b,x-.105+.042*i,.874,.945,.015,.061,.025,i===5?amber:iron,-.449);
        bar(b,x-.125*s,.938,.824,.037,.035,.069,amber,.33);
        cap(b,x,.327,.746,.27,.122,.343,iron,.47);
      }
      if(style===5||style===6||style===12){
        b.part('round',x,.259,.568,.335,.411,.335,col);
        b.part('round',x,.084,.568,.309,.109,.309,trim);
        if(style===12)disc(b,x,.244,.782,.234,.139,iron);
      }
      for(let i=0;i<vanes;i++){
        const a=vanes===3?-.24:.04;
        const reach=.176+.043*vanes+(i===0?.13:0);
        cap(b,x+s*(.232+.072*i),.556-i*.082,.768,.117,reach,.511,i===0?col:trim,a+i*.048,-s*(.17+.052*i),-s*.26);
      }
    }
  });
}
export function addDress(slot,design,draw,compact,rear=false){
  ({head:headSet,core:coreSet,arms:armSet,legs:legSet,booster:thrusterSet})[slot](design,draw,compact,rear);
}
