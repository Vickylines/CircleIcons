// Alternate two lab versions against identical PNG exports. ZIP indexing
// and the first comparison are timed separately. No file picker, painting
// or sample generation is included in these model measurements.
import {chromium,firefox,webkit} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {AssetChanges} from '../src/js/asset-changes.mjs';

const [before,after,engine,left,right,output]=process.argv.slice(2);
const sha=buffer=>createHash('sha256').update(buffer).digest('hex');
const archives=await Promise.all([left,right].map(p=>readFile(p)));
const packs=archives.map(AssetPack.open);
const reference=await AssetChanges.compare(...packs);
const unique=new Set();
for(const [path,a] of packs[0].entries) {
  const b=packs[1].entries.get(path);
  if(a.size && b) unique.add(sha(a.data)+sha(b.data));
}
const browser=await {chromium,firefox,webkit}[engine].launch(engine==='chromium' && process.env.CHROME_CHANNEL?
  {channel:process.env.CHROME_CHANNEL}:{});
const page=await browser.newPage({reducedMotion:'reduce',locale:'zh-CN'});
page.setDefaultTimeout(120000);

async function run(html) {
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.locator('#bundle:enabled').waitFor();
  await page.evaluate(()=>{
    const input=document.createElement('input');
    input.type='file';input.id='measured';input.multiple=true;input.hidden=true;
    document.body.append(input);
  });
  await page.locator('#measured').setInputFiles([left,right]);
  return page.evaluate(async()=>{
    const files=await Promise.all(Array.from(document.querySelector('#measured').files,
      async f=>new Uint8Array(await f.arrayBuffer())));
    const start=performance.now();
    const data=files.map(AssetPack.open);
    const parsed=performance.now();
    const result=await AssetChanges.compare(data[0],data[1]);
    const end=performance.now();
    return {result,times:{index:parsed-start,compare:end-parsed,total:end-start}};
  });
}

const medians=rounds=>Object.fromEntries(['index','compare','total'].map(key=>{
  const values=rounds.map(x=>x[key]).sort((a,b)=>a-b);
  return [key,+((values[2]+values[3])/2).toFixed(3)];
}));
try {
  const records={before:[],after:[]};
  for(let i=0;i<7;i++) {
    const order=i%2?['after','before']:['before','after'];
    for(const phase of order) {
      const {times,result}=await run(phase==='before'?before:after);
      assert.deepEqual(result,reference);
      if(i) records[phase].push(times);
    }
  }
  const details={engine,version:browser.version(),bytes:archives.map(x=>x.length),archives:archives.map(sha),
    icons:reference.before,uniquePngPairs:unique.size,resources:reference.rows.length,
    counts:reference.counts,changedPixels:reference.pixels,readingSHA256:sha(JSON.stringify(reference)),
    medianMs:{before:medians(records.before),after:medians(records.after)},rawMs:records};
  await writeFile(output,JSON.stringify(details,null,2)+'\n');
  console.log(engine,details.version,unique.size,reference.pixels,JSON.stringify(details.medianMs));
} finally {await browser.close();}
