// Compare generated alpha masks against separately packaged Android SDK densities.
// Only the largest PNG or the rendered 256 px vector enters the repair algorithm.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';

const [lab, output, engine = 'chromium'] = process.argv.slice(2);
const platform = join(process.env.ANDROID_HOME, 'platforms', 'android-36');
const vectors=process.argv.includes('--vectors');
const compare=vectors && process.argv.includes('--similar');
const planes=[];
const hash = buffer => createHash('sha256').update(buffer).digest('hex');
const program = {chromium,firefox,webkit}[engine];
const options = engine === 'chromium' && process.env.CHROME_CHANNEL ? {channel:process.env.CHROME_CHANNEL} : {};
const browser = await program.launch(options);

async function* assets() {
  if (vectors) {
    const dir = join(platform, 'data','res','drawable');
    for (const name of (await readdir(dir)).sort()) {
      if (!name.endsWith('.xml')) continue;
      const xml = await readFile(join(dir,name),'utf8');
      if (xml.includes('<vector')) yield {name,dp:24,xml,files:[xml]};
    }
    return;
  }
  const dirs = ['xxhdpi','mdpi','hdpi','xhdpi'].map(d=>join(platform,'data','res','drawable-'+d));
  const lists = await Promise.all(dirs.map(async dir=>new Set(await readdir(dir))));
  for (const name of [...lists[0]].sort()) {
    if (!/^(ic_|stat_).*\.png$/.test(name) || name.endsWith('.9.png') || /_\d\d[_.]/.test(name)) continue;
    if (!lists.every(files=>files.has(name))) continue;
    const files = await Promise.all(dirs.map(dir=>readFile(join(dir,name))));
    const dp = files[0].readUInt32BE(16)/3;
    if (dp!==24 && dp!==32) continue;
    const sizes = [3,1,1.5,2].map(s=>s*dp);
    if (files.some((png,i)=>png.readUInt32BE(16)!==sizes[i] || png.readUInt32BE(20)!==sizes[i])) continue;
    yield {name,dp,pngs:files.map(png=>png.toString('base64')),files};
  }
}

// This entire function runs inside the unmodified, offline lab.
async function sample({pngs,xml,dp}) {
  const attribute = (element,key)=>element.getAttributeNS('http://schemas.android.com/apk/res/android',key);
  function vectorSet() {
    const root = new DOMParser().parseFromString(xml,'application/xml').documentElement;
    const unit = Number(attribute(root,'viewportWidth'));
    if (root.localName!=='vector' || !(unit>0) || unit!==Number(attribute(root,'viewportHeight'))
        || attribute(root,'width')!==attribute(root,'height') || attribute(root,'alpha')) return null;
    const paths = [];
    for (const node of root.children) {
      const data=attribute(node,'pathData');
      const color=attribute(node,'fillColor');
      if (node.localName!=='path' || !data?.trim().match(/^[mM]/) || node.children.length
          || !/^(?:@(?:android:)?color\/(?:white|black)|#(?:fff|000|(?:ff)?(?:ffffff|000000)))$/i.test(color)
          || [...node.attributes].some(a=>/^(?:fillAlpha|stroke|trimPath)/.test(a.localName))) return null;
      paths.push({path:new Path2D(data),rule:attribute(node,'fillType')==='evenOdd'?'evenodd':'nonzero'});
    }
    function draw(side) {
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=side;
      const ctx=canvas.getContext('2d');
      ctx.scale(side/unit,side/unit);
      for (const {path,rule} of paths) ctx.fill(path,rule);
      return canvas;
    }
    // Reference each target to the original paths, rasterized at 8x on
    // each axis. Integrate by area without passing through the master.
    function reference(size) {
      const scale=8, width=size*scale;
      const coverage=Proof.alpha(draw(width));
      const mean=new Int8Array(size*size);
      for (let i=0;i<mean.length;i++) {
        let sum=0;
        const top=(Math.floor(i/size)*width + i%size)*scale;
        for (let k=0;k<scale;k++) for (let j=0;j<scale;j++) sum+=coverage[top+k*width+j]&255;
        mean[i]=Math.round(sum/(scale*scale));
      }
      return {size,ref:mean};
    }
    const mark=draw(256);
    return {mark,targets:[24,36,48,72,96].map(reference)};
  }

  async function rasterSet() {
    const [mark,...targets] = await Promise.all(pngs.map(async data=>{
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      return Studio.resize(img,img.width);
    }));
    return {mark,targets:targets.map(canvas=>({size:canvas.width,ref:Proof.alpha(canvas)}))};
  }
  const set=xml?vectorSet():await rasterSet();
  if (!set) return null;
  const {mark,targets}=set;
  const alpha=Proof.alpha(mark);
  const blank=a=>!(a.some(v=>v<0) && a.some(v=>v>=0));
  if (blank(alpha) || targets.some(t=>blank(t.ref))) return null;
  const master = Proof.alpha(Studio.resize(mark,256));
  const isNotification = dp === 24;
  const item = {mark,master,proofs:new Map()};
  const review = isNotification ? null : reviewGlyph(master);

  // Use the full density export path at 24 dp. The 32 dp set probes the
  // same kernel directly at 32 / 48 / 64 px, outside the notification preset.
  function check(size) {
    if (isNotification) {
      const {before,after,delta} = Proof.density(item,size);
      return {a:Proof.alpha(before.image), b:Proof.alpha(after.image), delta,
        issues:[before.mismatches,after.mismatches], thin:[before.thin,after.thin]};
    }
    const a = Proof.alpha(Studio.resize(mark,size)), b = a.slice();
    const values = new Int32Array(17);
    review(b,new Int8Array(2*b.length),values);
    const count = i => values[i] + values[i+1] + values[i+2] + values[i+3];
    return {a,b,delta:values[2],issues:[count(5),count(12)],thin:[values[9],values[16]]};
  }
  function encode(alpha) {
    const bytes = new Uint8Array(alpha.buffer);
    let key='';
    for (let i=0;i<bytes.length;i+=8192) key+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(key);
  }
  const cells = targets.map(({size,ref}) => {
    const {a,b,delta,issues,thin} = check(size);
    let changed=0, shift=0;
    const errors=[0,0], abs=[0,0];
    for (let j=0;j<ref.length;j++) {
      if (a[j] !== b[j]) changed++;
      shift += Math.abs((a[j]&255)-(b[j]&255));
      errors[0] += (a[j]<0)!==(ref[j]<0);
      errors[1] += (b[j]<0)!==(ref[j]<0);
      abs[0] += Math.abs((a[j]&255)-(ref[j]&255));
      abs[1] += Math.abs((b[j]&255)-(ref[j]&255));
    }
    if (shift!==delta) throw Error('Alpha change does not match the selected export');
    return {size,changed,shift,issues,thin,errors,abs,rasters:[a,ref,b].map(encode)};
  });
  return {key:encode(alpha),master:encode(master),cells};
}

const entries=[], seen=new Set(), warnings=[];
const filesHash=createHash('sha256');
try {
  const page=await browser.newPage();
  page.on('pageerror',e=>warnings.push(e.message));
  await page.route(/^https?:/,route=>{warnings.push(route.request().url());return route.abort();});
  await page.goto(pathToFileURL(resolve(lab)).href);
  await page.locator('#bundle:enabled').waitFor();
  for await(const {name,dp,xml,pngs,files} of assets()) {
    const result=await page.evaluate(sample,{xml,pngs,dp});
    if (!result) continue;
    const key=hash(Buffer.from(result.key,'base64'));
    if (seen.has(key)) continue;
    seen.add(key);
    filesHash.update(name);
    for (const file of files) filesHash.update(hash(file));
    const digest=data=>hash(Buffer.from(data,'base64'));
    if (compare) planes.push(result.cells.map(cell=>Buffer.from(cell.rasters[0],'base64')));
    const cells=result.cells.map(({rasters,...metrics})=>{
      const [raw,reference,corrected]=rasters.map(digest);
      return {...metrics,raw,reference,corrected};
    });
    entries.push({name,dp,master:digest(result.master),cells});
  }
  assert.deepEqual(warnings,[]);
} finally {
  await browser.close();
}

function summarize(dp) {
  const group=entries.filter(item=>item.dp===dp);
  assert.ok(group.length);
  const cells=group.flatMap(item=>item.cells);
  const metadata={dp,icons:group.length,tiles:cells.length,changed:cells.filter(x=>x.changed).length};
  const counts={};
  for (const field of ['issues','thin','errors','abs']) {
    const values=cells.map(cell=>cell[field]);
    const [before,after]=[0,1].map(key=>values.reduce((sum,v)=>sum+v[key],0));
    const better=values.filter(([a,b])=>a>b).length;
    const worse=values.filter(([a,b])=>a<b).length;
    counts[field]={before,after,better,worse};
  }
  const touched=cells.reduce((sum,c)=>sum+c.changed,0);
  const shift=cells.reduce((sum,c)=>sum+c.shift,0);
  assert.equal(counts.issues.worse+counts.thin.worse,0);
  return {...metadata,touched,shift,...counts};
}
const revision=(await readFile(join(platform,'source.properties'),'utf8')).match(/Pkg.Revision=(.+)/)[1].trim();
const report={input:vectors?'vector':'png',engine,browser:browser.version(),platform:36,revision,
  assets:filesHash.digest('hex'),lab:hash(await readFile(lab)),results:(vectors?[24]:[24,32]).map(summarize)};
if (compare) {
  const {compareSet,verify}=await import('./sdk-similar.mjs');
  const {engine,browser,platform,revision,assets,lab}=report;
  const result=compareSet(planes,entries);
  const reference=process.argv.find(arg=>arg.startsWith('--reference='));
  if (reference) await verify(planes,result,reference.slice('--reference='.length));
  console.log(result.counts);
  await writeFile(output+'.similar.json',JSON.stringify({engine,browser,platform,revision,assets,lab,...result},null,2)+'\n');
}
console.log(JSON.stringify(report));
await writeFile(output,JSON.stringify({...report,entries},null,2)+'\n');
