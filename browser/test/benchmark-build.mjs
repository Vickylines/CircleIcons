// Time actual offline downloads while a timer samples event-loop responsiveness.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {chromium,firefox,webkit} from 'playwright';

const [before,after,folder,file,engine='chromium',rounds='7']=process.argv.slice(2);
const browser=await {chromium,firefox,webkit}[engine].launch(
  engine==='chromium'&&process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{});
const meta=JSON.parse(await readFile(join(folder,'samples','outputs.json'),'utf8'));
const sample=meta.projects.find(p=>p.name==='revised');
const pages=[],records=[],errors=[];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const round=n=>Math.round(n*10)/10;
const median=values=>{
  const sorted=values.toSorted((a,b)=>a-b);
  return round((sorted[(sorted.length-1)>>1]+sorted[sorted.length>>1])/2);
};

async function setup(lab) {
  const page=await browser.newPage({locale:'zh-CN',viewport:{width:1280,height:900}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,r=>{errors.push(r.request().url());return r.abort();});
  page.setDefaultTimeout(120000);
  await page.goto(pathToFileURL(resolve(lab)).href);
  await page.locator('#bundle:enabled').waitFor();
  await page.locator('#file').setInputFiles(join(folder,'samples/revised.circleicons'));
  await page.locator('#items button:nth-child(24)').waitFor();
  await page.locator('#batch[aria-busy=false]').waitFor();
  await page.evaluate(()=>{
    const clock=()=>performance.now();
    let timer,last,gaps,start;
    function sample() {
      const t=clock();
      gaps.push(t-last);
      last=t;
    }
    const click=HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click=function() {
      clearInterval(timer);
      sample();
      window.observed={elapsed:last-start,worst:Math.max(...gaps),
        over50:gaps.filter(t=>t>50).length,blocked:gaps.reduce((n,t)=>n+Math.max(0,t-50),0)};
      click.call(this);
    };
    window.measure=id=>{
      gaps=[];
      start=last=clock();
      timer=setInterval(sample,8);
      document.getElementById(id).click();
    };
  });
  return page;
}

async function measure(page,field,expected) {
  const [d]=await Promise.all([page.waitForEvent('download'),page.evaluate(id=>window.measure(id),field)]);
  const reading=await page.evaluate(()=>window.observed);
  const actual=sha(await readFile(await d.path()));
  if(expected)assert.equal(actual,expected);
  await d.delete();
  return Object.fromEntries(Object.entries(reading).map(([k,v])=>[k,round(v)]));
}

try {
  for(const path of [before,after])pages.push(await setup(path));
  for(let i=0;i<Number(rounds);i++) {
    const entry={};
    for(const k of (i%2?[1,0]:[0,1])) {
      const page=pages[k];
      await page.bringToFront();
      const save=await measure(page,'workspace-save',sample.source);
      await page.locator('#project-start').click();
      await page.locator('#project-save:enabled').waitFor();
      const pack=await measure(page,'project-save',sample.archive);
      await page.locator('#project-close').click();
      await page.locator('#project:not([open])').waitFor({state:'attached'});
      entry[k?'after':'before']={save,pack};
    }
    console.log(i+1,JSON.stringify(entry));
    records.push(entry);
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
const summary={};
for(const version of ['before','after']) {
  const data=summary[version]={};
  for(const step of ['save','pack']) data[step]=Object.fromEntries(
    Object.keys(records[0][version][step]).map(k=>[k,median(records.slice(1).map(r=>r[version][step][k]))]));
}
const labs={before:sha(await readFile(before)),after:sha(await readFile(after))};
await writeFile(file,JSON.stringify({engine,version:browser.version(),labs,source:sample.source,
  archive:sample.archive,intervalMs:8,summary,records},null,2)+'\n');
console.log(engine,JSON.stringify(summary));
