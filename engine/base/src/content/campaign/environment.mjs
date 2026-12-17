// Direction points from the battlefield towards the key light. Surface values are grazing reflectance and roughness.
const light=(sun,key,shade,zenith,nadir,wet,rough,sunDisc,lamp)=>({sun,key,shade,zenith,nadir,wet,rough,sunDisc,lamp});
// UVs of visible painted discs (origin at the top). The glare and shadows must converge on these exact lights.
export const paintedLights={highway:[.143,.635],shipyard:[.923,.206],tidal:[.922,.349],core:[.368,.695]};
export function keyDirection(style){
  const point=paintedLights[style];
  if(!point)return environmentArt[style].sun;
  const yaw=(point[0]-.5)*Math.PI*2,pitch=(.70-point[1])/.91;
  return [Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];
}
export const environmentArt={
  museum: light([-.86,.52,-.26],0xffdfaf,0x9bb2d6,0x466391,0x364952,.52,.24,.75,0xffcb7a),
  library:light([.63,.76,-.29],0xe7efd6,0x91abae,0x7d9b9e,0x3d5049,.25,.52,.35,0xe9d8a5),
  highway:light([-.86,.25,.43],0xffa56e,0x8a9dc5,0x3b486d,0x3e4659,.43,.33,.50,0xff9f50),
  shipyard:light([.70,.61,-.38],0xffda91,0x8ca6c2,0x526e85,0x385363,.77,.26,.78,0xffbc66),
  tidal:light([.80,.36,.40],0xb8e1f5,0x788caa,0x202e46,0x18363f,.89,.19,.16,0x62e7d1),
  market:light([-.60,.45,.66],0xffcd89,0x91a5ad,0x947582,0x574c47,.36,.43,.49,0xffd08c),
  border:light([-.65,.70,-.28],0xe2e4bd,0x9aaea5,0x748987,0x47574d,.16,.72,.16,0xb6f3c8),
  disc:light([-.21,.91,.36],0xcaf5ff,0x88a0c0,0x182632,0x1b2639,.92,.12,0,0x87dff1),
  runway:light([.72,.52,-.45],0xffb7e0,0x8491ba,0x242d53,0x363048,.60,.30,0,0xff9aca),
  frost:light([-.78,.28,-.56],0xd2e4ff,0x9db3d6,0x65798e,0x698493,.27,.74,.20,0x9edfff),
  thaw:light([-.72,.51,.47],0xffe1aa,0x9fbfc4,0xbab79d,0x699292,.70,.29,.65,0xa6ebcf),
  race:light([.89,.34,-.29],0xffbf85,0x9a92c5,0x504464,0x413752,.48,.34,.50,0xffa568),
  theatre:light([-.84,.36,.41],0xcab7eb,0x968aaa,0x423b59,0x302739,.33,.57,.10,0xe4a2e3),
  core:light([.25,.42,-.87],0xffefc8,0xa0acbd,0x655f68,0x494b53,.68,.23,.39,0xe6f6ce)
};

