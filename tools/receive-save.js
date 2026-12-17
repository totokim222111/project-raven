// Restore only the legacy game's save in an empty profile. Never merge two campaigns.
(()=>{
  const prefix='#raven-transfer=';
  if(!location.hash.startsWith(prefix))return;
  const payload=location.hash.slice(prefix.length);
  const clean=location.pathname+location.search;
  history.replaceState(history.state,'',clean);
  if(location.origin!=='https://project-raven-114582.pages.dev'||document.referrer!=='https://testac6.pages.dev/'||payload.length>=1500000)return;
  try{
    const [hash,items]=JSON.parse(decodeURIComponent(payload));
    if(typeof hash==='string'&&hash.startsWith('#')&&!hash.startsWith(prefix))history.replaceState(history.state,'',clean+hash);
    const storage=localStorage;
    if(storage.getItem('project-raven.return-line.v1')!==null||storage.getItem('project-raven.return-line.pending.v1')!==null)return;
    if(!Array.isArray(items)||items.length>34)return;
    const pending=[];
    for(const [key,value] of items){
      if(typeof key!=='string'||typeof value!=='string'||!/^project-raven\.(?:return-line(?:\.backup)?\.v1|vr-hangar\.v1|return-flight\.super-ai-wars\.gulf-sortie\.(?:v1|checkpoint\.v1\.return-\d\d))$/.test(key))return;
      const state=JSON.parse(value);
      if(!state||typeof state!=='object'||Array.isArray(state))return;
      if(storage.getItem(key)===null)pending.push([key,value]);
    }
    const written=[];
    try{
      for(const [k,v] of pending){storage.setItem(k,v);written.push(k);}
    }catch{
      for(const k of written)storage.removeItem(k);
    }
  }catch{}
})();
