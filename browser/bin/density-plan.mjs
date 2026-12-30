#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {workspace,measure} from '../src/density/measure.mjs';
import {edges,plan} from '../src/density/plan.mjs';
import {exhibit,renderExhibit} from '../src/density/exhibits.mjs';
import {sizes,publish} from '../src/density/delivery.mjs';

async function main(){
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
    limit:{type:'string',default:'8'},tradeoffs:{type:'boolean'},report:{type:'boolean'}
  }});
  const [input,seed,out,...records]=positionals,limit=Number(values.limit);
  if(!records.length||!Number.isInteger(limit)||limit<0||limit>480)
    throw Error('node browser/bin/density-plan.mjs icons.circleicons seed output scan.gz ... [--limit 8] [--tradeoffs] [--report]');
  const work=await workspace(input);
  const manifest=JSON.parse(await readFile(join(seed,'assets/plan.json'),'utf8'));
  assert.equal(manifest.sha256,work.sha256);
  const costs=await sizes(seed,work.names);
  const runs=[];
  for(const record of records){
    const run=await measure(work,record);
    if(runs.length)assert.equal(run.meta.step,runs[0].meta.step);
    runs.push(run);
  }
  const groups=edges(runs,costs);
  const choices=plan(groups,limit,!values.tradeoffs);
  const chosen=choices.at(-1);
  const info={sha256:work.sha256,names:work.names,limit,strict:!values.tradeoffs,
    readings:runs.map(({meta:{api,android,step},stats})=>({api,android,step,...stats})),
    before:choices[0],...chosen};
  await publish(seed,out,info);
  if(values.report&&limit){
    const other=plan(groups,limit,!!values.tradeoffs);
    const both=values.tradeoffs?[other,choices]:[choices,other];
    const evidence=JSON.stringify({runs,costs},(key,value)=>value instanceof Map?[...value]:value);
    await writeFile(join(out,'readings.json.gz'),gzipSync(evidence,{level:9}));
    const data=await exhibit(seed,records,runs,both);
    await writeFile(join(out,'Density.html'),await renderExhibit(data));
  }
  console.log('Outline changes:',info.before.changes,'->',info.changes,'Thin gaps:',info.before.thin,'->',info.thin);
  console.log(info.files.length,'additional PNGs,',info.bytes,'bytes.',info.better,'improved,',info.worse,'worse.');
}
main().catch(error=>{console.error(error.message);process.exitCode=2;});
