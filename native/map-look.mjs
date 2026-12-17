const looks=[
  {zenith:0x12161d,horizon:0x495361,key:0xf4a990,ground:0x222831,direction:[-.45,.24,-.86],fog:0x262d3a,fade:.00092},
  {zenith:0x101820,horizon:0x375369,key:0xb0cdde,ground:0x263540,direction:[-.58,.26,-.77],fog:0x263849,fade:.00105},
  {zenith:0x161d29,horizon:0x4a5265,key:0xffaf68,ground:0x343943,direction:[-.58,.36,-.73],fog:0x414958,fade:.00125},
  {zenith:0x1b1528,horizon:0x675273,key:0xe0f2fe,ground:0x342b44,direction:[.41,.49,-.76],fog:0x443a55,fade:.0012},
];

export const ravenLook=episode=>looks[episode-1];

export function addRavenScenery(root,stage){
  const data=root.userData, previousUpdate=data.updateFieldObjects, previousDispose=data.dispose;
  let scenery,disposed=false;
  data.updateFieldObjects=run=>{
    previousUpdate?.(run);
    scenery?.update(run);
  };
  data.dispose=()=>{
    disposed=true;
    scenery?.dispose();
    previousDispose?.();
  };
  const prepare=data.prepareEquipment;
  const ready=import('./scenery.mjs').then(({createRavenScenery})=>{
    if(!disposed)scenery=createRavenScenery(root,stage);
  });
  data.prepareEquipment=async (compact,renderer)=>{
    await ready;
    await Promise.all([scenery?.prepare(),prepare?.(compact)]);
    await scenery?.prepareGPU(renderer);
  };
}
