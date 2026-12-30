import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {FixedEncoding} from '../src/js/fixed-encoding.mjs';
import {Silhouettes as S} from '../src/js/silhouettes.mjs';

const sizes=[24,36,48,72,96];
const plane=(n,f)=>Uint8Array.from({length:n*n},(_,k)=>f(k%n,Math.floor(k/n)));
const compare=(a,b)=>S.measure(S.prepare(a),S.prepare(b));

// Directly scan every intersection. On ties, visit rows then columns
// and replace only for a shorter translation.
function reference(a,b) {
  const n=Math.sqrt(a.length), radius=Math.ceil(n/24);
  let best=-1, fixed, dx, dy;
  for (let j=-radius;j<=radius;j++) for (let i=-radius;i<=radius;i++) {
    if (Math.hypot(i,j)>n/24) continue;
    let area=0;
    for (let y=Math.max(0,j);y<Math.min(n,n+j);y++)
      for (let x=Math.max(0,i);x<Math.min(n,n+i);x++)
        area+=Math.min(a[y*n+x],b[(y-j)*n+x-i]);
    if (!i && !j) fixed=area;
    if (area>best || area===best && Math.hypot(i,j)<Math.hypot(dx,dy)) {
      best=area;dx=i;dy=j;
    }
  }
  return {best,dx,dy,fixed};
}

test('all five grids agree with brute force for runs, noise, blanks and signed bytes',()=>{
  let seed=477;
  const random=()=>{seed=seed*48271%2147483647; return (seed>>12)&255;};
  for (const n of sizes) {
    const shapes=[plane(n,()=>0),plane(n,()=>255),plane(n,random),
      plane(n,(x,y)=>x===0 || y===n-1 || x>n/2 ? 255 : 0),
      plane(n,(x,y)=>(x+y)%3 ? 0 : 127),
      plane(n,()=>random()%2 ? 255 : random()),plane(n,()=>random()>>>7 ? 0 : 255)];
    for (const a of shapes) for (const b of shapes) {
      const {fixed,best,dx,dy,left,right}=compare(new Int8Array(a.buffer),b);
      assert.deepEqual({fixed,best,dx,dy},reference(a,b));
      assert.equal(left,a.reduce((x,y)=>x+y,0));
      assert.equal(right,b.reduce((x,y)=>x+y,0));
    }
  }
});

test('diagonals fit within 1 dp at 36 px and fall outside it at 24 px',()=>{
  for (const n of [24,36]) {
    const a=plane(n,(x,y)=>x===0 && y===0 ? 255 : 0);
    const b=plane(n,(x,y)=>x===1 && y===1 ? 255 : 0);
    const r=compare(a,b);
    assert.equal(S.state(r),n===24?'different':'translated');
    assert.deepEqual([r.dx,r.dy],n===24?[0,0]:[-1,-1]);
  }
});

test('ink pushed past an edge still contributes to the denominator',()=>{
  const a=plane(24,x=>x===0 ? 255 : 0);
  const b=plane(24,x=>x===1 ? 255 : x===0 ? 100 : 0);
  const r=compare(a,b);
  assert.equal(r.dx,-1);
  assert.equal(S.ratio(r),510/610);
  assert.equal(S.state(r),'different');
  assert.equal(S.percent(S.ratio(r)),'83.6%');
});

test('a difference of one alpha unit stays visible in the label',()=>{
  const a=plane(96,()=>255), b=a.slice();
  b[0]--;
  const r=compare(a,b);
  assert.equal(r.same,254);
  assert.equal(r.different,1);
  assert.equal(r.outline,0);
  assert.equal(S.percent(S.ratio(r)),'>99.9%');
  assert.equal(S.percent(S.ratio(compare(a,a))),'100%');
});

test('each of 255 threshold counts agrees with independently binarized planes',()=>{
  const a=plane(24,(x,y)=>(x*11+15*y)%256), b=a.slice();
  for (let i=0;i<a.length;i+=13) b[i]=b[i]+1;
  const {same,counts}=S.thresholds(a,b);
  let equal=0;
  for (let threshold=1;threshold<=255;threshold++) {
    const changed=a.reduce((n,v,i)=>n+((v>=threshold)!==(b[i]>=threshold)),0);
    assert.equal(counts[threshold],changed);
    if (!changed) equal++;
  }
  assert.equal(same,equal);
});

test('empty planes have no ratio and never count as exact matches',()=>{
  const blank=plane(24,()=>0), a=plane(24,()=>1);
  for (const b of [a,blank]) {
    const r=compare(blank,b);
    assert.equal(S.ratio(r),null);
    assert.equal(S.state(r),'empty');
    assert.equal(S.percent(S.ratio(r)),'空白');
  }
});

const script=fileURLToPath(new URL('../bin/similar.mjs',import.meta.url));
const run=(...args)=>spawnSync(process.execPath,[script,...args],{encoding:'utf8',windowsHide:true});
const density=['mdpi','hdpi','xhdpi','xxhdpi','xxxhdpi'];
function icon(name,offset,alpha) {
  return sizes.map((n,i)=>{
    const data=new Uint8Array(n*n*4).fill(name==='left'?80:210);
    for (let k=0;k<n*n;k++) data[4*k+3]=k%n===4+offset ? alpha : 0;
    const raw=FixedEncoding.png({data,width:n,height:n},AssetPack.crc32);
    return ['res/drawable-'+density[i]+'/ic_ci_'+name+'_notification.png',raw];
  });
}

test('CLI checks alpha, empty and threshold rules on decoded PNGs, independently of RGB',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'ci-similar-'));
  const zip=join(dir,'pair.zip');
  async function use(left,right) {
    const blob=AssetPack.archive([...left,...right]);
    await writeFile(zip,new Uint8Array(await blob.arrayBuffer()));
  }
  const check=rule=>run(zip,'--fail-on',rule).status;
  try {
    const a=icon('left',0,255);
    await use(a,icon('right',0,255));
    assert.equal(check('identical'),1);
    assert.equal(check('empty'),0);
    await use(a,icon('right',1,255));
    assert.equal(check('identical'),0);
    assert.equal(check('aligned'),1);
    assert.equal(check('outline'),0);
    const {names,pairs}=JSON.parse(run(zip,'--format','json').stdout);
    assert.deepEqual(names,['left','right']);
    assert.deepEqual(pairs[0].levels.map(r=>r.dx),[-1,-1,-1,-1,-1]);
    const csv=run(zip,'--format','csv').stdout.replaceAll('\r\n','\n');
    assert.equal(csv,S.csv(names,pairs).replaceAll('\r\n','\n'));
    await use(a,icon('right',0,253));
    assert.equal(check('aligned'),0);
    assert.equal(check('outline'),1);
    await use(icon('left',0,127),icon('right',0,126));
    assert.equal(check('outline'),0);
    await use(a,icon('right',1,0));
    assert.equal(check('empty'),1);
    await use(a,icon('right',1,0).slice(1));
    assert.equal(run(zip).status,2);
    assert.equal(check('unknown'),2);
  } finally {
    await rm(dir,{recursive:true});
  }
});
