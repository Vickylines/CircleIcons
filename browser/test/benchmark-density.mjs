// Compare two exported labs with the same six Android drawings. Time only
// the five notification checks. Image decoding, layout and ZIP writing are separate.
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [oldFile,newFile,output,engine='chromium',mode='--identical'] = process.argv.slice(2);
assert.ok(mode==='--identical' || mode==='--repairs');
const tool = {chromium,webkit}[engine];
const launch = tool===chromium && process.env.CHROME_CHANNEL ? {channel:process.env.CHROME_CHANNEL} : {};
const browser = await tool.launch(launch);
const external = [];

async function setup(file) {
  const page = await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
  page.on('pageerror',e=>external.push(e.message));
  await page.route(/^https?:/,r=>{external.push(r.request().url());return r.abort();});
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.locator('#bundle:enabled').waitFor();
  const {masters,values} = await page.evaluate(async ()=>{
    const names = ['paper','orbit','cloud','flower','ticket','film'];
    const samples = [];
    for (const name of names) {
      const {mark} = await loadPreset(name);
      samples.push({mark,master:Proof.alpha(Studio.resize(mark,256))});
    }
    const sizes = [24,36,48,72,96];
    function encode(array) {
      const data = new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
      let text = '';
      for (let i=0;i<data.length;i+=8192) text+=String.fromCharCode(...data.subarray(i,i+8192));
      return btoa(text);
    }
    function reading(view) {
      const {parts,holes,lost,closed,extraParts,extraHoles,thin,flags,image} = view;
      return {parts,holes,lost,closed,extraParts,extraHoles,thin,flags:encode(flags),alpha:encode(Proof.alpha(image))};
    }
    function run(record) {
      let sum = 0;
      for (const sample of samples) {
        const item = {...sample,proofs:new Map()};
        for (const size of sizes) {
          const p = Proof.density(item,size);
          sum += p.parts + p.holes + p.delta;
          if (record) {
            record.push({size,parts:p.parts,holes:p.holes,delta:p.delta,
              before:reading(p.before),after:reading(p.after)});
          }
        }
      }
      return sum;
    }
    const snapshot = [];
    const reference = run(snapshot);
    window.runSet = loops=>{
      let total = 0;
      const start = performance.now();
      for (let i=0;i<loops;i++) total+=run();
      const elapsed = performance.now()-start;
      if (total!==loops*reference) throw new Error('A timed sample changed');
      return elapsed/loops;
    };
    return {masters:samples.map(s=>encode(s.master)),values:snapshot};
  });
  const source = await readFile(file);
  return {page,masters,values,bytes:source.length,sha:createHash('sha256').update(source).digest('hex')};
}

// A repair may restore original alpha values. Require the very same
// inputs, check every changed coordinate and recompute each opacity cost.
function compare(base,next) {
  assert.deepEqual(next.masters,base.masters);
  assert.equal(base.values.length,30);
  assert.equal(next.values.length,30);
  let previous=0, current=0;
  for (const [i,a] of base.values.entries()) {
    const b=next.values[i];
    if (mode==='--identical') assert.deepEqual(b,a);
    assert.equal(b.size,a.size);
    assert.equal(b.parts,a.parts);
    assert.equal(b.holes,a.holes);
    assert.deepEqual(b.before,a.before);
    for (const key of ['lost','closed','extraParts','extraHoles','thin']) assert.ok(b.after[key]<=a.after[key]);
    const [raw,old,now]=[a.before,a.after,b.after].map(x=>Buffer.from(x.alpha,'base64'));
    for (const image of [raw,old,now]) assert.equal(image.length,a.size*a.size);
    let d1=0, d2=0;
    for (let k=0;k<raw.length;k++) {
      const from=old[k]-raw[k], to=now[k]-raw[k];
      if (from) previous++;
      if (to) current++;
      assert.ok(Math.abs(to)<=Math.abs(from) && from*to>=0);
      d1+=Math.abs(from);
      d2+=Math.abs(to);
    }
    assert.equal(d1,a.delta);
    assert.equal(d2,b.delta);
  }
  return [previous,current];
}

function median(values) {
  const sorted = [...values].sort((a,b)=>a-b);
  return sorted[Math.floor(values.length/2)];
}

try {
  const base = await setup(oldFile), next = await setup(newFile);
  const touched=compare(base,next);
  const baseline = [], current = [];
  const timeSet = async ({page},loops)=> {
    await page.bringToFront();
    return page.evaluate(n=>window.runSet(n),loops);
  };
  for (const v of [base,next]) await timeSet(v,3);
  const loops = 2;
  for (let n=0;n<9;n++) {
    for (const stage of n%2 ? [next,base] : [base,next]) {
      const time = await timeSet(stage,loops);
      (stage===next ? current : baseline).push(time);
    }
  }
  assert.deepEqual(external,[]);
  const result = {engine,version:browser.version(),icons:6,sizes:[24,36,48,72,96],
    mode,touched,labs:[base.sha,next.sha],warmup:3,loops,bytes:[base.bytes,next.bytes],baseline,current,
    medians:[median(baseline),median(current)]};
  await writeFile(output,JSON.stringify(result,null,2)+'\n');
  console.log(engine,browser.version(),mode,'30 thumbnails, edits',touched,'median ms',result.medians);
} finally {
  await browser.close();
}
