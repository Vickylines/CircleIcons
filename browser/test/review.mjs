import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { unzip } from './zip.mjs';
import { names, pathFor, report, widths } from './project-proof.mjs';

const input=resolve(process.argv[2] || '../artifacts/icon-lab.html');
const out=resolve(process.argv[3] || '../artifacts/browser');
const engines=process.argv[4]==='both'?[chromium,webkit]:[process.argv[4]==='webkit'?webkit:chromium];
await mkdir(out,{recursive:true});

const digest=bytes=>createHash('sha256').update(Buffer.from(bytes)).digest('hex');
const click=(page,id)=>page.locator('#'+id).click();

async function download(page,selector,path) {
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
  await file.saveAs(path);
  return readFile(path);
}

// Recover both alternatives from PNGs in real Android exports independently
// of their in-app labels. Scripted choices test routing, never preferences.
async function alternatives(page,raw,repaired) {
  const candidates=[];
  for (const name of names) for (const [i,size] of widths.entries()) {
    const key=pathFor(name,i);
    const a=raw.get(key), b=repaired.get(key);
    if (!a.equals(b)) candidates.push({name,size,key,data:[a,b].map(image=>image.toString('base64'))});
  }
  assert.ok(candidates.length>1);
  const images=await page.evaluate(async candidates=>{
    const result=[];
    for (const {data,size} of candidates) {
      const pair=[];
      for (const src of data) {
        const image=new Image();
        image.src='data:image/png;base64,'+src;
        await image.decode();
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=size;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(image,0,0);
        pair.push(Array.from(ctx.getImageData(0,0,size,size).data.filter((_,i)=>i%4===3)));
      }
      result.push(pair);
    }
    return result;
  },candidates);
  const unique=new Map();
  for (const [i,rasters] of images.entries()) {
    const [before,after]=rasters.map(digest);
    assert.notEqual(before,after);
    const key=before+after;
    if (!unique.has(key)) unique.set(key,{before,after,targets:[]});
    unique.get(key).targets.push(candidates[i]);
  }
  return [...unique.keys()].sort().map(key=>unique.get(key));
}

async function sizeCheck(page,width,height) {
  await page.setViewportSize({width,height});
  const errors=await page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const scope=document.querySelector('#review[open]') || document.querySelector('main');
    const nodes=[document.documentElement,scope,...scope.querySelectorAll(
      '.review-main,.review-share,.review-head,.ballot,.ballot-options,.swatch,.ballot-nav,button,.counts')];
    return nodes.filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.id || el.className || el.nodeName);
  });
  assert.deepEqual(errors,[],width+' px '+JSON.stringify(errors));
}

async function answer(page,pairs,choose,options={}) {
  const at=selector=>page.locator('.ballot '+selector);
  const next=at('.ballot-next');
  const found=new Set(), votes=[];
  let left=0;
  for (let i=0;i<pairs.length;i++) {
    const shown=await at('canvas').evaluateAll(elements=>elements.map(canvas=>{
      const side=canvas.width;
      const alpha=canvas.getContext('2d').getImageData(0,0,side,side).data.filter((_,i)=>i%4===3);
      return {side,width:canvas.getBoundingClientRect().width,bytes:Array.from(alpha)};
    }));
    const ids=shown.map(s=>digest(s.bytes));
    const k=pairs.findIndex(p=>ids.includes(p.after) && ids.includes(p.before));
    assert.ok(k>=0 && !found.has(k),'pair matches a unique raw/corrected export');
    assert.equal(shown[0].side,pairs[k].targets[0].size);
    assert.ok(shown.every(s=>s.width===s.side),'original CSS sizes');
    found.add(k);
    if (ids[0]===pairs[k].after) left++;
    if (i===0 && options.controls) {
      assert.ok(await next.isDisabled());
      await at('.ballot-light').check();
      await at('.ballot-zoom').check();
      const zoom=await at('canvas').first().evaluate(el=>el.getBoundingClientRect().width/el.width);
      assert.ok(zoom>=1 && Number.isInteger(zoom));
      await at('.ballot-zoom').uncheck();
      await at('.ballot-light').uncheck();
    }
    votes[k]=choose(pairs[k],k);
    const option=votes[k]==='equal' ? 2 : ids.indexOf(votes[k]);
    const choice=at('[data-option="'+option+'"]');
    await choice.focus();
    await page.keyboard.press('Enter');
    assert.equal(await choice.getAttribute('aria-pressed'),'true');
    if (i===1 && options.controls) {
      await at('.ballot-prev').click();
      assert.equal(await at('[aria-pressed=true]').count(),1);
      await next.click();
      assert.equal(await choice.getAttribute('aria-pressed'),'true');
    }
    if (i+1<pairs.length) await next.click();
  }
  assert.ok(Math.abs(2*left-pairs.length)<=1);
  return votes;
}

for (const engine of engines) {
  const kind=engine.name();
  const browser=await engine.launch(engine===chromium && process.env.CHROME_CHANNEL
    ? {channel:process.env.CHROME_CHANNEL} : {});
  const file=suffix=>join(out,kind+'-review-'+suffix);
  const context=await browser.newContext({viewport:{width:1440,height:980},locale:'zh-CN',acceptDownloads:true});
  const faults=[];
  context.on('page',p=>{
    p.on('pageerror',e=>faults.push(e.message));
    p.on('console',m=>{if(m.type()==='error') faults.push(m.text().slice(0,180));});
  });
  await context.route(/^https?:/,route=>{faults.push(route.request().url());return route.abort();});
  context.setDefaultTimeout(16000);
  const page=await context.newPage();
  const press=id=>click(page,id);
  const q=selector=>page.locator(selector);
  const zip=async tag=>unzip(await download(page,'#project-save',file(tag+'.zip')));
  const screenshot=async (tag,p=page)=>p.screenshot({path:file(tag+'.png')});
  const open=async()=>{
    await press('project-start');
    await q('#project-save:enabled').waitFor();
  };
  const review=async()=>{
    await press('project-review');
    await q('#review[open]').waitFor();
  };
  const receipt=async object=>{
    await q('#review-files').setInputFiles({name:'vote.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(object))});
  };
  try {
    await page.goto(pathToFileURL(input).href);
    await q('#bundle:enabled').waitFor();
    await q('#views [data-key=many]').click();
    await q('#batch[aria-busy=false]').waitFor();
    await open();
    const raw=await zip('before');
    await press('project-repair');
    const repaired=await zip('all');
    await press('project-repair');
    const pairs=await alternatives(page,raw,repaired);
    const alternativesOnly=new Set(pairs.flatMap(p=>p.targets.map(t=>t.key)));
    for (const [path,bytes] of raw) {
      if (path.endsWith('.png') && !alternativesOnly.has(path))
        assert.ok(repaired.get(path).equals(bytes),'unchanged PNG after whole set repair '+path);
    }
    await q('#project-key').fill('internal_label');
    await review();
    await q('.ballot canvas').first().waitFor();
    const sheet=file('sheet.html');
    const html=(await download(page,'#review-sheet',sheet)).toString('utf8');
    assert.doesNotMatch(html,/internal_label|ic_ci_|ticket-source|data:image|\.png|手工调整|修正预览|原始缩图/);
    await screenshot('inside');
    assert.equal(await q('#review-count').innerText(),pairs.length+' 组对照');
    for (const [w,h] of [[1440,980],[820,640],[600,800],[390,844],[320,650],[780,390]])
      await sizeCheck(page,w,h);
    await sizeCheck(page,390,844);
    await screenshot('mobile');
    await sizeCheck(page,1440,980);

    const reviewer=await context.newPage();
    await reviewer.goto(pathToFileURL(sheet).href);
    await reviewer.locator('.ballot canvas').first().waitFor();
    await sizeCheck(reviewer,1100,840);
    await screenshot('external',reviewer);
    await reviewer.locator('.ballot-zoom').check();
    await screenshot('zoom',reviewer);
    await reviewer.locator('.ballot-zoom').uncheck();
    await reviewer.emulateMedia({colorScheme:'dark'});
    await sizeCheck(reviewer,320,660);
    await screenshot('dark',reviewer);
    const votes=await answer(reviewer,pairs,(pair,i)=>i===0?'equal':pair.after,{controls:true});
    const document=JSON.parse(await download(reviewer,'.ballot-next',file('one.json')));
    assert.equal(document.answers.length,1);
    assert.deepEqual(document.answers[0].votes,votes);
    await reviewer.close();

    await q('#review-files').setInputFiles([file('one.json'),file('one.json')]);
    await q('#review-results').waitFor();
    assert.match(await q('#review-lead').innerText(),/^1 份记录/);
    await receipt({...document,id:'mismatched'});
    await page.waitForFunction(()=>document.getElementById('review-message').innerText.includes('对应的项目'));
    assert.match(await q('#review-lead').innerText(),/^1 份记录/);
    await q('#review-rows button').first().click();
    await q('#review').waitFor({state:'hidden'});
    assert.match(await q('#project-size').textContent(),/px/);
    const ticket=q('#project-items button').nth(names.indexOf('ticket'));
    await ticket.click();
    await q('#project-key').fill('ticket');
    await review();
    await q('#review-results').waitFor();
    await press('review-again');
    await q('.ballot [data-option="2"]').click();
    await q('.ballot-light').check();
    await q('.ballot-next').click();
    const visible=await q('.ballot canvas').first().evaluate(el=>el.toDataURL());
    await press('review-close');
    await q('#review').waitFor({state:'hidden'});
    await review();
    assert.equal(await q('#review-again').innerText(),'继续盲选');
    await press('review-again');
    assert.equal(await q('.ballot-number').innerText(),'第 2 组');
    assert.ok(await q('.ballot-light').isChecked());
    assert.equal(await q('.ballot canvas').first().evaluate(el=>el.toDataURL()),visible);
    await q('.ballot-prev').click();
    assert.equal(await q('.ballot [data-option="2"]').getAttribute('aria-pressed'),'true');
    await q('.ballot-light').uncheck();
    await answer(page,pairs,p=>p.after);
    await q('.ballot-next').click();
    await q('#review-results').waitFor();
    assert.match(await q('#review-lead').innerText(),/^2 份记录/);
    const chosen=new Set(pairs.slice(1).flatMap(p=>p.targets.map(t=>t.key)));
    assert.equal(await q('#review-rows button.switch-to').count(),chosen.size);
    await screenshot('results');
    await sizeCheck(page,320,690);
    await sizeCheck(page,1440,980);
    const records=JSON.parse(await download(page,'#review-records',file('records.json')));
    assert.equal(records.answers.length,2);
    await receipt(records);
    await page.waitForFunction(()=>document.getElementById('review-message').innerText.includes('按记录编号'));
    assert.match(await q('#review-lead').innerText(),/^2 份记录/);
    await press('review-apply');
    const applied=await zip('chosen');
    for (const [path,bytes] of raw) if (path.endsWith('.png')) {
      assert.ok(applied.get(path).equals(chosen.has(path)?repaired.get(path):bytes),path);
    }
    assert.equal(report(applied).filter(row=>row[5]==='已修正').length,chosen.size);
    assert.equal(await q('#project-repair').innerText(),'撤销盲选');
    await press('project-repair');
    assert.deepEqual(await zip('undo'),raw);
    await press('project-close');
    console.log('PASS',kind,pairs.length,'unique pairs, private sheet, blinded navigation, wrong set, duplicate and two responses,',
      chosen.size,'selected exports and exact undo');

    // A hand edit is an explicit choice and has no automatic alternative.
    const touched=pairs.flatMap(p=>p.targets).find(t=>t.size===24);
    assert.ok(touched);
    await q('#items [data-key='+touched.name+']').click();
    await press('retouch');
    await q('#cells').press('Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await press('use-pixels');
    await open();
    const manual=await zip('manual');
    assert.ok(!manual.get(touched.key).equals(raw.get(touched.key)));
    await review();
    await receipt(records);
    await page.waitForFunction(()=>document.getElementById('review-message').innerText.includes('对应的项目'));
    const kept=pairs.filter(p=>p.targets.some(t=>t!==touched));
    await answer(page,kept,p=>p.after);
    await q('.ballot-next').click();
    await press('review-apply');
    const edited=await zip('mixed');
    for (const [path,bytes] of repaired) if (path.endsWith('.png'))
      assert.ok(edited.get(path).equals(path===touched.key ? manual.get(path) : bytes),path);
    assert.equal(report(edited).filter(row=>row[5]==='逐格编辑').length,1);
    await press('project-close');
    assert.deepEqual(faults,[]);
    console.log('PASS',kind,'manual tile, stale sheet after editing, mixed export, zero web requests');
  } catch (e) {
    console.error(faults);
    await screenshot('error');
    throw e;
  } finally { await browser.close(); }
}
