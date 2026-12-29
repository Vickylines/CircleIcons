// Repeat the same edits in three engines from a shared saved project.
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {chromium,firefox,webkit} from 'playwright';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {unzip} from './zip.mjs';

const [lab,input,folder,engine='chromium']=process.argv.slice(2);
const browser=await {chromium,firefox,webkit}[engine].launch(
  engine==='chromium'&&process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{});
const mobile=engine==='webkit';
const page=await browser.newPage({hasTouch:mobile,locale:'zh-CN',
  viewport:mobile?{width:390,height:844}:{width:1320,height:930}});
const url=pathToFileURL(resolve(lab)).href;
const path=name=>join(folder,engine+'-'+name);
const sha=data=>createHash('sha256').update(data).digest('hex');
const read=bytes=>JSON.parse(gunzipSync(bytes)).project;
const q=s=>page.locator(s);
const click=s=>q(s).click();
await mkdir(folder,{recursive:true});
page.setDefaultTimeout(120000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',d=>d.accept());
await page.route(/^https?:/,r=>{errors.push(r.request().url());return r.abort();});
async function save(selector,name) {
  const [file]=await Promise.all([page.waitForEvent('download'),click(selector)]);
  await file.saveAs(path(name));
  return readFile(path(name));
}
async function open(file) {
  await page.goto('about:blank');
  await page.goto(url);
  await q('#bundle:enabled').waitFor();
  await q('#file').setInputFiles(resolve(file));
  await page.waitForFunction(()=>document.querySelector('#batch[aria-busy=false]')&&
    document.querySelector('#batch-message').textContent.includes('已恢复'));
  await q('#items button:nth-child(24)').waitFor();
  assert.match(await q('#asset-status').textContent(),/固定采样/);
}
async function project() {
  await click('#project-start');
  await q('#project-save:enabled').waitFor();
  assert.match(await q('#project-count').textContent(),/24 枚固定采样/);
}
try {
  const reference=read(await readFile(input));
  const index=reference.icons.findIndex(i=>i.name==='boat_ticket');
  assert.ok(index>=0);
  await open(input);
  await q('#items button').nth(index).click();
  await click('#check-masks [data-key=launcher]');
  await q('#proportion').fill('88');
  await click('#retouch');
  for(const key of ['ArrowDown','ArrowDown','Space']) await q('#cells').press(key);
  await click('#use-pixels');
  await project();
  await q('#project-key').fill('river_pass');
  await click('#project-repair');
  const bytes=await save('#project-save','edited.zip');
  const resources=AssetPack.open(bytes);
  assert.equal(resources.entries.size,360);
  const csv=unzip(bytes).get('report.csv').toString();
  assert.equal(csv.match(/逐格编辑/g).length,1);
  assert.ok(csv.includes('已修正'));
  await click('#project-close');
  const after=read(await save('#workspace-save','edited.circleicons'));
  const ticket=after.icons[index];
  assert.equal(ticket.name,'river_pass');
  assert.equal(ticket.scale,88);
  assert.equal(ticket.mask,'launcher');
  assert.equal(after.masks.length,1);
  const raw=Buffer.from(reference.icons[index].tiles[24],'base64');
  const painted=Buffer.from(ticket.manual,'base64');
  assert.deepEqual([...raw.keys()].filter(i=>raw[i]!==painted[i]),[13*24+11]);
  assert.equal(painted[13*24+11],255);
  const png=await resources.read('res/drawable-mdpi/ic_ci_river_pass_notification.png');
  assert.deepEqual(Buffer.from(png.filter((_,i)=>i%4===3)),painted);
  await open(path('edited.circleicons'));
  assert.equal(await q('#proportion').inputValue(),'88');
  await project();
  const reopened=await save('#project-save','reopened.zip');
  assert.equal(sha(bytes),sha(reopened));
  assert.deepEqual(errors,[]);
  console.log(engine,browser.version(),resources.entries.size,sha(bytes),bytes.length,'bytes',
    csv.match(/已修正/g).length,'auto, one manual edit, mask, scale, rename and reopen');
} finally {await browser.close();}
