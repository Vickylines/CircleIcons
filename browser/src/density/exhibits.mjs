import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {anchors,file} from './grid.mjs';
import {plate} from './delivery.mjs';
import {frames,choose} from './observations.mjs';
import {worsens} from './plan.mjs';

const stringKey=(a,b)=>a+'_'+b;
const asData=bytes=>Buffer.from(bytes).toString('base64');

// Several budgets can choose exactly the same added densities for an icon.
// Save each interval once, then reuse its range of actual Android draws.
export async function exhibit(seed,records,runs,plans){
  const groups=new Map(),assets=[],byKey=new Map(),pairs=[];
  const meta=runs[0].meta;
  const totals={icons:meta.names.length,screens:runs.reduce((n,r)=>n+r.stats.originals,0),
    levels:runs[0].readings.length,steps:meta.step,names:meta.names};
  const spans=[];
  function show(solution){
    const buckets=new Map();
    for(const {name,i,dpi} of solution.files){
      const lo=anchors.findLast(d=>d<dpi),hi=anchors.find(d=>d>dpi);
      const key=stringKey(i,lo);
      if(!buckets.has(key))buckets.set(key,{name,i,lo,hi,extra:[]});
      buckets.get(key).extra.push(dpi);
    }
    const ids=[];
    for(const item of buckets.values()){
      const key=item.i+'-'+item.extra.join('_');
      if(!groups.has(key)){
        groups.set(key,spans.length);
        spans.push({...item,traces:[]});
      }
      ids.push(groups.get(key));
    }
    const {files,...counts}=solution;
    return {...counts,n:files.length,ids};
  }
  const table=plans.map(row=>row.map(show));
  for(const span of spans){
    span.assets=[];
    for(const dpi of span.extra){
      const key=file(span.name,dpi);
      if(!byKey.has(key)){
        byKey.set(key,assets.length);
        assets.push([key,asData(await readFile(plate(seed,span.i,dpi)))]);
      }
      span.assets.push(byKey.get(key));
    }
  }
  const previews=new Map();
  function save(alpha,shape){
    const pixels=asData(alpha);
    const {parts,holes,pieces,open,lost,closed,extra,added,thin}=shape;
    const key=pixels+'|'+[parts,holes,pieces,open,lost,closed,extra,added,thin].join(',');
    if(!previews.has(key)){
      previews.set(key,pairs.length);
      pairs.push({pixels,parts,holes,pieces,open,lost,closed,extra,added,thin});
    }
    return previews.get(key);
  }
  for(const [index,path] of records.entries()){
    const measured=runs[index];
    const lookups=new Map(measured.readings.map(t=>[t.dpi,t]));
    const tracks=spans.map(span=>{
      const trace={api:measured.meta.api,version:measured.meta.android,rows:[]};
      span.traces.push(trace);
      return {...span,levels:[span.lo,...span.extra,span.hi],trace};
    });
    for await(const frame of frames(path)){
      const {dpi}=frame;
      const {options}=lookups.get(dpi);
      for(const {i,lo,hi,levels,trace} of tracks)if(dpi>=lo&&dpi<=hi){
        const icon=frame.icons[i],base=icon.get(0);
        const next=choose(frame,levels.findLast(d=>d<=dpi),levels.find(d=>d>=dpi));
        const a=options.get(base.source)[i],b=options.get(next)[i];
        const effect=worsens(a,b)?-1:worsens(b,a)?1:0;
        const record=[dpi,base.source,next,save(base.alpha,a),save(icon.get(next).alpha,b),effect];
        trace.rows.push(record);
      }
    }
  }
  for(const choice of table.flat().filter(c=>c.ids.length)){
    const rows=choice.ids.flatMap(id=>spans[id].traces.flatMap(t=>t.rows)).filter(t=>t[1]!==t[2]);
    assert.equal(rows.length,choice.switched);
    assert.equal(rows.filter(t=>t[5]>0).length,choice.better);
    assert.equal(rows.filter(t=>t[5]<0).length,choice.worse);
  }
  return {totals,table,spans,pairs,assets};
}

export async function renderExhibit(data){
  const read=name=>readFile(new URL(name,import.meta.url),'utf8');
  const [html,css,client,zip]=await Promise.all(['viewer.html','viewer.css','viewer.js','../js/asset-pack.mjs'].map(read));
  const compressed=asData(gzipSync(JSON.stringify(data),{level:9}));
  const body=zip.replace('export const AssetPack','const AssetPack')+'\n'+client;
  return html.replace('/*CSS*/',()=>css).replace('/*JS*/',()=>body).replace('@@PAYLOAD@@',()=>compressed);
}
