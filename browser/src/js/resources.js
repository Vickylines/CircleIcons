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

  function entries({ desktop, mark, foreground, background, tiles }, key) {
    const files = [];
    const images = { LAUNCHER: desktop, NOTIFICATION: mark, BACKGROUND: background,
      FOREGROUND: foreground, THEMED: Studio.layer(mark, .88) };
    const append = (path, kind, size, text) => {
      if (kind === 'TEXT') files.push([path, encoder.encode(text)]);
      else {
        const thumbnail = tiles?.get(size);
        const image = kind === 'NOTIFICATION' && thumbnail ? thumbnail : images[kind];
        // Reuse an inspected tile verbatim. Keep the other PNGs on one
        // readback path so exporting twice can't change the launcher pixels.
        const canvas = image.width === size && !image.src
          ? image : Studio.resize(image, size, {willReadFrequently:true});
        files.push([path, png(canvas)]);
      }
    };
    if (key) projectAssets(key, append);
    else iconAssets(append);
    return files;
  }

  function build(item) {
    return archive(entries(item));
  }

  // Keep paths independent of user filenames and their encoding. The table
  // maps each numbered Android resource tree to its original local label.
  const folder = i => 'icon-' + String(i + 1).padStart(2,'0');

  function cell(value) {
    const text = String(value);
    const escaped = /^[\s\u0000-\u001f]*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + escaped.replaceAll('"','""') + '"';
  }

  function report(items) {
    const rows = [['资源目录','图标','蒙版','前景大小(%)','超出安全区(%)','被裁切(%)',
      '256px 笔画','256px 孔洞','初始笔画','初始孔洞','导出笔画','导出孔洞',
      '初始轮廓差异','导出轮廓差异','初始细线缺口(格)','导出细线缺口(格)','通知图标处理']];
    for (const [index,item] of items.entries()) {
      const {current:c,glyph:g} = item, a = Proof.active(item);
      const pct = n => c.ink ? +(100*n/c.ink).toFixed(6) : '';
      rows.push([folder(index),item.label,c.mask==='round'?'圆形':'系统',c.scale,pct(c.outside),pct(c.clipped),
        g.parts,g.holes,g.before.parts,g.before.holes,a.parts,a.holes,g.before.mismatches,a.mismatches,
        g.before.thin,a.thin,item.manual?'逐格编辑':item.repairs.has(24)?'已修正':'原始缩图']);
    }
    return csv(rows);
  }

  function csv(rows) {
    return encoder.encode('\uFEFF' + rows.map(row=>row.map(cell).join(',')).join('\r\n'));
  }

  async function batch(items, progress) {
    const files = [['report.csv',report(items)]];
    for (const [i,item] of items.entries()) {
      if (!await progress(i,items.length)) return null;
      for (const [path,bytes] of entries(Proof.render(item)))
        files.push([folder(i)+'/'+path,bytes]);
    }
    return archive(files);
  }

  return { build, batch, report, entries, archive, csv };
})();
