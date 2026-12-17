import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('hangar diagnostics expose independent toggles and page actions on all three controller pages',async()=>{
  const {bayDispatch,dockMenu}=await import('../dist/src/ui/bay-dispatch.mjs');
  const {diagnosticHelp}=await import('../dist/src/render/xr-budget.mjs');
  assert.ok(dockMenu(false).some(([key])=>key==='diagnostics'));
  assert.ok(!dockMenu(false,true).some(([key])=>key==='diagnostics'));
  const actions=[];
  for(let diagnosticRow=0;diagnosticRow<Object.keys(diagnosticHelp).length;diagnosticRow+=4){
    const card=bayDispatch({screen:'diagnostics',stages:[],profile:{},frame:{id:'commander'},diagnosticRow,pendingDiagnostics:new Set(['onepass'])});
    assert.deepEqual(card.buttons.map(b=>b.action),['back','prev','next','clear']);
    assert.equal(card.buttons.at(-1).label,'진단 모두 끄기');
    for(const row of card.lines){
      const key=row.action.slice(5);actions.push(key);assert.equal(row.value,diagnosticHelp[key]);
      assert.ok(row.label.includes(key==='onepass'?'켜짐':'꺼짐'));
    }
  }
  assert.deepEqual(actions,Object.keys(diagnosticHelp));
});

test('stereo probe rejects a cleared eye, missing object, black stripe and a unilateral flash',()=>{
  const fixture=String.raw`
from stereo_review import check_pair
from copy import deepcopy
grid=[55+(i%64)//2 for i in range(64*48)]
def eye(x):
    m=[1,0,0,0,0,1,0,0,0,0,1,0,x,0,0,1]
    return dict(local=m,view=m,expected=m,pixels=grid.copy())
good=dict(eyes=[eye(-.032),eye(.032)],lists=[[{'id':1}],[{'id':1}]])
assert not check_pair(good)
bad=deepcopy(good);bad['shared']=[dict(time=1,fraction=.5),dict(time=1.005,fraction=.8)]
assert 'frame time, interpolation or rig changed between eyes' in check_pair(bad)
bad=deepcopy(good);bad['lists'][0]=[]
assert check_pair(bad)
bad=deepcopy(good);bad['eyes'][0]['pixels']=[0]*len(grid)
assert 'empty eye framebuffer' in check_pair(bad)
bad=deepcopy(good);bad['eyes'][0]['pixels'][0::64]=[0]*48
assert 'monocular stripe column' in check_pair(bad)
bad=deepcopy(good);bad['eyes'][0]['pixels']=[v+85 for v in grid]
assert 'left-only temporal jump' in check_pair(bad,good)
`;
  const result=spawnSync('python',['-B','-c',fixture],{encoding:'utf8',cwd:fileURLToPath(new URL('.',import.meta.url))});
  assert.equal(result.status,0,result.stderr);
});
