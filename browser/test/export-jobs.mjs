// Cancel from the worker boundary, including the last item in a batch.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {chromium,firefox,webkit} from 'playwright';
import {unzip} from './zip.mjs';

const [lab,kit,engine='chromium']=process.argv.slice(2);
const browser=await {chromium,firefox,webkit}[engine].launch(
  engine==='chromium'&&process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{});
const page=await browser.newPage({locale:'zh-CN',viewport:{width:390,height:844}});
const q=s=>page.locator(s);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const path=join(kit,'samples','revised.circleicons');
const raw=await readFile(path);
const {icons}=JSON.parse(gunzipSync(raw)).project;
const meta=JSON.parse(await readFile(join(kit,'samples','outputs.json'),'utf8'));
const expected=meta.projects.find(p=>p.name==='revised');
const errors=[],downloads=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('download',d=>downloads.push(d.suggestedFilename()));
await page.route(/^https?:/,r=>{errors.push(r.request().url());return r.abort();});
page.setDefaultTimeout(60000);
await page.addInitScript(()=>{
  const pool=new Set();
  const log=window.counts={starts:0,stops:0,sent:0,limit:0,max:0,cancel:''};
  window.Worker=class extends Worker {
    constructor(...args) {
      super(...args);
      pool.add(this);
      log.starts++;
      log.max=Math.max(log.max,pool.size);
    }
    postMessage(...args) {
      super.postMessage(...args);
      if(++log.sent===log.limit)queueMicrotask(()=>{
        document.querySelector(log.cancel).click();
        if(log.cancel==='#project-close')document.querySelector('#project-start').click();
      });
    }
    terminate() {
      pool.delete(this);
      log.stops++;
      super.terminate();
    }
  };
});

async function abort(start,selector,limit) {
  await page.evaluate(({start,cancel,limit})=>{
    Object.assign(window.counts,{cancel,limit,sent:0});
    document.querySelector(start).click();
  },{start,cancel:selector,limit});
  await page.waitForFunction(()=>counts.sent>=counts.limit&&counts.stops===counts.starts);
  await page.evaluate(()=>{counts.limit=0;});
  if(selector==='#project-close') {
    await q('#project-save:enabled').waitFor();
    assert.doesNotMatch(await q('#project-status').textContent(),/正在打包|已导出/);
  } else await q('#batch[aria-busy=false]').waitFor();
  assert.deepEqual(downloads,[]);
}

async function open() {
  await q('#project-start').click();
  await q('#project-save:enabled').waitFor();
}

async function exportFile(selector) {
  const [d]=await Promise.all([page.waitForEvent('download'),q(selector).click()]);
  const bytes=await readFile(await d.path());
  await d.delete();
  return bytes;
}

try {
  await page.goto(pathToFileURL(resolve(lab)).href);
  await q('#bundle:enabled').waitFor();
  await q('#file').setInputFiles(path);
  await q('#items button:nth-child(24)').waitFor();
  await q('#batch[aria-busy=false]').waitFor();
  await abort('#workspace-save','#bundle-all',1);
  await abort('#bundle-all','#bundle-all',24);
  await open();
  for(const time of [1,24])await abort('#project-save','#project-close',time);
  const merged=await exportFile('#project-save');
  assert.equal(sha(merged),expected.archive);
  await q('#project-close').click();
  assert.equal(sha(await exportFile('#workspace-save')),expected.source);
  const separate=unzip(await exportFile('#bundle-all'));
  const project=unzip(merged);
  assert.equal(separate.size,385);
  let checked=0;
  for(const [i,icon] of icons.entries()) {
    const prefix='icon-'+String(i+1).padStart(2,'0')+'/';
    for(const [file,content] of separate)if(file.startsWith(prefix)&&file.endsWith('.png')) {
      const name=file.slice(prefix.length).replace('ci_','ci_'+icon.name+'_');
      assert.ok(project.get(name)?.equals(content),name);
      checked++;
    }
  }
  assert.equal(checked,312);
  assert.equal(downloads.length,3);
  const info=await page.evaluate(()=>window.counts);
  assert.equal(info.starts,info.stops);
  assert.ok(info.max>=1&&info.max<=3);
  assert.deepEqual(errors,[]);
  console.log(engine,browser.version(),info.starts,'workers closed, 4 cancellations, 3 downloads and 312 PNGs checked');
} finally {await browser.close();}
