import assert from 'node:assert/strict';
import { join } from 'node:path';
import { names, widths, pathFor } from './project-proof.mjs';

// Decode the exported PNGs independently. Test the grid and the text readout
// against these files rather than the two preview canvases behind the dialog.
async function compare(page, raw, fixed, side, binary) {
  const png = [raw, fixed].map(file=>file.toString('base64'));
  const result = await page.evaluate(async ({png,side,binary})=>{
    const get = id=>document.getElementById(id);
    const [x,y] = get('pixel-coords').textContent.match(/\d+/g).map(Number);
    const left = Math.min(side-11,Math.max(0,x-5)), top = Math.min(side-11,Math.max(0,y-5));
    const readings = [];
    let checked = 0;
    for (let k=0;k<2;k++) {
      const image = new Image();
      image.src = 'data:image/png;base64,'+png[k];
      await image.decode();
      const file = document.createElement('canvas');
      file.width = file.height = side;
      const input = file.getContext('2d');
      input.drawImage(image,0,0);
      const data = input.getImageData(0,0,side,side).data;
      const alpha = (u,v)=>data[4*(v*side+u)+3];
      const canvas = get(k ? 'pixel-after' : 'pixel-before');
      const grid = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      const unit = canvas.width/11;
      const text = get(k ? 'pixel-new' : 'pixel-old').textContent;
      readings.push([alpha(x,y),Number(text.match(/\d+/)[0])]);
      for (let v=0;v<11;v++) for (let u=0;u<11;u++) {
        const index = 4*((v+.5)*unit*canvas.width+(u+.5)*unit);
        const a = alpha(left+u,top+v);
        const intensity = binary ? Number(a>=128) : a/255;
        for (let c=0;c<3;c++) {
          const base = [28,42,48][c];
          const expected = Math.round(base+(255-base)*intensity);
          if (Math.abs(grid[index+c]-expected)>1) {
            throw new Error([side,binary,k,u,v,grid[index+c],expected].join(' '));
          }
        }
        checked++;
      }
    }
    return {readings,checked,x,y};
  },{png,side,binary});
  for (const [pixel,readout] of result.readings) assert.equal(readout,pixel);
  assert.equal(result.checked,242);
  return result;
}

// Derive the full sequence from the downloaded files, independently of the
// Java locator. Several changes can belong to a single reported region.
async function editSequence(page, raw, fixed, side) {
  const pngs = [raw,fixed].map(data=>data.toString('base64'));
  return page.evaluate(async ({pngs,side})=>{
    const [a,b] = await Promise.all(pngs.map(async png=>{
      const img = new Image();
      img.src = 'data:image/png;base64,'+png;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = side;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img,0,0);
      return ctx.getImageData(0,0,side,side).data;
    }));
    const edits = [];
    for (let i=0;i<side*side;i++) {
      const prev = a[4*i+3], next = b[4*i+3];
      if (prev===next) continue;
      if ((prev>=128)===(next>=128)) throw Error('An unaffected edge was repainted');
      edits.push({point:[i%side,Math.floor(i/side)],prev,next,delta:Math.abs(prev-next)});
    }
    return edits.sort((x,y)=>y.delta-x.delta);
  },{pngs,side});
}

async function geometry(page, width, height) {
  await page.setViewportSize({width,height});
  const info = await page.evaluate(async ()=>{
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    const dialog = document.getElementById('pixel-inspector');
    const targets = [dialog,...dialog.querySelectorAll('.pixel-view,.pixel-actions,.pixel-context,figcaption')];
    const overflow = targets.some(el=>el.scrollWidth>el.clientWidth+1);
    const [a,b] = [...dialog.querySelectorAll('.pixel-pair canvas')].map(x=>x.getBoundingClientRect());
    const button = document.getElementById('pixel-apply').getBoundingClientRect();
    return {overflow,squares:a.right<b.left && Math.abs(a.width-a.height)<1 && Math.abs(a.width-b.width)<1,
      action:button.bottom<=innerHeight+1 && button.top>=0};
  });
  assert.deepEqual(info,{overflow:false,squares:true,action:true},width+' '+JSON.stringify(info));
}

export async function checkInspector(page, original, fixed, out, engine) {
  const q = selector=>page.locator(selector);
  const click = id=>q('#'+id).click();
  const image = tag=>page.screenshot({path:join(out,engine+'-inspector-'+tag+'.png')});
  const coords = async ()=> (await q('#pixel-coords').innerText()).match(/\d+/g).map(Number);
  const buttons = q('#project-steps button');
  const list = q('#project-items button');
  const inspector = q('#pixel-inspector');
  const close = async ()=>{
    await page.keyboard.press('Escape');
    await inspector.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.id==='project-zoom');
    assert.ok(await q('#project').isVisible());
  };
  let checked = 0, tours = 0, reversed = false;
  await list.nth(names.indexOf('orbit')).click();
  for (const [i,side] of widths.entries()) {
    await buttons.nth(i).click();
    const path = pathFor('orbit',i);
    await click('project-zoom');
    assert.equal(await q('#pixel-title').innerText(),'像素对照   '+side+' px');
    const first = await coords();
    for (const binary of [false,true]) {
      if (binary) await click('pixel-mask');
      const result = await compare(page,original.get(path),fixed.get(path),side,binary);
      checked += result.checked;
      assert.deepEqual([result.x,result.y],first);
    }
    const changes = await editSequence(page,original.get(path),fixed.get(path),side);
    assert.equal(await q('#pixel-edits').isVisible(),changes.length>0);
    if (changes.length) {
      await click('pixel-edits');
      assert.equal(await q('#pixel-edit-label').innerText(),'逐格看改动（'+changes.length+'）');
      for (const change of changes) {
        assert.deepEqual(await coords(),change.point);
        const values = await q('#pixel-old,#pixel-new').evaluateAll(items=>
          items.map(item=>Number(item.textContent.match(/\d+/)[0])));
        assert.deepEqual(values,[change.prev,change.next]);
        if (changes.length>1) await click('pixel-next');
      }
      assert.deepEqual(await coords(),changes[0].point);
      if (changes.length>1) await click('pixel-prev');
      await click('pixel-edits');
      assert.deepEqual(await coords(),first);
      await click('pixel-edits');
      assert.deepEqual(await coords(),changes.at(-1).point);
      await click('pixel-edits');
      assert.ok(await q('#pixel-mask').isChecked());
    }
    if (side===96) {
      await image('desktop');
      for (const [w,h] of [[840,740],[720,800],[390,844],[320,568],[568,320],[844,390]]) {
        await geometry(page,w,h);
        if (w===390 || w===568) await image(w+'x'+h);
        assert.deepEqual(await coords(),first);
      }
      await page.setViewportSize({width:1440,height:980});
    }
    if (await q('#pixel-prev').isVisible()) {
      const n = Number((await q('#pixel-region').innerText()).split('/')[1]);
      const visited = new Set();
      for (let r=0;r<n;r++) {
        visited.add(String(await coords()));
        await click('pixel-next');
      }
      assert.equal(visited.size,n);
      assert.deepEqual(await coords(),first);
      await click('pixel-prev');
      assert.notDeepEqual(await coords(),first);
      await click('pixel-next');
      assert.deepEqual(await coords(),first);
      tours++;
    }
    const box = await q('#pixel-map').boundingBox();
    await page.mouse.move(box.x+1,box.y+1);
    await page.mouse.down();
    await page.mouse.move(box.x+box.width+10,box.y+box.height+10,{steps:3});
    await page.mouse.up();
    assert.deepEqual(await coords(),[side-1,side-1]);
    await q('#pixel-after').click({position:{x:2,y:2}});
    assert.deepEqual(await coords(),[side-11,side-11]);
    await q('#pixel-before').press('ArrowRight');
    await q('#pixel-before').press('ArrowDown');
    assert.deepEqual(await coords(),[side-10,side-10]);
    if (await q('#pixel-next').isVisible()) {
      await click('pixel-next');
      assert.deepEqual(await coords(),first);
    }
    if (!reversed && await q('#pixel-apply').isVisible()) {
      await click('pixel-apply');
      assert.match(await q('#project-use').innerText(),/采用/);
      await click('project-zoom');
      await click('pixel-apply');
      assert.match(await q('#project-use').innerText(),/撤回/);
      reversed = true;
    } else await close();
    assert.equal(await buttons.nth(i).getAttribute('aria-pressed'),'true');
  }
  assert.ok(reversed);
  assert.ok(tours>0);
  await list.nth(names.indexOf('cloud')).click();
  await buttons.first().click();
  await click('project-zoom');
  assert.ok(await q('#pixel-apply').isHidden());
  assert.ok(await q('#pixel-edits').isHidden());
  assert.deepEqual(await coords(),[12,12]);
  await close();
  console.log('PASS '+engine+' pixel inspector, '+checked+' cells against PNGs, '+tours+' region tours');
}

export async function checkTouch(browser,url,out,engine,errors) {
  const page = await browser.newPage({viewport:{width:320,height:568},deviceScaleFactor:2,
    hasTouch:true,isMobile:true,colorScheme:'dark',locale:'zh-CN'});
  const q = id=>page.locator('#'+id);
  const tap = id=>q(id).tap();
  const coords = async ()=> (await q('pixel-coords').innerText()).match(/\d+/g).map(Number);
  page.setDefaultTimeout(30000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',m=>{ if (m.type()==='error') errors.push(m.text().slice(0,160)); });
  await page.route(/^https?:/,route=>{errors.push(route.request().url());return route.abort();});
  try {
    await page.goto(url);
    await q('bundle:enabled').waitFor();
    await q('views [data-key=many]').tap();
    await q('batch[aria-busy=false]').waitFor();
    await tap('project-start');
    await q('project-save:enabled').waitFor();
    await q('project-choice').selectOption('1');
    await q('project-steps button').last().tap();
    await tap('project-zoom');
    await q('pixel-map').waitFor();
    const initial = await coords();
    await geometry(page,320,568);
    await q('pixel-map').tap({position:{x:2,y:2}});
    assert.ok((await coords()).every(v=>v<=4));
    await tap('pixel-after');
    assert.deepEqual(await coords(),[5,5]);
    await q('pixel-before').tap({position:{x:2,y:2}});
    assert.deepEqual(await coords(),[0,0]);
    await tap('pixel-next');
    assert.deepEqual(await coords(),initial);
    if (engine==='chromium') {
      const input = await page.context().newCDPSession(page);
      const {x,y,width,height} = await q('pixel-map').boundingBox();
      const contact = (type,p)=>input.send('Input.dispatchTouchEvent',{type,
        touchPoints:p===null ? [] : [{x:x+width*p,y:y+height*p}]});
      await contact('touchStart',.2);
      for (const v of [.4,.6,.8,1.1]) await contact('touchMove',v);
      await contact('touchEnd',null);
      await input.detach();
      assert.deepEqual(await coords(),[95,95]);
      await tap('pixel-next');
      assert.deepEqual(await coords(),initial);
    }
    await tap('pixel-edits');
    assert.ok(await q('pixel-edits').isChecked());
    await tap('pixel-mask');
    assert.ok(await q('pixel-mask').isChecked());
    await page.screenshot({path:join(out,engine+'-inspector-touch.png')});
    await geometry(page,568,320);
    assert.deepEqual(await coords(),initial);
    assert.ok(await q('pixel-mask').isChecked());
    await tap('pixel-apply');
    await q('pixel-inspector').waitFor({state:'hidden'});
    assert.match(await q('project-use').innerText(),/撤回/);
    await tap('project-zoom');
    assert.ok(!await q('pixel-mask').isChecked());
    assert.ok(!await q('pixel-edits').isChecked());
    await tap('pixel-close');
    assert.match(await q('project-use').innerText(),/撤回/);
    console.log('PASS '+engine+' touch selection, both grids, rotation and apply');
  } catch (error) {
    await page.screenshot({path:join(out,engine+'-touch-failure.png')});
    throw error;
  } finally {
    await page.close();
  }
}
