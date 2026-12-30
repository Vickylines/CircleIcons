// Compare two exact searches on one set of exported alpha planes.
// node test/benchmark-similar.mjs LAB project.zip results.json [chromium|webkit|firefox]
import {chromium,firefox,webkit} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {AssetPack} from '../src/js/asset-pack.mjs';

const [lab,input,out,engine='chromium']=process.argv.slice(2);
const data=await readFile(input);
const project=AssetPack.open(data);
const icons=[...project.names].map(()=>[]), names=[...project.names];
for (const {name,size,path,role} of project.entries.values()) {
  if (role!=='notification') continue;
  const bytes=await project.read(path,true);
  const alpha=Buffer.alloc(size*size);
  for (let k=0;k<alpha.length;k++) alpha[k]=bytes[4*k+3];
  icons[names.indexOf(name)].push(alpha.toString('base64'));
}

function measure(encoded) {
  const S=Silhouettes;
  const raw=encoded.map(row=>row.map(s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))));
  const offsets=new Map();
  const median=runs=>runs.slice().sort((a,b)=>a-b)[runs.length>>1];
  for (const alpha of raw[0]) {
    const n=Math.sqrt(alpha.length), list=[];
    for (let y=-4;y<=4;y++) for (let x=-4;x<=4;x++) {
      const d=x*x+y*y;
      if (d*24*24<=n*n) list.push({x,y,d});
    }
    offsets.set(n,list.sort((a,b)=>a.d-b.d || a.y-b.y || a.x-b.x));
  }

  function plain(alpha) {
    const size=Math.sqrt(alpha.length);
    let mass=0;
    for (const x of alpha) mass+=x;
    return {size,mass,alpha};
  }

  // Limit rows and columns to the shared area, so the inner loop never
  // branches on clipping. Match the optimized version's early exit.
  function dense(a,b) {
    const {size:n,mass:left}=a, right=b.mass, cap=Math.min(left,right);
    let best=-1, fixed, dx=0, dy=0;
    for (const {x,y} of offsets.get(n)) {
      const startX=Math.max(x,0),endX=n+Math.min(x,0),endY=n+Math.min(y,0);
      const offset=x+y*n;
      let total=0;
      for (let row=Math.max(y,0);row<endY;row++) {
        const end=row*n+endX;
        for (let k=row*n+startX;k<end;k++) total+=Math.min(a.alpha[k],b.alpha[k-offset]);
      }
      if (x===0 && y===0) fixed=total;
      if (total>best) {best=total;dx=x;dy=y;}
      if (best===cap) break;
    }
    return {size:n,left,right,fixed,best,dx,dy};
  }

  const run=(mode)=>{
    const start=performance.now();
    const list=raw.map(row=>row.map(mode==='dense'?plain:S.prepare));
    const values=[];
    const work=mode==='dense'?dense:mode==='complete'?S.measure:S.compare;
    for (let i=0;i<list.length;i++) for (let j=i+1;j<list.length;j++)
      for (let k=0;k<list[i].length;k++) values.push(work(list[i][k],list[j][k]));
    return {time:performance.now()-start,values};
  };

  const modes=['dense','runs','complete'];
  const reference=run('dense').values;
  const readings={dense:[],runs:[],complete:[]};
  let checked=0;
  for (let round=-1;round<7;round++) {
    for (let j=0;j<3;j++) {
      const mode=modes[(j+round+1)%3];
      const {time,values}=run(mode);
      if (values.length!==reference.length) throw Error('pair count');
      for (let k=0;k<reference.length;k++) {
        for (const field of Object.keys(reference[k]))
          if (values[k][field]!==reference[k][field]) throw Error([round,mode,k,field].join('/'));
      }
      if (round>=0) {
        checked+=values.length;
        readings[mode].push(+time.toFixed(3));
      }
    }
  }
  return {icons:raw.length,layers:raw.flat().length,pairs:reference.length,
    candidates:reference.reduce((sum,v)=>sum+offsets.get(v.size).length,0),
    checked,ms:readings,medians:Object.fromEntries(modes.map(key=>[key,median(readings[key])]))};
}

const browser=await {chromium,firefox,webkit}[engine].launch(
  engine==='chromium' && process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{});
try {
  const page=await browser.newPage();
  await page.goto(pathToFileURL(resolve(lab)).href);
  await page.locator('#bundle:enabled').waitFor();
  const stats=await page.evaluate(measure,icons);
  const sha=createHash('sha256').update(data).digest('hex');
  const report={engine,version:browser.version(),sha,...stats};
  console.log(engine,browser.version(),stats.checked,stats.medians);
  await writeFile(out,JSON.stringify(report,null,2)+'\n');
} finally {await browser.close();}
