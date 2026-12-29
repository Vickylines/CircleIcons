// A fixed-code DEFLATE stream makes identical RGBA rasters byte-identical
// without relying on a browser's Canvas encoder, zlib level or metadata.
export const FixedEncoding = (() => {
  function reverse(code,size) {
    let result=0;
    for(let i=0;i<size;i++) {result=(result<<1)|(code&1);code>>>=1;}
    return result;
  }
  const codes=new Uint16Array(288),lengths=new Uint8Array(288);
  for(let i=0;i<codes.length;i++) {
    const code=i<144 ? i+48 : i<256 ? i+256 : i<280 ? i-256 : i-88;
    const n=i<144 ? 8 : i<256 ? 9 : i<280 ? 7 : 8;
    codes[i]=reverse(code,n);
    lengths[i]=n;
  }
  const distances=Uint8Array.from({length:30},(_,i)=>reverse(i,5));
  const lengthBase=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
  const distanceBase=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
  function entries(base,max) {
    const result=new Uint8Array(max+1);
    for(let i=0;i<base.length;i++) result.fill(i,base[i],base[i+1]);
    return result;
  }
  const byLength=entries(lengthBase,258), byDistance=entries(distanceBase,32768);

  function adler(bytes) {
    let a=1,b=0;
    for(let i=0;i<bytes.length;) {
      const end=Math.min(i+5552,bytes.length);
      for(;i<end;i++) {a+=bytes[i];b+=a;}
      a%=65521;b%=65521;
    }
    return (b<<16)|a;
  }

  function zlib(data) {
    // A literal takes at most nine bits. A match is only used if its bit
    // cost is no greater than encoding the same run as literals.
    const out=new Uint8Array(Math.ceil(data.length*9/8)+16);
    out[0]=0x78;out[1]=0x01;
    let cursor=2,word=3,bits=3;
    function put(value,n) {
      word|=value<<bits;
      bits+=n;
      while(bits>=8) {out[cursor++]=word&255;word>>>=8;bits-=8;}
    }
    function emit(code) {put(codes[code],lengths[code]);}

    const heads=new Int32Array(65536),chain=new Int32Array(32768);
    function remember(p) {
      const slot=((data[p]*251+data[p+1])*251+data[p+2])&65535;
      const hit=heads[slot];
      chain[p&32767]=hit;
      heads[slot]=p+1;
      return hit-1;
    }
    const size=data.length;
    let pos=0;
    while(pos+2<size) {
      const limit=Math.min(258,size-pos);
      const first=Math.max(0,pos-32768);
      let match=remember(pos),length=2,distance=0;
      for(let tries=0;match>=first&&tries<16;tries++) {
        if(data[match+length]===data[pos+length]&&data[match]===data[pos]) {
          let n=1;
          while(n<limit&&data[match+n]===data[pos+n]) n++;
          if(n>length) {
            length=n;distance=pos-match;
            if(n===limit)break;
          }
        }
        if(match+32768===pos) break;
        match=chain[match&32767]-1;
      }
      if(length===2 || (length===3&&distance>16384)) {
        emit(data[pos++]);continue;
      }
      const lc=byLength[length],dc=byDistance[distance];
      emit(257+lc);
      if(lc>=8&&lc<28) put(length-lengthBase[lc],(lc>>2)-1);
      put(distances[dc],5);
      if(dc>=4) put(distance-distanceBase[dc],(dc>>1)-1);
      const next=pos+length;
      while(++pos<next && pos+2<size) remember(pos);
      pos=next;
    }
    while(pos<size) emit(data[pos++]);
    emit(256);
    if(bits) out[cursor++]=word;
    new DataView(out.buffer).setUint32(cursor,adler(data));
    return out.subarray(0,cursor+4);
  }

  // Pick a filter separately per row. A tie always favours the lower ID.
  function rows({data,width,height}) {
    const stride=width*4;
    const out=new Uint8Array((stride+1)*height);
    const trial=new Uint8Array(stride);
    for(let y=0;y<height;y++) {
      const p=y*stride, offset=p+y;
      let best=Infinity;
      for(const filter of [0,1,2,4]) {
        let score=0;
        for(let x=0;x<stride;x++) {
          const i=p+x;
          const a=x>=4?data[i-4]:0,b=y?data[i-stride]:0;
          let v=data[i];
          if(filter===1) v-=a;
          else if(filter===2) v-=b;
          else if(filter===4) {
            const c=x>=4&&y?data[i-stride-4]:0;
            const left=Math.abs(b-c),up=Math.abs(a-c),corner=Math.abs(a+b-2*c);
            v-=left<=up&&left<=corner?a:up<=corner?b:c;
          }
          trial[x]=v;
          score+=Math.min(trial[x],256-trial[x]);
          if(score>=best) break;
        }
        if(score<best) {
          best=score;out[offset]=filter;out.set(trial,offset+1);
          if(!score)break;
        }
      }
    }
    return out;
  }

  // A project and an exported PNG share the same DEFLATE blocks.
  // Set mtime to zero and the operating system tag to 'unknown'.
  function gzip(bytes,crc32) {
    const compressed=zlib(bytes);
    const result=new Uint8Array(compressed.length+12);
    result.set([31,139,8,0,0,0,0,0,0,255]);
    result.set(compressed.subarray(2,compressed.length-4),10);
    const view=new DataView(result.buffer);
    view.setUint32(result.length-8,crc32(bytes),true);
    view.setUint32(result.length-4,bytes.length,true);
    return result;
  }

  function png(image,crc32) {
    const compressed=zlib(rows(image));
    const data=new Uint8Array(compressed.length+57);
    const view=new DataView(data.buffer);
    const header=new Uint8Array(13);
    const field=new DataView(header.buffer);
    field.setUint32(0,image.width);
    field.setUint32(4,image.height);
    header.set([8,6],8);
    data.set([137,80,78,71,13,10,26,10]);
    let p=8;
    function chunk(type,bytes) {
      view.setUint32(p,bytes.length);
      view.setUint32(p+4,type);
      data.set(bytes,p+8);
      p+=8+bytes.length;
      view.setUint32(p,crc32(data.subarray(p-bytes.length-4,p)));
      p+=4;
    }
    chunk(0x49484452,header);
    chunk(0x49444154,compressed);
    chunk(0x49454e44,new Uint8Array());
    return data;
  }
  return {png,zlib,gzip};
})();
