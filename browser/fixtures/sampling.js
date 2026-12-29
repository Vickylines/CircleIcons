const get=name=>document.getElementById(name);
const sign=get('sign'),size=get('side'),edition=get('edition'),threshold=get('threshold');
const zoom=get('zoom'),source=get('source'),panes=[];
const tones=[[0,0,0,0],[242,250,247,255],[0,0,0,0],[73,170,146,255],[255,147,73,255]];
let stable=false,records,row,edges=[],changed=0,x=22,y=20;

function marker(pane) {
  const {size:n}=row;
  const side=zoom.checked?9:n;
  const from=pos=>Math.min(Math.max(0,pos-4),n-side);
  const left=from(x),top=from(y);
  const {canvas,ring,plane,regions}=pane;
  function paint(target,length,u,v) {
    const ctx=target.getContext('2d');
    if(target.width!==length||target.height!==length)target.width=target.height=length;
    const image=ctx.createImageData(length,length);
    for(let j=0;j<length;j++)for(let i=0;i<length;i++) {
      const p=(j+v)*n+i+u;
      const pixel=source.checked?[255,255,255,plane[p]]:tones[regions.bitmap[p]];
      image.data.set(pixel,4*(j*length+i));
    }
    ctx.putImageData(image,0,0);
  }
  paint(canvas,side,left,top);
  if(!zoom.checked)paint(pane.crop,9,Math.min(Math.max(0,x-4),n-9),Math.min(Math.max(0,y-4),n-9));
  ring.style.left=(x-left+.5)*100/side+'%';
  ring.style.top=(y-top+.5)*100/side+'%';
  ring.style.width=100/side+'%';
  pane.alpha.textContent=plane[y*n+x];
  canvas.onclick=e=>{
    if(!e.detail) {zoom.checked=!zoom.checked;draw();return;}
    const box=canvas.getBoundingClientRect();
    move(left+Math.floor(side*(e.clientX-box.left)/box.width),top+Math.floor(side*(e.clientY-box.top)/box.height));
  };
}

function draw() {
  get('results').classList.toggle('zoomed',zoom.checked);
  panes.forEach(marker);
  const words=['第 '+(y+1)+' 行，第 '+(x+1)+' 列。'];
  if(stable) words.push('固定采样后，三个浏览器的 '+row.size*row.size+' 格全部相同。');
  else words.push('三端有 '+changed+' 格不透明度不同，'+edges.length+' 格分处阈值两侧。');
  get('status').textContent=words.join('');
}

function move(a,b) {
  const clamp=k=>Math.max(0,Math.min(row.size-1,k));
  x=clamp(a);y=clamp(b);
  draw();
}

function update() {
  const t=Number(threshold.value);
  get('value').textContent=String(t);
  document.querySelectorAll('[data-at]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.at)===t)));
  const visible=stable?[row.planes[3],row.planes[3],row.planes[3]]:row.planes.slice(0,3);
  ({edges,changed}=SamplingReport.disagreement(visible,t));
  get('next').disabled=!edges.length;
  panes.forEach((p,i)=>{
    p.plane=visible[i];
    p.regions=SamplingReport.regions(p.plane,row.size,t);
    p.strokes.textContent='笔画 '+p.regions.strokes;
    p.holes.textContent='孔洞 '+p.regions.holes;
  });
  draw();
}

function choose() {
  row=records.find(r=>r.name===sign.value&&r.size===parseInt(size.value)&&r.edition===Number(edition.value));
  if(row.name==='ferry'&&row.size===48) {x=22;y=20;}
  else {
    const list=SamplingReport.disagreement(row.planes,+threshold.value).edges;
    const pos=list.length?list[0]:Math.floor(row.size/2)*(row.size+1);
    x=pos%row.size;y=(pos/row.size)|0;
  }
  update();
}

function method(enabled) {
  stable=enabled;
  get('native').setAttribute('aria-pressed',String(!enabled));
  get('stable').setAttribute('aria-pressed',String(enabled));
  update();
}

function addPane(label,version) {
  const panel=get('panel').content.firstElementChild.cloneNode(true);
  const ver=document.createElement('small');
  ver.textContent=version;
  panel.querySelector('h2').append(label,' ',ver);
  const canvas=panel.querySelector('canvas');
  canvas.setAttribute('aria-label',label+'，点选像素或按空格放大');
  canvas.onkeydown=event=>{
    const delta={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    if(delta) {
      event.preventDefault();
      move(x+delta[0],y+delta[1]);
    } else if(event.key===' '||event.key==='Enter') {
      event.preventDefault();zoom.checked=!zoom.checked;draw();
    }
  };
  const alpha=document.createElement('strong');
  panel.querySelector('p').append('不透明度',alpha);
  const [strokes,holes]=panel.querySelectorAll('.quantity span');
  panes.push({canvas,strokes,holes,alpha,crop:panel.querySelector('.crop canvas'),ring:panel.querySelector('b')});
  get('results').append(panel);
}

function download() {
  const csv=SamplingReport.csv(records,+threshold.value);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.download='sampling-'+threshold.value+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

async function start() {
  const data=Uint8Array.from(atob(get('data').textContent),c=>c.charCodeAt(0));
  get('data').remove();
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
  const payload=new Uint8Array(await new Response(stream).arrayBuffer());
  const cursor=payload.indexOf(10);
  const {rows,versions}=JSON.parse(new TextDecoder().decode(payload.subarray(0,cursor)));
  const pixels=payload.subarray(cursor+1);
  records=rows;
  for(const r of records) {
    r.planes=r.planes.map(offset=>pixels.subarray(offset,offset+r.size*r.size));
    if(r.size===24&&!r.edition)sign.add(new Option(r.title,r.name));
  }
  ['Chrome','Firefox','WebKit'].forEach((name,i)=>addPane(name,versions[i]));
  get('native').onclick=()=>method(false);
  get('stable').onclick=()=>method(true);
  get('next').onclick=()=>{
    const pos=edges.find(p=>p>y*row.size+x)??edges[0];
    move(pos%row.size,(pos/row.size)|0);
  };
  get('reset').onclick=()=>{
    sign.value='ferry';size.value='48 px';edition.value='1';threshold.value='128';
    zoom.checked=source.checked=false;
    get('native').setAttribute('aria-pressed','true');
    get('stable').setAttribute('aria-pressed','false');
    stable=false;choose();
  };
  threshold.oninput=update;
  for(const b of document.querySelectorAll('[data-at]'))b.onclick=()=>{threshold.value=b.dataset.at;update();};
  sign.onchange=size.onchange=edition.onchange=choose;
  zoom.onchange=source.onchange=draw;
  get('csv').onclick=download;
  sign.value='ferry';
  choose();
  get('desk').disabled=get('csv').disabled=false;
}
start();
