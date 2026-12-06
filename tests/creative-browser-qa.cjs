/* Local browser fixture only. This never calls a hosted service or a real device.
 *   node tests/creative-browser-qa.cjs
 *   node tests/creative-browser-qa.cjs --serve --port=4787
 * Uses a fresh headless Chrome profile and the app's actual markup/controller.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pipeline } = require('node:stream');

const root = path.resolve(__dirname, '..');
const publicRoot = path.join(root, 'public');
const assetPath = '/bottle-voyage/amber-passage-800x1280-26s.mp4';
const assetName = path.basename(assetPath);
const asset = path.join(publicRoot, assetPath.slice(1));
const accountCookie = '__creative_qa_account';
const csrf = 'creative-qa-csrf';
const limits = {
  videoBytes: 90 * 1024 ** 2, imageBytes: 30 * 1024 ** 2,
  accountBytes: 2 * 1024 ** 3, maxProcessing: 20, maxDuration: 600,
};
const log = [];
const accounts = new Map();
let identity = 0x100;
const nextId = () => (++identity).toString(16).padStart(32, '0');

function account(name) {
  if (!accounts.has(name)) {
    accounts.set(name, {
      owner: 'creative-fixture-' + name,
      media: [], trash: [], jobs: [],
      devices: [{
        id: nextId(), name: 'QA Wi-Fi screen', online: true,
        status: {
          transport: 'wifi', connected: true, kind: 'image', volume: 25,
          loop: true, display: { available: true, size: '800x1280' },
        },
      }],
    });
  }
  return accounts.get(name);
}

function signedAccount(request) {
  const match = String(request.headers.cookie || '').match(
    new RegExp('(?:^|; *)' + accountCookie + '=([a-z]+)(?:;|$)'),
  );
  return match ? account(match[1]) : null;
}

function json(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(value));
}

function library(current) {
  return {
    media: current.media, trash: current.trash, jobs: current.jobs,
    devices: current.devices,
    usage: {
      bytes: current.media.reduce((sum, item) => sum + item.bytes, 0),
      maxBytes: limits.accountBytes,
      processing: current.media.filter(item => item.state === 'processing').length,
    },
    limits,
  };
}

function html(current) {
  const source = fs.readFileSync(path.join(root, 'app/page.tsx'), 'utf8');
  const match = source.match(/const consoleMarkup = `([\s\S]*?)`;/);
  assert.ok(match, 'Expected the declaration-owned static console markup');
  const content = match[1]
    .replaceAll('__SIGN_IN__', '/signin-with-chatgpt?return_to=%2F%23bottle')
    .replaceAll('__SIGN_OUT__', '/signout-with-chatgpt');
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>Creative local browser fixture</title>'
    + '<link rel="stylesheet" href="/__creative_qa.css">'
    + '<link rel="stylesheet" href="/cloud-style.css"><body>'
    + '<div id="cloud-root" data-authenticated="' + Boolean(current) + '">'
    + content + '</div><script src="/cloud-app.js"></script></body></html>';
}

function stream(response, request, file) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(404);
    response.end();
    return;
  }
  const size = fs.statSync(file).size;
  const contentType = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4',
    '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav',
  }[path.extname(file)] || 'application/octet-stream';
  const match = String(request.headers.range || '').match(/^bytes=(\d+)-(\d*)$/);
  const start = match ? Number(match[1]) : 0;
  const end = match && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start > end || start >= size) {
    response.writeHead(416, { 'Content-Range': 'bytes */' + size });
    response.end();
    return;
  }
  response.writeHead(match ? 206 : 200, {
    'Content-Type': contentType, 'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1, 'Cache-Control': 'no-store',
    ...(match ? { 'Content-Range': 'bytes ' + start + '-' + end + '/' + size } : {}),
  });
  if (request.method === 'HEAD') return response.end();
  pipeline(fs.createReadStream(file, { start, end }), response, () => {});
}

async function body(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    assert.ok(size <= limits.videoBytes, 'QA request exceeded fixture upload limit');
    // Keep JSON bodies, drain binary uploads without retaining their contents.
    if (String(request.headers['content-type']).startsWith('application/json')) chunks.push(chunk);
  }
  return { size, value: chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null };
}

const server = http.createServer(async (request, response) => {
  try {
    const origin = 'http://' + request.headers.host;
    const url = new URL(request.url, origin);
    const current = signedAccount(request);
    log.push({ method: request.method, path: url.pathname, headers: request.headers });
    if (url.pathname === '/signin-with-chatgpt') {
      response.writeHead(302, {
        'Set-Cookie': accountCookie + '=alice; Path=/; HttpOnly; SameSite=Lax',
        Location: '/#bottle',
      });
      return response.end();
    }
    if (url.pathname === '/signout-with-chatgpt') {
      response.writeHead(302, {
        'Set-Cookie': accountCookie + '=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax',
        Location: '/',
      });
      return response.end();
    }
    if (url.pathname === '/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return response.end(html(current));
    }
    if (url.pathname === '/__creative_qa.css') {
      response.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
      // The full framework handles Tailwind imports. This fixture needs authored CSS only.
      return response.end(fs.readFileSync(path.join(root, 'app/globals.css'), 'utf8')
        .replace(/^@import[^;]+;\s*$/gm, ''));
    }
    if (url.pathname.startsWith('/api/')) {
      if (!current) return json(response, 401, { error: 'Fixture account required' });
      if (request.method === 'GET' && url.pathname === '/api/me') {
        return json(response, 200, {
          owner: current.owner, email: current.owner + '@example.test',
          name: 'Creative QA account', csrf, limits,
        });
      }
      if (request.method === 'GET' && url.pathname === '/api/library') {
        return json(response, 200, library(current));
      }
      if (request.method === 'GET' && /^\/api\/media\/[a-f0-9]+\//.test(url.pathname)) {
        const item = current.media.find(item => url.pathname.split('/')[3] === item.id);
        if (!item) return json(response, 404, { error: 'Not owned by fixture account' });
        return stream(response, request, url.pathname.endsWith('/thumb')
          ? path.join(publicRoot, 'bottle-voyage/cover.png') : asset);
      }
      if (request.headers['x-csrf-token'] !== csrf) {
        return json(response, 403, { error: 'Fixture CSRF required' });
      }
      const submitted = await body(request);
      if (url.pathname === '/api/upload') {
        const name = decodeURIComponent(String(request.headers['x-file-name'] || ''));
        assert.equal(name, assetName);
        assert.equal(request.headers['x-output-size'], '800x1280');
        assert.equal(request.headers['content-type'], 'application/octet-stream');
        assert.equal(submitted.size, fs.statSync(asset).size);
        const item = {
          id: nextId(), title: name.replace(/\.mp4$/, ''), original: name,
          kind: 'video', state: 'processing', bytes: submitted.size,
          width: 800, height: 1280, duration: 26, protected: 0,
        };
        current.media.unshift(item);
        return json(response, 201, { id: item.id, state: item.state });
      }
      if (url.pathname === '/api/control') {
        const device = current.devices.find(device => device.id === submitted.value.deviceId);
        if (!device?.online || !device.status.connected) {
          return json(response, 409, { error: 'Fixture screen offline' });
        }
        const item = current.media.find(item => item.id === submitted.value.mediaId);
        if (submitted.value.action === 'play' && item?.state !== 'ready') {
          return json(response, 409, { error: 'Fixture media not ready' });
        }
        const job = {
          id: nextId(), device: device.id, action: submitted.value.action,
          media: submitted.value.mediaId, state: 'queued', result: {},
        };
        log.at(-1).body = submitted.value;
        current.jobs.unshift(job);
        return json(response, 201, { id: job.id });
      }
      return json(response, 404, { error: 'Unimplemented fixture route' });
    }
    const file = path.resolve(publicRoot, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(publicRoot + path.sep)) {
      response.writeHead(403);
      return response.end();
    }
    return stream(response, request, file);
  } catch (error) {
    console.error('Fixture error:', error.message);
    return json(response, 500, { error: error.message });
  }
});

function puppeteerModule() {
  const choices = [
    process.env.PUPPETEER_PATH,
    'puppeteer-core',
    'C:/Users/admin/AppData/Local/pnpm/store/v11/links/@/puppeteer-core/24.43.1/fc95598ed5aae96f07fbbe9604bee8906e81e69a9579c8241754d006f1c5d51c/node_modules/puppeteer-core/lib/cjs/puppeteer/puppeteer-core.js',
  ].filter(Boolean);
  for (const name of choices) {
    try { return require(name); } catch {}
  }
  throw new Error('Set PUPPETEER_PATH to an existing installed puppeteer-core module');
}

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const count = route => log.filter(item => item.path === route).length;
const check = (name, predicate) => {
  assert.ok(predicate, name);
  console.log('PASS', name);
};

async function runBrowser(base) {
  const browser = await puppeteerModule().launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true, args: ['--disable-gpu-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/#bottle', { waitUntil: 'networkidle0' });
    check('Guest deep link shows login', await page.$eval('#login', node => !node.hidden));
    check('Guest makes no account API calls', !log.some(item => item.path.startsWith('/api/')));
    check('Guest iframe stays unloaded', await page.$eval('#bottle-scene', node => !node.getAttribute('src')));
    await page.goto(base + '/signin-with-chatgpt', { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => !document.getElementById('app').hidden);
    await page.waitForFunction(() => document.getElementById('bottle-scene').getAttribute('src'));
    check('Authenticated hash opens bottle studio', await page.$eval('#bottle-studio', node => !node.hidden));
    check('Device selector is synchronized', await page.evaluate(() =>
      document.getElementById('bottle-device').value === document.getElementById('devices').value));
    let frame = await (await page.$('#bottle-scene')).contentFrame();
    await frame.waitForFunction(() => Boolean(window.__bottle?.state), { timeout: 45000 });
    check('Interactive scene begins with Cinema stopped', !(await frame.evaluate(() => window.__bottle.state.playing)));
    check('Interactive audio begins muted', !(await frame.evaluate(() => window.__bottle.state.audio.enabled)));
    await frame.click('#cinema');
    await delay(300);
    check('Cinema starts and advances inside iframe', await frame.evaluate(() =>
      window.__bottle.state.playing && window.__bottle.state.filmTime > 0));
    await frame.click('#sound');
    check('Interactive sound toggle enables audio', await frame.evaluate(() => window.__bottle.state.audio.enabled));
    await frame.click('#sound');
    await frame.click('#stopping');
    check('Cinema stop works', !(await frame.evaluate(() => window.__bottle.state.playing)));
    await frame.select('#weather', '3');
    await frame.$eval('#weather', node => node.dispatchEvent(new Event('input', { bubbles: true })));
    check('Manual weather controls work', await frame.evaluate(() => window.__bottle.state.settings.weather === 3));
    await frame.click('#fullscreen');
    await delay(200);
    check('Iframe fullscreen uses browser Fullscreen API', await frame.evaluate(() => Boolean(document.fullscreenElement)));
    await frame.evaluate(() => document.exitFullscreen());
    await page.click('[data-view="playback"]');
    await page.waitForFunction(() => {
      const src = document.getElementById('bottle-scene').getAttribute('src');
      return !src || src === 'about:blank';
    });
    check('Leaving bottle view unloads iframe', true);
    await page.click('[data-view="bottle"]');
    await page.waitForFunction(() => document.getElementById('bottle-scene').getAttribute('src')?.includes('bottle-voyage'));
    check('Returning lazily reloads iframe', true);
    const downloadLink = await page.$eval('a[href*="amber-passage"][download]', node => ({
      href: new URL(node.href).pathname, download: node.getAttribute('download'),
    }));
    check('Download points to same-origin MP4', downloadLink.href === assetPath);
    const sourceRequests = count(assetPath);
    await page.click('#bottle-save');
    await page.waitForFunction('library.media.length > 0 && !bottleImport', { timeout: 30000 });
    check('Add preset uses existing upload endpoint exactly once', count('/api/upload') === 1);
    check('Original video is fetched only after save', count(assetPath) > sourceRequests);
    check('Saved processing media disables duplicate add', await page.$eval('#bottle-save', node => node.disabled));
    check('Import alone submits no device command', count('/api/control') === 0);
    const current = account('alice');
    await page.click('#bottle-send');
    await page.waitForFunction('Boolean(bottleSend) && !bottleImport');
    check('Send waits for media processing', count('/api/control') === 0);
    await page.click('[data-view="playback"]');
    await page.waitForFunction('!bottleSend');
    check('Leaving studio cancels pending automatic send', count('/api/control') === 0);
    await page.click('[data-view="bottle"]');
    await page.click('#bottle-send');
    await page.waitForFunction('Boolean(bottleSend) && !bottleImport');
    current.media[0].state = 'ready';
    await page.evaluate('refresh()');
    await page.waitForFunction('library.jobs.length > 0 && !bottleSend', { timeout: 15000 });
    check('Processing send queues automatically once ready', count('/api/control') === 1);
    await page.evaluate('saveBottle()');
    check('Repeated add reuses existing owned original', count('/api/upload') === 1);
    check('Repeated add avoids downloading video again', count(assetPath) === sourceRequests + 1);
    current.jobs.length = 0;
    await page.evaluate('refresh()');
    await page.waitForFunction(() => !document.getElementById('bottle-send').disabled);
    await page.click('#bottle-send');
    await page.waitForFunction(() => document.getElementById('bottle-send').disabled);
    await page.waitForFunction('library.jobs.length > 0 && !bottleSend');
    check('Ready connected send queues one additional command', count('/api/control') === 2);
    const control = log.find(item => item.path === '/api/control').body;
    check('Send uses selected device and owned ready media',
      control.deviceId === current.devices[0].id && control.mediaId === current.media[0].id
      && control.action === 'play');
    current.jobs.length = 0;
    current.devices[0].online = false;
    await page.evaluate('refresh()');
    check('Offline send is disabled', await page.$eval('#bottle-send', node => node.disabled));
    await page.evaluate('sendBottle()');
    check('Offline defensive guard submits no device command', count('/api/control') === 2);
    current.devices[0].online = true;
    current.devices[0].status.connected = false;
    await page.evaluate('refresh()');
    check('Reachable network with unavailable console cannot send', await page.$eval('#bottle-send', node => node.disabled));
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
    await delay(150);
    check('Mobile layout fits viewport', await page.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth + 1));
    const pending = log.length;
    await page.goto(base + '/signout-with-chatgpt', { waitUntil: 'networkidle0' });
    check('Sign-out returns to login', await page.$eval('#login', node => !node.hidden));
    check('Signed-out page makes no account calls', !log.slice(pending).some(item => item.path.startsWith('/api/')));
    await page.setCookie({ name: accountCookie, value: 'bob', url: base, httpOnly: true });
    await page.goto(base + '/?account-switch=bob#bottle', { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => !document.getElementById('app').hidden);
    check('Second account cannot reuse first account import', account('bob').media.length === 0);
    check('Second account offers its own import', !(await page.$eval('#bottle-save', node => node.disabled)));
    check('No uncaught browser errors', errors.length === 0);
    console.log('Fixture browser checks passed. Mocked API results do not prove hosted auth or physical screen delivery.');
  } finally {
    await browser.close();
  }
}

(async () => {
  const option = process.argv.find(arg => arg.startsWith('--port='));
  const port = option ? Number(option.slice(7)) : 0;
  assert.ok(Number.isInteger(port) && port >= 0 && port < 65536);
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  if (process.argv.includes('--serve')) {
    console.log('Local fixture only:', base + '/#bottle');
    console.log('Sign in at', base + '/signin-with-chatgpt');
    return;
  }
  try { await runBrowser(base); }
  finally { await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error.stack); process.exitCode = 1; server.close(); });
