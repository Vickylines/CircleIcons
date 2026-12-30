const Batch = (() => {
  const limit = 24;
  const queue = byId('items');
  const collect = byId('collect'), filter = byId('attention');
  const nextPaint = () => new Promise(resolve=>requestAnimationFrame(resolve));
  let items = [], currentItem, undoGroup;
  let samplesOnly = false, busy = false, cancelled = false;

  function message(text,problem=false) {
    const p = byId('batch-message');
    p.classList.toggle('issue',problem);
    p.textContent = text;
  }

  function page(mode) {
    byId('single').hidden = byId('bundle').hidden = mode==='many';
    byId('batch').hidden = byId('exports').hidden = mode==='one';
    document.body.classList.toggle('checking',mode==='many');
    select('views',mode);
  }

  function working(on) {
    busy = on;
    cancelled = false;
    byId('batch').inert = on;
    byId('batch').setAttribute('aria-busy',on);
    byId('bundle-all').textContent = on ? '取消操作' : '按图分包';
    byId('project-start').hidden = on;
    byId('bundle-all').disabled = !on && !items.length;
    byId('views').inert = on;
  }

  function warnings(item) {
    const c = item.current;
    const list = [];
    if (item.strip) list.push('图案过窄');
    if (!c.ink) list.push('仅底板');
    if (c.clipped) list.push('有裁切');
    else if (c.outside) list.push('超出安全区');
    if (!Proof.active(item).intact) list.push('轮廓差异');
    return list;
  }

  const modified = item => item.manual || item.repairs.size || ProjectPack.renamed(item) || item.current.scale!==item.initial.scale
    || item.current.mask!==item.initial.mask;
  const editedSamples = () => items.some(modified) || ReviewView.hasChoices();
  const adjustable = item => item.suggestion.scale<item.current.scale ||
    (item.glyph.delta && !item.repairs.has(24) && !item.manual);

  function list() {
    const n = items.filter(i=>warnings(i).length).length;
    byId('summary').textContent = items.length+' 张，'+n+' 张有提示';
    if (!n) filter.checked = false;
    filter.disabled = !n;
    byId('fix-all').textContent = undoGroup ? '撤销整组' : '整组修正';
    byId('fix-all').disabled = !undoGroup && !items.some(adjustable);
    byId('table').disabled = !items.length;
    byId('workspace-save').disabled = !items.length;
    byId('bundle-all').disabled = !busy && !items.length;
    byId('project-start').disabled = !items.length;
    byId('samples-back').disabled = samplesOnly && !items.some(modified);
    collect.disabled = !samplesOnly && items.length===limit;
    byId('remove-item').hidden = samplesOnly;
    const visible = filter.checked ? items.filter(i=>warnings(i).length) : items;
    if (!visible.includes(currentItem)) currentItem = visible[0];
    const previous = [queue.scrollTop,queue.scrollLeft];
    queue.replaceChildren();
    for (const entry of visible) {
      const issues = warnings(entry);
      const row = document.createElement('button');
      row.type='button';
      row.dataset.key = entry.key;
      row.setAttribute('aria-pressed',String(entry===currentItem));
      row.className = issues.length ? 'review' : '';
      const image = document.createElement('img'), title = document.createElement('strong');
      const content = document.createElement('span'), status = document.createElement('small');
      image.src = entry.thumb;
      image.alt = '';
      title.textContent = entry.label;
      title.title = entry.label;
      content.append(title,status);
      status.textContent = (entry.fixed?'固定采样，':'')+(issues.length ? issues.join('，') : modified(entry)?'已调整':'轮廓吻合');
      const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 24 24');
      svg.setAttribute('aria-hidden','true');
      const path = document.createElementNS(svg.namespaceURI,'path');
      path.setAttribute('d',issues.length
        ? 'M12 8v5m0 3v.2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0'
        : 'M5 12l4 4L19 6');
      path.setAttribute('fill','none');
      path.setAttribute('stroke','currentColor');
      path.setAttribute('stroke-linecap','round');
      path.setAttribute('stroke-width','1.8');
      svg.append(path);
      row.append(image,content,svg);
      row.onclick=()=>{
        currentItem=entry;
        for (const b of queue.children) b.setAttribute('aria-pressed',String(row===b));
        focusItem();
        row.scrollIntoView({block:'nearest',inline:'nearest'});
      };
      queue.append(row);
    }
    queue.scrollTop=previous[0];queue.scrollLeft=previous[1];
    revealSelection();
    byId('batch-zero').hidden=!!currentItem;
    byId('focus').hidden=!currentItem;
  }

  function revealSelection() {
    const active = queue.querySelector('[aria-pressed="true"]');
    if (active) {
      if (queue.scrollWidth>queue.clientWidth+3) {
        const rect=active.getBoundingClientRect(), box=queue.getBoundingClientRect();
        if (rect.left<box.left || rect.right>box.right) queue.scrollLeft+=rect.left-box.left;
      } else if (queue.scrollHeight>queue.clientHeight+3) {
        const rect=active.getBoundingClientRect(), box=queue.getBoundingClientRect();
        if (rect.top<box.top || rect.bottom>box.bottom) queue.scrollTop+=rect.top-box.top;
      }
    }
  }
  new ResizeObserver(revealSelection).observe(queue);

  function focusItem(check) {
    if (!currentItem) return;
    const item=currentItem, c=item.current;
    stripReview(item);
    byId('asset-name').textContent=item.label;
    const sizes = [...item.repairs].filter(size=>!(size===24 && item.manual)).sort((a,b)=>a-b);
    const via = [item.manual && '已采用手动调整', sizes.length && (sizes.length===5?'已修正五档通知图标':
      '已修正 '+sizes.join('、')+' px')].filter(Boolean).join('，') || '导出原始缩图';
    byId('asset-status').textContent=(item.dimensions || 'Android 样例')+(item.fixed?'，固定采样':'')+'，'+via;
    byId('reset-item').disabled=!modified(item);
    ProofView.launcher(item,check || Proof.measure(item,c.scale,c.mask));
    ProofView.estimate(item);
    ProofView.notification(item);
  }

  function refresh(check) {
    const old = currentItem;
    list();
    focusItem(old===currentItem?check:null);
  }

  const strip=byId('strip-review'), duplicate=byId('strip-add');
  let alternative,original;
  function stripReview(item) {
    strip.hidden=!item.strip;
    duplicate.disabled=items.length>=limit;
    if(item===original) return;
    original=item;
    alternative=null;
    strip.open=false;
    if(item.strip) byId('strip-summary').textContent=
      '图案短边只有 '+item.strip.short+' px，查看加宽前后的效果';
  }
  function drawStrip() {
    if(alternative)return;
    alternative=entry(FixedPreview.widen(original));
    const captions=['原宽','加宽'];
    strip.querySelectorAll('figure').forEach((figure,i)=>{
      const tile=[original,alternative][i].glyph.before.image;
      const ctx=figure.querySelector('canvas').getContext('2d');
      ctx.clearRect(0,0,24,24);
      ctx.drawImage(tile,0,0);
      const peak=Math.max(...new Uint8Array(Proof.alpha(tile).buffer));
      figure.querySelector('figcaption').textContent=captions[i]+' '+peak+'/255';
    });
  }
  // Details dispatches toggle on a later task. Paint before the summary
  // opens so that the first frame already shows the selected artwork.
  byId('strip-summary').onclick=drawStrip;
  strip.ontoggle=()=>{if(strip.open)drawStrip();};
  duplicate.onclick=()=>{
    const index=items.indexOf(original)+1;
    items.splice(index,0,alternative);
    restart(items,false,index);
    message('加宽副本已放在原图之后。');
    byId('asset-name').focus();
  };
  byId('strip-file').onclick=()=>{
    release(new Blob([FixedPreview.png(alternative.source)],{type:'image/png'}),alternative.label);
  };

  function entry(data,stored,useSuggestion=false) {
    const item = Proof.prepare(data,'round',100,stored);
    if (useSuggestion) item.current=item.suggestion;
    item.thumb = Studio.resize(Proof.render(item).desktop,84).toDataURL();
    return item;
  }

  function restart(next, examples, selected=0) {
    items=next;
    samplesOnly=examples;
    filter.checked=false;
    currentItem=(examples && items.find(e=>e.key==='ticket')) || items[selected];
    undoGroup=null;
    refresh();
  }

  async function examples() {
    if (busy) return;
    if (items.length && (!samplesOnly || editedSamples()) && !confirm('用六组样例替换当前列表？要保留调整和盲选时，请先保存工程。')) return;
    page('many');
    working(true);
    try {
      const loaded=[];
      for (const key of Object.keys(samples)) {
        message('正在检查样例 '+(loaded.length+1)+' / '+Object.keys(samples).length);
        await nextPaint();
        const data = await loadPreset(key);
        if (cancelled) break;
        loaded.push(entry(data));
      }
      if (!cancelled) restart(loaded,true);
      message(cancelled?'已取消载入。':'');
    } finally { working(false); }
  }

  async function add(files) {
    if (busy || byId('editor').open || byId('project').open) return;
    page('many');
    const originals = samplesOnly ? [] : items;
    const room = limit-originals.length;
    if (!room) return message('列表已满，移除一项即可添加。',true);
    if (samplesOnly && editedSamples() && !confirm('改为检查本机图片？要保留调整和盲选时，请先保存工程。')) return;
    const loaded=[], errors=[];
    working(true);
    try {
      for (const [i,file] of files.entries()) {
        if (loaded.length===room) {
          errors.push('列表已满，另有 '+(files.length-i)+' 张可分批导入。');
          break;
        }
        message('正在检查 '+(i+1)+' / '+files.length);
        await nextPaint();
        if (cancelled) break;
        try {
          const fixed=byId('fixed-import').checked && (file.type==='image/png'||/\.png$/i.test(file.name));
          loaded.push(entry(await (fixed?importFixedIcon:importIcon)(file)));
        } catch(e) { errors.push((file.name||'图片')+'　'+e.message); }
      }
      if (cancelled) return message('已取消添加，原列表保留。');
      if (loaded.length) {
        restart(originals.concat(loaded),false);
        currentItem=loaded[0];
        refresh();
      }
      const head = loaded.length ? '已添加 '+loaded.length+' 张。' : '';
      const rest = errors.length>1 ? '另有 '+(errors.length-1)+' 个导入提示。' : '';
      message(head+(errors[0]||'')+rest,errors.length>0);
    } finally { working(false); }
  }

  function inspectOne() {
    const custom = current.key==='custom';
    let target=items.find(i=>custom ? current.source===i.source : i.key===current.key);
    if (!target && items.length===limit) {
      byId('message').textContent='检查列表已有 24 张图。移除一项即可添加。';
      return;
    }
    if (!target) {
      target=entry(current);
      if (custom && samplesOnly && !editedSamples()) items=[];
      samplesOnly=false;
      items.push(target);
    }
    page('many');
    currentItem=target;
    filter.checked=false;
    changeScale(byId('ratio').value,mask);
    byId('asset-name').focus({preventScroll:true});
    byId('focus').scrollIntoView({block:'nearest'});
  }

  function changeScale(value,mask,final=true) {
    undoGroup=null;
    message('');
    const c=Proof.evaluate(currentItem,Number(value),mask,final);
    if (final) refresh(c);
    else ProofView.launcher(currentItem,c);
  }

  function fixGroup() {
    if (undoGroup) {
      items.forEach((item,i)=>{
        const {current,suggestion,fixed}=undoGroup[i];
        Object.assign(item,{current,suggestion});
        Proof.setRepair(item,24,fixed);
      });
      undoGroup=null;
      message('已撤销整组修正。');
    } else {
      let adjusted=0;
      undoGroup=items.map(({current,suggestion,repairs})=>({current,suggestion,fixed:repairs.has(24)}));
      for (const item of items) {
        if (!adjustable(item)) continue;
        if (item.suggestion.scale<item.current.scale) item.current=item.suggestion;
        if (item.glyph.delta && !item.manual) item.repairs.add(24);
        adjusted++;
      }
      message('已调整 '+adjusted+' 张。');
    }
    filter.checked=false;
    refresh();
  }

  function release(blob, name) {
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;a.download=name;
    document.body.append(a);
    a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }

  async function exportAll() {
    if (busy) { cancelled=true;return; }
    working(true);
    try {
      const zip = await Resources.batch(items,async(i,n,count)=>{
        message('正在生成第 '+Resources.range(i,count)+' 组资源，共 '+n+' 组。');
        await nextPaint();
        return !cancelled;
      });
      if (!zip || cancelled) return message('已取消导出。');
      release(zip,'circleicons-batch.zip');
      message('已生成 '+items.length+' 组资源和检查表。');
    } catch (error) {
      message('导出中断，'+error.message,true);
    } finally { working(false); }
  }

  function progress(action) {
    return async (index,count,group)=>{
      message(action+' '+Resources.range(index,group)+' / '+count);
      await nextPaint();
      return !cancelled;
    };
  }

  async function saveWork() {
    working(true);
    try {
      const file=await Workspace.save(items,currentItem,progress('正在保存工程'));
      if (cancelled) return message('已取消保存。');
      release(file,'icons.circleicons');
      message('已保存 '+items.length+' 枚图标。把工程拖回实验室即可续改。');
    } catch (error) {
      message('工程保存中断，'+error.message,true);
    } finally { working(false); }
  }

  async function openWork(files,practice=false) {
    if (busy || byId('editor').open || byId('project').open) return;
    page('many');
    if (files.length!==1) return message('一次打开一份工程。图片可在打开后追加。',true);
    working(true);
    try {
      message('正在打开工程。');
      const work=await Workspace.open(files[0],limit,entry,progress('正在恢复图标'));
      if (cancelled) return message('已取消打开，原列表保留。');
      if (items.length && (!samplesOnly || editedSamples()) &&
          !confirm('用工程里的 '+work.items.length+' 枚图标替换当前列表？要保留调整和盲选时，请先保存工程。'))
        return message('原列表已保留。');
      ReviewView.resume(work.ledger);
      restart(work.items,false,work.selected);
      const saved=work.ledger?.answers.size, step=work.ledger?.session?.position;
      message(practice?'车票上改了 1 格。点「逐格编辑」和「定位改动」找到它。':
        '已恢复 '+items.length+' 枚图标。'+(saved?'已收到 '+saved+' 份选择记录。':'')+
        (step!=null?'可从第 '+(step+1)+' 组继续盲选。':''));
      revealSelection();
    } catch (error) {
      const hint=error.constructor===Error?error.message:'请选择有效的 .circleicons 文件。';
      message('打开工程失败，原列表保留。'+hint,true);
    } finally { working(false); }
  }

  function ticketFile() {
    const [data,size]=ticketProject;
    return new Blob([WorkspaceFile.decode(data,size)]);
  }
  byId('workspace-ticket').onclick=()=>openWork([ticketFile()],true);
  AssetView.connect(release,async active=>{
    // Restore a separate copy. The two files both follow the real export
    // path, once with the recorded edit and once with its original tile.
    const next=async()=>{await new Promise(resolve=>requestAnimationFrame(resolve));return active();};
    const work=await Workspace.open(ticketFile(),limit,entry,next);
    if(!work || !active()) return;
    const rows=ProjectPack.rows(work.items);
    const edited=await ProjectPack.build(rows,next);
    if(!edited || !active()) return;
    rows.find(r=>r.name==='boat_ticket').item.manual=null;
    const original=await ProjectPack.build(rows,next);
    return [original,edited];
  });
  byId('workspace-save').onclick=saveWork;
  byId('workspace-open').onclick=()=>byId('workspace-file').click();
  byId('workspace-file').onchange=event=>{
    const files=Array.from(event.target.files);
    event.target.value='';
    if (files.length) openWork(files);
  };

  queue.onkeydown=e=>{
    const keys=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'];
    if (!keys.includes(e.key) || !queue.children.length) return;
    e.preventDefault();
    const rows=Array.from(queue.children);
    const next=rows.indexOf(e.target)+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1);
    const i=e.key==='Home'?0:e.key==='End'?rows.length-1:(next+rows.length)%rows.length;
    rows[i].focus();
    rows[i].click();
  };
  byId('views').querySelector('[data-key=one]').onclick=()=>page('one');
  byId('views').querySelector('[data-key=many]').onclick=()=>{
    page('many');
    if (items.length) {
      revealSelection();
      return;
    }
    if (current?.key==='custom') inspectOne();
    else examples();
  };
  byId('check-this').onclick=inspectOne;
  byId('try-samples').onclick=byId('samples-back').onclick=examples;
  collect.onclick=()=>byId('file').click();
  filter.onchange=()=>refresh();
  for (const b of byId('check-masks').querySelectorAll('button')) {
    b.onclick=()=>changeScale(currentItem.current.scale,b.dataset.key);
  }
  byId('proportion').oninput=e=>changeScale(e.target.value,currentItem.current.mask,false);
  byId('proportion').onchange=e=>changeScale(e.target.value,currentItem.current.mask);
  byId('fit-mark').onclick=()=>changeScale(currentItem.suggestion.scale,currentItem.current.mask);
  byId('highlight').onchange=()=>ProofView.notification(currentItem);
  byId('apply-glyph').onclick=()=>{
    undoGroup=null;
    message('');
    if (currentItem.manual) currentItem.manual=null;
    else Proof.setRepair(currentItem,24,!currentItem.repairs.has(24));
    refresh();
  };
  byId('retouch').onclick=()=>{
    PixelEditor.open(currentItem,record=>{
      undoGroup=null;
      message('');
      currentItem.manual=record;
      refresh();
    });
  };
  byId('reset-item').onclick=()=>{
    currentItem.repairs.clear();
    ProjectPack.resetName(currentItem);
    currentItem.manual=null;
    changeScale(currentItem.initial.scale,currentItem.initial.mask);
  };
  byId('remove-item').onclick=()=>{
    const index=items.indexOf(currentItem);
    items.splice(index,1);
    currentItem=items[Math.min(index,items.length-1)];
    undoGroup=null;
    refresh();
    message(items.length ? '' : '可继续添加图片或恢复样例。');
  };
  byId('fix-all').onclick=fixGroup;
  byId('one-pack').onclick=()=>release(Resources.build(Proof.render(currentItem)),
    'circleicons-'+currentItem.key+'-android.zip');
  byId('table').onclick=()=>release(new Blob([Resources.report(items)],{type:'text/csv;charset=utf-8'}),
    'circleicons-report.csv');
  byId('bundle-all').onclick=exportAll;
  function project(study=false) {
    const previous=items.map(item=>Proof.active(item));
    byId('project').addEventListener('close',()=>{
      if (items.some((item,i)=>Proof.active(item)!==previous[i])) undoGroup=null;
      refresh();
    },{once:true});
    ProjectView.open(items,currentItem,release,study);
  }
  byId('project-start').onclick=()=>project();
  byId('workspace-pier').onclick=async()=>{
    if (items.length && (!samplesOnly || editedSamples()) &&
        !confirm('用进港与离港的六枚图标替换当前列表？要保留调整和盲选时，请先保存工程。')) return;
    working(true);
    try {
      const masks=await apertures, loaded=[];
      for (const [index,name] of Pier.names.entries()) {
        message('正在绘制渡轮 '+(index+1)+' / '+Pier.names.length);
        await nextPaint();
        if (cancelled) return message('已取消载入。');
        const data=FixedPreview.icon(Pier.draw(index),'432 × 432',masks,name+'.png');
        loaded.push(entry(data,undefined,true));
      }
      restart(loaded,false);
      message('三版进港与离港图标。选「项目导出」「相似图标」重看各版。');
    } finally { working(false); }
    project(true);
  };
  refresh();
  return { add, openWork };
})();
