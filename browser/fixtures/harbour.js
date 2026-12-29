const id=name=>document.getElementById(name);
const gallery=[...id('gallery').children];
const small=matchMedia('(max-width:870px)');
const sheet=id('sheet'),selection=id('selection');
const roles=id('role'),sizes=id('size');
const links=id('files');
const notes={
  ferry:'抬高船头，缩短中线，在船身和浪花之间留出空隙。',
  bike:'补上车架的两条斜线，让三角形在通知栏里也容易辨认。',
  boat_ticket:'扩大票面，把撕票线向右移一格。',
  clock:'在表盘上补三枚刻度，把指针的交点移回圆心。'
};
let results,packs,name='boat_ticket',row,position=4;
const urls=new Map();
function link(key,blob,filename) {
  if(urls.has(key)) URL.revokeObjectURL(urls.get(key));
  const url=URL.createObjectURL(blob);
  urls.set(key,url);
  const a=id(key);
  a.href=url;
  a.download=filename;
  return a;
}

function preview() {
  const rows=results.rows.filter(r=>r.name===name&&r.role===roles.value).sort((a,b)=>a.size-b.size);
  sizes.replaceChildren(...rows.map(r=>new Option(r.size+' px  '+r.density,r.density)));
  sizes.disabled=rows.length===1;
  sizes.selectedIndex=sizes.disabled?0:position;
  row=rows[sizes.selectedIndex];
  for(const [i,key] of ['before','after'].entries()) {
    const a=link(key,new Blob([packs[i].entries.get(row.path).data],{type:'image/png'}),
      (i?'new-':'old-')+row.density+'-'+row.path.split('/').pop());
    const img=new Image();
    img.src=a.href;
    a.replaceChild(img,a.firstElementChild);
    img.alt=(i?'新版':'初版')+id('sign').textContent+'，'+AssetChanges.roles[row.role]+row.size+' 像素';
  }
  id('change').textContent=row.changed?row.changed.toLocaleString('zh-CN')+' 格变化':'两版相同';
}

function select(next) {
  name=next;
  const active=gallery.find(a=>a.dataset.name===name);
  for(const button of gallery) button.setAttribute('aria-pressed',String(button===active));
  id('sign').textContent=active.querySelector('span').textContent;
  id('key').textContent=name;
  id('memo').textContent=notes[name]||'沿用初版的线条与配色。切换用途和尺寸，查看导出的图标。';
  preview();
}

function open(button) {
  if(small.matches) sheet.append(selection);
  select(button.dataset.name);
  if(small.matches) {
    sheet.showModal();
    id('sign').focus({preventScroll:true});
  }
}
function step(delta) {
  const group=gallery.filter(button=>!button.hidden);
  const index=group.findIndex(button=>button.dataset.name===name);
  select(group[(index+delta+group.length)%group.length].dataset.name);
}
function filter(edits) {
  id('all').setAttribute('aria-pressed',String(!edits));
  id('edits').setAttribute('aria-pressed',String(edits));
  for(const button of gallery) button.hidden=edits&&button.dataset.edit==='false';
  if(edits&&!notes[name]) select(gallery.find(button=>!button.hidden).dataset.name);
}

async function inspect() {
  const data=row;
  const panel=id('template').content.firstElementChild.cloneNode(true);
  id('view').replaceChildren(panel);
  id('detail').showModal();
  const images=await Promise.all(packs.map(p=>p.read(data.path)));
  if(panel.isConnected) {
    AssetPlayer.mount(panel,{row:data,images,kind:AssetChanges.kinds[data.kind],
      role:AssetChanges.roles[data.role],mask:AssetChanges.tint(data.role)});
  }
}

function decode(text) {
  const binary=atob(text);
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<bytes.length;i++) bytes[i]=binary.charCodeAt(i);
  return bytes;
}
async function unpack() {
  const src=id('payload');
  const data=new Blob([decode(src.textContent)]).stream().pipeThrough(new DecompressionStream('gzip'));
  src.remove();
  const {files,drawings}=await new Response(data).json();
  const encoder=new TextEncoder();
  const paths=drawings.flatMap(([name,,a,b])=>[
    ['original/'+name+'.svg',encoder.encode(a)],
    ['revised/'+name+'.svg',encoder.encode(b)]
  ]);
  link('svg',AssetPack.archive(paths),'harbour-svg.zip');
  const [first,second]=id('work').textContent.split(' ');
  id('work').remove();
  link('drafts',AssetPack.archive([['original.circleicons',decode(first)],
    ['revised.circleicons',decode(second)]]),'harbour-projects.zip');
  const decoded=files.map(([file,a,b])=>[file,decode(a),b?decode(b):null]);
  return Promise.all(['first','second'].map(async (key,i)=>{
    const pack=AssetPack.archive(decoded.map(([path,a,b])=>[path,i&&b?b:a]));
    link(key,pack,'harbour-'+(i?'revised':'original')+'.zip');
    return AssetPack.open(new Uint8Array(await pack.arrayBuffer()));
  }));
}

async function init() {
  packs=await unpack();
  results=await AssetChanges.compare(...packs);
  const csv=AssetChanges.table(results).map(cells=>cells.map(c=>'"'+String(c).replaceAll('"','""')+'"').join(',')).join('\r\n');
  link('csv',new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}),'harbour.csv');
  id('stats').textContent='修订 '+results.icons+' 枚图标，共 '+results.changed+' 份资源、'+
    results.pixels.toLocaleString('zh-CN')+' 个像素有变化。';
  for(const button of gallery) button.onclick=()=>open(button);
  id('all').onclick=()=>filter(false);
  id('edits').onclick=()=>filter(true);
  id('prev').onclick=()=>step(-1);
  id('next').onclick=()=>step(1);
  id('save').onclick=()=>links.showModal();
  id('details').onclick=inspect;
  id('detail').onclose=()=>{if(!id('detail').open) id('view').replaceChildren();};
  for(const close of document.querySelectorAll('.close')) close.onclick=()=>close.closest('dialog').close();
  sheet.onclose=()=>{if(!sheet.open) id('dock').append(selection);};
  small.onchange=()=>{if(!small.matches) sheet.close();};
  roles.onchange=preview;
  sizes.onchange=()=>{ position=sizes.selectedIndex;preview(); };
  select(name);
  for(const key of ['prev','next','save','role','details']) id(key).disabled=false;
  selection.setAttribute('aria-busy','false');
}
id('poster').onclick=()=>print();
init();
