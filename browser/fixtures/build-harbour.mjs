// Build a self-contained exhibit from two real project exports.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {artwork,revisions} from './harbour.mjs';
import {AssetPack} from '../src/js/asset-pack.mjs';
import {AssetChanges} from '../src/js/asset-changes.mjs';
import {unzip} from '../test/zip.mjs';

const [source,out]=process.argv.slice(2).map(p=>resolve(p));
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const original=await readFile(join(source,'chromium-project-full.zip'));
const revised=await readFile(join(source,'chromium-revised.zip'));
const packs=[original,revised].map(bytes=>AssetPack.open(bytes));
const result=await AssetChanges.compare(...packs);
const changed=result.rows.filter(row=>row.changed).map(row=>row.name);
assert.deepEqual([...new Set(changed)].sort(),revisions);
assert.equal(result.rows.length,360);
assert.equal(result.changed,48);

const projects=await Promise.all(['project-full','revised'].map(async name=>
  (await readFile(join(source,'chromium-'+name+'.circleicons'))).toString('base64')));
const left=unzip(original),right=unzip(revised);
assert.deepEqual([...left.keys()],[...right.keys()]);
// A common PNG appears just once. Rebuild both archives in source order.
const files=Array.from(left,([path,a])=>{
  const b=right.get(path);
  return [path,a.toString('base64'),a.equals(b)?null:b.toString('base64')];
});
for(const [edition,zip] of [original,revised].entries()) {
  const rebuilt=AssetPack.archive(files.map(([path,a,b])=>[path,Buffer.from(edition&&b?b:a,'base64')]));
  assert.ok(Buffer.from(await rebuilt.arrayBuffer()).equals(zip));
}

const art=artwork(),next=artwork(true);
const drawings=art.map(({name,title,svg},index)=>[name,title,svg,next[index].svg]);
const gallery=next.map(({name,title,art})=>{
  const changed=revisions.includes(name);
  return '<button type="button" data-name="'+name+'" data-edit="'+changed+'" aria-pressed="'+(name==='boat_ticket')+'">'+
    '<svg viewBox="0 0 48 48" aria-hidden="true">'+art+'</svg><span>'+title+'</span>'+
    (changed?'<i aria-hidden="true"></i><span class="sr">有改动</span>':'')+
    '<code>'+name+'</code></button>';
}).join('\n');
const player=(await read('../src/js/versions.html')).split('<template id="asset-template">')[1].split('</template>')[0];
const parts={
  art:await read('river.svg'), gallery, projects:projects.join(' '),
  player,
  css:await read('../src/js/asset-player.css')+'\n'+await read('harbour.css'),
  script: [
    await read('../src/js/asset-pack.mjs'),
    await read('../src/js/asset-changes.mjs'),
    await read('../src/js/asset-player.js'),
    await read('harbour.js')
  ].map(code=>code.replace(/^export /,'')).join('\n'),
  data:gzipSync(JSON.stringify({files,drawings}),{level:9}).toString('base64')
};
const html=(await read('harbour.html')).replace(/\{\{(\w+)\}\}/g,(_,key)=>{
  assert.ok(parts[key]);return parts[key];
});
await mkdir(out,{recursive:true});
await writeFile(join(out,'Harbour.html'),html);
console.log('Harbour.html',Buffer.byteLength(html),'bytes',result.changed,'of',result.rows.length,'changed',result.pixels,'pixels');
