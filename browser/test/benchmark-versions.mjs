// Read two real project exports once. Compare a direction swap with a
// full pass over the same resources. Verify the entire table on every pass.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,firefox,webkit} from 'playwright';
import {AssetChanges} from '../src/js/asset-changes.mjs';
import {AssetPack} from '../src/js/asset-pack.mjs';

const [pageFile,engine='chromium',a,b,output]=process.argv.slice(2);
const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
const files=await Promise.all([a,b].map(p=>readFile(p)));
const packs=files.map(AssetPack.open);
const forward=await AssetChanges.compare(...packs);
const backward=await AssetChanges.compare(packs[1],packs[0]);
assert.deepEqual(AssetChanges.reverse(forward),backward);
const browser=await {chromium,firefox,webkit}[engine].launch(
  engine==='chromium' && process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{});
const median=values=>{
  const ordered=values.toSorted((a,b)=>a-b);
  const i=Math.floor(ordered.length/2);
  return +(ordered.length%2?ordered[i]:(ordered[i-1]+ordered[i])/2).toFixed(3);
};
try {
  const page=await browser.newPage({viewport:{width:1366,height:930},locale:'zh-CN',reducedMotion:'reduce'});
  page.setDefaultTimeout(90000);
  await page.goto(pathToFileURL(resolve(pageFile)).href);
  await page.locator('[data-key=many]').click();
  await page.locator('#check-versions').click();
  for(const [i,path] of [a,b].entries()) {
    const pending=page.waitForEvent('filechooser');
    await page.locator(i?'#asset-after':'#asset-before').click();
    await (await pending).setFiles(path);
    await page.locator('#asset-before:enabled').waitFor();
  }
  await page.locator('#asset-panel .delta').waitFor();
  // Use the loaded application for end-to-end swaps. The model timings
  // below omit UI rendering, the file change event and ZIP reading.
  const ui=await page.evaluate(async()=>{
    const frames=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    const records=[];
    const body=document.querySelector('#asset-results'), panel=document.querySelector('#asset-panel');
    for(let i=0;i<12;i++) {
      await frames();
      const start=performance.now();
      document.querySelector('#asset-flip').click();
      while(body.inert || panel.getAttribute('aria-busy')==='true') await new Promise(requestAnimationFrame);
      panel.getBoundingClientRect();
      const layout=performance.now()-start;
      await frames();
      const total=performance.now()-start;
      const saved=document.querySelector('#asset-table');
      if(saved.disabled || !panel.querySelector('.delta')) throw Error('Direction change did not finish');
      if(i>=2) records.push({layout,total});
    }
    return records;
  });
  const downloading=page.waitForEvent('download');
  await page.locator('#asset-table').click();
  const csv=await readFile(await (await downloading).path(),'utf8');
  const rows=table=>AssetChanges.table(table).map(row=>row.map(v=>'"'+v+'"').join(',')).join('\r\n');
  assert.equal(csv,'\ufeff'+rows(forward));
  await page.evaluate(()=>{
    const slot=document.createElement('input');
    slot.id='check-files';
    slot.type='file';slot.multiple=true;slot.hidden=true;
    document.body.append(slot);
  });
  await page.locator('#check-files').setInputFiles([a,b]);
  const run=await page.evaluate(async()=>{
    const packs=await Promise.all([...document.querySelector('#check-files').files].map(async f=>
      AssetPack.open(new Uint8Array(await f.arrayBuffer()))));
    const base=await AssetChanges.compare(...packs);
    const records=[];
    let check;
    const repeat=100;
    for(let i=0;i<7;i++) {
      const stat={};
      let reversed,fresh;
      for(const op of i%2?['reverse','read']:['read','reverse']) {
        const start=performance.now();
        if(op==='read') fresh=await AssetChanges.compare(packs[1],packs[0]);
        else for(let j=0;j<repeat;j++) reversed=AssetChanges.reverse(base);
        stat[op]=(performance.now()-start)/(op==='read'?1:repeat);
      }
      if(JSON.stringify(reversed)!==JSON.stringify(fresh)) throw Error('Record mismatch after swap');
      if(i) records.push(stat);
      check=fresh;
    }
    return {records,repeat,check};
  });
  assert.deepEqual(run.check,backward);
  const details={
    engine,version:browser.version(),bytes:files.map(f=>f.length),archives:files.map(hash),
    icons:forward.before,entries:forward.rows.length,counts:forward.counts,changedPixels:forward.pixels,
    tableSHA256:hash(Buffer.from(csv)),reverseRepetitions:run.repeat,
    medianMs:{recompute:median(run.records.map(r=>r.read)),reverse:median(run.records.map(r=>r.reverse)),
      uiLayout:median(ui.map(r=>r.layout)),uiWithFrames:median(ui.map(r=>r.total))},
    modelMs:run.records,uiMs:ui
  };
  await writeFile(output,JSON.stringify(details,null,2)+'\n');
  console.log(engine,browser.version(),details.entries,details.counts,details.medianMs);
} finally {await browser.close();}
