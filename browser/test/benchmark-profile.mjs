// Measure the same three alpha planes as the contour dialog. The optional
// tab-separated dump is input to ProfileTiming on the JVM.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {chromium,firefox,webkit} from 'playwright';

const [lab,engine='chromium',file,dump]=process.argv.slice(2);
const sha=data=>createHash('sha256').update(data).digest('hex');
const browser=await {chromium,firefox,webkit}[engine].launch(engine==='chromium' && process.env.CHROME_CHANNEL?
  {channel:process.env.CHROME_CHANNEL}:{});
try {
  const faults=[];
  const page=await browser.newPage();
  page.on('pageerror',e=>faults.push(e.message));
  await page.goto(pathToFileURL(resolve(lab)).href);
  await page.locator('#bundle:enabled').waitFor();
  const {records,times}=await page.evaluate(async()=>{
    function encode(a) {
      const data=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);
      let text='';
      for (let i=0;i<data.length;i+=8192) text+=String.fromCharCode(...data.subarray(i,i+8192));
      return btoa(text);
    }
    const inputs=[];
    for (const key of ['paper','orbit','cloud','flower','ticket','film']) {
      const {mark}=await loadPreset(key);
      const master=Proof.alpha(Studio.resize(mark,256)),item={mark,master,proofs:new Map()};
      for (const {size} of Proof.steps) {
        const {before,after}=Proof.density(item,size);
        for (const alpha of [master,Proof.alpha(before.image),Proof.alpha(after.image)])
          inputs.push({size,alpha});
      }
    }
    function measure() {
      return inputs.map(({size,alpha})=>{
        const profile=new Int32Array(510);
        contourProfile(alpha,size,profile);
        return profile;
      });
    }
    const expected=measure(),times=[];
    for (let sample=-2;sample<7;sample++) {
      const start=performance.now();
      const values=measure();
      const elapsed=performance.now()-start;
      if (sample>=0) times.push(elapsed);
      values.forEach((array,i)=>{
        if (!array.every((v,j)=>v===expected[i][j])) throw Error('Profile changed on pass '+sample);
      });
    }
    return {records:inputs.map(({size,alpha},i)=>[size,encode(alpha),expected[i].join(',')].join('\t')).join('\n')+'\n',
      times};
  });
  assert.deepEqual(faults,[]);
  const report={engine,version:browser.version(),lab:sha(await readFile(lab)),inputAndCounts:sha(records),
    comparisons:30,planes:90,thresholds:255,warmups:3,timesMs:times,medianMs:[...times].sort((a,b)=>a-b)[3]};
  if (dump) await writeFile(dump,records);
  if (file) await writeFile(file,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
