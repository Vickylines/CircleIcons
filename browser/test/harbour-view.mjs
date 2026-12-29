// Check the files a visitor actually receives, including the unmodified icons.
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {artwork,revisions} from '../fixtures/harbour.mjs';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {unzip} from './zip.mjs';

const [html,summary,engine='chromium',posters]=process.argv.slice(2);
const expected=JSON.parse(await readFile(summary,'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const browser=await {chromium,firefox,webkit}[engine].launch(
  engine==='chromium'&&process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{});
const page=await browser.newPage({viewport:{width:1440,height:950},locale:'zh-CN'});
const problems=[];
page.on('pageerror',e=>problems.push(e.message));
await page.route(/^https?:/,route=>{problems.push(route.request().url());return route.abort();});
const q=s=>page.locator(s);
const click=s=>q(s).click();

async function download(key) {
  const [d]=await Promise.all([page.waitForEvent('download'),click('#'+key)]);
  return readFile(await d.path());
}
try {
  await page.goto(pathToFileURL(resolve(html)).href);
  await q('#selection[aria-busy=false]').waitFor();
  assert.equal(await q('.gallery button').count(),24);
  assert.equal(await q('#key').textContent(),'boat_ticket');
  if(posters) {
    await page.screenshot({path:join(posters,'harbour.png'),fullPage:true});
    await page.pdf({path:join(posters,'Harbour.pdf'),preferCSSPageSize:true,printBackground:true});
  }
  await click('#save');
  const before=await download('first');
  const after=await download('second');
  for(const [key,buffer] of [['old',before],['next',after],['table',await download('csv')]])
    assert.equal(sha(buffer),expected[key],key);
  const drafts=unzip(await download('drafts'));
  assert.equal(drafts.size,2);
  for(const key of ['original','revised'])
    assert.equal(sha(drafts.get(key+'.circleicons')),expected.projects[key]);
  const svg=unzip(await download('svg'));
  assert.equal(svg.size,48);
  for(const edition of ['original','revised']) {
    for(const drawing of artwork(edition==='revised'))
      assert.equal(svg.get(edition+'/'+drawing.name+'.svg').toString(),drawing.svg);
  }
  await click('#files .close');
  const packs=[before,after].map(bytes=>AssetPack.open(bytes));
  await click('[data-name=bridge]');
  await click('#edits');
  assert.deepEqual((await q('.gallery button:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.name))).sort(),revisions);
  assert.equal(await q('#key').textContent(),'ferry');
  await click('#prev');
  assert.equal(await q('#key').textContent(),'clock');
  await click('#next');
  assert.equal(await q('#key').textContent(),'ferry');
  await click('#all');

  const samples=await page.evaluate(async()=>{
    const get=id=>document.getElementById(id);
    const choose=(selector,value)=>{
      selector.value=value;
      selector.dispatchEvent(new Event('change',{bubbles:true}));
    };
    const hash=async key=>{
      const a=get(key), img=a.querySelector('img');
      try {
        await img.decode();
      } catch(error) {
        throw new Error([a.download,img.complete,img.naturalWidth,img.src===img.currentSrc,error.message].join(' '));
      }
      if(img.src!==a.href) throw new Error('Preview and download differ');
      const file=await (await fetch(a.href)).arrayBuffer();
      const hash=await crypto.subtle.digest('SHA-256',file);
      return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
    };
    const samples=[];
    for(const icon of get('gallery').children) {
      icon.click();
      for(const role of Array.from(get('role').options,o=>o.value)) {
        choose(get('role'),role);
        for(const density of Array.from(get('size').options,o=>o.value)) {
          choose(get('size'),density);
          const hashes=await Promise.all([hash('before'),hash('after')]);
          samples.push([icon.dataset.name,role,density,hashes,get('change').textContent]);
        }
      }
    }
    return samples;
  });
  assert.equal(samples.length,312);
  const byResource=new Map(samples.map(([name,role,density,...rest])=>[[name,role,density].join('/'),rest]));
  for(const {name,role,density,size,path} of packs[0].entries.values()) {
    if(!size) continue;
    const hashes=packs.map(p=>sha(p.entries.get(path).data));
    const [shown,words]=byResource.get([name,role,density].join('/'));
    assert.deepEqual(shown,hashes,path);
    assert.equal(words==='两版相同',hashes[0]===hashes[1],path);
  }

  await page.setViewportSize({width:320,height:536});
  await click('[data-name=bike]');
  await q('#sheet[open]').waitFor();
  await q('#role').selectOption('notification');
  await q('#size').selectOption('mdpi');
  for(const [i,key] of ['before','after'].entries()) {
    const bytes=await download(key);
    const png=packs[i].entries.get('res/drawable-mdpi/ic_ci_bike_notification.png');
    assert.equal(sha(bytes),sha(png.data));
  }
  await click('#details');
  await q('.delta-cell span').first().waitFor();
  assert.match(await q('.delta-reading').textContent(),/孔洞 2 → 4/);
  const cell=q('.delta-cell');
  const previous=await cell.textContent();
  await q('.delta canvas').first().press('ArrowRight');
  assert.notEqual(await cell.textContent(),previous);
  await click('[data-d=locate]');
  assert.equal(await cell.textContent(),previous);
  await q('[data-d=zoom]').check();
  assert.equal(await q('.delta canvas').first().getAttribute('width'),'9');
  await page.keyboard.press('Escape');
  await q('#detail').waitFor({state:'hidden'});
  await click('#back');
  await q('#dock #selection').waitFor({state:'attached'});
  await click('[data-name=umbrella]');
  await click('#details');
  await q('.delta-cell span').first().waitFor();
  assert.equal(await q('.delta figure:visible').count(),2);
  await click('#detail .close');
  await page.setViewportSize({width:1080,height:768});
  await q('#dock #selection').waitFor();
  assert.equal(await q('#key').textContent(),'umbrella');
  assert.deepEqual(problems,[]);
  console.log(engine,browser.version(),'624 PNG previews, 48 SVG originals, two workspaces and Android ZIPs, CSV and mobile inspector passed');
} finally {
  await browser.close();
}
