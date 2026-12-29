// Render the 24 original PNGs once. All three engines read those same
// files. The second edition redraws four signs.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {artwork,board,revisions} from '../fixtures/harbour.mjs';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {AssetChanges as diff} from '../src/js/asset-changes.mjs';

const [html,folder,engine='chromium',fixedSources]=process.argv.slice(2);
const url=pathToFileURL(resolve(html)).href;
const dir=resolve(folder);
const path=name=>join(dir,name);
const sha=rgba=>createHash('sha256').update(rgba).digest('hex');
const browser=await {chromium,firefox,webkit}[engine].launch(
  engine==='chromium' && process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{});
await mkdir(dir,{recursive:true});
const page=await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:968}});
const problems=[];
page.setDefaultTimeout(90000);
page.on('pageerror',error=>problems.push(error.message));
page.on('dialog',dialog=>dialog.accept());
await page.route(/^https?:/,route=>{ problems.push(route.request().url());return route.abort(); });
const q=s=>page.locator(s);
const click=id=>q('#'+id).click();

async function prepare(edition,drawings) {
  const files=[];
  await mkdir(path(edition),{recursive:true});
  for(const {name,svg} of drawings) {
    const filename=name+'.png', output=resolve(fixedSources||dir,edition,filename);
    if(engine==='chromium' && !fixedSources) {
      const encoded=await page.evaluate(async source=>{
        const img=new Image();
        img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(source);
        await img.decode();
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=432;
        // Keep the same raster path for the first and the last sign.
        canvas.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0);
        return canvas.toDataURL('image/png').split(',')[1];
      },svg);
      await writeFile(output,Buffer.from(encoded,'base64'));
    }
    files.push({name:filename,mimeType:'image/png',buffer:await readFile(output)});
  }
  assert.equal(new Set(files.map(f=>sha(f.buffer))).size,24);
  return files;
}

async function save(id,name) {
  const request=page.waitForEvent('download');
  await click(id);
  const d=await request;
  const target=path(engine+'-'+name);
  await d.saveAs(target);
  return readFile(target);
}

async function exportPack(files,edition) {
  await page.goto('about:blank');
  await page.goto(url);
  await q('[data-key=many]').click();
  await q('#batch[aria-busy=false]').waitFor();
  if(fixedSources) await q('#fixed-import').check();
  await q('#file').setInputFiles(files);
  await q('#items button:nth-child(24)').waitFor();
  await q('#batch[aria-busy=false]').waitFor();
  if(fixedSources) {
    assert.match(await q('#asset-status').textContent(),/固定采样/);
    await save('workspace-save',edition+'.circleicons');
    await q('#batch[aria-busy=false]').waitFor();
  }
  await click('project-start');
  await q('#project-save:enabled').waitFor();
  const pack=await save('project-save',edition+'.zip');
  const project=AssetPack.open(pack);
  assert.equal(project.entries.size,360);
  const notifications=new Set();
  for(const [path,entry] of project.entries) {
    if(entry.role==='notification' && entry.size===24) {
      const image=await project.read(path);
      const alpha=image.filter((_,i)=>i%4===3);
      const visible=alpha.filter(value=>value>=128).length;
      assert.ok(visible>8 && visible<480,entry.name+' coverage '+visible);
      notifications.add(sha(alpha));
    }
  }
  assert.equal(notifications.size,24);
  return {pack,project};
}

try {
  if(engine==='chromium') {
    await writeFile(path('harbour.svg'),board());
    await page.setViewportSize({width:1294,height:640});
    await page.setContent('<style>body{margin:0}</style>'+board());
    await page.screenshot({path:path('harbour.png')});
    await page.setViewportSize({width:1440,height:968});
  }
  const originals=await prepare('original',artwork(false));
  const later=await prepare('revised',artwork(true));
  const edits=originals.filter((f,i)=>!f.buffer.equals(later[i].buffer)).map(f=>f.name.slice(0,-4)).sort();
  assert.deepEqual(edits,revisions);
  const left=await exportPack(originals,'project-full');
  const right=await exportPack(later,'revised');
  const changes=await diff.compare(left.project,right.project);
  const changed=changes.rows.filter(row=>diff.group(row)!=='stable');
  assert.deepEqual([...new Set(changed.map(x=>x.name))].sort(),revisions);
  assert.equal(changes.icons,4);
  assert.deepEqual(changes.added,[]);
  assert.deepEqual(changes.removed,[]);
  await click('project-compare');
  await q('#asset-before:enabled').waitFor();
  const open=page.waitForEvent('filechooser');
  await click('asset-before');
  await (await open).setFiles(path(engine+'-project-full.zip'));
  await q('#asset-panel .delta').waitFor();
  const csv=await save('asset-table','harbour.csv');
  const reference=diff.table(changes).map(row=>row.map(v=>'"'+v+'"').join(',')).join('\r\n');
  assert.equal(csv.toString(),'\ufeff'+reference);
  await q('#asset-filter-name').selectOption('boat_ticket');
  await q('#asset-panel[aria-busy=false] .delta').waitFor();
  await q('#asset-choice').selectOption({value:'0'});
  await q('#asset-panel[aria-busy=false] .delta').waitFor();
  await page.screenshot({path:path(engine+'-harbour.png')});
  await save('asset-share','harbour.html');
  const resource=await q('.delta-file').textContent();
  const card=await browser.newPage({offline:engine===chromium});
  await card.route(/^https?:/,route=>{problems.push(route.request().url());return route.abort();});
  card.setDefaultTimeout(90000);
  await card.goto(pathToFileURL(path(engine+'-harbour.html')).href);
  await card.locator('.delta').waitFor();
  const data=await card.evaluate(async()=>{
    const images=await decoded;
    const digests=await Promise.all(images.map(async pixels=>Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256',pixels)),v=>v.toString(16).padStart(2,'0')).join('')));
    return {path:document.querySelector('.delta-file').textContent,digests};
  });
  assert.equal(data.path,resource);
  const referenceHashes=await Promise.all([left.project.read(resource),right.project.read(resource)]);
  assert.deepEqual(data.digests,referenceHashes.map(sha));
  await card.close();
  const log={engine,version:browser.version(),sampling:fixedSources?'area1':'canvas',old:sha(left.pack),next:sha(right.pack),table:sha(csv),
    sources:[originals,later].map(list=>sha(Buffer.concat(list.map(f=>f.buffer)))),
    shared:{path:resource,planeHashes:data.digests,bytes:(await readFile(path(engine+'-harbour.html'))).length},
    icons:changes.icons,rows:changes.rows.length,changed:changes.changed,counts:changes.counts,pixels:changes.pixels,
    signs:revisions.map(name=>({name,changed:changed.filter(r=>r.name===name).length,
      pixels:changed.filter(r=>r.name===name).reduce((s,r)=>s+(r.changed||0),0)}))};
  if(fixedSources) log.projects={
    original:sha(await readFile(path(engine+'-project-full.circleicons'))),
    revised:sha(await readFile(path(engine+'-revised.circleicons'))),
  };
  await writeFile(path(engine+'-harbour.json'),JSON.stringify(log,null,2)+'\n');
  assert.deepEqual(problems,[]);
  console.log(engine,log.changed,log.pixels,log.counts,revisions);
} catch(error) {
  await page.screenshot({path:path(engine+'-failed.png')});
  console.error(await q('#batch-message').innerText(),problems);
  throw error;
} finally {await browser.close();}
