const ProjectView = (() => {
  const dialog=byId('project'), grid=byId('project-items'), picker=byId('project-choice');
  const field=byId('project-key'), reference=byId('project-id'), steps=byId('project-steps');
  const similar=byId('project-similar');
  const review=byId('project-review'), compare=byId('project-compare');
  const repair=byId('project-repair'), save=byId('project-save'), use=byId('project-use');
  const status=byId('project-status'), work=dialog.querySelector('.project-work');
  const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  let rows=[], row, size, undo, running, task=0, release;

  function part(type,text) {
    const el=document.createElement(type);
    if (text!==undefined) el.textContent=text;
    return el;
  }

  function identify() {
    const error=ProjectPack.error(row,rows);
    field.setAttribute('aria-invalid',String(!!error));
    reference.classList.toggle('name-issue',!!error);
    if (error) {
      reference.textContent=error;
      return;
    }
    const {launcher,notification}=ProjectPack.resources(row.name);
    reference.replaceChildren(part('code','@mipmap/'+launcher),part('code','@drawable/'+notification));
  }

  function drawDetail() {
    const step=Proof.steps.find(step=>step.size===size);
    const {proof,manual,picked}=ProjectPack.tile(row,size);
    const target=manual || proof.after;
    const label=manual?'手工调整':picked?'已采用':proof.delta?'修正预览':'导出效果';
    byId('project-size').textContent=size+' px  '+step.label;
    byId('project-label').textContent=label;
    byId('project-zoom').setAttribute('aria-label','查看 '+size+' px 图标的像素');
    ProofView.tile('project-before',proof.before,true);
    ProofView.tile('project-after',target,false);
    byId('project-reason').textContent=ProofView.describe(proof.before);
    byId('project-gain').textContent=manual || proof.delta
      ? target.intact ? '调整后，笔画与孔洞逐一对应。' : '调整后，'+ProofView.describe(target)
      : proof.before.intact ? '保留原始缩图。' : '可以回到原稿增加细节间距。';
    use.hidden=!!manual || !proof.delta;
    use.textContent=picked?'撤回这档修正':'采用这档修正';
  }

  function drawStrip() {
    for (const [i,{size:side,label}] of Proof.steps.entries()) {
      const button=steps.children[i], canvas=button.querySelector('canvas');
      const {result,kind}=ProjectPack.tile(row,side);
      const ctx=canvas.getContext('2d');
      ctx.clearRect(0,0,side,side);
      ctx.drawImage(result.image,0,0);
      const state=result.intact ? kind : '有差异';
      button.setAttribute('aria-label',side+' px，'+label+'，'+state);
      button.setAttribute('aria-pressed',String(side===size));
      button.classList.toggle('attention',!result.intact);
      button.querySelector('small').textContent=side+' px';
    }
    drawDetail();
  }

  function drawRow(index) {
    const data=rows[index], button=grid.children[index];
    const issue=ProjectPack.error(data,rows);
    let info='检查中';
    if (issue) info='修改资源名';
    else if (data.item.proofs.size===Proof.steps.length) {
      const {available,issues,changed}=ProjectPack.tally(data);
      info=available ? available+' 档可修正' : issues ? issues+' 档有差异' : changed ? '已调整 '+changed+' 档' : '五档吻合';
    }
    button.classList.toggle('name-issue',!!issue);
    button.setAttribute('aria-pressed',String(data===row));
    button.querySelector('small').textContent=info;
    const title=(index+1)+'. '+data.item.label;
    picker.options[index].textContent=title+'，'+info;
  }

  function summary() {
    for (let i=0;i<rows.length;i++) drawRow(i);
    if (running) return;
    const invalid=rows.filter(r=>ProjectPack.error(r,rows)).length;
    const counts=rows.map(ProjectPack.tally);
    const count=key=>counts.reduce((n,x)=>n+x[key],0);
    const available=count('available'), issues=count('issues'), changed=count('changed');
    similar.hidden=rows.length<2;
    similar.disabled=!!invalid;
    similar.title=invalid?'请先调整资源名':'比较不同图标在五档尺寸下的重合度';
    review.disabled=!ReviewView.available(rows);
    review.title=review.disabled?'当前项目的缩图都已确认，手工调整优先保留':'隐藏处理方式，按辨识度选择缩图';
    repair.disabled=!undo && !available;
    repair.textContent=undo?undo.label:available?'修正'+(changed?'其余 ':' ')+available+' 张':'整组已检查';
    save.textContent=invalid?'检查资源名':'下载项目 ZIP';
    status.textContent=invalid ? invalid+' 个资源名需要调整。'
      : issues ? issues+' 张通知图有差异。'+(changed?'已调整 '+changed+' 张。':'')
      : '五档轮廓吻合。ZIP 含 res、样张与检查表。';
  }

  function choose(index,side) {
    row=rows[index];
    picker.value=String(index);
    work.scrollTop=0;
    byId('project-name').textContent=row.item.label;
    field.value=row.name;
    const problem=Proof.steps.find(s=>!ProjectPack.tile(row,s.size).result.intact);
    size=side || problem?.size || 24;
    identify();
    drawStrip();
    summary();
    const current=grid.children[index];
    if (grid.clientHeight) current.scrollIntoView({block:'nearest',inline:'nearest'});
  }

  function switchWithArrows(container) {
    container.onkeydown=event=>{
      const dirs=['ArrowRight','ArrowDown','ArrowLeft','ArrowUp','Home','End'];
      const key=dirs.indexOf(event.key);
      if (key<0 || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const items=[...container.children], n=items.length;
      const offset=key<2 ? 1 : -1;
      const index=key===4 ? 0 : key===5 ? n-1 : (items.indexOf(event.target)+offset+n)%n;
      items[index].focus();
      items[index].click();
    };
  }

  function init() {
    for (const {size:side} of Proof.steps) {
      const button=part('button'), area=part('span'), canvas=part('canvas');
      canvas.width=canvas.height=side;
      canvas.setAttribute('aria-hidden','true');
      area.append(canvas);
      button.append(area,part('small'));
      button.onclick=()=>{ size=side; drawStrip(); };
      steps.append(button);
    }
    switchWithArrows(grid);
    switchWithArrows(steps);
    picker.onchange=()=>choose(picker.selectedIndex);
    field.oninput=()=>{
      row.name=field.value;
      identify();
      summary();
    };
    use.onclick=()=>{
      undo=null;
      Proof.setRepair(row.item,size,!row.item.repairs.has(size));
      drawStrip();
      summary();
    };
    repair.onclick=()=>{
      if (undo) {
        rows.forEach((r,i)=>{ r.item.repairs=undo.sets[i]; });
        undo=null;
      } else {
        undo=snapshot('撤销整组修正');
        ProjectPack.applyAll(rows);
      }
      drawStrip();
      summary();
    };
    review.onclick=openReview;
    similar.onclick=()=>SimilarView.open(rows,release,inspect,()=>{
      drawStrip();
      summary();
    });
    byId('project-profile').onclick=()=>ContourView.open(row,size,release);
    byId('project-zoom').onclick=()=>PixelInspector.open(ProjectPack.tile(row,size),use);
    save.onclick=()=>download(false);
    compare.onclick=()=>download(true);
    byId('project-close').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>{
      if (dialog.open) return;
      task++;
      grid.replaceChildren();
      picker.replaceChildren();
      rows=[];
      row=release=undo=null;
    });
  }

  function snapshot(label) {
    return {label,sets:rows.map(r=>new Set(r.item.repairs))};
  }

  function inspect(target,side) {
    choose(rows.indexOf(target),side);
    byId('project-zoom').focus();
  }

  function adopt(changes) {
    undo=snapshot('撤销盲选');
    for (const {row,side,pick} of changes) Proof.setRepair(row.item,side,pick);
    drawStrip();
    summary();
    status.textContent='已按盲选结果调整 '+changes.length+' 张缩图。';
    repair.focus();
  }

  async function openReview() {
    const id=++task;
    busy('preparing');
    status.textContent='正在整理缩图。';
    try {
      const round=await ReviewView.prepare(rows);
      if (id!==task || !dialog.open) return;
      busy(null);
      summary();
      ReviewView.open(rows,round,release,inspect,adopt);
    } catch (error) {
      if (id!==task || !dialog.open) throw error;
      busy(null);
      summary();
      status.textContent='组装盲选页时出错，'+error.message;
    }
  }

  function busy(mode) {
    running=mode;
    const exporting=mode==='saving' || mode==='preparing';
    dialog.querySelector('.project-home').inert=exporting;
    similar.disabled=compare.disabled=review.disabled=repair.disabled=save.disabled=!!mode;
    byId('project-close').textContent=mode?'取消':'关闭';
  }

  async function download(againstPrevious) {
    const invalid=ProjectPack.error(row,rows) ? rows.indexOf(row) : rows.findIndex(r=>ProjectPack.error(r,rows));
    if (invalid!==-1) {
      choose(invalid);
      field.focus();
      field.select();
      return;
    }
    const id=++task;
    busy('saving');
    try {
      const file=await ProjectPack.build(rows,async (i,n,count)=>{
        if(id!==task||!dialog.open)return false;
        status.textContent='正在打包 '+Resources.range(i,count)+' / '+n;
        await nextPaint();
        return id===task && dialog.open;
      });
      if (!file || id!==task || !dialog.open) return;
      if(!againstPrevious) release(file,'circleicons-project.zip');
      busy(null);
      summary();
      if(againstPrevious) AssetView.open(file);
      else status.textContent='已导出 '+rows.length+' 枚图标。解压后打开 index.html 查看样张。';
    } catch (error) {
      if(id!==task)return;
      busy(null);
      summary();
      status.textContent='导出中断，'+error.message;
    }
  }

  async function open(items,selected,download,study=false) {
    const id=++task;
    rows=ProjectPack.rows(items);
    release=download;
    undo=null;
    busy('checking');
    const fixed=items.filter(item=>item.fixed).length;
    byId('project-count').textContent=items.length+' 枚图标，'+(items.length*Proof.steps.length)+' 张通知图'+
      (fixed?'，'+fixed+' 枚固定采样':'');
    save.textContent='下载项目 ZIP';
    repair.textContent='整组修正';
    status.textContent='正在检查五档尺寸。';
    grid.replaceChildren();
    picker.replaceChildren();
    for (const [i,r] of rows.entries()) {
      const button=part('button'), title=part('span'), preview=part('img');
      preview.src=r.item.thumb;
      preview.alt='';
      title.append(part('strong',r.item.label),part('small'));
      button.append(preview,title);
      button.onclick=()=>choose(i);
      grid.append(button);
      picker.add(new Option(r.item.label,String(i)));
    }
    dialog.showModal();
    choose(items.indexOf(selected));
    for (const [i,r] of rows.entries()) {
      if (r.item.proofs.size===Proof.steps.length) continue;
      await nextPaint();
      if (id!==task || !dialog.open) return;
      status.textContent='正在检查 '+(i+1)+' / '+items.length;
      for (const s of Proof.steps) Proof.density(r.item,s.size);
      drawRow(i);
    }
    busy(null);
    summary();
    if (study) similar.click();
  }

  init();
  return {open};
})();
