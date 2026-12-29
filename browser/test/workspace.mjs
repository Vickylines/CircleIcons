import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { unzip } from './zip.mjs';
import { pathFor, report } from './project-proof.mjs';

const html=pathToFileURL(resolve(process.argv[2] || '../artifacts/icon-lab.html')).href;
const folder=resolve(process.argv[3] || '../artifacts/browser');
const engines=process.argv[4]==='both'?[chromium,webkit]:[process.argv[4]==='webkit'?webkit:chromium];
const sum=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=bytes=>JSON.parse(gunzipSync(bytes)).project;
const faults=[];
await mkdir(folder,{recursive:true});

async function owner(context,tag,width=1366) {
  const page=await context.newPage();
  const path=name=>join(folder,tag+'-'+name);
  const q=selector=>page.locator(selector);
  const click=selector=>q(selector).click();
  async function save(selector,name) {
    const [file]=await Promise.all([page.waitForEvent('download'),click(selector)]);
    await file.saveAs(path(name));
    return readFile(path(name));
  }
  const work=label=>save('#workspace-save',label+'.circleicons');
  const zip=async label=>unzip(await save('#project-save',label+'.zip'));
  async function open(source,hint='已恢复',via='#file') {
    await q(via).setInputFiles({name:'icons.circleicons',mimeType:'application/octet-stream',buffer:source});
    await page.waitForFunction(hint=>{
      const message=document.querySelector('#batch-message');
      return document.querySelector('#batch[aria-busy=false]') && message.textContent.includes(hint);
    },hint);
  }
  async function project() {
    await click('#project-start');
    await q('#project-save:enabled').waitFor();
  }
  async function review() {
    await click('#project-review');
    await q('#review[open]').waitFor();
  }
  async function snap(label) {
    await q('#workspace-open').scrollIntoViewIfNeeded();
    assert.deepEqual(await page.evaluate(()=>[document.documentElement,
      ...document.querySelectorAll('.workspace-tools,.workspace-tools button,#batch-message')]
      .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id)),[]);
    await page.screenshot({path:path(label+'.png')});
  }
  await page.setViewportSize({width,height:width<600?844:1000});
  await page.goto(html);
  await q('#bundle:enabled').waitFor();
  return {page,q,click,project,review,save,work,zip,open,snap};
}

async function pair(q) {
  const layers=await q('.ballot canvas').evaluateAll(nodes=>nodes.map(canvas=>{
    const bytes=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    return btoa(String.fromCharCode(...bytes.filter((_,i)=>i%4===3)));
  }));
  assert.equal(layers.length,2);
  return layers.map(b=>sum(Buffer.from(b,'base64')));
}

// Decode output PNGs in the receiving engine. Browser encoders can produce
// different files for the same white alpha layers.
async function notificationPixels(page,files) {
  const images=[...files].filter(([name])=>name.endsWith('_notification.png'))
    .map(([name,png])=>[name,png.toString('base64')]);
  const layers=await page.evaluate(async images=>{
    const values=[];
    for (const [name,png] of images) {
      const image=new Image();
      image.src='data:image/png;base64,'+png;
      await image.decode();
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=image.naturalWidth;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0);
      const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      values.push([name,btoa(String.fromCharCode(...rgba.filter((_,i)=>i%4===3)))]);
    }
    return values;
  },images);
  return Object.fromEntries(layers.map(([file,raster])=>[file,sum(Buffer.from(raster,'base64'))]));
}

const fileHashes=files=>Object.fromEntries([...files].filter(([k])=>k.endsWith('.png')||k==='report.csv')
  .map(([k,bytes])=>[k,sum(bytes)]));

async function create(context,engine) {
  const tag=engine+'-workspace';
  const {page,q,click,project,review,zip,work,snap}=await owner(context,tag);
  await click('#views [data-key=many]');
  await q('#batch[aria-busy=false]').waitFor();
  await click('#items [data-key=ticket]');
  await click('#check-masks [data-key=launcher]');
  await q('#proportion').fill('88');
  await click('#retouch');
  await q('#cells').press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  assert.match(await q('#cursor-hint').innerText(),/第 14 行，第 12 列/);
  await page.keyboard.press('Space');
  await click('#use-pixels');
  await project();
  await q('#project-key').fill('boat_ticket');
  await click('#project-repair');
  const files=await zip('original');
  assert.equal(report(files).filter(r=>r[5]==='逐格编辑').length,1);
  const layers=await notificationPixels(page,files);
  assert.equal(Object.keys(layers).length,30);
  await review();
  await click('.ballot-zoom');
  await click('.ballot-light');
  const previous=await pair(q);
  await click('[data-option="1"]');
  await click('.ballot-next');
  const current=await pair(q);
  await click('[data-option="2"]');
  await click('#review-close');
  await click('#project-close');
  const data=await work('draft'),saved=read(data);
  assert.equal(saved.icons.length,6);
  assert.ok(saved.icons.every(i=>!i.art));
  assert.equal(saved.icons[saved.selected].name,'boat_ticket');
  assert.equal(saved.icons[saved.selected].mask,'launcher');
  assert.equal(saved.icons[saved.selected].scale,88);
  const ticket=saved.icons[saved.selected];
  const original=Buffer.from(ticket.tiles['24'],'base64');
  const painted=Buffer.from(ticket.manual,'base64');
  const delta=[...painted.keys()].filter(i=>painted[i]!==original[i]);
  assert.deepEqual(delta,[13*24+11]);
  assert.equal(painted[delta[0]],255);
  assert.equal(saved.review.session.position,1);
  assert.equal(saved.review.session.votes.filter(Boolean).length,2);
  await snap('saved');
  await page.close();
  return {data,previous,current,layers,files:fileHashes(files)};
}

async function restore(context,tag,source,same) {
  const {page,q,click,open,work,project,review,save,zip,snap}=await owner(context,tag,390);
  await open(source.data);
  assert.match(await q('#batch-message').innerText(),/6 枚.*第 2 组/);
  assert.match(await q('#asset-status').innerText(),/手动调整/);
  assert.equal(await q('#proportion').inputValue(),'88');
  assert.equal(await q('#check-masks [data-key=launcher]').getAttribute('aria-pressed'),'true');
  await snap('reopened');
  await page.setViewportSize({width:320,height:665});
  await snap('narrow');
  await click('#retouch');
  assert.equal(await q('#delta-count').innerText(),'1');
  const locate=page.getByRole('button',{name:'定位改动 1',exact:true});
  assert.equal(await locate.count(),1);
  await locate.click();
  assert.equal(await q('#delta-count').innerText(),'1/1');
  const before=Buffer.from(read(source.data).icons[4].tiles['24'],'base64')[323];
  assert.ok((await q('#cursor-hint').innerText()).startsWith('第 14 行，第 12 列，不透明度从 '+before+' 到 255'));
  assert.ok(await q('#cells').evaluate(el=>document.activeElement===el));
  await snap('changed');
  await click('#brush [data-key=reset]');
  await q('#cells').press('Space');
  assert.ok(await q('#locate-edits').isDisabled());
  await click('#pixel-undo');
  assert.equal(await q('#delta-count').innerText(),'1/1');
  await click('#brush [data-key=ink]');
  const board=q('#cells');
  for (const key of ['Control+Home','Space','Control+End','Space']) await board.press(key);
  assert.equal(await q('#delta-count').innerText(),'3/3');
  await board.press(']');
  assert.match(await q('#cursor-hint').innerText(),/第 1 行，第 1 列/);
  await board.press('[');
  assert.match(await q('#cursor-hint').innerText(),/第 24 行，第 24 列/);
  await board.press('Home');
  assert.match(await q('#cursor-hint').innerText(),/第 24 行，第 1 列/);
  await board.press('End');
  await q('#locate-edits').click({modifiers:['Shift']});
  assert.equal(await q('#delta-count').innerText(),'2/3');
  const previous=page.getByRole('button',{name:'定位改动 2/3',exact:true});
  assert.match(await previous.getAttribute('aria-description'),/第 2 格，共 3 格/);
  await click('#cancel-pixels');
  await project();
  assert.equal(await q('#project-key').inputValue(),'boat_ticket');
  const files=await zip('restored');
  if (same) assert.deepEqual(fileHashes(files),source.files);
  assert.deepEqual(await notificationPixels(page,files),source.layers);
  await review();
  assert.equal(await q('.ballot-number').innerText(),'第 2 组');
  assert.ok(await q('.ballot-zoom').isChecked() && await q('.ballot-light').isChecked());
  assert.equal(await q('[data-option="2"]').getAttribute('aria-pressed'),'true');
  assert.deepEqual(await pair(q),source.current);
  await click('.ballot-prev');
  assert.deepEqual(await pair(q),source.previous);
  assert.equal(await q('[data-option="1"]').getAttribute('aria-pressed'),'true');
  await click('.ballot-next');
  const count=read(source.data).review.session.order.length;
  for (let i=1;i<count;i++) {
    if (i>1) await click('[data-option="0"]');
    await click('.ballot-next');
  }
  await q('#review-rows button').first().waitFor();
  const replies=JSON.parse(await save('#review-records','votes.json'));
  assert.equal(replies.answers.length,1);
  assert.equal(replies.answers[0].key,read(source.data).review.session.key);
  await click('#review-close');
  await click('#project-close');
  const complete=await work('completed');
  assert.deepEqual(read(complete).review.answers,replies.answers);
  await page.close();
  console.log('PASS',tag,'30 notification rasters, hand edits, 2 partial votes and',count,'pairs');
  return {complete,replies};
}

async function practice(context,engine) {
  const {page,q,click,work,project,review,snap}=await owner(context,engine+'-practice',320);
  await click('#views [data-key=many]');
  await q('#batch[aria-busy=false]').waitFor();
  await project();
  await review();
  await click('[data-option="1"]');
  await click('#review-close');
  await click('#project-close');
  // A ballot is work, even when no sample pixels or names changed.
  const draft=read(await work('before'));
  assert.equal(draft.review.session.votes.filter(Boolean).length,1);
  page.once('dialog',d=>d.dismiss());
  await click('#workspace-ticket');
  await page.waitForFunction(()=>document.querySelector('#batch-message').textContent==='原列表已保留。');
  assert.deepEqual(read(await work('after')),draft);
  page.once('dialog',d=>d.accept());
  await click('#workspace-ticket');
  await page.waitForFunction(()=>document.querySelector('#batch-message').textContent.includes('改了 1 格'));
  await snap('entry');
  const saved=read(await work('opened'));
  const expected=read(await readFile(new URL('../../docs/lab/boat-ticket.circleicons',import.meta.url)));
  const assumed = saved.icons.map(({alternatives,...icon})=>{
    assert.deepEqual(Object.keys(alternatives),['24','36','48','72','96']);
    return icon;
  });
  assert.deepEqual({...saved,icons:assumed},expected);
  await click('#retouch');
  await click('#locate-edits');
  await click('#revert-cell');
  assert.ok(await q('#revert-cell').isDisabled());
  assert.equal(await q('#delta-count').innerText(),'0');
  assert.ok(await q('#cells').evaluate(el=>el===document.activeElement));
  await q('#cells').press('Control+z');
  assert.equal(await q('#delta-count').innerText(),'1/1');
  await q('#cells').press('Backspace');
  assert.equal(await q('#delta-count').innerText(),'0');
  await click('#pixel-undo');
  assert.ok(await q('#use-pixels').isDisabled());
  await page.close();
  console.log('PASS',engine,'kept an unfinished ballot, reopened the shipped file, restored one cell by touch and key');
}

async function published(context,engine) {
  const bytes=await readFile(new URL('../../docs/lab/boat-ticket.circleicons',import.meta.url));
  const {page,q,click,open,project,review,zip,snap}=await owner(context,engine+'-ticket',390);
  await open(bytes);
  const {icons,selected,review:ledger}=read(bytes);
  const icon=icons[selected];
  assert.equal(icon.name,'boat_ticket');
  assert.deepEqual(icon.repairs,[36]);
  assert.equal(ledger.session.order.length,11);
  assert.equal(ledger.session.position,1);
  assert.equal(ledger.session.votes.filter(Boolean).length,2);
  assert.equal(ledger.answers.length,0);
  await project();
  await review();
  assert.equal(await q('.ballot-number').innerText(),'第 2 组');
  assert.equal(await q('[data-option="2"]').getAttribute('aria-pressed'),'true');
  await click('#review-close');
  const before=await notificationPixels(page,await zip('restored'));
  await click('#project-close');
  await click('#retouch');
  await click('#locate-edits');
  assert.match(await q('#cursor-hint').innerText(),/第 14 行，第 12 列，不透明度从 1 到 255/);
  assert.equal(await q('#delta-count').innerText(),'1/1');
  await snap('edit');
  await click('#brush [data-key=reset]');
  await q('#cells').press('Space');
  assert.ok(await q('#locate-edits').isDisabled());
  await click('#use-pixels');
  await project();
  const after=await notificationPixels(page,await zip('reverted'));
  const path=pathFor(icon.name,0);
  assert.equal(Object.keys(before).length,30);
  assert.notEqual(before[path],after[path]);
  assert.equal(before[path],sum(Buffer.from(icon.manual,'base64')));
  assert.equal(after[path],sum(Buffer.from(icon.tiles[24],'base64')));
  assert.deepEqual(after,{...before,[path]:after[path]});
  await page.close();
  console.log('PASS',engine,'published ticket, reopened pair 2 of 11, only mdpi ticket changed');
}

async function keep(context,engine,{complete,replies}) {
  const {page,q,click,open,project,review,save,work}=await owner(context,engine+'-retained');
  await click('#views [data-key=many]');
  await q('#batch[aria-busy=false]').waitFor();
  await open(complete,'已恢复','#workspace-file');
  await project();
  await review();
  assert.match(await q('#review-lead').innerText(),/1 份记录/);
  assert.equal(await q('#review-again').innerText(),'修改我的选择');
  assert.deepEqual(JSON.parse(await save('#review-records','votes.json')),replies);
  await click('#review-close');
  await click('#project-close');
  const broken=JSON.parse(gunzipSync(complete));
  assert.equal(broken.format,'circleicons.workspace/2');
  const last=broken.project.icons.at(-1);
  const expected=last.alternatives[96];
  delete last.alternatives[96];
  await open(gzipSync(JSON.stringify(broken)),'打开工程失败');
  last.alternatives[96]=expected;
  last.tiles[96]='';
  await open(gzipSync(JSON.stringify(broken)),'打开工程失败');
  assert.match(await q('#batch-message').innerText(),/原列表保留/);
  await open(complete.subarray(0,-5),'打开工程失败');
  page.once('dialog',d=>d.dismiss());
  await open(complete,'原列表已保留');
  const data=read(await work('again'));
  assert.deepEqual(data,read(complete));
  await click('#reset-item');
  await project();
  assert.equal(await q('#project-key').inputValue(),'ticket');
  await page.close();
  console.log('PASS',engine,'ledger, corrupt last icon, truncated data and declined replacement preserved the project');
}

async function custom(context,engine) {
  const {page,q,click,work,project,zip}=await owner(context,engine+'-custom');
  const labels=['夜 车.png','Summer.2026.png','Film.png','落花.png','Summer 2026.png','纸张.png'];
  const source=await q('#samples img').evaluateAll(images=>images.map(i=>i.src.split(',')[1]));
  const files=Array.from({length:24},(_,i)=>({
    name:labels[i%labels.length],mimeType:'image/png',buffer:Buffer.from(source[i%source.length],'base64'),
  }));
  await q('#file').setInputFiles(files);
  await q('#batch[aria-busy=false]').waitFor();
  assert.equal(await q('#items button').count(),24);
  await q('#items button').last().click();
  await project();
  await q('#project-key').fill('letter_24');
  await click('#project-repair');
  const before=await zip('original');
  const layers=await notificationPixels(page,before);
  assert.equal(Object.keys(layers).length,120);
  await click('#project-close');
  const data=await work('draft');
  const saved=read(data);
  assert.equal(saved.selected,23);
  assert.ok(saved.icons.every((icon,i)=>icon.key==='custom' && icon.art.label===files[i].name));
  await page.close();
  return {data,files:fileHashes(before),layers};
}

async function loadCustom(context,tag,source,same) {
  const {page,q,click,open,work,project,zip}=await owner(context,tag);
  await open(source.data);
  assert.equal(await q('#items button').count(),24);
  assert.equal(await q('#asset-name').innerText(),'纸张.png');
  await project();
  assert.equal(await q('#project-key').inputValue(),'letter_24');
  const after=await zip('reopened');
  assert.deepEqual(await notificationPixels(page,after),source.layers);
  if (same) assert.deepEqual(fileHashes(after),source.files);
  await click('#project-close');
  const again=read(await work('resaved'));
  const first=read(source.data);
  for (const [i,icon] of again.icons.entries()) {
    assert.equal(sum(Buffer.from(icon.master,'base64')),sum(Buffer.from(first.icons[i].master,'base64')));
    assert.deepEqual(icon.tiles,first.icons[i].tiles);
  }
  await page.close();
  console.log('PASS',tag,'24 custom canvases and 120 notifications, file bytes',source.data.length);
}

async function run(engine,test) {
  const browser=await engine.launch(engine===chromium && process.env.CHROME_CHANNEL?
    {channel:process.env.CHROME_CHANNEL}:{});
  try {
    const context=await browser.newContext({reducedMotion:'reduce',acceptDownloads:true,locale:'zh-CN'});
    context.setDefaultTimeout(45000);
    context.on('page',page=>{
      page.on('pageerror',e=>faults.push(e.message));
      page.on('console',m=>{if(m.type()==='error') faults.push(m.text().slice(0,180));});
    });
    await context.route(/^https?:/,route=>{faults.push(route.request().url());return route.abort();});
    await test(context,engine.name());
    assert.deepEqual(faults,[]);
  } finally { await browser.close(); }
}

const examples=new Map();
for (const engine of engines) await run(engine,async(context,kind)=>{
  await practice(context,kind);
  await published(context,kind);
  const sample=await create(context,kind);
  const result=await restore(context,kind+'-workspace',sample,true);
  await keep(context,kind,result);
  const batch=await custom(context,kind);
  await loadCustom(context,kind+'-custom',batch,true);
  examples.set(engine,{sample,batch});
});
if (engines.length>1) for (const engine of engines) await run(engine,async(context,kind)=>{
  const source=examples.get(engine===chromium?webkit:chromium);
  await restore(context,kind+'-other-engine',source.sample,false);
  await loadCustom(context,kind+'-custom-other',source.batch,false);
});
