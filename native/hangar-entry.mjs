import {mountRoam,startSetting} from './hangar-roam.mjs';
import {launchBriefing,seatTime} from './hangar-launch.mjs';
import {sortieAudioTimeline} from '../engine/sound-bank.mjs';
import {classicSfx} from '../engine/mech-audio.mjs';
import {surfaceHold} from '../render/frame-budget.mjs';
// `?sfx=classic` only: the old synthetic fallback cues, by launch cue.
const classicCues={unlock:'launchHydraulic',latches:'launchLatch',door:'launchDoor',podDoor:'launchDoor',stop:'launchLatch',
  railCatch:'launchLatch',alarm:'launchAlarm',ignition:'launchIgnition',release:'launchRail'};
// The briefing line starts this long after the seat cut (the cockpit fades in first).
export const voiceDelay=.5;

export function hangarEntry(hangar,current,fitted){
  let preview,key;
  let launchAudio;
  hangar.fittedOutfit=fitted;
  return {
    mountHangar(element,environment,available){
      hangar.unified=true;
      hangar.begin();
      mountRoam(hangar,element,environment,available);
      const previewPart=event=>{
        if(!available()||event.pointerType!=='mouse'||!['assembly','shop'].includes(hangar.state.screen))return;
        const action=event.type==='pointerleave'?null:
          event.target.closest('[data-part-role="list"] [data-hangar-action^="part/"]')?.dataset.hangarAction;
        const part=action?.slice(5)??'';
        if(part!==(hangar.hoverPart??''))hangar.submit({action:'peek/'+part},environment);
      };
      element.addEventListener('pointermove',previewPart);
      element.addEventListener('pointerleave',previewPart);
    },
    hangarFrame(){
      const build=hangar.previewBuild;
      if(!build)return current();
      const signature=JSON.stringify([build.assembly,build.paint,build.up,build.osTuning,build.unlocks]);
      if(signature!==key){key=signature;preview=fitted(build);}
      return preview;
    },
    hangarSettings(root,cue){startSetting(hangar,root,cue);},
    deckStart(){return (hangar.mode??hangar.preference.start)==='console';},
    deckSetting(){
      return {action:'deck-option/start',label:'격납고 시작',value:hangar.preference.start==='console'?'통합 콘솔':'걸어 다니기'};
    },
    deckToggle(key){
      if(key!=='start')return false;
      hangar.remember('start',hangar.preference.start==='console'?'roam':'console');return true;
    },
    // SORTIE-SKY-SHOP: fold -> seat -> briefing (recorded line or text) -> hold until the field is ready -> door -> rail -> sky.
    beginLaunch(xr,sound,stage){
      if(hangar.launch.active)return hangar.launch.active.done;
      const briefing=launchBriefing(stage),pod=!!briefing.pod,timeline=sortieAudioTimeline(pod),classic=classicSfx();
      const done=hangar.launch.start(xr,name=>{
        // Fallback cues play only when the stems cannot (H3 clips; the synthetic patches only with ?sfx=classic).
        if(launchAudio?.playback&&!launchAudio.playback.failed)return;
        if(classic)sound.cue(classicCues[name]);else sound.launchClip?.(name);
      },briefing);
      const active=hangar.launch.active;
      // The press frame itself: the folding console keeps its painting (the frame loop holds it from the next frame).
      if(xr)surfaceHold.active=true;
      if(briefing.voice)sound.radio?.buffer?.(briefing.voice.takeId);
      const playback=sound.playLaunch(pod,active.at,xr);
      const haptics=xr&&hangar.settingsRows?.().find(row=>row.key==='haptics')?.selected!==1?
        [...timeline.latches.map(at=>[at,.38,30]),...(timeline.railCatch?[[timeline.railCatch,.41,38]]:[]),
          [timeline.stop,.55,54],[timeline.ignition,.75,38],[timeline.release,.96,105]]:[];
      launchAudio={active,sound,playback,haptics,index:0,briefing,voice:null,went:false};
      done.then(()=>{
        playback?.stop((hangar.launch.now()-active.at)/1000<(active.goAt??Infinity)+active.filmEnd-active.film);
        if(launchAudio?.active===active){sound.stopVoice?.('briefing');launchAudio=null;}
      });
      hangar.roam?.paint();
      return done;
    },
    tickHangar(home){
      if(home||hangar.launch.active){
        const current=hangar.launch.active;
        if(current&&launchAudio?.voice?.seconds&&hangar.launch.elapsed()>=launchAudio.voice.at+launchAudio.voice.seconds-.05&&!current.dismissed)current.heard=true;
        hangar.launch.tick();
        const audio=launchAudio,active=audio?.active;
        if(audio&&!active.finished){
          const elapsed=(hangar.launch.now()-active.at)/1000;
          // The briefing line: once, after the cockpit has faded in. Ending the briefing early stops it.
          if(audio.briefing.voice&&!audio.voice&&elapsed>=seatTime+voiceDelay&&!active.dismissed&&active.goAt===null){
            audio.voice={at:elapsed};
            audio.sound.voice?.(audio.briefing.voice.takeId,'briefing',seconds=>{
              audio.voice.seconds=seconds;hangar.launch.setBriefing(voiceDelay+seconds+.45);
            },audio.briefing.voice.speaker);
          }
          if(audio.voice&&active.dismissed&&!audio.voice.stopped){audio.voice.stopped=true;audio.sound.stopVoice?.('briefing');}
          if(active.goAt!==null&&!audio.went){
            audio.went=true;audio.playback?.go?.(active.film+elapsed-active.goAt);
          }
        }
        if(audio&&!active.finished&&active.xr){
          const {sound,haptics}=audio,view=hangar.launchView?.();
          sound.launchListener(view?.getCamera().cameras[0]);
          const film=active.pose.filmSeconds??-Infinity;
          while(audio.index<haptics.length&&film>=haptics[audio.index][0]){
            const [at,level,ms]=haptics[audio.index++];
            if(film-at>.08)continue;
            for(const source of view?.getSession()?.inputSources??[]){
              const pad=source.gamepad,actuator=pad?.hapticActuators?.[0]??pad?.vibrationActuator;
              try{
                const result=actuator?.pulse?actuator.pulse(level,ms):
                  actuator?.playEffect?.('dual-rumble',{duration:ms,startDelay:0,strongMagnitude:level,weakMagnitude:level*.62});
                result?.catch(()=>{});
              }catch{}
            }
          }
        }
      }
      if(home)hangar.roam?.paint();
    },
    // What stands outside the door is the sky of the field that has just been prepared.
    launchOutside(view){if(hangar.launch.active)hangar.launch.active.sky=view?.scene?.getObjectByName('salt-clouds')??null;},
    // The field is ready: the door may open once the briefing has run.
    releaseLaunch(){hangar.launch.release();},
    launchSeated(){return hangar.launch.active?.seated??Promise.resolve();},
    // The deck briefing played this chapter's opening line; the field does not play it again.
    launchBriefed(){const a=hangar.launch.active,b=a?.briefing;
      if(b?.voice?.inField&&a.heard)return b.voice.takeId;
      return b?.lineId?'raven-'+b.lineId:null;},
    endLaunch(){if(launchAudio){launchAudio.playback?.stop(true);launchAudio.sound.stopVoice?.('briefing');launchAudio=null;}hangar.launch.clear();hangar.roam?.paint();}
  };
}
