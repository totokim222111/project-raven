// Patrol fleet hulls. `node tools/build_watch.mjs` writes assets/flight/watch/*.bin.
//
// One skinned buffer per family and level. A chassis carries its own legs and
// drive, and each role adds a kit, selected per instance with a bit mask. The
// joint tables here are the ones watch.mjs animates (see engine/src/render/watch-joints.mjs).
import {writeFileSync} from 'node:fs';
import {Forge,coat,occlude,pack} from './watch-forge.mjs';
import {walker,crawler,wing,walkerRole,wingRole} from '../engine/src/render/watch-joints.mjs';

const {frame,steel,paint,accent,lens,glass,rubber,lamp,alloy,trim}=coat;
const bits=(...names)=>names.reduce((n,k)=>n|1<<k,0);
const R=walkerRole,W=wingRole;
const light=bits(R.patrol,R.lead,R.raider),heavy=bits(R.guard,R.hauler,R.marshal,R.battery,R.warden);
const each=fn=>{for(const s of [-1,1])fn(s);};
const v=p=>[p.x,p.y,p.z];
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);

// ---- Digitigrade line unit: narrow waist, high knee, long rifle.
function lightChassis(f){
  const j=walker.map(v);
  f.on(1,()=>{
    f.loft('y',[[-.035,.085,.075],[-.008,.135,.105],[.035,.150,.110],[.058,.105,.085]],frame,{cell:'works',keep:true});
    f.slab([0,-.004,.066],[.066,.090,.026],paint,{rot:[-.16,0,0],top:[1.45,1],keep:true,cell:'plate'});
    f.slab([0,.012,.081],[.012,.052,.009],accent,{rot:[-.16,0,0]});
    f.slab([0,.006,-.066],[.100,.075,.022],trim,{rot:[.34,0,0],top:[1.15,1],cell:'grille'});
    each(s=>{
      f.hinge([s*.082,.020,.008],.034,.020);
      f.slab([s*.131,.018,.010],[.018,.105,.108],paint,{rot:[0,0,s*.20],top:[1,1.18],cell:{all:'clean',0:'hatch',1:'hatch'},keep:true});
      f.slab([s*.142,-.020,.010],[.010,.020,.080],accent,{rot:[0,0,s*.20]});
    });
    f.turned([0,.052,0],[0,1,0],[[0,.052,rubber,'tread'],[.040,.046,rubber,'tread']],{sides:12,keep:true});
  });
  f.on(0,()=>{
    f.loft('y',[[.082,.100,.090,0,-.004],[.122,.158,.142,0,-.002],[.205,.232,.196,0,.006],[.284,.222,.182,0,-.002],[.330,.142,.120,0,-.014]],frame,{cell:'works',keep:true});
    // Layered breast: two raked plates, a split keel and the intake shadow between them.
    each(s=>{
      f.loft('y',[[.126,.052,.030,0,.016],[.190,.098,.060,0,0],[.262,.110,.066,0,-.010],[.300,.086,.046,0,-.026]],paint,
        {at:[s*.066,0,.108],rot:[0,s*.30,0],cell:{1:s<0?'plate':'number',all:'clean'},keep:true});
      f.slab([s*.063,.158,.142],[.050,.030,.018],frame,{rot:[-.10,s*.26,0],cell:'grille'});
      f.slab([s*.080,.300,.050],[.088,.018,.108],trim,{rot:[.20,0,-s*.24],cell:'plate',keep:true});
      f.slab([s*.108,.206,-.006],[.022,.115,.115],trim,{rot:[0,0,-s*.13],top:[1,.8],cell:'plate'});
      f.rod([s*.10,.268,0],[s*.196,.270,0],.032,steel,{sides:10,keep:true});
      f.hose([[s*.040,.092,-.052],[s*.086,.110,-.098],[s*.068,.170,-.104]],.0085,rubber);
      f.hose([[s*.060,.096,.044],[s*.096,.118,.060],[s*.084,.160,.096]],.0062,rubber);
    });
    f.loft('y',[[.112,.024,.030,0,.018],[.180,.034,.044,0,.012],[.268,.026,.028,0,-.010]],accent,{at:[0,0,.128],keep:true});
    f.slab([0,.318,-.010],[.112,.026,.090],trim,{top:[.8,.8]});
    // Drive pack. Its two motors belong to joints 16 and 17.
    f.loft('y',[[.118,.108,.050,0,.010],[.160,.164,.080],[.276,.176,.084],[.322,.120,.056,0,.012]],trim,{at:[0,0,-.122],cell:{0:'grille',all:'plate'},keep:true});
    f.slab([0,.252,-.168],[.060,.080,.018],frame,{cell:'grille'});
    each(s=>f.slab([s*.060,.326,-.118],[.030,.024,.082],accent,{rot:[.18,0,0]}));
    f.rod([-.074,.318,-.140],[-.088,.482,-.176],.0032,steel,{only:1,sides:5});
    f.slab([-.088,.484,-.176],[.008,.012,.008],lamp,{only:1});
  });
  each(s=>f.on(s<0?16:17,()=>{
    const p=j[s<0?16:17];
    f.turned([p[0]-.026,p[1],p[2]],[1,0,0],[[0,.027,steel],[.052,.027,steel]],{sides:10,capCell:'bore'});
    f.loft('z',[[-.092,.066,.066,0,-.004],[-.054,.076,.084],[.006,.064,.072]],paint,{at:p,cell:'plate',keep:true,faces:{0:frame}});
    f.slab([p[0]+s*.036,p[1]+.006,p[2]-.052],[.010,.070,.094],trim,{top:[1,.7]});
    f.nozzle([p[0],p[1]-.006,p[2]-.100],[0,-.05,-1],.030);
  }));
  f.on(12,()=>{
    const [,y,z]=j[12];
    f.turned([0,y-.022,z-.006],[0,1,0],[[0,.030,rubber,'tread'],[.030,.028,rubber]],{sides:10});
    f.loft('z',[[-.050,.056,.036,0,.004],[-.012,.088,.058,0,.006],[.040,.092,.052,0,.002],[.074,.062,.030,0,-.004]],paint,{at:[0,y+.030,z],cell:'plate',keep:true});
    f.slab([0,y+.026,z+.060],[.080,.021,.030],glass,{rot:[.05,0,0],top:[1,.7],keep:true});
    f.slab([0,y+.0265,z+.0765],[.060,.0085,.006],lens,{cut:.001,keep:true});
    f.turned([.021,y+.027,z+.070],[0,0,1],[[0,.012,steel],[.012,.011,lens]],{sides:10,only:1});
    f.slab([0,y+.064,z-.004],[.024,.018,.082],accent,{rot:[-.12,0,0],top:[.5,.7]});
    each(s=>f.slab([s*.048,y+.026,z-.012],[.014,.040,.060],trim,{rot:[0,0,-s*.10],top:[1,.7]}));
  });
  each(s=>{
    const u=s<0?8:10,shoulder=j[u],elbow=j[u+1],wrist=[elbow[0]+s*.002,elbow[1]-.004,elbow[2]+.135];
    f.on(u,()=>{
      f.turned([shoulder[0]-s*.016,shoulder[1],shoulder[2]],[s,0,0],[[0,.040,frame],[.052,.040,steel]],{sides:12,capCell:'bore',keep:true});
      f.loft('y',[[-.052,.046,.092,s*.022,.004],[-.004,.070,.140,s*.012,0],[.044,.074,.146,0,-.004],[.068,.044,.100,-s*.010,-.010]],paint,
        {at:[shoulder[0]+s*.026,shoulder[1]+.020,shoulder[2]],rot:[0,0,-s*.16],cell:{[s<0?2:3]:s<0?'number':'hatch',all:'plate'},keep:true});
      f.slab([shoulder[0]+s*.048,shoulder[1]-.028,shoulder[2]+.004],[.046,.020,.116],accent,{rot:[0,0,-s*.24],keep:true});
      f.limb(shoulder,elbow,[[.10,.044,.050],[.55,.050,.060],[1,.036,.044]],frame,{cell:'works',keep:true});
      f.limb(shoulder,elbow,[[.42,.020,.050],[.92,.014,.044]],trim,{shift:[s*.030,0,0]});
      f.rod([shoulder[0]-s*.012,shoulder[1]-.040,shoulder[2]+.036],[elbow[0]-s*.004,elbow[1]+.018,elbow[2]+.034],.0075,alloy);
    });
    f.on(u+1,()=>{
      f.hinge(elbow,.030,.032,{keep:true});
      f.loft('z',[[-.040,.044,.048],[-.010,.062,.070,0,-.002],[.092,.066,.074,0,-.004],[.128,.050,.054,0,-.002]],paint,
        {at:elbow,cell:{[s<0?2:3]:'plate',1:'band',all:'clean'},faces:{0:frame},keep:true});
      f.slab([elbow[0]+s*.034,elbow[1]+.004,elbow[2]+.040],[.012,.050,.100],trim,{top:[1,.8]});
      f.rod([elbow[0]-s*.026,elbow[1]-.030,elbow[2]+.016],[wrist[0]-s*.020,wrist[1]-.026,wrist[2]],.0065,alloy);
      f.slab(wrist,[.040,.046,.030],frame,{cell:'works'});
    });
    legs(f,j,s);
  });
}
function legs(f,j,s){
  const h=s<0?2:5,hip=j[h],knee=j[h+1],ankle=j[h+2];
  f.on(h,()=>{
    f.limb(hip,knee,[[-.02,.056,.066],[.50,.058,.076],[1,.042,.050]],frame,{cell:'works',keep:true});
    f.limb(hip,knee,[[.02,.040,.082,0,.004],[.36,.062,.108,0,.004],[.78,.056,.090,0,.004],[.95,.036,.054,0,.002]],paint,
      {shift:[s*.016,.010,.012],cell:{[s<0?2:3]:'plate',1:'plate',all:'clean'},keep:true});
    f.limb(hip,knee,[[.30,.022,.012],[.80,.014,.010]],accent,{shift:[s*.018,.012,.0665]});
    f.rod([hip[0]-s*.026,hip[1]-.026,hip[2]-.030],[knee[0]-s*.020,knee[1]+.016,knee[2]-.040],.009,alloy);
  });
  f.on(h+1,()=>{
    f.hinge(knee,.036,.036,{keep:true});
    f.slab([knee[0],knee[1]+.004,knee[2]+.034],[.054,.066,.024],trim,{rot:[.18,0,0],top:[.72,.8],keep:true});
    f.limb(knee,ankle,[[.02,.044,.048],[.40,.046,.060],[1,.034,.040]],frame,{cell:'works',keep:true});
    f.limb(knee,ankle,[[.14,.046,.050,0,.018],[.36,.064,.074,0,.018],[.72,.056,.058,0,.014],[.92,.036,.036,0,.010]],paint,{cell:{1:'plate',[s<0?2:3]:'grille',all:'clean'},keep:true});
    // Calf motor sits behind the shin, clear of the joint.
    const c=mix(knee,ankle,.40);
    f.loft('y',[[-.044,.044,.034],[-.010,.056,.050],[.046,.040,.032]],trim,{at:[c[0]+s*.004,c[1],c[2]-.048],rot:[-.24,0,0],cell:'grille'});
    f.nozzle([c[0]+s*.004,c[1]-.052,c[2]-.062],[0,-1,-.36],.0195);
    f.rod([knee[0]-s*.022,knee[1]-.026,knee[2]+.020],[ankle[0]-s*.014,ankle[1]+.030,ankle[2]+.024],.0068,alloy);
  });
  f.on(h+2,()=>{
    const x=ankle[0],y=ankle[1],z=ankle[2],toe=[x+s*.004,-.462,z+.074];
    f.hinge(ankle,.026,.030,{keep:true});
    f.limb(ankle,toe,[[0,.036,.042],[.5,.044,.048],[1,.052,.036]],frame,{cell:'works',keep:true});
    f.limb(ankle,toe,[[.16,.044,.026],[.80,.058,.030]],paint,{shift:[0,.008,.020],keep:true,cell:'plate'});
    each(k=>{
      f.loft('z',[[-.030,.030,.034,0,0],[.030,.038,.038,k*.004,-.002],[.090,.026,.018,k*.010,-.010]],trim,{at:[toe[0]+k*.026,-.4785,toe[2]+.010],rot:[0,k*.10,0],faces:{0:rubber},cell:'clean',keep:true});
      f.slab([toe[0]+k*.030,-.4925,toe[2]+.030],[.036,.013,.100],rubber,{cell:'tread'});
    });
    f.loft('z',[[-.066,.024,.020,0,-.006],[-.010,.040,.036]],steel,{at:[toe[0],-.480,toe[2]-.026],keep:true});
  });
}

// ---- Plantigrade hauler: slab shoulders, planted stance, armour outside the frame.
function heavyChassis(f){
  const j=crawler.map(v);
  f.on(1,()=>{
    f.loft('y',[[-.070,.120,.110],[-.030,.210,.150],[.028,.220,.156],[.060,.160,.120]],frame,{cell:'works',keep:true});
    f.slab([0,-.034,.088],[.104,.120,.034],paint,{rot:[-.14,0,0],top:[1.35,1],cell:'hazard',keep:true});
    f.slab([0,-.020,-.090],[.140,.100,.030],trim,{rot:[.26,0,0],cell:'grille',keep:true});
    each(s=>{
      f.hinge([s*.128,-.012,.004],.050,.030);
      f.slab([s*.196,-.018,.006],[.026,.130,.156],paint,{rot:[0,0,s*.22],top:[1,1.14],cell:{all:'clean',0:'plate',1:'plate'},keep:true});
      f.slab([s*.212,-.060,.006],[.014,.026,.110],accent,{rot:[0,0,s*.22]});
    });
    f.turned([0,.050,0],[0,1,0],[[0,.086,rubber,'tread'],[.040,.078,rubber,'tread']],{sides:14,keep:true});
  });
  f.on(0,()=>{
    f.loft('y',[[.076,.180,.150],[.120,.250,.206,0,.004],[.226,.330,.262,0,.006],[.322,.314,.246,0,-.006],[.372,.200,.166,0,-.018]],frame,{cell:'works',keep:true});
    // A sloped glacis with a keel. The two cheek plates leave a dark cooling gap.
    f.loft('y',[[.108,.120,.040,0,.020],[.180,.186,.070,0,.012],[.268,.196,.070,0,-.004],[.316,.150,.040,0,-.026]],paint,{at:[0,0,.142],cell:{1:'hatch',all:'clean'},keep:true});
    each(s=>{
      f.loft('y',[[.124,.048,.070,s*.004,.020],[.196,.084,.100],[.292,.090,.104,0,-.008],[.340,.058,.070,0,-.024]],paint,{at:[s*.140,0,.094],rot:[0,s*.36,0],cell:{1:'plate',all:'clean'},keep:true});
      f.slab([s*.116,.150,.158],[.052,.036,.022],frame,{rot:[-.08,s*.3,0],cell:'grille'});
      f.slab([s*.126,.344,.040],[.120,.024,.150],trim,{rot:[.16,0,-s*.20],cell:'plate',keep:true});
      f.slab([s*.168,.226,-.030],[.026,.150,.150],trim,{rot:[0,0,-s*.10],cell:'grille'});
      f.rod([s*.14,.262,-.004],[s*.262,.262,-.004],.046,steel,{sides:12,keep:true});
      f.hose([[s*.070,.090,-.070],[s*.140,.110,-.130],[s*.116,.196,-.130]],.012,rubber);
      f.hose([[s*.100,.084,.050],[s*.150,.104,.090],[s*.134,.166,.130]],.010,rubber);
    });
    f.slab([0,.146,.190],[.046,.060,.018],accent,{top:[1.3,1]});
    f.loft('y',[[.096,.170,.060,0,.014],[.144,.240,.110],[.300,.250,.116],[.356,.180,.080,0,.014]],trim,{at:[0,0,-.158],cell:{0:'grille',all:'plate'},keep:true});
    f.slab([0,.236,-.222],[.080,.120,.024],frame,{cell:'grille'});
    each(s=>{f.slab([s*.082,.364,-.150],[.044,.034,.110],accent,{rot:[.16,0,0]});f.turned([s*.082,.352,-.200],[0,.7,-.7],[[0,.016,steel],[.034,.018,frame]],{sides:8});});
  });
  each(s=>f.on(s<0?16:17,()=>{
    const p=j[s<0?16:17];
    f.turned([p[0]-.036,p[1],p[2]],[1,0,0],[[0,.036,steel],[.072,.036,steel]],{sides:12,capCell:'bore'});
    f.loft('z',[[-.112,.090,.092,0,-.006],[-.064,.108,.120],[.010,.088,.100]],paint,{at:p,cell:'plate',keep:true,faces:{0:frame}});
    f.slab([p[0]+s*.052,p[1]+.008,p[2]-.060],[.014,.100,.120],trim,{top:[1,.72]});
    f.nozzle([p[0],p[1]-.008,p[2]-.120],[0,-.05,-1],.041);
  }));
  f.on(12,()=>{
    const [,y,z]=j[12];
    f.turned([0,y-.020,z-.010],[0,1,0],[[0,.046,rubber,'tread'],[.026,.044,rubber]],{sides:12});
    f.loft('z',[[-.056,.090,.040,0,.002],[-.014,.130,.060,0,.004],[.036,.126,.054],[.070,.090,.032,0,-.006]],paint,{at:[0,y+.026,z],cell:'plate',keep:true});
    f.slab([0,y+.020,z+.060],[.108,.022,.030],glass,{top:[1,.7],keep:true});
    f.slab([0,y+.020,z+.0755],[.084,.0085,.006],lens,{cut:.001,keep:true});
    each(s=>f.slab([s*.068,y+.026,z-.010],[.020,.050,.080],trim,{rot:[0,0,-s*.1],top:[1,.7]}));
  });
  each(s=>{
    const u=s<0?8:10,shoulder=j[u],elbow=j[u+1];
    f.on(u,()=>{
      f.turned([shoulder[0]-s*.022,shoulder[1],shoulder[2]],[s,0,0],[[0,.058,frame],[.072,.058,steel]],{sides:14,capCell:'bore',keep:true});
      f.loft('y',[[-.070,.060,.130,s*.030,.004],[-.010,.096,.196,s*.018],[.052,.104,.204,0,-.004],[.084,.066,.146,-s*.014,-.010]],paint,
        {at:[shoulder[0]+s*.032,shoulder[1]+.024,shoulder[2]],rot:[0,0,-s*.12],cell:{[s<0?2:3]:s<0?'plate':'number',1:'plate',all:'clean'},keep:true});
      f.slab([shoulder[0]+s*.066,shoulder[1]-.044,shoulder[2]],[.060,.028,.160],accent,{rot:[0,0,-s*.20],keep:true});
      f.limb(shoulder,elbow,[[.10,.066,.074],[.55,.076,.088],[1,.054,.064]],frame,{cell:'works',keep:true});
      f.rod([shoulder[0]-s*.016,shoulder[1]-.056,shoulder[2]+.052],[elbow[0]-s*.004,elbow[1]+.026,elbow[2]+.050],.011,alloy);
    });
    f.on(u+1,()=>{
      f.hinge(elbow,.044,.046,{keep:true});
      f.loft('z',[[-.052,.066,.072],[-.010,.094,.104,0,-.002],[.104,.098,.108,0,-.006],[.146,.074,.078,0,-.004]],paint,
        {at:elbow,cell:{[s<0?2:3]:'plate',1:'band',all:'clean'},faces:{0:frame},keep:true});
      f.slab([elbow[0]+s*.050,elbow[1]+.004,elbow[2]+.044],[.016,.072,.124],trim,{top:[1,.82]});
      f.slab([elbow[0],elbow[1]-.004,elbow[2]+.152],[.060,.066,.036],frame,{cell:'works'});
    });
    const h=s<0?2:5,hip=j[h],knee=j[h+1],ankle=j[h+2];
    f.on(h,()=>{
      f.limb(hip,knee,[[-.02,.080,.094],[.55,.086,.100],[1,.064,.072]],frame,{cell:'works',keep:true});
      f.limb(hip,knee,[[.02,.060,.120,0,.004],[.34,.094,.160,0,.006],[.80,.088,.136,0,.006],[.98,.056,.082,0,.004]],paint,
        {shift:[s*.018,.004,.010],cell:{1:'plate',[s<0?2:3]:'hatch',all:'clean'},keep:true});
      f.rod([hip[0]-s*.036,hip[1]-.040,hip[2]-.052],[knee[0]-s*.030,knee[1]+.024,knee[2]-.046],.013,alloy);
    });
    f.on(h+1,()=>{
      f.hinge(knee,.050,.052,{keep:true});
      f.loft('y',[[-.050,.054,.026,0,.002],[-.004,.086,.044],[.046,.062,.028,0,-.006]],accent,{at:[knee[0],knee[1],knee[2]+.050],keep:true,cell:'clean'});
      f.limb(knee,ankle,[[.02,.066,.072],[.5,.076,.088],[1,.056,.062]],frame,{cell:'works',keep:true});
      f.limb(knee,ankle,[[.16,.070,.078,0,.020],[.42,.110,.126,0,.014],[.86,.116,.120,0,.008],[1.06,.082,.082,0,.004]],paint,{cell:{1:'plate',[s<0?2:3]:'plate',all:'clean'},keep:true});
      const c=mix(knee,ankle,.52);
      f.loft('y',[[-.060,.066,.050],[-.010,.086,.072],[.064,.060,.044]],trim,{at:[c[0],c[1],c[2]-.082],rot:[-.16,0,0],cell:'grille',keep:true});
      f.nozzle([c[0],c[1]-.068,c[2]-.092],[0,-1,-.28],.0275);
      each(k=>f.rod([knee[0]+k*.038,knee[1]-.034,knee[2]+.044],[ankle[0]+k*.034,ankle[1]+.024,ankle[2]+.048],.0085,alloy));
    });
    f.on(h+2,()=>{
      const [x,y,z]=ankle;
      f.hinge(ankle,.036,.046,{keep:true});
      f.loft('y',[[-.468,.150,.226,0,.018],[-.430,.142,.212,0,.014],[-.396,.090,.130,0,0]],trim,{at:[x,0,z],cell:{1:'hazard',all:'clean'},keep:true});
      f.slab([x,-.484,z+.018],[.158,.026,.236],rubber,{cell:'tread',keep:true});
      each(k=>f.slab([x+k*.044,-.470,z+.136],[.060,.046,.050],steel,{rot:[.24,0,0],top:[.9,.6]}));
      f.slab([x,-.470,z-.106],[.080,.040,.040],steel,{rot:[-.2,0,0]});
      each(k=>f.rod([x+k*.050,y+.016,z-.040],[x+k*.052,-.436,z-.074],.009,alloy));
    });
  });
}

// ---- Role kits
function rifle(f,at,length,bore,big=false){
  // The slide (joint 15) carries everything that jumps back when the weapon fires.
  const [x,y,z]=at,k=big?1.4:1;
  f.on(9,()=>{
    f.loft('z',[[-.030,.040*k,.056*k],[.010,.052*k,.072*k],[.110*k,.050*k,.066*k],[.150*k,.036*k,.046*k]],frame,{at,cell:'works',keep:true});
    f.slab([x,y+.040*k,z+.046*k],[.028*k,.020*k,.124*k],paint,{cell:'clean'});
    f.slab([x,y-.056*k,z+.050*k],[.028*k,.068*k,.048*k],accent,{rot:[-.18,0,0],top:[1,1.15],cell:'clean'});
    f.slab([x-.028*k,y+.004,z+.070*k],[.008,.026*k,.050*k],alloy);
  });
  f.on(15,()=>{
    f.turned([x,y,z+.120*k],[0,0,1],[[0,bore*1.9,steel],[length*.34,bore*1.9,steel],[length*.36,bore*1.15,frame],[length*.80,bore,steel],[length*.81,bore*1.75,alloy],
      [length,bore*1.75,alloy],[length,bore*.95,frame],[length*.93,bore*.8,frame]],{sides:12,keep:true,inside:[6],end:0});
    f.slab([x,y+bore*2.2,z+.120*k+length*.20],[bore*1.5,bore*1.2,length*.34],trim);
  });
}
function kits(f){
  const l=walker.map(v),h=crawler.map(v);
  // Harbour patrol: single rifle, buckler and a searchlight.
  f.kit(bits(R.patrol),()=>{
    rifle(f,[l[9][0]-.002,l[9][1]-.006,l[9][2]+.128],.150,.0092);
    f.on(11,()=>{
      f.loft('y',[[-.088,.018,.070,0,.010],[-.030,.022,.116],[.060,.022,.122],[.092,.016,.080,0,-.006]],paint,{at:[l[11][0]+.052,l[11][1],l[11][2]+.066],cell:{3:'hazard',all:'clean'},keep:true});
      claw(f,l[11],1);
    });
    f.on(13,()=>{f.slab([-.112,.356,-.050],[.056,.034,.072],trim);f.turned([-.112,.360,-.020],[0,0,1],[[0,.022,steel],[.030,.026,steel],[.030,.020,frame],[.020,.018,lens]],{sides:12,inside:[2],end:0});});
    f.on(14,()=>{f.slab([.112,.352,-.060],[.052,.030,.080],trim,{cell:'plate',keep:true});});
  });
  // Squad leader: crest, heavy repeater, two missile cells.
  f.kit(bits(R.lead),()=>{
    rifle(f,[l[9][0]-.002,l[9][1]-.004,l[9][2]+.126],.176,.0132,true);
    f.on(12,()=>{
      each(s=>f.loft('y',[[0,.012,.056],[.050,.010,.040,s*.012,-.024],[.112,.004,.014,s*.030,-.056]],accent,{at:[s*.040,l[12][1]+.044,l[12][2]-.008],keep:true}));
      f.loft('y',[[0,.012,.044],[.066,.004,.012,0,-.026]],trim,{at:[0,l[12][1]+.064,l[12][2]+.026],keep:true});
    });
    f.on(11,()=>{blade(f,[l[11][0]+.046,l[11][1]-.004,l[11][2]+.050],1);claw(f,l[11],1);});
    for(const s of [-1,1])f.on(s<0?13:14,()=>pod(f,[s*.128,.374,-.040],[.092,.078,.140],2,2,.0165));
    f.on(0,()=>f.turned([0,.258,.136],[0,0,1],[[0,.017,steel],[.014,.016,steel],[.014,.011,frame],[.007,.0105,lamp]],{sides:10,inside:[2],end:0,keep:true}));
  });
  // Jail-broken raider: bare frame, one oversized shear, mismatched plates.
  f.kit(bits(R.raider),()=>{
    f.on(11,()=>{
      const [x,y,z]=l[11];
      f.loft('z',[[0,.050,.090],[.090,.060,.100],[.130,.030,.070]],trim,{at:[x+.004,y,z+.090],cell:'hazard',keep:true});
      each(k=>f.loft('z',[[0,.018,.060,0,k*.018],[.110,.016,.052,0,k*.048],[.230,.006,.012,0,k*.010]],alloy,{at:[x+.004,y,z+.190],keep:true}));
    });
    rifle(f,[l[9][0]-.002,l[9][1]-.006,l[9][2]+.124],.112,.0185,true);
    f.on(12,()=>{
      f.loft('y',[[0,.010,.052],[.058,.008,.034,-.004,-.018],[.140,.003,.008,-.022,-.050]],accent,{at:[-.044,l[12][1]+.040,l[12][2]],keep:true});
      f.slab([.024,l[12][1]+.028,l[12][2]+.080],[.026,.026,.010],lamp,{keep:true});
    });
    f.on(8,()=>{for(let i=0;i<4;i++)f.loft('y',[[0,.026,.030],[.044,.016,.018,-.012,0],[.098-.012*i,.003,.003,-.034,0]],steel,{at:[-.226-.012*(i%2),.342,.050-.034*i],keep:i<2});});
    f.on(14,()=>pod(f,[.130,.366,-.048],[.086,.064,.120],3,1,.0150));
    f.on(0,()=>each(s=>f.slab([s*.066,.238,.1415],[.058,.008,.006],accent,{rot:[0,s*.30,s*.50]})));
  });
  // Gate warden and its captain: tower shield and a sleeve cannon.
  f.kit(bits(R.guard,R.warden),()=>{
    cannon(f,h,.190,.027);
    f.on(11,()=>shield(f,h[11]));
    f.on(13,()=>{f.slab([-.150,.396,-.060],[.100,.050,.130],trim,{cell:'plate',keep:true});});
    f.on(14,()=>{f.slab([.150,.396,-.060],[.100,.050,.130],trim,{cell:'plate',keep:true});});
  });
  f.kit(bits(R.warden),()=>{
    // A halo mast behind the head and candle-like stacks: visible from any side.
    f.on(12,()=>each(s=>f.loft('y',[[0,.016,.060],[.060,.012,.040,s*.024,-.014],[.112,.004,.010,s*.062,-.034]],accent,{at:[s*.060,h[12][1]+.036,h[12][2]-.010],keep:true})));
    f.on(0,()=>{
      for(let i=0;i<9;i++){const a=(i-4)*.36,x=Math.sin(a)*.128,y=.368+Math.cos(a)*.128;f.slab([x,y,-.150],[.040,.014,.018],accent,{rot:[0,0,-a],keep:i%2===0});if(i%2===0)f.slab([x,y,-.138],[.018,.007,.006],lamp,{rot:[0,0,-a],keep:true});}
    });
  });
  // Dock hauler: gantry boom and a grab in place of the shield.
  f.kit(bits(R.hauler),()=>{
    cannon(f,h,.150,.022);
    f.on(14,()=>{
      f.turned([.150,.372,-.070],[0,1,0],[[0,.050,steel],[.040,.046,frame]],{sides:12,keep:true});
      f.loft('z',[[-.110,.044,.056],[.060,.050,.060,0,.030],[.260,.030,.036,0,.070]],accent,{at:[.150,.424,-.060],cell:{all:'hazard',0:'works',1:'works'},keep:true});
      f.slab([.150,.426,-.200],[.080,.070,.060],steel,{cell:'works',keep:true});
      f.turned([.132,.500,.196],[1,0,0],[[0,.026,alloy],[.036,.026,alloy]],{sides:12,capCell:'bore'});
      f.rod([.150,.496,.200],[.150,.400,.206],.004,rubber,{sides:5});
      f.slab([.150,.386,.206],[.036,.030,.030],accent);
    });
    f.on(13,()=>{f.turned([-.150,.372,-.070],[0,1,0],[[0,.052,trim],[.074,.052,trim],[.084,.036,steel]],{sides:12,keep:true});f.slab([-.150,.466,-.070],[.020,.020,.020],lamp,{keep:true});});
    f.on(11,()=>{
      const [x,y,z]=h[11];
      f.turned([x,y,z+.140],[0,0,1],[[0,.052,steel],[.040,.058,accent],[.060,.046,steel]],{sides:12,capCell:'bore',keep:true});
      for(let i=0;i<3;i++){const a=i*Math.PI*2/3+.5,c=Math.cos(a),s=Math.sin(a);
        f.limb([x+c*.044,y+s*.044,z+.190],[x+c*.090,y+s*.090,z+.262],[[0,.036,.036],[1,.030,.030]],steel,{keep:true});
        f.limb([x+c*.090,y+s*.090,z+.256],[x+c*.022,y+s*.022,z+.350],[[0,.030,.034],[1,.010,.012]],accent,{keep:true});}
    });
  });
  // Harbour marshal: twin launch boxes, command crest, belted cannon.
  f.kit(bits(R.marshal),()=>{
    cannon(f,h,.170,.031);
    for(const s of [-1,1])f.on(s<0?13:14,()=>pod(f,[s*.166,.420,-.050],[.134,.110,.190],3,2,.0185));
    f.on(12,()=>{f.loft('y',[[0,.018,.080],[.050,.014,.060,0,-.018],[.116,.005,.016,0,-.056]],accent,{at:[0,h[12][1]+.050,h[12][2]],keep:true});});
    f.on(11,()=>{
      const [x,y,z]=h[11];
      f.loft('z',[[0,.060,.092],[.050,.080,.110],[.110,.064,.094]],trim,{at:[x,y,z+.150],cell:'plate',keep:true});
      each(k=>f.turned([x,y+k*.024,z+.250],[0,0,1],[[0,.022,steel],[.110,.017,steel],[.110,.012,frame],[.090,.010,frame]],{sides:10,keep:true,inside:[2],end:0}));
    });
  });
  // Artillery: two long rails over the shoulders and a recoil spade behind.
  f.kit(bits(R.battery),()=>{
    for(const s of [-1,1])f.on(s<0?13:14,()=>{
      f.turned([s*.150-.040,.392,-.060],[1,0,0],[[0,.046,steel],[.080,.046,steel]],{sides:12,capCell:'bore',keep:true});
      f.loft('z',[[-.190,.070,.076],[-.120,.092,.104],[.050,.090,.096],[.090,.064,.070]],paint,{at:[s*.150,.428,-.040],cell:{1:'plate',[s<0?2:3]:'hazard',all:'clean'},keep:true});
      each(k=>f.slab([s*.150+k*.026,.430,.170],[.022,.058,.300],k*s>0?trim:steel,{top:[1,.94],cell:'clean',keep:true}));
      f.slab([s*.150,.430,.150],[.016,.020,.240],lens,{keep:true,cut:.001});
      f.slab([s*.150,.430,.312],[.088,.074,.030],accent,{keep:true});
    });
    cannon(f,h,.110,.022);
    f.on(11,()=>{const [x,y,z]=h[11];f.loft('z',[[0,.070,.070],[.080,.086,.086],[.130,.050,.050]],trim,{at:[x,y,z+.140],cell:'grille',keep:true});f.turned([x,y,z+.266],[0,0,1],[[0,.034,steel],[.020,.040,alloy],[.020,.028,frame],[.010,.024,lens]],{sides:12,inside:[2],end:0});});
    f.on(1,()=>f.limb([0,-.050,-.080],[0,-.400,-.250],[[0,.060,.050],[.7,.050,.044],[1,.120,.026]],steel,{cell:'works',keep:true}));
  });
  // Fixed installation. Not a pilot at all: a tripod mast, core and turning array.
  f.kit(bits(R.fixture),()=>{
    f.on(1,()=>{
      f.loft('y',[[-.500,.440,.440,0,0,.29],[-.452,.420,.420,0,0,.29],[-.410,.290,.290,0,0,.29]],frame,{cell:'plate',keep:true});
      f.loft('y',[[-.412,.230,.230,0,0,.29],[-.330,.190,.190,0,0,.29],[-.300,.120,.120,0,0,.29]],paint,{cell:'hatch',keep:true});
    });
    f.on(0,()=>{
      f.turned([0,-.310,0],[0,1,0],[[0,.056,steel],[.050,.050,frame],[.060,.062,trim],[.110,.062,trim],[.120,.044,lens],[.330,.044,lens],[.340,.062,trim],[.390,.062,trim],[.400,.040,steel],[.520,.034,steel]],{sides:14,keep:true});
      for(let i=0;i<3;i++){const a=i*Math.PI*2/3,c=Math.cos(a),s=Math.sin(a);
        f.limb([c*.190,-.440,s*.190],[c*.088,.110,s*.088],[[0,.054,.060],[.5,.040,.046],[1,.034,.038]],paint,{cell:'band',keep:true});
        f.slab([c*.204,-.452,s*.204],[.090,.050,.090],accent,{rot:[0,-a,0],keep:true,cell:'hazard'});
        f.limb([c*.150,-.180,s*.150],[c*.060,-.180,s*.060],[[0,.026,.026],[1,.022,.022]],steel);}
      f.slab([0,.092,0],[.200,.030,.200],trim,{rot:[0,.52,0],keep:true});
    });
    f.on(12,()=>{
      for(let i=0;i<8;i++){const a=i*Math.PI/4;f.slab([Math.sin(a)*.172,.236,Math.cos(a)*.172],[.112,.050,.024],i%2?paint:trim,{rot:[.18,a,0],cell:i%2?'plate':'grille',keep:true});
        if(i%2)f.slab([Math.sin(a)*.188,.236,Math.cos(a)*.188],[.070,.012,.008],lens,{rot:[.18,a,0],keep:true});}
      for(let i=0;i<4;i++){const a=i*Math.PI/2;f.rod([0,.214,0],[Math.sin(a)*.168,.232,Math.cos(a)*.168],.012,steel,{sides:5});}
      f.turned([0,.180,0],[0,1,0],[[0,.050,steel],[.080,.046,frame],[.100,.020,steel],[.290,.008,steel]],{sides:10,keep:true});
      f.slab([0,.476,0],[.020,.020,.020],lamp,{keep:true});
    });
  });
}
function claw(f,elbow,s){
  const [x,y,z]=elbow;
  each(k=>f.loft('z',[[0,.018,.022],[.034,.020,.020,k*.004,0],[.074,.007,.010,-k*.006,-.004]],steel,{at:[x+k*.014,y-.004,z+.148]}));
  f.loft('z',[[0,.022,.016],[.050,.008,.008,0,.012]],steel,{at:[x,y-.026,z+.146]});
}
function blade(f,at,s){
  f.loft('z',[[-.040,.022,.050],[.030,.030,.062],[.080,.020,.050]],trim,{at,cell:'plate',keep:true});
  f.loft('z',[[.060,.010,.046,0,0],[.190,.008,.040,0,-.006],[.268,.002,.006,0,-.024]],alloy,{at,keep:true,cap:.001});
  f.loft('z',[[.070,.013,.007,0,-.022],[.185,.010,.006,0,-.025]],accent,{at,keep:true,cap:.001});
}
function pod(f,at,size,cols,rows,r){
  const [w,h,d]=size;
  f.slab([at[0],at[1]-h*.5-.012,at[2]],[w*.44,.032,d*.42],frame,{cell:'works'});
  f.slab(at,size,paint,{cut:.012,cell:{all:'plate',3:'band',0:'hatch',1:'hatch'},keep:true});
  f.slab([at[0],at[1],at[2]+d*.5+.004],[w*.90,h*.86,.012],frame,{keep:true});
  for(let i=0;i<cols;i++)for(let k=0;k<rows;k++){
    const x=at[0]+(i-(cols-1)/2)*w*.86/cols,y=at[1]+(k-(rows-1)/2)*h*.82/rows;
    f.turned([x,y,at[2]+d*.5+.006],[0,0,1],[[0,r*1.05,steel],[.010,r*1.08,alloy],[.010,r*.82,frame],[.002,r*.62,accent],[.006,r*.10,accent]],{sides:10,inside:[2],end:0,only:1,keep:true});
  }
}
function cannon(f,h,length,bore){
  const [x,y,z]=h[9];
  f.on(9,()=>{
    f.loft('z',[[0,.084,.096],[.036,.106,.122],[.110,.098,.112],[.140,.070,.080]],frame,{at:[x,y-.004,z+.140],cell:'works',keep:true});
    f.slab([x,y+.060,z+.196],[.060,.026,.110],accent,{cell:'hazard'});
    f.turned([x+.030,y-.066,z+.180],[-1,0,0],[[0,.038,trim],[.060,.038,trim]],{sides:12,capCell:'bore'});
  });
  f.on(15,()=>f.turned([x,y-.004,z+.250],[0,0,1],[[0,bore*1.62,steel],[length*.30,bore*1.62,steel],[length*.34,bore*1.18,frame],[length*.72,bore*1.12,steel],[length*.74,bore*1.60,alloy],
    [length,bore*1.60,alloy],[length,bore,frame],[length*.80,bore*.86,frame]],{sides:14,keep:true,inside:[6],end:0}));
}
function shield(f,[x,y,z]){
  const at=[x+.070,y-.040,z+.120];
  f.slab([x+.044,y,z+.100],[.040,.060,.090],steel,{cell:'works',keep:true});
  f.loft('y',[[-.250,.030,.096,0,.028],[-.180,.042,.176,0,.010],[.110,.046,.206],[.210,.034,.140,-.010,-.020]],paint,{at,rot:[0,.12,-.05],cell:{3:'hatch',1:'plate',all:'clean'},keep:true});
  f.loft('y',[[-.140,.012,.150],[-.040,.014,.176],[-.006,.012,.176]],accent,{at:[at[0]+.022,at[1]+.150,at[2]],rot:[0,.12,-.05],cell:{3:'hazard',all:'clean'},keep:true});
  each(k=>f.slab([at[0]+.024,at[1]-.076,at[2]+k*.050],[.012,.150,.018],trim,{rot:[0,.12,-.05]}));
  f.slab([at[0]+.022,at[1]+.176,at[2]+.012],[.014,.018,.070],glass,{rot:[0,.12,-.05],keep:true});
}

// ---- Airborne family. The pods, fans and tail planes are separate joints.
function flyer(f){
  const j=wing.map(v),gull=bits(W.gull),cutter=bits(W.cutter),courier=bits(W.courier),buoy=bits(W.buoy);
  f.on(0,()=>{
    f.loft('z',[[-.250,.050,.046,0,.004],[-.160,.098,.086],[.030,.118,.100],[.180,.092,.080,0,-.006],[.250,.052,.050,0,-.014]],frame,{cell:'works',keep:true});
    f.loft('z',[[-.170,.086,.040],[-.040,.112,.056,0,.004],[.110,.100,.050,0,.002],[.212,.056,.026,0,-.010]],paint,{at:[0,.040,0],cell:{1:'number',all:'plate'},keep:true});
    f.slab([0,.074,-.060],[.026,.030,.130],accent,{rot:[-.08,0,0],top:[.5,.7]});
    each(s=>{
      f.slab([s*.058,.004,.040],[.022,.056,.150],trim,{rot:[0,s*.08,0],cell:'grille',keep:true});
      f.nozzle([s*.034,.002,-.258],[0,0,-1],.0215);
      f.rod([s*.040,.020,-.010],[j[s<0?2:4][0]-s*.060,j[s<0?2:4][1],j[s<0?2:4][2]],.017,steel,{sides:8,keep:true});
      f.rod([s*.040,-.006,-.060],[j[s<0?2:4][0]-s*.052,j[s<0?2:4][1]-.014,j[s<0?2:4][2]-.040],.008,alloy);
    });
  });
  f.on(1,()=>{
    const [,y,z]=j[1];
    f.turned([0,y+.034,z-.014],[0,1,0],[[0,.030,steel],[.022,.026,rubber,'tread']],{sides:10});
    f.loft('z',[[-.050,.044,.044],[-.010,.070,.068],[.036,.066,.060],[.056,.048,.044]],paint,{at:[0,y,z],cell:'plate',keep:true});
    f.turned([0,y,z+.052],[0,0,1],[[0,.028,steel],[.016,.029,frame],[.016,.021,frame],[.008,.018,lens],[.012,.004,lens]],{sides:14,inside:[2],end:0,keep:true});
    f.slab([.026,y+.024,z+.054],[.012,.010,.010],lamp,{only:1});
  });
  each(s=>{
    const p=j[s<0?2:4],r=.088;
    f.on(s<0?2:4,()=>{
      // Hollow duct with a chamfered lip. The compressor below it is another joint.
      f.turned([p[0],p[1]-.036,p[2]],[0,1,0],[[0,r*.94,frame],[.010,r*1.05,paint,'clean'],[.052,r*1.10,paint,'clean'],[.070,r*1.02,trim],[.070,r*.90,frame],[.004,r*.84,frame]],{sides:20,start:0,end:0,inside:[4],keep:true});
      f.slab([p[0]+s*r*1.02,p[1]-.004,p[2]],[.030,.054,.092],trim,{top:[.8,.8],cell:'hatch',keep:true});
      f.slab([p[0]+s*r*1.16,p[1]-.002,p[2]+.012],[.006,.014,.040],lamp);
      f.nozzle([p[0],p[1]-.010,p[2]-r*1.04],[0,-.05,-1],.0165);
      for(let i=0;i<3;i++){const a=i*Math.PI*2/3+.3;f.limb([p[0],p[1]-.024,p[2]],[p[0]+Math.sin(a)*r*.92,p[1]-.024,p[2]+Math.cos(a)*r*.92],[[0,.010,.016],[1,.010,.016]],steel);}
    });
    f.on(s<0?3:5,()=>{
      f.turned([p[0],p[1]-.020,p[2]],[0,1,0],[[0,.020,steel],[.034,.018,steel],[.048,.004,accent]],{sides:10,keep:true});
      for(let i=0;i<6;i++){const a=i*Math.PI/3;f.slab([p[0]+Math.sin(a)*r*.52,p[1]+.004,p[2]+Math.cos(a)*r*.52],[.026,.004,r*.70],alloy,{rot:[0,a,s*.55],keep:i%2===0,cut:.001});}
    });
    f.on(s<0?7:8,()=>{
      const q=j[s<0?7:8];
      f.kit(gull,()=>{
        // Cranked gull wing, light tips.
        f.limb(q,[q[0]+s*.118,q[1]+.020,q[2]-.060],[[0,.120,.016],[1,.088,.012]],paint,{keep:true,cell:'band',basisLift:1});
        f.limb([q[0]+s*.112,q[1]+.020,q[2]-.058],[q[0]+s*.176,q[1]-.036,q[2]-.140],[[0,.086,.012],[1,.030,.005]],trim,{keep:true});
      });
      f.kit(cutter,()=>{
        // Forward-swept shear blades and a fence at the root.
        f.limb(q,[q[0]+s*.170,q[1]-.026,q[2]+.170],[[0,.110,.018],[.55,.070,.014],[1,.010,.004]],paint,{keep:true,cell:'band'});
        f.limb([q[0]+s*.012,q[1]-.004,q[2]+.050],[q[0]+s*.172,q[1]-.028,q[2]+.184],[[0,.016,.007],[1,.004,.003]],alloy,{keep:true});
        f.slab([q[0]+s*.026,q[1]+.030,q[2]-.030],[.008,.060,.100],accent,{rot:[0,0,s*.2],top:[1,.5],keep:true});
      });
      f.kit(courier|buoy,()=>f.slab([q[0]+s*.030,q[1],q[2]-.004],[.066,.020,.080],trim,{keep:true}));
    });
  });
  f.on(9,()=>{
    const [,y,z]=j[9];
    f.loft('z',[[-.110,.024,.024,0,.006],[0,.048,.040]],frame,{at:[0,y,z],cell:'works',keep:true});
    each(s=>{
      f.kit(gull|courier,()=>f.loft('y',[[0,.010,.082],[.060,.009,.062,s*.030,-.024],[.110,.004,.030,s*.052,-.050]],paint,{at:[s*.016,y+.006,z-.060],cell:'plate',keep:true}));
      f.kit(cutter,()=>{
        f.loft('y',[[0,.012,.100],[.080,.009,.060,s*.010,-.040],[.140,.004,.022,s*.018,-.080]],accent,{at:[s*.030,y+.006,z-.050],keep:true});
        f.nozzle([s*.052,y-.006,z-.070],[0,0,-1],.0265);
        f.loft('z',[[-.050,.058,.056],[.080,.050,.050]],trim,{at:[s*.052,y-.006,z-.010],cell:'grille',keep:true});
      });
    });
  });
  // Belly mount: a gun, a cargo cell or a buoy's sonar drum.
  f.on(6,()=>{
    const [,y,z]=j[6];
    f.turned([0,y+.010,z],[0,1,0],[[0,.034,steel],[.036,.030,frame]],{sides:10});
    f.kit(gull,()=>{
      f.loft('z',[[-.050,.034,.034],[.030,.044,.044],[.066,.028,.028]],trim,{at:[0,y-.006,z],keep:true,cell:'works'});
      f.turned([0,y-.006,z+.064],[0,0,1],[[0,.012,steel],[.120,.0085,steel],[.122,.014,alloy],[.146,.014,alloy],[.146,.008,frame],[.136,.006,frame]],{sides:10,inside:[4],end:0,keep:true});
    });
    f.kit(cutter,()=>each(s=>{
      f.loft('z',[[-.060,.030,.036],[.040,.034,.042],[.080,.022,.026]],trim,{at:[s*.040,y-.006,z],keep:true,cell:'works'});
      f.turned([s*.040,y-.006,z+.078],[0,0,1],[[0,.010,steel],[.170,.008,steel],[.172,.013,alloy],[.194,.013,alloy],[.194,.007,frame],[.184,.005,frame]],{sides:10,inside:[4],end:0,keep:true});
    }));
    f.kit(courier,()=>{
      f.slab([0,y-.052,z-.036],[.136,.104,.230],accent,{cut:.012,cell:{all:'hazard',2:'hatch',4:'grille'},keep:true});
      each(s=>f.slab([s*.071,y-.052,z-.036],[.010,.114,.030],steel,{keep:true}));
      f.slab([0,y-.052,z+.082],[.080,.026,.008],lens,{keep:true});
    });
    f.kit(buoy,()=>{
      f.turned([0,y+.006,z],[0,-1,0],[[0,.052,trim],[.030,.070,paint,'clean'],[.062,.070,paint,'clean'],[.070,.056,lens],[.082,.056,lens],[.090,.064,trim],[.112,.030,frame]],{sides:16,keep:true});
      f.rod([0,y-.100,z],[0,y-.176,z],.006,steel,{sides:5,keep:true});f.slab([0,y-.182,z],[.014,.014,.014],lamp,{keep:true});
    });
  });
}

const only=process.argv[2],report=[];
for(const [name,draw] of [
  ['foundry',f=>{f.kit(light,()=>lightChassis(f));f.kit(heavy,()=>heavyChassis(f));kits(f);}],
  ['tern',flyer]
])for(let level=0;level<3;level++){
  if(only&&only!==name)continue;
  const f=new Forge(level);draw(f);
  occlude(f.tris,[44,30,20][level]);
  const roles=name==='tern'?W:R,cost={};
  const {out,vertices}=pack(f.tris,Object.keys(roles).length);
  writeFileSync(new URL('../assets/flight/watch/'+name+'-'+level+'.bin',import.meta.url),out);
  for(const [k,i] of Object.entries(roles))cost[k]=f.tris.filter(t=>!t.mask||t.mask>>i&1).length;
  report.push({asset:name+'-'+level,vertices,KB:Math.round(out.length/1024),bones:new Set(f.tris.map(t=>t.bone)).size,...cost});
}
console.table(report);
