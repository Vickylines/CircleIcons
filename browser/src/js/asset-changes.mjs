export const AssetChanges = (() => {
  const kinds = {
    removed:'移除', shape:'连通变化', edge:'轮廓变化', pixels:'像素变化',
    xml:'配置变化', added:'新增', encoded:'画面相同', same:'文件相同'
  };
  const roles = {notification:'通知',launcher:'桌面',themed:'主题',foreground:'前景',background:'底图',xml:'配置'};
  const tint = role=>role==='notification'||role==='themed';

  // Label ink with eight neighbours, and enclosed paper with four. The
  // outside of the canvas is a single region and takes no hole number.
  function label(rgba,size,ink) {
    const ids=new Int32Array(size*size), queue=new Int32Array(ids.length);
    for (let i=0;i<ids.length;i++) if ((rgba[i*4+3]>=128)===ink) ids[i]=-1;
    let count=0;
    for(let i=0;i<ids.length;i++) {
      if(ids[i]!==-1) continue;
      let head=0, end=1, outside=false;
      ids[i]=++count;
      queue[0]=i;
      while(head<end) {
        const point=queue[head++], x=point%size, y=point/size|0;
        if(!ink && (!x || !y || x===size-1 || y===size-1)) outside=true;
        for(let dy=-1;dy<=1;dy++) {
          if(y+dy<0 || y+dy>=size) continue;
          const span=dy && !ink ? 0 : 1;
          for(let dx=-span;dx<=span;dx++) {
            if(x+dx<0 || x+dx>=size) continue;
            const other=point+dy*size+dx;
            if(ids[other]===-1) {
              ids[other]=count;
              queue[end++]=other;
            }
          }
        }
      }
      if(outside) {
        for(let j=0;j<end;j++) ids[queue[j]]=0;
        count--;
      }
    }
    return {ids,count};
  }

  // A closed hole and a new one elsewhere can cancel in the total. Record
  // which components still touch, in both directions, instead of just counts.
  function connections(a,b) {
    const matches=new Int32Array(a.count+1);
    let missing=a.count,multiple=0;
    for(let i=0;i<a.ids.length;i++) {
      const id=a.ids[i], other=b.ids[i];
      if(!id || !other) continue;
      if(matches[id]===0) { matches[id]=other; missing--; }
      else if(matches[id]>0 && matches[id]!==other) { matches[id]=-1; multiple++; }
    }
    return {missing,multiple};
  }

  function track(left,right,size,ink) {
    const a=label(left,size,ink), b=label(right,size,ink);
    const forward=connections(a,b), reverse=connections(b,a);
    return {before:a.count,after:b.count,lost:forward.missing,new:reverse.missing,
      split:forward.multiple,joined:reverse.multiple};
  }

  function shapeChanged(row) {
    return !!(row.lost || row.new || row.split || row.joined);
  }

  function distance(a,b,i,mask) {
    const d=Math.abs(b[i+3]-a[i+3]);
    if(mask || (!a[i+3] && !b[i+3])) return d;
    return Math.max(d, Math.abs(a[i]-b[i]), Math.abs(a[i+1]-b[i+1]), Math.abs(a[i+2]-b[i+2]));
  }

  function measure(a,b,size,role) {
    const mask=tint(role);
    let changed=0, lit=0, dim=0, gain=0, loss=0, strong=0;
    let x0=size,y0=size,x1=-1,y1=-1,peak=null;
    for(let i=0;i<a.length;i+=4) {
      const amount=distance(a,b,i,mask);
      if(!amount) continue;
      const from=a[i+3], to=b[i+3], x=(i>>2)%size, y=(i>>2)/size|0;
      const cross=(from>=128)!==(to>=128);
      changed++;
      if(to>from) {
        gain++;
        if(cross) lit++;
      } else if(from>to) {
        loss++;
        if(cross) dim++;
      }
      x0=Math.min(x0,x); x1=Math.max(x1,x);
      y0=Math.min(y0,y); y1=Math.max(y1,y);
      const weight=cross ? 256+amount : amount;
      if(weight>strong) {strong=weight;peak={x,y,from,to};}
    }
    if(!changed) return {kind:'encoded',changed};
    const result={kind:(lit+dim)?'edge':'pixels',changed,lit,dim,gain,loss,peak,
      box:{x:x0,y:y0,width:x1-x0+1,height:y1-y0+1}};
    if(mask && (lit || dim)) {
      result.strokes=track(a,b,size,true);
      result.holes=track(a,b,size,false);
      if(shapeChanged(result.strokes)||shapeChanged(result.holes)) result.kind='shape';
    }
    return result;
  }

  function identical(a,b) {
    if(a.length!==b.length) return false;
    for(let i=0;i<a.length;i++) if(a[i]!==b[i]) return false;
    return true;
  }

  function group(row) {
    if(row.kind==='same' || row.kind==='encoded') return 'stable';
    if(row.kind==='added' || row.kind==='removed') return 'files';
    if(row.kind==='shape') return 'shape';
    if(row.kind==='edge') return 'edge';
    return 'other';
  }

  function sortRows(rows) {
    const order=Object.keys(kinds);
    const byText=(a,b)=>a<b?-1:a>b?1:0;
    rows.sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind) || byText(a.name,b.name) ||
      byText(a.role,b.role) || a.size-b.size || byText(a.path,b.path));
  }

  function invert(region) {
    return {before:region.after,after:region.before,lost:region.new,new:region.lost,
      split:region.joined,joined:region.split};
  }

  // The strongest point is chosen by absolute distance and row order.
  // Reversing a pair changes direction, never its location or bounds.
  function reverse(report) {
    const rows=report.rows.map(row=>{
      const next={...row};
      if(row.kind==='added') next.kind='removed';
      if(row.kind==='removed') next.kind='added';
      if(row.peak) {
        next.lit=row.dim;next.dim=row.lit;
        next.gain=row.loss;next.loss=row.gain;
        next.peak={...row.peak,from:row.peak.to,to:row.peak.from};
      }
      if(row.strokes) {
        next.strokes=invert(row.strokes);
        next.holes=invert(row.holes);
      }
      return next;
    });
    sortRows(rows);
    return {...report,before:report.after,after:report.before,added:report.removed,removed:report.added,
      counts:{...report.counts,added:report.counts.removed,removed:report.counts.added},rows};
  }

  async function compare(left,right,progress=()=>true) {
    const paths=new Set([...left.entries.keys(),...right.entries.keys()]);
    const counts=Object.fromEntries(Object.keys(kinds).map(k=>[k,0]));
    const rows=[], changedNames=new Set(), cache=new Map();
    let changed=0,pixels=0;
    function inspect(a,b) {
      if(!a || !b) return {kind:a?'removed':'added'};
      if(identical(a.data,b.data)) return {kind:'same',changed:0};
      if(!a.size) return {kind:'xml'};
      // A checksum is only a lookup hint. Confirm both byte sequences before
      // reusing a result. Keep the small measurements, not decoded images.
      const key=a.role+'/'+a.checksum+'/'+b.checksum;
      const match=cache.get(key);
      if(match && identical(a.data,match.a) && identical(b.data,match.b)) return match.delta;
      const mask=tint(a.role);
      const delta=Promise.all([left.read(a.path,mask),right.read(b.path,mask)])
        .then(([x,y])=>measure(x,y,a.size,a.role));
      cache.set(key,{a:a.data,b:b.data,delta});
      return delta;
    }
    async function row(path) {
      const a=left.entries.get(path), b=right.entries.get(path);
      const {name,role,density,size}=a||b;
      const delta=await inspect(a,b);
      counts[delta.kind]++;
      if(group(delta)!=='stable') {changed++;changedNames.add(name);}
      pixels+=delta.changed||0;
      return {name,role,density,size,path,...delta};
    }
    // Limit concurrent decoders to four pairs even on large projects.
    const pending=[];
    for(const path of paths) {
      if(!await progress(rows.length+pending.length,paths.size)) return null;
      pending.push(path);
      if(pending.length===4) rows.push(...await Promise.all(pending.splice(0).map(row)));
    }
    rows.push(...await Promise.all(pending.map(row)));
    sortRows(rows);
    const added=[...right.names].filter(n=>!left.names.has(n)).sort();
    const removed=[...left.names].filter(n=>!right.names.has(n)).sort();
    return {before:left.names.size,after:right.names.size,added,removed,counts,
      icons:changedNames.size,changed,pixels,rows};
  }

  const regionKeys=['before','after','lost','new','split','joined'];
  function table({rows}) {
    const attributes=['旧版','新版','消失','新增','分开','相连'];
    const region=key=>attributes.map(s=>key+s);
    const lines=[['资源名','用途','密度','边长','结果','变化格数','越过128变实','越过128变淡',
      '不透明度上升','不透明度下降','定位X','定位Y','旧版不透明度','新版不透明度',
      ...region('笔画'),...region('孔洞'),'资源路径']];
    for(const r of rows) lines.push([r.name,roles[r.role],r.density,r.size||'',kinds[r.kind],r.changed,
      r.lit,r.dim,r.gain,r.loss,r.peak?.x,r.peak?.y,r.peak?.from,r.peak?.to,
      ...regionKeys.map(key=>r.strokes?.[key]),...regionKeys.map(key=>r.holes?.[key]),r.path]);
    return lines.map(cells=>cells.map(value=>value??''));
  }
  return {compare,reverse,measure,track,table,tint,distance,kinds,roles,group};
})();
