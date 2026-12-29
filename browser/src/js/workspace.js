// Restore into a new list first. The open project is replaced only after
// every icon and the associated ballot have been reconstructed together.
const Workspace = (() => {
  const {encode,decode}=WorkspaceFile;

  function record({item,name,initial}) {
    const {key,label,dimensions,current,repairs,manual,master}=item;
    const icon={key,name,initial,scale:current.scale,mask:current.mask,
      repairs:[...repairs],master:encode(master),tiles:{},alternatives:{}};
    for (const {size} of Proof.steps) {
      const proof=Proof.density(item,size);
      icon.tiles[size]=encode(Proof.alpha(proof.before.image));
      // A null entry is an explicit unchanged tile. The set of selected
      // densities is separate from the inspector's available alternatives.
      icon.alternatives[size]=proof.delta ? encode(Proof.alpha(proof.after.image)) : null;
    }
    if (manual) icon.manual=encode(Proof.alpha(manual.image));
    if (key==='custom') {
      const source=item.source;
      const pixels=item.fixed?FixedPreview.pixels(source):
        source.getContext('2d').getImageData(0,0,source.width,source.height).data;
      icon.art={label,dimensions,rgba:encode(pixels)};
      if(item.fixed) icon.art.sampler='area1';
    }
    return icon;
  }

  async function save(items,current,progress) {
    const rows=ProjectPack.rows(items);
    const icons=[],masks=[],indices=new Map();
    for (const [index,row] of rows.entries()) {
      if (index%4===0 && !await progress(index,rows.length,Math.min(4,rows.length-index))) return;
      const icon=record(row);
      if(row.item.fixed) {
        const key=row.item.masks;
        if(!indices.has(key)) {
          const {round,launcher}=FixedPreview.coverage(key);
          const saved={round:encode(round),launcher:encode(launcher)};
          const index=masks.findIndex(m=>m.round===saved.round&&m.launcher===saved.launcher);
          indices.set(key,index<0?masks.push(saved)-1:index);
        }
        icon.art.masks=indices.get(key);
      }
      icons.push(icon);
    }
    const review=await ReviewView.snapshot(rows);
    const project={selected:items.indexOf(current),icons,review};
    if(masks.length)project.masks=masks;
    return masks.length?ExportJobs.pack(project):WorkspaceFile.pack(project);
  }

  async function artwork(icon,shapes) {
    if (icon.key==='custom') {
      const {label,dimensions,rgba}=icon.art;
      const side=Studio.layerSize;
      const pixels=decode(rgba,side*side*4,Uint8ClampedArray);
      if(icon.art.sampler==='area1') {
        const masks=shapes[icon.art.masks];
        if(!masks) throw Error('请检查固定采样图标使用的桌面蒙版。');
        return FixedPreview.icon(Sampling.square(pixels,side),dimensions,masks,label);
      }
      const source=document.createElement('canvas');
      source.width=source.height=side;
      source.getContext('2d').putImageData(new ImageData(pixels,side,side),0,0);
      return customIcon(source,dimensions,await apertures,label);
    }
    if (!Object.hasOwn(samples,icon.key)) throw Error('工程引用了其他版本的样例。');
    return loadPreset(icon.key);
  }

  async function restore(icon,entry,legacy,shapes) {
    const {name,initial,scale,mask,repairs}=icon;
    const layers=WorkspaceFile.layers(icon,Proof.steps,legacy);
    const item=entry(await artwork(icon,shapes),layers);
    ProjectPack.restore(item,name,initial);
    Proof.evaluate(item,scale,mask);
    item.repairs=new Set(repairs);
    if (layers.manual) item.manual=Proof.editor(item)(layers.manual);
    return item;
  }

  async function open(file,limit,entry,progress) {
    const {project,legacy}=await WorkspaceFile.unpack(file,limit);
    const {icons,selected,review}=project;
    const shapes=WorkspaceFile.masks(project).map(FixedPreview.shapes);
    const items=[];
    for (const [index,icon] of icons.entries()) {
      if (!await progress(index,icons.length)) return;
      items.push(await restore(icon,entry,legacy,shapes));
    }
    let ledger;
    if (review) {
      const {deck}=await ReviewView.prepare(ProjectPack.rows(items));
      ledger=ReviewModel.restore(deck,review);
    }
    return {items,selected,ledger};
  }

  return {open,save};
})();
