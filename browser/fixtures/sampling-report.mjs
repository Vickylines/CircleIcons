// Count and paint the connected regions using a flood fill. The build
// checks every threshold against the independent Java union-find sweep.
export const SamplingReport=(()=>{
  function regions(alpha,size,threshold) {
    const bitmap=new Uint8Array(alpha.length);
    const queue=new Int32Array(alpha.length);
    let strokes=0,holes=0,singles=0;
    for(let seed=0;seed<alpha.length;seed++) {
      if(bitmap[seed])continue;
      const ink=alpha[seed]>=threshold;
      queue[0]=seed;
      bitmap[seed]=ink?1:2;
      let count=1,edge=false;
      for(let head=0;head<count;head++) {
        const cell=queue[head],x=cell%size,y=(cell/size)|0;
        if(!x||x===size-1||!y||y===size-1)edge=true;
        for(let j=Math.max(y-1,0);j<=y+1&&j<size;j++) {
          const start=ink||j===y?Math.max(x-1,0):x;
          const end=ink||j===y?Math.min(x+1,size-1):x;
          for(let i=start;i<=end;i++) {
            const k=j*size+i;
            if(bitmap[k]||(alpha[k]>=threshold)!==ink)continue;
            bitmap[k]=ink?1:2;
            queue[count++]=k;
          }
        }
      }
      if(ink) strokes++;
      else if(!edge) {
        holes++;
        if(count===1)singles++;
        for(let i=0;i<count;i++)bitmap[queue[i]]=count===1?4:3;
      }
    }
    return {bitmap,strokes,holes,singles};
  }

  function disagreement(layers,threshold) {
    const [a,b,c]=layers;
    const edges=[];
    let changed=0;
    for(let k=0;k<a.length;k++) {
      const min=Math.min(a[k],b[k],c[k]),max=Math.max(a[k],b[k],c[k]);
      if(min===max)continue;
      changed++;
      if(min<threshold&&threshold<=max)edges.push(k);
    }
    return {changed,edges};
  }

  function csv(records,threshold) {
    const labels=['Chrome','Firefox','WebKit','固定采样'];
    const rows=[['图标','资源名','版本','边长','阈值','浏览器间不透明度差异','跨阈值格数',
      ...labels.flatMap(n=>[n+' 笔画',n+' 孔洞',n+' 单格孔洞'])]];
    for(const {name,title,edition,size,planes} of records) {
      const {changed,edges}=disagreement(planes,threshold);
      const counts=planes.flatMap(p=>{
        const {strokes,holes,singles}=regions(p,size,threshold);
        return [strokes,holes,singles];
      });
      rows.push([title,name,edition?'修订版':'初版',size,threshold,changed,edges.length,...counts]);
    }
    return '\ufeff'+rows.map(row=>row.join(',')).join('\r\n')+'\r\n';
  }
  return {regions,disagreement,csv};
})();
