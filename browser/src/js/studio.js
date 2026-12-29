// All decoding and composition stay in this document. Artwork analysis is compiled from Java.
const Studio = (() => {
  const LAYER = 432, VIEW = 288;

  function surface(size) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    return canvas;
  }

  function resize(image, size, options) {
    if (FixedPreview.has(image)) return FixedPreview.resize(image,size);
    const canvas = surface(size), ctx = canvas.getContext('2d', options);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, size, size);
    return canvas;
  }

  function raster(source, size) {
    const ctx = resize(source, size).getContext('2d');
    const rgba = ctx.getImageData(0, 0, size, size).data;
    const argb = new Int32Array(size * size);
    for (let i = 0, j = 0; i < argb.length; i++, j += 4) {
      argb[i] = (rgba[j + 3] << 24) | (rgba[j] << 16) | (rgba[j + 1] << 8) | rgba[j + 2];
    }
    return argb;
  }

  function fromPixels(argb, size) {
    const canvas = surface(size), ctx = canvas.getContext('2d');
    const image = ctx.createImageData(size, size), pixels = image.data;
    for (let i = 0, j = 0; i < argb.length; i++, j += 4) {
      pixels[j] = (argb[i] >>> 16) & 255;
      pixels[j + 1] = (argb[i] >>> 8) & 255;
      pixels[j + 2] = argb[i] & 255;
      pixels[j + 3] = argb[i] >>> 24;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  function fit(image, size) {
    const canvas = surface(size);
    const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
    const ratio = size / Math.max(width, height);
    const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, Math.floor((size - w) / 2), Math.floor((size - h) / 2), w, h);
    return canvas;
  }

  function white(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
    return canvas;
  }

  function layer(mark, ratio = 1) {
    if (FixedPreview.has(mark)) return FixedPreview.layer(mark,ratio);
    const canvas = surface(LAYER);
    const size = Math.round(VIEW * ratio);
    const offset = (LAYER - size) / 2;
    canvas.getContext('2d').drawImage(mark, offset, offset, size, size);
    return canvas;
  }

  function arrange(source) {
    const pixels = raster(source, 256), ramp = new Int32Array(64 * 64), box = new Float64Array(6);
    const fill = prepareIcon(pixels, ramp, box);
    if (fill === 'EMPTY') throw new Error('图片是透明的，请选择带有可见图案的文件。');
    const cut = fromPixels(pixels, 256);
    const background = resize(fromPixels(ramp, 64), LAYER);
    function foreground(ratio = 1) {
      const canvas = surface(LAYER);
      const [x, y, w, h, spanX, spanY] = box;
      const width = VIEW * spanX * ratio, height = VIEW * spanY * ratio;
      if (width && height) {
        canvas.getContext('2d').drawImage(cut, x, y, w, h,
          (LAYER - width) / 2, (LAYER - height) / 2, width, height);
      }
      return canvas;
    }
    return { background, foreground, fill, emptyMark: box[4] === 0 };
  }

  function flatten(background, foreground, size) {
    const canvas = resize(background, size);
    canvas.getContext('2d').drawImage(foreground, 0, 0, size, size);
    return canvas;
  }

  function desktop(background, foreground, aperture) {
    if (FixedPreview.has(background)) return FixedPreview.desktop(background,foreground,aperture);
    const composite = flatten(background, foreground, LAYER);
    const canvas = surface(LAYER), ctx = canvas.getContext('2d');
    const pad = (LAYER - VIEW) / 2;
    ctx.drawImage(composite, pad, pad, VIEW, VIEW, 0, 0, LAYER, LAYER);
    // Only coverage is read from the opaque Android sample, including the OEM mask edge.
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(aperture, 0, 0, LAYER, LAYER);
    ctx.globalCompositeOperation = 'source-over';
    return canvas;
  }

  function glyph(source, plan) {
    const pixels = raster(source, 128);
    const mode = extractMask(pixels);
    if (mode === 'KEEP') return { mode, mark: white(resize(source, 256)) };
    if (mode === 'MASK') return { mode, mark: resize(fromPixels(pixels, 128), 256) };

    const flat = raster(flatten(plan.background, plan.foreground(), 128), 128);
    const alpha = new Int8Array(128 * 128);
    for (let i = 0; i < flat.length; i++) {
      alpha[i] = Math.round(((flat[i] & 255) + ((flat[i] >>> 8) & 255) + ((flat[i] >>> 16) & 255)) / 3);
    }
    stretchContrast(alpha);
    for (let i = 0; i < flat.length; i++) flat[i] = (alpha[i] << 24) | 0xffffff;
    const mark = surface(256);
    mark.getContext('2d').drawImage(fromPixels(flat, 128), 0, 0, 128, 128, -64, -64, 384, 384);
    return { mode, mark };
  }

  function load(url) {
    const image = new Image();
    image.src = url;
    return image.decode().then(() => image);
  }

  async function read(file) {
    if (file.size > 20 * 1024 * 1024) throw new Error('图片超过 20 MB，请先缩小文件。');
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const head = String.fromCharCode(...bytes);
    const png = head.startsWith('\x89PNG\r\n\x1a\n');
    const jpeg = head.startsWith('\xff\xd8\xff');
    const webp = head.startsWith('RIFF') && head.slice(8) === 'WEBP';
    if (!png && !jpeg && !webp) throw new Error('请选择 PNG、JPEG 或 WebP 图片。');
    const url = URL.createObjectURL(file);
    try {
      const image = await load(url);
      return { source: fit(image, LAYER), dimensions: image.naturalWidth + ' × ' + image.naturalHeight };
    } catch {
      throw new Error('无法打开这张图片，请换一个文件。');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return { arrange, desktop, glyph, layer, load, read, resize, fit, layerSize:LAYER };
})();
