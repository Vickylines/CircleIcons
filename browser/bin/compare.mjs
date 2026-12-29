#!/usr/bin/env node
import {readFile,stat} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {AssetChanges as diff} from '../src/js/asset-changes.mjs';

const help=`Compare the resources in two CircleIcons project exports.
  node browser/bin/compare.mjs before.zip after.zip [--format text|json|csv] [--fail-on rule]

  never    Report changes and exit successfully. Default.
  removed  Fail on a missing Android resource.
  shape    Also fail if strokes or holes move apart, merge, appear or vanish.
  mask     Also fail on a change at the opacity threshold of 128.
  any      Fail on any changed resource except for equivalent PNG encodings.

Exit codes: 0 passed, 1 matching change, 2 invalid arguments or input.
Coordinates in JSON and CSV start at the top left (0,0).`;

function matches({counts,changed},rule) {
  if (rule==='never') return false;
  if (rule==='any') return !!changed;
  if (rule==='removed') return !!counts.removed;
  return !!(counts.removed || counts.shape || (rule==='mask' && counts.edge));
}

async function open(name) {
  const file=await stat(name);
  if(!file.isFile() || file.size>96*1024*1024) throw Error('请选择 96 MiB 以内的项目 ZIP。');
  return AssetPack.open(await readFile(name));
}

function print(report,format) {
  if(format==='json') return console.log(JSON.stringify(report,null,2));
  if(format==='csv') {
    const lines=diff.table(report).map(row=>row.map(v=>'"'+(v??'')+'"').join(','));
    return process.stdout.write('\uFEFF'+lines.join('\r\n')+'\r\n');
  }
  console.log(`图标 ${report.before} → ${report.after}，${report.changed} / ${report.rows.length} 份资源变化。`);
  console.log(`两版共有的图片中，${report.pixels} 个像素变化，${report.counts.shape} 张蒙版的连通关系变化。`);
  for(const row of report.rows) {
    if(diff.group(row)==='stable') continue;
    const {peak,strokes,holes}=row;
    const cell=peak ? `  ${row.changed} 格  X ${peak.x} Y ${peak.y}` : '';
    const topology=strokes ? `  笔画 ${strokes.before} → ${strokes.after}  孔洞 ${holes.before} → ${holes.after}` : '';
    console.log(diff.kinds[row.kind]+'  '+row.path+cell+topology);
  }
}

async function main() {
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
    format:{type:'string',default:'text'},'fail-on':{type:'string',default:'never'},help:{type:'boolean',short:'h'}
  }});
  if(values.help) return console.log(help);
  const rule=values['fail-on'];
  if(positionals.length!==2 || !['text','json','csv'].includes(values.format) ||
     !['never','removed','shape','mask','any'].includes(rule)) throw Error(help);
  const [a,b]=await Promise.all(positionals.map(open));
  const result=await diff.compare(a,b);
  print(result,values.format);
  if(matches(result,rule)) process.exitCode=1;
}

main().catch(error=>{console.error(error.message);process.exitCode=2;});
