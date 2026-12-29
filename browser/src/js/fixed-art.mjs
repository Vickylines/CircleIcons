// Render one normalized PNG using the same Java analysis as the live
// preview. The caller provides the Java exports and the pixel sampler.
export function fixedArt(kernel,sampling) {
  const LAYER=432,VIEW=288;
  const {prepareIcon,extractMask,stretchContrast}=kernel;
  const {resize,square,over,clip}=sampling;

  function raster(image,size) {
    const {data}=resize(image,size);
    const pixels=new Int32Array(size*size);
    for(let i=0,p=0;i<pixels.length;i++,p+=4)
      pixels[i]=(data[p+3]<<24)|(data[p]<<16)|(data[p+1]<<8)|data[p+2];
    return pixels;
  }

  function plane(pixels,size) {
    const data=new Uint8ClampedArray(4*pixels.length);
    for(let i=0,k=0;i<pixels.length;i++,k+=4) {
      const a=pixels[i]>>>24;
      if(a) {
        data[k]=(pixels[i]>>>16)&255;data[k+1]=(pixels[i]>>>8)&255;
        data[k+2]=pixels[i]&255;data[k+3]=a;
      }
    }
    return square(data,size);
  }

  function glyph(alpha,side) {
    const data=new Uint8ClampedArray(alpha.length*4);
    for(let i=0,k=0;i<alpha.length;i++,k+=4) {
      if(!alpha[i])continue;
      data[k]=data[k+1]=data[k+2]=255;
      data[k+3]=alpha[i]&255;
    }
    return square(data,side);
  }

  function alpha(image) {
    const values=new Int8Array(image.data.length/4);
    for(let i=0;i<values.length;i++)values[i]=image.data[i*4+3];
    return values;
  }

  function arrange(source) {
    const pixels=raster(source,256), ramp=new Int32Array(64*64), box=new Float64Array(6);
    const fill=prepareIcon(pixels,ramp,box);
    if(fill==='EMPTY') throw Error('图片是透明的，请选择带有可见图案的文件。');
    const cut=plane(pixels,256);
    const background=resize(plane(ramp,64),LAYER);
    const layers={background,cut,box};
    return {fill,emptyMark:box[4]===0,layers,background,foreground:ratio=>place(layers,ratio)};
  }

  function place({cut,box},ratio=1) {
    const [x,y,w,h,spanX,spanY]=box;
    const a=VIEW*spanX*ratio, b=VIEW*spanY*ratio;
    return resize(cut,LAYER,[x,y,w,h],[(LAYER-a)/2,(LAYER-b)/2,a,b]);
  }

  function notification(source,plan) {
    const pixels=raster(source,128);
    const mode=extractMask(pixels);
    if(mode==='KEEP') return {mode,mark:glyph(alpha(resize(source,256)),256)};
    if(mode==='MASK') return {mode,mark:resize(plane(pixels,128),256)};
    const flat=over(resize(plan.background,128),resize(plan.foreground(),128));
    const values=new Int8Array(128*128);
    for(let i=0,k=0;i<values.length;i++,k+=4)
      values[i]=Math.round((flat.data[k]+flat.data[k+1]+flat.data[k+2])/3);
    stretchContrast(values);
    return {mode,mark:resize(glyph(values,128),256,null,[-64,-64,384,384])};
  }

  function desktop(background,foreground,mask) {
    const pad=(LAYER-VIEW)/2;
    return clip(resize(over(background,foreground),LAYER,[pad,pad,VIEW,VIEW]),mask);
  }

  function themed(mark,ratio=.88) {
    const extent=Math.round(VIEW*ratio), pad=(LAYER-extent)/2;
    return resize(mark,LAYER,null,[pad,pad,extent,extent]);
  }

  // The preview has already analysed the source. Clone its measured layers
  // to the export worker and keep every intermediate raster off the DOM.
  function files({paths,layers,ratio,mask,master,tiles},png) {
    const foreground=place(layers,ratio),background=layers.background;
    const home=desktop(background,foreground,glyph(mask,LAYER));
    const images={FOREGROUND:foreground,BACKGROUND:background,THEMED:themed(glyph(master,256))};
    const encoder=new TextEncoder();
    return paths.map(([path,kind,size,text])=>{
      if(kind==='TEXT')return [path,encoder.encode(text)];
      const image=kind==='NOTIFICATION'?glyph(tiles.get(size),size):
        kind==='LAUNCHER'?resize(home,size):images[kind];
      return [path,png(image)];
    });
  }

  return {arrange,notification,desktop,themed,alpha,glyph,files};
}
