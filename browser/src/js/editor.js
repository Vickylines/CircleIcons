// One stroke, including all interpolated cells, is one history entry.
const PixelEditor = (() => {
  const dialog = byId('editor'), board = byId('cells');
  const grid = 24, pitch = board.width/grid;
  const locate=byId('locate-edits'), revert=byId('revert-cell'), changes=[];
  let readTile, base, pixels, done, future, save, starting, pointer, last, refresh;
  let tool = 'ink', cursor = 11*grid+11;
  const copy = canvas => new Uint8Array(Proof.alpha(canvas).buffer);
  const equal = (a,b) => a.every((n,i)=>n===b[i]);
  const clamp = n => Math.max(0,Math.min(grid-1,n));

  function draw() {
    const ctx = board.getContext('2d');
    ctx.fillStyle = '#1c2a30';
    ctx.fillRect(0,0,board.width,board.height);
    ctx.fillStyle = '#fff';
    changes.length=0;
    for (let i=0;i<pixels.length;i++) {
      if (base[i]!==pixels[i]) changes.push(i);
      ctx.globalAlpha = pixels[i]/255;
      ctx.fillRect((i%grid)*pitch, Math.floor(i/grid)*pitch,pitch,pitch);
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#82969380';
    ctx.beginPath();
    for (let i=1;i<grid;i++) {
      const n = i*pitch+.5;
      ctx.moveTo(n,0);ctx.lineTo(n,board.height);
      ctx.moveTo(0,n);ctx.lineTo(board.width,n);
    }
    ctx.stroke();
    const x = cursor%grid, y = Math.floor(cursor/grid);
    ctx.lineWidth = 3;
    ctx.strokeStyle = pixels[cursor]>127 ? '#a73d16' : '#ffd36a';
    ctx.strokeRect(x*pitch+1.5,y*pitch+1.5,pitch-3,pitch-3);
    const count=changes.length, index=changes.indexOf(cursor);
    const prefix=index<0?'共 '+count+' 格':'第 '+(index+1)+' 格，共 '+count+' 格';
    locate.disabled=!count;
    byId('delta-count').textContent=index<0?String(count):(index+1)+'/'+count;
    locate.setAttribute('aria-description',prefix+'。按住 Shift 回到上一处。');
    const current=pixels[cursor], prior=base[cursor];
    revert.disabled=prior===current;
    byId('cursor-hint').textContent='第 '+(y+1)+' 行，第 '+(x+1)+' 列，不透明度'+
      (prior===current?' '+current+' / 255。空格落笔。':'从 '+prior+' 到 '+current+'。');
  }

  function nextEdit(reverse) {
    if (!changes.length) return;
    cursor=reverse ? changes.findLast(i=>i<cursor) ?? changes.at(-1) :
      changes.find(i=>i>cursor) ?? changes[0];
    draw();
    board.focus({preventScroll:true});
  }
  locate.onclick=e=>nextEdit(e.shiftKey);

  function inspect() {
    cancelAnimationFrame(refresh);
    refresh = requestAnimationFrame(()=>{
      const result = readTile(pixels);
      for (const key of ['edit-small','edit-large']) {
        const ctx = byId(key).getContext('2d');
        ctx.clearRect(0,0,grid,grid);
        ctx.drawImage(result.image,0,0);
      }
      byId('pixel-stats').textContent = result.parts+' 段笔画，'+result.holes+' 个孔洞。'
        + (result.intact?'轮廓吻合。':result.mismatches+' 处轮廓差异，'+result.thin+' 格细线缺口。');
    });
  }

  function history() {
    byId('pixel-undo').disabled = !done.length;
    byId('pixel-redo').disabled = !future.length;
    byId('use-pixels').disabled = equal(pixels,starting);
  }

  function commit(before) {
    if (equal(before,pixels)) return;
    done.push(before);
    if (done.length>80) done.shift();
    future.length = 0;
    history();
  }

  function go(from,to) {
    if (!from.length || pointer) return;
    to.push(pixels);
    pixels = from.pop();
    draw();
    inspect();
    history();
  }

  function paint(i,brush=tool) {
    pixels[i] = brush==='reset' ? base[i] : brush==='ink' ? 255 : 0;
  }

  function mark(brush) {
    const before = pixels.slice();
    paint(cursor,brush);
    commit(before);
    draw();
    inspect();
  }

  revert.onclick=()=>{
    mark('reset');
    board.focus({preventScroll:true});
  };

  function point(e) {
    const b = board.getBoundingClientRect();
    return clamp(Math.floor(grid*(e.clientY-b.top)/b.height))*grid
      +clamp(Math.floor(grid*(e.clientX-b.left)/b.width));
  }

  function stroke(i) {
    const x = last%grid, y = Math.floor(last/grid);
    const dx = i%grid-x, dy = Math.floor(i/grid)-y;
    const steps = Math.max(Math.abs(dx),Math.abs(dy),1);
    for (let k=1;k<=steps;k++) {
      paint(Math.round(y+dy*k/steps)*grid + Math.round(x+dx*k/steps));
    }
    last = cursor = i;
    draw();
    inspect();
  }

  board.onpointerdown = e=>{
    if (e.button || pointer) return;
    board.focus({preventScroll:true});
    board.setPointerCapture(e.pointerId);
    pointer = {id:e.pointerId,before:pixels.slice()};
    last = point(e);
    stroke(last);
  };
  board.onpointermove = e=>{
    if (pointer?.id===e.pointerId && point(e)!==last) stroke(point(e));
  };
  board.onpointerup = e=>{
    if (pointer?.id!==e.pointerId) return;
    stroke(point(e));
    commit(pointer.before);
    pointer = null;
  };
  board.onlostpointercapture = board.onpointercancel = e=>{
    if (pointer?.id!==e.pointerId) return;
    pixels = pointer.before;
    pointer = null;
    draw();inspect();history();
  };
  dialog.onkeydown = e=>{
    if (pointer) return;
    if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z') {
      e.preventDefault();
      if(e.shiftKey) go(future,done); else go(done,future);
      return;
    }
    if (e.target!==board) return;
    const x = cursor%grid, y = Math.floor(cursor/grid);
    switch(e.key) {
      case '[': case ']': e.preventDefault(); nextEdit(e.key==='['); return;
      case 'Home': cursor=e.ctrlKey?0:y*grid; break;
      case 'End': cursor=e.ctrlKey?pixels.length-1:(y+1)*grid-1; break;
      case 'ArrowLeft': cursor=y*grid+clamp(x-1); break;
      case 'ArrowRight': cursor=y*grid+clamp(x+1); break;
      case 'ArrowUp': cursor=clamp(y-1)*grid+x; break;
      case 'ArrowDown': cursor=clamp(y+1)*grid+x; break;
      case 'Backspace': case ' ': case 'Enter':
        e.preventDefault();
        if (!e.repeat) mark(e.key==='Backspace'?'reset':tool);
        return;
      default:return;
    }
    e.preventDefault();
    draw();
  };
  for (const b of byId('brush').querySelectorAll('button')) {
    b.onclick=()=>{tool=b.dataset.key;select('brush',tool);};
  }
  byId('pixel-undo').onclick=()=>go(done,future);
  byId('pixel-redo').onclick=()=>go(future,done);
  byId('cancel-pixels').onclick=()=>dialog.close();
  byId('use-pixels').onclick=()=>{
    save(readTile(pixels));
    dialog.close();
  };
  dialog.onclose=()=>{
    if (dialog.open) return;
    cancelAnimationFrame(refresh);
    pointer = readTile = save = null;
  };

  function open(item,onSave) {
    readTile = Proof.editor(item);
    save = onSave;
    tool = 'ink';
    select('brush',tool);
    cursor = 11*grid+11;
    done = [];future = [];
    base = copy(item.glyph.before.image);
    starting = copy(Proof.active(item).image);
    pixels = starting.slice();
    dialog.showModal();
    board.focus({preventScroll:true});
    draw();inspect();history();
  }
  return {open};
})();
