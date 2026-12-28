// Shared verbatim by the lab and the standalone review sheet.
const Ballot = (() => {
  function key() {
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
  }

  function deal(pairs,random=Math.random) {
    function shuffle(values) {
      for (let i=values.length-1;i>0;i--) {
        const j=Math.floor(random()*(i+1));
        [values[i],values[j]]=[values[j],values[i]];
      }
      return values;
    }
    const order=shuffle(pairs.map((_,i)=>i));
    const start=random()<.5 ? 0 : 1;
    const positions=shuffle(pairs.map((_,i)=>(start+i)%2));
    return order.map((index,i)=>({
      index,options:positions[i] ? pairs[index].slice().reverse() : pairs[index],
    }));
  }

  function begin(deck,answer) {
    return {key:answer?.key ?? key(),votes:answer?.votes.slice() || [],position:0,
      rounds:deal(deck.pairs),light:false,zoom:false};
  }

  function documentFor(id,answers) {
    return {format:'circleicons.choices/1',id,answers:Array.from(answers)};
  }

  function start(host,deck,submit,finish,session=begin(deck)) {
    const find=selector=>host.querySelector(selector);
    const options=[...host.querySelectorAll('[data-option]')];
    const title=find('h2'), zoom=find('.ballot-zoom'), light=find('.ballot-light');
    const previous=find('.ballot-prev'), next=find('.ballot-next');
    const {rounds,votes}=session;
    let {position}=session;
    let side;
    light.checked=session.light;
    zoom.checked=session.zoom;
    const current=()=>rounds[position];
    const value=i=>i===2 ? 'equal' : current().options[i].id;

    function scale() {
      const swatch=find('.swatch');
      const available=Math.min(swatch.clientWidth,swatch.clientHeight)-8;
      const scale=zoom.checked ? Math.max(1,Math.min(6,Math.floor(available/side))) : 1;
      const width=side*scale+'px';
      for (const canvas of host.querySelectorAll('canvas')) canvas.style.width=canvas.style.height=width;
      find('.ballot-size').textContent=side+' px  × '+scale;
    }

    function paint(canvas,option) {
      const pixels=atob(option.pixels);
      side=canvas.width=canvas.height=Math.sqrt(pixels.length);
      const ctx=canvas.getContext('2d'), frame=ctx.createImageData(side,side);
      const ink=light.checked ? 24 : 255;
      for (let i=0;i<pixels.length;i++) {
        const n=i*4;
        frame.data[n]=frame.data[n+1]=frame.data[n+2]=ink;
        frame.data[n+3]=pixels.charCodeAt(i);
      }
      ctx.putImageData(frame,0,0);
    }

    function selection() {
      const chosen=votes[current().index];
      for (const [i,button] of options.entries()) button.setAttribute('aria-pressed',String(chosen===value(i)));
      previous.disabled=position===0;
      next.disabled=!votes[current().index];
      next.textContent=position===rounds.length-1 ? submit : '下一组';
      find('.ballot-count').textContent='已选 '+votes.filter(Boolean).length+' / '+rounds.length;
    }

    function draw() {
      find('.ballot-number').textContent='第 '+(position+1)+' 组';
      title.setAttribute('aria-label','第 '+(position+1)+' 组，'+title.textContent);
      find('.ballot').classList.toggle('on-light',light.checked);
      for (const [i,option] of current().options.entries()) paint(options[i].querySelector('canvas'),option);
      scale();
      selection();
    }

    for (const [i,button] of options.entries()) button.onclick=()=>{
      votes[current().index]=value(i);
      selection();
    };
    light.onchange=()=>{session.light=light.checked;draw();};
    zoom.onchange=()=>{session.zoom=zoom.checked;scale();};
    const observer=new ResizeObserver(scale);
    observer.observe(find('.swatch'));
    function move(by) {
      position+=by;
      session.position=position;
      draw();
      title.focus({preventScroll:true});
      title.scrollIntoView({block:'nearest'});
    }
    previous.onclick=()=>move(-1);
    next.onclick=()=>{
      if (position+1<rounds.length) return move(1);
      finish(documentFor(deck.id,[{key:session.key,votes:votes.slice()}]));
    };
    draw();
    title.focus({preventScroll:true});
    return ()=>observer.disconnect();
  }

  return {start,documentFor,deal,begin};
})();
