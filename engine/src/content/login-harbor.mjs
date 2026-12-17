// Dimensions are in metres. Collision, the glazed shells, debris and repair-yard lighting use these same hulls.
const cargo={
  coolant:{name:'이동식 냉매통',w:3.6,d:4.2,h:4.1,hp:140},
  switchbox:{name:'이동식 개폐반',w:3.9,d:2.1,h:4.4,hp:210},
  cassette:{name:'필터 운반대',w:5.1,d:3.1,h:2.7,hp:105},
};
const cargoRows=[
  ['start','quay-filter','cassette',10,-26],['start','quay-coolant','coolant',-18,-39],
  ['intrusion','quay-breaker','switchbox',25,22],['intrusion','workshop-filter','cassette',-46,-18],
  ['intake','intake-filter','cassette',38,15],['intake','intake-coolant','coolant',29,-7],
  ['intake','pressure-coolant','coolant',-36,43],['intake','pressure-breaker','switchbox',-54,40],
  ['spillway','spillway-coolant','coolant',-38,11],['spillway','spillway-filter','cassette',-45,18],
  ['spillway','sluice-breaker','switchbox',28,-27],['spillway','sluice-coolant','coolant',55,-57],
  ['relay','relay-breaker','switchbox',36,-32],['relay','relay-coolant','coolant',45,-25],
  ['relay','relay-filter','cassette',-44,45],['relay','antenna-breaker','switchbox',-50,41],
  ['amen','dock-breaker','switchbox',-51,-29],['amen','dock-coolant','coolant',-59,-29],['amen','dock-filter','cassette',56,44],
];
const recipes={
  crane:[
    ['wheel-port',-14,0,0,5.3,24,4],['wheel-starboard',14,0,0,5.3,24,4],
    ['leg-port',-14,0,4,4.0,9,32],['leg-starboard',14,0,4,4.0,9,32],
    ['truss',0,0,31,34,6,35],['boom',0,-15,35,5.6,58,39],
    ['cabin',0,-12,28,6.6,8,35],['hoist',0,-36,18,3.8,3.8,20],
  ],
  tanks:[
    ['drum-west',-9,0,0,14,14,16],['drum-east',9,0,0,12,12,18],
    ['pipe',0,5,5,18,2,7],['pump',0,9,0,6,5,5],
  ],
  substation:[
    ['transformer',-7,0,0,8,11,8],['transformer',7,0,0,8,11,8],
    ['insulator',-9,-4,8,2.3,2.3,14],['insulator',-5,-4,8,2.3,2.3,14],
    ['insulator',5,-4,8,2.3,2.3,14],['insulator',9,-4,8,2.3,2.3,14],
    ['bus',0,-4,13.5,20,1.2,15],['switchroom',0,11,0,16,6.2,6.6],
  ],
};
// A crane's under-bridge and hook clearances remain open, including the empty space above the handling lane.
const yards=[
  ['intrusion','quarantine-crane','crane',-75,35,-1],
  ['intake','intake-drumyard','tanks',-35,28,1],['intake','pressure-bus','substation',52,-72,-1],
  ['spillway','spillway-hoist','crane',43,54,-1],['spillway','return-drumyard','tanks',-82,93,1],
  ['relay','relay-bus','substation',49,46,-1],['relay','freight-crane','crane',-30,-108,1],
  ['amen','dock-crane','crane',-51,78,1],
];
function works([id,kind,x,z,direction]){
  const volumes=recipes[kind].map(([part,dx,dz,bottom,w,d,h],n)=>({
    id:id+'/'+n,part,x:x+dx*direction,z:z+dz*direction,w,d,h,...(bottom>0&&{bottom}),
  }));
  return {id,kind,x,z,direction,volumes};
}
export function makeLoginHarbor(operation){
  const anchors=Object.fromEntries(operation.sites.map(s=>[s.id,s.at]));anchors.start=operation.start;
  const resolve=([anchor,id,kind,x,z,direction])=>[id,kind,x+anchors[anchor][0],z+anchors[anchor][1],direction];
  return {installations:yards.map(resolve).map(works),
    props:cargoRows.map(resolve).map(([id,kind,x,z])=>({id,kind,x,z,...cargo[kind]}))};
}

// Local fractions of the existing footprints keep the runway, patrol spawns and reads
// from the operation atlas in the same space. A bottom fraction denotes an open underpass.
const architecture={
  'quarantine-bay':{kind:'port-hangar',parts:[
    ['service',-.31,-.20,.31,.54,0,.35],['workbench',.29,-.31,.25,.31,0,.21],
    ...[-.40,.40].flatMap((x,i)=>[-.41,0,.41].map((z,j)=>['column'+i+j,x,z,.10,.10,0,.75])),
    ...[-.41,0,.41].map((z,i)=>['roof-rib'+i,0,z,.88,.095,.70,.79]),
    ['ridge',-.14,0,.36,.94,.76,.91],['sawtooth',-.19,-.22,.22,.34,.90,1],
  ]},
  'launch-control':{kind:'port-tower',parts:[
    ['foundation',.08,-.18,.67,.50,0,.13],['engine-wing',.20,-.26,.54,.34,.12,.34],
    ['lift',-.08,.09,.23,.21,0,.72],['stair',.10,.12,.12,.13,0,.62],
    ['cabin-floor',-.07,.11,.62,.46,.65,.70],['glass-cabin',-.07,.11,.55,.39,.70,.86],
    ['eaves',-.07,.11,.66,.46,.86,.91],['mast',-.13,.09,.038,.035,.91,1],
  ]},
  'scan-bank':{kind:'port-tank',parts:[
    ['silo-a',0,-.25,.70,.38,0,1],['silo-b',.07,.23,.64,.33,0,.78],
    ['feed',-.35,.04,.12,.66,0,.24],['outlet',-.24,.15,.29,.16,.14,.23],
  ]},
  'inspection':{kind:'port-inspection',parts:[
    ['engine-wing',.25,-.21,.42,.55,0,.49],['loading-deck',-.10,.02,.65,.83,0,.12],
    ['column0',-.37,.24,.11,.13,.11,.77],['column1',.25,.24,.11,.13,.11,.77],
    ['sensor-bridge',-.06,.24,.75,.15,.75,.87],['hood',-.18,-.12,.39,.26,.67,.78],
    ['pylon',.14,-.20,.09,.13,.48,1],
  ]},
};
export function shapePortStructures(buildings){
  for(const b of buildings){
    const [x,z]=b.at,[w,d,h]=b.size,form=architecture[b.id];
    if(form){
      b.kind=form.kind;
      b.volumes=form.parts.map(([part,dx,dz,width,depth,bottom,top])=>({
        part,at:[x+w*dx,z+d*dz],size:[w*width,d*depth,h*top],...(bottom&&{bottom:bottom*h}),
      }));
    }else if(/^(cut|crest)-/.test(b.id)){
      const crown=b.volumes?.find(v=>v.part==='crown'),top=crown?.crownBase??h;
      const crest=b.id.startsWith('crest-'),n=crest?5:4,phase=+b.id.at(-1)*.9;
      b.volumes=Array.from({length:n},(_,i)=>{
        const t=(i+.5)/n,profile=Math.sin(t*Math.PI),zig=Math.sin(i*1.70+phase);
        const depth=d*(.39+profile*.49+.045*zig);
        const shift=(d-depth)*.43*zig,xx=x+(t-.5)*w,zz=z+shift;
        const rise=top*(i===Math.floor(n/2)?1:(crest?.43:.59)+(.37*profile)+.035*zig);
        return [{part:'toe-'+i,at:[xx,zz],size:[w/n,depth,rise*.57]},
          {part:'stratum-'+i,at:[xx+w/n*.055*zig,zz+depth*.052*zig],size:[w/n*.81,depth*.70,rise]}];
      }).flat();
      if(crown){
        const high=b.volumes.find(v=>v.part==='stratum-'+Math.floor(n/2));
        b.volumes.push({part:'crown',at:high.at.slice(),size:[high.size[0]*.96,high.size[1]*.93,h],bottom:top,crownBase:top});
      }
    }
  }
}
