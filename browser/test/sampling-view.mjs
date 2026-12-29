import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium,firefox,webkit} from 'playwright';
const [path,engine='chromium',screens]=process.argv.slice(2);
const browser=await {chromium,firefox,webkit}[engine].launch(
  engine==='chromium'&&process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{});
const page=await browser.newPage({viewport:{width:1366,height:930},locale:'zh-CN'});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.route(/^https?:/,r=>{errors.push(r.request().url());return r.abort();});
page.setDefaultTimeout(60000);
const q=s=>page.locator(s);
const click=s=>q(s).click();
const shot=async name=>{
  if(screens)await page.screenshot({path:join(screens,engine+'-'+name+'.png'),fullPage:true});
};
const holes=()=>q('.quantity span:last-child').allTextContents();
const readings=()=>q('strong').allTextContents();
try {
  await page.goto(pathToFileURL(resolve(path,'Sampling.html')).href);
  await q('#desk:enabled').waitFor();
  await shot('ferry');
  assert.deepEqual(await readings(),['165','133','119']);
  assert.deepEqual(await holes(),['孔洞 3','孔洞 3','孔洞 5']);
  const [d]=await Promise.all([page.waitForEvent('download'),click('#csv')]);
  const raw=await readFile(await d.path());
  const expected=await readFile(join(path,'Sampling.csv'));
  assert.ok(raw.equals(expected));
  for(const t of [119,120,128,129]) {
    await click('[data-at="'+t+'"]');
    assert.deepEqual(await holes(),['孔洞 3','孔洞 3','孔洞 '+(t>=120&&t<=128?5:3)]);
  }
  await click('[data-at="128"]');
  await click('#stable');
  assert.deepEqual(await readings(),['165','165','165']);
  assert.deepEqual(await holes(),['孔洞 3','孔洞 3','孔洞 3']);
  assert.equal(await q('#next').isDisabled(),true);
  await click('#native');
  await q('.image canvas').last().press('Space');
  await q('#source').check();
  await shot('zoom');
  assert.equal(await q('.image canvas').first().getAttribute('width'),'9');
  await q('.image canvas').first().press('ArrowDown');
  assert.deepEqual(await readings(),['125','127','128']);
  await click('#next');
  await q('#sign').selectOption('bike');
  await q('#side').selectOption('24 px');
  assert.deepEqual(await holes(),['孔洞 3','孔洞 5','孔洞 5']);
  await click('#stable');
  assert.deepEqual(await holes(),['孔洞 4','孔洞 4','孔洞 4']);
  await click('#reset');
  await page.setViewportSize({width:390,height:844});
  await shot('phone');
  await page.emulateMedia({colorScheme:'dark'});
  await page.setViewportSize({width:320,height:620});
  await shot('dark');
  const observed=await page.evaluate(()=>{
    const values=[];
    const get=id=>document.getElementById(id);
    const counts=()=>[...document.querySelectorAll('.quantity span')].map(v=>Number(v.textContent.split(' ')[1]));
    for(const edition of ['0','1'])for(const sign of get('sign').options)for(const side of get('side').options) {
      get('edition').value=edition;
      get('sign').value=sign.value;
      get('side').value=side.value;
      get('side').dispatchEvent(new Event('change'));
      get('native').click();
      const before=counts();
      get('stable').click();
      const after=counts();
      values.push([sign.value,edition,parseInt(side.value),before,after]);
    }
    return values;
  });
  const rows=expected.toString().trim().split(/\r?\n/).slice(1).map(r=>r.split(','));
  assert.equal(observed.length,240);
  for(const [i,[key,version,size,native,standard]] of observed.entries()) {
    const row=rows[i];
    assert.equal(row[1],key);
    assert.equal(row[2],version==='0'?'初版':'修订版');
    assert.equal(Number(row[3]),size);
    assert.deepEqual(native,[7,8,10,11,13,14].map(n=>+row[n]));
    assert.deepEqual(standard,[16,17,16,17,16,17].map(n=>+row[n]));
  }
  assert.deepEqual(errors,[]);
  console.log(engine,browser.version(),'240 records, 2 methods, threshold presets, keyboard, exact CSV and no requests');
} finally {await browser.close();}
