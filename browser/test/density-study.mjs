// Enumerate each individual icon's density subsets directly. This reference
// uses whole installed sets, not the planner's path through adjacent gaps.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFile} from 'node:fs/promises';
import {intervals} from '../src/density/grid.mjs';
import {edges,paths,plan} from '../src/density/plan.mjs';

const blob=await readFile(new URL('../../docs/lab/density-readings.json.gz',import.meta.url));
const {runs,costs}=JSON.parse(gunzipSync(blob),(key,v)=>['options','picks'].includes(key)?new Map(v):v);
assert.deepEqual(runs.map(r=>r.meta.api),[35,30,27]);
for(const run of runs){
  assert.equal(run.readings.length,481);
  assert.equal(run.stats.originals,11544);
}
const groups=edges(runs,costs);

function winner(frame,installed){
  const d=frame.dpi;
  let best=installed[0];
  for(const option of installed.slice(1)){
    if(best===d)break;
    if(best>d)continue;
    if(option<=d)best=option;
    else best=frame.picks.get(best*1000+option);
    assert.ok(best);
  }
  return best;
}
function less(x,y){
  for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]<y[i];
  return false;
}
let subsets=0,draws=0;
for(const range of intervals){
  const targets=runs.flatMap(r=>r.readings.filter(f=>f.dpi>=range[0]&&f.dpi<=range.at(-1)));
  const optional=range.slice(1,-1);
  const all=groups.filter(g=>g.range===range);
  const reference=all.map(()=>[[],[]]);
  for(let mask=0;mask<(1<<optional.length);mask++){
    const extras=optional.filter((d,j)=>mask&(1<<j));
    const installed=[range[0],...extras,range.at(-1)];
    const rows=targets.map(f=>[f,winner(f,installed)]);
    for(const {i} of all){
      subsets++;
      let changes=0,thin=0,affected=0,worse=0,switched=0;
      for(const [frame,selected] of rows){
        if(frame.dpi===range[0]&&range[0]!==160)continue;
        draws++;
        const a=frame.options.get(frame.original)[i],b=frame.options.get(selected)[i];
        changes+=b.lost+b.closed+b.extra+b.added;
        thin+=b.thin;
        if(b.lost||b.closed||b.extra||b.added||b.thin)affected++;
        if(selected!==frame.original)switched++;
        if(a.lost<b.lost||a.closed<b.closed||a.extra<b.extra||a.added<b.added||a.thin<b.thin)worse++;
      }
      const score=[changes,thin,affected,worse,extras.reduce((s,d)=>s+costs[i][d],0),switched];
      for(const [strict,byCount] of reference[i].entries()){
        if(strict&&worse)continue;
        const n=extras.length;
        if(!byCount[n]||less(score,byCount[n]))byCount[n]=score;
      }
    }
  }
  for(const group of all)for(const [strict,expected] of reference[group.i].entries()){
    const actual=paths(group,optional.length,!!strict);
    for(let j=0;j<=optional.length;j++){
      const r=actual[j];
      const best=r&&[r.changes,r.thin,r.affected,r.worse,r.bytes,r.switched];
      assert.deepEqual(best,expected[j],group.name+' '+range[0]+' dpi, '+j+' additions');
    }
  }
}
assert.equal(subsets,6528);
const results=plan(groups,32,true),trade=plan(groups,32,false);
assert.deepEqual([0,1,8,32].map(n=>results[n].changes),[1947,1893,1648,1522]);
assert.deepEqual([0,1,8,32].map(n=>trade[n].changes),[1947,1879,1578,1323]);
for(const [row,answers] of [[results[8],[210,0,12918]],[trade[8],[330,62,12665]]])
  assert.deepEqual([row.better,row.worse,row.bytes],answers);
console.log(subsets,'installed sets,',draws,'Android decisions. Exact optima at every local budget.');
