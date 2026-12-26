import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const input = resolve(process.argv[2] || '../artifacts/icon-lab.html');
const out = resolve(process.argv[3] || '../artifacts/browser');
const browsers = process.argv[4] === 'both' ? [chromium, webkit]
  : [process.argv[4] === 'webkit' ? webkit : chromium];
await mkdir(out, { recursive: true });

for (const engine of browsers) {
  const browser = await engine.launch(engine === chromium && process.env.CHROME_CHANNEL
    ? { channel: process.env.CHROME_CHANNEL } : {});
  const name = engine.name();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, acceptDownloads: true });
    page.setDefaultTimeout(20000);
    const seen = [];
    page.on('pageerror', e => seen.push(e.message));
    page.on('console', m => { if (m.type() === 'error') seen.push(m.text()); });
    await page.route(/^https?:/, route => { seen.push(route.request().url()); return route.abort(); });
    const find = selector => page.locator(selector);
    const stage = async (key, suffix = 'round') => {
      await page.waitForFunction(({ key, suffix }) => {
        const link = document.querySelector('#desktop');
        const view = document.querySelector('#output');
        return link.download === 'circleicons-' + key + '-' + suffix + '.png' && view.complete && view.naturalWidth === 432;
      }, { key, suffix }, { polling: 120 }).catch(async error => {
        console.error('Expected stage', key, suffix, 'saw', await find('#desktop').getAttribute('download'),
          await find('#message').textContent(), seen);
        throw error;
      });
    };
    async function download(selector, expected) {
      const [file] = await Promise.all([page.waitForEvent('download'), find(selector).click()]);
      assert.equal(file.suggestedFilename(), expected);
      await file.saveAs(join(out, name + '-' + expected));
    }
    const snap = async label => {
      await page.screenshot({ path: join(out, name + '-' + label + '.png'), fullPage: true });
    };
    const noOverflow = async () => assert.deepEqual(await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      clipped: [...document.querySelectorAll('button,a')].filter(el => el.scrollWidth > el.offsetWidth + 1)
        .map(el => el.innerText),
    })), { overflow: 0, clipped: [] });
    await page.goto(pathToFileURL(input).href);
    await stage('paper');
    await noOverflow();
    await snap('start');
    await download('#bundle', 'circleicons-paper-android.zip');
    for (const key of ['orbit', 'cloud', 'flower', 'ticket', 'film', 'paper']) {
      await find('#samples [data-key=' + key + ']').click();
      await stage(key);
      console.log(name, key, 'selected');
      const coverage = await find('#metric').innerText();
      assert.match(coverage, /^\d+% → \d+%$/);
    }

    // A synthetic, metadata-free mark with both a horizontal and a vertical gradient.
    const pictures = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = c.height = 640;
      const ctx = c.getContext('2d');
      const empty = c.toDataURL();
      const g = ctx.createLinearGradient(0, 0, 580, 640);
      g.addColorStop(0, '#0c385e');
      g.addColorStop(1, '#11b2a0');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 640, 640);
      ctx.translate(320, 320);
      ctx.fillStyle = '#fff9d5';
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const r = i % 2 ? 66 : i % 4 ? 140 : 208;
        ctx.lineTo(Math.cos(i * Math.PI / 8) * r, Math.sin(i * Math.PI / 8) * r);
      }
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = '#115969';
      ctx.arc(0, 0, 27, 0, Math.PI * 2);
      ctx.fill();
      const star = c.toDataURL();
      const jpeg = c.toDataURL('image/jpeg');
      c.width = 700;
      c.height = 210;
      ctx.fillStyle = '#fc8439';
      ctx.fillRect(40, 45, 620, 120);
      return { star, empty, jpeg, wide: c.toDataURL() };
    });
    const upload = async (data, filename = 'starlight.png') => find('#file').setInputFiles({
      name: filename, mimeType: 'image/png', buffer: Buffer.from(data.split(',')[1], 'base64'),
    });
    await upload(pictures.star);
    await stage('custom');
    assert.equal(await find('#name').textContent(), 'starlight.png');
    assert.match(await find('#explain').textContent(), /渐变/);
    assert.match(await find('#metric').innerText(), /100% → [1-9]\d?%/);
    await find('#stack').click();
    assert.equal(await find('#layers').isVisible(), true);
    const original = await find('#desktop').getAttribute('href');
    const mark = await find('#glyph').getAttribute('href');
    await find('#ratio').press('Home');
    assert.equal(await find('#ratioText').textContent(), '60%');
    assert.notEqual(await find('#desktop').getAttribute('href'), original);
    assert.equal(await find('#glyph').getAttribute('href'), mark);
    await find('#reset').click();
    assert.equal(await find('#desktop').getAttribute('href'), original);
    await find('#masks [data-key=launcher]').click();
    await stage('custom', 'launcher');
    await snap('layers');
    await download('#desktop', 'circleicons-custom-launcher.png');
    await download('#glyph', 'circleicons-custom-notification.png');
    await download('#bundle', 'circleicons-custom-android.zip');

    await find('#tones [data-key=light]').click();
    await find('#size').check();
    assert.equal(await find('#after').evaluate(c => c.clientWidth), 24);
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    for (const width of [1024, 821, 820, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await noOverflow();
      if (width === 390 || width === 320) await snap('phone-' + width);
    }
    await upload(pictures.empty);
    await page.waitForFunction(() => document.querySelector('#message').textContent.includes('透明'));
    await upload('data:image/png;base64,SGVsbG8=', 'broken.png');
    await page.waitForFunction(() => document.querySelector('#message').textContent.includes('WebP'));
    assert.equal(await find('#glyph').getAttribute('href'), mark);

    // Drop a non-square source, then paste a different image. Both flows bypass the file picker.
    await page.evaluate(({ url }) => {
      const bytes = Uint8Array.from(atob(url.split(',')[1]), s => s.charCodeAt(0));
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([bytes], 'band.png', { type: 'image/png' }));
      document.dispatchEvent(new DragEvent('drop', { dataTransfer }));
    }, { url: pictures.wide });
    await page.waitForFunction(() => document.querySelector('#name').textContent === 'band.png');
    assert.match(await find('#explain').textContent(), /700 × 210/);
    assert.match(await find('#metric').innerText(), /15% → 15%/);
    await page.evaluate(url => {
      const bytes = Uint8Array.from(atob(url.split(',')[1]), s => s.charCodeAt(0));
      const event = new Event('paste');
      Object.defineProperty(event, 'clipboardData', { value: { files: [new File([bytes], 'new.jpg', { type: 'image/jpeg' })] } });
      document.dispatchEvent(event);
    }, pictures.jpeg);
    await page.waitForFunction(() => document.querySelector('#name').textContent === 'new.jpg');
    assert.equal(await find('#message').textContent(), '');
    assert.deepEqual(seen, []);
    console.log(name, basename(input), 'offline import, layer editing, 24 px, 6 layouts, PNG and ZIP passed.');
  } finally {
    await browser.close();
  }
}
