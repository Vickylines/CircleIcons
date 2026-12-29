import assert from 'node:assert/strict';
import {test} from 'node:test';
import {crc32,deflateSync,inflateSync,gunzipSync} from 'node:zlib';
import {FixedEncoding} from '../src/js/fixed-encoding.mjs';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {PngSource} from '../src/js/png-source.mjs';

function random(n) {
  let state=315;
  return Uint8Array.from({length:n},()=>{state=state*48271%2147483647;return state>>>15;});
}

test('a native inflater reads literals, overlaps, a full history window and long runs',()=>{
  const noise=random(33500);
  const repeated=Buffer.concat([noise,noise.subarray(732),noise.subarray(732)]);
  const fixtures=[new Uint8Array(),Uint8Array.of(1),Uint8Array.of(1,2),new Uint8Array(700000),
    Uint8Array.from({length:500000},(_,i)=>i%255),noise,repeated];
  for(const raw of fixtures) {
    const encoded=FixedEncoding.zlib(raw);
    assert.deepEqual(inflateSync(encoded),Buffer.from(raw));
    assert.deepEqual(gunzipSync(FixedEncoding.gzip(raw,crc32)),Buffer.from(raw));
    assert.deepEqual(FixedEncoding.zlib(raw),encoded);
    assert.equal(AssetPack.crc32(raw),crc32(raw));
  }
});

test('PNG filters preserve hidden RGB, transparent fringes and the actual resource shapes',async()=>{
  for(const size of [1,2,24,36,48,72,96,144,192,432]) {
    const data=random(size*size*4);
    const encoded=FixedEncoding.png({width:size,height:size,data},crc32);
    const read=await PngSource.read(encoded,AssetPack);
    assert.equal(read.width,size);
    assert.equal(read.height,size);
    assert.deepEqual(Buffer.from(read.data),Buffer.from(data));
    assert.deepEqual(await AssetPack.rgba({data:encoded,size}),data);
    const opacity=await AssetPack.rgba({data:encoded,size},true);
    for(let i=3;i<data.length;i+=4)assert.equal(opacity[i],data[i]);
  }
});

// Build independent small inputs using Node zlib. The drawing is populated
// by source position, not by pulling a row from the decoder.
function synthetic(width,height,colour,depth,interlace) {
  const max=(1<<depth)-1;
  const info=Buffer.alloc(13);
  info.writeUInt32BE(width);info.writeUInt32BE(height,4);
  info[8]=depth;info[9]=colour;info[12]=interlace;
  function chunk(name,bytes) {
    const result=Buffer.alloc(12+bytes.length);
    result.writeUInt32BE(bytes.length);result.write(name,4);
    result.set(bytes,8);result.writeUInt32BE(crc32(result.subarray(4,-4)),8+bytes.length);
    return result;
  }
  const chunks=[Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',info)];
  const colours=colour===3?random(3*(max+1)):null;
  const transparency=colour===3?random(max):null;
  if(colours)chunks.push(chunk('PLTE',colours),chunk('tRNS',transparency));
  if(colour===0||colour===2) chunks.push(chunk('tRNS',Buffer.alloc(colour===0?2:6)));
  const value=v=>Math.round(255*v/max);
  const expected=[],passes=Array.from({length:7},()=>new Map());
  // Adam7 pass number at (x % 8,y % 8), one-based.
  const map=['16462646','77777777','56565656','77777777','36463646','77777777','56565656','77777777'];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
    const k=x+width*y;
    const [r,g,b,a]=[1,257,39,113].map((factor,i)=>k?((k*factor+i*3)&max):0);
    const samples={0:[r],2:[r,g,b],3:[r],4:[r,a],6:[r,g,b,a]}[colour];
    if(colour===3) expected.push(...colours.subarray(r*3,r*3+3),transparency[r]??255);
    else {
      if(colour===0||colour===4) expected.push(value(r),value(r),value(r));
      else expected.push(value(r),value(g),value(b));
      expected.push(colour===4||colour===6?value(a):samples.every(t=>!t)?0:255);
    }
    const part=passes[interlace?Number(map[y%8][x%8])-1:0];
    if(!part.has(y))part.set(y,[]);
    part.get(y).push(...samples);
  }
  const body=[];
  for(const pass of passes)for(const samples of pass.values()) {
    body.push(0);
    const bits=samples.map(v=>v.toString(2).padStart(depth,'0')).join('');
    for(let i=0;i<bits.length;i+=8)body.push(parseInt(bits.slice(i,i+8).padEnd(8,'0'),2));
  }
  const deflated=deflateSync(Buffer.from(body));
  chunks.push(chunk('IDAT',deflated.subarray(0,3)),chunk('IDAT',deflated.subarray(3)),chunk('IEND',[]));
  return {png:Buffer.concat(chunks),expected:Uint8ClampedArray.from(expected)};
}

test('all 15 PNG colour/depth combinations in scanline and Adam7 order',async()=>{
  for(const [colour,depths] of [[0,[1,2,4,8,16]],[2,[8,16]],[3,[1,2,4,8]],[4,[8,16]],[6,[8,16]]])
    for(const depth of depths)for(const interlace of [0,1])
      for(const [width,height] of [[1,1],[1,9],[2,3],[3,1],[4,4],[7,9],[8,8],[11,19],[24,24],[47,31],[83,61]]) {
        const {png,expected}=synthetic(width,height,colour,depth,interlace);
        const {data}=await PngSource.read(png,AssetPack);
        assert.deepEqual(data,expected,[width,height,colour,depth,interlace].join(' '));
      }
});

test('damaged image data never supplies a project layer',async()=>{
  const {png}=synthetic(12,8,6,16,1);
  for(const data of [png.subarray(0,-12),png.subarray(0,8)])await assert.rejects(PngSource.read(data,AssetPack));
  png[35]^=1;
  await assert.rejects(PngSource.read(png,AssetPack));
});
