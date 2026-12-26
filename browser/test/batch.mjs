import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const input=resolve(process.argv[2] || '../artifacts/icon-lab.html');
const out=resolve(process.argv[3] || '../artifacts/browser');
const engines=process.argv[4]==='both'?[chromium,webkit]:[process.argv[4]==='webkit'?webkit:chromium];
await mkdir(out,{recursive:true});

// Walk every local entry independently. ResourcePack uses STORE with no data descriptors.
function unzip(zip) {
  const result=new Map();
  let head=0;
  while (zip.readUInt32LE(head)===0x04034b50) {
    assert.equal(zip.readUInt16LE(head+8),0);
    const nameLength=zip.readUInt16LE(head+26), extra=zip.readUInt16LE(head+28);
    const start=head+30+nameLength+extra;
    const name=zip.toString('utf8',head+30,head+30+nameLength);
    assert.ok(!result.has(name) && !name.includes('..') && !name.startsWith('/'));
    const finish=start+zip.readUInt32LE(head+18);
    result.set(name,zip.subarray(start,finish));
    head=finish;
  }
  assert.equal(zip.readUInt32LE(head),0x02014b50);
  assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length-12),result.size);
  return result;
}
const notification='res/drawable-mdpi/ic_ci_notification.png';
for (const engine of engines) {
  const name=engine.name(), browser=await engine.launch(engine===chromium && process.env.CHROME_CHANNEL
    ? {channel:process.env.CHROME_CHANNEL} : {});
  const page=await browser.newPage({viewport:{width:1440,height:956},acceptDownloads:true,locale:'zh-CN'});
  page.setDefaultTimeout(20000);
  const seen=[];
  page.on('pageerror',error=>seen.push(error.message));
  page.on('console',m=>{ if(m.type()==='error') seen.push(m.text().slice(0,150)); });
  await page.route(/^https?:/,r=>{seen.push(r.request().url());return r.abort();});
  const q=s=>page.locator(s);
  const action=async s=>q(s).click();
  const ready=async()=>q('#batch[aria-busy=false]').waitFor();
  const picker=async(key)=>action('#items [data-key="'+key+'"]');
  const save=async(s,tag)=>{
    const [download]=await Promise.all([page.waitForEvent('download'),action(s)]);
    const path=join(out,name+'-'+tag);
    await download.saveAs(path);
    return readFile(path);
  };
  const read=async(selector)=>q(selector).evaluate(canvas=>Array.from(
    canvas.getContext('2d').getImageData(0,0,24,24).data).filter((_,i)=>i%4===3));
  const verify=async(bytes,expected)=>{
    const alpha=await page.evaluate(async b64=>{
      const image=new Image();
      image.src='data:image/png;base64,'+b64;
      await image.decode();
      if(image.naturalWidth!==24 || image.naturalHeight!==24) throw new Error('mdpi dimensions');
      const c=document.createElement('canvas');
      c.width=c.height=24;
      const ctx=c.getContext('2d');
      ctx.drawImage(image,0,0);
      return Array.from(ctx.getImageData(0,0,24,24).data).filter((_,i)=>i%4===3);
    },bytes.toString('base64'));
    assert.deepEqual(alpha,expected);
  };
  async function layout(width,tag,short=false) {
    await page.setViewportSize({width,height:width<700?830:975});
    const sizing=await page.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const controls=[...document.querySelectorAll('button,a,[role=button]')].filter(e=>e.offsetWidth>0);
      const area=document.querySelector('#items').getBoundingClientRect();
      const active=document.querySelector('#items [aria-pressed=true]').getBoundingClientRect();
      const onScreen=active.left>=area.left-1 && active.right<=area.right+1
        && active.top>=area.top-1 && active.bottom<=area.bottom+1;
      return {onScreen,overflow:document.documentElement.scrollWidth>innerWidth+1,
        clipped:controls.filter(e=>e.scrollWidth>e.offsetWidth+1 && e.closest('#items')===null).map(e=>e.innerText)};
    });
    await page.screenshot({path:join(out,name+'-'+tag+'-'+width+'.png'),animations:'disabled',fullPage:!short});
    assert.deepEqual(sizing,{onScreen:true,overflow:false,clipped:[]},width+' '+JSON.stringify(sizing));
  }
  try {
    await page.goto(pathToFileURL(input).href);
    await q('#bundle:enabled').waitFor();
    await action('#views [data-key=many]');
    await ready();
    assert.equal(await q('#items button').count(),6);
    assert.equal(await q('#asset-name').innerText(),'车票');
    for (const width of [1440,1180,1024,842,821,800,620,414,360,320]) await layout(width,'ticket');
    await page.setViewportSize({width:1440,height:970});
    const start=await read('#base-mini'), preview=await read('#tuned-mini');
    const original=unzip(await save('#one-pack','ticket-original.zip'));
    assert.equal(original.size,16);
    await verify(original.get(notification),start);
    if(await q('#apply-glyph').isEnabled()) {
      assert.notDeepEqual(preview,start);
      await action('#apply-glyph');
      const tuned=unzip(await save('#one-pack','ticket-adjusted.zip'));
      await verify(tuned.get(notification),preview);
      assert.deepEqual(Array.from(tuned.keys()).filter(k=>!tuned.get(k).equals(original.get(k))),[notification]);
      await action('#apply-glyph');
    }
    await q('#proportion').press('End');
    assert.equal(await q('#amount').innerText(),'110%');
    assert.notEqual(await q('#cropped').innerText(),'0%');
    await layout(1280,'clipped');
    await action('#fit-mark');
    assert.equal(await q('#exposed').innerText(),'0%');
    assert.equal(await q('#cropped').innerText(),'0%');
    await action('#check-masks [data-key=launcher]');
    await action('#reset-item');
    assert.equal(await q('#amount').innerText(),'100%');
    assert.equal(await q('#check-masks [data-key=round]').getAttribute('aria-pressed'),'true');
    console.log('PASS '+name+' actual 24 px ZIP, density isolation, crop overlay, safe fit and 10 widths');
    const baseCsv=await save('#table','raw.csv');
    await action('#attention');
    assert.ok(await q('#items button').count()<6);
    await action('#attention');
    await action('#fix-all');
    assert.equal(await q('#fix-all').innerText(),'撤销整组');
    const readings=await save('#table','proof.csv');
    const pack=unzip(await save('#bundle-all','proofs.zip'));
    assert.equal(pack.size,97);
    assert.ok(pack.get('report.csv').equals(readings));
    assert.notDeepEqual(readings,baseCsv);
    const labels=['paper','orbit','cloud','flower','ticket','film'];
    for (let i=0;i<labels.length;i++) {
      await picker(labels[i]);
      const prefix='icon-0'+(i+1)+'/';
      assert.equal(Array.from(pack.keys()).filter(k=>k.startsWith(prefix)).length,16);
      await verify(pack.get(prefix+notification),await read('#tuned-mini'));
      assert.equal(await q('#exposed').innerText(),'0%');
      assert.equal(await q('#cropped').innerText(),'0%');
    }
    await page.emulateMedia({colorScheme:'dark'});
    await layout(1180,'fixed');
    await page.emulateMedia({colorScheme:'light'});
    await action('#fix-all');
    assert.ok((await save('#table','undo.csv')).equals(baseCsv));
    await picker('ticket');
    const selected=await q('#items [aria-pressed=true]');
    await selected.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await q('#asset-name').innerText(),'胶片');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await q('#asset-name').innerText(),'车票');
    console.log('PASS '+name+' all six previews match PNG, 97 entries, filters, keyboard, group undo and CSV');

    await action('#retouch');
    await layout(1366,'editor',true);
    await layout(320,'editor',true);
    await page.setViewportSize({width:1440,height:975});
    await q('#cells').focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await q('#use-pixels:enabled').waitFor();
    await page.keyboard.press('Control+z');
    assert.ok(await q('#use-pixels').isDisabled());
    await page.keyboard.press('Control+Shift+z');
    assert.ok(await q('#use-pixels').isEnabled());
    await page.keyboard.press('Escape');
    await q('#editor').waitFor({state:'hidden'});
    assert.deepEqual(await read('#tuned-mini'),preview);
    await action('#retouch');
    const bounds=await q('#cells').boundingBox();
    const point=(x,y)=>[bounds.x+(x+.5)*bounds.width/24,bounds.y+(y+.5)*bounds.height/24];
    await page.mouse.move(...point(1,1));
    await page.mouse.down();
    await page.mouse.move(...point(12,1),{steps:2});
    await page.mouse.up();
    await q('#use-pixels:enabled').waitFor();
    await action('#pixel-undo');
    assert.ok(await q('#use-pixels').isDisabled());
    await action('#pixel-redo');
    await action('#use-pixels');
    await q('#editor').waitFor({state:'hidden'});
    const edited=await read('#tuned-mini');
    const expected=start.slice();
    expected.fill(255,25,37);
    assert.deepEqual(edited,expected);
    await action('#fix-all');
    const manual=unzip(await save('#one-pack','manual.zip'));
    await verify(manual.get(notification),edited);
    await action('#fix-all');
    await action('#reset-item');
    assert.ok((await save('#table','reverted.csv')).equals(baseCsv));
    console.log('PASS '+name+' manual stroke, grouped undo, keyboard redo, escape, selective automatic changes');
    const images=await page.evaluate(()=>Array.from(document.querySelectorAll('#samples img')).map(img=>img.src));
    const upload=(i,name)=>({name,mimeType:'image/png',buffer:Buffer.from(images[i].split(',')[1],'base64')});
    const broken={name:'empty.png',mimeType:'image/png',buffer:Buffer.from('broken')};
    await q('#file').setInputFiles([upload(2,'=1+1.png'),broken,upload(3,'测,试.png')]);
    await ready();
    assert.equal(await q('#items button').count(),2);
    assert.match(await q('#batch-message').innerText(),/empty.png/);
    const local=unzip(await save('#bundle-all','local.zip'));
    assert.equal(local.size,33);
    const text=local.get('report.csv').toString('utf8');
    assert.ok(text.startsWith('\uFEFF'));
    assert.ok(text.includes("'=1+1.png") && text.includes('"测,试.png"'));
    assert.ok(Array.from(local.keys()).every(p=>!p.includes('测') && !p.includes('1+1')));
    await action('#remove-item');await action('#remove-item');
    await q('#batch-zero').waitFor();
    assert.ok(await q('#bundle-all').isDisabled());
    await q('#file').setInputFiles([broken]);
    await ready();
    await q('#batch-zero').waitFor();
    assert.match(await q('#batch-message').innerText(),/empty.png/);
    await action('#views [data-key=one]');
    await q('#file').setInputFiles([upload(0,'first.png'),upload(1,'second.png')]);
    await ready();
    assert.equal(await q('#items button').count(),2);
    await page.evaluate(url=>{
      const bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
      const event=new Event('paste');
      Object.defineProperty(event,'clipboardData',{value:{files:[new File([bytes],'third.png',{type:'image/png'})]}});
      document.dispatchEvent(event);
    },images[2]);
    await ready();
    assert.equal(await q('#items button').count(),3);
    assert.equal(await q('#asset-name').innerText(),'third.png');
    await layout(390,'custom');
    assert.deepEqual(seen,[]);
    console.log('PASS '+name+' pasted and mixed files, protected CSV, numbered paths, removal, zero network requests');
    await action('#views [data-key=one]');
    await q('#file').setInputFiles([upload(4,'票根.png')]);
    await q('#name').filter({hasText:'票根.png'}).waitFor();
    await action('#stack');
    await q('#ratio').press('Home');
    await action('#masks [data-key=launcher]');
    await action('#check-this');
    assert.equal(await q('#asset-name').innerText(),'票根.png');
    assert.equal(await q('#amount').innerText(),'60%');
    assert.equal(await q('#check-masks [data-key=launcher]').getAttribute('aria-pressed'),'true');
    await action('#views [data-key=one]');
    await action('#check-this');
    assert.equal(await q('#items button').count(),4);
    await page.evaluate(url=>{
      const bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
      const event=new Event('drop',{cancelable:true});
      Object.defineProperty(event,'dataTransfer',{value:{types:['Files'],files:[
        new File([bytes],'图标'.repeat(60)+'.png',{type:'image/png'})]}});
      document.dispatchEvent(event);
    },images[4]);
    await ready();
    await layout(320,'long-name');
    assert.equal(await q('#items button').count(),5);
    console.log('PASS '+name+' single to batch, mask and scale, repeated checks, drag and long name');

    const many=Array.from({length:24},(_,i)=>upload(i%6,'row-'+(i+1)+'.png'));
    await q('#file').setInputFiles(many);
    await ready();
    assert.equal(await q('#items button').count(),24);
    assert.match(await q('#batch-message').innerText(),/另有 5 张/);
    assert.ok(await q('#collect').isDisabled());
    await q('#items button').last().click();
    await layout(320,'last');
    await layout(1440,'last');
    const snapshot=await save('#table','all-24.csv');
    const cancelled=[];
    page.on('download',download=>cancelled.push(download.suggestedFilename()));
    await action('#bundle-all');
    await q('#batch[aria-busy=true]').waitFor();
    await action('#bundle-all');
    await ready();
    assert.match(await q('#batch-message').innerText(),/已取消导出/);
    assert.deepEqual(cancelled,[]);
    await action('#remove-item');
    assert.ok(await q('#collect').isEnabled());
    await q('#file').setInputFiles([many[18]]);
    await ready();
    assert.ok((await save('#table','reimported.csv')).equals(snapshot));
    const full=unzip(await save('#bundle-all','all-24.zip'));
    assert.equal(full.size,385);
    assert.ok(full.get('report.csv').equals(snapshot));
    assert.deepEqual(seen,[]);
    console.log('PASS '+name+' 24 items, cancel export, edit list, 385 entries and no external requests');
  } catch(error) {
    console.error(name,seen, (await q('#batch').innerText()).slice(0,450));
    await page.screenshot({path:join(out,name+'-failed.png'),fullPage:true});
    throw error;
  } finally {await browser.close();}
}
