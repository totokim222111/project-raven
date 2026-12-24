// Skeleton of a named boss hull. art-source/rivals/spec holds the joints in heights of the machine;
// the running rig wants them in metres, each relative to the joint above it.
// Metres on the rig: +x is the pilot's right, +z is aft. Side joints are written for the right side.
export const stock={
  waist:2.28,sole:.516,legs:'biped',stow:.14,
  head:[0,1.309,-.106],chest:[0,.224,0],
  shoulder:[.899,1.017,.019],elbow:[.132,-.631,.024],wrist:[.079,-.651,-.294],grip:[.035,-.105,-.101],
  rack:[.933,1.545,.425],fin:[.691,1.017,.676],
  hip:[.426,.004,.023],knee:[.073,-.844,-.067],ankle:[.085,-.924,.086],
  rearHip:[.514,.004,.61],rearKnee:[.43,-.844,.354],rearAnkle:[.21,-.924,.183]
};
const chain=['upper','lower','hand','thigh','shin','foot'];
// Joint numbers of one side: 1 is the pilot's right.
export function side(s){
  const left=s<0,out={};
  for(let i=0;i<3;i++){out[chain[i]]=3+i+(left?3:0);out[chain[3+i]]=9+i+(left?3:0);out['rear'+'TSF'[i]]=15+i+(left?3:0);}
  out.gun=left?22:21;out.rack=left?24:23;out.fin=left?26:25;
  return out;
}
// Spec joints: |x| outward, y from the soles, z toward the nose, all in heights.
export function stanceOf(head){
  const j=head.joints,k=head.tall,at=name=>j[name]&&[j[name][0]*k,j[name][1]*k,-j[name][2]*k];
  // The sides may differ: 'elbow.R' stands before 'elbow' on the pilot's right.
  const less=(a,b)=>a.map((v,i)=>v-b[i]),waist=at('waist'),body=[0,waist[1],0],out={...stock,legs:head.legs??'biped',waist:waist[1]};
  // The waist node sits on the machine's axis. Every depth is kept in the joints around it.
  out.head=less(at('head'),body);out.chest=less(at('chest')??[0,waist[1]+.2,waist[2]],body);
  const limbs=end=>{
    const of=name=>at(name+end)??at(name),shoulder=of('shoulder'),elbow=of('elbow'),wrist=of('wrist'),hip=of('hip'),knee=of('knee'),ankle=of('ankle');
    const row={shoulder:less(shoulder,body),elbow:less(elbow,shoulder),wrist:less(wrist,elbow),grip:less(of('grip')??wrist,wrist),
      hip:less(hip,body),knee:less(knee,hip),ankle:less(ankle,knee)};
    if(j.rearHip){const a=of('rearHip'),b=of('rearKnee'),c=of('rearAnkle');row.rearHip=less(a,body);row.rearKnee=less(b,a);row.rearAnkle=less(c,b);}
    return row;
  };
  Object.assign(out,limbs(''));out.R=limbs('.R');out.L=limbs('.L');
  const shoulder=at('shoulder');
  out.rack=less(at('rack')??shoulder,body);out.fin=less(at('fin')??shoulder,body);
  out.sole=at('ankle')[1];
  return out;
}
// Rest position of all 27 joints, in rig metres.
export function restJoints(stance={}){
  const base={...stock,...stance},add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1],a[2]+b[2]],body=[0,base.waist,0],out=[];
  out[0]=add(body,base.head);out[1]=add(body,base.chest);out[2]=body;
  for(const s of [1,-1]){
    const b=side(s),g={...base,...base[s>0?'R':'L']},upper=add(body,g.shoulder,s),lower=add(upper,g.elbow,s),hand=add(lower,g.wrist,s);
    out[b.upper]=upper;out[b.lower]=lower;out[b.hand]=hand;out[b.gun]=add(hand,g.grip,s);
    out[b.rack]=add(body,g.rack,s);out[b.fin]=add(body,g.fin,s);
    const thigh=add(body,g.hip,s),shin=add(thigh,g.knee,s);
    out[b.thigh]=thigh;out[b.shin]=shin;out[b.foot]=add(shin,g.ankle,s);
    const back=add(body,g.rearHip,s),bend=add(back,g.rearKnee,s);
    out[b.rearT]=back;out[b.rearS]=bend;out[b.rearF]=add(bend,g.rearAnkle,s);
  }
  return out;
}
