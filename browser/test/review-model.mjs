import assert from 'node:assert/strict';
import {WorkspaceFile as file} from '../src/js/workspace-file.mjs';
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

test('a saved ballot resumes the displayed pair, completed records and partial choices in the same order',async()=>{
  const {deck}=await model.create([24,36,48,72,96].map(size=>tile(row('label'),size,size)));
  const mine=reply(17,deck.pairs.map(p=>p[1].id));
  const session=ballot.begin(deck);
  session.light=true;
  session.zoom=true;
  session.position=2;
  for (const {index,options} of session.rounds.slice(0,2)) session.votes[index]=options[1].id;
  const ledger={id:deck.id,mine,answers:new Map([[mine.key,mine]]),session};
  const state=JSON.parse(JSON.stringify(model.snapshot(ledger)));
  assert.ok(!JSON.stringify(state).includes('pixels'));
  const restored=model.restore(deck,state);
  assert.deepEqual(restored.answers,ledger.answers);
  assert.equal(restored.mine,restored.answers.get(mine.key));
  assert.deepEqual(JSON.parse(JSON.stringify(restored.session)),JSON.parse(JSON.stringify(session)));
  assert.deepEqual(model.summary(deck,restored.answers),model.summary(deck,ledger.answers));
  const copy=override=>({...state,session:{...state.session,...override}});
  const wrong=state.session.order.slice();
  wrong[1]=wrong[0];
  for (const changed of [{...state,id:'old'},copy({position:5}),copy({order:wrong}),
      copy({votes:[]}),copy({votes:['wrong']}),{...state,mine:'unknown'}]) {
    assert.throws(()=>model.restore(deck,changed));
  }
});

test('an editable project carries arbitrary alpha and RGBA bytes including typed array views',async()=>{
  const bytes=Uint8Array.from({length:432*432*4+5},(_,i)=>(i*19+12)%256);
  const rgba=bytes.subarray(3,-2);
  const alpha=new Int8Array(bytes.buffer,4,256*256);
  const project={icons:[{label:'月出',art:file.encode(rgba),master:file.encode(alpha)}],selected:0};
  const saved=await file.pack(project);
  assert.ok(saved.size<10000);
  const {project:opened,legacy}=await file.unpack(saved,24);
  assert.equal(legacy,false);
  assert.deepEqual(opened,project);
  assert.deepEqual(file.decode(opened.icons[0].art,rgba.length,Uint8Array),rgba);
  assert.deepEqual(file.decode(opened.icons[0].master,alpha.length),alpha);
  assert.throws(()=>file.decode(opened.icons[0].master,24*24));
});

test('v1 restores the former repair algorithm, v2 stores the actual alternatives',async()=>{
  const example=await readFile(new URL('../../docs/lab/boat-ticket.circleicons',import.meta.url));
  const previous=await file.unpack(new Blob([example]),24);
  assert.equal(previous.legacy,true);
  assert.equal(previous.project.icons.length,6);
  const now=await file.unpack(await file.pack(previous.project),24);
  assert.equal(now.legacy,false);
  assert.deepEqual(now.project,previous.project);
});

test('only a complete gzip project with a valid selection fits the shelf',async()=>{
  const project={icons:[{},{}],selected:1};
  const saved=await file.pack(project);
  await assert.rejects(file.unpack(saved.slice(0,-3),24));
  await assert.rejects(file.unpack(saved,1));
  await assert.rejects(file.unpack(await file.pack({...project,selected:2}),24));
  await assert.rejects(file.unpack(await file.pack({icons:[],selected:0}),24));
});
