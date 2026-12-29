const ContourView = (() => {
  const dialog=byId('profile'), view=byId('profile-view'), picker=byId('profile-size');
  const sample=byId('profile-sample'), form=byId('profile-form');
  let current,row,release;
  view.append(form.content.cloneNode(true));

  function measure(alpha,side) {
    const values=new Int32Array(510);
    contourProfile(alpha,side,values);
    return values;
  }

  function project() {
    const side=Number(picker.value);
    const {proof,manual}=ProjectPack.tile(row,side);
    const label=manual?'手工调整':proof.delta?'修正缩图':'保留缩图';
    const alpha=[row.item.master,Proof.alpha(proof.before.image),Proof.alpha((manual || proof.after).image)];
    return {label,side,alpha};
  }

  // Match the centre samples and 2x2 coverage grid in ContourRepairTest.
  function diamond(side,grid) {
    const scale=24/(side*grid), result=new Int8Array(side*side);
    for (let y=0;y<side;y++) for (let x=0;x<side;x++) {
      let hits=0;
      for (let p=0;p<grid;p++) for (let q=0;q<grid;q++) {
        const offset=Math.abs((x*grid+p+.5)*scale-12)+Math.abs((y*grid+q+.5)*scale-12-.21);
        if (offset<10 && (offset>=8.32 || offset<=6.92)) hits++;
      }
      result[y*side+x]=Math.round(255*hits/(grid*grid));
    }
    return result;
  }

  function example() {
    const master=diamond(256,2), before=diamond(24,1), after=before.slice();
    reviewGlyph(master)(after,new Int8Array(2*after.length),new Int32Array(17));
    return {label:'修正缩图',side:24,alpha:[master,before,after]};
  }

  function render(demo,level) {
    sample.setAttribute('aria-pressed',String(demo));
    sample.textContent=demo?'返回图标':'菱窗示例';
    picker.hidden=demo;
    byId('profile-name').textContent=demo?'菱窗，24 px。试试在 115 和 116 之间切换。':row.item.label;
    current=demo?example():project();
    const {alpha,side}=current;
    current.series=alpha.map(mask=>measure(mask,side));
    ContourPlayer.mount(view,current,level);
  }

  function csv({series,side,label}) {
    const titles=['原稿 256 px','原始缩图 '+side+' px',label+' '+side+' px'];
    const header=['不透明度阈值',...titles.flatMap(title=>[title+' 笔画',title+' 孔洞'])];
    const data=[header.join(',')];
    for (let n=1;n<=255;n++) {
      const i=(n-1)*2;
      data.push([n,...series.flatMap(s=>[s[i],s[i+1]])].join(','));
    }
    return new Blob(['\ufeff',data.join('\r\n'),'\r\n'],{type:'text/csv;charset=utf-8'});
  }

  function encode(values) {
    let binary='';
    for (let i=0;i<values.length;i+=8192)
      binary+=String.fromCharCode(...new Uint8Array(values.buffer,values.byteOffset+i,Math.min(8192,values.length-i)));
    return btoa(binary);
  }

  // Export only static UI, counts, and alpha. In particular, keep file names,
  // project choices and other sources out of the standalone document.
  function report({alpha,series,side,label},level) {
    const payload=JSON.stringify({label,level,series:series.map(s=>Array.from(s)),alpha:alpha.map(encode)});
    return new Blob([`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>轮廓变化 ${side} px | CircleIcons</title>
<style>${byId('profile-style').textContent}</style>
</head>
<body class="contour-page">
<main>
<h1>轮廓变化 <span>${side} px</span></h1>
${form.innerHTML}
</main>
<script>
${byId('profile-player').textContent}
const data=${payload};
data.alpha=data.alpha.map(s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)));
ContourPlayer.mount(document.querySelector('main'),data,data.level);
</script>
</body>
</html>`],{type:'text/html;charset=utf-8'});
  }

  function open(target,side,download) {
    row=target;
    release=download;
    picker.value=side;
    render(false,128);
    dialog.showModal();
    dialog.scrollTop=0;
  }

  for (const {size,label} of Proof.steps) picker.add(new Option(size+' px  '+label,String(size)));
  picker.onchange=()=>render(false,byId('profile-level').valueAsNumber);
  sample.onclick=()=>render(sample.getAttribute('aria-pressed')==='false',128);
  byId('profile-csv').onclick=()=>release(csv(current),'circleicons-contour-'+current.side+'.csv');
  byId('profile-share').onclick=()=>release(report(current,byId('profile-level').valueAsNumber),
    'circleicons-contour-'+current.side+'.html');
  byId('profile-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if (dialog.open) return;
    row=current=release=null;
    byId('profile-name').textContent='';
    view.replaceChildren(form.content.cloneNode(true));
  });
  return {open};
})();
