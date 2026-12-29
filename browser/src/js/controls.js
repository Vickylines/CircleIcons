const samples={
  paper:["折纸","从方块中找回折纸飞机","橙色和蓝色的 RGB 总和都是 411。分开比较三个颜色通道，就能从蓝色底板中提取橙色折翼。"],
  orbit:["星环","保留渐变和镂空","从四条边缘采样，估计底板的渐变方向。环内恢复透明，桌面图标保留原来的紫色渐变。"],
  cloud:["晴云","给白色图案一个深色底板","白云本身带有透明轮廓。桌面使用深色衬底，状态栏保留原有的透明度。"],
  flower:["山茶","留白中的花瓣","先找出图标的有效边界，再估计底色。通知中的花朵沿用原图的位置，桌面图标居中排列。"],
  ticket:["车票","保留长宽比","长边决定桌面缩放比例，票根两侧的缺口都能保留。状态栏呈现票面上的字线和虚线。"],
  film:["胶片","黑底和白底之间","白底黑框转成透明轮廓。切换日间和夜间，观察胶片的齿孔和画格。"]
};
const tones={dark:["#1c2a30","#f5fff9"],light:["#fafbf8","#112524"],tint:["#48447b","#ffd998"]};
const byId=id=>document.getElementById(id);

let revision = 0, current, mask = 'round';
const apertures = Promise.all([Studio.load(images.paper.round), Studio.load(images.paper.launcher)])
  .then(([round, launcher]) => ({ round, launcher }));
const sourceUrl = image => image.src || image.toDataURL('image/png');

function paint(canvas,image) {
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.clearRect(0,0,256,256);
  ctx.drawImage(image,0,0,256,256);
  ctx.globalCompositeOperation='source-in';
  ctx.fillStyle=byId('colour').value;
  ctx.fillRect(0,0,256,256);
  ctx.globalCompositeOperation='source-over';
  const pixels=ctx.getImageData(0,0,256,256).data;
  let alpha=0;
  for(let i=3;i<pixels.length;i+=4) alpha+=pixels[i];
  return Math.round(100*alpha/(65536*255))+'%';
}

function renderStatus() {
  if (!current) return;
  const before = paint(byId('before'), current.source);
  const after = paint(byId('after'), current.mark);
  byId('metric').value = before + ' → ' + after;
}

function renderLauncher() {
  if (!current) return;
  const { key, plan, masks, android } = current;
  const scale = Number(byId('ratio').value);
  byId('ratioText').value = scale + '%';
  current.foreground = plan.foreground(scale / 100);
  byId('foreground').src = sourceUrl(current.foreground);
  current.desktop = android && scale === 100
    ? android[mask]
    : Studio.desktop(plan.background, current.foreground, masks[mask]);
  const url = sourceUrl(current.desktop);
  byId('output').src = url;
  byId('shape').textContent = mask === 'round' ? '圆形预览' : '系统蒙版';
  byId('desktop').href = url;
  byId('desktop').download = 'circleicons-' + key + '-' + mask + '.png';
  byId('origin').textContent = android && scale === 100 ? 'Android 渲染样本' : '本机实时预览';
}

function select(group,value) {
  for(const item of byId(group).querySelectorAll('button'))
    item.setAttribute('aria-pressed',item.dataset.key===value);
}

function display(state) {
  current = state;
  const { key, source, plan, mark, title, description } = state;
  select('samples', key);
  byId('name').textContent = title;
  byId('explain').textContent = description;
  byId('input').src = sourceUrl(source);
  byId('background').src = sourceUrl(plan.background);
  byId('glyph').href = sourceUrl(mark);
  byId('glyph').download = 'circleicons-' + key + '-notification.png';
  byId('ratio').value = 100;
  byId('ratio').disabled = plan.emptyMark;
  byId('reset').disabled = plan.emptyMark;
  byId('message').textContent = '';
  byId('pickLabel').textContent = key === 'custom' ? '更换图片' : '打开图片，或拖到这里';
  byId('bundle').disabled = byId('check-this').disabled = false;
  renderLauncher();
  renderStatus();
}

async function loadPreset(key) {
  const urls = images[key];
  const [source, round, launcher, mark, masks] = await Promise.all([
    Studio.load(urls.source), Studio.load(urls.round), Studio.load(urls.launcher), Studio.load(urls.glyph), apertures,
  ]);
  const [label, title, description] = samples[key];
  return { key, source, plan: Studio.arrange(source), mark, masks, android: { round, launcher }, title, label, description };
}

async function preset(key) {
  const id = ++revision;
  const entry = await loadPreset(key);
  if (id === revision) display(entry);
}

const fillText = {
  ALPHA: '按原图明暗选择衬底，居中放置有效图案。',
  SOLID: '从四周向内剥离相连的底色，保留图案内部的细节。',
  GRADIENT: '从四条边拟合渐变，延展到桌面图标的底板。',
};
const modeText = {
  KEEP: '状态栏沿用原图透明度。',
  MASK: '状态栏按颜色差异提取轮廓。',
  MONOCHROME: '底色变化较大，状态栏根据明暗对比生成单色图形。',
};

async function importFixedIcon(file) {
  const [{source,dimensions},masks]=await Promise.all([FixedPreview.read(file),apertures]);
  return FixedPreview.icon(source,dimensions,masks,file.name||'本机图片');
}

async function importIcon(file) {
  const [{ source, dimensions }, masks] = await Promise.all([Studio.read(file), apertures]);
  return customIcon(source,dimensions,masks,file.name || '本机图片');
}

function customIcon(source,dimensions,masks,title) {
  const plan = Studio.arrange(source);
  const { mode, mark } = Studio.glyph(source, plan);
  const detail = plan.emptyMark ? '整张图是同一种底色。试试带有图案或透明留白的图标。'
    : fillText[plan.fill] + modeText[mode];
  return {key:'custom', source, plan, mark, masks, title, label:title, dimensions,
    description:dimensions + ' 像素。' + detail};
}

async function openFile(file) {
  if (!file) return;
  const id = ++revision;
  byId('message').textContent = '正在打开图片…';
  try {
    const entry = await importIcon(file);
    if (id === revision) display(entry);
  } catch (error) {
    if (id === revision) byId('message').textContent = error.message;
  }
}

function toggleLayers() {
  const show = byId('layers').hidden;
  byId('stack').setAttribute('aria-pressed', String(show));
  byId('stack').textContent = show ? '看原图' : '看图层';
  byId('left').classList.toggle('split', show);
  byId('layers').hidden = byId('adjustments').hidden = !show;
}

function openFiles(files) {
  if (!files.length) return;
  if (Array.from(files).some(file=>/\.circleicons$/i.test(file.name))) Batch.openWork(files);
  else if (files.length>1 || !byId('batch').hidden) Batch.add(Array.from(files));
  else openFile(files[0]);
}

byId('choose').onclick = () => byId('file').click();
byId('file').onchange = event => {
  const files = Array.from(event.target.files);
  event.target.value = '';
  openFiles(files);
};
for (const type of ['dragenter', 'dragover', 'dragleave', 'drop']) {
  document.addEventListener(type, event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (type === 'dragleave' && event.relatedTarget) return;
    document.body.classList.toggle('dropping', type === 'dragenter' || type === 'dragover');
    if (type === 'drop') openFiles(event.dataTransfer.files);
  });
}
document.addEventListener('paste', event => {
  const files = event.clipboardData?.files;
  if (!files?.length) return;
  event.preventDefault();
  openFiles(files);
});
byId('stack').onclick = toggleLayers;
byId('ratio').oninput = renderLauncher;
byId('reset').onclick = () => { byId('ratio').value = 100; renderLauncher(); };
byId('bundle').onclick = () => {
  const archive = Resources.build({ ...current, background: current.plan.background });
  const url = URL.createObjectURL(archive);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'circleicons-' + current.key + '-android.zip';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};

for(const [id,[title]] of Object.entries(samples)){
  const button=document.createElement('button'), image=document.createElement('img');
  button.className='sample';button.dataset.key=id;
  image.src=images[id].source;image.alt='';
  button.append(image,title);
  button.onclick=()=>preset(id);
  byId('samples').append(button);
}
for(const button of byId('masks').querySelectorAll('button'))button.onclick=()=>{
  mask=button.dataset.key;select('masks',mask);renderLauncher();
};
for(const button of byId('tones').querySelectorAll('button'))button.onclick=()=>{
  const id=button.dataset.key,[bg,fg]=tones[id];
  select('tones',id);
  byId('status').style.setProperty('--bg',bg);
  byId('status').style.setProperty('--ink',fg);
  byId('colour').value=fg;
  renderStatus();
};
byId('colour').oninput=()=>renderStatus();
byId('size').onchange=e=>byId('status').classList.toggle('small',e.target.checked);
document.querySelectorAll('#samples, .switch[role=group]').forEach(group=>group.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();
  const controls=[...group.querySelectorAll('button:not(:disabled)')];
  if (!controls.length) return;
  const index=(controls.indexOf(e.target)+(e.key==='ArrowLeft'?-1:1)+controls.length)%controls.length;
  controls[index].focus();controls[index].click();
});
preset('paper');
