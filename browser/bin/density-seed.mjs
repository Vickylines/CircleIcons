#!/usr/bin/env node
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {WorkspaceFile} from '../src/js/workspace-file.mjs';
import {ProjectFiles} from '../src/js/project-files.mjs';
import {FixedEncoding} from '../src/js/fixed-encoding.mjs';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {fixedArt} from '../src/js/fixed-art.mjs';
import {Sampling} from '../src/js/sampling.mjs';
import {indexPlates} from '../src/density/delivery.mjs';
import {grid,side,anchors,markerPairs,file} from '../src/density/grid.mjs';

const png=image=>FixedEncoding.png(image,AssetPack.crc32);
async function main() {
  const [input,output]=process.argv.slice(2);
  if(!input||!output)throw Error('node browser/bin/density-seed.mjs icons.circleicons folder');
  const bytes=await readFile(input);
  const {project,legacy}=await WorkspaceFile.unpack(new Blob([bytes]),24);
  const names=project.icons.map(icon=>icon.name);
  for(const icon of project.icons){
    const problem=ProjectFiles.error(icon,project.icons);
    if(problem)throw Error(problem);
  }
  const {default:kernel}=await import('../build/generated/teavm/js/renderer.js');
  const art=fixedArt(kernel,Sampling);
  const steps=anchors.map(dpi=>({size:side(dpi)}));
  const meta={version:1,names,grid,anchors,sha256:createHash('sha256').update(bytes).digest('hex')};
  await mkdir(output);
  async function put(path,data){
    const name=join(output,path);
    await mkdir(dirname(name),{recursive:true});
    await writeFile(name,data);
  }
  for(const [i,icon] of project.icons.entries()){
    const {master,tiles,alternatives,manual}=WorkspaceFile.layers(icon,steps,legacy);
    const source=art.glyph(master,256);
    const review=legacy?kernel.reviewLegacyGlyph(master):kernel.reviewGlyph(master);
    for(const dpi of grid){
      const size=side(dpi),j=anchors.indexOf(dpi);
      let values;
      if(j>=0){
        values=(j===0&&manual)||(icon.repairs.includes(size)?alternatives?.[j]:tiles[j]);
        if(!values){
          values=tiles[j].slice();
          review(values,new Int8Array(values.length*2),new Int32Array(17));
        }
      }else{
        values=art.alpha(Sampling.resize(source,size));
        review(values,new Int8Array(values.length*2),new Int32Array(17));
      }
      const image=png(art.glyph(values,size));
      const path=file(icon.name,dpi);
      if(j>=0)await put(path,image);
      // Unique ID per source forces Android to load it even when a closer
      // density exists. Only the normal family participates in the baseline.
      await put(dirname(path)+'/plate_'+i+'_'+dpi+'.png',image);
    }
  }
  for(const [lo,hi] of markerPairs()){
    for(const dpi of [lo,hi]){
      const pixel=art.glyph([dpi===lo?127:255],1);
      await put('res/drawable-'+dpi+'dpi/pick_'+lo+'_'+hi+'.png',png(pixel));
    }
  }
  await indexPlates(output);
  await put('assets/plan.json',JSON.stringify(meta));
  console.log(names.length,'icons,',grid.length,'densities,',markerPairs().length,'Android selection pairs.');
}
main().catch(error=>{console.error(error.message);process.exitCode=2;});
