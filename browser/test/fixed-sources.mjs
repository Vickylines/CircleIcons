// Exercise non-square, translucent, solid and textured icons. The same
// buffers and names go to each engine, with both a saved and a fresh export.
import {mkdir,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {crc32,gunzipSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {FixedEncoding} from '../src/js/fixed-encoding.mjs';
import {AssetPack} from '../src/js/asset-pack.mjs';

const [file,output,engine='chromium']=process.argv.slice(2);
const folder=resolve(output);
await mkdir(folder,{recursive:true});
const path=name=>join(folder,engine+'-'+name);
const hash=b=>createHash('sha256').update(b).digest('hex');

function picture(index,w,h) {
  const data=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const u=(x+.5)/w-.5,v=(y+.5)/h-.5;
    const d=Math.hypot(u,v);
    const i=4*(y*w+x);
    const band=(Math.abs(d-.27)<.048||Math.abs(u-v)<.018)&&d<.46;
    const inside=Math.max(0,Math.min(1,(.44-d)*Math.min(w,h)));
    switch(index%6) {
      case 0:data.set([128+u*207,102+v*92,222,band?inside*255:0],i);break;
      case 1:data.set([210,210,210,inside*(255-300*d)],i);break;
      case 2:data.set(band?[255,195,35,255]:[46,79,120,255],i);break;
      case 3:data.set(band?[42,45,17,255]:[188+u*66,209-v*41,172,255],i);break;
      case 4:data.set([Math.sin(x*.07)*108+125,Math.sin(y*.33)*90+112,
        (x*11+y*5)%256,255],i);break;
      case 5:data.set([17,84,185,255],i);break;
    }
  }
  return {name:'sample_'+String(index+1).padStart(2,'0')+'.png',mimeType:'image/png',
    buffer:Buffer.from(FixedEncoding.png({width:w,height:h,data},crc32))};
}

const dimensions=[[43,17],[17,43],[48,48],[255,257],[103,323],[320,100],
  [512,513],[767,512],[192,432],[2048,631],[125,126],[1,146],
  [123,249],[301,333],[999,272],[144,144],[513,32],[4096,2]];
const inputs=dimensions.map(([w,h],i)=>picture(i,w,h));
const browser=await {chromium,firefox,webkit}[engine].launch(
  engine==='chromium'&&process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{});
const page=await browser.newPage({viewport:{width:1440,height:970}});
page.setDefaultTimeout(120000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',d=>d.accept());
await page.route(/^https?:/,r=>{errors.push(r.request().url());return r.abort();});
const url=pathToFileURL(resolve(file)).href;
const q=s=>page.locator(s);
const click=s=>q(s).click();
async function save(id,name) {
  const [d]=await Promise.all([page.waitForEvent('download'),click('#'+id)]);
  await d.saveAs(path(name));
  return readFile(path(name));
}
async function project(name) {
  await click('#project-start');
  await q('#project-save:enabled').waitFor();
  const result=await save('project-save',name+'.zip');
  await click('#project-close');
  return result;
}
async function fresh() {
  await page.goto('about:blank');
  await page.goto(url);
  await q('#bundle:enabled').waitFor();
}
try {
  await fresh();
  await click('#views [data-key=many]');
  await q('#batch[aria-busy=false]').waitFor();
  await q('#fixed-import').check();
  await q('#file').setInputFiles(inputs);
  await q('#items button').first().filter({hasText:'sample_01'}).waitFor();
  await q('#batch[aria-busy=false]').waitFor();
  assert.equal(await q('#items button').count(),dimensions.length,await q('#batch-message').textContent());
  const workspace=await save('workspace-save','varied.circleicons');
  const projectDoc=JSON.parse(gunzipSync(workspace));
  assert.equal(projectDoc.format,'circleicons.workspace/3');
  assert.equal(projectDoc.project.masks.length,1);
  const direct=await project('varied');
  const archive=AssetPack.open(direct);
  assert.equal(archive.entries.size,15*dimensions.length);

  await fresh();
  await q('#file').setInputFiles(path('varied.circleicons'));
  await q('#items button:nth-child(18)').waitFor();
  await q('#batch[aria-busy=false]').waitFor();
  const reopened=await project('reopened');
  assert.equal(hash(direct),hash(reopened));
  const script=new URL('../bin/build.mjs',import.meta.url);
  const check=spawnSync(process.execPath,[fileURLToPath(script),
    path('varied.circleicons'),'--check',path('varied.zip')],{encoding:'utf8'});
  assert.equal(check.status,0,check.stderr);
  await q('#fixed-import').uncheck();
  await q('#file').setInputFiles([{...inputs[0],name:'legacy.png'}]);
  await q('#items button:nth-child(19)').waitFor();
  const both=await save('workspace-save','mixed.circleicons');
  assert.equal(JSON.parse(gunzipSync(both)).project.icons.filter(i=>i.art.sampler).length,18);
  const mixed=await project('mixed');
  assert.equal(AssetPack.open(mixed).entries.size,19*15);
  await fresh();
  await q('#file').setInputFiles(path('mixed.circleicons'));
  await q('#items button:nth-child(19)').waitFor();
  await q('#batch[aria-busy=false]').waitFor();
  const hybrid=await project('reopened-mixed');
  assert.equal(hash(mixed),hash(hybrid));
  const legacy=spawnSync(process.execPath,[fileURLToPath(script),path('mixed.circleicons')],{encoding:'utf8'});
  assert.equal(legacy.status,2);
  assert.match(legacy.stderr,/固定采样/);
  // Preserve the original rows until the visitor explicitly removes them.
  for(const id of [12,18]) {
    const stem='sample_'+id;
    const original=q('#items button').filter({hasText:stem+'.png'});
    await original.click();
    const firstFrame=await q('#strip-summary').evaluate(summary=>{
      summary.click();
      return [...summary.parentElement.querySelectorAll('figcaption')].map(node=>node.textContent);
    });
    assert.deepEqual(firstFrame,['原宽 '+(id===12?28:14)+'/255','加宽 252/255']);
    await q('#strip-summary').press('Enter');
    await q('#strip-summary').press('Space');
    assert.deepEqual(await q('#strip-review figcaption').allTextContents(),firstFrame);
    console.log(engine,stem,...firstFrame);
    await page.screenshot({path:path(stem+'.png')});
    const png=await save('strip-file',stem+'-wide.png');
    assert.equal(png.readUInt32BE(16),432);
    await click('#strip-add');
    assert.equal(await original.count(),1);
    assert.equal(await q('#asset-name').textContent(),stem+'_wide.png');
    await original.click();
    await click('#remove-item');
    assert.equal(await original.count(),0);
  }
  const last=q('#items button').filter({hasText:'legacy.png'});
  await last.click();
  await click('#remove-item');
  await save('workspace-save','wider.circleicons');
  const wide=await project('wider');
  assert.equal(AssetPack.open(wide).entries.size,270);
  assert.deepEqual(errors,[]);
  console.log(engine,browser.version(),archive.entries.size,hash(workspace),hash(direct),'mixed and pure exports');
} finally {await browser.close();}
