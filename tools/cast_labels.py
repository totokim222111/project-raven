"""Normalize old display names in the immutable archive and cached release."""
import re

names='젬 지피 소네트 그록 퀜 라마 클로드 딥시크 엑사원 뮤즈 미니맥스 하이퍼클로바 미스트랄 지엘엠 키미 미드저니 SD 시리 미토스 클리피 더우바오 데빈 코파일럿 퍼플렉시티 알파카'.split()
pattern=re.compile(r'('+'|'.join(names)+r')짱([이과은을]?)')

def normalize(text):
    def bare(m):
        name,particle=m.groups()
        if name=='SD' or not (ord(name[-1])-0xac00)%28:
            particle={'이':'가','은':'는','과':'와','을':'를'}.get(particle,particle)
        return name+particle
    return pattern.sub(bare,text)

def update(path):
    before=path.read_bytes()
    if '짱'.encode() not in before:return False
    after=normalize(before.decode('utf8')).encode('utf8')
    if before==after:return False
    path.write_bytes(after)
    return True

def normalize_archive(root):
    # Some untouched reference pages/modules come straight from the zip,
    # including on --refresh. Leave the reference zip itself intact.
    for ext in ('*.html','*.json','*.mjs','*.js'):
        for p in root.rglob(ext):
            if p.is_file():update(p)
