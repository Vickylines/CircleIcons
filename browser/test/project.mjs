import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { unzip } from './zip.mjs';
import { checkInspector, checkTouch } from './inspector.mjs';
import { inspect, names, pathFor, report, sheet, steps, widths } from './project-proof.mjs';

const input=resolve(process.argv[2] || '../artifacts/icon-lab.html');
const out=resolve(process.argv[3] || '../artifacts/browser');
const engines=process.argv[4]==='both'?[chromium,webkit]:[process.argv[4]==='webkit'?webkit:chromium];
await mkdir(out,{recursive:true});

for (const engine of engines) {
  const name=engine.name();
  const browser=await engine.launch(engine===chromium && process.env.CHROME_CHANNEL
    ? {channel:process.env.CHROME_CHANNEL} : {});
  const desktop={width:1440,height:980};
  const context=await browser.newContext({viewport:desktop,acceptDownloads:true,locale:'zh-CN'});
  const page=await context.newPage();
  page.setDefaultTimeout(30000);
  page.setDefaultNavigationTimeout(60000);
  const errors=[],downloads=[];
  page.on('download',d=>downloads.push(d.suggestedFilename()));
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{ if(m.type()==='error') errors.push(m.text().slice(0,160)); });
  await page.route(/^https?:/,r=>{errors.push(r.request().url());return r.abort();});
  const q=s=>page.locator(s);
  const click=id=>q('#'+id).click();
  const ready=()=>q('#batch[aria-busy=false]').waitFor();
  const open=async()=>{
    await click('project-start');
    await q('#project-save:enabled').waitFor();
  };
  const close=async()=>{
    await click('project-close');
    await q('#project').waitFor({state:'hidden'});
  };
  const save=async(tag,button='project-save')=>{
    const [d]=await Promise.all([page.waitForEvent('download'),click(button)]);
    if (button==='project-save') assert.equal(d.suggestedFilename(),'circleicons-project.zip');
    const file=join(out,name+'-'+tag+'.zip');
    await d.saveAs(file);
    return unzip(await readFile(file));
  };
  const selected=q('#project-key');
  const list=q('#project-items button');
  const strip=q('#project-steps button');
  async function viewport(width,height,tag) {
    await page.setViewportSize({width,height});
    const state=await page.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(requestAnimationFrame);
      const sizes=[...document.querySelectorAll('#project-steps canvas')].map(c=>c.getBoundingClientRect().width);
      const areas=[document.documentElement,...document.querySelectorAll(
        'header,#exports,#project,.project-home,.project-work,#project-steps,.project-detail,.project-end')];
      const overflow=areas.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.id||e.className||e.tagName);
      const button=document.querySelector('#project-save').getBoundingClientRect();
      return {sizes,overflow,visible:button.bottom<=innerHeight+1 && button.top>=0};
    });
    assert.deepEqual(state,{sizes:widths,overflow:[],visible:true},width+' '+JSON.stringify(state));
    if (tag) await page.screenshot({path:join(out,name+'-project-'+tag+'.png')});
  }

  try {
    await page.goto(pathToFileURL(input).href);
    await q('#bundle:enabled').waitFor();
    await q('#views [data-key=many]').click();
    await ready();
    await open();
    assert.equal(await list.count(),6);
    assert.equal(await selected.inputValue(),'ticket');
    await viewport(1440,980,'desktop');
    await strip.first().press('End');
    assert.equal(await q('#project-size').textContent(),'96 px  xxxhdpi');
    await strip.last().press('ArrowRight');
    assert.equal(await q('#project-before').getAttribute('width'),'24');
    await list.nth(4).press('Home');
    assert.equal(await selected.inputValue(),'paper');
    await list.first().press('End');
    assert.equal(await selected.inputValue(),'film');
    await list.last().press('ArrowUp');
    assert.equal(await selected.inputValue(),'ticket');
    for (const invalid of ['', '9cloud', 'Foo', '雨后', 'a/b', 'x"<>']) {
      await selected.fill(invalid);
      assert.equal(await selected.getAttribute('aria-invalid'),'true');
    }
    await selected.fill('orbit');
    await page.emulateMedia({colorScheme:'dark'});
    await click('project-light');
    await viewport(320,640,'duplicate');
    await click('project-save');
    assert.equal(await q('#project-choice').inputValue(),'4');
    assert.ok(await selected.evaluate(e=>e===document.activeElement));
    assert.equal(downloads.length,0);
    const lengthy='a'.repeat(32);
    await selected.fill(lengthy);
    assert.equal(await selected.getAttribute('aria-invalid'),'false');
    for (const [w,h] of [[1230,700],[820,920],[751,980],[745,880],[568,320],[406,850],[390,844],[360,660],[320,568]]) {
      await viewport(w,h,w===390?'phone':null);
    }
    await q('#project-choice').selectOption('1');
    assert.equal(await selected.inputValue(),'orbit');
    await q('#project-choice').selectOption('4');
    assert.equal(await selected.inputValue(),lengthy);
    await selected.fill('ticket');
    await click('project-light');
    await page.emulateMedia({colorScheme:'light'});
    await page.setViewportSize(desktop);
    const original=await save('project-before');
    const before=await inspect(page,original,'none');
    console.log('PASS '+name+' keyboard, editable names, collision focus, ten widths and 30 raw PNGs');

    await close();
    await click('fix-all');
    await open();
    const legacy=await save('project-24');
    const mdpi=await inspect(page,legacy,'mdpi');
    const target=await q('#project-items button').evaluateAll(items=>items.findIndex(b=>b.innerText.includes('档可修正')));
    assert.ok(target>=0);
    await list.nth(target).click();
    const pos=await q('#project-steps button').evaluateAll(items=>items.findIndex(b=>b.getAttribute('aria-pressed')==='true'));
    assert.ok(pos>0);
    await click('project-use');
    const one=await save('project-one');
    assert.deepEqual([...one.keys()].filter(p=>p.endsWith('.png') && !one.get(p).equals(legacy.get(p))),
      [pathFor(names[target],pos)]);
    await click('project-repair');
    await click('project-repair');
    assert.deepEqual(await save('project-undo'),one);
    await click('project-repair');
    const all=await save('project');
    const complete=await inspect(page,all,'all');
    const total=(samples,k)=>samples.reduce((sum,x)=>sum+x[k],0);
    assert.ok(total(complete,'changed')>total(mdpi,'changed'));
    assert.ok(total(complete,'errors')+total(complete,'thin')<total(mdpi,'errors')+total(mdpi,'thin'));
    const evidence={name,version:browser.version(),before,mdpi,complete};
    await writeFile(join(out,name+'-project.json'),JSON.stringify(evidence,null,2)+'\n');
    console.log('PASS '+name+' 90 PNGs, corrections by density, undo and recheck',
      [before,mdpi,complete].map(v=>[total(v,'errors'),total(v,'thin')]));
    await sheet(context,all,out,errors,name);
    await checkInspector(page,original,all,out,name);
    await close();
    const separate=await save('project-separate','bundle-all');
    for (const [index,key] of names.entries()) {
      const prefix='icon-0'+(index+1)+'/';
      for (const [i,label] of steps.entries()) {
        const path=prefix+'res/drawable-'+label+'/ic_ci_notification.png';
        assert.ok(separate.get(path).equals(all.get(pathFor(key,i))),key+' '+label);
      }
    }
    console.log('PASS '+name+' extracted links, regular and compact sheets, 30 matching split PNGs');

    await q('#items [data-key=ticket]').click();
    await click('reset-item');
    const reset=await save('project-reset','one-pack');
    for (const [i,d] of steps.entries()) {
      assert.ok(reset.get('res/drawable-'+d+'/ic_ci_notification.png').equals(original.get(pathFor('ticket',i))));
    }
    await click('retouch');
    await q('#cells').press('Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await click('use-pixels');
    const hand=await save('project-drawn','one-pack');
    await open();
    await strip.first().click();
    assert.equal(await q('#project-label').innerText(),'手工调整');
    assert.ok(await q('#project-use').isHidden());
    await click('project-zoom');
    assert.ok(await q('#pixel-apply').isHidden());
    assert.match(await q('#pixel-new').innerText(),/手调/);
    const active=await page.evaluate(async()=>{
      const byId=id=>document.getElementById(id);
      const closed=new Promise(done=>byId('pixel-inspector').addEventListener('close',done,{once:true}));
      byId('pixel-close').click();
      byId('project-key').focus();
      await closed;
      return document.activeElement.id;
    });
    assert.equal(active,'project-key','closing the inspector must not interrupt a new rename');
    if (await q('#project-repair').isEnabled()) await click('project-repair');
    await selected.fill('night_service');
    await page.keyboard.press('Escape');
    await q('#project').waitFor({state:'hidden'});
    await open();
    assert.equal(await selected.inputValue(),'night_service');
    const handProject=await save('project-drawn-many');
    const drawing=hand.get('res/drawable-mdpi/ic_ci_notification.png');
    assert.ok(drawing.equals(handProject.get(pathFor('night_service',0))));
    assert.equal(report(handProject).find(r=>r[0]==='night_service' && r[4]==='24')[5],'逐格编辑');
    await close();
    assert.ok(await q('#reset-item').isEnabled());
    await click('reset-item');
    await open();
    assert.equal(await selected.inputValue(),'ticket');
    await close();
    console.log('PASS '+name+' reset, manual pixels, preserve on bulk apply, rename, escape and reopen');

    const images=await q('#samples img').evaluateAll(rows=>rows.map(img=>img.src.split(',')[1]));
    const inputs=['星空.png','Blue Sky.png','Blue-Sky.png','５Ｒ.png',lengthy+'.png',lengthy+'thing.png',
      ...Array.from({length:18},(_,i)=>'part-'+i+'.png')];
    const upload=inputs.map((title,i)=>({name:title,mimeType:'image/png',buffer:Buffer.from(images[i%6],'base64')}));
    page.once('dialog',dialog=>dialog.accept());
    await q('#file').setInputFiles(upload);
    await ready();
    assert.equal(await q('#items button').count(),24);
    const cancelled=downloads.length;
    await page.evaluate(()=>{
      document.querySelector('#project-start').click();
      document.querySelector('#project-close').click();
    });
    await q('#project').waitFor({state:'hidden'});
    await open();
    assert.equal(await list.count(),24);
    const aliases=['icon_01','blue_sky','blue_sky_2','icon_5r',lengthy,'a'.repeat(30)+'_2'];
    for (const [i,alias] of aliases.entries()) {
      await list.nth(i).click();
      assert.equal(await selected.inputValue(),alias);
    }
    await list.nth(1).click();
    await selected.fill('ocean');
    await page.evaluate(()=>{
      document.querySelector('#project-save').click();
      document.querySelector('#project-close').click();
    });
    await q('#project').waitFor({state:'hidden'});
    await open();
    assert.equal(downloads.length,cancelled);
    await list.nth(1).click();
    assert.equal(await selected.inputValue(),'ocean');
    await list.last().click();
    await viewport(1440,800,'full-list');
    const full=await save('project-full');
    const entries=report(full);
    assert.equal(full.size,363);
    assert.equal(entries.length,120);
    assert.equal(new Set(entries.map(row=>row[0])).size,24);
    for (const path of ['README.txt','index.html','report.csv']) {
      const body=full.get(path).toString('utf8');
      assert.ok(body.includes('ocean'));
      for (const title of inputs) assert.ok(!body.includes(title),title);
    }
    await sheet(context,full,out,errors,name+'-full');
    await close();
    await click('remove-item');
    await open();
    assert.equal(await list.count(),23);
    assert.equal(await selected.inputValue(),'ocean');
    await close();
    console.log('PASS '+name+' 24 sources, collision suffixes, cancellation, 363 ZIP entries, remove and reopen');
    await checkTouch(browser,pathToFileURL(input).href,out,name,errors);
    assert.deepEqual(errors,[]);
  } catch (error) {
    console.error(name,errors);
    await page.screenshot({path:join(out,name+'-project-failure.png')});
    throw error;
  } finally {
    await browser.close();
  }
}
