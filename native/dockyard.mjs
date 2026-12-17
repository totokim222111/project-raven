// General service module in the existing cradle footprint. All static fittings share a draw.
const steel=0x66727a,light=0x9ca3a2,iron=0x424d54,dark=0x252d34,voids=0x11191f,mark=0xd58637;
const lamp=0xd0e5ee;
const box=(b,x,y,z,w,h,d,c,g=0)=>b.part('box',x,y,z,w,h,d,c,0,0,0,g);
function cable(b,p,q,slack,d,g=0){
  let a=p;
  for(let i=1;i<=10;i++){
    const t=i*.1,s=Math.sin(t*Math.PI);
    const u=[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t-s*slack,p[2]+(q[2]-p[2])*t-s*slack*.285];
    b.link(a,u,d,i===3||i===8?iron:voids,d,g);a=u;
  }
}
export function serviceFrame(b,z){
  // Bridged runners, grating and a pipe bank rising behind the lift.
  for(const i of [-1,1]){
    const x=i*2.473;
    for(const dx of [-.21,.21])box(b,x+dx,2.49,z-.587,.085,4.66,.613,iron);
    box(b,x,2.35,z-.359,.243,4.12,.081,voids);
    for(const dx of [-.089,.089])box(b,x+dx,2.24,z-.297,.036,3.79,.082,light);
    for(let n=0;n<13;n++){
      const h=.327+n*.31;
      box(b,x,h,z-.243,.395,.046,.113,steel);
      if(n%3===0)box(b,x,h+.065,z-.298,.122,.027,.036,mark,.82);
    }
    box(b,x,3.742,z-.201,.468,.612,.157,dark);
    for(const k of [-1,0,1])box(b,x+k*.128,3.777,z-.098,.067,.392,.043,lamp,.94);
    for(let j=0;j<3;j++){
      const r=.068+j*.013,g=x+i*(.28+j*.114);
      b.part('round',g,2.547,z-.66,r,4.665,r,j===0?light:j===1?dark:steel);
      for(const h of [.552,2.59,4.525])box(b,g,h,z-.66,r+.03,.089,r+.03,dark);
    }
    for(const y of [.324,1.417,2.824,3.197,4.561]){
      box(b,x,y,z-.605,.595,.065,.677,steel);
      if(y===.324||y===4.561)box(b,x,y+.117,z-.44,.546,.125,.51,iron);
    }
    for(const [level,slack] of [[5.06,.59],[5.11,.455],[4.96,.68]]){
      cable(b,[i*.71,level,z-.755],[x,4.704,z-.845],slack,.031);
    }
    cable(b,[x,4.366,z-.32],[i*3.774,4.89,z+1.57],1.217,.044);
    cable(b,[x,3.585,z-.62],[i*3.815,4.78,z+.812],.761,.027);
    // A narrow service balcony connects the lift ladders to each side gallery.
    // Keep the center clear for the moving cradle and its widest pair of pods.
    for(const k of [0,1,2]){
      const zz=z-1.011-k*.516;
      box(b,i*2.306,2.361,zz,1.15,.118,.51,steel);
      box(b,i*2.011,2.282,zz,.124,.136,.52,iron);
      for(let m=0;m<5;m++)box(b,i*2.042,2.421,zz-.205+m*.101,.524,.022,.064,dark);
      for(const x of [1.76,2.883])box(b,i*x,2.601,zz+.228,.032,.409,.032,steel);
      b.link([i*2.931,1.725,zz],[i*1.957,2.33,zz],.079,iron);
      if(k===1)box(b,i*1.803,2.299,zz,.079,.043,.435,lamp,.72);
    }
    for(const x of [1.76,2.883])for(const h of [2.475,2.667,2.816])
      box(b,i*x,h,z-1.535,.036,.03,1.564,h===2.816?mark:light);
    for(const x of [1.803,2.102])box(b,i*x,1.244,z-.748,.04,2.446,.062,light);
    for(let n=0;n<17;n++)box(b,i*1.953,.162+n*.132,z-.748,.306,.027,.043,n%6?steel:mark);
    box(b,i*2.459,2.705,z-.733,.793,.035,.043,mark);
    // Service rails rearward of the occupied area. The central launch lane stays clear.
    for(let k=0;k<3;k++){
      const zz=-9.714-3.3*k;
      box(b,i*3.37,2.42,zz,.293,4.9,.338,iron);
      box(b,i*3.19,2.535,zz,.074,4.94,.451,steel);
      b.link([i*3.21,3.77,zz],[i*2.08,4.935,zz],.109,light,.12);
      b.link([i*3.26,.3,zz],[i*3.26,2.05,zz-3.253],.091,steel);
      box(b,i*3.02,2.339,zz,.836,.168,3.41,iron);
      for(const delta of [.045,.424,.582])box(b,i*2.666,2.455+delta,zz,.03,.032,3.355,delta===.582?mark:steel);
      for(const dz of [-1.58,-.6,.6,1.58])box(b,i*2.665,2.731,zz+dz,.039,.626,.039,iron);
      box(b,i*2.787,2.244,zz,.157,.071,1.82,lamp,.83);
      box(b,i*2.788,.464,zz,.06,.081,.606,mark,.7);
      box(b,i*3.12,3.475,zz+.229,.175,1.037,.103,lamp,.87);
      box(b,i*1.533,5.082,zz,3.107,.193,.33,iron);
      box(b,i*1.533,4.966,zz,1.225,.063,.216,lamp,.963);
      for(let j=0;j<8;j++){
        const v=-1.4+.401*j;
        box(b,i*3.501,1.4,zz+v,.095,2.62,.25,j%3===1?steel:dark);
      }
    }
    // Double industrial truss above the pilot, inspection floodlights and hydraulic return.
    for(const k of [0,1]){
      const xx=i*(2.081+k*.429);
      box(b,xx,5.379,z+1.24,.096,.188,6.711,iron);
      box(b,xx,5.142,z+1.24,.068,.062,6.627,steel);
      for(let j=0;j<10;j++){
        const v=z-1.93+j*.67;
        b.link([xx,5.15,v],[xx,5.35,v+.54],.047,steel);
      }
    }
    for(const zz of [z-1.717,z+.857,z+2.74]){
      box(b,i*1.686,5.117,zz,1.703,.127,.416,dark);
      for(const h of [-1,1])box(b,i*1.667,5.035,zz+h*.096,1.41,.04,.087,lamp,1);
    }
    box(b,i*1.5,.092,z,.163,.171,2.401,iron);
    for(let n=0;n<10;n++){
      box(b,i*1.498,.19,z-1.05+.226*n,.135,.021,.102,mark,.21);
      box(b,i*1.678,.036,z-1.14+.258*n,.196,.037,.072,iron);
    }
    for(let n=0;n<6;n++)box(b,i*1.157,.207,z-.81+n*.325,.393,.022,.142,iron);
  }
  // Recessed lift sill and tread strips around the contact pads.
  box(b,0,.14,z+1.016,2.872,.134,.115,iron);
  for(let i=0;i<17;i++)box(b,-1.31+.164*i,.155,z+1.078,.091,.059,.015,i%4?voids:light);
  for(let j=0;j<2;j++)box(b,j?-.52:.52,.217,z,.686,.04,1.664,steel);
}
export const steelBay=`
  float well=exp(-.102*dot(P.xz-vec2(0.,-6.55),P.xz-vec2(0.,-6.55)));
  float edgeLight=pow(max(.0,dot(r,normalize(vec3(-.36,.67,-.62)))),16.);
  float rough=clamp(finish.g,.15,.86);
  vec3 lampColor=mix(vec3(1.26,.613,.182),vec3(.905,1.100,1.226),step(.47,C.b));
  vec3 graphite=mix(c,vec3(dot(c,vec3(.218,.686,.096))),.55);
  c=graphite*mix(vec3(.151,.199,.231),vec3(.443,.475,.504),well);
  c+=vec3(.076,.109,.15)*edgeLight*(.43+rough)*occlusion;
  float heightLight=smoothstep(2.2,5.29,P.y);
  c*=mix(.85,1.25,heightLight);
  float reach=abs(abs(P.x)-2.462);
  float flood=exp(-.91*reach*reach-.327*pow(abs(P.z+7.05),2.));
  c+=vec3(.114,.165,.222)*flood*smoothstep(1.85,4.,P.y)*(.22+rough*.7);
  if(P.y<.323&&n.y>.6){
    vec2 d=P.xz-vec2(0.,-6.55);
    float steelBreak=texture2D(deck,P.xz*.28+vec2(.1,.23)).g;
    float streak=exp(-5.2*abs(abs(P.x)-2.49+.055*sin(14.4*P.z)));
    float broad=exp(-.83*pow(abs(P.x),2.));
    c+=vec3(.125,.203,.277)*(streak+well*broad*.43)*(.23+steelBreak*1.6)*(.43+.48*rim);
    c*=1.-.66*exp(-.335*dot(d,d));
    c+=vec3(.094,.053,.011)*streak*step(steelBreak,.285);
    c*=1.-.49*flood;
    if(berthLit>.5){
      // The two shoes measure .98 x 1.54 m. Contact falls off from the
      // actual base, with a softer cast shadow outboard of the work lights.
      vec2 base=vec2(abs(P.x)-4.4,P.z+6.55);
      float distanceToFoot=length(max(abs(base)-vec2(.49,.77),0.));
      vec2 shadow=base-vec2(.39,.13);
      float penumbra=exp(-dot(shadow,shadow)*.67);
      float occluded=max(.87*exp(-6.*distanceToFoot),.65*penumbra);
      float nearRail=smoothstep(7.2,8.8,-P.z)*(1.-smoothstep(17.35,18.3,-P.z));
      float edgeRail=abs(abs(P.x)-1.4);
      float railContact=exp(-4.35*edgeRail);
      vec3 viewRay=normalize(P-cameraPosition);
      vec2 planeHit=P.xz+viewRay.xz*(3.1/max(.08,-viewRay.y));
      float scatter=abs(abs(planeHit.x)-3.93)+max(0.,abs(planeHit.y+6.55)-1.47);
      float lowAngle=exp(-2.2*scatter)*(.58+steelBreak);
      float spill=exp(-1.5*abs(base.x+.51)-.47*base.y*base.y);
      c+=vec3(.105,.182,.245)*(spill+1.7*lowAngle)*(.47+steelBreak);
      c+=vec3(.164,.080,.022)*exp(-5.8*abs(abs(P.x)-1.70))*nearRail;
      c*=1.-max(occluded,.72*railContact*nearRail);
    }
  }
  float fog=1.-exp(-.00103*dot(P-cameraPosition,P-cameraPosition));
  vec3 fogColor=mix(vec3(.031,.049,.069),vec3(.105,.152,.190),smoothstep(1.9,5.6,P.y));
  c=mix(c,fogColor,fog*.84);
  float running=1.-.704*(1.-smoothstep(.1,.39,P.y));
  c=mix(c,lampColor*(.56+1.51*E)*running,smoothstep(.52,.93,E));
`;
