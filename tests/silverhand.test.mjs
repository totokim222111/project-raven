import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {sailings,takeLengths} from '../dist/src/raven/return-log.mjs';
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const chapters=sailings.map(s=>read('src/sounding/ch'+String(s.number).padStart(2,'0')+'.json'));
const hold=read('src/sounding/silverhand-migration.json');
const lines=chapters.flatMap(c=>c.radio).filter(row=>row[1]==='silverhand');
const line=key=>lines.find(r=>r[0]===key)?.[2];

test('Silverhand | no shouting, no out-of-world act labels and a restrained launch cue',()=>{
  assert.equal(new Set(lines.map(r=>r[0])).size,58);
  for(const [key,,text,note] of lines){
    assert.doesNotMatch(text,/[!！]|[1-5]막|피날레/);
    assert.ok(note.trim(),key);
  }
  assert.match(line('s01-n'),/퀵 부스트/);
  assert.doesNotMatch(line('s01-q'),/기본\s*장비|초기\s*장비|클리어|뉴비/);
  assert.match(line('s01-q'),/외항이 열렸다/);
  assert.match(line('s28-th'),/나는군/);
  assert.doesNotMatch(chapters[16].mail.body+chapters[16].mail.subject,/3막|피날레/);
  assert.match(line('s22-b'),/열쇠/);
  assert.match(line('s22-d'),/내렸다.*목소리/);
  assert.match(line('s28-tb'),/장갑/);
});

test('Silverhand | old audio keeps its exact old subtitle until a reviewed replacement is available',()=>{
  for(const episode of sailings){
    const src=chapters[episode.number-1];
    for(const [id,role,script] of src.radio){
      const [,actor,caption]=episode.radio.find(row=>row[0]===id);
      assert.equal(actor,role);
      if(caption!==script){
        assert.equal(role,'silverhand');
        const data=readFileSync('dist/assets/sounding/radio/'+id+'.ogg');
        assert.deepEqual(hold[id],{from:caption,to:script,sha256:createHash('sha256').update(data).digest('hex')});
        assert.ok(takeLengths['sounding-'+id]>0);
      }
      if(['s01-a','s01-q','s28-th'].includes(id)){
        assert.equal(script,caption);
        assert.ok(takeLengths['sounding-'+id]>0);
      }
    }
  }
});

