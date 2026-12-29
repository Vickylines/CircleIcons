// The exported page uses the same player, with three masks and six count series.
// No project reader or image-decoding APIs are needed to step through a recording.
const ContourPlayer = (() => {
  function matches(plane, master, index) {
    return plane[index]===master[index] && plane[index+1]===master[index+1];
  }

  // A stop lands on the other side of the nearest boundary in either direction.
  function zones(series) {
    const starts=[1];
    for (let i=2;i<510;i+=2) {
      if (series.some(s=>s[i]!==s[i-2] || s[i+1]!==s[i-1])) starts.push(1+i/2);
    }
    starts.push(256);
    return starts;
  }

  function timeline(canvas,series) {
    const ctx=canvas.getContext('2d');
    ctx.clearRect(0,0,1020,96);
    const [master,...targets]=series;
    for (const [row,counts] of targets.entries()) {
      const top=row*54;
      for (let i=0;i<255;i++) {
        const ok=matches(counts,master,i*2);
        ctx.fillStyle=ok?'#187165':'#f3c58d';
        ctx.fillRect(i*4,top,4,42);
        if (!ok) {
          ctx.fillStyle='#8a4718';
          for (let y=0;y<42;y+=2) if ((i+Math.floor(y/4))%5===0) ctx.fillRect(i*4,top+y,4,2);
        }
      }
    }
  }

  function preview(figure,alpha) {
    const canvas=figure.querySelector('canvas'), description=figure.querySelector('div');
    const label=figure.querySelector('figcaption').textContent;
    const strokes=document.createElement('span'),gaps=document.createElement('span');
    description.replaceChildren(strokes,gaps);
    const dim=canvas.width=canvas.height=Math.sqrt(alpha.length);
    const context=canvas.getContext('2d'), pixels=context.createImageData(dim,dim);
    pixels.data.fill(255);
    return (level,parts,holes)=>{
      for (let i=0;i<alpha.length;i++) pixels.data[i*4+3]=(alpha[i]&255)>=level?255:0;
      context.putImageData(pixels,0,0);
      const info=parts+' 段笔画，'+holes+' 个孔洞';
      strokes.textContent='笔画 '+parts;
      gaps.textContent='孔洞 '+holes;
      canvas.setAttribute('aria-label',label+'，'+dim+' 像素，'+info);
      return label+' '+info;
    };
  }

  function mount(host,{alpha,series,label},level) {
    const find=id=>host.querySelector('#profile-'+id);
    const range=find('level'), previous=find('prev'), next=find('next');
    const figures=Array.from(host.querySelectorAll('figure'));
    figures[2].querySelector('figcaption').textContent=find('against').textContent=label;
    const paint=figures.map((figure,i)=>preview(figure,alpha[i]));
    const breaks=zones(series);
    timeline(host.querySelector('.contour-bars canvas'),series);
    let low,high;
    function draw(n) {
      range.value=n;
      range.parentNode.style.setProperty('--cursor',((n-1)*100/254)+'%');
      const index=(n-1)*2, boundary=breaks.findIndex(b=>b>n);
      low=breaks[boundary-1];
      high=breaks[boundary]-1;
      const counts=paint.map((render,i)=>render(n,series[i][index],series[i][index+1]));
      find('value').textContent=n;
      range.setAttribute('aria-valuetext',n+'，'+counts.join('，'));
      previous.setAttribute('aria-disabled',String(low===1));
      next.setAttribute('aria-disabled',String(high===255));
      const interval=low===high?'阈值 '+low:'阈值 '+low+' 至 '+high;
      const states=[1,2].map(i=>matches(series[i],series[0],index));
      const verdict=states[0]===states[1] ? states[0]?'两幅缩图的计数都与原稿一致':'两幅缩图的计数都与原稿有差异'
        : '只有'+(states[0]?'原始缩图':label)+'的计数与原稿一致';
      find('summary').textContent=interval+'，'+verdict+'。';
    }
    range.oninput=()=>draw(range.valueAsNumber);
    previous.onclick=()=>{ if (low>1) draw(low-1); };
    next.onclick=()=>{ if (high<255) draw(high+1); };
    find('reset').onclick=()=>draw(128);
    draw(level);
  }

  return {mount,zones};
})();
