// Separable coverage filtering for straight-alpha RGBA. Axis weights
// add to the exact covered fraction of a destination pixel in Q16.
export const Sampling = (() => {
  const UNIT=65536;

  function axis(size,start,length,offset,extent) {
    const edges=new Uint32Array(size+1);
    const taps=[], weights=[];
    const step=length/extent;
    for(let j=0;j<size;j++) {
      const left=Math.max(offset,j), right=Math.min(offset+extent,j+1);
      const coverage=right-left;
      if(coverage>0) {
        let used=0;
        function add(index,end) {
          if(end===used) return;
          taps.push(index);
          weights.push(end-used);
          used=end;
        }
        const total=Math.round(coverage*UNIT);
        if(step>1) {
          // For a reduction use the area intercepted by each source cell.
          const a=start+(left-offset)*step;
          const b=Math.min(start+length,start+(right-offset)*step);
          const last=Math.ceil(b)-1;
          for(let i=Math.floor(a);i<last;i++)
            add(i,Math.round((i+1-a)*UNIT/step));
          add(last,total);
        } else {
          // For magnification interpolate between source cell centres.
          const centre=start+((left+right)*.5-offset)*step-.5;
          const i=Math.floor(centre);
          const first=Math.max(start,i), next=Math.min(start+length-1,i+1);
          if(first!==next) add(first,Math.round(coverage*(i+1-centre)*UNIT));
          add(next,total);
        }
      }
      edges[j+1]=taps.length;
    }
    return {edges,taps:Uint32Array.from(taps),weights:Uint32Array.from(weights)};
  }

  // Intermediate channels are RGBA with RGB premultiplied by the full
  // eight-bit alpha. Max 255*255*65536 fits unsigned 32-bit storage.
  // The vertical sums fit exactly in 48 bits. Round to bytes only once.
  function resize(image,size,source,target) {
    const {data,width,height}=image;
    const [x,y,w,h]=source||[0,0,width,height];
    const [dx,dy,dw,dh]=target||[0,0,size,size];
    if(x===0 && y===0 && dx===0 && dy===0 && w===width && h===height &&
       width===size && height===size && dw===size && dh===size) return image;
    const result=new Uint8ClampedArray(size*size*4);
    if(!dw || !dh) return square(result,size);
    const a=axis(size,x,w,dx,dw), b=axis(size,y,h,dy,dh);
    const rowSize=size*4;
    const mid=new Uint32Array(rowSize*h);
    let write=0;
    for(let row=y;row<y+h;row++) {
      const base=row*width*4;
      for(let col=0;col<size;col++) {
        let r=0,g=0,blue=0,alpha=0;
        for(let s=a.edges[col];s<a.edges[col+1];s++) {
          const i=base+a.taps[s]*4, u=data[i+3]*a.weights[s];
          r+=data[i]*u;g+=data[i+1]*u;blue+=data[i+2]*u;alpha+=u;
        }
        mid[write++]=r;mid[write++]=g;mid[write++]=blue;mid[write++]=alpha;
      }
    }
    for(let row=0;row<size;row++) {
      const base=row*rowSize;
      for(let col=0;col<rowSize;col+=4) {
        let r=0,g=0,blue=0,alpha=0;
        for(let s=b.edges[row];s<b.edges[row+1];s++) {
          const i=(b.taps[s]-y)*rowSize+col,u=b.weights[s];
          r+=mid[i]*u;g+=mid[i+1]*u;blue+=mid[i+2]*u;alpha+=mid[i+3]*u;
        }
        const n=Math.round(alpha/(UNIT*UNIT));
        if(!n) continue;
        const i=base+col;
        result[i]=Math.round(r/alpha); result[i+1]=Math.round(g/alpha);
        result[i+2]=Math.round(blue/alpha); result[i+3]=n;
      }
    }
    return square(result,size);
  }

  function square(data,size) {
    return {data,width:size,height:size};
  }

  function fit(image,size) {
    const {width,height}=image;
    const ratio=size/Math.max(width,height);
    const w=Math.max(1,Math.round(width*ratio)), h=Math.max(1,Math.round(height*ratio));
    return resize(image,size,null,[Math.floor((size-w)/2),Math.floor((size-h)/2),w,h]);
  }

  function over(background,foreground) {
    const {data:b,width}=background,f=foreground.data;
    const out=new Uint8ClampedArray(b.length);
    for(let i=0;i<b.length;i+=4) {
      const k=f[i+3]*255, j=b[i+3]*(255-f[i+3]), alpha=k+j;
      if(alpha) {
        out[i]=Math.round((f[i]*k+b[i]*j)/alpha);
        out[i+1]=Math.round((f[i+1]*k+b[i+1]*j)/alpha);
        out[i+2]=Math.round((f[i+2]*k+b[i+2]*j)/alpha);
        out[i+3]=Math.round(alpha/255);
      }
    }
    return square(out,width);
  }

  function clip(image,mask) {
    const out=image.data.slice();
    for(let i=0;i<out.length;i+=4) {
      out[i+3]=Math.round(out[i+3]*mask.data[i+3]/255);
      if(!out[i+3]) out[i]=out[i+1]=out[i+2]=0;
    }
    return square(out,image.width);
  }
  // For very narrow artwork offer an additional ratio, keeping the long
  // axis and centre. Two columns at mdpi correspond to 36 of 432 pixels.
  function strip(image) {
    const {width,height,data}=image;
    let x=width,y=height,right=0,bottom=0;
    for(let i=3;i<data.length;i+=4) {
      if(!data[i]) continue;
      const col=(i>>2)%width,row=((i>>2)/width)|0;
      x=Math.min(x,col);y=Math.min(y,row);
      right=Math.max(right,col+1);bottom=Math.max(bottom,row+1);
      if(right-x>=36&&bottom-y>=36) return null;
    }
    const w=right-x,h=bottom-y,short=Math.min(w,h),long=Math.max(w,h);
    if(short<1||long<12*short||long<=36) return null;
    const a=Math.max(36,w),b=Math.max(36,h);
    const left=Math.min(width-a,Math.max(0,x+(w-a)/2));
    const top=Math.min(height-b,Math.max(0,y+(h-b)/2));
    return {short,source:[x,y,w,h],target:[left,top,a,b]};
  }
  return {axis,resize,square,fit,over,clip,strip};
})();
