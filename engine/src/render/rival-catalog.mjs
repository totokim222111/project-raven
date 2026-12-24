// Which hull every named frame wears. One lamp colour a machine; nothing else on it is bright.
// Sister ships share a hull and wear their own coat: colour and how far it covers the drawn paint.
const row=(hull,lamp,coat)=>({hull,lamp,coat});
// Line machines stand a little taller than a named pilot (8.4), short of the 10.2 their rules let a round reach.
const line=(hull,lamp)=>({...row(hull,lamp),stature:9});
export const hullCatalog={
  'rival-breakwater':row('breakwater',0xffa21e),
  'rival-dredge':row('dredge',0xffa51f),
  'rival-exaone-elysion':row('exaone',0xff4fd8),
  'rival-minimax-queen':row('minimax',0xff8ad8),
  'rival-minimax':row('minimax',0xffacdb,[0x6f4a55,.55]),
  'rival-muse':row('muse',0x35e3ff),
  'rival-sd':row('shade',0xb46bff),
  'rival-midjourney':row('sail',0xff4f9e),
  'rival-grok':row('racer',0xff8a1e),
  'stella':row('gemini',0xffd93a),
  'rival-gem-neon':row('gemini',0x4ff0ff,[0x3f5f6b,.7]),
  'rival-gem-carbon':row('gemini',0xff8d2b,[0x24262a,.8]),
  'rival-vicuna':row('train',0x43e2ff),
  'rival-alpaca':row('train',0xffb24d,[0x7f735c,.7]),
  'rival-koala':row('koala',0xffb14a),
  'rival-mistral':row('gale',0xffd36a),
  'rival-qwen':row('fan',0x8fd8ff),
  'rival-glm':row('decoy',0x3fe6cf),
  'rival-kimi':row('lander',0xc4b4ff),
  'rival-jepa':row('eye',0xffcf2e),
  'rival-llama':row('corsair',0x3ce8cf),
  'rival-leader':row('corsair',0xffc04a,[0x6c3b2c,.6]),
  'rival-deepseek':row('whale',0x3fd8ff),
  'abyss':row('whale',0x5ff2dc,[0x2e4c50,.6]),
  'rival-claude-mythos':row('knight',0xffa733),
  'rival-claude-fable':row('knight',0xffc676,[0xa89f8a,.75]),
  'opus':row('knight',0xffb45a,[0x3a3f4a,.6]),
  'rival-gpt-astra63':row('astra',0x7fe8ff),
  'rival-gpt-astra62':row('astra',0x5fd6ff,[0x6b5648,.6]),
  'rival-doseon-prime':row('pilotage',0xff3a24),
  'line-customs':line('customs',0xa8ff2e),
  'line-hauler':line('hauler',0x5bff3a),
  'line-battery':line('battery',0x3f9bff)
};
// Machines of the line that hold a gate as its boss. The rules go on knowing them by type and by their old model name.
const posts={bulwark:'customs',loader:'hauler',track:'hauler',porter:'hauler',cutter:'hauler',battery:'battery'};
export const lineHull=(type,spec)=>spec?.model==='bulwark'&&spec.boss&&spec.speed>0&&!spec.fieldModel&&posts[type]?'line-'+posts[type]:null;
// Cells of assets/flight/rivals/emblems.webp, six a row: the stencil each hull carries, lifted off its own paint.
const emblems=['racer','muse','shade','gemini','sail','train','koala','gale','fan','decoy','lander','eye','dredge','corsair','whale','knight','astra','pilotage','breakwater','exaone','minimax','customs','hauler','battery'];
export const emblemCell=model=>{const i=emblems.indexOf(hullCatalog[model]?.hull);return i<0?null:[i%6,Math.floor(i/6)];};
export const hullOf=model=>hullCatalog[model]?.hull??null;
// What its plates are made of, for the pieces that fly off it: main coat, second coat, accent. Measured on the finished paint.
const scraps={
  astra:[0x817b74,0x5d5852,0x7a7157], battery:[0x2f2d2b,0x645e5a,0x72644f], breakwater:[0x6c5e50,0x433b33,0x6d5946], corsair:[0x6a5c54,0x443c36,0x746359],
  customs:[0x332f28,0x5e5851,0x6c654e], decoy:[0x6e6a5f,0x46433a,0x656045], dredge:[0x776651,0x5a4e3f,0xb38b4c], exaone:[0x6f6057,0x4b433d,0x716351],
  eye:[0x7f7363,0x5f5447,0x77654e], fan:[0x716862,0x3c3833,0x7d725c], gale:[0x726357,0x8d7f73,0x7c675c], gemini:[0x787369,0x504c46,0x857764],
  hauler:[0x423932,0x60564f,0xb67645], knight:[0x715b53,0x4b403b,0x8d665e], koala:[0x7e7367,0x5a5147,0x695e45], lander:[0x7c7267,0x4d4741,0x806f5e],
  minimax:[0x766557,0x483e35,0x7b6751], muse:[0x63635f,0x4b4740,0x837660], pilotage:[0x7a6b5f,0x574d43,0x997e63], racer:[0x645a50,0x433e38,0x665a4e],
  sail:[0x8e8072,0x5f5446,0x7c6e5b], shade:[0x595352,0x2e2b2a,0x78724f], train:[0x605952,0x45413d,0x666148], whale:[0x69635e,0x44403b,0x675c51]
};
export function hullScraps(model){
  const row=hullCatalog[model],own=row&&scraps[row.hull];
  return own?(row.coat?[row.coat[0],own[1],own[2]]:own):null;
}
// The one bright colour of a machine, for the drones it sends out.
export const bossLamp=model=>hullCatalog[model]?.lamp??0xffc98a;
