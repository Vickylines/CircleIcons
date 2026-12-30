import {readFile,writeFile,mkdir,stat,readdir} from 'node:fs/promises';
import {join,dirname,basename} from 'node:path';
import {AssetPack} from '../js/asset-pack.mjs';
import {anchors,grid,file} from './grid.mjs';

export const plate=(folder,i,d)=>join(folder,'res','drawable-'+d+'dpi','plate_'+i+'_'+d+'.png');

// A compiled reference table keeps resource identity stable across the
// sweep. The table belongs to the probe, never to the add-on ZIP.
export async function indexPlates(folder){
  const root=join(folder,'res');
  const paths=await readdir(root,{recursive:true});
  const keys=new Set(paths.filter(p=>p.endsWith('.png')).map(p=>basename(p,'.png')));
  const refs=[...keys].sort().map(key=>'    <item>@drawable/'+key+'</item>');
  await mkdir(join(root,'values'));
  await writeFile(join(root,'values','plates.xml'),
    ['<resources>','  <array name="plates">',...refs,'  </array>','</resources>',''].join('\n'));
}

export async function sizes(seed,names){
  return Promise.all(names.map(async (_,i)=>{
    const sizes={};
    for(const d of grid)if(!anchors.includes(d))sizes[d]=(await stat(plate(seed,i,d))).size;
    return sizes;
  }));
}

export async function publish(seed,out,info){
  const {names,files}=info;
  await mkdir(out);
  async function save(key,bytes){
    const path=join(out,key);
    await mkdir(dirname(path),{recursive:true});
    await writeFile(path,bytes);
  }
  for(const name of names)for(const dpi of anchors){
    const key=file(name,dpi);
    await save(key,await readFile(join(seed,key)));
  }
  const extra=[];
  for(const {name,i,dpi} of files){
    const key=file(name,dpi);
    const data=await readFile(plate(seed,i,dpi));
    await save(key,data);
    extra.push([key,data]);
  }
  await indexPlates(out);
  const seedMeta=JSON.parse(await readFile(join(seed,'assets/plan.json'),'utf8'));
  await save('assets/plan.json',JSON.stringify({...seedMeta,files}));
  if(extra.length){
    const archive=AssetPack.archive(extra);
    await save('additional.zip',new Uint8Array(await archive.arrayBuffer()));
  }
  await save('result.json',JSON.stringify(info,null,2)+'\n');
}
