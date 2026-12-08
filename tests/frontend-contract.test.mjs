import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const script = readFileSync(new URL('public/cloud-app.js', root), 'utf8');
const markup = readFileSync(new URL('app/page.tsx', root), 'utf8');
const ids = new Set([...markup.matchAll(/id="([^"]+)"/g)].map(match => match[1]));
for (const [, id] of script.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.has(id), `Markup must supply ${id}`);
assert.ok(!markup.includes('type="password"') && !script.includes('/api/login'));
assert.ok(markup.includes('chatGPTSignInPath(homePath)') && markup.includes('chatGPTSignOutPath(homePath)'));
assert.ok(markup.includes('data-view="bottle"') && markup.includes('蓝牙配网') && markup.includes('连接公开平台'));
assert.ok(markup.includes('本地 8 位配对码') && markup.includes('32 位云端绑定码') && markup.includes('10 分钟内有效'));
assert.ok(markup.includes('USB 连接方式（兼容）') && markup.includes('/downloads/GuangfanConnector.zip'));
assert.equal(createHash('sha256').update(readFileSync(new URL('public/logo.jpg', root))).digest('hex'), 'b9208125387ea63e360386275a509b09c650581cedf6139c2363d4f54c2a6787', 'Preserve the original platform brand asset');

const nodes = new Map();
let imageDimensions = [1000, 1000], videoDuration = 30;
class Node {
  constructor(tag = 'div') { this.tagName = tag.toUpperCase(); this.dataset = {}; this.children = []; this.attributes = {}; this.value = ''; this.checked = false; this.disabled = false; this.hidden = false; this.textContent = ''; this.files = []; this.classes = new Set(); this.classList = { add: value => this.classes.add(value), remove: value => this.classes.delete(value), toggle: (value, force) => { const on = force === undefined ? !this.classes.has(value) : force; on ? this.classes.add(value) : this.classes.delete(value); return on; } }; }
  append(...children) { this.children.push(...children); if (this.tagName === 'SELECT' && this.children.length === children.length) this.value = children[0]?.value || ''; }
  replaceChildren(...children) { this.children = []; this.append(...children); }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  closest() { return get('preview-frame'); }
  focus() { document.activeElement = this; }
  pause() {}
  load() {}
  set src(value) { this._src = value; if (this.tagName === 'IMG' && this.onload) { [this.naturalWidth, this.naturalHeight] = imageDimensions; this.onload(); } if (this.tagName === 'VIDEO' && this.onloadedmetadata) { this.duration = videoDuration; this.onloadedmetadata(); } }
  get src() { return this._src; }
}
function get(id) { if (!nodes.has(id)) nodes.set(id, new Node(['devices', 'upload-size'].includes(id) ? 'select' : id === 'preview' ? 'video' : 'div')); return nodes.get(id); }
for (const id of ids) get(id);
get('cloud-root').dataset.authenticated = 'false'; get('upload-size').value = '800x1280'; get('volume').value = '25'; get('loop').checked = true; get('gap-seconds').value = '5';get('delete-on-device').checked=true;get('restore-on-device').checked=true;get('copy-pair-code').disabled=true;
const nav = ['playback', 'all', 'video', 'image', 'manage'].map(view => Object.assign(new Node('button'), { dataset: { view } }));
const sizes = ['800x1280', '1280x800'].map(size => Object.assign(new Node('button'), { dataset: { size } }));
const document = { getElementById: get, createElement: tag => new Node(tag), querySelectorAll: selector => selector === '[data-view]' ? nav : selector === '[data-size]' ? sizes : selector === '[data-restore-id]' ? get('trash-list').children.flatMap(row => row.children.filter(child => child.dataset?.restoreId)) : [], querySelector: selector => selector === '.upload-box' ? get('upload-box') : undefined, addEventListener() {}, body: new Node('body'), activeElement: null };
const preferences = new Map(), calls = [], uploads = [], copiedCodes = [];
const cloudPairCode = 'ABCDEF0123456789ABCDEF0123456789';
let remoteLibrary = { media: [], trash: [], devices: [], jobs: [] };
class XHR { constructor() { this.upload = {}; this.headers = {}; uploads.push(this); } open(method, url) { this.method = method; this.url = url; } setRequestHeader(key, value) { this.headers[key] = value; } send(body) { this.body = body; } }
const context = vm.createContext({ document, window: { matchMedia: () => ({ matches: false }) }, location: { origin: 'https://trial.example', hash: '' }, history: { replaceState() {} }, localStorage: { getItem: key => preferences.get(key) ?? null, setItem: (key, value) => preferences.set(key, String(value)) }, XMLHttpRequest: XHR, URL: { createObjectURL: () => 'blob:fixture', revokeObjectURL() {} }, navigator: { clipboard: { writeText: async value => copiedCodes.push(value) } }, fetch: async (path, options) => { calls.push({ path, options }); return { ok: true, status: 200, json: async () => path === '/api/library' ? remoteLibrary : path === '/api/pair' ? { code: cloudPairCode, expiresIn: 600 } : { id: 'task-1' } }; }, setTimeout: () => 1, clearTimeout() {}, setInterval() {}, console });
vm.runInContext(script, context);
await Promise.resolve();
assert.equal(calls.length, 0, 'Anonymous visitors must not call authenticated APIs');
const exec = code => vm.runInContext(code, context);
const fixtures = { media: [ { id: 'photo-1', kind: 'image', title: '横屏照片', state: 'ready', width: 1280, height: 800, bytes: 1024 }, { id: 'video-1', kind: 'video', title: '片段一', state: 'ready', width: 800, height: 1280, bytes: 2048, duration: 30 }, { id: 'video-2', kind: 'video', title: '片段二', state: 'ready', width: 800, height: 1280, bytes: 2048, duration: 20 } ], trash: [], devices: [ { id: 'device-1', name: '试用屏幕', online: true, status: { connected: true, display: { available: true, size: '800x1280' }, kind: 'image', loop: true, volume: 25 } } ], jobs: [] };
context.fixtures = fixtures; remoteLibrary = fixtures; get('devices').value = 'device-1';
exec("library=fixtures;csrf='csrf-fixture';accountKey='screen-cloud:customer-a';view='all';reconcileQueue();choose(library.media[0]);");
assert.equal(get('quick-play').hidden, false);
assert.equal(get('quick-play-button').textContent, '展示到屏幕');
assert.equal(get('quick-play-button').disabled, false);
assert.ok(get('preview-frame').classes.has('landscape'));
assert.equal(get('connection-badge').textContent, 'USB 连接', 'Legacy assistants without transport keep USB compatibility');
assert.ok(get('upload-help').textContent.includes('电脑保持开机联网'));
exec("choose(library.media[1]);");
assert.equal(get('quick-play-button').textContent, '播放到屏幕');
exec("library.devices[0].online=false;renderDevice();");
assert.equal(get('quick-play-button').disabled, true, 'Offline device cannot pretend to play');
exec("library.devices[0].online=true;library.jobs=[{device:'device-1',state:'queued',action:'play',result:{}}];renderDevice();");
assert.equal(get('quick-play-button').disabled, true, 'Pending command prevents duplicate action');
exec("library.jobs=[];setView('manage');");
assert.equal(get('quick-play').hidden, true);
exec("setView('all');");
get('upload-size').value = '1280x800'; exec('renderSize()');
assert.equal(get('upload-size').value, '1280x800', 'Upload specification is independent of screen orientation');
assert.equal(sizes[0].attributes['aria-pressed'], 'true');
assert.ok(get('upload-size-note').textContent.includes('1280 × 800'));
exec("queueOrder=['video-2','video-1'];queueChecked=new Set(['video-2']);saveQueue();reconcileQueue();");
assert.deepEqual(JSON.parse(preferences.get('screen-cloud:customer-a:queue')), { order: ['video-2', 'video-1'], checked: ['video-2'] });
await exec("control('displaySize',{size:'1280x800'})");
const request = calls.find(call => call.path === '/api/control');
assert.deepEqual(JSON.parse(request.options.body), { deviceId: 'device-1', action: 'displaySize', size: '1280x800' });
assert.equal(request.options.headers['X-CSRF-Token'], 'csrf-fixture');
assert.equal(sizes[0].attributes['aria-pressed'], 'true', 'Do not invent orientation before assistant confirms it');
context.fileFixture = { name: 'large.mp4', size: 91 * 1024 * 1024 };get('upload-file').files = [context.fileFixture];await get('upload-file').onchange();
assert.equal(uploads.length, 0);assert.ok(get('toast').textContent.includes('90 MB'));
imageDimensions = [4001, 4000];await assert.rejects(exec("inspectFile({name:'huge.png'},true)"), /1600/);
videoDuration = 601;await assert.rejects(exec("inspectFile({name:'long.mp4'},false)"), /10 分钟/);
videoDuration = 30; imageDimensions = [800, 1280];
context.fileFixture = { name: '试用图片.png', size: 1000 };get('upload-file').files = [context.fileFixture];get('upload-size').value='1280x800';await get('upload-file').onchange();
assert.equal(uploads.length, 1);
assert.equal(uploads[0].url, '/api/upload');
assert.equal(uploads[0].headers['X-Output-Size'], '1280x800');
assert.equal(uploads[0].headers['X-File-Name'], encodeURIComponent('试用图片.png'));
assert.equal(uploads[0].headers['Content-Type'], 'application/octet-stream');
uploads[0].upload.onprogress({ lengthComputable: true, loaded: 50, total: 100 });
assert.equal(get('upload-progress').value, 50);
assert.ok(get('upload-message').textContent.includes('50%'));
remoteLibrary = { ...fixtures, media: [...fixtures.media, { id: 'new-upload', kind: 'image', state: 'processing', title: '新图' }] };
uploads[0].status = 201;uploads[0].responseText = '{"id":"new-upload"}';await uploads[0].onload();uploads[0].onloadend();
assert.equal(get('upload-progress').hidden, true);
assert.ok(get('upload-message').textContent.includes('等待连接助手'));
assert.ok(!get('upload-message').textContent.includes('%'), 'Processing must not show invented percentage');

// Wi-Fi readiness is distinct from a merely reachable network connection.
exec("library=fixtures;library.devices[0].status.transport='wifi';library.devices[0].online=true;library.devices[0].status.connected=true;library.devices[0].status.kind='video';library.devices[0].status.paused=false;renderDevice();");
assert.equal(get('connection-badge').textContent, 'Wi-Fi 云端连接');
assert.equal(get('header-device').textContent, 'Wi-Fi 云端连接');
assert.ok(!get('device-status').textContent.includes('电脑'));
assert.ok(get('upload-help').textContent.includes('Wi-Fi'));
assert.equal(get('pause').disabled, false);
assert.ok(exec('processingMessage()').includes('等待屏幕'));
exec("library.trash=[{...library.media[0],id:'deleted-photo',state:'deleted'}];marked.clear();marked.add(library.media[0].id);setView('manage');library.devices[0].status.connected=false;renderDevice();");
assert.equal(get('connection-badge').textContent, '屏幕控制台离线');
for(const id of ['send','playlist','pause','resume','stop','loop','photo-gap','save-gap','volume'])assert.equal(get(id).disabled,true,`Local-console failure disables ${id}`);
assert.ok(sizes.every(button=>button.disabled));
assert.equal(get('delete-selected').disabled,true);
const restoreButton=get('trash-list').children[0].children.find(child=>child.dataset.restoreId);
assert.equal(restoreButton.disabled,true,'Device restore must wait for the screen controller');
const offlineRequestCount=calls.length;await exec("control('volume',{volume:50})");
assert.equal(calls.length,offlineRequestCount,'Offline controls do not submit commands');
get('delete-on-device').checked=false;get('delete-on-device').onchange();
get('restore-on-device').checked=false;get('restore-on-device').onchange();
assert.equal(get('delete-selected').disabled,false,'Cloud-only deletion remains available offline');
assert.equal(restoreButton.disabled,false,'Cloud-only recovery remains available offline');
get('delete-on-device').checked=true;get('restore-on-device').checked=true;
exec("library.devices[0].status.connected=true;library.devices[0].online=false;renderDevice();");
assert.equal(get('connection-badge').textContent,'屏幕离线');
assert.equal(get('send').disabled,true,'A stale ready status cannot override offline heartbeat');
exec("library.devices[0].online=true;renderDevice();");
assert.equal(get('connection-badge').textContent,'Wi-Fi 云端连接');
assert.equal(get('delete-selected').disabled,false);
assert.equal(restoreButton.disabled,false);
exec("library.devices[0].status.transport='usb';renderDevice();");
assert.equal(get('connection-badge').textContent,'USB 连接');
assert.ok(exec('processingMessage()').includes('连接助手'));
exec("delete library.devices[0].status.transport;library.trash=[];marked.clear();setView('all');");

// Generating and copying the cloud code never sends a local PIN or accesses a private IP.
await get('pair-device').onclick();
assert.equal(get('pair-code').textContent,cloudPairCode);
assert.equal(get('copy-pair-code').disabled,false);
assert.equal(get('pair-info').hidden,false);
await get('copy-pair-code').onclick();
assert.deepEqual(copiedCodes,[cloudPairCode]);
const pairRequest=calls.find(call=>call.path==='/api/pair');
assert.equal(pairRequest.options.headers['X-CSRF-Token'],'csrf-fixture');
assert.deepEqual(JSON.parse(pairRequest.options.body),{});
remoteLibrary={...fixtures,devices:[...fixtures.devices,{id:'new-wifi-screen',name:'新屏幕',online:true,status:{transport:'wifi',connected:true}}]};
await exec('refresh()');
assert.equal(get('pair-info').hidden,true,'Successful binding clears the one-time code');
assert.equal(get('pair-code').textContent,'');
assert.equal(get('copy-pair-code').disabled,true);
assert.ok(calls.every(call=>call.path.startsWith('/api/')),'Browser requests remain same-origin cloud APIs');
remoteLibrary=fixtures;

// A 101-item library must require an explicit batch; never silently choose the first 100.
context.largeLibrary = { ...fixtures, media: Array.from({ length: 101 }, (_, index) => ({ id: index.toString(16).padStart(32, '0'), kind: 'video', title: `视频 ${index + 1}`, state: 'ready', width: 800, height: 1280, bytes: 1024, duration: 10 })) };
exec("library=largeLibrary;queueInitialized=false;queueCustomized=false;reconcileQueue();renderDevice();");
assert.equal(exec('queueChecked.size'), 0);
assert.equal(get('playlist').disabled, true);
assert.equal(get('playlist-limit-note').hidden, false);
assert.equal(get('playlist-batch').hidden, false);
let beforeRequestCount = calls.length;
get('playlist').onclick();
assert.equal(calls.length, beforeRequestCount, 'All-playlist request must not exceed the API limit');
assert.ok(get('toast').textContent.includes('分批'));
get('playlist-batch').onclick();
assert.equal(exec('view'), 'playback');
get('queue-select-all').checked = true;get('queue-select-all').onchange();
assert.equal(exec('queueChecked.size'), 0, 'Over-limit select-all must not truncate');
assert.ok(get('toast').textContent.includes('逐项勾选'));
exec("queueChecked=new Set(queueOrder.slice(0,100));saveQueue();");
const queueOverflowInput = get('playback-queue').children[100].children[0];
queueOverflowInput.checked = true;queueOverflowInput.onchange();
assert.equal(queueOverflowInput.checked, false);
assert.equal(exec('queueChecked.size'), 100);
assert.equal(get('queue-play').disabled, false, 'An explicit 100-video batch remains playable');
exec("setView('manage');marked.clear();library.media.slice(0,100).forEach(item=>marked.add(item.id));renderManagement();");
const deleteOverflowInput = get('manage-list').children[100].children[0].children[0];
deleteOverflowInput.checked = true;deleteOverflowInput.onchange();
assert.equal(deleteOverflowInput.checked, false);
assert.equal(exec('marked.size'), 100);
assert.ok(get('toast').textContent.includes('分批删除'));
get('select-all').checked = true;get('select-all').onchange();
assert.equal(exec('marked.size'), 100, 'Over-limit select-all preserves the explicit batch');
assert.equal(get('select-all').checked, false);
exec("marked.add(library.media[100].id);updateMarked();");
assert.equal(get('delete-selected').disabled, true);
beforeRequestCount = calls.length;await exec('manage([...marked])');
assert.equal(calls.length, beforeRequestCount, 'Defensive delete guard blocks oversized API requests');

context.exactly100 = { ...context.largeLibrary, media: context.largeLibrary.media.slice(0, 100) };
exec("library=exactly100;queueInitialized=false;queueCustomized=false;marked.clear();reconcileQueue();renderDevice();");
assert.equal(exec('queueChecked.size'), 100);
assert.equal(get('playlist').disabled, false, 'Exactly 100 videos can use all-playlist');
assert.equal(get('playlist-limit-note').hidden, true);
get('select-all').checked = true;get('select-all').onchange();
assert.equal(exec('marked.size'), 100);
assert.equal(get('delete-selected').disabled, false, 'Exactly 100 eligible items can be deleted');
console.log('Frontend contract checks passed: guest auth, source logo, DOM IDs, preview/quick play, offline/busy states, queue persistence, size control, CSRF requests, upload limits/metadata/progress, 100-item batch boundaries, Wi-Fi/USB readiness, cloud binding/copy.');
