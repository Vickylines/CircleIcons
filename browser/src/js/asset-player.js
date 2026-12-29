const AssetPlayer = (() => {
  function events(data,noun) {
    const words=[];
    if(data.lost) words.push('消失 '+data.lost+' 处');
    if(data.new) words.push('新增 '+data.new+' 处');
    if(data.split) words.push('分开 '+data.split+' 处');
    if(data.joined) words.push('相连 '+data.joined+' 处');
    return noun+' '+data.before+' → '+data.after+(words.length?'（'+words.join('，')+'）':'');
  }

  function explain(row) {
    if(row.kind==='added') return '新版新增了这份资源。';
    if(row.kind==='removed') return '新版移除了这份资源。请检查原来引用它的位置。';
    if(row.kind==='same') return '文件逐字节相同。';
    if(row.kind==='xml') return '两版配置文件内容有变化。请在项目中核对自适应图层的引用。';
    if(row.kind==='encoded') return 'PNG 文件有差异，参与绘制的像素相同。';
    const words=[row.changed+' 格变化'];
    if(row.strokes) {
      if(row.strokes.before||row.strokes.after) words.push(events(row.strokes,'笔画'));
      if(row.holes.before||row.holes.after) words.push(events(row.holes,'孔洞'));
    }
    else if(row.lit+row.dim) words.push((row.lit+row.dim)+' 格越过阈值 128');
    return words.join('，')+'。';
  }

  function mount(root,data) {
    const {row,images,role,kind,mask}=data;
    const find=name=>root.querySelector('[data-d="'+name+'"]');
    const panes=Array.from(root.querySelectorAll('figure'));
    const {peak,size}=row;
    root.querySelector('.delta-heading :is(h2,h3)').textContent=row.name+'   '+role+(size?' '+size+' px':'')+'   '+row.density;
    find('status').textContent=kind;
    find('path').textContent=row.path;
    find('reading').textContent=explain(row);
    if(!size) {find('graphs').hidden=true;return;}
    const [a,b]=images;
    let x=peak?.x??(size>>1), y=peak?.y??(size>>1);
    const zoom=find('zoom'),light=find('light'),locate=find('locate');
    let side,startX,startY;
    const canvases=[];
    for(const [index,pane] of panes.entries()) {
      const image=images[index];
      if(index===2 && !peak || index!==2 && !image) {pane.hidden=true;continue;}
      const src=document.createElement('canvas');
      src.width=src.height=size;
      const ctx=src.getContext('2d'), surface=ctx.createImageData(size,size);
      const pixels=surface.data;
      if(image) {
        pixels.set(image);
        if(mask) for(let i=0;i<pixels.length;i+=4)
          pixels[i]=pixels[i+1]=pixels[i+2]=255;
      } else {
        for(let i=0;i<a.length;i+=4) {
          if(a[i+3]!==b[i+3]) pixels.set(a[i+3]<b[i+3]?[140,244,207,255]:[255,175,104,255],i);
          else if(!mask && a[i+3] && (a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])) pixels.set([197,172,255,255],i);
          else pixels.set([211,231,231,a[i+3]*.23],i);
        }
      }
      ctx.putImageData(surface,0,0);
      const dest=pane.querySelector('canvas'), marker=pane.querySelector('i');
      canvases.push({dest,marker,src,index});
      dest.onclick=event=>{
        if(!event.detail) {zoom.checked=!zoom.checked;draw();return;}
        const box=dest.getBoundingClientRect();
        move(startX+Math.floor((event.clientX-box.left)*side/box.width),
          startY+Math.floor((event.clientY-box.top)*side/box.height));
      };
      dest.onkeydown=event=>{
        if(event.altKey||event.metaKey||event.ctrlKey)return;
        const step=event.shiftKey?8:1;
        const key={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[event.key];
        if(key) {
          event.preventDefault();move(x+key[0],y+key[1]);
        } else if(['Enter',' '].includes(event.key)) {
          event.preventDefault();zoom.checked=!zoom.checked;draw();
        }
      };
    }
    const clamp=(n,maximum)=>Math.max(0,Math.min(maximum,n));
    function move(u,v) {
      x=clamp(u,size-1);y=clamp(v,size-1);
      draw();
    }
    function reset() {move(peak.x,peak.y);}
    locate.hidden=!peak;
    locate.onclick=reset;
    const legend=find('legend');
    legend.hidden=!peak;
    if(peak) {
      const words=[];
      if(row.gain) words.push('绿色标出加深的 '+row.gain+' 格');
      if(row.loss) words.push('橙色标出变淡的 '+row.loss+' 格');
      if(row.changed!==row.gain+row.loss) words.push('紫色标出换色的 '+(row.changed-row.gain-row.loss)+' 格');
      legend.textContent=words.join('，')+'。';
    }
    function read(p,i) {
      if(!p) return '无';
      if(mask) return String(p[i+3]);
      return '#'+Array.from(p.subarray(i,i+4),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
    }
    function draw() {
      side=zoom.checked?Math.min(size,9):size;
      startX=clamp(x-(side>>1),size-side);startY=clamp(y-(side>>1),size-side);
      for(const {src,dest,marker,index} of canvases) {
        dest.width=dest.height=side;
        const ctx=dest.getContext('2d');
        ctx.drawImage(src,startX,startY,side,side,0,0,side,side);
        if(mask && light.checked && index!==2) {
          ctx.globalCompositeOperation='source-in';
          ctx.fillStyle='#193438';ctx.fillRect(0,0,side,side);
        }
        dest.closest('figure').classList.toggle('delta-light',light.checked&&index!==2);
        marker.hidden=false;
        marker.style.left=(x-startX+.5)*100/side+'%';
        marker.style.top=(y-startY+.5)*100/side+'%';
        marker.style.width=Math.max(2,100/side)+'%';
      }
      const i=(y*size+x)*4;
      const position=document.createElement('span'), value=document.createElement('span');
      position.textContent='第 '+(y+1)+' 行，第 '+(x+1)+' 列';
      value.textContent=(mask?'不透明度 ':'RGBA ')+read(a,i)+' → '+read(b,i);
      find('cell').replaceChildren(position,' ',value);
    }
    zoom.onchange=light.onchange=draw;
    if(data.view) {
      zoom.checked=data.view.zoom;light.checked=data.view.light;
      x=data.view.x;y=data.view.y;
    }
    draw();
    return ()=>({zoom:zoom.checked,light:light.checked,x,y});
  }
  return {mount};
})();
