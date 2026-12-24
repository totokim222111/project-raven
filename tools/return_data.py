"""Build only the released route. Never bundle a work tape or a future episode."""
from pathlib import Path
import json,hashlib,shutil,os

def read(p):return json.loads(p.read_text('utf8'))
def place(root,dest,dev):
    data=root/'src/sounding'
    release=read(data/'route.json')
    published=release['published']
    if dev:
        published=max(published,int(os.environ.get('RAVEN_LOCAL_SAILING','0')))
    assert 1<=published<=30
    # Starting with the fifth crossing, stage the two game modules and
    # supporting files only when this route can actually launch them.
    code=dest/'src/raven'
    imports=[];ports=[]
    for number in range(5,published+1):
        key=f'{number:02}'
        pack=root/'sailings'/key
        assert (pack/'mission.mjs').is_file() and (pack/'scenery.mjs').is_file(),key
        shutil.copytree(pack,code/('leg'+key),ignore=shutil.ignore_patterns('*.md','*.json','*.py','__pycache__'))
        imports.append(f"import {{operation as leg{key}}} from './leg{key}/mission.mjs';")
        imports.append(f"import {{weather as air{key},build as scene{key}}} from './leg{key}/scenery.mjs';")
        ports.append(f"{{operation:leg{key},weather:air{key},build:scene{key}}}")
    (code/'return-ports.mjs').write_text('\n'.join(imports)+'\nexport const ports=['+','.join(ports)+'];\n','utf8')
    manifest=[];takes={}; seen=set()
    recordings=read(data/'recordings.json')
    revision=read(data/'silverhand-migration.json')
    def add_audio(row,prefix):
        ident,voice,text=row[:3]
        assert ident.startswith(prefix) and 'sounding-'+ident not in takes
        if ident not in recordings:return False
        stats=recordings[ident]
        prior=revision.get(ident)
        if prior and voice=='silverhand' and text==prior['to'] and stats.get('text')==prior['from']:
            assert stats['sha256']==prior['sha256'],ident
            row[2]=text=prior['from']
        assert stats['approved'] and stats['text']==text and stats['role']==voice,ident
        audio=root/'assets/sounding/radio'/(ident+'.ogg')
        assert hashlib.sha256(audio.read_bytes()).hexdigest()==stats['sha256'],ident
        takes['sounding-'+ident]=stats['seconds']
        return True
    for i in range(1,published+1):
        chapter=read(data/f'ch{i:02}.json')
        assert chapter['number']==i
        art=f'stage{i:02}.webp'
        src=root/'assets/sounding/art'/art
        if src.is_file():
            out=dest/'assets/sounding/art'/art
            out.parent.mkdir(exist_ok=True,parents=True)
            shutil.copy2(src,out)
            chapter['illustration']='./assets/sounding/art/'+art
        elif not dev:raise ValueError('Missing episode art '+art)
        missing=[]
        for row in chapter['radio']:
            assert row[0].startswith(f's{i:02}-') and row[0] not in seen and row[2].strip()
            seen.add(row[0])
            if not add_audio(row,f's{i:02}-'):missing.append(row[0])
        if missing:
            chapter['pendingVoices']=missing
            if len(missing)==len(chapter['radio']):chapter['subtitlesOnly']=True
        # Acting notes belong to the session, never to the runtime.
        chapter['radio']=[row[:3]+row[4:] for row in chapter['radio']]
        manifest.append(chapter)
    voice_rows=read(data/'pilotage.json')['radio']
    keys=release.get('guidance',[row[0] for row in voice_rows])
    guide=[row[:3] for row in voice_rows if row[0] in keys and add_audio(row,'gdn-')]
    if len(guide)!=len(keys):raise ValueError('Missing guidance recording')
    signals=[]
    for row in read(data/'intercepts.json')['radio']:
        # Only package complete, approved recordings. An unapproved take
        # never produces a silent subtitle or a request for a missing file.
        if add_audio(row,'net-'):signals.append(row[:3])
    reactions={}
    for row in read(data/'reactions.json')['radio']:
        if add_audio(row,'rx-'):reactions[row[0]]=row[:3]
    target=dest/'src/raven/return-log.mjs'
    guidance={}
    for row in read(data/'bench-guide.json')['radio']:
        ident=row[0]
        voiced=add_audio(row,ident.split('-')[0]+'-')
        if not dev and not voiced:raise ValueError('Missing bench or guide recording '+ident)
        guidance[row[4] if len(row)>4 else ident]=[row[2],('sounding-'+ident) if voiced else None]
    notices={}
    for row in read(data/'harbor-notices.json')['radio']:
        ident=row[0]
        voiced=add_audio(row,'pier-')
        notices[int(ident[-2:])]=[row[2],('sounding-'+ident) if voiced else None]
    # RECAP-1: the story so far, per cleared chapter (or per decision/route).
    recaps={key:value for key,value in read(data/'recap.json').items() if int(key)<=published}
    for key,value in recaps.items():
        for lines in (value.values() if isinstance(value,dict) else [value]):
            assert 1<=len(lines)<=3 and all(isinstance(line,str) and line.strip() for line in lines),'recap '+key
    target.write_text('export const sailings='+json.dumps(manifest,ensure_ascii=False,separators=(',',':'))+
        ';\nexport const guidance='+json.dumps(guidance,ensure_ascii=False)+
        ';\nexport const notices='+json.dumps(notices,ensure_ascii=False)+
        ';\nexport const recaps='+json.dumps(recaps,ensure_ascii=False,separators=(',',':'))+
        ';\nexport const pilotage='+json.dumps(guide,ensure_ascii=False,separators=(',',':'))+
        ';\nexport const reactions='+json.dumps(reactions,ensure_ascii=False,separators=(',',':'))+
        ';\nexport const intercepts='+json.dumps(signals,ensure_ascii=False,separators=(',',':'))+
        ';\nexport const takeLengths='+json.dumps(takes)+';\n','utf8')
    print('Return line',published,'episodes',len(takes),'recordings')
    return published

def check_links(dest,project,dev=False):
    """Fail before packaging if a local module import won't resolve on Pages."""
    import os,re
    spec=re.compile(r"""(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)['"](\.{1,2}/[^'"?#\r\n]+?\.(?:m?js|json))['"]""")
    code=dest/'src'
    known={p.relative_to(dest).as_posix() for p in code.rglob('*') if p.is_file()}
    faults=set()
    for p in code.rglob('*.mjs'):
        if p.name=='script.mjs':continue
        for dep in spec.findall(p.read_text('utf8')):
            rel=Path(os.path.normpath(p.parent/dep)).relative_to(dest).as_posix()
            if rel not in known and not rel.startswith('vendor/'):
                faults.add(p.relative_to(dest).as_posix()+' -> '+rel)
    if faults:raise ValueError('Unresolved imports\n'+'\n'.join(sorted(faults)))
