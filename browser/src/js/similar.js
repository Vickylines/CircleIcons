const SimilarView = (() => {
  const S=Silhouettes, get=id=>byId('similar-'+id);
  const dialog=byId('similar'), filter=get('filter'), choice=get('choice'), list=get('list');
  const sizes=get('sizes'), raw=get('original'), align=get('align'), light=get('light');
  const mask=get('mask'), cut=get('cut'), csv=get('csv'), loading=get('loading');
  const ferry=get('ferry');
  const versions=[...ferry.querySelectorAll('button')];
  const cache=new WeakMap();
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  let rows, planes, pairs, ranked, selected, level, view, onInspect, onChange, release, task=0;

  function plane(row,size) {
    const tile=ProjectPack.tile(row,size);
    const {image}=raw.checked ? tile.proof.before : tile.result;
    if (!cache.has(image)) cache.set(image,S.prepare(Proof.alpha(image)));
    return cache.get(image);
  }

  function node(tag,text) {
    const element=document.createElement(tag);
    if (text!==undefined) element.textContent=text;
    return element;
  }

  function percentage(r) {
    return S.percent(S.ratio(r,align.checked));
  }

  // The margin carries ink that moves beyond the original tile. Keeping
  // both planes intact makes the difference view agree with the score.
  function relative(a,b,r) {
    if (!align.checked || !(r.dx || r.dy)) return {a:a.alpha,b:b.alpha,size:r.size};
    const pad=Math.max(Math.abs(r.dx),Math.abs(r.dy)), size=r.size+2*pad;
    function place({alpha},x,y) {
      const pixels=new Uint8Array(size*size);
      for (let row=0;row<r.size;row++)
        pixels.set(alpha.subarray(row*r.size,(row+1)*r.size),(pad+y+row)*size+pad+x);
      return pixels;
    }
    return {a:place(a,0,0),b:place(b,r.dx,r.dy),size};
  }

  function paint(id,size,draw) {
    const target=get(id);
    target.width=target.height=size;
    const ctx=target.getContext('2d'), image=ctx.createImageData(size,size);
    draw(image.data);
    ctx.putImageData(image,0,0);
  }

  function stamp(id,alpha,size) {
    paint(id,size,pixels=>{
      for (let k=0;k<alpha.length;k++) {
        const p=k*4;
        pixels[p]=pixels[p+1]=pixels[p+2]=255;
        pixels[p+3]=alpha[k]&255;
      }
    });
  }

  function draw() {
    const {a,b,size,profile,r}=view, cutoff=mask.checked?Number(cut.value):0;
    const sample=x=>cutoff ? (x&255)>=cutoff ? 255 : 0 : x&255;
    const tint=light.checked;
    const warm=tint?[155,55,2]:[255,173,94], cool=tint?[0,95,144]:[67,219,235];
    const common=tint?30:220;
    let left=0, right=0;
    stamp('a',cutoff?a.map(sample):a,size);
    stamp('b',cutoff?b.map(sample):b,size);
    paint('delta',size,pixels=>{
      for (let k=0;k<a.length;k++) {
        const x=sample(a[k]),y=sample(b[k]),p=k*4;
        if (x===y) {
          pixels[p]=pixels[p+1]=pixels[p+2]=common;
          pixels[p+3]=Math.round(x*0.38);
        } else {
          pixels.set(x>y?warm:cool,p);
          pixels[p+3]=255;
          if (x>y) left++; else right++;
        }
      }
    });
    get('delta').setAttribute('aria-label','笔画差异，A 较深 '+left+' 格，B 较深 '+right+' 格');
    get('left').textContent=left+' 格';
    get('right').textContent=right+' 格';
    get('value').textContent=cut.value;
    get('threshold').hidden=!mask.checked;
    get('find').disabled=!profile.different;
    get('match').textContent=profile.same+' / 255 档轮廓相同';
    if (!r.left || !r.right) {
      get('measure').textContent=(!r.left && !r.right ? '两张图都是' : (r.left?'B 是':'A 是'))+'空白图，重合度留空。';
      return;
    }
    const score='重合 '+percentage(r);
    const move=align.checked && (r.dx || r.dy) ? 'B '+[r.dx,r.dy].map((n,i)=>{
      if (!n) return '';
      return (i ? n<0?'上移':'下移' : n<0?'左移':'右移')+' '+Math.abs(n)+' px';
    }).filter(Boolean).join('，') : '原位';
    get('measure').textContent=move+'，'+score+'，'+
      (cutoff?'轮廓':'不透明度')+(left+right?'相差 '+(left+right)+' 格。':'完全相同。');
  }

  function display() {
    const {i,j,levels}=selected, r=levels[level];
    versions.forEach((button,k)=>button.setAttribute('aria-pressed',String(i===2*k && j===i+1)));
    const a=planes[i][level], b=planes[j][level];
    view=relative(a,b,r);
    view.profile=S.thresholds(view.a,view.b);
    view.r=r;
    dialog.querySelector('.similar-actual').setAttribute('aria-label',
      '导出原图，'+r.size+' px，左侧 '+rows[i].name+'，右侧 '+rows[j].name);
    const editing=r.size===24 && !raw.checked;
    for (const [side,index,tile] of [['a',i,a],['b',j,b]]) {
      const row=rows[index];
      get(side+'-thumb').src=row.item.thumb;
      get(side+'-name').textContent=side.toUpperCase()+'  '+row.name;
      get(side).setAttribute('aria-label',side.toUpperCase()+'，'+row.item.label+'，'+tile.size+' px');
      get('edit-'+side).textContent=(editing?'编辑 ':'查看 ')+side.toUpperCase();
      stamp(side+'-small',tile.alpha,tile.size);
    }
    levels.forEach((result,k)=>{
      const button=sizes.children[k];
      button.setAttribute('aria-pressed',String(k===level));
      button.lastChild.textContent=percentage(result);
    });
    draw();
  }

  function choose(index,focus=false) {
    const last=list.querySelector('[aria-pressed=true]');
    if (last) {
      last.tabIndex=-1;
      last.setAttribute('aria-pressed','false');
    }
    selected=ranked[index];
    choice.selectedIndex=index;
    const button=list.children[index];
    button.tabIndex=0;
    button.setAttribute('aria-pressed','true');
    if (focus) button.focus();
    if (list.clientHeight) button.scrollIntoView({block:'nearest'});
    display();
  }

  function rank() {
    const k=Number(filter.value);
    const value=pair=>S.ratio(pair.levels[level],align.checked)??-1;
    ranked=pairs.filter(({i,j})=>k<0 || i===k || j===k).sort((a,b)=>value(b)-value(a));
    const buttons=document.createDocumentFragment(), choices=document.createDocumentFragment();
    const total=ranked.length;
    get('total').textContent=total+' 对，按 '+Proof.steps[level].size+' px 排序';
    ranked.forEach(({i,j,levels},index)=>{
      const button=node('button'), names=node('span');
      const a=rows[i].name, b=rows[j].name, value=percentage(levels[level]);
      names.append(node('span',a),node('span',b));
      button.type='button';
      button.append(names,node('strong',value));
      button.setAttribute('aria-pressed','false');
      button.tabIndex=-1;
      button.onclick=()=>choose(index);
      buttons.append(button);
      choices.append(new Option((index+1)+'. '+a+' / '+b+'  '+value));
    });
    list.replaceChildren(buttons);
    choice.replaceChildren(choices);
    const index=ranked.findIndex(p=>p.i===selected?.i && p.j===selected?.j);
    choose(Math.max(0,index));
  }

  async function scan() {
    const id=++task;
    const total=rows.length*(rows.length-1)/2;
    const home=dialog.querySelector('.similar-home');
    home.inert=csv.disabled=true;
    dialog.setAttribute('aria-busy','true');
    loading.textContent='正在对照五档通知图';
    await frame();
    if (id!==task || !dialog.open) return;
    const items=[], results=[];
    let start=performance.now();
    for (const row of rows) {
      items.push(Proof.steps.map(s=>plane(row,s.size)));
      if (performance.now()-start>12) {
        await frame();
        if (id!==task || !dialog.open) return;
        start=performance.now();
      }
    }
    for (const pair of S.pairs(items)) {
      results.push(pair);
      if (performance.now()-start>12) {
        loading.textContent='已对照 '+results.length+' / '+total+' 对';
        await frame();
        if (id!==task || !dialog.open) return;
        start=performance.now();
      }
    }
    planes=items;
    pairs=results;
    home.inert=csv.disabled=false;
    dialog.setAttribute('aria-busy','false');
    loading.textContent='';
    rank();
  }

  function edit(side) {
    const row=rows[side==='a'?selected.i:selected.j];
    const size=Proof.steps[level].size;
    if (size!==24 || raw.checked) {
      dialog.close();
      onInspect(row,size);
      return;
    }
    PixelEditor.open(row.item,record=>{
      row.item.manual=record;
      onChange();
      scan().then(()=>{
        if (dialog.open) get('edit-'+side).focus({preventScroll:true});
      });
    });
  }

  function open(all,download,inspect,changed) {
    rows=all;
    onChange=changed;
    onInspect=inspect;
    release=download;
    level=0;
    align.checked=mask.checked=raw.checked=false;
    light.checked=byId('project-light').checked;
    dialog.classList.toggle('pale',light.checked);
    cut.value=128;
    ferry.hidden=rows.length!==Pier.names.length || rows.some((row,i)=>row.name!==Pier.names[i]);
    filter.replaceChildren(new Option('全部图标','-1'));
    rows.forEach((row,i)=>filter.add(new Option(row.name,String(i))));
    dialog.showModal();
    dialog.querySelector('.similar-work').scrollTop=0;
    dialog.querySelector('.similar-home').scrollTop=0;
    scan();
  }

  dialog.onclose=()=>{
    if (dialog.open) return;
    task++;
    choice.replaceChildren();
    list.replaceChildren();
    filter.replaceChildren();
    for (const side of ['a','b']) get(side+'-thumb').removeAttribute('src');
    rows=planes=pairs=ranked=selected=view=onInspect=onChange=release=null;
  };
  for (const [index,{size}] of Proof.steps.entries()) {
    const button=node('button');
    button.type='button';
    button.append(node('span',size+' px'),node('strong'));
    button.onclick=()=>{level=index;rank();};
    sizes.append(button);
  }
  list.onkeydown=event=>{
    const key=event.key;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const n=ranked.length, index=choice.selectedIndex;
    const next={ArrowDown:(index+1)%n,ArrowUp:(index+n-1)%n,Home:0,End:n-1}[key];
    if (next===undefined) return;
    event.preventDefault();
    choose(next,true);
  };
  versions.forEach((button,k)=>button.onclick=()=>{
    filter.value='-1';
    selected=pairs.find(p=>p.i===2*k && p.j===2*k+1);
    rank();
  });
  choice.onchange=()=>choose(choice.selectedIndex);
  filter.onchange=rank;
  align.onchange=rank;
  raw.onchange=async()=>{
    await scan();
    if (dialog.open) raw.focus({preventScroll:true});
  };
  light.onchange=()=>{dialog.classList.toggle('pale',light.checked); draw();};
  mask.onchange=draw;
  cut.oninput=draw;
  get('find').onclick=()=>{
    const counts=view.profile.counts;
    let peak=1;
    for (let n=2;n<=255;n++) if (counts[n]>counts[peak]) peak=n;
    cut.value=peak;
    draw();
  };
  get('edit-a').onclick=()=>edit('a');
  get('edit-b').onclick=()=>edit('b');
  get('close').onclick=()=>dialog.close();
  csv.onclick=()=>{
    const data=S.csv(rows.map(row=>row.name),pairs);
    release(new Blob([data],{type:'text/csv;charset=utf-8'}),raw.checked?'similar-original.csv':'similar.csv');
  };
  return {open};
})();
