import {loadingArt} from '../content/loading-art.mjs';

const deckKey='gulf-sortie.loading-art.v1';
const byKey=new Map(loadingArt.map(card=>[card.key,card]));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

function shuffle(items,random){
  for(let i=items.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [items[i],items[j]]=[items[j],items[i]];
  }
  return items;
}

export class LoadingDeck{
  constructor(storage,random=Math.random){
    this.storage=storage;this.random=random;this.last=null;this.remaining=[];
    try{
      const saved=JSON.parse(storage?.getItem(deckKey)||'null');
      if(saved&&Array.isArray(saved.remaining)&&saved.remaining.length<=byKey.size&&
        new Set(saved.remaining).size===saved.remaining.length&&saved.remaining.every(k=>byKey.has(k))){
        this.last=saved.last;this.remaining=saved.remaining;
      }
    }catch{}
  }
  next(){
    if(!this.remaining.length){
      const pairs=new Map();
      for(const art of loadingArt){
        if(!pairs.has(art.partner))pairs.set(art.partner,[]);
        pairs.get(art.partner).push(art);
      }
      for(const pair of pairs.values())shuffle(pair,this.random);
      const cycle=[];
      for(let pass=0;pass<2;pass++){
        const cards=shuffle([...pairs.values()].map(pair=>pair[pass]),this.random);
        const previous=cycle.at(-1)?.partner??this.last;
        if(cards[0].partner===previous)[cards[0],cards[1]]=[cards[1],cards[0]];
        cycle.push(...cards);
      }
      this.remaining=cycle.map(card=>card.key);
    }
    const card=byKey.get(this.remaining.shift());
    this.last=card.partner;
    try{this.storage?.setItem(deckKey,JSON.stringify({last:this.last,remaining:this.remaining}));}catch{}
    return card;
  }
}

const weights={art:12,modules:23,world:20,assets:29,link:8,ready:8};
export class SortieLoading{
  constructor(host,storage){
    this.host=host;
    this.art=host.querySelector('img');this.meter=host.querySelector('progress');
    this.percent=host.querySelector('output');this.deck=new LoadingDeck(storage);this.card=null;
    this.portrait=document.createElement('img');this.portrait.className='load-portrait';
    this.portrait.alt='';this.portrait.hidden=true;
    host.querySelector('.load-copy').prepend(this.portrait);
  }
  begin(cardData=null){
    const data=cardData??this.deck.next();
    const card=this.card={...data,image:null,progress:0};
    this.visibleAt=performance.now();this.steps={};
    this.host.dataset.art=data.key;this.host.dataset.ready='false';
    this.host.toggleAttribute('data-arena',Boolean(data.arena));
    this.host.style.setProperty('--pilot-color',data.color);
    const title=this.host.querySelector('.load-name');
    title.textContent=data.name;
    if(data.arena&&data.name.startsWith('ALL-BENCH ')){
      const word=document.createElement('span');word.className='load-word';word.textContent='ALL-BENCH';
      title.replaceChildren(word,data.name.slice(word.textContent.length));
    }
    this.host.querySelector('.load-line').textContent=data.caption;
    this.art.removeAttribute('src');this.art.alt=data.name+' 출격 원화';this.host.hidden=false;
    this.setStage('art',0);
    this.portrait.hidden=true;this.portrait.removeAttribute('src');
    this.picture=this.loadPicture(card);
    return this.picture;
  }
  async loadPicture(card){
    const load=async url=>{
      const image=new Image();image.decoding='async';image.src=url;await image.decode();return image;
    };
    const portrait=card.portrait?load(card.portrait).catch(()=>null):null;
    let image;
    try{image=await load(card.src);}
    catch{
      if(this.card!==card)return;
      try{image=await load('./assets/partners/'+card.partner+'/default.svg');}
      catch{/* The caption and measured progress remain usable if both requests fail. */}
    }
    if(this.card!==card)return;
    if(image){this.art.src=image.src;card.image=image;this.host.dataset.ready='true';this.visibleAt=performance.now();}
    const face=await portrait;
    if(this.card!==card)return;
    if(face){this.portrait.src=face.src;this.portrait.hidden=false;card.face=face;}
    this.setStage('art');
  }
  setStage(stage,value=1){
    if(!this.card||!Object.hasOwn(weights,stage)||!Number.isFinite(value))return;
    this.steps[stage]=Math.max(this.steps[stage]||0,Math.max(0,Math.min(1,value)));
    const sum=Object.entries(weights).reduce((n,[key,weight])=>n+weight*(this.steps[key]||0),0);
    this.card.progress=sum/100;
    const rounded=Math.floor(sum);
    this.meter.value=sum;this.percent.textContent=rounded+'%';
  }
  // XR-TRANSITION: a card already read in this session (the same card on a checkpoint restart)
  // needs only a short look; a new card stays readable for 1.35 s.
  readTime(card=this.card){return card&&this.readKeys?.has(card.key)?500:1350;}
  async finish(){
    const card=this.card;
    if(!card)return;
    await this.picture;
    if(this.card!==card)return;
    // Keep a cached launch readable once, while the simulation is still suspended.
    await wait(Math.max(100,this.readTime(card)-(performance.now()-this.visibleAt)));
    (this.readKeys??=new Set()).add(card.key);
    if(this.card===card)this.hide();
  }
  hide(){
    // A card shown with its picture for half a second counts as read (the deck launch hides it directly).
    if(this.card&&this.host.dataset.ready==='true'&&performance.now()-this.visibleAt>=500)(this.readKeys??=new Set()).add(this.card.key);
    this.host.hidden=true;this.card=null;this.picture=null;
    this.art.removeAttribute('src');this.host.dataset.ready='false';
    this.portrait.hidden=true;this.portrait.removeAttribute('src');
  }
}
