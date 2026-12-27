import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const names=['paper','orbit','cloud','flower','ticket','film'];
export const steps=['mdpi','hdpi','xhdpi','xxhdpi','xxxhdpi'];
export const widths=[24,36,48,72,96];

export function report(files) {
  const text=files.get('report.csv').toString('utf8');
  assert.equal(text.charCodeAt(0),0xfeff);
  return text.trim().split(/\r?\n/).slice(1).map(line=>{
    assert.match(line,/^"[^"]+"(?:,"[^"]+"){17}$/u);
    return line.slice(1,-1).split('","');
  });
}

export const pathFor=(name,i)=>'res/drawable-'+steps[i]+'/ic_ci_'+name+'_notification.png';

// Decode the actual files, measure them anew and compare every pixel to a fresh
// kernel call. The counters below never use the report or the preview as inputs.
export async function inspect(page,files,mode) {
  const rows=report(files);
  assert.equal(files.size,93);
  assert.equal(rows.length,30);
  const cases=names.map(key=>({key,png:widths.map((_,i)=>files.get(pathFor(key,i)).toString('base64'))}));
  const result=await page.evaluate(async ({cases,mode,widths})=>{
    const output=[];
    for (const {key,png} of cases) {
      const source=(await loadPreset(key)).mark;
      const master=Proof.alpha(Studio.resize(source,256));
      for (const [i,size] of widths.entries()) {
        const image=new Image();
        image.src='data:image/png;base64,'+png[i];
        await image.decode();
        if (image.naturalWidth!==size || image.naturalHeight!==size) throw new Error('bad dimensions');
        const actual=Proof.alpha(Studio.resize(image,size));
        const raw=Proof.alpha(Studio.resize(source,size)), candidate=raw.slice();
        const values=new Int32Array(17);
        proofGlyph(master,candidate,new Int8Array(size*size*2),values);
        const changed=(mode==='all' || (mode==='mdpi' && i===0)) && values[2]>0;
        const expected=changed ? candidate : raw;
        const offset=expected.findIndex((v,j)=>v!==actual[j]);
        if (offset>=0) throw new Error(key+' '+size+' px: alpha at '+offset);
        const measure=inspectGlyph(master,size);
        function read(pixels) {
          const v=new Int32Array(7);
          measure(pixels,new Int8Array(pixels.length),v);
          return {parts:v[0],holes:v[1],errors:v[2]+v[3]+v[4]+v[5],thin:v[6]};
        }
        output.push({key,i,size,changed,parts:values[0],holes:values[1],before:read(raw),after:read(actual)});
      }
    }
    return output;
  },{cases,mode,widths});
  const summary=widths.map(size=>({size,changed:0,errors:0,thin:0}));
  for (const [k,r] of result.entries()) {
    const {key,i,size,changed,parts,holes,before:b,after:a}=r;
    assert.deepEqual(rows[k].slice(0,16),[key,'ic_ci_'+key+'_launcher','ic_ci_'+key+'_notification',
      steps[i],size,changed?'已修正':'原始缩图',parts,holes,b.parts,b.holes,a.parts,a.holes,b.errors,a.errors,
      b.thin,a.thin].map(String));
    if (changed) summary[i].changed++;
    summary[i].errors+=a.errors;
    summary[i].thin+=a.thin;
  }
  return summary;
}

export async function sheet(context,files,folder,errors,name) {
  const dir=join(folder,name+'-unpacked');
  await Promise.all([...files].map(async ([path,bytes])=>{
    const file=join(dir,path);
    await mkdir(dirname(file),{recursive:true});
    await writeFile(file,bytes);
  }));
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if (m.type()==='error') errors.push(m.text().slice(0,160));});
  await page.route(/^https?:/,r=>{errors.push(r.request().url());return r.abort();});
  await page.goto(pathToFileURL(join(dir,'index.html')).href,{timeout:60000});
  const keys=report(files).filter(row=>row[3]==='mdpi').map(row=>row[0]);
  assert.deepEqual(await page.locator('h2').allTextContents(),keys);
  const links=await page.locator('a').evaluateAll(all=>all.map(a=>a.getAttribute('href')));
  assert.equal(links.length,keys.length*6+2);
  for (const href of links) assert.ok(files.has(href),href);
  for (const width of [1440,861,820,471,390,320]) {
    await page.setViewportSize({width,height:width>=820?1080:844});
    const state=await page.evaluate(async()=>{
      await Promise.all([...document.images].map(img=>img.decode()));
      await document.fonts.ready;
      const widths=[...document.querySelectorAll('.strip img')].map(img=>img.getBoundingClientRect().width);
      return {widths,overflow:document.documentElement.scrollWidth>innerWidth+1};
    });
    assert.deepEqual(state,{widths:keys.flatMap(()=>widths),overflow:false});
    if (width===1440 || width===390) await page.screenshot({path:join(folder,name+'-sheet-'+width+'.png')});
    if (width===820) await page.locator('input').check();
  }
  // Printing a local sample sheet should not put absolute unpack paths in
  // the PDF. The artwork stays on the page when its hit targets disappear.
  await page.setViewportSize({width:1440,height:980});
  await page.emulateMedia({media:'print'});
  assert.equal(await page.locator('a:visible').count(),0);
  assert.equal(await page.locator('main img:visible').count(),keys.length*6);
  if (context.browser().browserType().name()==='chromium') {
    const pdf=await page.pdf({format:'A4',preferCSSPageSize:true,printBackground:true,tagged:true});
    assert.equal(pdf.includes('file:///'),false);
  }
  await page.emulateMedia({media:'screen'});
  await page.locator('.strip a').first().click();
  await page.waitForURL(pathToFileURL(join(dir,pathFor(keys[0],0))).href);
  await page.close();
}
