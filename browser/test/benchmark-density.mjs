// Compare two exported labs with the same six Android drawings. Time only
// the five notification checks. Image decoding, layout and ZIP writing are separate.
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [oldFile,newFile,output,engine='chromium'] = process.argv.slice(2);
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
  const values = await page.evaluate(async ()=>{
    const names = ['paper','orbit','cloud','flower','ticket','film'];
    const samples = [];
    for (const name of names) {
      const {mark} = await loadPreset(name);
      samples.push({mark,master:Proof.alpha(Studio.resize(mark,256))});
    }
    const sizes = [24,36,48,72,96];
    function run(record) {
      let sum = 0;
      for (const sample of samples) {
        const item = {...sample,proofs:new Map()};
        for (const size of sizes) {
          const p = Proof.density(item,size);
          sum += p.parts + p.holes + p.delta;
          if (record) {
            const values = [p.parts,p.holes,p.delta];
            for (const view of [p.before,p.after]) {
              values.push(view.parts,view.holes,view.lost,view.closed,view.extraParts,view.extraHoles,view.thin);
              for (const array of [Proof.alpha(view.image),view.flags]) {
                const chunk = new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
                record.push(btoa(String.fromCharCode(...chunk)));
              }
            }
            record.push(values);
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
    return snapshot;
  });
  return {page,values,bytes:(await readFile(file)).length};
}

function median(values) {
  const sorted = [...values].sort((a,b)=>a-b);
  return sorted[Math.floor(values.length/2)];
}

try {
  const base = await setup(oldFile), next = await setup(newFile);
  assert.equal(next.values.length,30*5);
  for (const [i,v] of base.values.entries()) {
    if (typeof v==='string') assert.ok(v===next.values[i],'Mismatched raster or flag map '+i);
    else assert.deepEqual(next.values[i],v);
  }
  const baseline = [], current = [];
  const mode = async ({page},loops)=> {
    await page.bringToFront();
    return page.evaluate(n=>window.runSet(n),loops);
  };
  for (const v of [base,next]) await mode(v,3);
  const loops = 2;
  for (let n=0;n<9;n++) {
    for (const stage of n%2 ? [next,base] : [base,next]) {
      const time = await mode(stage,loops);
      (stage===next ? current : baseline).push(time);
    }
  }
  assert.deepEqual(external,[]);
  const result = {engine,version:browser.version(),icons:6,sizes:[24,36,48,72,96],
    warmup:3,loops,bytes:[base.bytes,next.bytes],baseline,current,
    medians:[median(baseline),median(current)]};
  await writeFile(output,JSON.stringify(result,null,2)+'\n');
  console.log(engine,browser.version(),'30 matching thumbnails and readings, median ms',result.medians);
} finally {
  await browser.close();
}
