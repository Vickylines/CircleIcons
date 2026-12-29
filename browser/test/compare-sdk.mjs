// Combine one browser's runs. Each pair must use identical inputs and raw rasters.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const [previous,current,output] = process.argv.slice(2);
const [a,b] = await Promise.all([previous,current].map(async p=>JSON.parse(await readFile(p,'utf8'))));
const record = {};
const contacts = process.argv.includes('--contours');
if (contacts) record.improved=[];
for (const key of ['input','platform','revision','engine','browser','assets']) {
  assert.equal(a[key],b[key],key);
  record[key]=a[key];
}
record.labs=[a.lab,b.lab];
assert.deepEqual(a.entries.map(x=>x.name),b.entries.map(x=>x.name));
const groups = new Map();
const inputs = createHash('sha256');
const outputs = [createHash('sha256'),createHash('sha256')];
for (const [i,old] of a.entries.entries()) {
  const next=b.entries[i];
  assert.equal(old.dp,next.dp);
  assert.equal(old.master,next.master,old.name);
  inputs.update(old.master);
  const {dp}=old;
  if (!groups.has(dp)) groups.set(dp,{dp,icons:0,tiles:0,touched:[0,0],shift:[0,0],
    issues:[0,0,0],thin:[0,0,0],errors:[0,0,0],abs:[0,0,0],
    fewerEdits:0,smallerShift:0,closerMask:0,furtherMask:0,closerAlpha:0,furtherAlpha:0});
  const group=groups.get(dp);
  group.icons++;
  assert.deepEqual(old.cells.map(c=>c.size),next.cells.map(c=>c.size));
  for (const [j,base] of old.cells.entries()) {
    const tile=next.cells[j],id=old.name+' '+tile.size;
    group.tiles++;
    assert.equal(base.raw,tile.raw,id);
    assert.equal(base.reference,tile.reference,id);
    inputs.update(base.raw).update(base.reference);
    outputs[0].update(base.corrected);
    outputs[1].update(tile.corrected);
    if (contacts) {
      // An additional channel can take several pixels. Demand a strictly
      // better match for each changed raster and keep accepted pairs exact.
      if (base.corrected!==tile.corrected) {
        assert.ok(tile.issues[1]<base.issues[1],id);
        const pair=key=>[base[key][1],tile[key][1]];
        record.improved.push({name:old.name,dp,size:tile.size,
          issues:pair('issues'),thin:pair('thin'),edits:[base.changed,tile.changed],
          shift:[base.shift,tile.shift],errors:pair('errors'),abs:pair('abs')});
      }
    } else assert.ok(tile.changed<=base.changed && tile.shift<=base.shift,id);
    assert.ok(tile.issues[1]<=base.issues[1] && tile.thin[1]<=base.thin[1],id);
    for (const key of ['issues','thin','errors','abs']) {
      assert.equal(base[key][0],tile[key][0],id+' '+key);
      group[key][0]+=base[key][0];
      group[key][1]+=base[key][1];
      group[key][2]+=tile[key][1];
    }
    group.touched[0]+=base.changed;
    group.touched[1]+=tile.changed;
    group.shift[0]+=base.shift;
    group.shift[1]+=tile.shift;
    if (tile.changed<base.changed) group.fewerEdits++;
    if (tile.shift<base.shift) group.smallerShift++;
    if (tile.errors[1]<base.errors[1]) group.closerMask++;
    if (tile.errors[1]>base.errors[1]) group.furtherMask++;
    if (tile.abs[1]<base.abs[1]) group.closerAlpha++;
    if (tile.abs[1]>base.abs[1]) group.furtherAlpha++;
  }
}
record.rasterInputs=inputs.digest('hex');
record.rasterOutputs=outputs.map(h=>h.digest('hex'));
record.results=[...groups.values()].sort((x,y)=>x.dp-y.dp);
for (const src of [a,b]) {
  const col=src===a?0:1;
  for (const group of record.results) {
    const item=src.results.find(r=>r.dp===group.dp);
    for (const key of ['icons','tiles']) assert.equal(item[key],group[key]);
    for (const key of ['touched','shift']) assert.equal(item[key],group[key][col]);
    for (const key of ['issues','thin','errors','abs']) {
      assert.equal(item[key].before,group[key][0]);
      assert.equal(item[key].after,group[key][col+1]);
    }
  }
}
for (const r of record.results) console.log(record.engine,record.input,r.dp,r.tiles,'tiles, edits',r.touched.join(' to '));
await writeFile(output,JSON.stringify(record,null,2)+'\n');
