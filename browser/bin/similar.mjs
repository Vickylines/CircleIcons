#!/usr/bin/env node
import {readFile,stat} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {Silhouettes as S} from '../src/js/silhouettes.mjs';

const help=`Compare notification icons within a CircleIcons Android export.
  node browser/bin/similar.mjs project.zip [--format text|csv|json] [--fail-on rule]

  never       Report only. Default.
  identical   Fail on identical nonempty alpha at any size.
  aligned     Also fail on an exact match after translating by up to 1 dp.
  outline     Fail on matching nonempty silhouettes at alpha 128, in place.
  empty       Fail on any fully transparent icon.

Text shows the ten closest pairs. CSV and JSON cover every pair and size.
Exit codes: 0 passed, 1 matching finding, 2 invalid arguments or input.`;

async function collect(path) {
  const file=await stat(path);
  if (!file.isFile() || file.size>96*1024*1024) throw Error('请选择 96 MiB 以内的项目 ZIP。');
  const pack=AssetPack.open(await readFile(path));
  const names=[...pack.names], sizes=[24,36,48,72,96];
  const list=names.map(()=>[]);
  for (const entry of pack.entries.values()) {
    if (entry.role!=='notification') continue;
    const rgba=await pack.read(entry.path,true);
    const values=new Uint8Array(entry.size**2);
    for (let k=0;k<values.length;k++) values[k]=rgba[4*k+3];
    list[names.indexOf(entry.name)][sizes.indexOf(entry.size)]=S.prepare(values);
  }
  const empty=[];
  list.forEach((row,i)=>sizes.forEach((size,k)=>{
    if (!row[k]) throw Error(names[i]+' 缺少 '+size+' px 通知图。');
    if (!row[k].mass) empty.push({name:names[i],size});
  }));
  return {names,empty,pairs:[...S.pairs(list)]};
}

function matches({empty,pairs},rule) {
  if (rule==='never') return false;
  if (rule==='empty') return empty.length>0;
  return pairs.some(({levels})=>levels.some(r=>{
    const state=S.state(r);
    if (state==='empty') return false;
    if (rule==='outline') return !r.outline && r.leftInk>0;
    return state==='identical' || (state==='translated' && rule==='aligned');
  }));
}

function print({names,empty,pairs},format) {
  if (format==='csv') return process.stdout.write(S.csv(names,pairs));
  if (format==='json') return console.log(JSON.stringify({names,empty,pairs}));
  console.log(names.length+' 枚图标，'+pairs.length+' 对，五档尺寸。');
  for (const row of empty) console.log('空白  '+row.name+'  '+row.size+' px');
  const top=pairs.map(({i,j,levels})=>{
    const [r]=levels.filter(r=>S.state(r)!=='empty').sort((a,b)=>S.ratio(b)-S.ratio(a));
    return r && {i,j,r};
  }).filter(Boolean).sort((a,b)=>S.ratio(b.r)-S.ratio(a.r));
  for (const {i,j,r} of top.slice(0,10)) {
    const shift=r.dx || r.dy ? '  偏移 ('+r.dx+', '+r.dy+') 后 '+S.percent(S.ratio(r)) : '';
    console.log(names[i]+'  '+names[j]+'  '+r.size+' px  原位 '+S.percent(S.ratio(r,false))+shift);
  }
}

async function main() {
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
    format:{type:'string',default:'text'},'fail-on':{type:'string',default:'never'},help:{type:'boolean',short:'h'}
  }});
  if (values.help) return console.log(help);
  const rule=values['fail-on'];
  if (positionals.length!==1 || !['text','csv','json'].includes(values.format) ||
      !['never','identical','aligned','outline','empty'].includes(rule)) throw Error(help);
  const report=await collect(positionals[0]);
  print(report,values.format);
  if (matches(report,rule)) process.exitCode=1;
}

main().catch(error=>{console.error(error.message);process.exitCode=2;});
