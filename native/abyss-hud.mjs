import {projectorText} from '../ui/cockpit-glass.mjs';
import {bossRows,bossStatusOffset} from '../ui/boss-hud.mjs';
import {hudRed} from '../ui/threat-glass.mjs';
import {introFill} from '../ui/forward-aux.mjs';
import {quietRatio} from '../ui/visor-layout.mjs';
import {deepId,retreatAP} from './abyss-combat.mjs';

export function drawAbyssGlass(run,c,box,layer,alerts){
  if(run.combatComplete)return;
  const [left,top,width]=box.threats;
  // VR-HUD-SIZE: the headset rows use the top column band (the column itself is off in this chapter):
  // name 24 and AP 31 units (E-07), 34 units apart, 244 wide so they stand clear of both radio cards.
  // Three E-07 strings do not fit between the cards, so the headset shows the boss EN as its bar only
  // (2 units, under the AP bar); the flat row keeps the EN figure.
  const xr=Boolean(box.projected);
  const w=xr?244:Math.min(width,214),x=xr?400-w/2:left+(width-w)/2;
  const offset=bossStatusOffset(run,box);
  const y=(xr?116:top-4)+(offset?offset+5:0);
  const size=xr?24:Math.max(13,10/box.scale),figure=xr?31:size,step=xr?34:25;
  const bosses=bossRows(run);
  for(const [i,u] of bosses.entries()){
    const whale=u.id===deepId,color=whale?'#90bcff':'#ffbc70',row=y+i*step;
    const ap=(u.hp/u.maxHp*100).toFixed(1),en=Math.round(u.en??100),strain=u.impact/u.stability;
    const flash=u.rivalFlash&&run.time-u.rivalFlash.at<.095,fill=introFill(u,run.time);
    layer(u.id+'-status',[x-4,row-Math.max(size,figure)-3,w+8,Math.max(size,figure)+18],[ap,en,strain,u.bossPhase,flash,Math.round(fill*24)],()=>{
      projectorText(c,whale?'딥시크':'퀜'+(u.bossPhase===2?' Ⅱ':''),x,row,size,color,'left',680,xr?110:w-63);
      if(!xr)projectorText(c,'EN '+en,x+w*.60,row,size*.79,color,'right',590,44);
      projectorText(c,ap+'%',x+w,row,figure,color,'right',700,xr?112:46);
      c.fillStyle='rgba(146,196,220,.23)';c.fillRect(x,row+3,w,2);
      c.fillStyle=flash?'#eaf6ff':color;c.fillRect(x,row+3,w*u.hp/u.maxHp*fill,2);
      c.fillRect(x+w*(whale?retreatAP/u.maxHp:.5),row+1,.85,5);
      c.globalAlpha=xr?.86:.64;
      c.fillRect(x,row+7,w*en/100,xr?2:1);
      if(strain>.02){c.fillStyle='#ffd1a0';c.fillRect(x,row+(xr?10:9),w*strain,1);}
      c.globalAlpha=1;
    });
  }
  const danger=Boolean(alerts?.locks.length);
  const warningY=top+5+offset+(bosses.length?bosses.length*25+10:0);
  // Headset: WARNING is shown by the shared alert slot under the bore. HUD-DECLUTTER (2026-12-05): the boss
  // attack name line (boss tactic text) is no longer drawn; the flat WARNING shrinks by the headset ratio.
  if(danger&&!xr)layer('abyss-warning',[354,warningY-20,92,23],[warningY],()=>{
    projectorText(c,'WARNING',400,warningY,16*quietRatio.figure,hudRed('warning',.95),'center',800,88);
  });
}
