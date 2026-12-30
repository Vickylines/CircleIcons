import {intervals,anchors} from './grid.mjs';
import {choose} from './observations.mjs';

const faults=['lost','closed','extra','added','thin'];
export const worsens=(a,b)=>faults.some(k=>b[k]>a[k]);
export const counts=['changes','thin','affected','worse','better','switched','bytes'];

function empty(){
  return {changes:0,thin:0,affected:0,worse:0,better:0,switched:0,bytes:0,files:[]};
}

function plus(a,b){
  const out=empty();
  for(const field of counts)out[field]=a[field]+b[field];
  out.files=a.files.concat(b.files);
  return out;
}

function compare(a,b){
  return a.changes-b.changes||a.thin-b.thin||a.affected-b.affected||
    a.worse-b.worse||a.files.length-b.files.length||a.bytes-b.bytes||a.switched-b.switched;
}

function keep(table,option){
  const i=option.files.length;
  if(!table[i]||compare(option,table[i])<0)table[i]=option;
}

// Each gap between adjacent installed densities uses only its two
// endpoints. Read Android's decision, including exact file matches.
export function edges(runs,files){
  const names=runs[0].meta.names;
  const groups=[];
  for(const range of intervals){
    const scans=runs.flatMap(run=>run.readings.filter(f=>(f.dpi>range[0]||range[0]===anchors[0])&&f.dpi<=range.at(-1)));
    const list=names.map((name,i)=>({range,name,i,costs:new Map()}));
    for(const lo of range){
      for(const hi of range){
        if(hi<=lo)continue;
        const values=names.map((name,i)=>{
          const cost=empty();
          if(!anchors.includes(hi)){
            cost.bytes=files[i][hi];
            cost.files=[{i,name,dpi:hi}];
          }
          list[i].costs.set(lo*1000+hi,cost);
          return cost;
        });
        for(const frame of scans)if((frame.dpi>lo||lo===anchors[0])&&frame.dpi<=hi){
          const pick=choose(frame,lo,hi);
          const original=frame.options.get(frame.original),next=frame.options.get(pick);
          for(let i=0;i<names.length;i++){
            const a=original[i],b=next[i],s=values[i];
            s.changes+=b.changes;
            s.thin+=b.thin;
            if(b.changes||b.thin)s.affected++;
            if(pick===frame.original)continue;
            s.switched++;
            if(worsens(a,b))s.worse++;
            else if(worsens(b,a))s.better++;
          }
        }
      }
    }
    groups.push(...list);
  }
  return groups;
}

// Shortest paths on the ordered densities, indexed by the number of
// intermediate files. On entry to r, (l, r] has just been charged once.
export function paths(group,limit,strict){
  const {range,costs}=group;
  const best=new Map([[range[0],[empty()]]]);
  for(const hi of range.slice(1)){
    const choices=[];
    for(const lo of range){
      if(lo>=hi)break;
      const edge=costs.get(lo*1000+hi);
      if(strict&&edge.worse)continue;
      for(const start of best.get(lo)){
        if(start&&start.files.length+edge.files.length<=limit)keep(choices,plus(start,edge));
      }
    }
    best.set(hi,choices);
  }
  return best.get(range.at(-1));
}

// Convolve the frontiers for all icon/interval pairs. A locally costly
// density can be valuable when a neighbouring density is added as well.
export function plan(groups,limit,strict=true){
  let choices=[empty()];
  for(const group of groups){
    const options=paths(group,limit,strict);
    const next=[];
    for(const prefix of choices)if(prefix){
      for(const option of options){
        if(option&&prefix.files.length+option.files.length<=limit)keep(next,plus(prefix,option));
      }
    }
    choices=next;
  }
  const result=[];
  for(let count=0,best;count<=limit;count++){
    const s=choices[count];
    if(s&&(!best||compare(s,best)<0))best=s;
    result.push(best);
  }
  return result;
}
