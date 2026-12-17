// Marks are transparent carriers: contrast comes from a fine dark edge
// immediately under the light, so the same line can cross fog or a hangar.
export function courseColor(kind){
  return kind==='boss'?'#ffc36c':'#ffe078';
}
export function opticalStroke(c,color,width,edgeWidth=width+1.8){
  c.strokeStyle='rgba(8,20,29,.88)';c.lineWidth=Math.max(edgeWidth,width+1.35);c.stroke();
  c.save();c.shadowBlur=4;c.shadowColor=color;c.strokeStyle=color;c.lineWidth=width;c.stroke();c.restore();
}

export function smoke(c,x,y,w,h,opacity=.32){
  c.save();c.translate(x+w/2,y+h/2);c.scale(w/2,h/2);
  const tint=c.createRadialGradient(0,0,0,0,0,1);
  tint.addColorStop(0,'rgba(8,18,27,'+opacity+')');
  tint.addColorStop(.55,'rgba(8,18,27,'+opacity*.8+')');
  tint.addColorStop(1,'rgba(8,18,27,0)');
  c.fillStyle=tint;c.fillRect(-1,-1,2,2);c.restore();
}

export function courseGlyph(c,x,y,kind,turn,size,color){
  c.save();c.translate(x,y);c.lineCap='round';c.lineJoin='round';
  const point=(x,y)=>[x*size,y*size];
  c.beginPath();
  if(turn!=null){
    c.rotate(turn);
    c.moveTo(...point(-.38,-.52));c.lineTo(...point(.29,0));c.lineTo(...point(-.38,.52));
    c.moveTo(...point(-.77,-.30));c.lineTo(...point(-.39,0));c.lineTo(...point(-.77,.30));
  }else{
    // Negative space in the centre keeps both the target and its reticle visible.
    c.moveTo(...point(-.62,0));c.lineTo(...point(0,-.62));c.lineTo(...point(.62,0));
    c.moveTo(...point(.45,.17));c.lineTo(...point(0,.62));c.lineTo(...point(-.45,.17));
    if(kind==='boss'){
      c.moveTo(...point(-.32,-.65));c.lineTo(...point(0,-.95));c.lineTo(...point(.32,-.65));
    }
  }
  opticalStroke(c,color,Math.max(1.3,size*.125),Math.max(2.6,size*.22));
  c.restore();
}

export function courseCaption(c,text,x,y,color,maxWidth){
  c.save();c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
  c.lineWidth=2.7;c.strokeStyle='rgba(10,23,26,.82)';c.strokeText(text,x,y,maxWidth);
  c.shadowColor=color;c.shadowBlur=3;c.fillStyle=color;c.fillText(text,x,y,maxWidth);c.restore();
}

