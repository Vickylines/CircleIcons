export const AssetPack = (() => {
  const encoder = new TextEncoder();
  const table = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let j = 0; j < 8; j++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    return n;
  });

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i=0;i<bytes.length;i++) crc = table[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function archive(files) {
    const data = [], directory = [];
    let offset = 0, centralLength = 0;
    for (const [path, bytes] of files) {
      const name = encoder.encode(path);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(12, 0x21, true); // Stable DOS epoch, 1980-01-01.
      local.setUint32(14, crc32(bytes), true);
      local.setUint32(18, bytes.length, true);
      local.setUint32(22, bytes.length, true);
      local.setUint16(26, name.length, true);
      const entry = new DataView(new ArrayBuffer(46));
      entry.setUint32(0, 0x02014b50, true);
      entry.setUint16(4, 20, true);
      new Uint8Array(entry.buffer).set(new Uint8Array(local.buffer, 4), 6);
      entry.setUint32(42, offset, true);
      data.push(local.buffer, name, bytes);
      directory.push(entry.buffer, name);
      offset += 30 + name.length + bytes.length;
      centralLength += 46 + name.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, centralLength, true);
    end.setUint32(16, offset, true);
    return new Blob([...data, ...directory, end.buffer], { type: 'application/zip' });
  }

  const text = new TextDecoder();
  const densities = new Map([['mdpi',24],['hdpi',36],['xhdpi',48],['xxhdpi',72],['xxxhdpi',96]]);

  function describe(path) {
    let m = /^res\/drawable-([a-z]+)\/ic_ci_([a-z][a-z0-9_]{0,31})_notification\.png$/.exec(path);
    if (m && densities.has(m[1])) return {name:m[2],role:'notification',density:m[1],size:densities.get(m[1])};
    m = /^res\/mipmap-([a-z]+)\/ic_ci_([a-z][a-z0-9_]{0,31})_launcher\.png$/.exec(path);
    if (m && densities.has(m[1])) return {name:m[2],role:'launcher',density:m[1],size:2*densities.get(m[1])};
    m = /^res\/drawable-nodpi\/ci_([a-z][a-z0-9_]{0,31})_(themed|foreground|background)\.png$/.exec(path);
    if (m) return {name:m[1],role:m[2],density:'nodpi',size:432};
    m = /^res\/mipmap-(anydpi-v(?:26|33))\/ic_ci_([a-z][a-z0-9_]{0,31})_launcher\.xml$/.exec(path);
    if (m) return {name:m[2],role:'xml',density:m[1],size:0};
  }

  // Read just the STORE dialect written by archive(). Resource names come
  // from the ZIP, never from its HTML preview or from report.csv.
  function open(bytes) {
    const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const u16 = i=>view.getUint16(i,true), u32 = i=>view.getUint32(i,true);
    const end=bytes.length-22;
    const format='请选择「项目导出」下载的原始 ZIP。';
    if (end<0 || u32(end)!==0x06054b50 || u16(end+20)!==0) throw new Error(format);
    const count=u16(end+10), start=u32(end+16);
    if (start+u32(end+12)!==end || count>363) throw new Error(format);
    const entries=new Map(), names=new Set(), seen=new Set();
    let position=start;
    for(let i=0;i<count;i++) {
      if(position+46>end || u32(position)!==0x02014b50 || u16(position+10)!==0) throw new Error(format);
      const local=u32(position+42), size=u32(position+20), length=u16(position+28);
      const offset=local+30+length;
      const path=text.decode(bytes.subarray(position+46,position+46+length));
      if (offset+size>start || u32(local)!==0x04034b50 || u16(local+8)!==0 ||
          u16(local+26)!==length || u16(local+28)!==0 || u32(local+18)!==size || u32(local+22)!==size ||
          u32(position+24)!==size || path!==text.decode(bytes.subarray(local+30,offset)) || seen.has(path))
        throw new Error(format);
      seen.add(path);
      const info=describe(path);
      if (info) {
        const data=bytes.subarray(offset,offset+size);
        const checksum=u32(position+16);
        if(crc32(data)!==checksum) throw new Error('资源校验失败，'+path);
        if(info.size) header(data,info.size);
        entries.set(path,{path,...info,data,checksum});
        names.add(info.name);
      } else if (!['report.csv','README.txt','index.html'].includes(path)) throw new Error(format);
      position+=46+length+u16(position+30)+u16(position+32);
    }
    if (position!==end || !entries.size || names.size>24) throw new Error(format);
    return {entries,names,read:(path,alphaOnly)=>rgba(entries.get(path),alphaOnly)};
  }

  const invalid='图片应为项目导出尺寸的 8 位 RGBA PNG。';
  const big = (b,i)=>b[i]*16777216 + (b[i+1]<<16) + (b[i+2]<<8) + b[i+3];
  function header(data,size) {
    if(data.length<33 || big(data,0)!==0x89504e47 || big(data,4)!==0x0d0a1a0a ||
       big(data,8)!==13 || big(data,12)!==0x49484452 || big(data,16)!==size || big(data,20)!==size ||
       big(data,24)!==0x08060000 || data[28]!==0) throw new Error(invalid);
  }

  function paeth(a,b,c) {
    const p=a+b-c, x=Math.abs(p-a), y=Math.abs(p-b), z=Math.abs(p-c);
    return x<=y && x<=z ? a : y<=z ? b : c;
  }

  // Canvas readback can premultiply colour channels. Decode the exported
  // RGBA samples directly so the CLI and all browsers compare the same bytes.
  async function rgba({data,size},alphaOnly=false) {
    const chunks=[];
    for (let start=33; start+12<=data.length;) {
      const length=big(data,start), kind=big(data,start+4);
      if(start+12+length>data.length) throw new Error(invalid);
      if(kind===0x49444154) chunks.push(data.subarray(start+8,start+8+length));
      start+=length+12;
      if(kind===0x49454e44) break;
    }
    const stride=size*4;
    const encoded=await inflate(chunks,(stride+1)*size);
    return unfilter(encoded,stride,size,4,alphaOnly);
  }

  async function inflate(chunks,length) {
    const stream=new Blob(chunks).stream().pipeThrough(new DecompressionStream('deflate'));
    const reader=stream.getReader(), encoded=new Uint8Array(length);
    let filled=0;
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      if (filled+value.length>encoded.length) {
        await reader.cancel();
        throw new Error(invalid);
      }
      encoded.set(value,filled);
      filled+=value.length;
    }
    if(filled!==encoded.length) throw new Error(invalid);
    return encoded;
  }

  function unfilter(encoded,stride,height,channels,alphaOnly=false) {
    const pixels=new Uint8Array(stride*height);
    // In RGBA PNGs, every filter predicts alpha exclusively from alpha.
    // A tinted glyph never needs reconstruction of the other channels.
    const step=alphaOnly?4:1;
    for(let row=0;row<height;row++) {
      const first=row*stride, end=first+stride, offset=row+1;
      const method=encoded[first+row];
      if(method===0 || (method===2 && row===0)) {
        pixels.set(encoded.subarray(first+offset,end+offset),first);
        continue;
      }
      if(method>4) throw new Error(invalid);
      const start=first+(alphaOnly?3:0);
      if(method===1) {
        for(let i=start;i<end;i+=step)
          pixels[i]=encoded[i+offset]+(i-first>=channels?pixels[i-channels]:0);
      } else if(method===2) {
        for(let i=start;i<end;i+=step)
          pixels[i]=encoded[i+offset]+pixels[i-stride];
      } else {
        for(let i=start;i<end;i+=step) {
          const a=i-first>=channels ? pixels[i-channels] : 0;
          const b=row ? pixels[i-stride] : 0;
          const c=row && i-first>=channels ? pixels[i-stride-channels] : 0;
          pixels[i]=encoded[i+offset] + (method===3?(a+b)>>1 : paeth(a,b,c));
        }
      }
    }
    return pixels;
  }

  return {archive,open,rgba,describe,inflate,unfilter,crc32};
})();
