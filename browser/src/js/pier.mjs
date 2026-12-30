// Six original ferry signals on a 24 dp grid. The two colours share one
// silhouette in the first pair. No platform font or canvas rasterizer is used.
export const Pier=(()=>{
  const names=['arrive','depart','arrive_mark','depart_mark','arrive_bow','depart_bow'];

  function boat(x,y) {
    const hull=x<=9 && y>=10.5+0.3*x && y<=18.6-0.32*x && x<=9-0.7*(y-13.2);
    const roof=x<3 && y>=2.2 && y<=6.2;
    const window=x>=1 && x<=5.2 && y>=6.9 && y<=9.2+0.2*x;
    const cabin=x<=7.2 && y>=5 && y<=10.5+0.3*x && !window;
    const wave=17.9+0.38*Math.abs(x-5.6);
    return hull || cabin || roof || (x<=9 && y>=wave && y<wave+2);
  }

  function arrow(x,y) {
    return (x<1 && y>=0 && y<3) || (x<2.4 && y>=2 && y<4.5-x);
  }

  function shape(version,arriving,x,y) {
    if (version===0) return boat(x,y);
    if (version===1) return boat(x,y) && !arrow(x,arriving?y-12:16.5-y);
    const dock=x<9.8 && y>=14.8 && y<21.5 && (x>=7.6 || y>=19.2);
    const bow=x<8.5 && y>=12.5+0.27*x && y<=18.5-0.24*x && x<9-0.9*(y-14);
    const wave=19.1+0.28*Math.abs(x-5.2);
    const sea=x<9 && y>=wave && y<wave+1.9;
    const signal=arrow(x/2.5,arriving?(y-2.4)/3.2:(11-y)/2.15);
    return signal || (arriving?dock:bow||sea);
  }

  function draw(index) {
    const n=432, data=new Uint8ClampedArray(n*n*4);
    const arriving=index%2===0, version=index>>1;
    const rgb=arriving?[4,137,128]:[226,83,31];
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      if (!shape(version,arriving,Math.abs(x-215.5)/18,(y+.5)/18)) continue;
      const p=4*(y*n+x);
      data.set(rgb,p);
      data[p+3]=255;
    }
    return {data,width:n,height:n};
  }

  return {names,draw};
})();
