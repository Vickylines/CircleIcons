import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInThisContext } from 'node:vm';

async function module(file,name) {
  const source=await readFile(new URL('../src/js/'+file+'.js',import.meta.url),'utf8');
  return runInThisContext('(()=>{'+source+';return '+name+'})()',{filename:file+'.js'});
}

const model=await module('review-model','ReviewModel'), ballot=await module('ballot','Ballot');
const row=name=>({name,item:{repairs:new Set()}});
const tile=(row,side,value)=>({
  row,side,before:new Int8Array(side*side),
  after:new Int8Array(side*side).fill(value,0,1),
});
const reply=(id,votes)=>({key:String(id).padStart(32,'0'),votes});

test('each pair appears exactly once with balanced placement and stable identities', ()=>{
  let seed=231;
  const random=()=>((seed=seed*48271%2147483647)/2147483647);
  for (let length=1;length<=120;length++) {
    const pairs=Array.from({length},(_,i)=>[2*i,2*i+1]);
    for (let trial=0;trial<8;trial++) {
      const list=ballot.deal(pairs,random);
      assert.equal(list.length,length);
      assert.equal(new Set(list.map(q=>q.index)).size,length);
      const left=list.filter(({options})=>options[0]%2===0).length;
      assert.ok(Math.abs(2*left-length)<=1);
      for (const {index,options} of list) {
        assert.equal(options[0]+options[1],index*4+1);
        assert.equal(pairs[index][0],index*2);
      }
    }
  }
});

test('renaming, reordering and duplicate rows preserve the deck while a single alpha edit changes it', async()=>{
  const a=tile(row('private-a'),24,133), b=tile(row('private-b'),96,72);
  const {deck,targets}=await model.create([a,b,{...a,row:row('copy')}]);
  assert.equal(deck.pairs.length,2);
  assert.equal(targets.flat().length,3);
  assert.ok(!JSON.stringify(deck).includes('private-'));
  a.row.name='other';
  assert.deepEqual((await model.create([b,a])).deck,deck);
  assert.notEqual((await model.create([b])).deck.id,deck.id);
  a.after[0]++;
  assert.notEqual((await model.create([a,b])).deck.id,deck.id);
});

test('copies are counted once, changes replace a response and only a strict majority changes the export',async()=>{
  const a=row('a'), b=row('b');
  const round=await model.create([tile(a,24,140),tile(b,24,140)]);
  const {deck}=round;
  const [first,second]=deck.pairs[0].map(x=>x.id);
  const form=(...rows)=>ballot.documentFor(deck.id,rows);
  const load=(previous,...forms)=>model.load(deck,previous,forms);
  let votes=load(new Map(),form(reply(1,[first])),form(reply(1,[first])));
  assert.equal(votes.size,1);
  assert.equal(model.summary(deck,votes)[0].pick,false);
  votes=load(votes,form(reply(1,[second]),reply(2,['equal'])));
  assert.deepEqual(model.summary(deck,votes),[{before:0,after:1,equal:1,pick:null}]);
  votes=load(votes,form(reply(3,[first])));
  assert.equal(model.summary(deck,votes)[0].pick,null);
  votes=load(votes,form(reply(3,[second])));
  b.item.repairs.add(24);
  assert.deepEqual(model.decisions(round,votes).map(d=>[d.row.name,d.pick,d.change]),
    [['a',true,true],['b',true,false]]);
  const extracted=ballot.documentFor(deck.id,votes.values());
  assert.deepEqual(load(new Map(),extracted),votes);
});

test('a batch of records is accepted together for the exact set of masks',async()=>{
  const {deck}=await model.create([tile(row('a'),24,111),tile(row('b'),48,149)]);
  const original=deck.pairs.map(p=>p[0].id);
  const make=record=>ballot.documentFor(deck.id,[record]);
  const source=make({...reply(1,original),note:'outside the schema'});
  const votes=model.load(deck,new Map(),[source]);
  assert.deepEqual([...votes.values()],[reply(1,original)]);
  const changed=make(reply(1,['equal','equal']));
  for (const bad of [null,{}, {...source,id:'other'}, make(reply(2,original.slice(1))),
    make(reply(2,[...original].reverse())),make(reply(2,['else','equal'])),make({key:'',votes:original})]) {
    assert.throws(()=>model.load(deck,votes,[changed,bad]));
    assert.deepEqual([...votes.values()],[reply(1,original)]);
  }
});
