import {createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {Silhouettes as S} from '../src/js/silhouettes.mjs';

// Compare the same set of 24 dp exports that sdk-icons.mjs has just
// checked against direct vector draws. Publish measurements, not bitmaps.
export function compareSet(icons,entries) {
  const sizes=entries[0].cells.map(c=>c.size);
  const counts=sizes.map(size=>({size,identical:0,translated:0,outline:0,
    fixed99:0,aligned99:0,improved:0}));
  const closest=[], identical=[];
  const digest=createHash('sha256');
  const fields=['size','left','right','fixed','best','dx','dy','leftInk','rightInk','different','outline','same'];
  const row=Buffer.alloc(fields.length*4);
  let count=0, allOutlines=0, anyOutline=0;
  for (const {i,j,levels} of S.pairs(icons.map(tiles=>tiles.map(S.prepare)))) {
    let total=0, matched=0;
    for (const [k,r] of levels.entries()) {
      const c=counts[k];
      if (r.size!==c.size || !r.left || !r.right) throw Error('Expected matching, nonempty export levels');
      for (let f=0;f<fields.length;f++) row.writeInt32LE(r[fields[f]],4*f);
      digest.update(row);
      if (S.state(r)==='identical') {
        c.identical++;
        if (entries[i].cells[k].raw!==entries[j].cells[k].raw) throw Error('Unexpected exact match');
        identical.push({size:r.size,first:entries[i].name,second:entries[j].name,
          hash:entries[i].cells[k].raw,different:levels.map(a=>a.different)});
      }
      if (S.state(r)==='translated') c.translated++;
      if (!r.outline && r.leftInk) {c.outline++;matched++;}
      if (S.ratio(r,false)>=.99) c.fixed99++;
      if (S.ratio(r)>=.99) c.aligned99++;
      if (r.best>r.fixed) c.improved++;
      total+=S.ratio(r);
    }
    if (matched===sizes.length) allOutlines++;
    if (matched) anyOutline++;
    count++;
    const mean=total/sizes.length;
    if (closest.length<10 || mean>closest[9].mean) {
      closest.push({first:entries[i].name,second:entries[j].name,mean,levels});
      closest.sort((a,b)=>b.mean-a.mean);
      if (closest.length>10) closest.pop();
    }
  }
  return {icons:icons.length,pairs:count,allOutlines,anyOutline,fields,sha256:digest.digest('hex'),
    counts,identical,closest};
}

export async function verify(planes,result,program) {
  const dir=await mkdtemp(join(tmpdir(),'ci-densities-'));
  try {
    const source=join(dir,'planes.bin'),output=join(dir,'readings.bin');
    await writeFile(source,Buffer.concat(planes.flat()));
    execFileSync(resolve(program),[String(planes.length),source,output],{windowsHide:true});
    const bytes=await readFile(output);
    assert.equal(bytes.length,result.pairs*5*result.fields.length*4);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),result.sha256);
    console.log('Independent pixel scan matched',bytes.length/4,'values');
  } finally {
    await rm(dir,{recursive:true});
  }
}
