// Drive the published HTML through the same dialogs as a designer.
// Usage: node test/similar-view.mjs LAB OUTPUT [ENGINE [REVISED.circleicons]]
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium,firefox,webkit} from 'playwright';
import assert from 'node:assert/strict';

const [lab,out,engine='chromium',harbour]=process.argv.slice(2);
const browser=await {chromium,firefox,webkit}[engine].launch(engine==='chromium' &&
  process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{});
const page=await browser.newPage({locale:'zh-CN',viewport:{width:1366,height:922}});
const target=new URL(pathToFileURL(resolve(lab)));
const path=file=>join(out,engine+'-'+file);
const errors=[];
page.setDefaultTimeout(90000);
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',dialog=>dialog.accept());
await page.route(/^https?:/,r=>{errors.push(r.request().url());return r.abort();});
const q=id=>page.locator('#'+id);
const click=id=>q(id).click();
const done=()=>q('similar[open][aria-busy=false]').waitFor();
const save=async(id,name)=>{
  const [d]=await Promise.all([page.waitForEvent('download'),click(id)]);
  await d.saveAs(path(name));
  return readFile(path(name));
};
const inspect=async()=>{
  await click('project-start');
  await q('project-save:enabled').waitFor();
};
const enter=async()=>{await click('project-similar');await done();};
const check=async version=>{
  const csv=await save('similar-csv',version+'.csv');
  await click('similar-close');
  const zip=await save('project-save',version+'.zip');
  const cli=fileURLToPath(new URL('../bin/similar.mjs',import.meta.url));
  const expected=execFileSync(process.execPath,[cli,path(version+'.zip'),'--format','csv'],{windowsHide:true});
  assert.ok(csv.equals(expected),version+' browser and CLI CSV');
  const rows=csv.toString().trim().split('\r\n').slice(1);
  console.log(version,rows.length,'rows',createHash('sha256').update(zip).digest('hex').slice(0,16));
  return rows;
};
const open=async file=>{
  await page.goto('about:blank');
  await page.goto(target.href);
  await q('file').setInputFiles(file);
  await page.waitForFunction(()=>document.querySelector('#batch[aria-busy=false]') &&
    document.getElementById('batch-message').textContent.includes('已恢复'));
  await inspect();
};
const size=k=>q('similar-sizes button').nth(k).click();
const story=k=>q('similar-ferry button').nth(k).click();
const stamp=async name=>q('similar').screenshot({path:path(name+'.png')});

await mkdir(out,{recursive:true});
try {
  await page.goto(target.href);
  await page.locator('[data-key=many]').click();
  await q('batch[aria-busy=false]').waitFor();
  await click('workspace-pier');
  await done();
  assert.equal(await q('similar-list button').count(),15);
  assert.equal(await q('similar-filter option').count(),7);
  assert.match(await q('similar-match').innerText(),/^255 \/ 255/);
  assert.deepEqual(await q('similar-sizes strong').allTextContents(),Array(5).fill('100%'));
  await stamp('arrival');
  await story(1);
  assert.match(await q('similar-measure').innerText(),/99\.0%.*24 格/);
  await stamp('arrow');
  await click('similar-mask');
  await q('similar-cut').fill('255');
  await click('similar-find');
  const peak=await q('similar-cut').inputValue();
  assert.ok(+peak>=1 && +peak<=255);
  await story(2);
  await click('similar-mask');
  assert.match(await q('similar-measure').innerText(),/57\.5%.*234 格/);
  await stamp('harbour');
  for (const [i,n] of [24,36,48,72,96].entries()) {
    await size(i);
    const small=await q('similar-b-small').boundingBox();
    assert.equal(small.width,n);
    assert.equal(small.height,n);
    assert.equal(await q('similar-b-name').textContent(),'B  depart_bow');
  }
  await click('similar-edit-b');
  assert.match(await q('project-size').textContent(),/^96 px/);
  assert.equal(await q('project-key').inputValue(),'depart_bow');
  await enter();
  const initial=await check('pier');
  assert.equal(initial.length,75);
  await enter();
  await click('similar-edit-a');
  await q('cells').press('Home');
  await q('cells').press('Space');
  await click('use-pixels');
  await done();
  assert.match(await q('similar-measure').textContent(),/相差 1 格/);
  await click('similar-original');
  await done();
  const old=await save('similar-csv','initial.csv');
  assert.deepEqual(old.toString().trim().split('\r\n').slice(1),initial);
  await click('similar-original');
  await done();
  const changed=await check('drawn');
  const differences=changed.filter((r,i)=>r!==initial[i]);
  assert.equal(differences.length,5);
  assert.ok(differences.every(r=>r.startsWith('arrive,') && r.split(',')[2]==='24'));
  await click('project-close');
  await save('workspace-save','drawn.circleicons');
  await open(path('drawn.circleicons'));
  await enter();
  assert.deepEqual(await check('reopened'),changed);
  await q('project-key').fill('invalid name');
  assert.ok(await q('project-similar').isDisabled());
  await click('project-close');

  if (harbour) {
    await open(harbour);
    await page.evaluate(()=>{
      document.getElementById('project-similar').click();
      document.getElementById('similar-close').click();
      document.getElementById('project-similar').click();
    });
    await done();
    assert.ok(await q('similar-ferry').isHidden());
    assert.equal(await q('similar-list button').count(),276);
    await page.locator('#similar-list [aria-pressed=true]').press('End');
    assert.equal(await q('similar-list button').last().getAttribute('aria-pressed'),'true');
    await q('similar-list button').last().press('ArrowDown');
    assert.match(await q('similar-a-name').textContent(),/lockers/);
    await q('similar-filter').selectOption({label:'bus'});
    assert.equal(await q('similar-list button').count(),23);
    await click('similar-align');
    await click('similar-light');
    await page.setViewportSize({width:390,height:844});
    await q('similar-choice').selectOption({index:1});
    assert.match(await q('similar-measure').innerText(),/上移 1 px/);
    await stamp('alignment');
    assert.equal((await check('ferry')).length,1380);
  }
  assert.deepEqual(errors,[]);
  await writeFile(path('browser.json'),JSON.stringify({engine,version:browser.version(),peak,
    changed:differences.length,errors},null,2)+'\n');
  console.log('OK',engine,browser.version());
} finally {await browser.close();}
