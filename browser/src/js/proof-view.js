const ProofView = (() => {
  const percent = (n,d) => {
    if (!d) return '—';
    if (!n) return '0%';
    if (n*10000<d) return '< 0.01%';
    return +(100*n/d).toFixed(2)+'%';
  };

  function estimate(item) {
    const button = byId('fit-mark');
    const {current:c,suggestion:s} = item;
    button.disabled = !c.ink || s.scale===c.scale;
    button.textContent = !c.ink ? '底板图案'
      : s.scale<c.scale ? '适配到 '+s.scale+'%' : '前景在安全区内';
  }

  function launcher(item,check) {
    const {marks,fg,scale,mask,ink,outside,clipped} = check;
    select('check-masks',mask);
    byId('exposed').value = percent(outside,ink);
    byId('cropped').value = percent(clipped,ink);
    byId('proportion').value = scale;
    byId('proportion').disabled = !ink;
    byId('amount').value = scale+'%';
    const original = byId('risk-preview').getContext('2d',{willReadFrequently:true});
    original.drawImage(item.plan.background,0,0,432,432);
    original.drawImage(fg,0,0);
    const composite = original.getImageData(0,0,432,432);
    const source = composite.data;
    for (let i=0;i<marks.length;i++) {
      const mark = marks[i], p=i*4;
      if (mark) {
        const cropped = (mark & 2)!==0;
        source[p] = cropped ? 233 : 255;
        source[p+1] = cropped ? 66 : 171;
        source[p+2] = cropped ? 88 : 28;
      }
    }
    original.putImageData(composite,0,0);
    original.save();
    original.lineWidth=4;
    original.strokeStyle='#ffffff';
    original.shadowColor='#122828aa';
    original.shadowBlur=3;
    original.setLineDash([11,7]);
    original.beginPath();original.arc(216,216,132,0,2*Math.PI);original.stroke();
    original.restore();

    const destination = byId('masked-preview').getContext('2d');
    destination.clearRect(0,0,432,432);
    const artwork = item.android && scale===100 ? item.android[mask]
      : Studio.desktop(item.plan.background,fg,item.masks[mask]);
    destination.drawImage(artwork,0,0,432,432);
  }

  function tile(id,record,showFlags) {
    const ctx = byId(id).getContext('2d');
    const size = record.image.width;
    if (ctx.canvas.width!==size) ctx.canvas.width = ctx.canvas.height = size;
    ctx.clearRect(0,0,size,size);
    ctx.drawImage(record.image,0,0);
    if (!showFlags) return;
    for (let i=0;i<record.flags.length;i++) {
      if (!record.flags[i]) continue;
      ctx.fillStyle = record.flags[i]&4 ? '#e87841' : '#ffb14e';
      ctx.fillRect(i%size,Math.floor(i/size),1,1);
    }
  }

  function describe(record) {
    const detail = [];
    if (record.lost) detail.push(record.lost+' 段笔画合并或消失');
    if (record.closed) detail.push(record.closed+' 个孔洞闭合或合并');
    if (record.extraParts) detail.push('多出 '+record.extraParts+' 段笔画');
    if (record.extraHoles) detail.push('多出 '+record.extraHoles+' 个孔洞');
    if (record.thin) detail.push(record.thin+' 格细线缺口');
    return detail.length ? detail.join('，')+'。' : '笔画和孔洞逐一对应。';
  }

  function notification(item) {
    const {glyph:g} = item, left = g.before, right = item.manual || g.after;
    for (const key of ['parts','holes']) {
      const outputs = byId(key).querySelectorAll('output');
      for (const [i,v] of [g,left,right].entries()) {
        outputs[i].value = v[key];
        outputs[i].classList.toggle('missed',v[key]!==g[key]);
      }
    }
    tile('base-pixel',left,byId('highlight').checked);
    tile('base-mini',left,false);
    tile('tuned-pixel',right,false);
    tile('tuned-mini',right,false);
    byId('tuned-title').textContent = item.manual ? '手动调整'
      : item.repairs.has(24) ? '已应用' : g.delta ? '修正预览' : '导出效果';
    const caption = byId('detail-message');
    byId('output-label').textContent = item.manual || item.repairs.has(24) || !g.delta ? '导出' : '预览';
    caption.textContent = item.manual || item.repairs.has(24) ? '调整后，'+describe(right)
      : left.intact ? describe(left) : '原始缩图中，'+describe(left);
    const apply = byId('apply-glyph');
    apply.disabled = !item.manual && !g.delta;
    apply.textContent = item.manual ? '撤回手动调整' : item.repairs.has(24) ? '回到原始缩图' : g.delta
      ? '应用修正' : left.intact ? '轮廓吻合' : '保留原始缩图';
  }

  return {estimate,launcher,notification,tile,describe};
})();
