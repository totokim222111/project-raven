// External shells on LEGACY-DUMP's original sockets. The rig, hit rules and action
// clips have no dependency on the decoration. One vertex-colour batch per fitting.
import {Batch} from '../render/geometry.mjs';
import {skin} from '../render/raven-frame.mjs';
import {isFieldCasing} from './parts.mjs';

const coal=0x141c23,rubber=0x232932,carbon=0x2c373e,plate=0x465159,ash=0x67717a;
const nickel=0x989e9b,porcelain=0xc0c0b3,safety=0xd98a3d,bronze=0x75513d;
const colorways=[0x788488,0x788887,0x9a897b,0x617182,0xa0a29e,0x776f62,0x536064,0x898978];
const ion=[0xffb655,0x91e6f0,0xe69564,0x86c5f2,0x8ceddb,0xf5a473];
const foil=(b,x,y,z,w,h,d,color,rx=0,ry=0,rz=0,lit=0)=>b.part('box',x,y,z,w,h,d,color,rx,ry,rz,lit);
function truss(b,x,y,z,w,h,d,c,r=0){
  b.part('plate',x,y,z,w,h,d,c,r,0,0);
}
function relief(b,x,y,z,w,d,c,s=0){
  b.part('round',x,y,z,w,d,w,c,0,0,Math.PI*.5,s);
}
// Swept longitudinal sections. Port/starboard panel lines don't depend on view direction.
function sweep(b,x,c,sections){
  const p=b.pos.length;
  skin(b,x,c,sections);
  for(const arr of [b.pos,b.norm])for(let i=p;i<arr.length;i+=3){
    const z=arr[i+1];arr[i+1]=arr[i+2];arr[i+2]=-z;
  }
}
function stripes(b,x,y,z,count,rot,c=ash){
  for(let i=0;i<count;i++)foil(b,x,y,z+i*.054,.016,.085,.024,c,rot);
}
function saddle(b,y,col){
  truss(b,0,y-.023,.086,.293,.179,.39,carbon);
  foil(b,0,y+.027,0,.336,.071,.412,plate);
  for(const i of [-1,1]){
    foil(b,i*.171,y+.019,.044,.028,.059,.181,col);
    foil(b,i*.18,y+.018,.093,.018,.044,.042,coal);
  }
}
// Visual families, keyed by the actual shop entry. None of these measurements
// participate in simulation. Shoulder equipment has its own finish and reflexes.
const silhouettes={
  'tk-01':['keel',1.64],'tk-04':['rift',1.84],'mg-04':['paired',1.75],'rf-08':['rift',1.94],
  'shu-01':['moon',1.14],'mg-08':['veil',1.37],'wh-01':['wing',1.91],'rs-01':['halo',1.73],
  'fl-02':['keel',1.08],'gs-01':['halo',1.15],'smg-02':['veil',1.19],'gt-01':['rosette',1.72],
  'mg-06':['paired',1.47],'pl-05':['moon',1.22],'knt-09':['paired',1.82],
  'cot-01':['ribs',1.31],'sg-03':['keel',1.62],'sg-05':['veil',1.47],'sg-07':['quad',1.64],
  'tr-03':['ribs',1.79],'grn-04':['rosette',1.56],'bz-05':['keel',1.94],'gl-01':['halo',1.47],
  'ecm-j1':['disc',1.23],'flk-04':['quad',1.8],'bz-12':['veil',2.01],
  'lr-01':['rift',2.11],'lr-03':['paired',2.24],'lr-05':['wing',2.38],
  'pl-01':['rift',1.82],'pl-03':['ribs',1.96],'pl-07':['halo',1.61],'pl-09':['disc',2.04],
  'ln-01':['keel',1.98],'rl-04':['paired',2.21],'hyb-01':['rift',1.92],
  'rl-07':['wing',2.3],'rl-09':['paired',1.79],'rg-03':['veil',2.49],
  'lz-02':['rift',1.72],'cp-01':['ribs',1.65],'emp-01':['disc',1.85],
  'grn-02':['paired',1.53],'bz-10':['paired',1.33],
  'nd-01':['keel',2.061],'rf-05':['wing',2.29],'sn-02':['halo',2.37],
  'sn-04':['veil',2.44],'sn-06':['ribs',2.53],'nd-04':['paired',2.39],
  'jb-01':['keel',1.161],'jb-02':['double',1.272],'jb-03':['spine',1.41],
  'jb-04':['double',1.159],'jb-05':['double',1.474],'jb-06':['spine',1.365],
  'jb-07':['moon',1.273],'jb-08':['halo',1.38],'jb-10':['wing',1.57],
  'jb-11':['halo',1.492],'jb-12':['spine',1.65],'jb-13':['needle',1.84],'jb-14':['wing',1.721]
};
function fairings(b,{motif,signal,panel,crest,n,reach},w,y,lead){
  const tip=reach;
  for(const s of [-1,1]){
    const x=s*w*.56;
    if(motif==='keel'||motif==='veil'){
      const t=motif==='veil'?.76:.43;
      sweep(b,x,panel,[[-.163,.079,.074,y-.083],[.078,.088,.124,y-.061],
        [tip*t,.082,.125,y-.012],[tip*t+.21,.028,.04,y+.01]]);
      foil(b,x*1.164,y-.052,-.107,.016,.032,.183,ash);
      foil(b,x*1.18,y-.052,-.088,.013,.021,.057,crest);
      if(motif==='veil')truss(b,x*.893,y+.127,-lead*.655,.11,.236,lead*.864,carbon,-.05);
    }else if(['paired','quad'].includes(motif)){
      const count=motif==='quad'?2:1;
      for(let i=0;i<count;i++){
        const j=y+(count===1?.021:i?.119:-.064);
        sweep(b,x*.73,i===0?panel:plate,[[lead*.27,.144,.12,j],[lead*.63,.214,.168,j],
          [tip-.077,.166,.146,j],[tip+.095,.095,.092,j+.012]]);
        foil(b,x*.73,j+.006,-tip-.095,.061,.026,.013,signal,0,0,0,.66);
      }
    }else if(motif==='halo'||motif==='disc'||motif==='rosette'){
      const r=motif==='disc'?.529:motif==='halo'?.412:.455;
      relief(b,x,y+.061,-.382,r,.123,panel);
      relief(b,x+s*.068,y+.061,-.382,r*.852,.04,carbon);
      relief(b,x+s*.091,y+.061,-.382,r*.652,.025,crest);
      relief(b,x+s*.108,y+.061,-.382,r*.54,.014,plate);
      if(motif==='disc')relief(b,x+s*.117,y+.061,-.382,r*.36,.009,signal,.48);
      if(motif==='rosette'&&s===1)for(let i=0;i<6;i++){
        const angle=i*Math.PI/3;
        const d=.209*Math.cos(angle);
        foil(b,x*.82*Math.sin(angle),y+d+.04,-tip+.294,.128,.118,.709,i%2?ash:plate);
      }
    }else if(motif==='wing'||motif==='moon'){
      const wide=motif==='moon';
      const outer=wide?.51:.247;
      skin(b,x,panel,[[y-.14,.161,.366,-lead*.41],[y+.043,.251,.619,-lead*.446,s*outer*.261],
        [y+.245,.114,.593,-lead*.11,s*outer*.61],[y+(wide?.34:.391),.057,.182,.24,s*outer]],-.29*s);
      b.link([x,y+.17,-lead*.39],[x+s*outer*.81,y+.38,.051],.047,crest,.046);
    }else if(motif==='rift'||motif==='ribs'){
      for(let i=0;i<5;i++){
        const t=lead*(.28+.158*i);
        const h=.094+.098*Math.sin(i*.883)+.087*(motif==='ribs');
        truss(b,x,y+.063,-t,.055,h,.095,i===4?crest:ash,.259);
        if(motif==='rift')foil(b,x+s*.033,y+.062,-t,.016,h*.61,.029,signal,.246,0,0,.53);
      }
    }
    const count=2+((n>>>5)&1);
    for(let j=0;j<count;j++){
      const z=.156-j*.275;
      foil(b,x*.974,y+.092,z,.027,.048,.045,carbon);
      foil(b,x*1.033,y+.093,z,.012,.019,.021,nickel,0,.141,.278);
    }
  }
}
function spanCase(b,style){
  const {part,n,panel,signal,crest}=style;
  const length=style.reach,wide=['scatter','blast','dualGrenade'].includes(part.kind);
  const fast=part.kind==='rapid',prism=['needle','linear','plasma','pulseLaser','laser'].includes(part.kind);
  const w=wide?.535:fast?.37:prism?.344:.398,h=wide?.237:.196;
  const lead=length*(fast?.54:wide?.73:.565),tip=length,tail=fast?-.31:-.455;
  // The hand sits in the lower plane of the case. Keep the fingers in view.
  foil(b,0,.009,-.123,.163,.325,.174,rubber,-.08);
  sweep(b,0,carbon,[[tail,.219,.15,h+.048],[tail+.12,w*.89,.292,h],[-.073,w,.307,h],[lead,w*.874,.242,h+.018],[lead+.072,w*.618,.189,h+.021]]);
  sweep(b,0,plate,[[tail-.042,.158,.126,h+.035],[tail+.014,.267,.2,h+.031],[tail+.156,.298,.212,h+.041]]);
  sweep(b,0,panel,[[-.241,w*.88,.122,h+.081],[-.128,w*1.07,.193,h+.097],[lead*.52,w*1.06,.199,h+.099],[lead*.68,w*.931,.14,h+.121]]);
  sweep(b,0,crest,[[lead*.687,w*.937,.141,h+.116],[lead*.82,w*.94,.137,h+.113],[lead+.057,w*.72,.133,h+.065]]);
  foil(b,0,h+.194,-.122,w*.46,.042,.472,rubber);
  foil(b,0,h+.215,-.134,w*.33,.015,.29,ash);
  foil(b,0,h+.216,-.326,w*.28,.018,.039,safety);
  const divisions=3+n%4;
  for(const i of [-1,1]){
    const side=i*w;
    foil(b,side*.48,h-.018,-.047,.041,.103,.431,coal);
    foil(b,side*.526,h+.04,-.022,.016,.043,.281,plate);
    foil(b,side*.54,h+.044,.067,.012,.029,.088,signal,0,0,0,.78);
    foil(b,side*.518,h+.094,-.268,.044,.167,.078,crest,-.42);
    foil(b,side*.536,h+.088,-.215,.014,.156,.023,ash,-.42);
    foil(b,side*.466,h+.026,-lead*.714,.027,.144,divisions*.055+.011,rubber);
    stripes(b,side*.5,h+.033,-lead*.714-(divisions-1)*.027,divisions,.32);
    if(fast||wide){
      relief(b,side*.52,h-.037,.077,.248,.089,carbon);
      relief(b,side*.579,h-.037,.077,.192,.053,ash);
      relief(b,side*.624,h-.037,.077,.14,.021,rubber);
      foil(b,side*.659,h-.04,.077,.021,.024,.09,panel,.75);
    }
  }
  fairings(b,style,w,h,lead);
  const core=wide?.69:.52;
  sweep(b,0,coal,[[lead-.05,w*core,.179,h+.036],[tip-.09,w*core,.144,h+.035],[tip,w*.41,.118,h+.025]]);
  if(prism||wide){
    const step=.19+((n>>2)%4)*.024;
    for(const i of [-1,1]){
      const offset=i*w*(wide?.338:.41),end=prism?tip+.098:tip-.035;
      sweep(b,offset,prism?panel:plate,[[lead-.04,w*.355,.202,h+.033],[end-step,w*.34,.196,h+.017],[end,w*.184,.098,h+.082]]);
      foil(b,offset+i*w*.177,h+.034,-(lead+end-step)*.5,.012,.035,Math.max(.047,end-step-lead)*.87,signal,0,0,0,.82);
    }
  }else{
    sweep(b,0,plate,[[lead+.012,w*.71,.195,h+.057],[tip-.197,w*.576,.173,h+.037],[tip-.164,w*.446,.112,h+.024]]);
    sweep(b,0,crest,[[tip-.153,w*.608,.178,h+.019],[tip-.132,w*.63,.181,h+.019],[tip-.022,w*.566,.161,h+.006]]);
    foil(b,0,h+.131,-(lead*.52+tip*.48)+.09,w*.32,.021,(tip-lead)*.57,ash,.038);
  }
  foil(b,0,h+.024,-tip-.002,w*.278,.031,.012,signal,0,0,0,.72);
  if(!fast){
    truss(b,0,h-.215,-.345,w*.6,.207,.175,carbon,.167);
    foil(b,0,h-.31,-.318,w*.63,.048,.207,plate,.167);
  }
}
function vaneCase(b,draw){
  const {part,n,panel,signal,crest,reach,motif}=draw;
  const twin=motif==='double'||part.id==='jb-10';
  const s=twin?.241:motif==='needle'?.21:motif==='spine'?.319:.43,depth=reach*(twin?.81:.88);
  if(['moon','wing','halo'].includes(motif))fairings(b,{motif,signal,panel,crest,n,reach},.419,.097,.619);
  if(motif==='spine'||motif==='needle'){
    for(const side of [-1,1])truss(b,side*.231,.145,.033,.124,.213,.69,crest,side*.195);
  }
  saddle(b,.033,ash);
  sweep(b,0,carbon,[[-.436,.293,.196,.12],[-.287,.441,.296,.123],[.167,.462,.243,.077],[.358,.379,.168,.08]]);
  for(const side of [-1,1]){
    relief(b,side*.215,.092,.176,.214,.065,plate);
    relief(b,side*.252,.092,.176,.139,.035,rubber);
    relief(b,side*.273,.092,.176,.075,.02,nickel);
    stripes(b,side*.236,.068,-.155,4,-.33);
  }
  draw.emitters=[];
  for(const x of twin?[-.139,.139]:[0]){
    const peak=part.kind==='lance'?depth*1.43:depth;
    draw.emitters.push([x,-.012,-peak-.08]);
    sweep(b,x,panel,[[.007,s,.179,.161],[.164,s*1.122,.256,.173],[peak*.62,s*.91,.213,.16],[peak,s*.44,.06,.022]]);
    sweep(b,x,coal,[[.227,s,.099,.085],[peak*.72,s*.83,.084,.053],[peak+.08,s*.32,.036,-.012]]);
    for(const side of [-1,1]){
      const a=side*s;
      b.link([x+.51*a,.097,-.268],[x+.331*a,.068,-peak*.794],.042,crest,.034);
      b.link([x+.51*a,.075,-.259],[x+.32*a,.051,-peak*.799],.029,signal,.034,.95);
    }
    foil(b,x,.275,-.182,s*.63,.035,.071,plate);
    foil(b,x,.294,-.182,s*.37,.006,.035,signal,0,0,0,.8);
  }
}


function crownCase(b,{part,n,panel,signal,crest}){
  saddle(b,-.018,crest);
  const tall=part.kind==='vertical';
  const count=Number(part.id.split('-')[1]),rows=count===3?1:count<=10?2:count===14?2:count===20||count===12?4:3;
  const cells=Math.ceil(count/rows),step=Math.min(.184,.843/cells),w=cells*step,h=tall?.666:Math.max(.355,.161*rows);
  const y=.076+h*.5,d=tall?.324:.441;
  sweep(b,0,carbon,[[-.65,w*.72,h*.7,y],[-.43,w+.104,h,y],[d-.096,w+.102,h,y],[d,w,h*.799,y]]);
  truss(b,0,.05,.026,w*.72,.127,.593,rubber);
  const rims=[-.32,.13];
  for(const s of [-1,1]){
    foil(b,s*(w*.5+.06),y,.027,.058,h*.91,.752,panel);
    foil(b,s*(w*.5+.091),y,.177,.022,h*.49,.37,plate);
    stripes(b,s*(w*.5+.11),y,.093,4,-.31,rubber);
    for(const r of rims)foil(b,s*(w*.5+.118),y,r,.019,h*.921,.042,ash);
  }
  truss(b,0,y+h*.51,.04,w+.113,.081,.889,panel);
  foil(b,0,y+h*.54,-.091,w+.117,.072,.078,crest);
  foil(b,0,y,-d-.012,w*.97,h*.85,.038,coal);
  for(let j=0;j<cells;j++)for(let i=0;i<rows;i++){
    const x=(j-(cells-1)*.5)*step,py=y+(i-(rows-1)*.5)*h*.846/rows;
    truss(b,x,py,-d-.033,step*.89,h*.698/rows,.071,plate);
    foil(b,x,py,-d-.072,step*.694,.041,.013,carbon);
    foil(b,x,py,-d-.081,step*.32,.013,.007,signal,0,0,0,.54);
    if(tall)foil(b,x,y+h*.65,.213*(i-(rows-1)*.5),.138,.072,.168,carbon);
  }
  if(rows%2===0)foil(b,0,y,-d-.064,w*.956,.024,.052,ash);
  foil(b,0,y+h*.338,-d-.092,w*.829,.016,.02,crest);
}
function haloCase(b,{part,n,panel,signal,crest}){
  const wings=part.kind==='shield',idx=Number(part.id.split('-')[1])||0;
  const span=wings?.444+.063*(idx%5):.393;
  if(part.id==='fm-03')for(const x of [-.344,0,.344]){
    b.part('round',x,.424,.386,.331,.176,.331,carbon);
    b.part('round',x,.51,.386,.306,.038,.306,safety,0,0,0,.49);
    b.part('round',x,.571,.386,.263,.081,.263,ash);
  }
  if(wings)for(const s of [-1,1]){
    const lift=.34+.063*(idx%4);
    skin(b,s*.247,idx%2?panel:plate,[[.081,.139,.366,.274],[lift,.285,.579,.216,s*.151],
      [lift+.164,.136,.48,.36,s*.242],[lift+.322,.075,.176,.501,s*.29]],-.32*s);
    b.link([s*.311,.229,-.047],[s*.563,lift+.189,.223],.048,crest);
  }
  saddle(b,0,plate);
  for(const s of [-1,1]){
    const x=s*span;
    b.link([0,.163,.13],[x,.333,.366],.119,plate,.184);
    truss(b,x,.39,.312,.19,.202,.364,carbon);
    const k=2+n%3;
    for(let j=0;j<k;j++){
      const c=(j+1)/k;
      const z=.652-c*.533;
      foil(b,s*(span*.72+.069*c),.304,z,.348,.242,.103,j===0?crest:panel,.23,s*.33,s*.34);
      foil(b,s*(span*.72+.069*c),.412,z-.011,.274,.023,.042,coal,.23,s*.33,s*.34);
    }
  }
  skin(b,0,carbon,[[.052,.365,.49,.05],[.27,.579,.795,.11],[.389,.448,.664,.143]]);
  skin(b,0,panel,[[.292,.527,.614,.067],[.412,.633,.726,.087],[.559,.354,.523,.161]]);
  foil(b,0,.314,-.276,.29,.102,.122,coal,-.47);
  foil(b,0,.314,-.348,.206,.038,.025,signal,0,0,0,.94);
}
export function mountFieldCasing(parent,part,slot){
  if(!isFieldCasing(part))return null;
  const b=new Batch();
  let n=71;
  for(const c of part.id)n=(Math.imul(n,31)+c.charCodeAt(0))>>>0;
  const starter=['tk-01','jb-01','api-4'].includes(part.id);
  const reach=part.kind==='rapid'?.96+((n>>1)%5)*.085:
    part.kind==='needle'?2.22:part.kind==='blast'?1.642:part.kind==='linear'?1.87:
    part.kind==='blade'?1.07+((n>>1)%5)*.098:part.kind==='laser'?2.07:
    part.kind==='scatter'?1.17:1.434+((n>>1)%5)*.051;
  const [motif,extent]=silhouettes[part.id]??['special',reach];
  const style={part,n,motif,reach:extent,panel:starter?0xa7a89e:part.modelTint??colorways[(n>>>3)%colorways.length],
    crest:starter?safety:[nickel,bronze,safety,carbon,ash,porcelain][(n>>2&255)%6],
    signal:part.kind==='blade'?0x74ebef:starter?0xffb64b:ion[(n>>>5)%ion.length]};
  const draw=b=>{
    if(['blade','lash','wave','pile','lance'].includes(part.kind))vaneCase(b,style);
    else if(['missile','vertical'].includes(part.kind))crownCase(b,style);
    else if(['shield','orbit','familiar'].includes(part.kind))haloCase(b,style);
    else spanCase(b,style);
  };
  draw(b);
  const mesh=b.mesh(parent);
  mesh.rebuildDetail=draw;
  mesh.name='installed-'+part.id;
  if(style.emitters)mesh.userData.emitters=style.emitters;
  Object.assign(mesh.userData,{hardpoint:part.id,ravenSlot:slot,fieldCasing:true});
  if(!starter){
    mesh.scale.x=.934+(n%13)*.013;
    mesh.scale.y=.965+((n>>>8)%11)*.016;
    mesh.scale.z=.93+((n>>>14)%27)*.009;
  }
  if(slot>=2)mesh.position.z=.047;
  return mesh;
}
