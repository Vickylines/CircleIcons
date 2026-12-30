import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {frames,choose,readShape} from './observations.mjs';
import {anchors,side} from './grid.mjs';
import {WorkspaceFile} from '../js/workspace-file.mjs';

export async function workspace(file){
  const bytes=await readFile(file);
  const {project,legacy}=await WorkspaceFile.unpack(new Blob([bytes]),24);
  const {default:kernel}=await import('../../build/generated/teavm/js/renderer.js');
  const steps=anchors.map(d=>({size:side(d)}));
  const names=project.icons.map(x=>x.name);
  const readers=project.icons.map(icon=>{
    const {master}=WorkspaceFile.layers(icon,steps,legacy);
    return kernel.inspectSavedGlyph(master);
  });
  return {names,readers,sha256:createHash('sha256').update(bytes).digest('hex')};
}

export async function measure(work,scan){
  const cache=new WeakMap();
  const readings=[];
  let meta;
  const stats={observations:0,measured:0,originals:0,low:0,high:0};
  for await(const frame of frames(scan)){
    const {dpi,picks}=frame;
    if(!meta){
      meta=frame.meta;
      assert.deepEqual(meta.names,work.names);
      assert.equal(meta.sha256,work.sha256);
      assert.equal(meta.verify,false);
    }
    const l=anchors.findLast(x=>x<=dpi),r=anchors.find(x=>x>=dpi);
    const original=choose(frame,l,r);
    const options=new Map();
    for(const [pair,won] of picks)stats[won===pair%1000?'high':'low']++;
    for(const [i,samples] of frame.icons.entries()){
      const saved=samples.get(0);
      stats.originals++;
      assert.equal(saved.source,original);
      assert.ok(saved.alpha.equals(samples.get(original).alpha),'Baseline pixels at '+dpi+' dpi');
      for(const [key,{alpha}] of samples){
        stats.observations++;
        if(key===0)continue;
        if(!cache.has(alpha)){
          cache.set(alpha,readShape(work.readers[i],alpha));
          stats.measured++;
        }
        if(!options.has(key))options.set(key,[]);
        options.get(key).push(cache.get(alpha));
      }
    }
    readings.push({dpi,original,picks,options});
  }
  return {meta,readings,stats};
}
