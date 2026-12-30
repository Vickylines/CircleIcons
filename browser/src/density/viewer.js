(async()=>{
  const $=id=>document.getElementById(id);
  const txt=(id,v)=>{$(id).textContent=v;};
  const bytes=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
  const count=n=>n.toLocaleString('en-US');
  const payload=new Blob([bytes($('data').textContent)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const {totals,table,spans,pairs,assets}=await new Response(payload).json();
  const max=table[0].length-1;
  const labels={ferry:'渡轮',bridge:'桥',lighthouse:'灯塔',anchor:'船锚',sail:'帆船',waves:'波浪',wind:'风向',
    beacon:'航标',bus:'巴士',train:'列车',bike:'单车',walk:'步行',parking:'停车',taxi:'出租车',tram:'有轨电车',
    route:'路线',boat_ticket:'船票',clock:'时刻表',lockers:'寄存柜',map:'地图',camera:'相机',umbrella:'雨伞',
    coffee:'咖啡',flag:'旗帜'};
  const harbour=totals.names.length===Object.keys(labels).length&&totals.names.every(name=>Object.hasOwn(labels,name));
  const title=s=>harbour?labels[s.name]:s.name;
  let policy=0,chosen,span,track,at,zoom=false,changes=[];
  const images=new Map();

  function picture(id){
    if(images.has(id))return images.get(id);
    const {pixels}=pairs[id],alpha=bytes(pixels),side=Math.sqrt(alpha.length);
    const tile=document.createElement('canvas');
    tile.width=tile.height=side;
    const ctx=tile.getContext('2d'),layer=ctx.createImageData(side,side);
    for(let i=0;i<alpha.length;i++){
      layer.data.set([245,246,229,alpha[i]],4*i);
    }
    ctx.putImageData(layer,0,0);
    const data={tile,alpha,side};
    if(images.size>=96)images.delete(images.keys().next().value);
    images.set(id,data);
    return data;
  }

  // A hole is a four-connected empty region with no edge contact.
  // Only a completely filled region gets priority over the alpha delta.
  function filled(before,after,side){
    const state=new Uint8Array(before.length);
    const queue=new Int32Array(before.length);
    for(let start=0;start<state.length;start++){
      if(state[start]||before[start]>=128)continue;
      state[start]=1;
      queue[0]=start;
      let length=1,whole=true;
      for(let k=0;k<length;k++){
        const i=queue[k],x=i%side;
        if(x===0||x===side-1||i<side||i>=state.length-side||after[i]<128)whole=false;
        function visit(j){
          if(!state[j]&&before[j]<128){
            state[j]=1;queue[length++]=j;
          }
        }
        if(x>0)visit(i-1);
        if(x<side-1)visit(i+1);
        if(i>=side)visit(i-side);
        if(i<state.length-side)visit(i+side);
      }
      if(whole)for(let k=0;k<length;k++)state[queue[k]]=2;
    }
    return state;
  }
  // Use a common crop so the same cell stays under the magnifier.
  function region(before,after){
    const {side}=before,marks=[];
    const gone=zoom&&filled(before.alpha,after.alpha,side);
    const opened=zoom&&filled(after.alpha,before.alpha,side);
    let x=0,y=0,largest=-1;
    for(let i=0;i<before.alpha.length;i++){
      const a=before.alpha[i],b=after.alpha[i];
      if((a>=128)===(b>=128))continue;
      const cell={x:i%side,y:Math.floor(i/side),added:b>=128};
      marks.push(cell);
      const rank=Math.abs(a-b)+(zoom&&(gone[i]===2||opened[i]===2)?256:0);
      if(rank>largest){x=cell.x;y=cell.y;largest=rank;}
    }
    const width=zoom&&marks.length?Math.min(11,side):side;
    const start=c=>Math.max(0,Math.min(side-width,c-Math.floor(width/2)));
    return {marks,x:start(x),y:start(y),width};
  }

  function draw(key,source,id,box){
    const item=pairs[id],{tile,side}=picture(id);
    const facts=item.pieces+' 笔　'+item.open+' 孔';
    txt('src'+key,source+' dpi');
    txt('facts'+key,facts);
    const small=$('tiny'+key);
    small.width=small.height=side;
    small.getContext('2d').drawImage(tile,0,0);
    const out=$(key.toLowerCase()),c=out.getContext('2d');
    const unit=Math.floor(670/box.width),length=unit*box.width;
    out.width=out.height=length;
    c.imageSmoothingEnabled=false;
    c.drawImage(tile,box.x,box.y,box.width,box.width,0,0,length,length);
    c.strokeStyle=box.width<20?'#72a2a468':'#80b8bb22';
    c.lineWidth=1;
    c.beginPath();
    for(let i=0;i<=length;i+=unit){
      c.moveTo(i+.5,0);c.lineTo(i+.5,length);
      c.moveTo(0,i+.5);c.lineTo(length,i+.5);
    }
    c.stroke();
    if($('ink').checked)for(const m of box.marks){
      const a=(m.x-box.x)*unit,b=(m.y-box.y)*unit;
      const on=m.added===(key==='B');
      c.fillStyle=m.added?'#00ffd7':'#ff9142';
      if(on)c.fillRect(a,b,unit,unit);
      c.strokeStyle=on?'#101e28':c.fillStyle;
      c.lineWidth=Math.min(3,unit*.2);
      c.strokeRect(a,b,unit,unit);
    }
    out.dataset.origin=box.x+','+box.y;
    const label=(key==='A'?'原资源':'调整后')+'，来自 '+source+' dpi，'+facts;
    out.setAttribute('aria-label',label+(box.width<side?'，局部放大':''));
  }

  function describe(a,b,flag,marks){
    const signs=['缺笔','闭孔','多笔','多孔','细线缺口'];
    const diffs=['lost','closed','extra','added','thin'].flatMap((k,j)=>a[k]===b[k]?[]:[signs[j]+' '+a[k]+' → '+b[k]]);
    const change=flag>0?'改善':flag<0?'变差':'计数相同';
    const cells=marks.length?'。有 '+marks.length+' 格跨过不透明度 128':'';
    return change+'。母图 '+a.parts+' 笔 '+a.holes+' 孔'+(diffs.length?'，'+diffs.join('，'):'')+cells+'。';
  }

  function drawHere(index){
    at=index;
    const [dpi,left,right,idA,idB,flag]=track.rows[at];
    $('position').value=String(at);
    $('position').setAttribute('aria-valuetext',dpi+' dpi');
    $('prev').disabled=at===0;
    $('next').disabled=at===track.rows.length-1;
    txt('pos',dpi+' dpi');
    const first=picture(idA);
    txt('size',first.side+' × '+first.side+' px');
    const box=region(first,picture(idB));
    draw('A',left,idA,box);
    draw('B',right,idB,box);
    const focused=zoom&&!!box.marks.length;
    $('detail').disabled=!box.marks.length;
    $('detail').setAttribute('aria-pressed',String(focused));
    txt('detail',focused?'看完整图':'放大变化');
    const note=describe(pairs[idA],pairs[idB],flag,box.marks);
    txt('message',note+(focused?' 放大区域从左起第 '+(box.x+1)+' 列、第 '+(box.y+1)+' 行开始。':''));
  }

  function selectTrace(api,keepDpi){
    track=span.traces.find(t=>t.api===api)||span.traces[0];
    $('api').value=String(track.api);
    const rows=track.rows,rail=$('rail');
    rail.width=rows.length*10;
    const ctx=rail.getContext('2d');
    changes=[];
    for(const [i,row] of rows.entries()){
      const sign=row[5],x=10*i;
      ctx.fillStyle=sign>0?'#057b6c':sign<0?'#bf4724':row[1]===row[2]?'#dee0d6':'#aebdb9';
      ctx.fillRect(x,0,10,28);
      if(sign<0){
        ctx.beginPath();ctx.strokeStyle='#ffd6b4';ctx.lineWidth=2;
        ctx.moveTo(x,12);ctx.lineTo(x+9,3);ctx.moveTo(x,26);ctx.lineTo(x+9,17);ctx.stroke();
      }
      if(sign){
        const prev=changes.at(-1);
        if(prev&&prev.last===i-1&&prev.sign===sign)prev.last=i;
        else changes.push({sign,start:i,last:i});
      }
    }
    $('gain').disabled=!changes.some(t=>t.sign>0);
    $('cost').disabled=!changes.some(t=>t.sign<0);
    $('position').min=0;
    $('position').max=rows.length-1;
    $('ruler').replaceChildren(...[0,.25,.5,.75,1].map(n=>{
      const mark=document.createElement('span');
      mark.textContent=rows[Math.round((rows.length-1)*n)][0];
      return mark;
    }));
    let pos=rows.findIndex(r=>r[0]===keepDpi);
    if(pos<0){
      const preferred=harbour&&span.name==='anchor'?380:harbour&&span.name==='tram'?200:-1;
      pos=rows.findIndex(r=>r[0]===preferred&&r[5]);
      if(pos<0)pos=rows.findIndex(r=>r[5]);
      if(pos<0)pos=rows.findIndex(r=>r[1]!==r[2]);
    }
    drawHere(Math.max(0,pos));
  }

  function jump(sign){
    const group=changes.find(t=>t.sign===sign&&t.start>at)||changes.find(t=>t.sign===sign);
    const to=Math.floor((group.start+group.last)/2);
    drawHere(to);
  }

  function chooseSpan(id){
    span=spans[id];
    txt('subject',title(span));
    for(const button of $('list').children)button.setAttribute('aria-pressed',String(+button.dataset.id===id));
    zoom=false;
    selectTrace(Number($('api').value));
  }

  function update(){
    const n=Number($('budget').value);
    const prior=span;
    chosen=table[policy][n];
    const {better,worse,bytes,n:added}=chosen;
    $('safe').setAttribute('aria-pressed',String(!policy));
    $('fewer').setAttribute('aria-pressed',String(!!policy));
    txt('amount',n+' 张');
    $('budget').setAttribute('aria-valuetext',n+' 张');
    txt('rule',policy?'优先减少整组的轮廓差异。橙色条纹标出变差的区间。':'只有每个画面的五项计数都保持或减少，才采用补图。');
    txt('wins',count(better));
    txt('loss',count(worse));
    $('loss').toggleAttribute('data-worse',!!worse);
    txt('volume',count(bytes));
    const before=table[0][0].changes;
    txt('summary','全组轮廓差异 '+count(before)+' → '+count(chosen.changes)+' 处。'+(added<n?'本轮采用 '+added+' 张。':''));
    txt('saved','');
    const buttons=chosen.ids.map(id=>{
      const item=spans[id],b=document.createElement('button');
      b.dataset.id=id;
      const name=document.createElement('b'),source=document.createElement('span'),hint=document.createElement('small');
      name.textContent=title(item);
      source.textContent=item.extra.join(' / ')+' dpi';
      const rows=item.traces.flatMap(t=>t.rows);
      const good=rows.filter(r=>r[5]===1).length,bad=rows.filter(r=>r[5]===-1).length;
      hint.textContent='改善 '+count(good)+' 幅，变差 '+count(bad)+' 幅';
      b.append(name,source,hint);
      b.onclick=()=>chooseSpan(id);
      return b;
    });
    $('list').replaceChildren(...buttons);
    $('suggestions').hidden=$('save').disabled=$('details').disabled=!buttons.length;
    document.querySelector('.inspector').hidden=!buttons.length;
    if(buttons.length){
      const keep=chosen.ids.find(id=>spans[id]===prior);
      const id=keep??chosen.ids[0];
      chooseSpan(id);
      const button=$('list').querySelector('[aria-pressed=true]');
      const list=$('list');
      list.scrollLeft=button.offsetLeft-list.offsetLeft-5;
      list.scrollTop=button.offsetTop-list.offsetTop-5;
    }else{
      txt('summary','当前预算下保留五档原图。可以切换策略或增加文件数。');
    }
  }

  function download(blob,name){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);link.download=name;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    txt('saved','已生成 '+name);
  }
  const prefix=()=>(policy?'总量优先':'逐项保护')+'-'+chosen.n+'张';
  $('save').onclick=()=>{
    const list=chosen.ids.flatMap(i=>spans[i].assets).map(key=>[assets[key][0],bytes(assets[key][1])]);
    download(AssetPack.archive(list),prefix()+'.zip');
  };
  $('details').onclick=()=>{
    const keys=['pieces','open','lost','closed','extra','added','thin'];
    const values=['笔画','孔洞','缺笔','闭孔','多笔','多孔','细线缺口'];
    const lines=[['API','图标','密度','原档','新档','变化',...values.map(x=>'原'+x),...values.map(x=>'新'+x)]];
    for(const id of chosen.ids){
      const {name,traces}=spans[id];
      for(const {api,rows} of traces)for(const [dpi,left,right,a,b,effect] of rows){
        if(left===right)continue;
        lines.push([api,name,dpi,left,right,['变差','持平','改善'][effect+1],
          ...keys.map(k=>pairs[a][k]),...keys.map(k=>pairs[b][k])]);
      }
    }
    const csv=lines.map(row=>row.join(',')).join('\r\n')+'\r\n';
    download(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}),prefix()+'.csv');
  };
  $('method').onclick=()=>$('notes').showModal();
  $('close').onclick=()=>$('notes').close();
  $('budget').max=max;
  $('limits').hidden=max===1;
  $('budget').oninput=update;
  $('safe').onclick=()=>{policy=0;update();};
  $('fewer').onclick=()=>{policy=1;update();};
  $('ink').onchange=()=>drawHere(at);
  $('detail').onclick=()=>{zoom=!zoom;drawHere(at);};
  $('position').oninput=()=>drawHere(Number($('position').value));
  $('prev').onclick=()=>drawHere(at-1);
  $('next').onclick=()=>drawHere(at+1);
  $('gain').onclick=()=>jump(1);
  $('cost').onclick=()=>jump(-1);
  $('api').onchange=()=>selectTrace(+$('api').value,track.rows[at][0]);
  for(const {version,api} of spans[0]?.traces||[]){
    $('api').add(new Option('Android '+version.replace(/^8\.1\.0$/,'8.1'),api));
  }
  const scope=totals.icons+' 枚图标，'+totals.levels+' 档屏幕密度，合计 '+count(totals.screens)+' 幅画面。';
  txt('lead',max===1&&harbour?'只能多带一张通知图标，选船锚还是有轨电车？':'从五档原图出发，看看加一张图能帮到哪些屏幕。');
  txt('scope',scope+'在色带上拖动，或用方向键逐档比较。');
  txt('coverage',scope+'两侧绘制的是同一系统、同一密度下，采用不同资源时的图标。');
  $('busy').hidden=true;
  document.querySelector('main').hidden=false;
  update();
})();
