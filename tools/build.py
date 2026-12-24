"""Build the public game from source with prepacked runtime assets."""
import argparse
import hashlib
import json
import os
import math
import re
from pathlib import Path
import shutil
import tempfile
import subprocess
import time
ROOT = Path(__file__).resolve().parents[1]
GULF = ROOT / "engine"

def contract_view(source):
    """Install the optional contract camera offset in the shared flight renderer."""
    before=b"    const ground=(run.stage.cameraFloor??run.stage.groundHeight)?.call(run.stage,camGoal.x,camGoal.z,a)??"
    assert source.count(before)==1, before
    eol=b"\r\n" if b"\r\n" in source else b"\n"
    hook=eol.join((
        b"    const offset=run.stage.mission?.cameraOffset?.(run,cameraPivot,{distance:d,height,side,previous:this.camera.position});",
        b"    if(offset){camGoal.set(offset.x,offset.y,offset.z);if(offset.snap)this.resetCamera=true;}",
        before,
    ))
    source=source.replace(before,hook)
    changes=(
        # The renderer calls configureField on every frame. A Raven palette
        # does not imply mobile rendering on the desktop.
        (b"setFlightSky?.(!!this.stage.ravenLook||compact||",
         b"setFlightSky?.(this.stage.sounding?(immersive||this.governor.budget.filmMode==='direct'):!!this.stage.ravenLook||compact||"),
        (b"    if(this.shake&&!this.lowMotion){",
         b"    if(!this.renderer.xr.isPresenting&&run.route?.step?.camera){run.route.step.camera(this.camera,aim,this.lowMotion?0:run.route.elapsed,run.route.hitAt);this.resetCamera=true;}"+eol+
         b"    if(!this.renderer.xr.isPresenting&&!this.lowMotion)run.stage.rift?.shake(this.camera.position,run.time);"+eol+
         b"    if(!this.renderer.xr.isPresenting&&!this.lowMotion)run.route?.contacts?.shake(this.camera.position,run.time);"+eol+
         b"    if(this.shake&&!this.lowMotion){"),
        (b"return warmStereoScene(this.renderer,this.scene,this.camera,this.canvasPanels);",
         b"this.fieldBatches.field.userData.prepareWorldEffects?.(this);return warmStereoScene(this.renderer,this.scene,this.camera,this.canvasPanels);"),
        (b"const compactRavenEffects=xr&&Boolean(run.stage.ravenLook);",
         b"this.fieldBatches.field.userData.prepareWorldEffects?.(this);"+eol+
         b"    if(this.archiveEyeGuard)this.archiveEyeGuard.value=xr?(run.stage.episode===8?2:Number(run.stage.episode===7)):0;"+eol+
         b"    const compactRavenEffects=xr&&Boolean(run.stage.ravenLook);"),
        (b"let visible=(b.hp>0||loss?.hullVisible)&&!b.departed&&!b.spec?.fieldModel&&(!this.titlePresentation||i<0);",
         b"let visible=(b.hp>0||loss?.hullVisible||b.abyssDisabled)&&!b.departed&&!b.spec?.fieldModel&&(!this.titlePresentation||i<0);"),
        (b"      if(e.type==='repair'||e.type==='zone'||e.type==='service'){",
         b"      if((e.type==='repair'||e.type==='zone'||e.type==='service')&&!this.run.stage.mission?.quietWorldCue?.(e)){"),
        (b"life=hostile?.16:.21;", b"life=this.run.stage.episode===8?.095:hostile?.16:.21;"),
        (b"life:.11,max:.11,size:3.8,color:0xffc188",
         b"life:this.run.stage.episode===8?.095:.11,max:this.run.stage.episode===8?.095:.11,size:3.8,color:e.color??0xffc188"),
        (b"this.optics.lightBeam(e.pos,e.end,diameter,color,life);",
         b"this.optics.lightBeam(e.pos,e.end,diameter,e.color??color,life);"),
        (b"if(run.time>=this.dustAt && a.grounded",
         b"if(run.stage.episode!==8&&run.time>=this.dustAt && a.grounded"),
        (b"const retreat=compactRavenEffects&&",
         b"const breakwater=run.stage.episode===8&&run.actor.z>600;"+eol+
         b"    const retreat=(compactRavenEffects||run.stage.episode===8)&&"),
        (b"this.streaks.radiusScale=retreat?.24:compactRavenEffects?.42:1;",
         b"this.streaks.radiusScale=retreat?.24:breakwater?.27:compactRavenEffects?.42:1;"),
        (b"this.beams.radiusScale=retreat?.38:compactRavenEffects?.58:1;",
         b"this.beams.radiusScale=retreat?.30:breakwater?.28:compactRavenEffects?.58:1;"),
        (b"const exhaustInstances=compactRavenEffects?boundStereoExhaust(this.driveJets,eyes):null;",
         b"if(retreat&&!xr)this.camera.updateMatrixWorld();"+eol+
         b"    const exhaustInstances=compactRavenEffects||retreat?boundStereoExhaust(this.driveJets,xr?eyes:[this.camera]):null;"),
        (b"    if(compactRavenEffects){"+eol+b"      this.driveJets.flow.count=exhaustInstances;",
         b"    if(exhaustInstances!=null){"+eol+b"      this.driveJets.flow.count=exhaustInstances;"),
        (b"    if(retreat){", b"    if(retreat||breakwater){"),
        (b"data[i*16+axis]*=.54;", b"data[i*16+axis]*=retreat?.42:.61;"),
        (b"this.ordnance.update(this,run,this.quality==='low'||xr,this.lowMotion);",
         b"const ordnanceRun=run.stage.episode===8&&run.projectiles.some(p=>p.ink)?"+eol+
         b"      Object.assign(Object.create(run),{projectiles:run.projectiles.filter(p=>!p.ink)}):run;"+eol+
         b"    this.ordnance.update(this,ordnanceRun,this.quality==='low'||xr,this.lowMotion);"),
        (b"const fov=(this.camera.aspect<1.5?69:62)+(this.assaultVisual??0)*8+squat*10;",
         b"const fov=(run.stage.mission?.cameraFov?.(run)||boss&&anchor.fov||(this.camera.aspect<1.5?69:62))+(this.assaultVisual??0)*8+squat*10;"),
    )
    for original,replacement in changes:
        assert source.count(original)==1, original
        source=source.replace(original,replacement)
    return source


def shell(text):
    text = text.replace('<a href="./field-review.html">전후 비교</a>', '')
    text = text.replace("<title>슈퍼 AI 대전 · Gulf Sortie</title>", "<title>프로젝트 레이븐 · 슈퍼 AI 대전</title>")
    text = text.replace("<b>GULF SORTIE</b>", "<b>PROJECT RAVEN</b>").replace('data-screen="hangar"', 'data-screen="boot" data-campaign="raven"')
    start = text.index('<main id="home"')
    end = text.index('</main>', start) + len('</main>')
    text = text[:start] + '''<main id="home" class="raven-home" data-hangar-screen="dock" hidden>
<header class="raven-header">
  <div class="raven-callsign"><svg aria-hidden="true"><use href="#sym-wing"/></svg><strong>RAVEN</strong></div>
  <button id="h1-return" data-hangar-action="return-tab" hidden>‹ 브리핑으로</button>
  <nav class="raven-nav" aria-label="격납고">
    <button id="nav-contracts" data-hangar-action="section/operations">미션</button>
    <button id="nav-arena" data-hangar-action="section/arena">아레나</button>
    <button id="nav-maintenance" data-hangar-action="section/assembly">어셈블리</button>
    <button id="nav-shop" data-hangar-action="section/shop">상점</button>
    <button id="nav-management" data-hangar-action="section/management">관리</button>
  </nav>
  <div class="raven-funds"><output id="credits">0 CR</output><button id="raven-b" data-hangar-action="bench/upgrade"><span>B 0</span><progress max="100" aria-label="다음 B 강화까지" hidden></progress><small> · 강화 0</small></button></div>
  <button id="h1-mail" data-hangar-action="bench/mail">메일 0</button>
  <button class="icon" id="settings" data-hangar-action="bench/settings" aria-label="설정"><span aria-hidden="true">⚙</span></button>
</header>
<div id="raven-preview" aria-hidden="true"></div>
<section class="raven-console" aria-label="격납고 단말" hidden></section>
<div class="raven-base"><small class="h3-tab-keys">Q/E 탭 · 방향키 이동 · Enter 확정 · Esc 뒤로</small><div class="raven-legend" aria-label="선택, 뒤로, 항목 이동"></div><button class="sub-button" id="vr-bay" hidden><svg aria-hidden="true"><use href="#sym-vr"/></svg>VR 격납고</button><button data-hangar-action="console-close" id="h1-close">콘솔 닫기</button></div>
</main>''' + text[end:]
    text=text.replace('</head>',"""<script>(()=>{const ua=navigator.userAgent;
const headset=/OculusBrowser|Quest|PicoBrowser|Pico Neo|Wolvic| VR /i.test(ua);
const mobile=/Android|iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
window.__ravenDevice=headset?'headset':mobile?'mobile':'desktop';
document.documentElement.dataset.device=window.__ravenDevice;})()</script></head>""",1)
    text=text.replace('</body>',(ROOT/'native/orientation.html').read_text('utf8')+'</body>',1)
    touch_start=text.index('<div id="touch">')
    touch_end=text.index('</div>',text.index('<div class="touch-flight">',touch_start))+len('</div>')
    touch_end=text.index('</div>',touch_end)+len('</div>')
    text=text[:touch_start]+(ROOT/"native/thumb-drive.html").read_text("utf8").strip()+text[touch_end:]
    text = text.replace('기체 내구도 HP', '기체 내구도 AP')
    text = text.replace('<div class="mission-hud', '<small id="raven-identity" hidden></small><div class="mission-hud')
    text = text.replace('aria-labelledby="panel-title"><div class="panel-top">','aria-labelledby="panel-title"><header class="raven-panel-header"><div class="panel-top">')
    text = text.replace('<h2 id="panel-title"></h2><div id="panel-body">','<h2 id="panel-title"></h2></header><div id="panel-body">')
    text = text.replace('<aside id="comms"', '<output id="raven-narration" class="glass-access" aria-live="polite" hidden></output><aside id="comms"')
    return text.replace('</body>', '<aside id="raven-home-radio" role="status" hidden><span class="raven-return-portrait" aria-hidden="true"></span><div><b></b><span class="return-copy"></span></div></aside></body>')

def title_shell(html):
    emblem=(ROOT/"art-source/ui/emblem.svg").read_text("utf8")
    mark=(ROOT/"art-source/ui/wordmark.svg").read_text("utf8")
    boot_emblem=emblem.replace('id="rv-', 'id="boot-rv-')
    html=html.replace(
        'content="width=device-width,initial-scale=1,viewport-fit=cover"',
        'content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"',
    )
    html=html.replace("</head>", """<style>
html,body{background:#071017}#raven-boot{position:fixed;inset:0;z-index:90;display:grid;align-content:start;justify-items:center;padding-top:calc(42vh - 26px);background:#071017;color:#8fb0ae;font:500 11px system-ui,sans-serif;letter-spacing:.12em;pointer-events:none}
#raven-boot svg{width:64px;height:auto;opacity:.55;animation:boot-pulse 2.4s ease-in-out infinite alternate}
#raven-boot progress{appearance:none;width:160px;height:1px;border:0;margin:14px 0 8px;background:#29414a;accent-color:#83e5d8}
#raven-boot[data-ready=true]{opacity:0;visibility:hidden;transition:opacity .6s,visibility 0s .6s}
@keyframes boot-pulse{from{opacity:.45}to{opacity:.65}}[hidden]{display:none!important}
</style>
</head>""",1)
    start=html.index('<main id="home"')
    title=f'''<div id="raven-boot" role="status">{boot_emblem}<progress max="1" value=".1" aria-label="시스템 점검 진행률"></progress><span>PROJECT　RAVEN</span></div>
<section id="raven-title" aria-label="프로젝트 레이븐 타이틀" hidden>
  <div class="raven-title-brand">{emblem.replace('<svg ', '<svg class="raven-title-emblem" ',1)}
    {mark.replace('<svg ', '<svg class="raven-title-mark" ',1)}
    <h1><small>PROJECT</small><b>RAVEN</b></h1>
    <div class="raven-title-name"><strong>프로젝트 레이븐</strong></div>
  </div>
  <div class="raven-title-vr">
    <button data-title-action="vr" hidden><svg aria-hidden="true"><use href="#sym-vr"/></svg><span>VR로 시작</span></button>
    <small class="raven-title-vrhint">트리거를 당기거나 화면 아무 곳이나 누르면 VR로 들어갑니다</small>
  </div>
  <div class="raven-title-rail">
    <output class="raven-title-save" aria-label="저장 요약"></output>
    <nav aria-label="타이틀 메뉴">
      <button data-title-action="continue" disabled>이어하기</button>
      <button data-title-action="new">새 출격</button><button data-title-action="replay">오프닝 감상</button><button data-title-action="settings">설정</button>
    </nav>
  </div>
  <small class="raven-title-controls">↑↓ 선택　 Enter 확정　 Esc 뒤로</small>
  <small class="raven-title-build"><a class="return-transfer" hidden></a>K–17　 /　 로그인항</small>
  <div class="ferry-reel" hidden><span></span><b></b></div>
  <div class="ferry-loading" hidden><span>항로 연결 중</span><output>15%</output><progress max="1" value=".15" aria-label="접속 진행률"></progress><small></small></div>
  <section class="raven-title-confirm" role="alertdialog" aria-modal="true" aria-labelledby="title-confirm-label" hidden>
    <h2 id="title-confirm-label"></h2><p></p><output></output><small></small>
    <div><button data-title-action="cancel">취소</button><button data-title-action="hold"></button></div>
  </section>
  <aside class="raven-intro">
    <output class="raven-title-caption" aria-live="polite"></output>
    <div class="raven-title-sync" hidden><span></span><progress max="1" value="0" aria-label="신경망 동기화"></progress></div>
    <button data-title-action="skip">길게 눌러 건너뛰기</button><button data-title-action="pause">일시정지</button>
  </aside>
</section>'''
    return html[:start]+title+html[start:]


def contract_main(text):
    """Connect the Raven radio lifecycle to the archived Gulf entry point."""
    hooks = [
        ("if(!next||edition&&!edition.available(next.episode))return;",
         "if(!next||edition&&!(next.trainingId||next.emplacementTest?edition.hangarUnlocked():edition.available(next.episode)))return;"),
        ("missionCode='MISSION '+String(stage.episode).padStart(2,'0');briefDetail=false;",
         "missionCode=stage.trainingId?stage.arena.format:'MISSION '+String(stage.episode).padStart(2,'0');briefDetail=false;"),
        ("if(report)by('hangar-return').textContent=String(report.episode).padStart(2,'0')+'장 '+(report.won?'작전 완료':'귀환')+'　·　'+report.summary.at(-1).value;",
         """if(report)by('hangar-return').textContent=(report.trainingId?report.kicker+' · '+report.title:
    String(report.episode).padStart(2,'0')+'장 '+(report.won?'작전 완료':'귀환'))+'　·　'+report.summary.at(-1).value;"""),
        ("if(mode==='dock'&&game?.status==='active'){selectOperation(game.stage.arenaRank?stage:game.stage.episode-1);",
         "if(mode==='dock'&&game?.status==='active'){selectOperation(game.stage.arenaRank||game.stage.trainingId||game.stage.emplacementTest?stage:game.stage.episode-1);"),
        ("if(game?.status==='active'){selectOperation(game.stage.arenaRank?stage:game.stage.episode-1);pause(true);",
         "if(game?.status==='active'){selectOperation(game.stage.arenaRank||game.stage.trainingId||game.stage.emplacementTest?stage:game.stage.episode-1);pause(true);"),
        ("selectOperation(game.stage.arenaRank?stage:game.stage.episode-1);view.leaveMissionBay();resume();",
         "selectOperation(game.stage.arenaRank||game.stage.trainingId||game.stage.emplacementTest?stage:game.stage.episode-1);view.leaveMissionBay();resume();"),
        ("selectOperation(game.stage.arenaRank?game.stage:game.stage.episode-1);",
         "selectOperation(game.stage.arenaRank||game.stage.trainingId||game.stage.emplacementTest?game.stage:game.stage.episode-1);"),
        ("const hold=op.arenaRank||won&&run.combatComplete?", "const hold=op.arenaRank||op.trainingId||won&&run.combatComplete?"),
        ("if(op.arenaRank||won&&run.combatComplete)", "if(op.arenaRank||op.trainingId||won&&run.combatComplete)"),
        ("next=won&&!op.arenaRank&&stageList[op.episode]", "next=won&&!op.arenaRank&&!op.trainingId&&stageList[op.episode]"),
        ("  if(won){\n    const settle=()=>{", "  if(won||op.trainingId){\n    const settle=()=>{"),
        ("if(edition?edition.settle(profile,run,sound):settleAward(storage,profile,run))forgetCheckpoint(storage,op,run.runId);",
         "if(edition?edition.settle(profile,run,sound):settleAward(storage,profile,run)){if(!op.trainingId)forgetCheckpoint(storage,op,run.runId);}"),
        ("if(!record&&parked){forgetCheckpoint", "if(!record&&parked&&!stage.trainingId){forgetCheckpoint"),
        ("else{mode='hangar';resetHangar(true);layout();refreshCards();",
         "else{mode='hangar';resetHangar(true);layout();if(report?.trainingId&&!stageTesting)drawHangar(true);refreshCards();"),
        ("if(coarse()&&input.device!=='pad')return {repair:", "if(input.device==='touch')return {repair:"),
        ("const order=sightSlotOrder(device,input.bindings);", "const order=sightSlotOrder('xr',input.bindings);"),
        ("    const device=session?'xr':input.device==='pad'?'pad':coarse()?'touch':'key';\n", ""),
        ("      if(session)flightPose.beforeStep(game);", """      if(session)flightPose.beforeStep(game);
      if(game.stage.id==='raven-sovereign-border')game.borderViewYaw=session?view.courseHeading():null;
      if(game.stage.episode===7)game.archiveViewYaw=session?view.courseHeading():null;
      if(game.stage.episode===8)game.abyssViewYaw=session?view.courseHeading():null;"""),
        ("courseOverlay.draw(contact,contact&&view.courseBearing(contact.anchor),courseAvoid(run));",
         """const marker=run.cinematic||run.fireControl?.engaged||run.fireControl&&run.target||sightState(run)==='locked'||run.interaction?.action==='scan'?null:contact;
  courseOverlay.draw(marker,marker&&view.courseBearing(marker.anchor),courseAvoid(run));"""),
        ('#pause-btn,.touch-wing,.touch-flight', '#pause-btn,.touch-wing,.touch-flight,.touch-targeting'),
        ('#touch .touch-wing,#touch .touch-flight', '#touch .touch-wing,#touch .touch-flight,#touch .touch-targeting'),
        ("view.radioXR(xrScreen?null:game.comms.current);", "view.radioXR(null);"),
        ("reportMarkup(report)+(retry?'<p>'+checkpointName(retry)+'</p>':'')+actions,false);",
         "'<div class=\"report-scroll\">'+reportMarkup(report)+(retry?'<p>'+checkpointName(retry)+'</p>':'')+'</div>'+actions,false);"),
        ("game=next;debriefDelay=0;", "game=next;game.xrHardTracking=session?profile.xrHardTracking:null;edition.attachRadio(game,sound);debriefDelay=0;"),
        ("if(stage.episode===1&&!record)beginArrival(game);",
         "if(stage.episode===1&&!record&&!stage.mission?.liveLaunch)beginArrival(game);"),
        ("const recordedAudio=sound.sortieReady();",
         "if(!switching){const tail=edition?.waitForRadio(previous,sound,was==='pause');if(tail)await tail;}\n    const recordedAudio=sound.sortieReady();"),
        ("    sound.stopVoice();\n    const art=", "    if(!switching)edition.stopRadio(sound);\n    const art="),
        ("view?.leaveSeat();sound.pause();", "view?.leaveSeat();sound.pause(!!previous?.comms.play);"),
        ("input.setActive(false);sound.pause();accum=0", "input.setActive(false);sound.pause(!!game.comms.play);accum=0"),
        ("sound.unlock();sound.cue('resume');", "sound.unlock();sound.resumeStory();sound.cue('resume');"),
        ("function resume(){\n  if(!game||game.status!=='active')return;",
         "function resume(){\n  if(!game||game.status!=='active')return;\n  game.xrHardTracking=session?profile.xrHardTracking:null;"),
        ("  if(mode==='loading')return presentLoading();\n  if(mode==='title'||mode==='intro')return presentTitle(stamp,blurred);", """  if(!blurred)edition?.advanceRadio(game,mode,stamp,()=>{bayCard=null;},sound);
  if(mode==='loading')return presentLoading();
  if(mode==='title'||mode==='intro')return presentTitle(stamp,blurred);"""),
        ("""    heardEnemy=receiveRadio(game.comms.enemy.current,heardEnemy,'enemy');
    heardCall=receiveRadio(game.comms.current,heardCall,'ally');""", """    if(!game.comms.play){
      heardEnemy=receiveRadio(game.comms.enemy.current,heardEnemy,'enemy');
      heardCall=receiveRadio(game.comms.current,heardCall,'ally');
    }"""),
        ("if(!session&&game.time>=nextHud){refreshHud();nextHud=game.time+.034;}",
         "if(!session&&(game.time>=nextHud||game.combatComplete||game.comms.busy)){refreshHud();nextHud=game.time+.034;}"),
        ("function routeOrder(run){", """function routeOrder(run){
  if(run.stage.benchmark&&run.benchBrief)return '도선　 ·　'+run.stage.benchmark.rank+'　'+run.stage.benchmark.name;
  if(run.stage.arenaRank)return run.arenaCountdown?'':run.stage.winLabel;
  if(run.stage.id==='raven-sovereign-border'&&run.escape){
    if(!run.combatComplete)return run.stage.mission.order(run);
    if(!run.clearPresentationReady)return '';
  }
  if(!run.combatComplete&&run.stage.mission?.liveLaunch&&run.scanLabel)return run.scanLabel.text;"""),
        ("const run=game,a=run.actor,t=run.target;by('objective').textContent=routeOrder(run);",
         """const run=game,a=run.actor,t=run.target;by('objective').textContent=routeOrder(run);
  const identity=by('raven-identity'),showIdentity=!!(run.stage.arena||run.stage.mission?.callsign)&&!run.arenaCountdown;
  identity.hidden=!showIdentity;
  const ownFrame=run.stage.arena?run.frame.name:run.callsign;
  if(showIdentity&&identity.textContent!==ownFrame)identity.textContent=ownFrame;"""),
        ("'    '+game.partner.name,", "'    '+(game.stage.mission?.callsign?game.callsign:game.partner.name),"),
        ("function refreshComms(){", """function refreshComms(){
  const narration=by('raven-narration'),voice=game.comms.narrator;
  narration.hidden=!voice;
  if(voice&&narration.textContent!==voice.text)narration.textContent=voice.text;
  const receiver=game.stage.mission?.callsign?game.callsign:null;
  if(receiver)briefRadio.dataset.receiver=receiver;
  else delete briefRadio.dataset.receiver;"""),
    ]
    for before, after in hooks:
        if text.count(before) != 1:
            raise ValueError(f"Raven entry point changed: {before}")
        text = text.replace(before, after)
    # Attach Raven's packaged deck input and departure to the archived entry point.
    for before, after in [
        ("function mountHangar(){\n  const home=by('home');",
         "function mountHangar(){\n  const home=by('home');\n  edition.mountHangar(home,hangarEnv,()=>mode==='hangar'&&!panel.open);"),
        ("  editor.mount(by('binding-editor'));",
         "  editor.mount(by('binding-editor'));\n  edition?.hangarSettings(by('panel-body'),name=>sound.cue(name));"),
        ("flightSettings.slice(cockpitSettings.length)", "flightSettings.filter((s,i)=>i>=cockpitSettings.length||s.key==='xrHardTracking')"),
        ("    row.innerHTML='<b>'+label+'</b><div>'+values.map",
         "    row.setAttribute('role','group');row.setAttribute('aria-label',label);\n    row.innerHTML='<b>'+label+'</b><div>'+values.map"),
        ("['quality','optics','hudBrightness','warningLevel']", "['quality','optics','hudBrightness','warningLevel','xrHardTracking']"),
        ("  profile[key]=value;\n  if(view&&key==='quality')",
         "  profile[key]=value;\n  if(game&&session&&key==='xrHardTracking')game.xrHardTracking=value;\n  if(view&&key==='quality')"),
        ("      if(record&&!candidate.checkpointId)", "      candidate.xrHardTracking=session?profile.xrHardTracking:null;\n      if(record&&!candidate.checkpointId)"),
        ("  session=null;input.immersive=false;input.resetXR();",
         "  session=null;if(game)game.xrHardTracking=null;input.immersive=false;input.resetXR();"),
        ("show('result',String(op.episode).padStart(2,'0')+'　/　'+(won?'MISSION COMPLETE':'SIGNAL LOST'),report.title,",
         "show('result',report.kicker??String(op.episode).padStart(2,'0')+'　/　'+(won?'MISSION COMPLETE':'SIGNAL LOST'),report.title,"),
        ("openDock(stageList[report.episode]?report.episode:undefined)", "openDock(!report.arena&&!report.trainingId&&stageList[report.episode]?report.episode:undefined)"),
        ("  edition.hangar.reset();\n  if(mode==='hangar'&&!stageTesting)drawHangar();",
         "  edition.hangar.begin(returning,report?.trainingId);\n  if(mode==='hangar'&&!stageTesting)drawHangar();"),
        ("  resetHangar(returning);\n  hide();xrPage('dock','dock');",
         "  resetHangar(returning);\n  if(edition)deckQuick=edition.deckStart();\n  hide();xrPage(edition?.hangar.state.screen??'dock','dock');"),
        ("&&!deckQuick&&!['diagnostics','hangar-help','launch','campaign-save'].includes(xrScreen)",
         "&&!deckQuick&&!['diagnostics','hangar-help','launch','campaign-save','act1','settings'].includes(xrScreen)"),
        ("  deckQuick=!deckQuick;deckTravel=false;deckStation=deckProximity=null;",
         "  if(xrScreen==='act1')return;\n  deckQuick=!deckQuick;deckTravel=false;deckStation=deckProximity=null;\n  edition.hangar.remember('last',deckQuick?'console':'roam');"),
        ("    edition.toggleDeck(arg);bayCard=null;",
         "    if(!edition.deckToggle(arg))edition.toggleDeck(arg);bayCard=null;"),
        ("  if(action==='hangar-travel'){", "  if(action==='hangar-roam'){toggleDeck();return true;}\n  if(action==='hangar-travel'){"),
        ("function xrPage(name,cue){\n  if(xrScreen!==name)walking.clear();",
         "function xrPage(name,cue){\n  if(xrScreen!==name)walking.clear();\n  if(xrScreen==='settings'&&name==='dock'&&deckStation==='settings')deckStation=null;"),
        ("deckProximity=arg;bay.quickAnchor=null;sound.cue('step');selectDeckStation(arg);",
         "deckProximity=arg;deckQuick=deckTravel=false;deckStation=null;bay.quickAnchor=null;sound.cue('step');edition.hangar.reset();drawHangar();"),
        ("if(verb==='station'){w.remote=arg;selectDeckStation(arg);}",
         "if(verb==='station'){if(!w.stations.find(s=>s.id===arg)?.awake)return true;w.remote=arg;selectDeckStation(arg);}"),
        ("""      const nearby=view.missionBay.workshop?.nearest?.id??null;
      if(spatialDeck()&&!bayDeparture&&deckProximity!==nearby){
        deckProximity=nearby;
        if(nearby&&(deckStation!=='socket'||!view.missionBay.workshop.socketNear)){
          view.missionBay.workshop.remote=null;selectDeckStation(nearby);
        }
      }""", "      deckProximity=view.missionBay.workshop?.nearest?.id??null;"),
        ("      if(session&&xrScreen==='settings')bayCard.lines.push(",
         "      if(session&&xrScreen==='settings')bayCard.lines.push(edition.deckSetting(),"),
        ("""    if(deckStation==='socket'&&(edition.hangar.state.screen!=='assembly'||!edition.hangar.state.column)){
      deckStation=deckProximity==='service'?'service':null;
      if(deckStation){edition.hangar.enterStation('service',hangarEnv);return;}
    }""",
         """    if(edition.hangar.state.screen==='dock'){
      if(deckStation==='socket')deckProximity=null;
      deckStation=null;deckQuick=false;
    }"""),
        ("edition.hangar.setPartLayout(partBoard.rows,spatialDeck()?7:partBoard.stats);",
         "edition.hangar.setPartLayout(12,9,12,3);"),
        ("meter.querySelector('small').textContent='다음 강화 '+card.ravenProgress+'/100';",
         "meter.querySelector('small').textContent=' · 강화 '+(card.steps??0)+(card.grade?' · '+card.grade:'');"),
        ("const stats=Math.max(2,Math.floor((height-(landscape?210:375))/29));",
         "const stats=landscape?7:10;"),
        ("const landscape=height<=360&&width>height;", "const landscape=height<=450&&width>height;"),
        ("edition.frame(),canvas=by('home')", "edition.hangarFrame(),canvas=by('home')"),
        ("edition.flatHangar(edition.hangar.card(hangarContext())", "edition.flatHangar(edition.hangar.presentation(hangarContext())"),
        ("?edition.hangar.card(hangarContext()):bayDispatch", "?edition.hangar.presentation(hangarContext()):bayDispatch"),
        ("if(inHangarMenus())bayCard.point=", """if(inHangarMenus()&&bayCard.console&&['assembly','shop','paint'].includes(bayCard.screen)){
        const card=bayCard;
        card.refreshConsole=()=>Object.assign(card,edition.hangar.presentation(hangarContext()),{outfit:edition.hangarFrame()});
        card.peekPart=action=>{
          if(!edition.hangar.peekPart(action)&&!edition.hangar.peekPaint(action))return false;
          card.refreshConsole();
          return true;
        };
      }
      if(inHangarMenus()&&!bayCard.console)bayCard.point="""),
        ("Object.assign(bayCard,edition.hangar.card(hangarContext()));", "Object.assign(bayCard,edition.hangar.presentation(hangarContext()));"),
        ("const rowCount=Math.max(1,Math.floor((height-158)/54));", "const rowCount=12;"),
        ("  return [rowCount,stats];", "  return [rowCount,stats,landscape?9:15];"),
        ("  if(id==='settings'){edition.hangar.reset();xrPage('settings');return;}", ""),
        ("xrPage(edition?'dock':'menu',edition?'hangarBack':'back')",
         "xrPage(edition?edition.hangar.state.screen:'menu',edition?'hangarBack':'back')"),
        ("  edition.hangar.reset();xrPage('dock',deckQuick?'open':'hangarBack');",
         "  edition.hangar.setMode(deckQuick?'console':'roam');xrPage(edition.hangar.state.screen,deckQuick?'open':'hangarBack');"),

        ("const partButton=target=>target.closest('.raven-console[data-part-column] button[data-hangar-action]');", "const partButton=target=>target.closest('.raven-console[data-part-column] button[data-hangar-action],.h3-console .part-column button[data-hangar-action]');"),
        ("bayCard.outfit=edition.frame();", "bayCard.outfit=edition.hangarFrame();"),
        ("  if(bayDeparture||busy)return;\n  bayDeparture=", "  if(bayDeparture||busy)return;\n  if(edition){start(false,record);return;}\n  bayDeparture="),
        ("function prepare(resources,hangarOnly=false){", "function prepare(resources,hangarOnly=false,keepDeck=false){"),
        # SORTIE-SKY-SHOP: before the launch door opens, the cockpit must show 12 consecutive frames within 1.5x
        # its usual interval (the same rule as the shutter's settle), measured on the cockpit's own frames.
        ("async function shutterSlot(){await nextSlot();}", """async function shutterSlot(){await nextSlot();}
let steadyWatch=null;
function steadyFrames(rate=72){
  return new Promise(resolve=>{steadyWatch={rate,seen:[],streak:0,limit:null,last:null,resolve};});
}
function watchSteady(stamp){
  const w=steadyWatch;if(!w)return;
  const interval=w.last==null?null:stamp-w.last;w.last=stamp;
  if(interval==null||interval<=0)return;
  // Re-sample the actual cockpit cadence. A refresh change after the first
  // dozen frames must not leave the launch waiting for the old rate forever.
  w.seen.push(interval);if(w.seen.length<12)return;
  if(w.seen.length>12)w.seen.shift();
  const sorted=w.seen.slice().sort((a,b)=>a-b);
  w.limit=1.5*Math.max(1000/(w.rate||72),sorted[sorted.length>>1]);
  w.streak=0;
  for(const value of w.seen)w.streak=value<=w.limit?w.streak+1:0;
  if(w.streak>=12){steadyWatch=null;w.resolve();}
}"""),
        ("  gate.frame(stamp);\n  if(gate.failure&&!gate.failure.handled)", "  gate.frame(stamp);watchSteady(stamp);\n  if(gate.failure&&!gate.failure.handled)"),
        ("    else{sound.cue('hangarLaunch');start(false,record);}", "    else{if(!edition)sound.cue('hangarLaunch');start(false,record);}"),
        # SORTIE-SKY-SHOP: the console boards keep their last painting while the launch folds them away (no 2 MP
        # re-upload on the press frame or after it), as they do while a shutter fades the hangar out.
        ("  surfaceHold.active=!!session&&gate.phase==='out';", "  surfaceHold.active=!!session&&(gate.phase==='out'||!!edition?.hangar.launch.active);"),
        ("        view.onWreckImpact=e=>", """        if(keepDeck&&mode==='hangar'&&hangarPreview){
          by('raven-preview').append(renderer.domElement);hangarPreview.width=0;
        }
        view.onWreckImpact=e=>"""),
        ("    const recordedAudio=sound.sortieReady();\n    if(was==='battle')pause();",
         """    const recordedAudio=sound.sortieReady();
    const deckLaunch=edition&&!stage.arenaRank&&!stage.trainingId&&!stage.emplacementTest&&!stageTesting&&!toBay&&!switching&&!requestXR&&(was==='hangar'||was==='dock');
    const resourceTask=import('./render/loading-resources.mjs');
    if(deckLaunch){
      // SORTIE-SKY-SHOP: the launch starts at once (fold -> seat -> briefing). The next field is prepared during the
      // closed cockpit, frame by frame (4 ms work slices), and the door opens only once it is ready and the
      // cockpit frames are steady again. No loading card: if the field is late, the cockpit holds before the door.
      // The battle opens from the film's final black (first two frames held, 0.5 s fade in the headset) as before.
      input.setActive(false);
      const launch=edition.beginLaunch(!!session,sound,stage);
      const telemetry=edition.hangar.launch.active;
      const readyMark=(percent,label)=>{if(telemetry)telemetry.preparation={percent,label,tip:sortieTip(stage,record)};};
      readyMark(8,'발진 승인');
      const resources=await flight.wait(resourceTask);
      ensureRenderer(resources);
      readyMark(18,'조종석 연결');
      await flight.wait(edition.launchSeated());
      readyMark(32,'전장 연결');
      for(const [key,value] of Object.entries(prepared))loading.setStage(key,value);
      await flight.wait(prepare(resources,false,was==='hangar'));
      readyMark(56,'기체 동기화');
      candidate=edition.sortie(stage,record);
      candidate.xrHardTracking=session?profile.xrHardTracking:null;
      if(record&&!candidate.checkpointId)throw new Error('Checkpoint no longer matches this stage');
      const briefed=edition.launchBriefed();
      if(briefed)candidate.comms.briefed=new Set([briefed]);
      view.bind(candidate);
      const id=record?.frame??profile.frame;
      await flight.wait(Promise.all([edition.prepareModels(),session?view.enterSeat():null,view.prepareArmor(id),view.glass.primeRadio(candidate),recordedAudio]));
      readyMark(80,'시야 보정');
      if(session)await flight.wait(view.warmResultBay(id,edition.frame()));
      await flight.wait(new Promise((resolve,reject)=>{flight.preview={run:candidate,resolve,reject};}));
      readyMark(94,'출격 점검');
      if(session)await flight.wait(steadyFrames(session.frameRate));
      readyMark(100,'출격 준비 완료');
      flight.readyAt=performance.now();
      edition.launchOutside(view);
      edition.releaseLaunch();
      await flight.wait(launch);
      const delivered=edition.launchBriefed();
      if(delivered)candidate.comms.briefed=new Set([delivered]);
      releaseHangarPreview();view.leaveMissionBay();edition.endLaunch();host.append(renderer.domElement);view.resize();
      sound.stopVoice('loading');activateRun(candidate,record);
      if(session)gate.reveal().catch(()=>{});
      if(session&&(flight.pauseAfter||session.visibilityState!=='visible'))pause();
      if(!session&&rotateNeeded())orientation();
      else if(!session&&!coarse()&&input.device!=='pad')input.capture();
      return;
    }
    if(was==='battle')pause();"""),
        ("    releaseHangarPreview();view?.leaveMissionBay();hide();curtain.clear();mode='loading';",
         "    releaseHangarPreview();view?.leaveMissionBay();edition?.endLaunch();hide();curtain.clear();mode='loading';"),
        ("    const resources=await flight.wait(import('./render/loading-resources.mjs'));\n    ensureRenderer",
         "    const resources=await flight.wait(resourceTask);\n    ensureRenderer"),
        ("    await flight.wait(prepare(resources,toBay&&Boolean(edition)));\n    const id=",
         "    await flight.wait(prepare(resources,toBay));\n    const id="),
        ("    await flight.wait(Promise.all([art,recordedAudio]));", """    if(session&&toBay&&view.missionBay.ravenFinish?.asset.look==='s2')
      await flight.wait(new Promise((resolve,reject)=>{flight.preview={hangar:true,resolve,reject};}));
    await flight.wait(Promise.all([art,recordedAudio]));"""),
        ("    const state=input.readXR(session,stamp,scanner,interaction);\n    if(mode==='dock'||mode==='result'){",
         "    const state=input.readXR(session,stamp,scanner,interaction);\n    const launch=edition?.hangar.launch;\n    if(launch?.active&&state.menu.some(key=>['confirm','back','settings'].includes(key))&&!launch.skip())launch.skipBriefing();\n    if(mode==='dock'||mode==='result'){"),
        ("  }finally{flight.preview=null;loadingFlight=null;by('home').inert=false;busy=false;}",
         "  }finally{edition?.endLaunch();flight.preview=null;loadingFlight=null;by('home').inert=false;busy=false;}"),
    ]:
        expected = 2 if before == "bayCard.outfit=edition.frame();" else 1
        if text.count(before) != expected:
            raise ValueError(f"Raven hangar entry point changed: {before}")
        text = text.replace(before, after)
    for before,after in [
        ("title.show();title.setXR(Boolean(session));","title.show();title.syncHints(input,coarse(),input.bindings);title.setXR(Boolean(session));"),
        ("try{input.pollPad(navigator.getGamepads());}","try{input.pollPad(navigator.getGamepads());if(mode==='title'&&title?.active)title.syncHints(input,coarse(),input.bindings);}"),
        ('${spec.confirmLabel}</button></div></div>','${spec.confirmLabel}</button></div><button type="button" class="tut-modal-close" data-tut-confirm="1" aria-label="안내 닫고 전투 재개">×</button></div>'),
        ("title.refresh();title.tick(stamp,finishTitleIntro);","title.syncHints(input,coarse(),input.bindings);title.refresh();title.tick(stamp,finishTitleIntro);"),
        ("if(screen)screen.value=check.value;","if(screen)title.progress(.15+(check.value-.15)*.9);"),
        ("loading.begin(edition?.loadingCard(destination,stage))","loading.begin(edition?{...edition.loadingCard(destination,stage),caption:destination==='dock'?'격납고의 미션 탭에서 훈련과 의뢰를 선택하세요':sortieTip(stage,record)}:null)"),
    ]:
        if text.count(before)!=1:raise ValueError('Departure hook changed '+before)
        text=text.replace(before,after)
    return """import {flightHint} from './raven/dispatch.mjs';
function sortieTip(stage,record){
  return flightHint(stage,session?'xr':input.device==='pad'?'pad':coarse()?'touch':'key',input.bindings,!!record);
}
"""+text


FILE_LIMIT = 2000  # P-01 (user decision): Pages Direct Upload file guard; 25 MB per file stays.
BYTE_LIMIT = 25 * 1024 * 1024


def chapter_registry():
    return json.loads((ROOT / "src/chapters.json").read_text("utf8"))["chapters"]


def xr_renderer(source):
    # Keep Three's version tracking, update ranges, buffer lifetime and VAO cache.
    # r187 only uploads element indices during bindingStates.setup (first eye).
    anchor = "this.initTexture = function"
    if source.count(anchor) != 1:
        raise ValueError("Check XR buffer preparation against the new Three renderer")
    bridge = (GULF / "src/render/xr-buffer-preparation.js").read_text("utf8")
    marker = "function WebGLExtensions( gl )"
    begin = source.index("has: function ( name )", source.index(marker))
    source = source[:begin] + "enabledXR: () => Object.keys(extensions).filter(name => extensions[name]),\n\t\t" + source[begin:]
    return source.replace(anchor, bridge + "\n\t\t" + anchor)


def contract_controls(module, source):
    """Apply the Raven interface overrides to copied Gulf modules."""
    changes = {
        "ui/cockpit-options": [
            ("{key:'vrCloseTurn',label:'VR 근접 하드록 회전',values:['direct','gentle'],labels:['중앙 고정','완만하게']}",
             "{key:'xrHardTracking',label:'VR 하드 록온 자동 추적 세기',values:['weak','standard','off'],labels:['약','기본','끄기']}"),
            ("['help','조작표']", "['help','조작 안내']"),
        ],
        # ONB-1: one lock-on vocabulary on every Raven screen (하드 록온 · 소프트 록온).
        "engine/bindings": [
            ("lock:['타깃 어시스트','KeyC','Mouse1']", "lock:['하드 록온','KeyC','Mouse1']"),
            ("cycle:['다음 표적','Tab']", "cycle:['표적 전환','Tab']"),
        ],
        "ui/controller-settings": [
            ("하드 록에서는 오른쪽 스틱을 튕겨 그 방향의 표적으로 바꿉니다.", "하드 록온 중 오른쪽 스틱을 튕기면 그 방향의 표적으로 바뀝니다."),
        ],
        "engine/profile": [
            ("vrCloseTurn:'direct'", "vrCloseTurn:'direct',xrHardTracking:'standard'"),
            ("    if(v.vrCloseTurn", "    if(['weak','standard','off'].includes(v.xrHardTracking))d.xrHardTracking=v.xrHardTracking;\n    if(v.vrCloseTurn"),
        ],
        "ui/bay-dispatch": [
            ("report.won?(roster[report.episode]?", "report.won?(!report.arena&&roster[report.episode]?"),
            ("||roster[report.episode]?", "||!report.arena&&roster[report.episode]?"),
            ("kicker:'작전 '+number(report.episode)", "kicker:report.kicker??'작전 '+number(report.episode)"),
        ],
        "render/raven-workshop": [
            ("function moduleShape(slot,id){", "export function moduleShape(slot,id){"),
        ],
    }
    eol = b"\r\n" if b"\r\n" in source else b"\n"
    for old, new in changes.get(module, ()):
        before = old.encode("utf8")
        assert source.count(before) == 1, (module, old)
        source = source.replace(before, new.encode("utf8").replace(b"\n", eol))
    return source


def radio_manifest(dest):
    idx=dest/"assets/audio/radio/index.json"
    index=json.loads(idx.read_text('utf8'))
    manifest = dest / "src/content/campaign/radio-audio.mjs"
    manifest.write_text(manifest.read_text("utf8").split("export const radioBankIndex=")[0]
                        + 'export const radioBankIndex="index.json?v=' + hashlib.sha256(idx.read_bytes()).hexdigest()[:20] + '";\n'
                        + 'export const radioTakeSeconds='
                        + json.dumps({k:v[3] for k,v in index["takes"].items()}, separators=(",",":")) + ';\n', encoding="utf8")

def build(dev=False):
    with tempfile.TemporaryDirectory(prefix="gulf-raven-", dir=ROOT) as tmp:
        dest=Path(tmp)/'site'
        shutil.copytree(GULF/'base',dest)
        # The ten-to-a-sheet probes ship; the single ones behind them stay for the tests.
        shutil.copytree(ROOT/'assets',dest/'assets',ignore=shutil.ignore_patterns('radiance[0-9][0-9].webp'))
        # Everything already in the shipped ZIP is authoritative. Overlay only native
        # campaign integration points, so unrelated working-tree experiments stay out.
        connections = [
            "render/xr-resources","render/xr-submission","render/xr-flight-pose","render/xr-trial",
            "render/xr-health","ui/xr-health-panel","render/deck-mirror","render/field-districts","render/quay-switchgear",
            "render/xr-eye-samples","render/xr-trial-display","ui/xr-trial-report","render/slipstream","render/light-strokes",
            "render/perf-governor","render/lighting",
            "main", "ui/stage-test", "ui/cockpit-options", "render/xr-budget", "render/xr-frame-meter", "render/harbor-atmosphere", "render/loading-card", "render/course-marker", "render/airlight", "ui/course-hud", "engine/bindings", "engine/input", "engine/thumb-drive", "engine/gamepad", "engine/profile", "engine/xr-input", "engine/vr-entry", "ui/controller-settings", "render/environment-light", "render/sky", "engine/armament", "engine/arrival-flight", "engine/checkpoints",
            "render/cockpit-interior", "render/cockpit-housing", "ui/aux-optics", "ui/forward-aux", "ui/threat-glass",
            "content/frames", "engine/combat", "engine/boss-patterns", "engine/space", "engine/firing-stance", "engine/melee-sweep", "engine/assault-drive", "engine/fieldwork", "engine/field-support", "engine/scenario", "render/cockpit-instruments",
            "engine/audio", "engine/machinery-audio", "engine/sound-bank", "engine/mech-audio", "engine/score-player", "engine/radio-playback", "engine/radio-voice", "engine/enemy-radio",
            "engine/navigation", "engine/threats", "engine/enemy-flight", "engine/strike-feedback", "engine/campaign-events",
            "render/fleet-hangar", "render/hangar-pointer", "render/hangar-hall", "render/raven-hangar-finish", "render/semireal-finish", "render/mission-bay", "render/mission-board", "render/rigs", "render/raven-frame", "render/field-frame", "render/rival-rig", "render/rival-mounts", "render/patrol-frames", "render/boss-collapse", "render/wreckage", "render/field-surface", "render/panel-kits", "render/kinematics", "render/assault-exhaust", "render/jet-ports", "render/view", "render/campaign-hulls",
            "engine/hangar-floor", "render/raven-workshop", "render/workshop-board",
            "render/world", "ui/bay-dispatch", "ui/sight-glass", "ui/boss-hud", "ui/sortie-loading", "ui/mission-report",
            "ui/visor-layout", "ui/pressure-panel", "ui/flight-instruments", "ui/helmet", "ui/cockpit-glass", "ui/target-sight", "ui/interaction-icon", "ui/control-terms", "ui/part-board", "ui/presentation", "ui/flight-tapes", "render/optical-combiner",
            "render/cockpit-radio", "render/xr-target", "render/campaign-world", "render/airlight", "render/geometry",
            "render/field-batches", "render/field-visibility", "render/flight-traffic", "render/watch", "render/watch-joints", "render/watch-motion", "render/last-flight", "render/ignition", "render/timed-strikes", "render/melee-trails", "render/cockpit-strikes", "render/boss-markers", "render/threat-marks", "render/articulated-armor", "render/model-library", "render/mission-bay", "render/loading-resources",
            "render/assault-blur", "render/reactor-burst", "render/contacts",
            "render/desktop-film","render/yard-deck", "render/harbor-works", "render/flight-deck", "render/flight-lesson", "render/deck-relief",
            "render/login-terrain", "render/service-markers", "render/xr-front",
            "engine/transition-gate", "render/frame-budget", "engine/mission-checklist",
            "content/emplacements", "engine/emplacement-control", "engine/emplacement-budget", "engine/enemy-projectiles",
            "engine/announced-shots", "engine/incoming-threats",
            # TURRET-VISUAL: turret part rigs, world telegraphs, smoke ribbons and the projectile display hints.
            "render/turret-models", "render/turret-warnings", "render/smoke-ribbons", "render/ordnance", "render/plasma-shot", "render/bit-drones", "render/optics",
            # RIVAL-HULL: the named machines, their hinges, sockets and lamps.
            "render/rival-catalog", "render/rival-stance", "render/rival-sockets", "render/rival-hull", "render/place-light", "render/fire-light", "render/plain-tone", "render/instances", "render/air-dust", "render/burn-marks", "render/wreck-rest", "render/lamp-chart", "render/cutaway", "render/armor-scrap",
            # DISPLAY-SCALE: cockpit units (x3 m, km/h) in the frame sheet and the generated objective/feature text.
            "ui/frame-specs", "content/campaign/mission-rhythm", "content/campaign/support-plans",
            # MISSILE-2: launch mode table of the guided weapons (vertical / front).
            "content/weapon-launch",
            # COLLIDE-2: modules that read the collider index (stage.solids) ship from the source tree.
            "engine/formation-action", "engine/harbor-props",
            # COLLIDE-4: the flat chase camera's spring arm (render/view.mjs).
            "render/camera-boom",
        ]
        for module in connections:
            rel=Path("src")/(module+".mjs")
            (dest/rel).parent.mkdir(exist_ok=True,parents=True)
            shutil.copy2(GULF/rel,dest/rel)
        for module in ("ui/cockpit-options","engine/profile","engine/armament","render/xr-flight-pose","ui/bay-dispatch","render/raven-workshop",
                       "engine/bindings","ui/controller-settings"):
            path=dest/"src"/(module+".mjs")
            path.write_bytes(contract_controls(module,path.read_bytes()))
        radio_manifest(dest)
        three = dest / "vendor/three.module.js"
        three.write_bytes(xr_renderer(three.read_text("utf8")).encode("utf8"))
        main = dest / "src/main.mjs"
        main.write_text(contract_main(main.read_text("utf8")), encoding="utf8")
        world = dest / "src/render/world.mjs"
        source = world.read_text("utf8")
        world_entry = "export function world(stage,compact=false,compactSky=compact){"
        assert source.count(world_entry) == 1, world_entry
        world.write_text(source.replace(world_entry, world_entry + "\n  if(stage.buildVenue)return stage.buildVenue(stage);"), encoding="utf8")
        view=dest/"src/render/view.mjs"
        view.write_bytes(contract_view(view.read_bytes()))
        from mobile import install as mobile_runtime
        mobile_runtime(dest)
        # VR-HUD-SIZE: threat-glass now carries the `text` switch in the Gulf source itself.
        glass = dest / "src/ui/sight-glass.mjs"
        source = glass.read_text("utf8")
        for before, after in [
            ("reduced||!!run.comms?.play&&!friendly", "reduced||Boolean(run.comms?.play||run.stage.mission?.immediateRadioClear)&&!friendly"),
            ("reduced||!!run.comms?.play&&!hostile", "reduced||Boolean(run.comms?.play||run.stage.mission?.immediateRadioClear)&&!hostile"),
            ("export {glassFootprints,visorDepth,visorWidth}", "import {drawBorderEdgeAlert} from '../raven/border-hud.mjs';\nexport {glassFootprints,visorDepth,visorWidth}"),
            ("const complete=Boolean(run.combatComplete);", "const complete=run.clearPresentationReady??Boolean(run.combatComplete);"),
            ("    if(run.combatComplete){\n      const y=212-45*scale;", "    if(this.complete){\n      const y=212-45*scale;"),
            ("rows=missionChecklist(run);", "checklistRows=missionChecklist(run);\n    const mission=run.stage.mission,rows=mission?.hudChecklist?.(run,checklistRows)??checklistRows;"),
            ("const c=this.ctx,box=this.layout,ink=", "this.ctx.archiveOutline=run.stage.episode===7&&this.layout.projected;\n    const c=this.ctx,box=this.layout,ink="),
            ("    const alerts=this.threats;", "    const alerts=this.threats;\n    const edge=box.projected?null:run.stage.mission?.edgeAlert?.(run,alerts);\n    if(edge)drawBorderEdgeAlert(c,box,layer,edge);\n    run.stage.mission?.drawStatusGlass?.(run,c,box,layer,alerts);"),
            ("bossReading,ink,!box.projected,raised)))", "bossReading,ink,!box.projected&&!run.stage.mission?.bossGlass,raised)))"),
            ("bossTagY=Math.min(143,250-box.boreRadius-37)", "bossTagY=run.stage.mission?.bossGlass?165:Math.min(143,250-box.boreRadius-37)"),
            # HUD-DECLUTTER: the boss tactic line no longer opens the column (the Gulf source dropped `warning`);
            # round 2: a flat chapter notice (`situation`, boss-hud.mjs situationAlert) opens it again.
            ("const column=!run.arenaCountdown&&(bosses.length||situation||run.bossIntrusion)?", "const column=!run.stage.mission?.bossGlass&&!run.arenaCountdown&&(bosses.length||situation||run.bossIntrusion)?"),
            # S12-A: a chapter scene may put the glass out (chapter 12's blackout ceasefire): the flight tapes, vitals and
            # flight layers go dark on the flat and the headset glass alike; the radio cards stay.
            ("const film=Boolean(run.cinematic&&!run.cinematic.viewOnly)&&!this.layout.projected;",
             "const film=Boolean(run.cinematic&&!run.cinematic.viewOnly)&&!this.layout.projected||Boolean(run.stage.mission?.hudOff?.(run));"),
            # S13-A: Mythos speaks on the enemy card in a violet mirror frame (원안 '특수 보라색 거울 프레임'; same card,
            # same place, no new HUD element): violet edge, a second inner mirror line, violet portrait wash and title.
            ("opticalStroke(c,'rgba(249,171,112,.82)',1.05,1.7);\n    c.clip();",
             "opticalStroke(c,mirrorFrame?'rgba(167,139,250,.96)':'rgba(249,171,112,.82)',mirrorFrame?1.6:1.05,1.7);\n    c.clip();\n    if(mirrorFrame){c.beginPath();c.moveTo(x+9,y+3);c.lineTo(x+w-9,y+3);c.lineTo(x+w-3,y+9);c.lineTo(x+w-3,y+h-8);c.lineTo(x+w-8,y+h-3);c.lineTo(x+8,y+h-3);c.lineTo(x+3,y+h-8);c.lineTo(x+3,y+9);c.closePath();opticalStroke(c,'rgba(221,214,254,.62)',.8,1.2);}"),
            ("grad.addColorStop(0,enemy?'#6b5047':'#3f6470');grad.addColorStop(1,enemy?'#322428':'#23394b');",
             "grad.addColorStop(0,mirrorFrame?'#5b21b6':enemy?'#6b5047':'#3f6470');grad.addColorStop(1,mirrorFrame?'#1e1238':enemy?'#322428':'#23394b');"),
        ]:
            assert source.count(before) == 1, before
            source = source.replace(before, after)
        glass.write_text(source, encoding="utf8")
        cockpit = dest / "src/ui/cockpit-glass.mjs"
        source = cockpit.read_text("utf8")
        before = "c.lineWidth=2.7;c.strokeStyle='rgba(7,20,29,.94)';"
        assert source.count(before) == 1, before
        cockpit.write_text(source.replace(before,
            "c.lineWidth=c.archiveOutline?4.4:2.7;c.strokeStyle=c.archiveOutline?'#07121d':'rgba(7,20,29,.94)';"), encoding="utf8")
        for name in ["index.html","stage-test.html"]:
            f=dest/name
            html=shell(f.read_text("utf8"))
            receiver=(ROOT/"tools/receive-save.js").read_text("utf8")
            tag='<meta charset="utf-8">'
            assert tag in html
            html=html.replace(tag,tag+'\n<script>\n'+receiver+'</script>',1)
            f.write_text(title_shell(html) if name=="index.html" else html,encoding="utf8")
        ext=dest/"src/raven"
        shutil.copytree(ROOT/"native",ext)
        details=ext/"field-details.mjs"
        details.write_text(details.read_text("utf8")+"\nexport {cargoMesh};\n",encoding="utf8")
        for name in ["parts","profile","incoming","enamel"]:
            src=(ROOT / "src" / (name+".mjs")).read_text("utf8")
            src=src.replace("import arenaRoster from './arena.json' with {type:'json'};", "import {arenaRoster} from './season.mjs';")
            src=src.replace("import hiddenArenaRoster from './hidden-arena.json' with {type:'json'};", "import {hiddenArenaRoster} from './season.mjs';")
            src=src.replace("import registry from './campaign.json' with {type:'json'};", "import {contracts as registry,campaignStore,sortieStore} from './season.mjs';")
            src=src.replace("import mails from './mails.json' with {type:'json'};", "import {mails} from './season.mjs';")
            src=src.replace("import chapterRegistry from './chapters.json' with {type:'json'};", "import {chapterRegistry} from './season.mjs';")
            if name == "profile":
                src=src.replace("'project-raven.campaign30.","campaignStore+'.").replace("'project-raven.flight.'","sortieStore")
            (ext/(name+".mjs")).write_text(src.replace("../engine/src/","../"),encoding="utf8")
        imports=["import {stage as stage1} from './stage.mjs';"]
        missions=["stage1"]
        for module in sorted(ext.glob("stage[0-9][0-9].mjs")):
            name=f"stage{int(module.stem[5:])}"
            imports.append(f"import {{{name}}} from './{module.name}';")
            missions.append(name)
        (dest/"src/campaign-edition.mjs").write_text("export {default} from './raven/edition.mjs';\n",encoding="utf8")
        from return_data import place
        released=place(ROOT,dest,dev)
        imports.extend(["import {returning,sailings} from './season.mjs';","import {crossingStage} from './sounding-mission.mjs';"])
        (ext/"missions.mjs").write_text("\n".join(imports)+f"\nexport const stages=returning?sailings.map(crossingStage):[{','.join(missions)}];\n",encoding="utf8")
        campaign=json.loads((ROOT/"src/campaign.json").read_text("utf8"))
        for ch in chapter_registry():
            module=ext/ch['module'] if ch.get('module') else None
            if not module or not module.exists():continue
            art=ch.get('art') or {}
            id=ch['number']
            img=f'raven-stage{id:02}'
            extra=[]
            if art.get('key') and (dest/'assets/art'/(img+'.webp')).is_file():
                extra.append(f"{ch['export']}.openingArt = './assets/art/{img}.webp';")
                if art.get('briefingFromKey'):campaign[id-1]['briefingArt']=f'./assets/art/{img}.webp'
                if art.get('briefing'):campaign[id-1]['briefingArt']=f'./assets/art/{img}-briefing.webp'
                if art.get('closeup'):extra.append(f"{ch['export']}.closeupArt = './assets/art/{img}-closeup.webp';")
            kit=ch.get('structures')
            if kit and (dest/'assets/models/structures'/Path(kit['glb']).name).is_file():
                extra.append(f"{ch['export']}.{kit['flag']} = true;")
            if extra:
                with module.open("a",encoding="utf8") as out:
                    for line in extra:out.write("\n"+line+"\n")
        def load(name):
            return json.loads((ROOT/'src'/name).read_text('utf8'))
        data={'radioLines':load('radio.json'),'contracts':campaign,
              'arenaRoster':[a for a in load('arena.json') if isinstance(a,dict) and not a.get('pending')],
              'hiddenArenaRoster':[a for a in load('hidden-arena.json') if isinstance(a,dict)],
              'mails':load('mails.json'),**load('portrait-index.json'),'chapterRegistry':load('chapters.json')}
        (ext/'script.mjs').write_text(''.join(f'export const {k}={json.dumps(v,ensure_ascii=False)};\n' for k,v in data.items())+
                                      'export const arenaD=arenaRoster.filter(e=>e.rank>=16);\n',encoding='utf8')
        with (dest/"style.css").open("a",encoding="utf8") as css:
            css.write((ROOT/"native-hangar.css").read_text("utf8"))
            rules = (GULF/"style.css").read_text("utf8").splitlines()
            css.write('\n@media(orientation:landscape) and (max-height:540px){\n')
            for rule in rules:
                if rule.startswith('  #panel[data-view="result"] .report-picture'):
                    css.write(rule.replace('#panel', '[data-campaign="raven"] #panel', 1)+'\n')
            css.write('}\n'+(ROOT/"native/interaction.css").read_text("utf8"))
            css.write('\n'+(ROOT/"native/flight-deck.css").read_text("utf8"))
            css.write('\n'+(ROOT/"native/thumb-drive.css").read_text("utf8"))
            css.write('\n'+(ROOT/"native/departure.css").read_text("utf8"))

        # Collision is compiled from the same placement calls as the art,
        # including episode geometry in the local preview.
        (ext/'dock-solids.mjs').write_text('export const dockSurvey={};\n',encoding='utf8')
        subprocess.run(['node',str(ROOT/'tools/dock_structures.mjs'),str(dest)],check=True,cwd=ROOT)
        from cast_labels import normalize_archive
        normalize_archive(dest)
        from return_data import check_links
        check_links(dest,ROOT,dev=False)
        files=sorted(f for f in dest.rglob("*") if f.is_file())
        digest=hashlib.sha256()
        for item in files:
            relative=item.relative_to(dest)
            digest.update(relative.as_posix().encode())
            digest.update(hashlib.sha256(item.read_bytes()).digest())
        version=digest.hexdigest()[:20]
        for name in ("index.html","stage-test.html"):
            entry=dest/name
            html=entry.read_text("utf8")
            html=re.sub(r'((?:src|href)="(?:\./)?(?:src/main\.mjs|style\.css))(")',rf'\g<1>?v={version}\2',html)
            entry.write_text(html,encoding="utf8")
        if len(files)>FILE_LIMIT or max(f.stat().st_size for f in files)>BYTE_LIMIT:
            raise ValueError("Pages Direct Upload limit exceeded")
        target=ROOT/"dist"
        target.mkdir(exist_ok=True)
        wanted={f.relative_to(dest) for f in files}
        for f in target.rglob("*"):
            if f.is_file() and f.relative_to(target) not in wanted:
                f.unlink()
        shutil.copytree(dest,target,dirs_exist_ok=True)
        print(len(files),"files in dist/")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--dev",action="store_true")
    build(parser.parse_args().dev)
