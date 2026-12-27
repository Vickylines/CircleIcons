import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import renderer from '../build/generated/teavm/js/renderer.js';

const fill = (n, fn) => Int8Array.from({length:n*n}, (_,p)=>fn(p%n,Math.floor(p/n)));
const raw = a => Buffer.from(a.buffer,a.byteOffset,a.byteLength);
let seed = 432;
const byte = () => (seed = Math.imul(seed,1664525) + 1013904223 | 0) >>> 24;
const sides = [24,36,48,72,96];
const cases = Array.from({length:32},(_,n)=>{
  const width = n % 9 + 2;
  const master = fill(256,(x,y)=>{
    if (n === 0) return 0;
    if (n === 1) return 255;
    if (n >= 28) return byte();
    const center = x>=38 && x<184 && y>=67 && y<188;
    const hole = x>=55 && x<55+width && y>=119 && y<119+width;
    const dot = x>=204 && x<204+width && y>=144 && y<144+width;
    const arm = x>=180 && x<230 && y>=99 && y<99+width;
    return (center && !hole) || dot || arm ? 255 : 0;
  });
  const tiles = sides.map(side=>fill(side,(x,y)=>
    master[Math.floor((y+.5)*256/side)*256+Math.floor((x+.5)*256/side)]));
  const foreground = fill(432,(x,y)=>Math.hypot(x-215.5,y-215.5)<n*8 ? byte() : 0);
  const mask = fill(432,(x,y)=>Math.min(255,Math.max(0,Math.round(255*(144.5-Math.hypot(x-215.5,y-215.5))))));
  return {master,tiles,foreground,mask};
});
const oracle = spawnSync('java',['-cp',['main','test'].map(v=>'build/classes/java/'+v).join(delimiter),
  'com.yusd.circleicons.ProofOracle'],{
  cwd:fileURLToPath(new URL('..',import.meta.url)),maxBuffer:32*1024*1024,
  input:Buffer.concat([Buffer.from([cases.length]),...cases.flatMap(c=>[c.master,...c.tiles,c.foreground,c.mask].map(raw))]),
});
assert.equal(oracle.status,0, String(oracle.stderr));
let offset = 0, improved = 0;
const compareInts = a => {
  for (const value of a) { assert.equal(value,oracle.stdout.readInt32BE(offset)); offset+=4; }
};
const compareBytes = a => {
  const expected = oracle.stdout.subarray(offset,offset+a.byteLength);
  const original = raw(a);
  assert.ok(expected.equals(original),'first mismatch in array at '+offset+
    ', byte '+original.findIndex((v,i)=>v!==expected[i]));
  offset += a.byteLength;
};
function compareGlyph(master, small, side, review) {
  const sample = small.slice(), changes = new Int8Array(2*small.length), glyph = new Int32Array(17);
  review(sample,changes,glyph);
  compareInts(glyph);
  compareBytes(sample);
  compareBytes(changes);
  const points=new Int32Array(small.length);
  const count=renderer.locateRegions(changes.subarray(0,small.length),small,sample,points);
  compareInts([count]);
  compareInts(points.subarray(0,count));
  assert.equal(new Set(points.subarray(0,count)).size,count);
  for (const i of points.subarray(0,count)) {
    if (changes[i]) continue;
    assert.notEqual(small[i] & 128,sample[i] & 128);
    const x=i%side, y=Math.floor(i/side);
    let adjacent=false;
    for (let row=Math.max(y-1,0);row<=Math.min(y+1,side-1);row++)
      for (let col=Math.max(x-1,0);col<=Math.min(x+1,side-1);col++)
        if (changes[row*side+col]) adjacent=true;
    assert.ok(adjacent,'An edge must touch the original highlighted region');
  }
  const inspector=renderer.inspectGlyph(master,side);
  for (const [raster,slot] of [[small,0],[sample,1],[small,0]]) {
    const flags=new Int8Array(small.length), counts=new Int32Array(7);
    const copy=raster.slice();
    inspector(raster,flags,counts);
    assert.deepEqual(counts,glyph.subarray(3+slot*7,10+slot*7));
    assert.deepEqual(flags,changes.subarray(slot*small.length,slot*small.length+small.length));
    assert.deepEqual(raster,copy);
  }
  if (glyph[2]) {
    improved++;
    let gain = 0;
    for(let i=5;i<10;i++) {
      assert.ok(glyph[i+7]<=glyph[i]);
      gain+=glyph[i]-glyph[i+7];
    }
    assert.ok(gain>0);
    const cost = sample.reduce((sum,a,i)=>sum+Math.abs((a&255)-(small[i]&255)),0);
    assert.equal(glyph[2],cost);
  } else assert.deepEqual(sample,small);
}

for (const {master,tiles,foreground,mask} of cases) {
  const review=renderer.reviewGlyph(master);
  const copy=master.slice();
  for (const [i,tile] of tiles.entries()) compareGlyph(master,tile,sides[i],review);
  assert.deepEqual(master,copy);

  const flags = new Int8Array(432*432), info = new Int32Array(4);
  renderer.measureMask(foreground,mask,flags,info);
  compareInts(info);
  compareBytes(flags);
  // Independent check in floating-point Cartesian coordinates.
  let ink = 0, cut = 0, margin = 0;
  for (let i=0;i<flags.length;i++) {
    const a = foreground[i]&255;
    const outside = Math.hypot(i%432-215.5,Math.floor(i/432)-215.5)>132;
    const loss = Math.round(a*(1-(mask[i]&255)/255));
    ink += a;
    if (outside) margin += a;
    cut += loss;
    assert.equal(flags[i],(a&&outside?1:0) | (loss?2:0));
  }
  assert.deepEqual(Array.from(info.slice(0,3)),[ink,margin,cut]);
}
assert.ok(improved>0);
assert.equal(offset,oracle.stdout.length);
console.log((cases.length*sides.length)+' notification proofs and '+cases.length+
  ' launcher masks matched JVM/TeaVM, '+offset+' bytes, '+improved+' improved notifications.');
