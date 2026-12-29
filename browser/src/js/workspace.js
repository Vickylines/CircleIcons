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
      const frame=source.getContext('2d').getImageData(0,0,source.width,source.height);
      icon.art={label,dimensions,rgba:encode(frame.data)};
    }
    return icon;
  }

  async function save(items,current,progress) {
    const rows=ProjectPack.rows(items);
    const icons=[];
    for (const [index,row] of rows.entries()) {
      if (!await progress(index,rows.length)) return;
      icons.push(record(row));
    }
    const review=await ReviewView.snapshot(rows);
    return WorkspaceFile.pack({selected:items.indexOf(current),icons,review});
  }

  async function artwork(icon) {
    if (icon.key==='custom') {
      const {label,dimensions,rgba}=icon.art;
      const side=Studio.layerSize;
      const pixels=decode(rgba,side*side*4,Uint8ClampedArray);
      const source=document.createElement('canvas');
      source.width=source.height=side;
      source.getContext('2d').putImageData(new ImageData(pixels,side,side),0,0);
      return customIcon(source,dimensions,await apertures,label);
    }
    if (!Object.hasOwn(samples,icon.key)) throw Error('工程引用了其他版本的样例。');
    return loadPreset(icon.key);
  }

  async function restore(icon,entry,legacy) {
    const {name,initial,scale,mask,repairs,manual}=icon;
    if (typeof name!=='string' || typeof initial!=='string' ||
        !Number.isInteger(scale) || scale<60 || scale>110 || !['round','launcher'].includes(mask) ||
        !Array.isArray(repairs) || !repairs.every(size=>Proof.steps.some(step=>step.size===size)))
      throw Error('请检查工程中的资源名、尺寸和蒙版。');
    const master=decode(icon.master,256*256);
    const tiles=Proof.steps.map(({size})=>decode(icon.tiles[size],size*size));
    const alternatives=legacy ? null : Proof.steps.map(({size},index)=>{
      const encoded=icon.alternatives?.[size];
      return encoded===null ? tiles[index] : decode(encoded,size*size);
    });
    const item=entry(await artwork(icon),{master,tiles,alternatives});
    ProjectPack.restore(item,name,initial);
    Proof.evaluate(item,scale,mask);
    item.repairs=new Set(repairs);
    if (manual!==undefined) item.manual=Proof.editor(item)(decode(manual,24*24,Uint8Array));
    return item;
  }

  async function open(file,limit,entry,progress) {
    const {project,legacy}=await WorkspaceFile.unpack(file,limit);
    const {icons,selected,review}=project;
    const items=[];
    for (const [index,icon] of icons.entries()) {
      if (!await progress(index,icons.length)) return;
      items.push(await restore(icon,entry,legacy));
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
