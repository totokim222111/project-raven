"""Compare actual stereo draws and spatial/temporal block luminance in IWER."""
import base64
import gzip
import math
import json
from pathlib import Path
from statistics import mean, median
from PIL import Image

SCENES = ('hangar', 'chapter1-idle', 'chapter1-ab', 'chapter1-pass', 'cranes', 'maze', 'junction', 'sisters', 'arena')
ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'out/project-raven-review/xr'


def check_pair(frame, previous=None):
    left, right = frame['eyes']
    errors = list(frame.get('stateFaults',[]))
    if 'shared' in frame and frame['shared'][0] != frame['shared'][1]:
        errors.append('frame time, interpolation or rig changed between eyes')
    ipd=math.dist(left['local'][12:15],right['local'][12:15])
    if not .04<ipd<.09:
        errors.append('runtime eye separation outside fixture IPD')
    if max(abs(left['local'][i]-right['local'][i]) for i in (0,1,2,4,5,6,8,9,10))>1e-6:
        errors.append('unexpected relative rotation on parallel Quest 2 fixture')
    if frame['lists'][0] != frame['lists'][1]:
        errors.append('draw list, world transform or shared uniforms changed between eyes')
    for eye in (left, right):
        if max(abs(a-b) for a,b in zip(eye['view'],eye['expected'])) > 1e-5:
            errors.append('view differs from rig multiplied by runtime eye')
    a,b=left['pixels'],right['pixels']
    if min(max(a)-min(a),max(b)-min(b)) < 8:
        errors.append('empty eye framebuffer')
    # Near objects have horizontal disparity. Match the best neighbouring block.
    def unmatched(i):
        x=i%64
        return min(abs(a[i]-b[i+j]) for j in range(max(-2,-x),min(2,63-x)+1))
    if sum(unmatched(i)>45 for i in range(len(a))) > len(a)*.08:
        errors.append('large monocular content difference')
    # A nearby canopy jamb naturally occludes opposite outer columns in each eye.
    # An erased edge is flat and dark. Inside the field, match horizontally for parallax.
    for axis in ('row','column'):
        for i in range(48 if axis=='row' else 64):
            indices=range(i*64,(i+1)*64) if axis=='row' else range(i,len(a),64)
            if axis=='column' and (i<3 or i>=61):
                mirror=range(63-i,len(a),64)
                # Left and right outer jambs occupy corresponding opposite edges.
                near,other=(a,b) if mean(a[j] for j in indices)<mean(b[j] for j in indices) else (b,a)
                if max(near[j] for j in indices)>12 and mean(abs(near[j]-other[k]) for j,k in zip(indices,mirror))<12:
                    continue
            dark_edge=min(max(a[j] for j in indices),max(b[j] for j in indices))<12
            if abs(mean(a[j]-b[j] for j in indices))>38 and (dark_edge or mean(unmatched(j) for j in indices)>30):
                errors.append('monocular stripe '+axis)
                break
    if previous:
        pa,pb=(eye['pixels'] for eye in previous['eyes'])
        if sum(abs(a[i]-pa[i])-abs(b[i]-pb[i])>48 for i in range(len(a)))>len(a)*.10:
            errors.append('left-only temporal jump')
    return errors


def stereo_review(browser,url,label,setup,until,observer,install_headset):
    # XR-TRANSITION: the probes take over the frame loop, so they start after the hangar's fade-in has finished.
    dest=OUTPUT/label
    dest.mkdir(parents=True,exist_ok=True)
    errors=[]
    with browser.new_context(viewport={'width':960,'height':640},device_scale_factor=1) as ctx:
        pg=ctx.new_page()
        pg.add_init_script("""let seed=137;Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
          localStorage.setItem('project-raven.flight.super-ai-wars.gulf-sortie.v1',JSON.stringify({version:1,quality:'low',muted:true}));""")
        setup(pg,url,errors)
        if label=='after':
            pg.locator('#settings').click()
            open_settings=pg.locator('.h1-console .h3-detail [data-hangar-action="open-settings"]')
            if open_settings.is_visible():open_settings.click()
            options=pg.locator('details').filter(has=pg.get_by_text('VR 진단',exact=True))
            options.locator('summary').click()
            hud=options.get_by_label('전투 HUD 끄기')
            hud.check()
            assert pg.evaluate("new URL(location.href).searchParams.get('xrdiag')")== 'nohud'
            hud.uncheck()
            options.locator('select').select_option('0.8')
            assert pg.evaluate("new URL(location.href).searchParams.get('xrscale')")== '0.8'
            options.screenshot(path=str(dest/'settings.png'))
            options.locator('select').select_option('')
            pg.locator('#panel-close').click()
        pg.evaluate(observer)
        install_headset(pg)
        pg.locator('#vr-bay').click()
        until(pg,"(window.bayCard?.console||window.bayCard?.screen==='dock') && bayEyes.size===2 && !(window.testBayView?.transitionShade>0)",95000)
        device=pg.evaluate('('+ (ROOT/'tests/stereo-probe.js').read_text('utf8')+')()')
        cdp=ctx.new_cdp_session(pg)
        report={'device':device,'scenes':{},'errors':errors}
        for scene in SCENES:
            pg.evaluate('name=>xrScene(name)',scene)
            batch='''async ([trace,count])=>{const frames=[];for(let i=0;i<count;i++)frames.push(await xrSample(trace));return frames;}'''
            pg.evaluate(batch,[False,3])
            cdp.send('HeapProfiler.startSampling',{'samplingInterval':1024,'includeObjectsCollectedByMajorGC':True,'includeObjectsCollectedByMinorGC':True})
            timings=pg.evaluate(batch,[False,8])
            profile=cdp.send('HeapProfiler.stopSampling')['profile']
            def stacks(node):
                yield (node['selfSize'],node['callFrame']['functionName'],node['callFrame']['url'].split('/')[-1],node['callFrame']['lineNumber']+1)
                for ch in node.get('children',[]):yield from stacks(ch)
            tops=sorted(stacks(profile['head']),reverse=True)[:8]
            frames=[s['data'] for s in pg.evaluate(batch,[True,4])]
            frames.append(pg.evaluate("()=>xrSample('photo')")['data'])
            for i,eye in enumerate(frames[-1]['eyes']):
                (dest/f'{scene}-eye-{i}.png').write_bytes(base64.b64decode(eye.pop('png')))
            with gzip.open(dest/(scene+'.json.gz'),'wt',encoding='utf8') as stream:
                json.dump(frames,stream,separators=(',',':'))
            faults=[]
            for i,frame in enumerate(frames):
                faults+=check_pair(frame,frames[i-1] if i else None)
            last=frames[-1]
            if scene=='chapter1-pass':
                assert all(f['ab'] and f['lock'] and f['target'] for f in frames)
                assert frames[0]['position'][2]>=frames[0]['targetZ']>=last['position'][2]
            if scene=='sisters':
                assert last['sniper'] and last['heat'] and last['smoke'] and last['fogInstances']>0
            thumb=Image.new('L',(128,48))
            for i,eye in enumerate(last['eyes']):
                img=Image.new('L',(64,48))
                img.putdata(eye['pixels'])
                thumb.paste(img.transpose(Image.Transpose.FLIP_TOP_BOTTOM),(64*i,0))
            thumb.save(dest/(scene+'.png'))
            report['scenes'][scene]={
                'calls':median(f['totals'][0]['calls'] for f in frames),
                'triangles':median(f['totals'][0]['triangles'] for f in frames),
                'transparentTriangles':median(f['totals'][0]['transparentTriangles'] for f in frames),
                'transparentScreenArea':round(median(f['totals'][0]['transparentScreenArea'] for f in frames),2),
                'eyeCanvasUploads':[sum(f['totals'][eye]['canvasUploads'] for f in frames) for eye in (0,1)],
                'texturesMiB':round(last['textureMiB'],2),
                'sampledKiBperFrame':round(sum(s['size'] for s in profile['samples'])/1024/len(timings),1),
                'cpuMs':round(median(s['cpuMs'] for s in timings),2),
                'intervalMs':round(median(b['stamp']-a['stamp'] for a,b in zip(timings,timings[1:])),2),
                'allocations':tops,'eyeFaults':sorted(set(faults))}
            (dest/'summary.json').write_text(json.dumps(report,indent=2),encoding='utf8')
            print(label,scene,report['scenes'][scene]['calls'],'calls/eye',faults,flush=True)
        if label!='before':
            assert all(not s['eyeFaults'] and not any(s['eyeCanvasUploads']) for s in report['scenes'].values()),report
            pg.evaluate("name=>xrScene(name)",'sisters')
            # Exercise each live toggle independently and restore it at the same seat.
            for flag in ('meter','nohud','nobatch','nofog','nofx','nofov',''):
                pg.evaluate("s=>xrSwitch(s)",flag)
                frame=pg.evaluate("()=>xrSample(true)")['data']
                assert not check_pair(frame),flag
                names={o['name'] for o in frame['lists'][0]}
                assert ('xr-frame-meter' in names)==(flag=='meter')
                assert frame['hudVisible']==(flag!='nohud')
                assert frame['fieldBatched']==(flag!='nobatch')
                assert (frame['fogInstances']>0)==(flag!='nofog')
                assert frame['smoke']==(flag!='nofx')
                if flag=='nofov':assert pg.evaluate('testBayView.renderer.xr.getFoveation()')==0

            # Force exactly the same dirty canvas with and without pre-upload.
            ab={}
            for flag in ('latehud','meter'):
                pg.evaluate("s=>xrSwitch(s)",flag)
                data=pg.evaluate("()=>{testBayView.glass.dirty=true;return xrSample(true)}")['data']
                ab[flag]=[t['canvasUploads'] for t in data['totals']]
            assert ab['latehud'][0]>0 and ab['latehud'][1]==0 and ab['meter']==[0,0],ab
            (dest/'hud-upload-ab.json').write_text(json.dumps(ab),encoding='utf8')
        assert not errors,errors
        pg.evaluate("()=>testBayView.renderer.xr.getSession().end()")
    if label=='after':
        # Resolution and MSAA are latched when the runtime creates its layer.
        with browser.new_context(viewport={'width':960,'height':640}) as ctx:
            pg=ctx.new_page()
            separator='&' if '?' in url else '?'
            setup(pg,url+separator+'xrdiag=nomsaa,nofov,nodepth,nolayers&xrscale=0.8',errors)
            pg.evaluate(observer)
            install_headset(pg)
            pg.evaluate("""()=>{window.XRWebGLLayer=new Proxy(XRWebGLLayer,{construct(target,args,newTarget){
              window.layerOptions=args[2];return Reflect.construct(target,args,newTarget);}});}""")
            pg.locator('#vr-bay').click()
            until(pg,"(window.bayCard?.console||window.bayCard?.screen==='dock') && bayEyes.size===2 && !(window.testBayView?.transitionShade>0)",95000)
            state=pg.evaluate("""async()=>{
              const r=testBayView.renderer,layer=r.xr.getBaseLayer();
              const {xrDiagnostics}=await import('./src/render/xr-budget.mjs');
              return {projection:'textureWidth' in layer,samples:r.getRenderTarget()?.samples,
                legacyAntialias:layer.antialias,foveation:r.xr.getFoveation(),requestedScale:xrDiagnostics.scale,
                ignoreDepthValues:layer.ignoreDepthValues, requested:window.layerOptions,
                meter:!!testBayView.meter?.mesh.parent,submission:r.userDataXRSubmission};
            }""")
            assert not state['meter'] and state['foveation']==0 and state['requestedScale']==.8,state
            assert not state['projection'] and state['legacyAntialias'] is False,state
            assert state['requested']['ignoreDepthValues'] and state['ignoreDepthValues'],state
            assert state['submission']['renders']==1 and not state['submission']['events'],state
            (dest/'session-settings.json').write_text(json.dumps(state),encoding='utf8')
            pg.evaluate("()=>testBayView.renderer.xr.getSession().end()")
            assert not errors,errors

def install_tile(pg):
    observer=(ROOT / 'engine/src/render/xr-submission.mjs').read_text('utf8').replace('export function','function')
    tile=(ROOT/'tests/tile-gpu.js').read_text('utf8')
    pg.evaluate('()=>{'+observer+'\n'+tile+'\ninstallTileGPU(observeXRSubmission);}')


def projection_review(browser,url,setup,until,observer,install_headset):
    rows={}
    for flag in ('','nodepth','depth','nolayers'):
        with browser.new_context(viewport={'width':960,'height':640}) as ctx:
            pg=ctx.new_page();errors=[]
            setup(pg,url+('&' if '?' in url else '?')+'xrdiag=nomsaa,'+flag,errors)
            pg.evaluate(observer);install_headset(pg)
            pg.evaluate('('+(ROOT/'tests/projection-fixture.js').read_text('utf8')+')()')
            pg.locator('#vr-bay').click()
            until(pg,"(window.bayCard?.console||window.bayCard?.screen==='dock') && bayEyes.size===2 && !(window.testBayView?.transitionShade>0)",95000)
            row=pg.evaluate("""()=>{
              const r=testBayView.renderer,gl=r.getContext(),layer=r.xr.getBaseLayer();
              return {requests:projectionRequests,projection:'textureWidth' in layer,
                ignored:layer.ignoreDepthValues,depthBits:gl.getParameter(gl.DEPTH_BITS),
                complete:gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE,
                resolve:r.getRenderTarget().resolveDepthBuffer,eyes:bayEyes.size};
            }""")
            assert row['complete'] and row['depthBits']>=16 and row['eyes']==2,row
            if flag=='nolayers':assert not row['projection'] and not row['requests'],row
            else:
                assert row['projection'] and row['requests'][0]['depthFormat']==(0x81A6 if flag=='depth' else 0),row
                assert row['resolve']==(flag=='depth'),row
            rows[flag or 'default']=row
            pg.evaluate('()=>testBayView.renderer.xr.getSession().end()')
            assert not errors,errors
    (OUTPUT/'tile-after/projection.json').write_text(json.dumps(rows,indent=2),encoding='utf8')


def watch_tile_session(pg):
    # Start on the first loading card, then enclose every subsequent real
    # application callback, including frames where the screen changes.
    install_tile(pg)
    pg.evaluate("""async()=>{
      const {LoadingCard}=await import('./src/render/loading-card.mjs');
      const make=window.tileSubmission;delete window.tileSubmission;
      const draw=LoadingCard.prototype.draw,raf=XRSession.prototype.requestAnimationFrame;
      let watch,inside=false;
      window.tileLog={};
      window.stopTileWatch=()=>{
        watch?.dispose();watch=null;LoadingCard.prototype.draw=draw;XRSession.prototype.requestAnimationFrame=raf;
      };
      LoadingCard.prototype.draw=function(renderer,...args){
        if(!watch){watch=make(renderer);if(inside)watch.begin();}
        return draw.call(this,renderer,...args);
      };
      XRSession.prototype.requestAnimationFrame=function(callback){
        return raf.call(this,(t,f)=>{
          inside=true;watch?.begin();
          try{return callback(t,f);}
          finally{
            inside=false;
            if(watch){
              const sample=watch.end();
              if(sample.renders){
                const screen=document.body.dataset.screen, run=window.testRun;
                const name=screen==='battle'?run?.stage.id??screen:screen==='dock'?window.bayCard?.screen??screen:screen;
                const row=tileLog[name]??={frames:0,gaps:0,maxRenders:0,events:0,bufferUploads:{prep:0,L:0,R:0},examples:[]};
                row.frames++;row.gaps+=sample.gaps;row.maxRenders=Math.max(row.maxRenders,sample.renders);
                row.events+=sample.events.length;
                for(const [pass,c] of Object.entries(sample.calls))row.bufferUploads[pass.split('/')[1]]+=(c.bufferData??0)+(c.bufferSubData??0);
                if(sample.events.length&&row.examples.length<6)row.examples.push(sample);
              }
            }
          }
        });
      };
    }""")


def save_tile_session(pg,chapter):
    result=pg.evaluate('window.tileLog')
    (OUTPUT/'tile-after'/f'live-{chapter}.json').write_text(json.dumps(result,indent=2),encoding='utf8')
    assert result and all(s['maxRenders']==1 and s['events']==0 and s['bufferUploads']['R']==0 for s in result.values()),result


def tile_review(browser,url,label,setup,until,observer,install_headset,select_bay=None):
    dest=OUTPUT/('tile-'+label)
    dest.mkdir(exist_ok=True,parents=True)
    errors=[]
    with browser.new_context(viewport={'width':960,'height':640},device_scale_factor=1) as ctx:
        pg=ctx.new_page()
        pg.add_init_script("""let seed=137;Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
          localStorage.setItem('project-raven.flight.super-ai-wars.gulf-sortie.v1',JSON.stringify({version:1,quality:'low',muted:true}));""")
        if label=='before':
            # The original build had direct renderer.render calls at all four
            # sites. Replay those calls on the identical release and scene clock.
            pg.route('**/src/render/xr-resources.mjs',lambda route:route.fulfill(content_type='text/javascript',
                     body='export function renderStereoScene(renderer,scene,camera){renderer.render(scene,camera);}'
                          'export async function warmStereoScene(){}'))
        setup(pg,url,errors);pg.evaluate(observer);install_headset(pg)
        watch_tile_session(pg)
        pg.locator('#vr-bay').click()
        until(pg,"(window.bayCard?.console||window.bayCard?.screen==='dock') && bayEyes.size===2 && !(window.testBayView?.transitionShade>0)",95000)
        if pg.evaluate("async()=>!!(await import('./src/render/xr-budget.mjs')).diagnosticHelp"):
            if select_bay is None:
                from verify_native import select_bay
            select_bay(pg,'settings');select_bay(pg,'hangar-diagnostics')
            select_bay(pg,'diag:onepass')
            state=pg.evaluate("""async()=>{const d=await import('./src/render/xr-budget.mjs');
              return [d.pendingDiagnostics.has('onepass'),d.xrDiagnostics.flags.has('onepass'),
                localStorage.getItem('gulf-sortie.xr.diagnostics.v2')];}""")
            assert state==[True,True,'onepass'],state
            data=pg.evaluate("testBay.dispatch.canvas.toDataURL().split(',')[1]")
            if label=='after':(dest/'diagnostics.png').write_bytes(base64.b64decode(data))
            select_bay(pg,'diag:onepass');select_bay(pg,'next');select_bay(pg,'prev')
            assert pg.evaluate("async()=>!(await import('./src/render/xr-budget.mjs')).xrDiagnostics.flags.has('onepass')")
            select_bay(pg,'back');select_bay(pg,'back')
            until(pg,"bayCard.console || bayCard.screen==='dock'")
        cold=pg.evaluate("()=>{stopTileWatch();return window.tileLog;}")
        (dest/'cold-dock.json').write_text(json.dumps(cold,indent=2),encoding='utf8')
        install_tile(pg)
        device=pg.evaluate('('+(ROOT/'tests/stereo-probe.js').read_text('utf8')+')()')
        report={'device':device,'scenes':{},'errors':errors}
        locks=['chapter1-lock-'+key for key in ('primary','tracking','ready','hard-progress','lost')]
        for scene in ('hangar','menu','chapter1-idle','chapter1-ab','chapter1-pass','chapter1-turn',*locks,'chapter1-radio','cranes','sisters','muse','arena','result','return'):
            pg.evaluate('name=>xrScene(name)',scene)
            frames=[]
            for i in range(4):
                photo=scene=='chapter1-ab' and i==2
                data=pg.evaluate('trace=>xrSample(trace)','photo' if photo else True)['data']
                if photo:
                    for side,eye in zip(('left','right'),data['eyes']):
                        for field,kind in [('png','tile'),('referencePng','reference')]:
                            (dest/f'ab-{side}-{kind}.png').write_bytes(base64.b64decode(eye[field]))
                pair=check_pair(data)
                assert data['submission']['eyeOnlyObjects']==0,(scene,i)
                if scene=='muse':assert data['submission']['flashEchoes']==4,(scene,i)
                if scene in locks:
                    phase=scene.removeprefix('chapter1-lock-')
                    assert data['submission']['phase']==('tracking' if phase=='hard-progress' else phase)
                # The scene fade deliberately starts black when a new room opens.
                if scene in ('result','return') and data['submission']['fade']>.9:
                    if 'empty eye framebuffer' in pair and all(max(e['pixels'])-min(e['pixels'])<16 for e in data['eyes']):
                        pair.remove('empty eye framebuffer')
                frames.append({**data['submission'],'faults':pair})
            report['scenes'][scene]=frames
            if scene=='chapter1-radio':assert len({f['radio'] for f in frames})==2,frames
            (dest/'summary.json').write_text(json.dumps(report,indent=2),encoding='utf8')
            print('tile',label,scene,[len(f['events']) for f in frames],[f['faults'] for f in frames],flush=True)
        pg.evaluate("()=>xrScene('chapter1-ab')")
        pg.evaluate('()=>xrSample(true)')
        controls={}
        for fault in ('invalidate','switch'):
            pg.evaluate('s=>window.tileFault=s',fault)
            shot=pg.evaluate('()=>xrSample(true)')['data']['submission']
            assert shot['discards'] and shot['events'] and shot['changedBlocks'][0]>0 and not shot['changedBlocks'][1],(fault,shot)
            controls[fault]=shot
        report['controls']=controls
        (dest/'summary.json').write_text(json.dumps(report,indent=2),encoding='utf8')
        pg.evaluate('()=>testBayView.renderer.xr.getSession().end()')
        assert not errors,errors
        if label=='after':
            assert all(s['events']==0 and s['maxRenders']==1 for s in cold.values()),cold
            for name,frames in report['scenes'].items():
                assert all(f['renders']==1 and f['gaps']==1 and not f['events'] and not f['faults'] for f in frames),(name,frames)
                assert all(f['changedBlocks']==[0,0] for f in frames),(name,frames)
                assert all(not (c.get('bufferData') or c.get('bufferSubData')) for f in frames for p,c in f['calls'].items()
                           if p.endswith(('/L','/R'))),(name,frames)
        else:
            for name in ('chapter1-ab','chapter1-pass'):
                assert any(f['changedBlocks'][0]>0 and f['changedBlocks'][1]==0 and
                           any(e['eye']==0 and e['call']=='texSubImage2D' for e in f['events'])
                           for f in report['scenes'][name][1:]),name


def live_stereo(pg,scene):
    probe=(ROOT/'tests/stereo-probe.js').read_text('utf8')
    frames=pg.evaluate('('+probe+')(true)')
    dest=OUTPUT/'after'
    dest.mkdir(parents=True,exist_ok=True)
    with gzip.open(dest/('live-'+scene+'.json.gz'),'wt',encoding='utf8') as stream:
        json.dump(frames,stream,separators=(',',':'))
    for i,frame in enumerate(frames):
        faults=check_pair(frame,frames[i-1] if i else None)
        assert not faults,(scene,i,faults)
    print('live stereo',scene,len(frames),'frames',flush=True)
