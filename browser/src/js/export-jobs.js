// All worker code comes from the offline lab itself. Inputs are structured
// clones of the measured layers. Editing stays on the main thread.
const ExportJobs=(()=>{
  function serve() {
    const art=fixedArt({},Sampling);
    const png=image=>FixedEncoding.png(image,AssetPack.crc32);
    self.onmessage=({data})=>{
      try {
        if(data.project) {
          const result=FixedEncoding.gzip(WorkspaceFile.bytes(data.project),AssetPack.crc32);
          self.postMessage({result},[result.buffer]);
        } else {
          const result=art.files(data,png);
          self.postMessage({result},result.map(([,bytes])=>bytes.buffer));
        }
      } catch(error) {
        self.postMessage({error:error.message});
      }
    };
  }

  // Each worker handles one item at a time. Batches keep their input order
  // even when the last image is the first one to finish encoding.
  function send(worker,data) {
    return new Promise((resolve,reject)=>{
      worker.onmessage=({data:{result,error}})=>error?reject(new Error(error)):resolve(result);
      worker.onerror=event=>reject(new Error(event.message));
      worker.postMessage(data);
    });
  }

  async function run(count,work) {
    const source=document.getElementById('export-core').textContent;
    const url=URL.createObjectURL(new Blob([source,'\n(',serve.toString(),')();'],{type:'text/javascript'}));
    const workers=[];
    try {
      for(let i=0;i<count;i++)workers.push(new Worker(url));
      return await work(workers.map(worker=>data=>send(worker,data)));
    } finally {
      for(const worker of workers)worker.terminate();
      URL.revokeObjectURL(url);
    }
  }

  async function pack(project) {
    const bytes=await run(1,([build])=>build({project}));
    return new Blob([bytes]);
  }

  function withImages(items,work) {
    const count=items.filter(item=>item.fixed).length;
    if(!count)return work([null]);
    const size=Math.min(count,3,Math.max(1,navigator.hardwareConcurrency-1));
    return run(size,work);
  }

  function build(item,name,worker) {
    const paths=[],tiles=new Map();
    const add=(...entry)=>paths.push(entry);
    if(name)projectAssets(name,add);
    else iconAssets(add);
    for(const {size} of Proof.steps)tiles.set(size,Proof.alpha(Proof.active(item,size).image));
    const {mask,scale}=item.current;
    return worker({paths,layers:item.plan.layers,ratio:scale/100,master:item.master,tiles,
      mask:FixedPreview.aperture(item.masks[mask]).coverage});
  }

  return {pack,withImages,build};
})();
