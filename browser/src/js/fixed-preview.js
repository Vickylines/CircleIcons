// Canvas is a view, not storage. Retain straight-alpha samples for export
// and for the next resize, even after the user has viewed the preview.
const FixedPreview=(()=>{
  const art=fixedArt({prepareIcon,extractMask,stretchContrast},Sampling);
  const frames=new WeakMap();
  const masks=new WeakMap();

  function surface(frame) {
    const canvas=document.createElement('canvas');
    canvas.width=frame.width;canvas.height=frame.height;
    canvas.getContext('2d').putImageData(new ImageData(frame.data,frame.width,frame.height),0,0);
    frames.set(canvas,frame);
    return canvas;
  }

  function aperture(image) {
    if(!masks.has(image)) {
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=432;
      const context=canvas.getContext('2d');
      context.drawImage(image,0,0);
      const frame=context.getImageData(0,0,432,432);
      const small=Sampling.resize(frame,432,null,[72,72,288,288]);
      masks.set(image,{frame,alpha:art.alpha(small),coverage:art.alpha(frame)});
    }
    return masks.get(image);
  }

  function coverage({round,launcher}) {
    return {round:aperture(round).coverage,launcher:aperture(launcher).coverage};
  }

  function shapes({round,launcher}) {
    return {round:surface(art.glyph(round,432)),launcher:surface(art.glyph(launcher,432))};
  }

  function icon(frame,dimensions,masks,label) {
    const plan=art.arrange(frame);
    const {mark,mode}=art.notification(frame,plan);
    return {key:'custom',fixed:true,strip:Sampling.strip(frame),source:surface(frame),dimensions,masks,label,title:label,mode,
      mark:surface(mark),plan:{layers:plan.layers,fill:plan.fill,emptyMark:plan.emptyMark,
        background:surface(plan.background),foreground:ratio=>surface(plan.foreground(ratio))}};
  }

  function widen(item) {
    const {source,target}=item.strip;
    const image=Sampling.resize(frames.get(item.source),432,source,target);
    const label=item.label.replace(/\.png$/i,'')+'_wide.png';
    return icon(image,'432 × 432',item.masks,label);
  }

  async function read(file) {
    if(file.size>20*1024*1024) throw Error('图片超过 20 MB，请先缩小文件。');
    const frame=await PngSource.read(new Uint8Array(await file.arrayBuffer()),AssetPack);
    return {source:Sampling.fit(frame,432),dimensions:frame.width+' × '+frame.height};
  }

  function resize(image,size) {
    return surface(Sampling.resize(frames.get(image),size));
  }

  function desktop(background,foreground,mask) {
    return surface(art.desktop(frames.get(background),frames.get(foreground),aperture(mask).frame));
  }

  function layer(mark,ratio) {
    return surface(art.themed(frames.get(mark),ratio));
  }

  // A manually edited or repaired mask is kept by Proof as white coverage.
  function png(image) {
    const frame=frames.get(image)||art.glyph(Proof.alpha(image),image.width);
    return FixedEncoding.png(frame,AssetPack.crc32);
  }

  return {icon,read,widen,coverage,shapes,resize,layer,desktop,aperture,png,has:image=>frames.has(image),
    pixels:image=>frames.get(image).data};
})();
