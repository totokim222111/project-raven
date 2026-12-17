// Only the projected markings carry ink. The panel between them is the live scene.
const white = '#e0f2f1', muted = '#b9d0d0', mint = '#bcdfd1', cyan = '#a2dfe9';
const amber = '#ffda94', low = '#ffc59d', alarm = '#ff9385';
const keyline = 'rgba(6,23,30,.75)';
const fraction = value => Math.max(0, Math.min(1, value));
const tau = 2 * Math.PI;

function type(c, text, x, y, size, ink, maxWidth, {align='left', weight=510, number=false}={}) {
  c.save();
  c.translate(x, y);
  if (number) c.scale(1.10, 1);
  c.font = weight+' '+size+'px "Bahnschrift","Segoe UI",system-ui,sans-serif';
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  // A contour on the glyph itself separates its light from white runway paint and sunlit water.
  // The short outer glow is local to the three important numeric readouts.
  c.lineWidth = Math.max(1.4, Math.min(2.9, size*.082));
  c.strokeStyle = keyline;
  const limit = maxWidth / (number ? 1.10 : 1);
  c.strokeText(text, 0, 0, limit);
  if (number) {
    c.shadowColor = ink+'50';
    c.shadowBlur = Math.min(3.8, Math.max(1.2, size*.047*c.getTransform().d));
  }
  c.fillStyle = ink;
  c.fillText(text, 0, 0, limit);
  c.restore();
}

function stroke(c, ink, width) {
  c.lineWidth = width+1.55;
  c.strokeStyle = keyline;
  c.stroke();
  c.lineWidth = width;
  c.strokeStyle = ink;
  c.stroke();
}

function horizontal(c, x1, x2, y) {
  c.beginPath();
  c.moveTo(x1,y);
  c.lineTo(x2,y);
}

function charge(c, x, y, width, weight, value, ink, threshold, rail) {
  const tick = weight+3;
  if (rail) {
    c.drawImage(rail, x, y-tick/2, width, tick);
  } else {
    horizontal(c,x,x+width,y);
    c.moveTo(x,y-tick/2);c.lineTo(x,y+tick/2);
    c.moveTo(x+width,y-tick/2);c.lineTo(x+width,y+tick/2);
    stroke(c,'#bed9d99e',.85);
  }
  const mark = x+threshold*width;
  c.beginPath();c.moveTo(mark,y+2);c.lineTo(mark,y+tick*.78);
  stroke(c,'#c4d6d9a8',.85);
  if (value>0) {
    horizontal(c,x+1,x+1+(width-2)*value,y);
    stroke(c,ink,weight);
  }
}

function stabilityColor(load, stagger) {
  if (stagger) return alarm;
  const warm = fraction((load-.08)/.69);
  const red = Math.round(143+110*warm), green = Math.round(227-12*warm), blue = Math.round(181-57*warm);
  return 'rgb('+red+','+green+','+blue+')';
}

function scope(c, x, y, w, h, load, stagger, time, reducedMotion, ink) {
  const baseline = y+h*.5;
  const phaseTime = reducedMotion ? 0 : time;
  const cycles = stagger ? 4.15 : 1.4+2.1*load;
  const rate = stagger ? 1.13 : .40+.48*load;
  const amplitude = h*(stagger ? .53 : .12+.33*load)*(reducedMotion ? .78 : 1);
  horizontal(c,x,x+w,baseline);
  c.strokeStyle = '#aed6d278';c.lineWidth = .76;c.stroke();
  // Connected oscillators travel across the aperture. Interference distorts the trace only during actual stagger.
  c.beginPath();
  const samples = 72;
  for (let i=0;i<=samples;i++) {
    const u=i/samples, angle=tau*(u*cycles-phaseTime*rate);
    let signal;
    if (stagger) {
      const warp=1.13*Math.sin(u*10.9+phaseTime*2.1)+.42*Math.sin(u*24.8-phaseTime*1.8);
      signal=.60*Math.sin(angle+warp)+.28*Math.sin(angle*1.81+warp+.74)+.12*Math.sin(angle*3.37-.89);
    } else {
      signal=.78*Math.sin(angle)+.22*Math.sin(2*angle+.65+load);
    }
    const taper=Math.min(1,u*11,(1-u)*11), px=x+w*u, py=baseline-amplitude*signal*taper;
    if (i===0) c.moveTo(px,py); else c.lineTo(px,py);
  }
  stroke(c,ink,stagger ? 1.9 : 1.45);
  // The unmodulated lower rule is the actual fraction of the ACS limit already accumulated.
  const base=y+h+3;
  horizontal(c,x,x+w,base);c.lineWidth=.8;c.strokeStyle='#aec7c76e';c.stroke();
  if (load>0) {
    horizontal(c,x,x+w*load,base);
    stroke(c,ink,1.45);
  }
}

function shortcuts(c, keys, alert, alertInk, center, baseline, width, size) {
  if (alert) {
    type(c,alert,center,baseline,size+1,alertInk,width,{align:'center',weight:680});
    return;
  }
  const entries = [[keys.ab,'돌입'],[keys.qb,'회피'],[keys.fly,keys.fly==='상승'?'비행':'상승']];
  const group = width/entries.length;
  for (const [index,[key,name]] of entries.entries()) {
    const binding=key||'—', gap=size*.43;
    c.font='620 '+size+'px "Bahnschrift","Segoe UI",system-ui,sans-serif';
    const keyW=Math.min(group*.52,c.measureText(binding).width+1);
    const nameW=Math.min(group-keyW-gap-3,c.measureText(name).width+1);
    const start=center-width/2+group*(index+.5)-(keyW+gap+nameW)/2;
    type(c,binding,start,baseline,size,'#ddedee',keyW,{weight:620});
    type(c,name,start+keyW+gap,baseline,size,muted,nameW,{weight:540});
  }
}

function repair(c, key, count, x, right, y, small) {
  const size=small?15:21, ink=count ? amber : low;
  const w=right-x, keyW=Math.min(w*.39,Math.max(size*.72,(key.length*.61+.15)*size));
  type(c,key,x,y,size,ink,keyW,{weight:620});
  type(c,'수리',x+keyW+size*.41,y,size,ink,w-keyW-(small?35:48)-size*.48);
  type(c,'×'+count,right,y+1,small?22:34,ink,small?35:52,{align:'right',number:true});
}

export function drawFlightInstruments(c, rect, a, keys, notice, rail, time=0, reducedMotion=false) {
  const [x,y,w,h] = rect;
  if (w<1 || h<1) return;
  const tall=w/h<6.9, narrow=!tall && w<620;
  const designW=tall || narrow?410:1110, designH=tall?88:narrow?52:126;
  const hp=fraction(a.hp/a.maxHp), en=fraction(a.en/a.maxEn), broken=a.stagger>0;
  const pressure=broken?1:fraction(a.impact/a.stability);
  const apInk=hp<.3?low:mint, enInk=a.enDepleted?low:en<.2?amber:cyan;
  const impactInk=stabilityColor(pressure,broken), key=keys.repair||'수리';
  const alert=broken?'ACS 과부하':hp<.3 && a.repair?'AP 위험  ·  '+key+' 수리':a.enDepleted?'EN 재시동 중':notice;
  const alertInk=broken?alarm:hp<.3||a.enDepleted?low:amber;
  c.save();
  c.translate(x,y);c.scale(w/designW,h/designH);
  c.lineJoin='round';c.lineCap='butt';
  if (narrow) {
    // At phone and per-eye widths this two-row face keeps key guides and the waveform legible together.
    type(c,'AP',4,23,13.5,muted,21);
    type(c,String(Math.max(0,Math.ceil(a.hp))),111,24,25,hp<.3?low:white,77,{align:'right',number:true});
    type(c,'EN',128,23,12.5,muted,21);
    type(c,String(Math.round(a.en)),200,23,20,a.enDepleted?low:white,48,{align:'right',number:true});
    charge(c,4,29,107,2.5,hp,apInk,.30,rail);
    charge(c,128,29,72,2.1,en,enInk,.20,rail);
    type(c,'ACS',212,22,10.8,muted,23);
    scope(c,239,9,57,16,pressure,broken,time,reducedMotion,impactInk);
    repair(c,key,a.repair,311,405,23,true);
    shortcuts(c,keys,alert,alertInk,205,47,320,12.7);
  } else if (tall) {
    type(c,'AP',12,31,16,muted,25);
    type(c,String(Math.max(0,Math.ceil(a.hp))),143,32,30,hp<.3?low:white,106,{align:'right',number:true});
    type(c,'EN',161,31,14,muted,23);
    type(c,String(Math.round(a.en)),249,31,23,a.enDepleted?low:white,60,{align:'right',number:true});
    charge(c,12,39,131,2.85,hp,apInk,.30,rail);
    charge(c,161,39,88,2.25,en,enInk,.20,rail);
    repair(c,key,a.repair,269,399,31,true);
    type(c,'ACS',127,59,11.7,muted,26);
    scope(c,158,44,103,18,pressure,broken,time,reducedMotion,impactInk);
    shortcuts(c,keys,alert,alertInk,205,80,301,13.6);
  } else {
    type(c,'AP',45,53,24,muted,53);
    type(c,String(Math.max(0,Math.ceil(a.hp))),392,54,46,hp<.3?low:white,218,{align:'right',number:true});
    type(c,'EN',459,52,21,muted,44);
    type(c,String(Math.round(a.en)),630,53,36,a.enDepleted?low:white,110,{align:'right',number:true});
    charge(c,45,66,347,3.7,hp,apInk,.30,rail);
    charge(c,459,66,171,2.85,en,enInk,.20,rail);
    type(c,'ACS',683,52,17.5,muted,46);
    scope(c,735,29,104,32,pressure,broken,time,reducedMotion,impactInk);
    repair(c,key,a.repair,895,1069,52,false);
    shortcuts(c,keys,alert,alertInk,555,103,512,19);
  }
  c.restore();
}
