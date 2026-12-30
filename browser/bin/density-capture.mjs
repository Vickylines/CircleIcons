#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';

async function main(){
  const [serial,mode,out,stride='1']=process.argv.slice(2);
  if(!serial||!['scan','verify'].includes(mode)||!out||!Number.isInteger(+stride)||+stride<1||480%stride)
    throw Error('node browser/bin/density-capture.mjs SERIAL scan|verify output.jsonl.gz [step]');
  const name='com.yusd.circleicons.density';
  const adb=(...args)=>execFileSync('adb',['-s',serial,...args],{maxBuffer:128*1024*1024});
  const log=adb('shell','am','instrument','-w','-e','step',stride,'-e','mode',mode,
    name+'/.DensityCheck').toString();
  if(!log.includes('density=OK'))throw Error(log);
  // Keep transport binary even in shells that re-encode redirected stdout.
  const data=adb('exec-out','run-as',name,'cat','files/run.jsonl.gz');
  const raw=gunzipSync(data);
  const meta=JSON.parse(raw.subarray(0,raw.indexOf(10)).toString());
  if(meta.verify!==(mode==='verify')||meta.step!==Number(stride))
    throw Error('Check the installed probe and selected mode.');
  await writeFile(out,data,{flag:'wx'});
  console.log('Android',meta.android,meta.names.length,'icons,',mode,data.length,'bytes');
}
main().catch(error=>{console.error(error.message);process.exitCode=2;});
