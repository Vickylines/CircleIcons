// Interpret colour samples as straight-alpha sRGB. A source file is
// decoded once, independent of each canvas implementation's colour space.
export const PngSource = (() => {
  const adam7=[[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]];
  const channels=[1,0,3,1,2,0,4];
  const depths=[[1,2,4,8,16],[],[8,16],[1,2,4,8],[8,16],[],[8,16]];

  function passes(width,height,bits,interlaced) {
    const parts=[];
    for(const [x,y,dx,dy] of interlaced?adam7:[[0,0,1,1]]) {
      if(x>=width || y>=height) continue;
      const columns=Math.ceil((width-x)/dx), rows=Math.ceil((height-y)/dy);
      const stride=Math.ceil(columns*bits/8);
      parts.push({x,y,dx,dy,columns,rows,stride,length:(stride+1)*rows});
    }
    return parts;
  }

  function samples(raw,part,meta,output) {
    const {x,y,dx,dy,columns,rows,stride}=part;
    const {width,type,bits,palette,key}=meta;
    const max=(1<<bits)-1;
    const key16=i=>key[i]*256+key[i+1];
    const gray=key&&type===0?key16(0):-1;
    const colour=key&&type===2?[key16(0),key16(2),key16(4)]:null;
    const n=channels[type];
    if(type===6 && bits===8 && dx===1 && dy===1) {
      output.set(raw);
      return;
    }
    let base=0;
    function sample(k) {
      if(bits===8) return raw[base+k];
      if(bits===16) return raw[base+2*k]*256+raw[base+2*k+1];
      const offset=k*bits;
      return (raw[base+(offset>>3)]>>(8-bits-(offset&7)))&max;
    }
    const byte=bits===8?v=>v:v=>Math.round(v*255/max);
    for(let j=0;j<rows;j++,base+=stride) {
      let i=((y+dy*j)*width+x)*4;
      for(let u=0;u<columns*n;u+=n,i+=dx*4) {
        const a=sample(u);
        if(type===3) {
          if(a*3>=palette.length) throw Error('PNG 中的索引超出了调色板。');
          output[i]=palette[a*3];
          output[i+1]=palette[a*3+1];
          output[i+2]=palette[a*3+2];
          output[i+3]=key?.[a]??255;
        } else if(type===0||type===4) {
          output[i]=output[i+1]=output[i+2]=byte(a);
          output[i+3]=type===4?byte(sample(u+1)):a===gray?0:255;
        } else {
          const b=sample(u+1), c=sample(u+2);
          output[i]=byte(a);output[i+1]=byte(b);output[i+2]=byte(c);
          output[i+3]=type===6?byte(sample(u+3)):
            colour&&a===colour[0]&&b===colour[1]&&c===colour[2]?0:255;
        }
      }
    }
  }

  async function read(bytes,codec) {
    const error='请选择完整的 PNG 原图。';
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const get=i=>view.getUint32(i);
    if(bytes.length<45 || get(0)!==0x89504e47 || get(4)!==0x0d0a1a0a ||
       get(8)!==13 || get(12)!==0x49484452) throw Error(error);
    const width=get(16),height=get(20),bits=bytes[24],type=bytes[25];
    if(!width||!height||!depths[type]?.includes(bits)||bytes[26]||bytes[27]||bytes[28]>1)
      throw Error(error);
    if(width>4096||height>4096) throw Error('固定采样支持长边至多 4096 像素的 PNG。');
    const meta={width,bits,type};
    const chunks=[];
    let end=false;
    for(let offset=8;offset+12<=bytes.length;) {
      const count=get(offset), chunk=get(offset+4), first=offset+8, after=first+count;
      if(after+4>bytes.length || codec.crc32(bytes.subarray(offset+4,after))!==get(after))
        throw Error('PNG 数据校验失败。');
      if(chunk===0x49444154) chunks.push(bytes.subarray(first,after));
      if(chunk===0x504c5445) meta.palette=bytes.subarray(first,after);
      if(chunk===0x74524e53) meta.key=bytes.subarray(first,after);
      if(chunk===0x49454e44) {end=true;break;}
      offset=after+4;
    }
    if(!end||!chunks.length||(type===3&&(!meta.palette||meta.palette.length%3))) throw Error(error);
    const size=bits*channels[type];
    const parts=passes(width,height,size,bytes[28]);
    const encoded=await codec.inflate(chunks,parts.reduce((n,p)=>n+p.length,0));
    const data=new Uint8ClampedArray(width*height*4);
    let cursor=0;
    for(const part of parts) {
      const block=encoded.subarray(cursor,cursor+part.length);
      const raw=codec.unfilter(block,part.stride,part.rows,Math.ceil(size/8));
      samples(raw,part,meta,data);
      cursor+=part.length;
    }
    return {data,width,height};
  }
  return {read};
})();
