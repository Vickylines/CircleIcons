import test from 'node:test';
import assert from 'node:assert/strict';
import {plan,paths,worsens,edges} from '../src/density/plan.mjs';
import {markerPairs,anchors,intervals,side} from '../src/density/grid.mjs';

const objective=s=>[s.changes,s.thin,s.affected,s.worse,s.files.length,s.bytes,s.switched];
function first(a,b){
  const d=a.findIndex((v,i)=>v!==b[i]);
  return d!==-1&&a[d]<b[d];
}

test('only the four intervals between permanent resources need comparison plates',()=>{
  const pairs=markerPairs();
  assert.equal(pairs.length,92);
  assert.equal(new Set(pairs.map(String)).size,pairs.length);
  for(const [lo,hi] of pairs){
    assert.ok(!anchors.some(d=>lo<d&&d<hi));
    assert.ok(lo<hi);
  }
  assert.deepEqual(anchors.map(side),[24,36,48,72,96]);
  assert.deepEqual([169,170,180,420].map(side),[25,26,27,63]);
});

test('a newly closed hole is a regression even when two other strokes return',()=>{
  const a={lost:2,closed:0,extra:0,added:0,thin:0};
  assert.equal(worsens(a,{...a,lost:0,closed:1}),true);
  assert.equal(worsens(a,{...a,thin:1}),true);
  assert.equal(worsens(a,{...a,lost:1}),false);
});

function fixture(range,i,cost){
  const costs=new Map();
  for(const lo of range)for(const hi of range)if(lo<hi){
    const base=hi===range.at(-1);
    costs.set(lo*1000+hi,{changes:0,thin:0,affected:0,worse:0,better:0,switched:0,bytes:base?0:10,
      files:base?[]:[{i,name:'icon'+i,dpi:hi}],...cost(lo,hi,base)});
  }
  return {range,costs};
}

test('two densities can help only when installed together',()=>{
  const group=fixture([160,180,220,240],0,(l,r)=>({
    changes:r-l<=40?0:r-l===80?5:6,worse:r-l===60?1:0
  }));
  assert.equal(paths(group,2,true)[1],undefined);
  assert.deepEqual(plan([group],2).map(p=>p.changes),[5,5,0]);
  assert.deepEqual(plan([group],2).at(-1).files.map(f=>f.dpi),[180,220]);
});

test('mandatory endpoints count exactly once, including the first and last',()=>{
  const sample={changes:1,thin:2,lost:0,closed:0,extra:1,added:0};
  const readings=anchors.map(d=>({dpi:d,original:d,picks:new Map(),options:new Map([[d,[sample]]])}));
  const one=edges([{meta:{names:['sample']},readings}],[{}]);
  assert.equal(one.length,4);
  assert.deepEqual(objective(plan(one,0)[0]),[5,10,5,0,0,0,0]);
});

test('compare every budget with all 512 subsets of nine additions in 128 studies',()=>{
  let state=741024;
  const roll=n=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state>>>8)%n;};
  for(let study=0;study<128;study++){
    const groups=[0,1,2].map(i=>fixture(intervals[i%2],i,(l,r,base)=>({
      changes:roll(8),thin:roll(4),affected:roll(7),worse:r-l===80?0:roll(3),
      bytes:base?0:roll(10)+1,switched:roll(8)
    })));
    const best=[Array(10),Array(10)];
    for(let mask=0;mask<512;mask++){
      const score=Array(7).fill(0);
      for(const [i,{range,costs}] of groups.entries()){
        const chosen=range.filter((d,j)=>j===0||j===4||(mask&(1<<(3*i+j-1))));
        for(let j=1;j<chosen.length;j++){
          const term=objective(costs.get(chosen[j-1]*1000+chosen[j]));
          for(let k=0;k<term.length;k++)score[k]+=term[k];
        }
      }
      for(const [strict,board] of best.entries()){
        if(strict&&score[3])continue;
        for(let n=score[4];n<board.length;n++)if(!board[n]||first(score,board[n]))board[n]=score;
      }
    }
    for(const [strict,rows] of best.entries()){
      assert.deepEqual(plan(groups,9,!!strict).map(objective),rows);
    }
  }
});
