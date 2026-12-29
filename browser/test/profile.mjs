import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';

const html=pathToFileURL(resolve(process.argv[2] || '../artifacts/icon-lab.html')).href;
const folder=resolve(process.argv[3] || '../artifacts/browser');
const engines=process.argv[4]==='both'?[chromium,webkit]:[{chromium,firefox,webkit}[process.argv[4] || 'chromium']];
await mkdir(folder,{recursive:true});

// Independent reference. Flood complete foreground and background components
// at each distinct threshold, counting holes only if they miss all four edges.
function counts(alpha,minimum) {
  const side=Math.sqrt(alpha.length), seen=new Uint8Array(alpha.length);
  const samples=new Set(alpha), out=[], queue=new Int32Array(alpha.length);
  for (let level=1;level<=255;level++) {
    if (level>1 && !samples.has(level-1)) {
      out.push(out.at(-2),out.at(-1));
      continue;
    }
    seen.fill(0);
    let parts=0,holes=0;
    for (let i=0;i<seen.length;i++) {
      if (seen[i]) continue;
      const ink=alpha[i]>=level;
      let head=0,tail=1,edge=false;
      queue[0]=i;
      seen[i]=1;
      while (head<tail) {
        const k=queue[head++],x=k%side,y=Math.floor(k/side);
        if (x===0 || y===0 || x===side-1 || y===side-1) edge=true;
        for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
          if (!ink && dx && dy) continue;
          if (x+dx<0 || x+dx>=side || y+dy<0 || y+dy>=side) continue;
          const j=k+dx+dy*side;
          if (seen[j] || (alpha[j]>=level)!==ink) continue;
          seen[j]=1;
          queue[tail++]=j;
        }
      }
      if (tail<minimum) continue;
      if (ink) parts++;
      else if (!edge) holes++;
    }
    out.push(parts,holes);
  }
  return out;
}

function verify(state,side) {
  assert.deepEqual(Object.keys(state).sort(),['alpha','label','level','series']);
  assert.equal(state.alpha.length,3);
  assert.equal(state.series.length,3);
  for (const [i,data] of state.alpha.entries()) {
    const alpha=Buffer.from(data,'base64');
    assert.equal(alpha.length,i?side*side:65536);
    assert.deepEqual(state.series[i],counts(alpha,i?1:Math.ceil(65536/(4*side*side))));
  }
}

async function exercise(engine) {
  const tag=engine.name(), browser=await engine.launch(engine===chromium && process.env.CHROME_CHANNEL?
    {channel:process.env.CHROME_CHANNEL}:{});
  const context=await browser.newContext({viewport:{width:1366,height:826}});
  const errors=[],contacts=[];
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  await context.route(/^https?:/,r=>{contacts.push(r.request().url());return r.abort();});
  const page=await context.newPage(), q=s=>page.locator(s), click=s=>q(s).click();
  const file=name=>join(folder,tag+'-contour-'+name);
  const value=()=>q('#profile-level').inputValue();
  const snapshot=async name=>page.screenshot({path:file(name+'.png')});
  async function download(id,name) {
    const [item]=await Promise.all([page.waitForEvent('download'),click('#profile-'+id)]);
    await item.saveAs(file(name));
    return readFile(file(name),'utf8');
  }
  async function exported(side,name) {
    const report=await download('share',name+'.html');
    assert.doesNotMatch(report,/example_secret|boat_ticket|车票|circleicons\.workspace|data:image|reviewGlyph/);
    const state=JSON.parse(report.match(/const data=(.+);\ndata\.alpha=/)[1]);
    verify(state,side);
    return state;
  }
  async function layout(target) {
    assert.deepEqual(await target.evaluate(()=>[document.documentElement,...document.querySelectorAll(
      '#profile,.contour,.contour-pick,.contour-stage,.contour-stage figure,.contour-controls,.contour-end'
    )].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.id || n.className || n.localName)),[]);
  }
  const image=target=>target.locator('.contour-stage canvas').evaluateAll(list=>list.map(el=>{
    const data=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
    return data.filter((_,i)=>i%4===3).reduce((n,v)=>n+v/255,0);
  }));
  try {
    await page.goto(html);
    await q('#bundle:enabled').waitFor();
    await click('#views [data-key=many]');
    await q('#batch[aria-busy=false]').waitFor();
    await click('#items [data-key=ticket]');
    await click('#project-start');
    await q('#project-save:enabled').waitFor();
    await q('#project-key').fill('example_secret');
    const project=()=>page.evaluate(()=>['project-key','project-size','project-label','project-status'].map(id=>{
      const el=document.getElementById(id);
      return el.value ?? el.innerText;
    }));
    const original=await project();
    await q('#project-profile').focus();
    await page.keyboard.press('Enter');
    await q('#profile[open]').waitFor();
    assert.equal(await value(),'128');
    await layout(page);
    await snapshot('ticket');
    for (const side of [24,36,48,72,96]) {
      await q('#profile-size').selectOption(String(side));
      const ticket=await exported(side,'ticket-'+side);
      assert.equal(ticket.level,128);
      assert.deepEqual(ticket.series[0].slice(254,256),[8,0]);
    }
    await click('#profile-sample');
    await snapshot('diamond');
    assert.equal(await value(),'128');
    const at128=await image(page);
    await click('#profile-prev');
    assert.equal(await value(),'115');
    const at115=await image(page);
    assert.equal(at115[1],at115[2]);
    await click('#profile-next');
    assert.equal(await value(),'116');
    assert.deepEqual(await image(page),at128);
    assert.equal(at115[2]-at128[2],14);
    const state=await exported(24,'diamond');
    assert.equal(state.level,116);
    const csv=await download('csv','diamond.csv');
    assert.ok(csv.startsWith('\ufeff不透明度阈值,原稿'));
    const rows=csv.trim().split('\r\n');
    assert.equal(rows.length,256);
    for (let n=1;n<=255;n++) {
      const pair=n<116?[1,14]:[2,1];
      assert.deepEqual(rows[n].split(',').map(Number),[n,2,1,1,14,...pair]);
      assert.deepEqual(state.series[2].slice(2*n-2,2*n),pair);
    }
    const copy=await context.newPage();
    await copy.goto(pathToFileURL(file('diamond.html')).href);
    assert.equal(await copy.locator('#profile-level').inputValue(),'116');
    assert.deepEqual(await image(copy),at128);
    await copy.locator('#profile-level').press('ArrowLeft');
    assert.deepEqual(await image(copy),at115);
    await copy.locator('#profile-reset').click();
    assert.deepEqual(await image(copy),at128);
    await copy.screenshot({path:file('shared.png')});
    for (const [width,height] of [[320,512],[390,844],[760,470],[820,980]]) {
      await copy.setViewportSize({width,height});
      await page.setViewportSize({width,height});
      await layout(page);
      await layout(copy);
      if (width===390) await snapshot('phone');
    }
    await copy.close();
    await page.setViewportSize({width:1366,height:826});
    const range=q('#profile-level');
    await range.press('Home');
    assert.equal(await value(),'1');
    await range.press('End');
    assert.equal(await value(),'255');
    await click('#profile-reset');
    assert.equal(await value(),'128');
    const box=await range.boundingBox(), middle=box.y+box.height/2;
    await page.mouse.move(box.x+box.width/2,middle);
    await page.mouse.down();
    await page.mouse.move(box.x+12,middle,{steps:8});
    await page.mouse.up();
    assert.ok(Number(await value())<5);
    await click('#profile-sample');
    assert.equal(await q('#profile-size').inputValue(),'96');
    await page.keyboard.press('Escape');
    await q('#profile[open]').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>document.activeElement.id),'project-profile');
    assert.deepEqual(await project(),original);
    await click('#project-close');
    page.once('dialog',d=>d.accept());
    await click('#workspace-ticket');
    await page.waitForFunction(()=>document.querySelector('#batch-message').textContent.includes('改了 1 格'));
    await click('#project-start');
    await q('#project-save:enabled').waitFor();
    await click('#project-profile');
    await q('#profile-size').selectOption('24');
    const manual=await exported(24,'manual');
    assert.equal(manual.label,'手工调整');
    assert.deepEqual(errors,[]);
    assert.deepEqual(contacts,[]);
    console.log('PASS',tag,'7 offline profiles, 5355 threshold pairs, CSV, shared HTML, keyboard, pointer, 5 sizes');
  } finally {
    await browser.close();
  }
}

for (const engine of engines) await exercise(engine);
