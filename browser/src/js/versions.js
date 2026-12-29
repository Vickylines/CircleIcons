const AssetView = (() => {
  const dialog=byId('asset-review'), panel=byId('asset-panel'), template=byId('asset-template');
  const filter=byId('asset-filter'), names=byId('asset-filter-name'), choice=byId('asset-choice');
  const prev=byId('asset-prev'),next=byId('asset-next'),count=byId('asset-count');
  const results=byId('asset-results'), end=dialog.querySelector('.versions-save');
  const pickers=[byId('asset-before'),byId('asset-after')], flip=byId('asset-flip');
  const example=byId('asset-example'), input=byId('asset-input'), status=byId('asset-summary');
  const share=byId('asset-share'), save=byId('asset-table');
  const {group,roles,kinds,tint}=AssetChanges;
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  let release,demo,task=0,view=0,pick=0,pair=[null,null],report,shown=[],current,info;

  function files() {
    pickers.forEach((button,i)=>{
      const title=pair[i]?.label || '选择项目 ZIP';
      button.querySelector('span').textContent=title;
      button.title=title;
    });
    flip.disabled=!pair.every(Boolean);
  }

  function busy(active) {
    results.inert=active;
    save.disabled=share.disabled=active;
    for(const button of [...pickers,flip,example]) button.disabled=active;
    byId('asset-close').textContent=active?'取消':'关闭';
    if(!active) {
      files();
      share.disabled=!current || !current.row.size;
    }
  }

  function information() {
    if(!report) return '先选旧版，再选新版。';
    let words=report.changed+' / '+report.rows.length+' 份资源有变化，涉及 '+report.icons+' 枚图标。';
    if(!report.changed) words='两版的 '+report.rows.length+' 份资源一致。';
    if(report.counts.encoded) words+=(report.changed?'另有 ':'其中 ')+report.counts.encoded+' 张 PNG 的文件不同，画面相同。';
    if(report.counts.shape && report.changed>1) words+=report.counts.shape+' 张蒙版的笔画或孔洞有变化。';
    return words;
  }

  async function prepare(blob,label) {
    if(blob.size>96*1024*1024) throw Error('请选择 96 MiB 以内的项目 ZIP。');
    return {label,pack:AssetPack.open(new Uint8Array(await blob.arrayBuffer()))};
  }

  async function load(resolve) {
    const id=++task;
    ++view;
    const active=()=>id===task && dialog.open;
    busy(true);
    status.textContent='正在读取资源。';
    try {
      const items=await resolve(active);
      if(!active()) return;
      if(items.every(Boolean)) {
        const candidate=await AssetChanges.compare(items[0].pack,items[1].pack,async (i,total)=>{
          if(!(i%12)) {
            if(!active()) return false;
            status.textContent='正在核对 '+(i+1)+' / '+total+' 份资源。';
            await frame();
          }
          return active();
        });
        if(!active()) return;
        report=candidate;
        pair=items;
        busy(false);
        status.textContent=information();
        populate();
      } else {
        pair=items;
        status.textContent='请选择'+(items[0]?'新版':'旧版')+'项目 ZIP。';
        busy(false);
      }
    } catch(error) {
      if(!active()) return;
      busy(false);
      status.textContent=error.message+(report?' 保留上一次对照。':'');
      if(report && !current) render();
    }
  }

  function populate() {
    results.hidden=end.hidden=true;
    filter.replaceChildren();
    const sections=[
      ['changed','有变化',report.changed],['shape','连通变化',report.counts.shape],
      ['edge','轮廓变化',report.counts.edge],['other','其他变化',report.counts.pixels+report.counts.xml],
      ['files','新增或移除',report.counts.added+report.counts.removed],
      ['stable','画面相同',report.rows.length-report.changed],['all','全部资源',report.rows.length]
    ];
    for(const [key,title,n] of sections) if(n) filter.add(new Option(title+'  '+n,key));
    names.replaceChildren(new Option('全部图标',''));
    for(const name of [...new Set(report.rows.map(row=>row.name))].sort()) names.add(new Option(name,name));
    byId('asset-guide').hidden=true;
    results.hidden=end.hidden=false;
    select();
  }

  function select(previous) {
    const mode=filter.value;
    shown=report.rows.filter(row=>{
      if(names.value && names.value!==row.name) return false;
      if(mode==='changed') return group(row)!=='stable';
      return mode==='all'||group(row)===mode;
    });
    const options=shown.map((row,i)=>new Option(
      row.name+'   '+roles[row.role]+(row.size?' '+row.size+' px':'')+'   '+row.density+'   '+kinds[row.kind],String(i)));
    choice.replaceChildren(...options);
    choice.hidden=shown.length<2;
    dialog.querySelector('.versions-nav').hidden=choice.hidden;
    if(shown.length) choice.selectedIndex=previous?Math.max(0,shown.findIndex(row=>row.path===previous.path)):0;
    render(previous);
  }

  async function render(previous) {
    const ticket=++view;
    const index=choice.selectedIndex, row=shown[index];
    prev.disabled=index<=0;
    next.disabled=index===-1 || index===shown.length-1;
    count.textContent=(index+1)+' / '+shown.length;
    share.disabled=true;
    current=info=null;
    panel.replaceChildren();
    panel.setAttribute('aria-busy','false');
    if(!row) {
      panel.textContent='请改选「全部资源」查看这枚图标。';
      return;
    }
    panel.setAttribute('aria-busy','true');
    try {
      const cached=previous?.path===row.path ? previous : null;
      const images=cached?.images || await Promise.all(pair.map(({pack})=>
        row.size && pack.entries.has(row.path) ? pack.read(row.path) : null));
      if(ticket!==view || !dialog.open) return;
      current={row,images,kind:kinds[row.kind],role:roles[row.role],mask:tint(row.role)};
      panel.replaceChildren(template.content.cloneNode(true));
      info=AssetPlayer.mount(panel,{...current,view:cached?.view});
      share.disabled=!row.size;
    } catch(error) {
      if(ticket!==view) return;
      panel.textContent='图片读取中断。'+error.message;
    } finally {
      if(ticket===view) panel.setAttribute('aria-busy','false');
    }
  }

  async function compressed(image) {
    if(!image) return null;
    const stream=new Blob([image]).stream().pipeThrough(new CompressionStream('gzip'));
    return WorkspaceFile.encode(new Uint8Array(await new Response(stream).arrayBuffer()));
  }

  async function sharePage() {
    const ticket=view, {row,images}=current;
    share.disabled=true;
    const data=JSON.stringify({...current,view:info(),images:await Promise.all(images.map(compressed))});
    if(ticket!==view || !dialog.open) return;
    share.disabled=false;
    const html=`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${row.name} ${row.density} | CircleIcons</title>
<style>${byId('asset-style').textContent}</style>
</head>
<body class="delta-page">
<main>
<h1>两版资源核对</h1>
<template>${template.innerHTML.replace('<h3></h3>','<h2></h2>')}</template>
</main>
<script>
${byId('asset-player').textContent}
const data=${data};
async function readImage(value) {
  if(!value) return null;
  const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
const decoded=Promise.all(data.images.map(readImage));
decoded.then(images=>{
  const main=document.querySelector('main');
  main.append(main.querySelector('template').content.cloneNode(true));
  AssetPlayer.mount(main,{...data,images});
});
</script>
</body>
</html>`;
    release(new Blob([html],{type:'text/html;charset=utf-8'}),'circleicons-'+row.name+'-'+row.role+'-'+row.density+'.html');
  }

  function reset() {
    ++task;
    ++view;
    pair=[null,null];shown=[];
    report=current=info=null;
    results.hidden=end.hidden=true;
    byId('asset-guide').hidden=false;
    panel.replaceChildren();
    names.replaceChildren();
    choice.replaceChildren();
    filter.replaceChildren();
    status.textContent=information();
    busy(false);
  }

  function open(project) {
    reset();
    // WebKit does not focus a button on a pointer click. Give the native
    // dialog a return target for both entry points.
    byId(project?'project-compare':'check-versions').focus({preventScroll:true});
    dialog.showModal();
    dialog.querySelector('.versions-body').scrollTop=0;
    if(project) load(async()=>[null,await prepare(project,'当前工程')]);
  }

  function connect(download,exampleFiles) {
    release=download;demo=exampleFiles;
    byId('check-versions').onclick=()=>open();
  }

  pickers.forEach((button,i)=>{
    button.onclick=()=>{pick=i;input.click();};
    button.ondragover=event=>{event.preventDefault();event.dataTransfer.dropEffect='copy';};
    button.ondrop=event=>{
      event.preventDefault();event.stopPropagation();
      if(!button.disabled) replace(i,event.dataTransfer.files[0]);
    };
  });
  function replace(i,file) {
    if(!file) return;
    load(async()=>{
      const updated=pair.slice();
      updated[i]=await prepare(file,file.name);
      return updated;
    });
  }
  input.onchange=()=>{replace(pick,input.files[0]);input.value='';};
  flip.onclick=()=>{
    const previous={path:shown[choice.selectedIndex]?.path,images:current?.images.slice().reverse(),view:info?.()};
    pair.reverse();
    report=AssetChanges.reverse(report);
    files();
    status.textContent=information();
    select(previous);
  };
  example.onclick=()=>load(async active=>{
    const files=await demo(active);
    if(!active()) return;
    return Promise.all(files.map((file,i)=>prepare(file,i?'车票，添上一格':'车票，原稿')));
  });
  choice.onchange=()=>render();
  prev.onclick=()=>{choice.selectedIndex--;render();};
  next.onclick=()=>{choice.selectedIndex++;render();};
  filter.onchange=names.onchange=()=>select();
  save.onclick=()=>release(new Blob([Resources.csv(AssetChanges.table(report))],
    {type:'text/csv;charset=utf-8'}),'circleicons-changes.csv');
  share.onclick=sharePage;
  byId('asset-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{if(!dialog.open)reset();});
  return {open,connect};
})();
