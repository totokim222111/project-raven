// Marks are transparent carriers: contrast comes from a fine dark edge
// immediately under the light, so the same line can cross fog or a hangar.
export function courseColor(kind){
  return kind==='boss'?'#ffc36c':'#ffe078';
}
export function opticalStroke(c,color,width,edgeWidth=width+1.8){
  c.strokeStyle='rgba(17,30,34,.67)';c.lineWidth=edgeWidth;c.stroke();
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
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
  c.fillStyle=color;c.fillText(text,x,y,maxWidth);c.restore();
}

