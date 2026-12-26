// A STORE archive keeps PNGs intact. Entry names are fixed ASCII Android resources.
const Resources = (() => {
  const encoder = new TextEncoder();
  const table = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let j = 0; j < 8; j++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    return n;
  });

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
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

  function png(canvas) {
    const content = atob(canvas.toDataURL('image/png').split(',')[1]);
    return Uint8Array.from(content, c => c.charCodeAt(0));
  }

  function build({ desktop, mark, foreground, background }) {
    const files = [];
    const images = { LAUNCHER: desktop, NOTIFICATION: mark, BACKGROUND: background,
      FOREGROUND: foreground, THEMED: Studio.layer(mark, .88) };
    iconAssets((path, kind, size, text) => {
      if (kind === 'TEXT') files.push([path, encoder.encode(text)]);
      else {
        const image = images[kind];
        files.push([path, png(image.width === size && !image.src ? image : Studio.resize(image, size))]);
      }
    });
    return archive(files);
  }

  return { build };
})();
