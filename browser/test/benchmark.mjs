// Evaluate the same 24 brush positions per sample with and without a retained
// 256 px projection. The timed section includes creating a reader for each icon.
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const engine=process.argv[3]==='webkit'?webkit:chromium;
const browser=await engine.launch(engine===chromium && process.env.CHROME_CHANNEL
  ? {channel:process.env.CHROME_CHANNEL} : {});
try {
  const page=await browser.newPage();
  await page.goto(pathToFileURL(resolve(process.argv[2]||'../artifacts/icon-lab.html')).href);
  await page.locator('#bundle:enabled').waitFor();
  const result=await page.evaluate(async()=>{
    const cases=[];
    for (const key of Object.keys(samples)) {
      const entry=await loadPreset(key);
      const master=Proof.alpha(Studio.resize(entry.mark,256));
      const pixels=Proof.alpha(Studio.resize(entry.mark,24));
      const frames=[];
      for (let i=0;i<24;i++) {
        const x=i, y=Math.round(12+Math.sin(i/3)*4);
        pixels[y*24+x]=i<12 ? -1 : 0;
        frames.push(pixels.slice());
      }
      cases.push({master,frames});
    }
    const full=(master,frame)=>{
      const counters=new Int32Array(17), flags=new Int8Array(1152);
      proofGlyph(master,frame.slice(),flags,counters);
      return [counters.subarray(3,10),flags.subarray(0,576)];
    };
    const incremental=(inspect,frame)=>{
      const counters=new Int32Array(7), flags=new Int8Array(576);
      inspect(frame,flags,counters);
      return [counters,flags];
    };
    for (const {master,frames} of cases) {
      const inspect=inspectGlyph(master,24);
      for (const frame of frames) {
        const expected=full(master,frame), actual=incremental(inspect,frame);
        for (let i=0;i<2;i++) {
          if (expected[i].some((v,j)=>v!==actual[i][j])) throw new Error('Brush readings diverged');
        }
      }
    }
    function trial(reuse) {
      const begin=performance.now();
      for (const {master,frames} of cases) {
        const inspect=reuse && inspectGlyph(master,24);
        for (const image of frames) {
          if (reuse) incremental(inspect,image);
          else full(master,image);
        }
      }
      return +(performance.now()-begin).toFixed(3);
    }
    const data=[[],[]];
    for (let i=-2;i<9;i++) {
      for (const mode of i%2 ? [0,1] : [1,0]) {
        const ms=trial(mode);
        if (i>=0) data[mode].push(ms);
      }
    }
    const edits=cases.reduce((n,c)=>n+c.frames.length,0);
    const summarize=trials=>{
      const batch=trials.slice().sort((a,b)=>a-b)[4];
      return {batchMs:batch,meanPerEditMs:+(batch/edits).toFixed(4),trials};
    };
    return {icons:cases.length,edits,full:summarize(data[0]),incremental:summarize(data[1])};
  });
  console.log(JSON.stringify({engine:engine.name(),version:browser.version(),...result},null,2));
} finally { await browser.close(); }
