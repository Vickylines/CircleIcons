#!/usr/bin/env node
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {anchors} from '../src/density/grid.mjs';
import {frames,choose,readShape} from '../src/density/observations.mjs';
import {workspace} from '../src/density/measure.mjs';
import {worsens} from '../src/density/plan.mjs';

async function main(){
  const {values,positionals}=parseArgs({allowPositionals:true,options:{csv:{type:'string'}}});
  const [input,plan,scan,replay]=positionals;
  if(!replay)throw Error('node browser/bin/density-confirm.mjs icons.circleicons result.json scan.gz replay.gz [--csv checks.csv]');
  const work=await workspace(input),info=JSON.parse(await readFile(plan,'utf8'));
  assert.equal(info.sha256,work.sha256);
  assert.deepEqual(info.names,work.names);
  const installed=info.names.map((_,i)=>[...anchors,...info.files.filter(f=>f.i===i).map(f=>f.dpi)].sort((a,b)=>a-b));
  const expected=frames(scan),digest=createHash('sha256');
  const cache=new WeakMap();
  const shape=(i,alpha)=>{
    if(!cache.has(alpha))cache.set(alpha,readShape(work.readers[i],alpha));
    return cache.get(alpha);
  };
  const report={screens:0,pixels:0,switched:0,better:0,worse:0,before:0,after:0,thinBefore:0,thinAfter:0};
  const csv=['api,icon,dpi,side,was,now,previous_changes,changes,previous_thin,thin,better,worse'];
  for await (const seen of frames(replay)){
    const {value:frame}=await expected.next();
    const {meta,dpi,size}=seen;
    if(!report.screens){
      assert.ok(meta.verify&&!frame.meta.verify);
      assert.equal(meta.sha256,work.sha256);
      assert.equal(frame.meta.sha256,work.sha256);
      assert.equal(meta.api,frame.meta.api);
      assert.equal(meta.android,frame.meta.android);
      assert.deepEqual(meta.files,info.files);
      report.api=meta.api;
      report.android=meta.android;
    }
    assert.equal(frame.dpi,dpi);
    for(const [i,levels] of installed.entries()){
      const lo=levels.findLast(n=>n<=dpi),hi=levels.find(n=>n>=dpi);
      const pick=choose(frame,lo,hi);
      const samples=frame.icons[i],prev=samples.get(0);
      const actual=seen.icons[i].get(0);
      const where=meta.api+' '+dpi+' dpi '+info.names[i];
      assert.equal(actual.source,pick,'Selected density at '+where);
      assert.ok(actual.alpha.equals(samples.get(pick).alpha),'Drawn pixels at '+where);
      digest.update(actual.alpha);
      const a=shape(i,prev.alpha),b=shape(i,actual.alpha);
      const worse=worsens(a,b),better=!worse&&worsens(b,a);
      if(info.strict)assert.ok(!worse,'Extra mismatch at '+where);
      report.screens++;
      report.pixels+=actual.alpha.length;
      report.switched+=Number(prev.source!==pick);
      report.better+=Number(better);
      report.worse+=Number(worse);
      report.before+=a.changes;
      report.after+=b.changes;
      report.thinBefore+=a.thin;
      report.thinAfter+=b.thin;
      if(values.csv)csv.push([meta.api,info.names[i],dpi,size,prev.source,pick,a.changes,b.changes,
        a.thin,b.thin,+better,+worse].join(','));
    }
  }
  assert.ok((await expected.next()).done);
  if(values.csv)await writeFile(values.csv,csv.join('\n')+'\n',{flag:'wx'});
  console.log(JSON.stringify({...report,sha256:digest.digest('hex')}));
}
main().catch(error=>{console.error(error.message);process.exitCode=2;});
