/** Hold the full poster response. Compare the actual printed model before and after decode. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { base, cache, launch, setup, viewports } = require('./browser.cjs');

function documentRect(el) {
  const r = el.getBoundingClientRect();
  return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
}

async function luminance(image) {
  const { width, height } = await sharp(image).metadata();
  // Exclude the frame border and overlaid caption. A blank paper color alone must fail.
  return sharp(image).extract({ left: Math.floor(width * .06), top: Math.floor(height * .08),
    width: Math.floor(width * .88), height: Math.floor(height * .74) })
    .resize(96, 72, { fit: 'fill' }).greyscale().raw().toBuffer();
}

function deviation(pixels) {
  const mean = pixels.reduce((sum, n) => sum + n, 0) / pixels.length;
  return Math.sqrt(pixels.reduce((sum, n) => sum + (n - mean) ** 2, 0) / pixels.length);
}

function compare(before, after) {
  let best = { rmse: Infinity, dx: 0, dy: 0 };
  // Translation is measured on the same low-pass grid as the pixel comparison.
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      let sum = 0;
      for (let y = 3; y < 69; y++) {
        for (let x = 3; x < 93; x++) {
          const delta = before[y * 96 + x] - after[(y + dy) * 96 + x + dx];
          sum += delta * delta;
        }
      }
      const rmse = Math.sqrt(sum / (66 * 90));
      if (rmse < best.rmse) best = { rmse, dx, dy };
    }
  }
  return best;
}

async function check(browser, size, withoutJS) {
  const name = size + (withoutJS ? '-no-js' : '');
  const { context, page, errors } = await setup(browser, size, { javaScriptEnabled: !withoutJS });
  let release, fullImage;
  const gate = new Promise(resolve => { release = resolve; });
  const previewRequests = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (/^https?:$/.test(url.protocol) && decodeURIComponent(url.href).includes('poster-preview')) {
      previewRequests.push(url.href);
    }
  });
  try {
    await context.route(url => /\/poster[.]/.test(decodeURIComponent(url.href)), async route => {
      const response = await route.fetch();
      assert(response.ok(), 'Full-size poster request failed');
      fullImage = await response.body();
      await gate;
      await route.fulfill({ response, body: fullImage });
    });
    const response = await page.goto(base + '/adu-on-your-lot/', { waitUntil: 'domcontentloaded' });
    const deadline = Date.now() + 20000;
    while (!fullImage && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    assert(fullImage, 'No full-size poster response was intercepted within 20 seconds');
    const frame = page.locator('.lot-plate__image');
    const img = frame.locator('img');
    assert.equal(await img.evaluate(el => el.complete), false);
    await page.evaluate(() => document.fonts.ready);
    const rect = await frame.evaluate(documentRect);
    const dir = path.join(cache, 'poster', name);
    fs.mkdirSync(dir, { recursive: true });
    const before = await frame.screenshot({ path: path.join(dir, 'awaiting-image.png') });
    release();
    await page.waitForLoadState('load');
    if (!withoutJS) {
      await img.evaluate(el => el.decode());
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    }
    const after = await frame.screenshot({ path: path.join(dir, 'decoded.png') });
    const settled = await frame.evaluate(documentRect);
    const [a, b] = await Promise.all([luminance(before), luminance(after)]);
    const contrast = deviation(a), match = compare(a, b);
    const layoutShift = Math.max(...['x', 'y', 'width', 'height'].map(key => Math.abs(rect[key] - settled[key])));
    const markup = (await response.text()).match(/<div\b[^>]*\bclass="lot-plate__image"[^>]*>/)?.[0] || '';
    const embedded = markup.match(/data:image\/webp;base64,([A-Za-z0-9+/=]+)/);
    const note = {
      name,
      fullBytes: fullImage.length,
      inlineBytes: embedded ? Buffer.from(embedded[1], 'base64').length : 0,
      previewRequests,
      layoutShift,
      pendingDeviation: +contrast.toFixed(2),
      rmse: +match.rmse.toFixed(2),
      dx: match.dx,
      dy: match.dy,
      errors,
    };
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(note, null, 2));
    console.log(JSON.stringify(note));
    assert(contrast > 10, name + ' showed a flat surface while the full-size image was pending');
    assert(note.inlineBytes > 0 && note.inlineBytes < 2048, 'Preview must be embedded in the initial document');
    assert.deepEqual(previewRequests, [], 'The preview initiated another HTTP request');
    assert(layoutShift < .5 && match.dx === 0 && match.dy === 0 && match.rmse < 13,
      name + ' changed framing or model detail at decode');
    assert.deepEqual(errors, []);
  } finally {
    release();
    await context.close();
  }
}

(async () => {
  const browser = await launch(), failures = [];
  try {
    const sizes = process.env.VP ? viewports : ['320x568','390x844','1440x900','2560x1440'];
    for (const size of sizes) {
      try { await check(browser, size, false); } catch (error) { failures.push(error); }
    }
    if (!process.env.VP || process.env.VP === 'matrix') {
      try { await check(browser, '1440x900', true); } catch (error) { failures.push(error); }
    }
  } finally { await browser.close(); }
  if (failures.length) throw new AggregateError(failures, 'Poster presentation checks failed');
})().catch(error => { console.error(error); process.exitCode = 1; });
