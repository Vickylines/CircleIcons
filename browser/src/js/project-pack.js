// Project choices belong to the selected source, independent of its position in the queue.
const ProjectPack = (() => {
  const saved = new WeakMap();

  function suggest(item, index, used) {
    let base = item.key;
    if (base === 'custom') {
      const stem = item.label.normalize('NFKC').replace(/\.[^.]+$/, '').toLowerCase()
        .replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
      base = stem ? (/^\d/.test(stem) ? 'icon_' : '') + stem : 'icon_'+String(index+1).padStart(2,'0');
    }
    base = base.slice(0,32);
    let name = base;
    for (let n=2;used.has(name);n++) {
      const suffix = '_'+n;
      name = base.slice(0,32-suffix.length)+suffix;
    }
    return name;
  }

  function rows(items) {
    const used = new Set(items.map(item=>saved.get(item)?.name));
    return items.map((item,index)=>{
      let row = saved.get(item);
      if (!row) {
        const name=suggest(item,index,used);
        row = {item,name,initial:name};
        saved.set(item,row);
        used.add(name);
      }
      return row;
    });
  }

  function restore(item,name,initial) {
    saved.set(item,{item,name,initial});
  }

  function renamed(item) {
    const row=saved.get(item);
    return row && row.name!==row.initial;
  }

  function resetName(item) {
    const row=saved.get(item);
    if (row) row.name=row.initial;
  }

  const {error,resources}=ProjectFiles;

  function tile(row,size) {
    const proof=Proof.density(row.item,size);
    const manual=size===24 && row.item.manual;
    const picked=!manual && row.item.repairs.has(size);
    const result=Proof.active(row.item,size);
    const kind=manual?'逐格编辑':picked?'已修正':'原始缩图';
    return {proof,manual,picked,result,kind};
  }

  function tally(row) {
    let changed=0, available=0, issues=0;
    for (const {size} of Proof.steps) {
      const {proof,result,picked,manual}=tile(row,size);
      if (picked || manual) changed++;
      if (proof.delta && !picked && !manual) available++;
      if (!result.intact) issues++;
    }
    return {changed,available,issues};
  }

  function applyAll(all) {
    for (const row of all) for (const {size} of Proof.steps) {
      const {proof,manual}=tile(row,size);
      if (proof.delta && !manual) row.item.repairs.add(size);
    }
  }

  function build(all,progress) {
    return ExportJobs.withImages(all.map(row=>row.item),workers=>ProjectFiles.build({
      all,steps:Proof.steps,archive:Resources.archive,progress,workers,
      async render(row,worker) {
        const {item,name}=row;
        const tiles=new Map(Proof.steps.map(({size})=>[size,tile(row,size)]));
        const assets=await Resources.forItem(item,name,worker);
        return {tiles,assets,mask:item.current.mask,scale:item.current.scale};
      }
    }));
  }

  return {rows, restore, error, renamed, resetName, tile, resources, tally, applyAll, build};
})();
