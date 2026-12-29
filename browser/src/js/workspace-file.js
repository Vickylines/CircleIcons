// A .circleicons file is a gzip stream containing one versioned JSON document.
// Source pixels are the normalized working canvas, without the original file's
// path, metadata or extra frames. Alpha arrays are independent of PNG codecs.
const WorkspaceFile = (() => {
  const format='circleicons.workspace/2';
  const legacy='circleicons.workspace/1';
  const capacity=32*1024*1024;

  function encode(values) {
    const bytes=new Uint8Array(values.buffer,values.byteOffset,values.byteLength);
    const chunks=[];
    for (let i=0;i<bytes.length;i+=8192)
      chunks.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
    return btoa(chunks.join(''));
  }

  function decode(source,count,Type=Int8Array) {
    if (typeof source!=='string' || source.length!==Math.ceil(count/3)*4)
      throw Error('工程里的图像尺寸有误。');
    const binary=atob(source);
    if (binary.length!==count) throw Error('工程里的像素数据不完整。');
    const bytes=new Type(count);
    for (let i=0;i<count;i++) bytes[i]=binary.charCodeAt(i);
    return bytes;
  }

  async function pack(project) {
    const blob=new Blob([JSON.stringify({format,project})]);
    if (blob.size>capacity) throw Error('工程超过 32 MiB，请将选择记录单独导出。');
    const stream=blob.stream().pipeThrough(new CompressionStream('gzip'));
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
    if (![format,legacy].includes(doc?.format) || !Array.isArray(project?.icons) || !project.icons.length ||
        project.icons.length>limit || !Number.isInteger(project.selected) ||
        project.selected<0 || project.selected>=project.icons.length)
      throw Error('请选择本实验室保存的工程。');
    return {project,legacy:doc.format===legacy};
  }

  return {encode,decode,pack,unpack};
})();
