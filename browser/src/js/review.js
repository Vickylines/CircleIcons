const ReviewView = (() => {
  const dialog=byId('review'), play=byId('review-play'), result=byId('review-results');
  const message=byId('review-message'), rows=byId('review-rows'), input=byId('review-files');
  const apply=byId('review-apply'), again=byId('review-again');
  let current, ledger, stop;

  function available(rows) {
    return rows.some(row=>Proof.steps.some(({size})=>{
      const {proof,manual}=ProjectPack.tile(row,size);
      return proof.delta && !manual;
    }));
  }

  function prepare(rows) {
    const targets=[];
    for (const row of rows) {
      for (const {size:side} of Proof.steps) {
        const {proof,manual}=ProjectPack.tile(row,side);
        if (!proof.delta || manual) continue;
        const before=Proof.alpha(proof.before.image), after=Proof.alpha(proof.after.image);
        targets.push({row,side,before,after});
      }
    }
    return ReviewModel.create(targets);
  }

  function add(parent,tag,value,style) {
    const node=document.createElement(tag);
    if (value!==undefined) node.textContent=value;
    if (style) node.className=style;
    parent.append(node);
    return node;
  }

  function line(d) {
    const button=add(rows,'button'), img=add(button,'img');
    img.src=d.row.item.thumb;
    img.alt='';
    const name=add(button,'strong',d.row.item.label);
    add(name,'small',d.side+' px，当前'+(d.picked?'修正':'原图'));
    const counts=add(button,'span',undefined,'counts');
    add(counts,'span','原图 '+d.before);
    add(counts,'span','相近 '+d.equal);
    add(counts,'span','修正 '+d.after);
    const action=d.change ? d.pick?'改用修正':'改用原图' : '保持现状';
    button.classList.toggle('switch-to',d.change);
    add(button,'span',action,'pick');
    button.title='查看两张缩图的差异';
    button.onclick=()=>{
      dialog.close();
      current.inspect(d.row,d.side);
    };
  }

  function releaseForm() {
    stop?.();
    stop=undefined;
    play.replaceChildren();
  }

  function results() {
    releaseForm();
    result.hidden=false;
    rows.replaceChildren();
    const decisions=ReviewModel.decisions(current.round,ledger.answers);
    decisions.sort((a,b)=>current.project.indexOf(a.row)-current.project.indexOf(b.row) || a.side-b.side);
    for (const d of decisions) line(d);
    const changes=decisions.filter(d=>d.change);
    const lead=byId('review-lead');
    lead.textContent=ledger.answers.size+' 份记录，'+(changes.length?'建议调整 '+changes.length+' 张':'沿用当前选择');
    again.textContent=ledger.session?'继续盲选':ledger.mine?'修改我的选择':'我也来选';
    apply.disabled=!changes.length;
    apply.textContent=changes.length?'采纳 '+changes.length+' 处':'保留当前选择';
    apply.onclick=()=>{
      dialog.close();
      current.use(changes);
    };
    lead.focus();
    dialog.querySelector('.review-main').scrollTop=0;
  }

  function start() {
    const {deck}=current.round;
    message.textContent='';
    result.hidden=true;
    play.replaceChildren(byId('ballot-form').content.cloneNode(true));
    ledger.session ??= Ballot.begin(deck,ledger.mine);
    stop=Ballot.start(play,deck,'查看结果',form=>{
      ledger.answers=ReviewModel.load(deck,ledger.answers,[form]);
      ledger.mine=form.answers[0];
      ledger.session=undefined;
      results();
    },ledger.session);
    dialog.querySelector('.review-main').scrollTop=0;
  }

  function open(project,round,download,inspect,use) {
    current={project,round,download,inspect,use};
    const {deck}=round;
    if (ledger?.id!==deck.id) ledger={id:deck.id,answers:new Map()};
    byId('review-count').textContent=deck.pairs.length+' 组对照';
    message.textContent='';
    dialog.showModal();
    if (ledger.answers.size) results();
    else start();
  }

  byId('review-sheet').onclick=()=>{
    current.download(ReviewSheet.build(current.round.deck),'circleicons-review.html');
    message.textContent='盲选页已生成。题序和左右位置会随机安排。';
  };
  byId('review-records').onclick=()=>{
    const records=Ballot.documentFor(ledger.id,ledger.answers.values());
    current.download(new Blob([JSON.stringify(records)],{type:'application/json'}),'circleicons-results.json');
    message.textContent='已保存 '+ledger.answers.size+' 份记录，重新打开同一组缩图即可导入。';
  };
  byId('review-import').onclick=()=>input.click();
  input.onchange=async()=>{
    const context=current, files=Array.from(input.files);
    input.value='';
    if (!files.length) return;
    try {
      const forms=await Promise.all(files.map(async file=>JSON.parse(await file.text())));
      if (context!==current) return;
      ledger.answers=ReviewModel.load(context.round.deck,ledger.answers,forms);
      if (ledger.mine) ledger.mine=ledger.answers.get(ledger.mine.key);
      if (ledger.session && !ledger.session.votes.length) ledger.session=undefined;
      message.textContent='已读入 '+files.length+' 个文件，按记录编号合并后共 '+ledger.answers.size+' 份。';
      results();
    } catch (error) {
      if (context===current) message.textContent=error instanceof SyntaxError ? '请选择有效的 JSON 选择记录。' : error.message;
    }
  };
  again.onclick=start;
  byId('review-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if (dialog.open) return;
    releaseForm();
    current=undefined;
    apply.onclick=null;
    rows.replaceChildren();
  });
  async function snapshot(project) {
    if (!ledger) return;
    const {deck}=await prepare(project);
    if (ledger.id===deck.id) return ReviewModel.snapshot(ledger);
  }

  function resume(record) { ledger=record; }

  const hasChoices=()=>Boolean(ledger?.answers.size || ledger?.session?.votes.some(Boolean));

  return {available,prepare,open,snapshot,resume,hasChoices};
})();
