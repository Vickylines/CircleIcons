// Exercise the two reports in docs/lab/Density.zip, without a server.
import {chromium,firefox,webkit} from 'playwright';
import {readFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const [dir,engine='chromium',out]=process.argv.slice(2);
const options=engine==='chromium'&&process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{};
if(engine==='chromium'&&process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)
  options.executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const browser=await {chromium,firefox,webkit}[engine].launch(options);
const page=await browser.newPage({locale:'zh-CN',viewport:{width:1366,height:920}});
const ui=id=>page.locator('#'+id);
const value=id=>ui(id).textContent();
const click=id=>ui(id).click();
const issues=[];
page.on('pageerror',e=>issues.push(e.message));
await page.route(/^https?:/,r=>{issues.push(r.request().url());return r.abort();});
async function open(name){
  await page.goto(pathToFileURL(resolve(dir,name+'.html')).href);
  await page.locator('main:not([hidden])').waitFor();
}
async function save(id){
  const [download]=await Promise.all([page.waitForEvent('download'),click(id)]);
  return readFile(await download.path());
}
async function snapshot(name){
  if(!out)return;
  await mkdir(out,{recursive:true});
  await page.screenshot({path:join(out,engine+'-'+name+'.png'),fullPage:true});
}
const check=async(ids,expected)=>assert.deepEqual(await Promise.all(ids.map(value)),expected);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const screen=async(width,height=844)=>{
  await page.setViewportSize({width,height});
  const errors=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('main,.meter,.pair,.settings,.transfer,figure,#list button')]
    .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.id,el.className,el.clientWidth,el.scrollWidth]));
  assert.deepEqual(errors,[]);
};
try{
  await open('Single');
  assert.equal(await ui('budget').isVisible(),false);
  await check(['subject','pos','wins','loss','volume','srcA','srcB'],
    ['船锚','380 dpi','34','0','1,881','480 dpi','440 dpi']);
  await snapshot('anchor');
  await click('detail');
  assert.equal(await ui('a').getAttribute('data-origin'),'37,30');
  assert.equal(await ui('b').getAttribute('data-origin'),'37,30');
  const alpha=async(id,x,y)=>ui(id).evaluate((el,[x,y])=>el.getContext('2d').getImageData(x,y,1,1).data[3],[x,y]);
  assert.equal(await alpha('tinyA',42,35),125);
  assert.equal(await alpha('tinyB',42,35),134);
  await ui('api').selectOption('30');
  assert.match(await value('message'),/多孔 1 → 0/);
  await ui('api').selectOption('35');
  await snapshot('zoom');
  await click('method');
  await ui('notes[open]').waitFor();
  await page.keyboard.press('Escape');
  await ui('notes').waitFor({state:'hidden'});
  await click('fewer');
  await check(['subject','pos','wins','loss','volume'],['有轨电车','200 dpi','89','21','713']);
  await click('cost');
  await check(['pos','srcA','srcB'],['213 dpi','240 dpi','220 dpi']);
  assert.match(await value('message'),/闭孔 0 → 1/);
  assert.equal(await alpha('tinyA',15,9),95);
  assert.equal(await alpha('tinyB',15,9),137);
  await click('detail');
  assert.equal(await ui('b').getAttribute('data-origin'),'10,4');
  await click('ink');
  assert.equal(await ui('ink').isChecked(),false);
  await click('ink');
  for(const width of [320,360,390,720,800,878,1024,1366]){
    await screen(width);
    if(width===390)await snapshot('phone');
  }
  for(const api of ['27','30','35']){
    await ui('api').selectOption(api);
    assert.match(await value('message'),/闭孔 0 → 1/);
    await ui('position').press('ArrowLeft');assert.equal(await value('pos'),'212 dpi');
    await ui('position').press('ArrowRight');assert.equal(await value('pos'),'213 dpi');
  }
  await ui('position').press('Home');assert.equal(await value('pos'),'160 dpi');
  await ui('position').press('End');assert.equal(await value('pos'),'240 dpi');
  await click('gain');assert.match(await value('message'),/^改善/);
  await click('safe');
  assert.equal(hash(await save('save')),'2e88215a6fc6032b0c0d25e7f9d366a06322cb39308020ed8cbfdd7d42c8ed06');

  await open('Density');
  for(const [key,good,bad,n,bytes,checksum] of [
    ['safe',210,0,1458,'12,918','aa9ab72e4d631453a36095f9f2f20cb50b0b5bf25b64e9e3d2661d92c1453cfe'],
    ['fewer',330,62,1532,'12,665','0f207a320421b66d78f637b3e40fe3b9221a562687655bd407d66212a8cfa231']
  ]){
    await click(key);
    await ui('budget').fill('8');
    await check(['wins','loss','volume'],[String(good),String(bad),bytes]);
    const pngs=await save('save');
    assert.equal(hash(pngs),checksum);
    const rows=(await save('details')).toString('utf8').trim().split('\r\n').slice(1).map(r=>r.split(','));
    assert.equal(rows.length,n);
    assert.equal(rows.filter(r=>r[5]==='改善').length,good);
    assert.equal(rows.filter(r=>r[5]==='变差').length,bad);
    for(const r of rows)assert.equal(r.length,20);
    for(const width of [320,360,390,720,800,878,1024,1366])await screen(width);
    await snapshot(key);
    const issues=await page.evaluate(()=>{
      const problems=[];
      const budget=document.getElementById('budget');
      for(let k=1;k<=Number(budget.max);k++){
        budget.value=k;budget.dispatchEvent(new Event('input'));
        for(const item of document.querySelectorAll('#list button')){
          item.click();
          if(item.scrollHeight>item.clientHeight+1||item.scrollWidth>item.clientWidth+1)
            problems.push([k,item.textContent]);
        }
      }
      return problems;
    });
    assert.deepEqual(issues,[]);
  }
  assert.deepEqual(issues,[]);
  console.log(engine,browser.version(),'two offline reports, 64 budgets, eight widths, alpha values, two CSVs and three exact Android archives');
}finally{
  await browser.close();
}
