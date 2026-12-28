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

  function load(deck,previous,forms) {
    const result=new Map(previous);
    for (const form of forms) {
      if (form?.format!=='circleicons.choices/1' || !Array.isArray(form.answers) || !form.answers.length)
        throw Error('请选择从盲选页下载的 JSON。');
      if (form.id!==deck.id) throw Error('缩图与这份选择记录不同，请打开对应的项目。');
      for (const answer of form.answers) {
        const votes=answer?.votes;
        if (typeof answer?.key!=='string' || !/^[0-9a-f]{32}$/.test(answer.key) ||
            !Array.isArray(votes) || votes.length!==deck.pairs.length ||
            !votes.every((vote,i)=>vote==='equal' || deck.pairs[i].some(option=>option.id===vote)))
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
  return {create,load,summary,decisions};
})();
