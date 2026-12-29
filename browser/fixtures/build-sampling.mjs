// Make the readout from the actual notification planes. A fixed plane is
// stored once only after comparing the entire archive in all three engines.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {artwork} from './harbour.mjs';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {SamplingReport} from './sampling-report.mjs';
import kernel from '../build/generated/teavm/js/renderer.js';

const [native,fixed,out]=process.argv.slice(2).map(p=>resolve(p));
const read=name=>readFile(new URL(name,import.meta.url),'utf8');
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const engines=['chromium','firefox','webkit'];
const signs=artwork();
const records=[];
let verified=0;

for(const [edition,suffix] of ['project-full','revised'].entries()) {
  const open=folder=>Promise.all(engines.map(engine=>readFile(join(folder,engine+'-'+suffix+'.zip'))));
  const [raw,canonical]=await Promise.all([open(native),open(fixed)]);
  for(const bytes of canonical)assert.ok(bytes.equals(canonical[0]));
  const packs=[...raw,canonical[0]].map(data=>AssetPack.open(data));
  for(const {name,title} of signs) {
    const parts=Array.from(packs[0].entries.values()).filter(r=>r.name===name&&r.role==='notification')
      .sort((a,b)=>a.size-b.size);
    assert.equal(parts.length,5);
    for(const {path,size} of parts) {
      const planes=await Promise.all(packs.map(async pack=>{
        const rgba=await pack.read(path,true);
        const alpha=Uint8Array.from({length:size*size},(_,i)=>rgba[i*4+3]);
        const counts=new Int32Array(510),signed=new Int8Array(alpha.buffer);
        kernel.contourProfile(signed,size,counts);
        for(let t=1;t<=255;t++) {
          const actual=SamplingReport.regions(alpha,size,t);
          assert.equal(actual.strokes,counts[2*t-2]);
          assert.equal(actual.holes,counts[2*t-1]);
          verified++;
        }
        return alpha;
      }));
      records.push({edition,name,title,size,planes});
    }
  }
}
assert.equal(verified,244800);
const csv=SamplingReport.csv(records,128);
// Unchanged signs share their alpha planes across editions. Store each
// raster once and keep the exact offsets at the front of the stream.
const offsets=new Map(),planes=[];
let bytes=0;
function store(plane) {
  const key=Buffer.from(plane).toString('base64');
  if(!offsets.has(key)) {
    offsets.set(key,bytes);
    planes.push(plane);
    bytes+=plane.length;
  }
  return offsets.get(key);
}
const rows=records.map(row=>({...row,planes:row.planes.map(store)}));
const versions=await Promise.all(engines.map(async engine=>{
  const log=JSON.parse(await readFile(join(native,engine+'-harbour.json'),'utf8'));
  return engine==='webkit'?log.version:log.version.split('.')[0];
}));
const index=Buffer.from(JSON.stringify({rows,versions})+'\n');
const payload=Buffer.concat([index,...planes]);
for(const [i,row] of rows.entries())for(const [j,start] of row.planes.entries()) {
  const image=payload.subarray(index.length+start,index.length+start+row.size**2);
  assert.ok(image.equals(records[i].planes[j]));
}
const packed=gzipSync(payload,{level:9}).toString('base64');
const header=(await read('harbour.html')).split('<div class="brand">')[1].split('</div>')[0];
const parts={
  data:packed,header:header.replace('图标设计手册','采样对照'),
  art:await read('river.svg'),css:await read('sampling.css'),
  script:(await read('sampling-report.mjs')).replace(/^export /m,'')+'\n'+await read('sampling.js'),
};
const html=(await read('sampling.html')).replace(/\{\{(\w+)\}\}/g,(_,key)=>{
  assert.ok(parts[key]);return parts[key];
});
await mkdir(out,{recursive:true});
await writeFile(join(out,'Sampling.html'),html);
await writeFile(join(out,'Sampling.csv'),csv);
console.log(verified,'threshold checks',records.length,'rows',Buffer.byteLength(html),'bytes',sha(csv));
