#!/usr/bin/env node
// Installed next to build.mjs in the downloadable command-line kit.
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../../',import.meta.url));
const sum=path=>createHash('sha256').update(readFileSync(join(root,path))).digest('hex');
const run=(cmd,args)=>{
  const job=spawnSync(process.execPath,['browser/bin/'+cmd+'.mjs',...args],
    {cwd:root,encoding:'utf8',maxBuffer:10*1024*1024});
  if(job.status!==0) throw Error(job.stderr||job.stdout||job.error);
  return job.stdout;
};
const read=path=>JSON.parse(readFileSync(join(root,path),'utf8'));

const sample=read('samples/outputs.json');
mkdirSync(join(root,'output'),{recursive:true});
for(const {name,title,source,archive} of sample.projects) {
  const file='samples/'+name+'.circleicons',dest='output/'+name+'.zip';
  assert.equal(sum(file),source,file);
  const flag=existsSync(join(root,dest))?'--check':'--out';
  run('build',[file,flag,dest]);
  assert.equal(sum(dest),archive,dest);
  console.log(title,dest,archive.slice(0,12));
}
const report=JSON.parse(run('compare',['output/original.zip','output/revised.zip','--format','json']));
const results={icons:report.icons,rows:report.rows.length,changed:report.changed,pixels:report.pixels};
assert.deepEqual(results,sample.results);
console.log('初版和修订版共有 '+results.rows+' 份资源。'+results.icons+' 枚图标、'+results.changed+
  ' 份资源、'+results.pixels+' 格发生变化。');
console.log('三个输出包均与浏览器逐字节一致。');

const survey=JSON.parse(run('similar',['output/revised.zip','--format','json','--fail-on','identical']));
assert.equal(survey.names.length,24);
assert.equal(survey.pairs.length,276);
assert.equal(survey.empty.length,0);
const spot=survey.pairs.find(({i,j})=>survey.names[i]==='bus' && survey.names[j]==='boat_ticket');
assert.equal(spot.levels.length,5);
const first=spot.levels[0];
assert.deepEqual([first.size,first.fixed,first.best,first.dx,first.dy],[24,14969,18889,0,-1]);
console.log('修订版共 276 对图标。已核对五档通知图和船票向上移动 1 px 的重合度。');
