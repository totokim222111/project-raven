// Which hull every named frame wears. One lamp colour a machine; nothing else on it is bright.
// Sister ships share a hull and wear their own coat: colour and how far it covers the drawn paint.
const row=(hull,lamp,coat)=>({hull,lamp,coat});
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
  'rival-doseon-prime':row('pilotage',0xff3a24)
};
// Cells of assets/flight/rivals/emblems.webp, six a row: the stencil each hull carries, lifted off its own paint.
const emblems=['racer','muse','shade','gemini','sail','train','koala','gale','fan','decoy','lander','eye','dredge','corsair','whale','knight','astra','pilotage','breakwater','exaone','minimax'];
export const emblemCell=model=>{const i=emblems.indexOf(hullCatalog[model]?.hull);return i<0?null:[i%6,Math.floor(i/6)];};
export const hullOf=model=>hullCatalog[model]?.hull??null;
// The one bright colour of a machine, for the drones it sends out.
export const bossLamp=model=>hullCatalog[model]?.lamp??0xffc98a;
