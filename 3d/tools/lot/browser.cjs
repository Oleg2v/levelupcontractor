/** Shared browser configuration for the lot checks. Fixture flows run entirely on localhost. */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const cache = process.env.LOT_CACHE_DIR || path.resolve(__dirname, '../../.cache/lot');
const fixtures = path.resolve(__dirname, '../../lot/fixtures');
const base = process.env.BASE || 'http://127.0.0.1:4399';
const realGpu = process.env.REAL_GPU === '1';
// VP=matrix runs every screen. A comma-separated VP list selects an individual cohort.
const touchViewports = new Set(['320x568', '360x800', '390x844', '430x932', '667x375', '844x390', '768x1024', '1024x768']);
const matrix = [...touchViewports, '1280x720', '1440x900', '1920x1080', '2560x1440'];
const viewports = process.env.VP === 'matrix' ? matrix : process.env.VP?.split(',') || ['1440x900', '390x844'];
const readLot = name => JSON.parse(fs.readFileSync(path.join(fixtures, name + '.json'), 'utf8'));

async function launch() {
  return chromium.launch({ channel: 'chromium', args: realGpu ? ['--enable-gpu', '--ignore-gpu-blocklist'] :
    ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
}

async function setup(browser, size, contextOptions = {}) {
  const [width, height] = size.split('x').map(Number);
  const touch = touchViewports.has(size) || width < 600;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch,
    isMobile: touch, deviceScaleFactor: 1, ...contextOptions });
  if (!realGpu) await context.addInitScript({ path: path.join(__dirname, '../fakegpu.js') });
  // Keep a fixture session alive when a designer saves an Astro file during a dev run.
  await context.routeWebSocket('**/*', socket => {
    const server = socket.connectToServer();
    server.onMessage(message => {
      if (typeof message !== 'string' || !/"type":"(?:full-reload|update)"/.test(message)) socket.send(message);
    });
  });
  const errors = [];
  const page = await context.newPage();
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push(String(err)));
  // Never forward a test address, contact or analytics event to the network.
  await context.route('**/*', route => {
    const { origin, protocol } = new URL(route.request().url());
    if (!['http:', 'https:'].includes(protocol) || origin === new URL(base).origin) return route.continue();
    errors.push('Unexpected third-party request: ' + origin);
    return route.abort();
  });
  return { context, page, errors };
}

async function visit(page) {
  await page.goto(base + '/adu-on-your-lot/?lot-debug', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
}

async function load(page, lot, settle = true) {
  await page.waitForFunction(() => window.__lot?.load, null, { timeout: 45000 });
  await page.evaluate(d => window.__lot.load(d), lot);
  if (settle) {
    await page.waitForFunction(() => window.__lot?.state?.ready, null, { timeout: 30000 });
    await page.waitForTimeout(800);
  }
}

// CDP captures the actual compositor output without a scroll or animation freeze.
const captureSessions = new WeakMap();
async function screenshot(page, file) {
  await page.evaluate(() => window.__lot?.stage?.invalidate());
  if (!captureSessions.has(page)) captureSessions.set(page, await page.context().newCDPSession(page));
  const { data } = await captureSessions.get(page).send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
}
/** The static preview has no worker: answer /api/lead as the worker does, and keep what was sent. */
async function answerLead(page) {
  const sent = [];
  await page.route('**/api/lead', (route) => {
    sent.push(JSON.parse(route.request().postData()));
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  });
  return sent;
}

module.exports = { screenshot, base, cache, fixtures, readLot, realGpu, viewports, launch, setup, visit, load, answerLead };
