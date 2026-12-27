// Inspect the actual export rasters. The orange overlay belongs only on the map.
const PixelInspector = (() => {
  const dialog = byId('pixel-inspector'), map = byId('pixel-map'), mask = byId('pixel-mask');
  const before = byId('pixel-before'), after = byId('pixel-after');
  const previous = byId('pixel-prev'), next = byId('pixel-next'), count = byId('pixel-region');
  const apply = byId('pixel-apply'), cells = 11, unit = 32;
  const clamp = (value,max) => Math.max(0,Math.min(value,max));
  let side, original, candidate, flags, points, region, x, y, left, top, label;

  function overview() {
    const ctx = map.getContext('2d'), step = map.width/side;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0,0,map.width,map.height);
    ctx.drawImage(byId('project-before'),0,0,map.width,map.height);
    ctx.lineWidth = map.width/55;
    ctx.strokeStyle = '#64dfb7';
    ctx.strokeRect(left*step,top*step,cells*step,cells*step);
  }

  function crop(canvas,alpha) {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1c2a30';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = 'white';
    for (let row=0;row<cells;row++) {
      const offset = (top+row)*side+left;
      for (let col=0;col<cells;col++) {
        const a = alpha[offset+col]&255;
        ctx.globalAlpha = mask.checked ? Number(a>=128) : a/255;
        ctx.fillRect(col*unit,row*unit,unit,unit);
      }
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#8aa6ab50';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i=1;i<cells;i++) {
      const p = unit*i;
      ctx.moveTo(0,p);
      ctx.lineTo(canvas.width,p);
      ctx.moveTo(p,0);
      ctx.lineTo(p,canvas.height);
    }
    ctx.stroke();
    const col = (x-left)*unit, row = (y-top)*unit;
    ctx.strokeStyle = '#132e2b';
    ctx.lineWidth = 8;
    ctx.strokeRect(col+1,row+1,unit-2,unit-2);
    ctx.strokeStyle = '#ffb454';
    ctx.lineWidth = 4;
    ctx.strokeRect(col+1,row+1,unit-2,unit-2);
  }

  function reason(i) {
    if (flags[i]&8) return '细线缺口';
    if (flags[i]&1) return '笔画合并或消失';
    if (flags[i]&2) return '孔洞合并或闭合';
    if (flags[i]&4) return '多出的轮廓';
    if ((original[i]^candidate[i])&128) return '轮廓边缘变化';
    return original[i]===candidate[i] ? '不透明度相同' : '不透明度变化';
  }

  function show() {
    const index = y*side+x, n = points.length;
    const position = 'X '+x+'   Y '+y;
    const oldValue = '原图 '+(original[index]&255)+' / 255';
    const newValue = label+' '+(candidate[index]&255)+' / 255';
    byId('pixel-coords').textContent = position;
    byId('pixel-reason').textContent = reason(index);
    byId('pixel-old').textContent = oldValue;
    byId('pixel-new').textContent = newValue;
    before.setAttribute('aria-label',position+'，'+oldValue);
    after.setAttribute('aria-label',position+'，'+newValue);
    const locate = n>0 && points[region]!==index;
    byId('pixel-help').hidden = n===1 && locate;
    previous.hidden = count.hidden = n<2 || locate;
    next.hidden = n<2 && !locate;
    next.textContent = locate ? '定位差异' : '下一处';
    count.textContent = n ? (region+1)+' / '+n : '';
    overview();
    crop(before,original);
    crop(after,candidate);
  }

  function select(col,row,center) {
    x = clamp(col,side-1);
    y = clamp(row,side-1);
    if (center || x<left || x>=left+cells || y<top || y>=top+cells) {
      left = clamp(x-Math.floor(cells/2),side-cells);
      top = clamp(y-Math.floor(cells/2),side-cells);
    }
    show();
  }

  function jump(delta) {
    if (!points.length) return select(side/2,side/2,true);
    region = (region+points.length+delta)%points.length;
    const i = points[region];
    select(i%side,Math.floor(i/side),true);
  }

  function navigate() {
    jump(points[region]===y*side+x ? 1 : 0);
  }

  const moves = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  for (const canvas of [map,before,after]) {
    const full = canvas===map;
    function point(event) {
      const box = canvas.getBoundingClientRect(), n = full ? side : cells;
      const col = clamp(Math.floor((event.clientX-box.left)*n/box.width),n-1);
      const row = clamp(Math.floor((event.clientY-box.top)*n/box.height),n-1);
      select(full ? col : left+col,full ? row : top+row,full);
    }
    // This drag selects a pixel. A native fling would swallow the next tap.
    canvas.addEventListener('touchmove',event=>event.preventDefault(),{passive:false});
    canvas.onpointerdown = event=>{
      if (!event.isPrimary || event.button!==0) return;
      canvas.setPointerCapture(event.pointerId);
      point(event);
    };
    canvas.onpointermove = event=>{
      if (canvas.hasPointerCapture(event.pointerId)) point(event);
    };
    canvas.onkeydown = event=>{
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const move = moves[event.key];
      if (move) select(x+move[0],y+move[1],full);
      else if (event.key==='Enter' || event.key===' ') navigate();
      else return;
      event.preventDefault();
    };
    canvas.onclick = event=>{ if (event.detail===0) navigate(); };
  }
  mask.onchange = show;
  previous.onclick = ()=>jump(-1);
  next.onclick = navigate;
  byId('pixel-close').onclick = ()=>dialog.close();
  dialog.onclose = ()=>{
    if (dialog.open) return;
    original = candidate = flags = points = null;
  };

  function open(tile,use) {
    const {proof,manual,picked} = tile;
    original = Proof.alpha(proof.before.image);
    candidate = Proof.alpha((manual || proof.after).image);
    flags = proof.before.flags;
    if (manual) {
      flags = flags.slice();
      for (let i=0;i<flags.length;i++) if (original[i]!==candidate[i]) flags[i] |= 16;
    }
    const indices = new Int32Array(flags.length);
    const n = locateRegions(flags,original,candidate,indices);
    points = indices.subarray(0,n);
    region = 0;
    side = proof.before.image.width;
    label = manual ? '手调' : picked ? '已采用' : '预览';
    map.width = map.height = side*6;
    before.width = before.height = after.width = after.height = cells*unit;
    mask.checked = false;
    byId('pixel-title').textContent = '像素对照   '+side+' px';
    apply.hidden = use.hidden;
    apply.textContent = (picked ? '撤回 ' : '采用 ')+side+' px 修正';
    apply.onclick = ()=>{
      dialog.close();
      use.click();
    };
    const help = byId('pixel-help');
    if (n>1) dialog.querySelector('.pixel-info').append(help);
    else dialog.querySelector('.pixel-nav').prepend(help);
    jump(0);
    // Let the modal restore its opener before the next edit starts.
    byId('project-zoom').focus({preventScroll:true});
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  return {open};
})();
