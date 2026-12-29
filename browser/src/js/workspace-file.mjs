// A .circleicons file is a gzip stream containing one versioned JSON document.
// Source pixels are the normalized working canvas, without the original file's
// path, metadata or extra frames. Alpha arrays are independent of PNG codecs.
export const WorkspaceFile = (() => {
  const standard='circleicons.workspace/2';
  const fixed='circleicons.workspace/3';
  const legacy='circleicons.workspace/1';
  const capacity=32*1024*1024;

  function encode(values) {
    const bytes=new Uint8Array(values.buffer,values.byteOffset,values.byteLength);
    if(bytes.toBase64)return bytes.toBase64();
    const chunks=[];
    for (let i=0;i<bytes.length;i+=8192)
      chunks.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
    return btoa(chunks.join(''));
  }

  function decode(source,count,Type=Int8Array) {
    if (typeof source!=='string' || source.length!==Math.ceil(count/3)*4)
      throw Error('工程里的图像尺寸有误。');
    if(Uint8Array.fromBase64) {
      const bytes=Uint8Array.fromBase64(source);
      if(bytes.length!==count)throw Error('工程里的像素数据不完整。');
      return new Type(bytes.buffer,bytes.byteOffset,bytes.length);
    }
    const binary=atob(source);
    if (binary.length!==count) throw Error('工程里的像素数据不完整。');
    const bytes=new Type(count);
    for (let i=0;i<count;i++) bytes[i]=binary.charCodeAt(i);
    return bytes;
  }

  function layers(icon,steps,legacy=false) {
    const {name,initial,scale,mask,repairs,manual}=icon;
    if (typeof name!=='string' || typeof initial!=='string' ||
        !Number.isInteger(scale) || scale<60 || scale>110 || !['round','launcher'].includes(mask) ||
        !Array.isArray(repairs) || !repairs.every(size=>steps.some(step=>step.size===size)))
      throw Error('请检查工程中的资源名、尺寸和蒙版。');
    const master=decode(icon.master,256*256);
    const tiles=steps.map(({size})=>decode(icon.tiles[size],size*size));
    const alternatives=legacy ? null : steps.map(({size},index)=>{
      const encoded=icon.alternatives?.[size];
      return encoded===null ? tiles[index] : decode(encoded,size*size);
    });
    return {master,tiles,alternatives,manual:manual===undefined?null:decode(manual,24*24,Uint8Array)};
  }

  function masks(project) {
    return (project.masks||[]).map(pair=>({
      round:decode(pair.round,432*432),launcher:decode(pair.launcher,432*432)
    }));
  }

  function bytes(project) {
    const format=project.icons.some(icon=>icon.art?.sampler==='area1')?fixed:standard;
    const data=new TextEncoder().encode(JSON.stringify({format,project}));
    if(data.length>capacity)throw Error('工程超过 32 MiB，请将选择记录单独导出。');
    return data;
  }

  async function pack(project) {
    const stream=new Blob([bytes(project)]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Response(stream).blob();
  }

  async function unpack(blob,limit) {
    const reader=blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const parts=[];
    let length=0;
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      length+=value.length;
      if (length>capacity) {
        await reader.cancel();
        throw Error('工程内容超过 32 MiB。');
      }
      parts.push(value);
    }
    const doc=JSON.parse(await new Blob(parts).text());
    const project=doc?.project;
    if (![fixed,standard,legacy].includes(doc?.format) || !Array.isArray(project?.icons) || !project.icons.length ||
        project.icons.length>limit || !Number.isInteger(project.selected) ||
        project.selected<0 || project.selected>=project.icons.length)
      throw Error('请选择本实验室保存的工程。');
    return {project,legacy:doc.format===legacy};
  }

  return {encode,decode,bytes,pack,unpack,layers,masks};
})();
