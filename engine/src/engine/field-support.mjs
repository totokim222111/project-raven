export function passedCheckpoint(run,id){
  const points=run.stage.checkpoints||[],index=points.findIndex(p=>p.id===id);
  return index>=0&&points.findIndex(p=>p.id===run.checkpointId)>=index;
}
export function serviceAvailable(run,port){
  return (!port.afterTask||run.completedTasks.has(port.afterTask))&&(!port.afterWave||run.waves.has(port.afterWave))&&
    (!port.afterCheckpoint||passedCheckpoint(run,port.afterCheckpoint))&&!run.claimedServices.has(port.id)&&
    (port.available?.(run)??true);
}

