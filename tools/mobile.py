"""Patch the shared Gulf sources only in Raven's generated output."""
import os

def transform(path,data):
    source=data.decode('utf8').replace('\r\n','\n')
    for old,new in rules()[path]:
        if source.count(old)!=1:raise ValueError('Mobile hook moved '+path+' '+old[:64])
        source=source.replace(old,new,1)
    return source.replace('\n',os.linesep).encode('utf8')

def install(dest):
    for path in rules():
        target=dest/'src'/(path+'.mjs')
        target.write_bytes(transform(path,target.read_bytes()))

def rules():
    edits={}
    def edit(path, *pairs):
        edits[path]=pairs
    edit('main',
        ("const sound=new Sound(profile.muted);","""import {installMobileWake} from './raven/mobile-wake.mjs';
const sound=new Sound(profile.muted);
if(mobileScreen)installMobileWake(sound);"""),
        ("  if(e.pointerType==='touch')touchMode=true;","  const wasTouch=touchMode;\n  if(e.pointerType==='touch')touchMode=true;"),
        ("  if(mode!=='hangar')layout();\n},true);","  if(mode!=='hangar'&&wasTouch!==touchMode)layout();\n},true);"),
        ("title.prepareCrossing(Boolean(session","title.prepareCrossing(mobileScreen||Boolean(session"),
        ("if(mode==='intro'&&title&&!title.paused)title.pause();","if(mode==='intro'&&title&&!title.paused&&title.skipAt==null){title.orientationPause=true;title.pause();}"),
        ("rotatePanel.close();\n    input.clear();","rotatePanel.close();\n    if(title?.orientationPause){title.orientationPause=false;if(mode==='intro'&&title.paused)title.pause();}\n    input.clear();"),
        ("if(mode==='title')edition.refreshSave();","if(mode==='title'&&(!mobileScreen||!title.saveCheckAt||stamp>=title.saveCheckAt)){title.saveCheckAt=stamp+500;edition.refreshSave();}"),
        ("  if(!inXR&&mode==='intro')view.resetCamera=true;", """  // Only pace the background render. DOM controls, gamepad polling and
  // the intro handoff above are still processed every display frame.
  if(mobileScreen&&!inXR&&mode==='title'&&title.lastPresented&&stamp-title.lastPresented<32)return;
  if(!inXR&&mode==='intro')view.resetCamera=true;"""),
        ("  if(!blurred)edition?.advanceRadio(game,mode,stamp,()=>{bayCard=null;},sound);","""  if(mobileScreen&&!session&&mode==='battle'&&activeTutorialModal){
    prevTime=stamp;accum=0;return;
  }
  if(!blurred)edition?.advanceRadio(game,mode,stamp,()=>{bayCard=null;},sound);"""))
    edit('engine/audio',("      if(this.ctx.state!=='running'&&!this.waking){","      if(this.wakeMobile)this.wakeMobile();\n      else if(this.ctx.state!=='running'&&!this.waking){"))
    edit('engine/score-player',
        ("    for(const key of Object.keys(scoreTracks)){","""    // Mobile media sessions are scarce. Two primed elements suffice for
    // the current track and the next crossfade. Assign the file on demand.
    const handheld=!!this.mobile;
    for(const key of handheld?['spare-0','spare-1']:Object.keys(scoreTracks)){"""),
        ("    const spec=scoreTracks[key],audio=this.primed.get(key)??new Audio();\n    this.primed.delete(key);","""    const slot=this.mobile?this.primed.keys().next().value:key;
    const spec=scoreTracks[key],audio=this.primed.get(slot)??new Audio();
    this.primed.delete(slot);"""))
    edit('render/view',("compactFlight(quality){return this.renderer.xr.isPresenting&&(this.standalone||quality==='low');}",
         """compactFlight(quality){
    if(this.renderer.xr.isPresenting)return this.standalone||quality==='low';
    return quality!=='high'&&globalThis.document?.documentElement?.dataset?.device==='mobile';
  }"""))
    return edits
