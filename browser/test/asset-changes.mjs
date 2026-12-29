import test from 'node:test';
import assert from 'node:assert/strict';
import {crc32,deflateSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {AssetChanges as diff} from '../src/js/asset-changes.mjs';

const bytes=async blob=>new Uint8Array(await blob.arrayBuffer());
const pack=async rows=>AssetPack.open(await bytes(AssetPack.archive(rows)));
const file=name=>'res/drawable-mdpi/ic_ci_'+name+'_notification.png';
const rgba=(size,choose=()=>0)=>Uint8Array.from({length:size*size*4},(_,i)=>i%4===3?choose(i>>2):255);

function chunk(tag,body) {
  const buf=Buffer.alloc(12+body.length);
  buf.writeUInt32BE(body.length);
  buf.write(tag,4);
  buf.set(body,8);
  buf.writeUInt32BE(crc32(buf.subarray(4,-4)),buf.length-4);
  return buf;
}

// Encode every PNG row filter independently of the reader. Split the
// compressed stream in the middle of a block, including a one-byte IDAT.
function png(data,size=24,filters=[0]) {
  const raw=Buffer.alloc(size*(1+size*4));
  const stride=size*4;
  let pos=0;
  for(let y=0;y<size;y++) {
    const method=filters[y%filters.length];
    raw[pos++]=method;
    for(let x=0;x<stride;x++) {
      const i=y*stride+x;
      const a=x>=4?data[i-4]:0, b=y?data[i-stride]:0, c=(x>=4&&y)?data[i-stride-4]:0;
      const guesses=[a,b,c], d=guesses.map(n=>Math.abs(a+b-c-n));
      const paeth=guesses[d.indexOf(Math.min(...d))];
      raw[pos++]=data[i]-[0,a,b,Math.floor((a+b)/2),paeth][method];
    }
  }
  const compressed=deflateSync(raw);
  const hdr=Buffer.alloc(13);
  hdr.writeUInt32BE(size);hdr.writeUInt32BE(size,4);hdr[8]=8;hdr[9]=6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',hdr),
    chunk('IDAT',compressed.subarray(0,1)),chunk('IDAT',compressed.subarray(1)),chunk('IEND',[])]);
}

test('decode every PNG filter, wrapped subtraction, IDAT boundaries and partial opacity',async()=>{
  const src=Uint8Array.from({length:24*24*4},(_,i)=>(i*71+(i>>3)*29)%256);
  for(const modes of [[0],[1],[2],[3],[4],[1,4,0,3,2]]) {
    const x=await pack([[file('letter'),png(src,24,modes)]]);
    assert.deepEqual(await x.read(file('letter')),src);
    const mask=await x.read(file('letter'),true);
    assert.deepEqual(mask.filter((_,i)=>i%4===3),src.filter((_,i)=>i%4===3));
  }
});

test('the released demo carries 78 image files, 12 XMLs and six distinct icon names',async()=>{
  const data=await readFile(new URL('../../docs/lab/CircleIcons-Android.zip',import.meta.url));
  const original=AssetPack.open(data);
  assert.equal(original.names.size,6);
  assert.equal(original.entries.size,90);
  let pixels=0;
  for(const row of original.entries.values()) if(row.size) {
    const image=await original.read(row.path);
    assert.equal(image.length,row.size*row.size*4);
    pixels+=image.length/4;
  }
  assert.equal(pixels,3916512);
  const result=await diff.compare(original,original);
  assert.equal(result.counts.same,90);
  assert.equal(result.pixels,0);
  assert.equal(result.icons,0);
});

test('matching uses resource paths, never file order or the accompanying sheet',async()=>{
  const data=rgba(24,i=>i%251);
  const a=[file('a'),png(data)], b=[file('b'),png(data)];
  const next=[file('b'),png(data,24,[4])];
  const before=await pack([a,b,['report.csv',Buffer.from('earlier')]]);
  const after=await pack([next,a,['index.html',Buffer.from('ignore')]]);
  const r=await diff.compare(before,after);
  assert.equal(r.counts.encoded,1);
  assert.equal(r.counts.same,1);
  assert.equal(r.changed,0);
  const renamed=await diff.compare(before,await pack([a,[file('c'),next[1]]]));
  assert.deepEqual(renamed.added,['c']);
  assert.deepEqual(renamed.removed,['b']);
  assert.equal(renamed.changed,2);
  assert.equal(renamed.icons,2);
  assert.equal(renamed.pixels,0);
  const progress=[];
  assert.equal(await diff.compare(before,after,(n,total)=>{progress.push([n,total]);return n<1;}),null);
  assert.deepEqual(progress,[[0,2],[1,2]]);
});

test('classify colour edits separately from tintable masks and ignore invisible RGB',()=>{
  const a=rgba(4,i=>i>0?160:0), b=a.slice();
  b[0]=1;
  assert.equal(diff.measure(a,b,4,'foreground').kind,'encoded');
  b[4]=20;
  assert.equal(diff.measure(a,b,4,'foreground').kind,'pixels');
  assert.equal(diff.measure(a,b,4,'notification').kind,'encoded');
  assert.equal(diff.measure(a,b,4,'themed').kind,'encoded');
  b[7]=159;b[11]=42;
  const r=diff.measure(a,b,4,'notification');
  assert.equal(r.kind,'edge');
  assert.deepEqual(r.peak,{x:2,y:0,from:160,to:42});
  assert.deepEqual([r.changed,r.gain,r.loss,r.lit,r.dim],[2,0,2,0,1]);
});

test('same totals can hide the loss of one hole and addition of another',()=>{
  const sample=n=>rgba(7,i=>i===n?127:128);
  const r=diff.measure(sample(15),sample(33),7,'notification');
  assert.equal(r.kind,'shape');
  assert.deepEqual(r.holes,{before:1,after:1,lost:1,new:1,split:0,joined:0});
  assert.deepEqual(r.box,{x:1,y:2,width:5,height:3});
  assert.deepEqual(r.peak,{x:1,y:2,from:127,to:128});
});

test('one split and one merge can maintain the total number of strokes',()=>{
  const draw=bits=>rgba(7,i=>bits.includes(i)?255:0);
  const r=diff.measure(draw([8,9,10,29,31]),draw([8,10,29,30,31]),7,'notification');
  assert.deepEqual(r.strokes,{before:3,after:3,lost:0,new:0,split:1,joined:1});
  assert.equal(r.kind,'shape');
});

// An independent 3 x 3 oracle repeatedly unites touching bit sets. Border
// bit sets are omitted for paper. Each region is matched by intersection.
function components(n,ink) {
  const bits=Array.from({length:9},(_,i)=>1<<i).filter(bit=>!!(n&bit)===ink);
  for(let a=0;a<9;a++) for(let b=a+1;b<9;b++) {
    const dx=Math.abs(a%3-b%3),dy=Math.abs((a/3|0)-(b/3|0));
    if((ink?Math.max(dx,dy):dx+dy)!==1) continue;
    const from=bits.findIndex(mask=>mask&(1<<a)),to=bits.findIndex(mask=>mask&(1<<b));
    if(from!==-1 && to!==-1 && from!==to) {bits[from]|=bits[to];bits.splice(to,1);}
  }
  return ink?bits:bits.filter(mask=>!(mask&495));
}

test('all 262,144 ordered pairs of 3 × 3 masks agree with the bit-set oracle',()=>{
  const masks=Array.from({length:512},(_,n)=>rgba(3,i=>n&(1<<i)?128:127));
  const tally=(a,b)=>{
    const hits=a.map(v=>b.filter(w=>v&w).length);
    return [hits.filter(n=>!n).length,hits.filter(n=>n>1).length];
  };
  for(const ink of [true,false]) {
    const groups=masks.map((_,i)=>components(i,ink));
    for(let i=0;i<512;i++) for(let j=0;j<512;j++) {
      const a=groups[i], b=groups[j], r=diff.track(masks[i],masks[j],3,ink);
      const [lost,split]=tally(a,b), [extra,joined]=tally(b,a);
      if(r.before!==a.length||r.after!==b.length||r.lost!==lost||r.new!==extra||r.split!==split||r.joined!==joined)
        assert.fail(JSON.stringify({i,j,ink,a,b,r}));
    }
  }
});

test('reuse only matching PNG pairs and count every resource, including repeated art',async()=>{
  const draw=at=>png(rgba(24,i=>i===at?255:0));
  const blank=draw(-1),mark=draw(2),other=draw(3);
  const a=await pack([[file('a'),blank],[file('b'),blank],[file('c'),blank]]);
  const b=await pack([[file('a'),mark],[file('b'),mark],[file('c'),other]]);
  const read=b.read;
  let calls=0;
  b.read=(...args)=>{calls++;return read(...args);};
  b.entries.get(file('c')).checksum=b.entries.get(file('b')).checksum;
  const result=await diff.compare(a,b);
  assert.equal(calls,2);
  assert.equal(result.changed,3);
  assert.equal(result.pixels,3);
  assert.deepEqual(result.rows.map(row=>row.peak.x),[2,2,3]);
});

test('swapping direction is identical to re-reading both packs, including topology and file order',async()=>{
  const levels=[0,1,32,127,128,180,254,255];
  const tiles=n=>[file('a'+n),png(rgba(24,i=>levels[(i*n+(i>>3)+n)%levels.length]))];
  const icons=Array.from({length:10},(_,i)=>tiles(i));
  const replacement=Array.from({length:11},(_,i)=>[file('a'+i),tiles(2*i+1)[1]]);
  const a=await pack(icons.slice(0,9)),b=await pack(replacement.slice(1));
  const r=await diff.compare(a,b),s=await diff.compare(b,a);
  assert.deepEqual(diff.reverse(r),s);
  assert.deepEqual(diff.reverse(diff.reverse(r)),r);
  assert.deepEqual(diff.reverse(s),r);
});

test('duplicate entries, broken checksums, wrong expected sizes and truncated files fail',async()=>{
  const a=[file('x'),png(rgba(24))];
  await assert.rejects(pack([a,a]),/项目导出/);
  await assert.rejects(pack([[file('x'),png(rgba(48),48)]]),/PNG/);
  const input=await bytes(AssetPack.archive([a]));
  assert.throws(()=>AssetPack.open(input.subarray(0,-4)),/项目导出/);
  input[105]^=1;
  assert.throws(()=>AssetPack.open(input),/校验失败/);
});

test('CLI exit codes distinguish review changes, equivalent pixels and unreadable input',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'ci-project-'));
  try {
    const save=async(name,items)=>{
      const path=join(dir,name+'.zip');
      await writeFile(path,await bytes(AssetPack.archive(items)));
      return path;
    };
    const a=[file('a'),png(rgba(24))], b=[file('b'),png(rgba(24,i=>i===323?255:0))];
    const left=await save('old',[a,[file('b'),a[1]]]),right=await save('new',[b,a]),single=await save('one',[b]);
    const script=fileURLToPath(new URL('../bin/compare.mjs',import.meta.url));
    const run=(...args)=>spawnSync(process.execPath,[script,...args],{encoding:'utf8',windowsHide:true});
    const json=run(left,right,'--format','json','--fail-on','shape');
    assert.equal(json.status,1);
    assert.deepEqual(JSON.parse(json.stdout).rows[0].peak,{x:11,y:13,from:0,to:255});
    assert.equal(run(left,right,'--fail-on','removed').status,0);
    assert.equal(run(left,single,'--fail-on','removed').status,1);
    assert.equal(run(left,left,'--fail-on','any').status,0);
    assert.equal(run(left,join(dir,'wrong.zip')).status,2);
    assert.equal(run(left,right,'--format','csv').stdout.trim().split('\r\n').length,3);
  } finally {await rm(dir,{recursive:true,force:true});}
});
