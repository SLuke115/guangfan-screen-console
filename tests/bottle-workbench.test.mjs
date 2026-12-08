import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { File } from 'node:buffer';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/cloud-app.js', import.meta.url), 'utf8');
const bytes = 12745799;
const fileName = 'amber-passage-800x1280-26s.mp4';
const assetPath = '/bottle-voyage/' + fileName;
const settle = () => new Promise(resolve => setImmediate(resolve));
const clone = value => JSON.parse(JSON.stringify(value));
const media = (id = 'preset', state = 'ready') => ({ id, state, original: fileName, bytes, width: 800, height: 1280, kind: 'video', title: fileName, duration: 26 });
const screen = (id, online = true) => ({ id, name: id, online, status: { connected: online, transport: 'wifi', display: { available: true, size: '800x1280' }, volume: 35, loop: false } });

function harness(language = 'zh-CN') {
  const nodes = new Map(), preferences = new Map(), calls = [], uploads = [], timers = new Map();
  const liveStarts = [], liveStops = [], livePreviews = [];
  let remote = { media: [], trash: [], devices: [screen('frame-a')], jobs: [] };
  let uploadError = '', assetFetches = 0, liveError = '';
  class Node {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase(); this.dataset = {}; this.children = []; this.attributes = {};
      this.hidden = false; this.disabled = false; this.value = ''; this.checked = false; this.files = []; this.textContent = '';
      this.classList = { add() {}, remove() {}, toggle() {} };
    }
    append(...children) { this.children.push(...children); if (this.tagName === 'SELECT' && this.children.length === children.length) this.value = children[0]?.value || ''; }
    replaceChildren(...children) { this.children = []; this.append(...children); }
    setAttribute(name, value) { this.attributes[name] = value; }
    removeAttribute(name) { delete this.attributes[name]; }
    closest() { return get('preview-frame'); }
    focus() {}
    pause() {}
    load() {}
  }
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, new Node(['devices', 'bottle-device', 'upload-size'].includes(id) ? 'select' : 'div'));
    return nodes.get(id);
  };
  const nav = ['playback', 'all', 'video', 'image', 'manage', 'bottle'].map(view => Object.assign(new Node('button'), { dataset: { view } }));
  const document = {
    documentElement: { lang: language },
    getElementById: get, createElement: tag => new Node(tag),
    querySelectorAll: selector => selector === '[data-view]' ? nav : [],
    querySelector: selector => get(selector), addEventListener() {}, body: new Node('body'), activeElement: null
  };
  get('cloud-root').dataset.authenticated = 'false'; get('bottle-scene').dataset.src = '/bottle-voyage/index.html';
  get('bottle-scene').contentWindow = { __bottle: {
    canvas: { width: 800, height: 1280 },
    setLivePreview: value => livePreviews.push(value),
  } };
  get('devices').value = 'frame-a'; get('volume').value = 35; get('upload-size').value = '1280x800'; get('gap-seconds').value = 5;
  class XHR {
    constructor() { this.headers = {}; this.upload = {}; uploads.push(this); }
    open(method, url) { this.method = method; this.url = url; }
    setRequestHeader(key, value) { this.headers[key] = value; }
    send(body) {
      this.body = body;
      queueMicrotask(async () => {
        if (uploadError) { this.status = 409; this.responseText = JSON.stringify({ error: uploadError }); }
        else { remote.media.push(media('import-' + uploads.length, 'processing')); this.status = 202; this.responseText = JSON.stringify({ id: remote.media.at(-1).id, state: 'processing' }); }
        await this.onload(); this.onloadend?.();
      });
    }
  }
  const context = vm.createContext({
    document, window: { matchMedia: () => ({ matches: false }), BottleLive: {
      start: async options => {
        liveStarts.push(options);
        if (liveError) throw Error(liveError);
        options.onStatus({ state: 'ready', message: 'Fixture live channel ready', stats: {} });
        return { stop() {} };
      },
      stop: () => liveStops.push(true),
    } }, File, Blob, AbortController, console, queueMicrotask,
    navigator: { locks: { request: async (_name, operation) => operation() } },
    location: { origin: 'https://console.example', hash: '#bottle' }, history: { replaceState() {} },
    localStorage: { getItem: key => preferences.get(key) ?? null, setItem: (key, value) => preferences.set(key, String(value)) },
    XMLHttpRequest: XHR, URL: { createObjectURL: () => 'blob:fixture', revokeObjectURL() {} },
    setTimeout: (fn, ms) => { const id = {}; timers.set(id, { fn, ms }); return id; }, clearTimeout: id => timers.delete(id), setInterval() {},
    fetch: async (path, options) => {
      calls.push({ path, options });
      if (path === assetPath) { assetFetches++; return { ok: true, blob: async () => new Blob([new Uint8Array(bytes)]) }; }
      if (path === '/api/control' && JSON.parse(options.body).action === 'liveStart') {
        const job = { id: 'live-job', state: 'queued', action: 'liveStart', device: JSON.parse(options.body).deviceId, result: {} };
        remote.jobs.push(job);
        return { ok: true, status: 200, json: async () => ({
          id: job.id, live: { token: 'a'.repeat(48), endpoint: 'ws://127.0.0.1:18769/bottle',
            width: 800, height: 1280, fps: 24, expiresIn: 90 },
        }) };
      }
      if (path === '/api/restore') { const id = JSON.parse(options.body).mediaIds[0]; const item = remote.trash.find(item => item.id === id); remote.trash = remote.trash.filter(item => item.id !== id); remote.media.push({ ...item, state: 'ready' }); }
      return { ok: true, status: 200, json: async () => path === '/api/library' ? clone(remote) : { id: 'play-job', state: 'queued' } };
    }
  });
  const exec = code => vm.runInContext(code, context);
  vm.runInContext(source, context);
  return {
    exec, get, preferences, calls, uploads, timers, context, liveStarts, liveStops, livePreviews,
    assetFetches: () => assetFetches,
    setRemote: value => { remote = clone(value); }, remote: () => remote,
    setUploadError: value => { uploadError = value; },
    setLiveError: value => { liveError = value; },
    runTimers: async milliseconds => {
      for (const [id, timer] of [...timers]) if (timer.ms === milliseconds) {
        timers.delete(id); timer.fn();
      }
      await settle(); await settle();
    },
    login: async () => { context.fixture = clone(remote); exec("library=fixture;csrf='session-a';accountKey='screen-cloud:owner-a';view='bottle';reconcileQueue();renderLists();renderDevice();"); await settle(); }
  };
}

const h = harness();
assert.equal(h.calls.length, 0, 'Anonymous entry makes no account or asset requests');
assert.equal(h.get('signin').href, '/signin-with-chatgpt?return_to=%2F%23bottle');
assert.equal(h.get('bottle-scene').src, undefined, 'The iframe starts unloaded');
await h.login();
assert.equal(h.get('bottle-scene').src, '/bottle-voyage/index.html');
assert.equal(h.assetFetches(), 0, 'Visiting never imports or downloads the video');
h.exec("setView('all')");
assert.equal(h.get('bottle-scene').src, 'about:blank', 'Leaving stops the WebGL and audio document');
h.exec("setView('bottle')");

const english = harness('en');
assert.equal(english.get('signin').href, '/signin-with-chatgpt?return_to=%2F%3Flang%3Den%23bottle');
await english.login();
assert.equal(english.get('bottle-scene').src, '/bottle-voyage/index.html?lang=en');
assert.equal(english.get('bottle-device').children[0].textContent.includes('frame-a'), true);
english.exec("setView('threegs')");
assert.equal(english.get('page-title').textContent, 'ThreeGS Viewer');
assert.match(english.get('threegs-scene').src, /[&?]lang=en$/);

// An explicit save succeeds with an offline frame and serializes repeat clicks.
h.remote().devices[0].online = false; h.remote().devices[0].status.connected = false;
await h.exec('refresh()');
assert.equal(h.get('bottle-save').disabled, false);
assert.equal(h.get('bottle-send').disabled, true);
await Promise.all([h.exec('saveBottle()'), h.exec('saveBottle()')]);
assert.equal(h.assetFetches(), 1);
assert.equal(h.uploads.length, 1);
assert.equal(h.uploads[0].headers['X-Output-Size'], '800x1280');
assert.equal(h.uploads[0].headers['X-File-Name'], fileName);
assert.equal(h.uploads[0].headers['X-CSRF-Token'], 'session-a');
assert.equal(h.get('upload-size').value, '1280x800', 'The regular upload preference is preserved');
assert.equal(h.calls.filter(call => call.path === '/api/control').length, 0, 'Saving never starts playback');
await h.exec('saveBottle()');
assert.equal(h.uploads.length, 1, 'A processing owned item is reused');
assert.equal(h.get('bottle-import-progress').hidden, true, 'No fabricated processing percent remains');

// A pending send is cancelled if the selected frame changes before preparation.
h.remote().devices = [screen('frame-a'), screen('frame-b')];
await h.exec('refresh()');
const cancelled = h.exec('sendBottle()');
await settle(); await settle();
h.get('devices').value = 'frame-b'; h.get('devices').onchange();
await cancelled;
assert.equal(h.calls.filter(call => call.path === '/api/control').length, 0);
assert.equal(h.uploads.length, 1, 'Cancellation retains the existing library entry');
const leftView = h.exec('sendBottle()');
await settle(); await settle();
h.exec("setView('all')");
await leftView;
assert.equal(h.get('bottle-scene').src, 'about:blank');
h.exec("setView('bottle')");
assert.equal(h.calls.filter(call => call.path === '/api/control').length, 0, 'Returning to the workbench never resumes a cancelled send');

// A ready record uses the normal controller, current volume, and requested frame.
h.remote().media[0].state = 'ready';
await h.exec('refresh()');
await h.exec('sendBottle()');
const playback = h.calls.filter(call => call.path === '/api/control');
assert.equal(playback.length, 1);
assert.deepEqual(JSON.parse(playback[0].options.body), { deviceId: 'frame-b', action: 'play', mediaId: 'import-1', volume: 35, loop: false });
assert.equal(h.uploads.length, 1, 'Ready preset playback does not upload again');

// Account changes cannot reuse the previous owner's stored identity.
h.setRemote({ media: [], trash: [], devices: [screen('frame-b')], jobs: [] });
h.exec("accountKey='screen-cloud:owner-b';csrf='session-b'");
await h.exec('saveBottle()');
assert.equal(h.uploads.length, 2);
assert.equal(h.preferences.get('screen-cloud:owner-a:bottle-media'), 'import-1');
assert.equal(h.preferences.get('screen-cloud:owner-b:bottle-media'), 'import-2');
assert.equal(h.uploads[1].headers['X-CSRF-Token'], 'session-b');

const restored = harness();
restored.setRemote({ media: [], trash: [media('in-trash', 'deleted')], devices: [], jobs: [] });
await restored.login();
await restored.exec('saveBottle()');
assert.equal(restored.uploads.length, 0);
const restore = restored.calls.find(call => call.path === '/api/restore');
assert.deepEqual(JSON.parse(restore.options.body), { mediaIds: ['in-trash'], deviceId: '' });
assert.equal(restored.calls.some(call => call.path === '/api/control'), false);

const rejected = harness();
await rejected.login(); rejected.setUploadError('账号容量已达上限');
await assert.rejects(rejected.exec('saveBottle()'), /账号容量/);
assert.equal(rejected.exec('uploading'), false);
assert.equal(rejected.exec('bottleImport'), null);
assert.equal(rejected.preferences.has('screen-cloud:owner-a:bottle-media'), false);
assert.equal(rejected.calls.some(call => call.path === '/api/control'), false);

// Retrying an explicit failed preset preserves the old records and uses the
// existing built-in asset upload path, rather than asking the user to delete it.
const retry = harness();
retry.setRemote({ media: [media('failed-newer', 'error'), media('failed-cached', 'error')], trash: [], devices: [screen('frame-a')], jobs: [] });
retry.preferences.set('screen-cloud:owner-a:bottle-media', 'failed-cached');
await retry.login();
assert.equal(retry.get('bottle-save').disabled, false);
assert.equal(retry.get('bottle-save').textContent, '重新制作并加入素材库');
assert.equal(retry.get('bottle-send').disabled, true);
await Promise.all([retry.exec('saveBottle()'), retry.exec('saveBottle()')]);
assert.equal(retry.assetFetches(), 1);
assert.equal(retry.uploads.length, 1);
assert.equal(retry.uploads[0].url, '/api/upload');
assert.equal(retry.uploads[0].headers['X-Output-Size'], '800x1280');
assert.equal(retry.preferences.get('screen-cloud:owner-a:bottle-media'), 'import-1');
assert.deepEqual(retry.remote().media.filter(item => item.state === 'error').map(item => item.id), ['failed-newer', 'failed-cached']);
assert.equal(retry.calls.some(call => call.path === '/api/delete' || call.path === '/api/control'), false);

const newer = harness();
newer.setRemote({ media: [media('fresh-processing', 'processing'), media('failed-cached', 'error')], trash: [], devices: [screen('frame-a')], jobs: [] });
newer.preferences.set('screen-cloud:owner-a:bottle-media', 'failed-cached');
await newer.login();
assert.equal(newer.exec('bottleMedia().id'), 'fresh-processing');
await newer.exec('saveBottle()');
assert.equal(newer.assetFetches(), 0, 'A new matching upload wins over an old cached failure');
assert.equal(newer.uploads.length, 0);
assert.equal(newer.preferences.get('screen-cloud:owner-a:bottle-media'), 'fresh-processing');

const retryDenied = harness();
retryDenied.setRemote({ media: [media('failed-cached', 'error')], trash: [], devices: [screen('frame-a')], jobs: [] });
retryDenied.preferences.set('screen-cloud:owner-a:bottle-media', 'failed-cached');
await retryDenied.login(); retryDenied.setUploadError('账号容量已达上限');
await assert.rejects(retryDenied.exec('saveBottle()'), /账号容量/);
assert.equal(retryDenied.remote().media[0].id, 'failed-cached');
assert.equal(retryDenied.preferences.get('screen-cloud:owner-a:bottle-media'), 'failed-cached');
assert.equal(retryDenied.get('bottle-save').disabled, false);
assert.equal(retryDenied.calls.some(call => call.path === '/api/delete' || call.path === '/api/control'), false);
console.log('Bottle workbench checks passed: guest/lazy loading, offline save, reuse, portrait upload, cancellation, playback, owner isolation, trash recovery, quota failures and failed-preset retry.');

const liveScreen = (id = 'frame-a', online = true) => {
  const value = screen(id, online);
  value.status.transport = 'usb';
  value.status.live = { capable: true };
  return value;
};
const liveControls = h => h.calls.filter(call => call.path === '/api/control'
  && JSON.parse(call.options.body).action === 'liveStart');
const configureLive = (h, devices = [liveScreen()]) =>
  h.setRemote({ media: [], trash: [], devices, jobs: [] });

// Only an owned, ready USB frame may automatically open its authenticated stream.
for (const target of [screen('frame-a'), liveScreen('frame-a', false)]) {
  const guarded = harness();
  configureLive(guarded, [target]);
  await guarded.login();
  assert.equal(liveControls(guarded).length, 0, 'Unsupported or offline frames cannot auto-start live');
  assert.equal(guarded.liveStarts.length, 0);
  assert.equal(guarded.get('bottle-live-start').disabled, true);
}
const anonymousLive = harness();
configureLive(anonymousLive);
anonymousLive.exec('renderBottleStudio()');
await settle();
assert.equal(liveControls(anonymousLive).length, 0, 'Guests cannot auto-start a live job');
assert.equal(anonymousLive.liveStarts.length, 0);

const live = harness();
configureLive(live);
await live.login();
assert.equal(liveControls(live).length, 1, 'Entering free exploration starts one capable owned frame');
assert.equal(live.liveStarts.length, 0, 'WebSocket sender waits for the cloud startup job');
assert.equal(live.livePreviews.at(-1), true);
assert.equal(live.get('bottle-live-auto').checked, true);
await live.runTimers(1200);
assert.equal(live.liveStarts.length, 0, 'Queued cloud job still blocks the sender');
live.remote().jobs[0].state = 'done';
await live.runTimers(1200);
assert.equal(live.liveStarts.length, 1);
assert.equal(live.liveStarts[0].canvas, live.get('bottle-scene').contentWindow.__bottle.canvas);
assert.equal(live.liveStarts[0].deviceId, 'frame-a');
assert.equal(live.liveStarts[0].session.token, 'a'.repeat(48));
live.get('bottle-live-stop').onclick();
await live.exec('refresh()'); await settle();
assert.equal(live.liveStarts.length, 1, 'Manual stop stays stopped through refresh');
assert.equal(liveControls(live).length, 1);
assert.equal(live.livePreviews.at(-1), false);

const liveFailed = harness();
configureLive(liveFailed); liveFailed.setLiveError('Fixture permission denied');
await liveFailed.login();
liveFailed.remote().jobs[0].state = 'done';
await liveFailed.runTimers(1200);
await liveFailed.exec('refresh()'); await settle();
assert.equal(liveFailed.liveStarts.length, 1, 'Connection errors do not create an automatic retry loop');
assert.equal(liveControls(liveFailed).length, 1);
assert.equal(liveFailed.exec('liveInfo.bottle.state'), 'error');
assert.equal(liveFailed.livePreviews.at(-1), false);

for (const reason of ['navigation', 'device', 'account']) {
  const cancelledLive = harness();
  configureLive(cancelledLive, [liveScreen(), screen('frame-b')]);
  await cancelledLive.login();
  assert.equal(liveControls(cancelledLive).length, 1);
  if (reason === 'navigation') cancelledLive.exec("setView('all')");
  if (reason === 'device') {
    cancelledLive.get('devices').value = 'frame-b';
    cancelledLive.get('devices').onchange();
  }
  if (reason === 'account') {
    cancelledLive.exec("accountKey='screen-cloud:owner-b';csrf='session-b';renderBottleStudio()");
  }
  cancelledLive.remote().jobs[0].state = 'done';
  await cancelledLive.runTimers(1200);
  assert.equal(cancelledLive.liveStarts.length, 0, reason + ' cancellation cannot start the old sender');
  assert.equal(cancelledLive.exec('bottleLiveOperation'), null);
  assert.equal(cancelledLive.livePreviews.at(-1), false);
}

for (const reason of ['offline', 'unsupported', 'transport', 'session']) {
  const interruptedLive = harness();
  configureLive(interruptedLive);
  await interruptedLive.login();
  const device = interruptedLive.remote().devices[0];
  if (reason === 'offline') device.online = false;
  if (reason === 'unsupported') device.status.live.capable = false;
  if (reason === 'transport') device.status.transport = 'wifi';
  if (reason === 'session') interruptedLive.exec("csrf='replaced-session'");
  interruptedLive.remote().jobs[0].state = 'done';
  await interruptedLive.exec('refresh()');
  await interruptedLive.runTimers(1200);
  assert.equal(interruptedLive.liveStarts.length, 0, reason + ' change cancels startup before the sender');
  assert.equal(interruptedLive.exec('bottleLiveOperation'), null);
}

const autoOff = harness();
configureLive(autoOff);
autoOff.preferences.set('screen-cloud:owner-a:bottle-live-auto', 'off');
await autoOff.login();
assert.equal(autoOff.get('bottle-live-auto').checked, false);
assert.equal(liveControls(autoOff).length, 0, 'Persisted auto-off prevents automatic cloud jobs');
autoOff.get('bottle-live-auto').checked = true;
autoOff.get('bottle-live-auto').onchange();
await settle(); await settle();
assert.equal(liveControls(autoOff).length, 1, 'Explicit auto-on starts the selected capable frame');
autoOff.get('bottle-live-stop').onclick();
autoOff.get('bottle-live-auto').checked = false;
autoOff.get('bottle-live-auto').onchange();
autoOff.exec("setView('all');setView('bottle')");
await settle();
assert.equal(autoOff.preferences.get('screen-cloud:owner-a:bottle-live-auto'), 'off');
assert.equal(liveControls(autoOff).length, 1, 'Auto-off remains respected when returning to exploration');

const threeGS = harness();
configureLive(threeGS);
threeGS.preferences.set('screen-cloud:owner-a:bottle-live-auto', 'off');
await threeGS.login();
const bee = {
  state: 'loading', canvas: { width: 800, height: 1280 }, rotationMode: 'off', specimenId: '82',
  catalog: [{ id: '82', name: '夜木蜂', source: 'https://example.test/82' },
    { id: '125', name: '大紫蛱蝶', source: 'https://example.test/125' }],
  selectSpecimen(id) { this.specimenId = id; this.state = 'loading'; },
};
threeGS.get('threegs-scene').contentWindow = { ThreeGS: bee };
threeGS.exec("setView('threegs')");
assert.equal(threeGS.get('threegs-live-start').disabled, true);
const rotationMode = threeGS.get('threegs-rotation-mode');
assert.equal(rotationMode.disabled, true);
assert.equal(liveControls(threeGS).length, 0);
bee.state = 'ready';
threeGS.exec('renderThreeGS()');
assert.equal(threeGS.get('threegs-live-start').disabled, false);
const connectingThreeGS = threeGS.get('threegs-live-start').onclick();
await settle();
threeGS.remote().jobs[0].state = 'done';
await threeGS.runTimers(1200);
await connectingThreeGS;
assert.equal(threeGS.liveStarts[0].canvas, bee.canvas, 'The sender uses the actual ThreeGS viewer canvas');
assert.equal(threeGS.liveStarts[0].deviceId, 'frame-a');
assert.equal(rotationMode.disabled, false);
assert.equal(rotationMode.value, 'off');
for (const mode of ['orbit', 'spin', 'off']) {
  rotationMode.value = mode;
  rotationMode.onchange({ currentTarget: rotationMode });
  assert.equal(bee.rotationMode, mode);
  threeGS.exec('renderThreeGS()');
  assert.equal(rotationMode.value, mode);
}
assert.equal(liveControls(threeGS).length, 1, 'Changing rotation keeps the same sync session');
const specimenPicker = threeGS.get('threegs-specimen');
assert.equal(specimenPicker.disabled, false);
specimenPicker.value = '125';
specimenPicker.onchange({ currentTarget: specimenPicker });
assert.equal(bee.specimenId, '125');
assert.equal(specimenPicker.disabled, true, 'Repeat selection is disabled while the asset loads');
assert.equal(threeGS.get('threegs-source').href, 'https://example.test/125');
bee.state = 'ready';
threeGS.exec('renderThreeGS()');
assert.equal(specimenPicker.disabled, false);
assert.equal(liveControls(threeGS).length, 1, 'Changing specimen keeps the same sync session');
threeGS.exec("setView('all')");
assert.equal(threeGS.exec('bottleLiveOperation'), null);
assert.equal(threeGS.get('threegs-studio').hidden, true);
assert.equal(liveControls(threeGS).length, 1);
console.log('Live workbench checks passed: capability/auth guards, deferred startup, cancellation, manual stop, error retry guard and persisted auto preference.');
