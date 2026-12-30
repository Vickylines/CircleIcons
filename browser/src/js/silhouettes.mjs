// Compare notification alpha at its exported position, then after translating
// the second icon by at most 1 dp. Pixel centres stay on the integer grid.
export const Silhouettes = (() => {
  const searches = new Map();
  function shifts(size) {
    if (searches.has(size)) return searches.get(size);
    const radius = Math.floor(size / 24), list = [];
    for (let y=-radius;y<=radius;y++) for (let x=-radius;x<=radius;x++) {
      const distance=x*x+y*y;
      if (576*distance<=size*size) list.push({x,y,distance});
    }
    list.sort((a,b)=>a.distance-b.distance || a.y-b.y || a.x-b.x);
    searches.set(size,list);
    return list;
  }

  // Store the partial pixels individually. A full-coverage run only needs
  // two lookups in the row sums of the opposing plane.
  function prepare(alpha) {
    // The last column closes runs shifted onto the very last pixel.
    const size=Math.sqrt(alpha.length), pad=Math.floor(size/24), stride=size+2*pad+1;
    const pixels=new Uint8Array(stride*stride);
    const prefix=new Uint16Array(pixels.length);
    const spans=[], edge=[], values=[];
    let mass=0, ink=0;
    for (let y=0;y<size;y++) {
      let start=-1, total=0;
      for (let x=0;x<stride;x++) {
        const k=(y+pad)*stride+x;
        const a=x>=pad && x<pad+size ? alpha[y*size+x-pad] & 255 : 0;
        pixels[k]=a;
        prefix[k]=total;
        total+=a;
        if (a>=128) ink++;
        if (a===255) {
          if (start<0) start=k;
        } else {
          if (start>=0) { spans.push(start,k); start=-1; }
          if (a) { edge.push(k); values.push(a); }
        }
      }
      mass+=total;
    }
    return {alpha,size,stride,mass,ink,pixels,prefix,spans:Uint16Array.from(spans),
      edge:Uint16Array.from(edge),values:Uint8Array.from(values)};
  }

  function overlap({spans,edge,values},{pixels,prefix},offset) {
    let amount=0;
    for (let k=0;k<spans.length;k+=2)
      amount+=prefix[spans[k+1]+offset]-prefix[spans[k]+offset];
    for (let k=0;k<edge.length;k++)
      amount+=Math.min(values[k],pixels[edge[k]+offset]);
    return amount;
  }

  function compare(a,b) {
    const {size,stride,mass:left}=a, right=b.mass;
    const reverse=b.edge.length+b.spans.length < a.edge.length+a.spans.length;
    const from=reverse ? b : a, to=reverse ? a : b;
    const fixed=overlap(from,to,0);
    let best=fixed,dx=0,dy=0;
    const limit=Math.min(left,right), offsets=shifts(size);
    for (let i=1;i<offsets.length && best<limit;i++) {
      const {x,y}=offsets[i];
      const amount=overlap(from,to,(reverse?1:-1)*(x+y*stride));
      if (amount>best) { best=amount; dx=x; dy=y; }
    }
    return {size,left,right,fixed,best,dx,dy};
  }

  // A pixel with alpha a < b changes the silhouette for exactly the
  // thresholds a+1 through b. Accumulate these intervals in one pass.
  function thresholds(a,b) {
    const counts=new Int32Array(257);
    let different=0;
    for (let i=0;i<a.length;i++) {
      const x=a[i]&255, y=b[i]&255;
      if (x===y) continue;
      different++;
      counts[Math.min(x,y)+1]++;
      counts[Math.max(x,y)+1]--;
    }
    let same=0;
    for (let i=1;i<=255;i++) {
      counts[i]+=counts[i-1];
      if (!counts[i]) same++;
    }
    return {different,outline:counts[128],same,counts};
  }

  function measure(a,b) {
    const {different,outline,same}=thresholds(a.alpha,b.alpha);
    return {...compare(a,b),leftInk:a.ink,rightInk:b.ink,different,outline,same};
  }

  // Callers can yield between pairs without interrupting one calculation.
  function* pairs(items) {
    for (let i=0;i<items.length;i++) for (let j=i+1;j<items.length;j++) {
      const levels=items[i].map((a,k)=>measure(a,items[j][k]));
      yield {i,j,levels};
    }
  }

  function state({left,right,fixed,best}) {
    if (!left || !right) return 'empty';
    if (left+right===2*fixed) return 'identical';
    if (left+right===2*best) return 'translated';
    return 'different';
  }

  function ratio(level,align=true) {
    const {left,right,fixed,best}=level;
    if (!left || !right) return null;
    return 2*(align ? best : fixed)/(left+right);
  }

  function percent(r) {
    if (r===null) return '空白';
    if (r===0 || r===1) return r*100+'%';
    if (r>0.999) return '>99.9%';
    if (r<0.001) return '<0.1%';
    return (r*100).toFixed(1)+'%';
  }

  function table(names,pairs) {
    const header=['first','second','size','left','right','fixed','best','dx','dy','left_ink','right_ink',
      'different','outline','same','state','fixed_ratio','best_ratio'];
    const rows=[header];
    for (const {i,j,levels} of pairs) for (const r of levels)
      rows.push([names[i],names[j],r.size,r.left,r.right,r.fixed,r.best,r.dx,r.dy,r.leftInk,r.rightInk,
        r.different,r.outline,r.same,state(r),ratio(r,false)??'',ratio(r)??'']);
    return rows;
  }

  // Names must be validated Android identifiers. Keep offsets numeric for
  // spreadsheets, including negative values.
  function csv(names,pairs) {
    return '\uFEFF'+table(names,pairs).map(row=>row.join(',')).join('\r\n')+'\r\n';
  }

  return {prepare,compare,thresholds,measure,pairs,state,ratio,percent,table,csv};
})();
