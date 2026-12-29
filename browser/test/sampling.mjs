import test from 'node:test';
import assert from 'node:assert/strict';
import {Sampling as s} from '../src/js/sampling.mjs';

test('every filter is a convex sum at the exact destination coverage',()=>{
  const lengths=[1,2,3,11,24,48,72,96,128,256,432,683,1024,4095,4096];
  for(const side of lengths.slice(0,11)) for(const w of lengths)
    for(const [offset,extent] of [[0,side],[.5,side-1],[.125,side*.66875],[-64,384],[24.47,217.125]]) {
      if(!extent)continue;
      const {edges,weights,taps}=s.axis(side,7,w,offset,extent);
      for(let i=0;i<side;i++) {
        const coverage=Math.max(0,Math.min(offset+extent,i+1)-Math.max(i,offset));
        let sum=0,previous=6;
        for(let j=edges[i];j<edges[i+1];j++) {
          assert.ok(taps[j]>previous && taps[j]<7+w);
          assert.ok(weights[j]>0&&weights[j]<=65536);
          previous=taps[j];
          sum+=weights[j];
        }
        assert.equal(sum,Math.round(coverage*65536));
      }
    }
});

test('downsampling opaque, transparent and mixed colours matches direct area integration',()=>{
  let state=89;
  const random=()=>{state=(state*48271)%2147483647;return state&255;};
  for(const width of [2,3,5,7,8,13,23,29,37])
    for(const height of [3,6,12,27])
      for(const side of [1,2,3,5,7,11]) {
        if(side>=Math.min(width,height))continue;
        const data=Uint8ClampedArray.from({length:width*height*4},(_,i)=>i%4===3?[0,1,24,112,128,255][random()%6]:random());
        const raw=s.resize({width,height,data},side).data;
        for(let j=0;j<side;j++) for(let i=0;i<side;i++) {
          const sums=[0,0,0,0];
          for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
            const covered=(i,x,w)=>Math.max(0,Math.min((x+1)*side,(i+1)*w)-Math.max(x*side,i*w));
            const k=(y*width+x)*4;
            const weight=covered(i,x,width)*covered(j,y,height)*data[k+3];
            for(let z=0;z<3;z++) sums[z]+=data[k+z]*weight;
            sums[3]+=weight;
          }
          const pos=(j*side+i)*4;
          assert.ok(Math.abs(raw[pos+3]-sums[3]/(width*height))<.51);
          if(raw[pos+3])for(let z=0;z<3;z++)
            assert.ok(Math.abs(raw[pos+z]-sums[z]/sums[3])<.65);
        }
      }
});

test('subpixel placement, colour fringes, cropped interpolation and stacking',()=>{
  const row=(...pixels)=>({data:Uint8ClampedArray.from(pixels.flat()),width:pixels.length,height:1});
  const a=[17,210,44,255],b=[244,33,66,0];
  const pair=row(a,b);
  assert.deepEqual([...s.resize(pair,1).data],[17,210,44,128]);
  assert.deepEqual([...s.resize(pair,3,null,[0,0,3,1]).data.subarray(0,12)],[...a,17,210,44,128,0,0,0,0]);
  const cropped=s.resize(row(b,a,b),3,[1,0,1,1],[.5,.5,2,2]).data;
  assert.deepEqual([...cropped.filter((v,i)=>i%4===3)],[64,128,64,128,255,128,64,128,64]);
  assert.deepEqual([...s.over(row(a),row(b)).data],a);
  assert.deepEqual([...s.over(row([255,0,0,127]),row([0,0,255,127])).data],[85,0,170,191]);
  assert.deepEqual([...s.clip(row(a),row(b)).data],[0,0,0,0]);
});
