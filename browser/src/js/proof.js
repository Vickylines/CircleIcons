// The Java kernel operates on alpha only. Colouring an icon in the UI must
// never change a finding or the white asset shipped to Android.
const Proof = (() => {
  const apertures = new WeakMap();
  const steps = [];
  iconAssets((path, kind, size) => {
    if (kind === 'NOTIFICATION') steps.push({ size, label: path.split('/')[1].slice('drawable-'.length) });
  });

  function alpha(canvas) {
    const side = canvas.width;
    const pixels = canvas.getContext('2d').getImageData(0,0,side,side).data;
    const values = new Int8Array(side*side);
    for (let i=0;i<values.length;i++) values[i] = pixels[4*i+3];
    return values;
  }

  function white(alphaValues) {
    const image = document.createElement('canvas');
    const side = image.width = image.height = Math.sqrt(alphaValues.length);
    const ctx = image.getContext('2d');
    const pixels = ctx.createImageData(side,side);
    for (let i=0;i<alphaValues.length;i++) {
      const j = i*4;
      pixels.data[j] = pixels.data[j+1] = pixels.data[j+2] = 255;
      pixels.data[j+3] = alphaValues[i] & 255;
    }
    ctx.putImageData(pixels,0,0);
    return image;
  }

  function reading(values, flags, image) {
    const [parts, holes, lost, closed, extraParts, extraHoles, thin] = values;
    const mismatches = lost+closed+extraParts+extraHoles;
    return {parts, holes, lost, closed, extraParts, extraHoles, thin, mismatches, flags, image,
      intact: !mismatches && !thin};
  }

  function density(item, size) {
    if (item.proofs.has(size)) return item.proofs.get(size);
    const raw = Studio.resize(item.mark,size);
    const small = alpha(raw);
    const flags = new Int8Array(small.length*2), values = new Int32Array(17);
    proofGlyph(item.master,small,flags,values);
    const [parts,holes,delta] = values;
    const before = reading(values.subarray(3,10),flags.subarray(0,small.length),raw);
    const after = delta ? reading(values.subarray(10),flags.subarray(small.length),white(small)) : before;
    const record = {parts,holes,delta,before,after};
    item.proofs.set(size,record);
    return record;
  }

  // Match the 72 dp viewport used by Studio.desktop to 108 dp resource layers.
  function aperture(mask) {
    if (!apertures.has(mask)) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 432;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(mask,72,72,288,288);
      apertures.set(mask,alpha(canvas));
    }
    return apertures.get(mask);
  }

  function measure(item, scale, mask) {
    const fg = item.plan.foreground(scale/100);
    const marks = new Int8Array(432*432), info = new Int32Array(4);
    measureMask(alpha(fg),aperture(item.masks[mask]),marks,info);
    const [ink,outside,clipped,diameterSquared] = info;
    return {ink,outside,clipped,diameterSquared,marks,fg,scale,mask};
  }

  function counters({ink,outside,clipped,diameterSquared,scale,mask}) {
    return {ink,outside,clipped,diameterSquared,scale,mask};
  }

  function adjust(item, check) {
    if (!check.outside && !check.clipped) return check;
    const estimate = Math.floor(check.scale*264/Math.sqrt(check.diameterSquared));
    let scale = Math.max(60,Math.min(check.scale-1,estimate));
    let result = measure(item,scale,check.mask);
    while ((result.outside || result.clipped) && scale>60) result = measure(item,--scale,check.mask);
    return result;
  }

  function evaluate(item, scale, mask, expected = true) {
    const check = measure(item,scale,mask);
    item.current = counters(check);
    if (expected) item.suggestion = counters(adjust(item,check));
    return check;
  }

  function prepare(data, mask='round', scale=100) {
    const item = { ...data, repairs:new Set(), master:alpha(Studio.resize(data.mark,256)), proofs:new Map() };
    item.glyph = density(item,24);
    evaluate(item,scale,mask);
    item.initial = item.current;
    return item;
  }

  function setRepair(item, size, enabled) {
    if (enabled) item.repairs.add(size);
    else item.repairs.delete(size);
  }

  function active(item, size=24) {
    if (size===24 && item.manual) return item.manual;
    const proof = density(item,size);
    return item.repairs.has(size) ? proof.after : proof.before;
  }

  function editor(item) {
    const check = inspectGlyph(item.master,24);
    return pixels => {
      const flags = new Int8Array(576), counters = new Int32Array(7);
      check(new Int8Array(pixels.buffer,pixels.byteOffset,pixels.length),flags,counters);
      return reading(counters,flags,white(pixels));
    };
  }

  function render(item) {
    const {scale,mask} = item.current;
    const foreground = item.plan.foreground(scale/100);
    const {background} = item.plan;
    const desktop = item.android && scale===100 ? item.android[mask]
      : Studio.desktop(background,foreground,item.masks[mask]);
    const tiles = new Map();
    for (const side of item.proofs.keys()) tiles.set(side,active(item,side).image);
    return {desktop,background,foreground,mark:item.mark,tiles};
  }

  return {prepare, measure, evaluate, setRepair, active, render, aperture, editor, alpha, white, density, steps};
})();
