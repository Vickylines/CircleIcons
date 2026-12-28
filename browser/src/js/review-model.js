// A round is defined by the actual alpha rasters, independent of resource
// names, filenames and project order. Identical pairs share a single question.
const ReviewModel = (() => {
  async function digest(data) {
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
    return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
  }

  async function mask(values) {
    const bytes=new Uint8Array(values.buffer,values.byteOffset,values.byteLength);
    return {id:await digest(bytes), pixels:btoa(String.fromCharCode(...bytes))};
  }

  async function create(entries) {
    const groups=new Map();
    for (const {before,after,...target} of entries) {
      const pair=await Promise.all([mask(before),mask(after)]);
      const key=pair[0].id+pair[1].id;
      if (!groups.has(key)) groups.set(key,{pair,targets:[]});
      groups.get(key).targets.push(target);
    }
    const keys=[...groups.keys()].sort();
    const id=await digest(new TextEncoder().encode(keys.join('')));
    const pairs=keys.map(key=>groups.get(key).pair);
    const targets=keys.map(key=>groups.get(key).targets);
    return {deck:{id,pairs},targets};
  }

  const isKey=value=>typeof value==='string' && /^[0-9a-f]{32}$/.test(value);
  const isVote=(deck,i,vote)=>vote==='equal' || deck.pairs[i].some(option=>option.id===vote);

  function load(deck,previous,forms) {
    const result=new Map(previous);
    for (const form of forms) {
      if (form?.format!=='circleicons.choices/1' || !Array.isArray(form.answers) || !form.answers.length)
        throw Error('请选择从盲选页下载的 JSON。');
      if (form.id!==deck.id) throw Error('缩图与这份选择记录不同，请打开对应的项目。');
      for (const answer of form.answers) {
        const votes=answer?.votes;
        if (!isKey(answer?.key) || !Array.isArray(votes) || votes.length!==deck.pairs.length ||
            !votes.every((vote,i)=>isVote(deck,i,vote)))
          throw Error('选择记录有缺项或缩图编号有误。');
        result.set(answer.key,{key:answer.key,votes:votes.slice()});
      }
    }
    return result;
  }

  function summary(deck,answers) {
    return deck.pairs.map(([original,repair],i)=>{
      let before=0, after=0;
      for (const {votes} of answers.values()) {
        if (votes[i]===original.id) before++;
        else if (votes[i]===repair.id) after++;
      }
      const half=answers.size/2;
      const pick=before>half ? false : after>half ? true : null;
      return {before,after,equal:answers.size-before-after,pick};
    });
  }

  function decisions(round,answers) {
    const counts=summary(round.deck,answers);
    const rows=[];
    for (const [i,targets] of round.targets.entries()) {
      for (const {row,side} of targets) {
        const picked=row.item.repairs.has(side);
        const votes=counts[i];
        rows.push({row,side,picked,...votes,change:votes.pick!==null && votes.pick!==picked});
      }
    }
    return rows;
  }
  // Partial ballots need the exact left/right order, not just the question
  // number. Store question numbers and the left image IDs and reconstruct both images from the deck.
  function snapshot(ledger) {
    const {id,answers,mine,session}=ledger;
    const record={id,answers:Array.from(answers.values()),mine:mine?.key};
    if (session) {
      const {key,votes,position,zoom,light,rounds}=session;
      record.session={key,votes,position,zoom,light,order:rounds.map(({index,options})=>
        [index,options[0].id])};
    }
    return record;
  }

  function restore(deck,record) {
    const {id,answers:completed,mine,session}=record;
    if (id!==deck.id || !Array.isArray(completed)) throw Error('工程内的盲选记录与缩图不符。');
    const form={format:'circleicons.choices/1',id,answers:completed};
    const answers=completed.length?load(deck,new Map(),[form]):new Map();
    if (mine && !answers.has(mine)) throw Error('工程内缺少本人的选择记录。');
    const ledger={id,answers,mine:answers.get(mine)};
    if (session) {
      const {key,votes,position,zoom,light,order}=session;
      const count=deck.pairs.length;
      if (!isKey(key) || !Array.isArray(votes) || votes.length>count ||
          !votes.every((v,i)=>v==null || isVote(deck,i,v)) ||
          !Number.isInteger(position) || position<0 || position>=count ||
          !Array.isArray(order) || order.length!==count || new Set(order.map(pair=>pair[0])).size!==count)
        throw Error('工程内的盲选进度有误。');
      const rounds=order.map(([index,first],step)=>{
        const pair=deck.pairs[index];
        if (!Number.isInteger(index) || !pair?.some(item=>item.id===first) || (step<position && !votes[index]))
          throw Error('工程内的盲选题序有误。');
        return {index,options:pair[0].id===first?pair:pair.slice().reverse()};
      });
      ledger.session={key,votes:votes.slice(),position,zoom:!!zoom,light:!!light,rounds};
    }
    return ledger;
  }

  return {create,load,summary,decisions,snapshot,restore};
})();
