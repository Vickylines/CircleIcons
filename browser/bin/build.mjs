#!/usr/bin/env node
import {readFile,writeFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {createHash} from 'node:crypto';
import {WorkspaceFile} from '../src/js/workspace-file.mjs';
import {ProjectFiles} from '../src/js/project-files.mjs';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {fixedArt} from '../src/js/fixed-art.mjs';
import {Sampling} from '../src/js/sampling.mjs';
import {FixedEncoding} from '../src/js/fixed-encoding.mjs';

const help=`Build a CircleIcons fixed-sampling project with Node.js 24.
  node browser/bin/build.mjs icons.circleicons --out icons.zip
  node browser/bin/build.mjs icons.circleicons --check icons.zip

Omit both flags to read the output SHA-256 without writing a file.
--out creates a new ZIP. --check compares every byte of an existing ZIP.
Exit codes: 0 passed, 1 different ZIP, 2 invalid input or build error.`;

const digest=data=>createHash('sha256').update(data).digest('hex');

function dimensions(kernel) {
  const steps=[];
  kernel.iconAssets((path,kind,size)=>{
    if(kind==='NOTIFICATION') steps.push({size,label:path.split('/')[1].slice('drawable-'.length)});
  });
  return steps;
}

function reading(values) {
  const [parts,holes,lost,closed,extraParts,extraHoles,thin]=values;
  return {parts,holes,mismatches:lost+closed+extraParts+extraHoles,thin};
}

function render(icon,steps,kernel,art,masks) {
  const {name,scale,mask,repairs}=icon;
  const source=Sampling.square(WorkspaceFile.decode(icon.art.rgba,432*432*4,Uint8ClampedArray),432);
  const {master,tiles:raw,alternatives,manual}=WorkspaceFile.layers(icon,steps);
  const plan=art.arrange(source);
  const background=plan.background,foreground=plan.foreground(scale/100);
  const cut=masks[icon.art.masks];
  if(!cut) throw Error('工程中缺少 '+name+' 使用的桌面蒙版。');
  const desktop=art.desktop(background,foreground,art.glyph(cut[mask],432));
  const themed=art.themed(art.glyph(master,256));

  // Measure the choice saved by the designer, never re-run the repair.
  const inspect=kernel.inspectSavedGlyph(master);
  const tiles=new Map();
  for(const [i,{size}] of steps.entries()) {
    const hand=size===24&&manual, picked=repairs.includes(size);
    const kind=hand?'逐格编辑':picked?'已修正':'原始缩图';
    const active=hand|| (picked?alternatives[i]:raw[i]);
    const flags=new Int8Array(active.length*2),values=new Int32Array(17);
    inspect(raw[i],active,flags,values);
    const proof={parts:values[0],holes:values[1],before:reading(values.subarray(3,10))};
    tiles.set(size,{proof,kind,result:reading(values.subarray(10)),image:art.glyph(active,size)});
  }
  const layers={FOREGROUND:foreground,BACKGROUND:background,THEMED:themed};
  const encoder=new TextEncoder(),assets=[];
  kernel.projectAssets(name,(path,kind,size,text)=>{
    if(kind==='TEXT') assets.push([path,encoder.encode(text)]);
    else {
      const image=kind==='NOTIFICATION'?tiles.get(size).image:
        kind==='LAUNCHER'?Sampling.resize(desktop,size):layers[kind];
      assets.push([path,FixedEncoding.png(image,AssetPack.crc32)]);
    }
  });
  return {tiles,assets,scale,mask};
}

async function main() {
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
    out:{type:'string'},check:{type:'string'},help:{type:'boolean',short:'h'}
  }});
  if(values.help)return console.log(help);
  if(positionals.length!==1||values.check&&values.out) throw Error(help);
  const file=new Blob([await readFile(positionals[0])]);
  const {project}=await WorkspaceFile.unpack(file,24);
  const all=project.icons;
  const other=all.find(i=>i.key!=='custom'||i.art?.sampler!=='area1');
  if(other) throw Error('请用固定采样导入 '+other.name+' 的 PNG 原稿，再保存工程。');
  const {default:kernel}=await import('../build/generated/teavm/js/renderer.js');
  const art=fixedArt(kernel,Sampling),steps=dimensions(kernel),masks=WorkspaceFile.masks(project);
  const result=await ProjectFiles.build({all,steps,archive:AssetPack.archive,progress:()=>true,
    render:icon=>render(icon,steps,kernel,art,masks)});
  const bytes=Buffer.from(await result.arrayBuffer());
  if(values.out) await writeFile(values.out,bytes,{flag:'wx'});
  console.log(digest(bytes),bytes.length,'bytes',all.length,'icons');
  if(values.check) {
    const saved=await readFile(values.check);
    if(!bytes.equals(saved)) {
      console.error('对照包',digest(saved),saved.length,'bytes');
      process.exitCode=1;
    }
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=2;});
