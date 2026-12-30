import assert from 'node:assert/strict';
import {createReadStream} from 'node:fs';
import {createGunzip} from 'node:zlib';
import {createInterface} from 'node:readline';
import {anchors,grid,side} from './grid.mjs';

export const pairKey=(lo,hi)=>lo*1000+hi;

// Replay the stream in density order. A repeat is scoped to one Android
// resource ID and one canvas size, as in DensityCheck.sample().
export async function* frames(file){
  const stream=createReadStream(file);
  const gzip=createGunzip();
  stream.on('error',error=>gzip.destroy(error));
  const lines=createInterface({input:stream.pipe(gzip),crlfDelay:Infinity});
  const previous=new Map();
  let meta,frame;
  for await(const line of lines){
    const row=JSON.parse(line);
    if(!meta){
      meta=row;
      assert.equal(meta.version,1);
      assert.deepEqual(meta.grid,grid);
      assert.deepEqual(meta.anchors,anchors);
      assert.ok(Number.isInteger(meta.step)&&meta.step>0);
      continue;
    }
    const [dpi,i,request,source,n,encoded]=row;
    if(dpi!==frame?.dpi){
      if(frame)yield frame;
      assert.equal(dpi,frame?frame.dpi+meta.step:anchors[0]);
      if(side(dpi)!==frame?.size)previous.clear();
      frame={meta,dpi,size:side(dpi),picks:new Map(),icons:meta.names.map(()=>new Map())};
    }
    if(row.length===4){
      assert.ok(i<dpi&&dpi<request&&(i===source||request===source));
      frame.picks.set(pairKey(i,request),source);
    }else{
      assert.equal(row.length,6);
      assert.equal(n,frame.size);
      assert.ok(grid.includes(source)&&(!request||request===source));
      const key=i*1000+request;
      const alpha=encoded?Buffer.from(encoded,'base64'):previous.get(key);
      assert.equal(alpha?.length,n*n);
      assert.ok(!frame.icons[i].has(request));
      frame.icons[i].set(request,{source,alpha});
      previous.set(key,alpha);
    }
  }
  assert.equal(frame.dpi,anchors.at(-1));
  yield frame;
}

export function choose({dpi,picks},lo,hi){
  if(dpi===lo||dpi===hi)return dpi;
  const source=picks.get(pairKey(lo,hi));
  assert.ok(source,'Missing density choice at '+dpi+' for '+lo+' and '+hi);
  return source;
}

export function readShape(inspect,alpha){
  const target=new Int8Array(alpha.buffer,alpha.byteOffset,alpha.length);
  const info=new Int32Array(17);
  const marks=new Int8Array(2*alpha.length);
  inspect(target,target,marks,info);
  const [parts,holes,,pieces,open,lost,closed,extra,added,thin]=info;
  return {parts,holes,pieces,open,lost,closed,extra,added,thin,changes:lost+closed+extra+added};
}
