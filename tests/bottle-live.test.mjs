import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/bottle-live.js', import.meta.url), 'utf8');

function fixture({ denied = false, unsupported = false } = {}) {
  const frames = [], encoders = [], sockets = [], draws = [], statuses = [];
  const listeners = new Map(), callbacks = new Map();
  let serial = 0, now = 0;
  class Frame {
    constructor(canvas, options) { this.canvas = canvas; this.options = options; this.closed = false; frames.push(this); }
    close() { this.closed = true; }
  }
  class Encoder {
    static async isConfigSupported(config) { return { supported: !unsupported, config }; }
    constructor(options) { this.options = options; this.encodeQueueSize = 0; this.state = 'unconfigured'; this.inputs = []; encoders.push(this); }
    configure(config) { this.config = config; this.state = 'configured'; }
    encode(frame, options) { this.inputs.push({ frame, options }); if (this.throwOnEncode) throw Error('encoder failed'); }
    close() { this.state = 'closed'; }
    output(type = 'key', length = 30) {
      this.options.output({ type, byteLength: length, copyTo: bytes => bytes.fill(7) });
    }
  }
  class Socket {
    constructor(url) { this.url = url; this.readyState = 0; this.bufferedAmount = 0; this.sent = []; sockets.push(this); }
    send(value) { this.sent.push(value); }
    close() { this.readyState = 3; this.onclose?.(); }
    open() { this.readyState = 1; this.onopen(); }
    message(value) { this.onmessage({ data: JSON.stringify(value) }); }
  }
  const document = {
    visibilityState: 'visible',
    createElement: () => ({ getContext: () => ({
      fillRect(...args) { draws.push({ fill: args, color: this.fillStyle }); },
      drawImage: (...args) => draws.push({ draw: args }),
    }) }),
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: name => listeners.delete(name),
  };
  const window = {
    document, isSecureContext: true, VideoEncoder: Encoder, VideoFrame: Frame, WebSocket: Socket,
    navigator: { permissions: { query: async () => ({ state: denied ? 'denied' : 'prompt' }) } },
    performance: { now: () => now },
    requestAnimationFrame: callback => { const id = ++serial; callbacks.set(id, callback); return id; },
    cancelAnimationFrame: id => callbacks.delete(id),
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: name => listeners.delete(name),
    setTimeout, clearTimeout,
  };
  const context = vm.createContext({ window, URL, Uint8Array, Error, Promise });
  vm.runInContext(source, context);
  const canvas = { width: 1000, height: 500, isConnected: true, getContext() {} };
  const options = {
    canvas, deviceId: 'fixture-device',
    session: { live: { token: 'a'.repeat(48), endpoint: 'ws://127.0.0.1:18769/bottle',
      width: 800, height: 1280, fps: 24, expiresIn: 90 } },
    onStatus: event => statuses.push(event),
  };
  async function waitSocket() {
    for (let i = 0; i < 20; i++) {
      if (sockets.length) return sockets.at(-1);
      await new Promise(resolve => setImmediate(resolve));
    }
    window.BottleLive.stop();
    throw new Error('Fixture did not create its websocket');
  }
  async function begun() {
    const waiting = window.BottleLive.start(options);
    const socket = await waitSocket();
    socket.open();
    socket.message({ type: 'ready' });
    return waiting;
  }
  function step(time) {
    now = time;
    const pending = [...callbacks.values()];
    callbacks.clear();
    for (const callback of pending) callback(time);
  }
  return { window, options, document, listeners, frames, encoders, sockets, draws, statuses, begun, waitSocket, step };
}

test('live handshake, H264 Annex B, contain framing, timestamps, and acknowledgements', async () => {
  const f = fixture(), handle = await f.begun();
  const socket = f.sockets[0], encoder = f.encoders[0];
  assert.equal(socket.url, 'ws://127.0.0.1:18769/bottle');
  assert.equal(JSON.parse(socket.sent[0]).token, 'a'.repeat(48));
  assert.equal(JSON.parse(socket.sent[0]).codec, 'h264-annexb');
  assert.equal(encoder.config.avc.format, 'annexb');
  assert.equal(encoder.config.bitrate, 3000000);
  assert.equal(encoder.config.latencyMode, 'realtime');
  assert.equal(handle.state, 'ready');
  f.step(0);
  assert.deepEqual(f.draws.find(item => item.draw).draw.slice(1), [0, 440, 800, 400]);
  assert.ok(f.frames[0].closed);
  assert.equal(encoder.inputs[0].options.keyFrame, true);
  f.step(10);
  assert.equal(f.frames.length, 1, '24fps cap must not encode each animation frame');
  f.step(50);
  assert.ok(f.frames[1].options.timestamp > f.frames[0].options.timestamp);
  encoder.output('key');
  socket.message({ type: 'ack', seq: 1, accepted: true, needKeyFrame: false, queue: 0 });
  assert.equal(handle.stats.sent, 1);
  assert.equal(handle.stats.acknowledgedFrames, 1);
  assert.equal(handle.state, 'streaming');
  socket.message({ type: 'ping' });
  assert.equal(JSON.parse(socket.sent.at(-1)).type, 'pong');
  f.step(1050);
  assert.equal(encoder.inputs.at(-1).options.keyFrame, true);
  handle.stop();
  assert.equal(encoder.state, 'closed');
  assert.equal(socket.readyState, 3);
  assert.equal(f.listeners.size, 0);
  f.step(1200);
  assert.equal(handle.state, 'stopped');
});

test('encoder and websocket backpressure drop stale work and resume at an IDR', async () => {
  const f = fixture(), handle = await f.begun();
  const socket = f.sockets[0], encoder = f.encoders[0];
  encoder.encodeQueueSize = 2;
  f.step(0);
  assert.equal(f.frames.length, 0);
  encoder.encodeQueueSize = 0;
  socket.bufferedAmount = 256 * 1024;
  f.step(50);
  assert.equal(f.frames.length, 0);
  socket.bufferedAmount = 256 * 1024 - 10;
  encoder.output('key', 30);
  assert.equal(handle.stats.sent, 0);
  socket.bufferedAmount = 0;
  encoder.output('delta');
  assert.equal(handle.stats.sent, 0, 'A delta after a dropped frame must wait for a fresh IDR');
  f.step(100);
  assert.equal(encoder.inputs[0].options.keyFrame, true);
  encoder.output('key');
  assert.equal(handle.stats.sent, 1);
  socket.message({ type: 'ack', seq: 1, accepted: false, needKeyFrame: true, queue: 1 });
  assert.equal(handle.state, 'ready');
  assert.equal(handle.stats.acknowledgedFrames, 0);
  assert.equal(handle.stats.rejectedFrames, 1);
  assert.equal(handle.stats.helperQueue, 1);
  encoder.output('delta');
  assert.equal(handle.stats.sent, 1, 'Rejected input also requires a new key frame');
  f.step(150);
  assert.equal(encoder.inputs.at(-1).options.keyFrame, true);
  encoder.output('key');
  socket.message({ type: 'ack', seq: 2, accepted: true, needKeyFrame: false, queue: 0 });
  socket.message({ type: 'ack', seq: 2, accepted: true, needKeyFrame: false, queue: 0 });
  assert.equal(handle.stats.acknowledgements, 2, 'Duplicate sequence is not counted again');
  assert.equal(handle.stats.acknowledgedFrames, 1);
  assert.equal(handle.state, 'streaming');
  assert.ok(handle.stats.dropped >= 4);
  handle.stop();
});

test('compositor follows the scene background as day changes to night without stretching', async () => {
  const f = fixture(), handle = await f.begun();
  f.step(0);
  assert.equal(f.draws.find(item => item.fill).color, '#f5ead8', 'Default fixtures retain the cream fallback');
  f.options.canvas.ownerDocument = { body: { style: { backgroundColor: 'rgb(239, 226, 206)' } } };
  f.step(50);
  assert.equal(f.draws.filter(item => item.fill).at(-1).color, 'rgb(239, 226, 206)');
  f.options.canvas.ownerDocument.body.style.backgroundColor = 'rgb(17, 22, 43)';
  f.step(100);
  assert.equal(f.draws.filter(item => item.fill).at(-1).color, 'rgb(17, 22, 43)');
  for (const item of f.draws.filter(item => item.draw)) {
    assert.deepEqual(item.draw.slice(1), [0, 440, 800, 400], 'Contain framing stays unchanged as the background changes');
  }
  assert.ok(f.frames.every(frame => frame.closed));
  handle.stop();
});

test('cancellation before ready rejects start and closes its socket', async () => {
  const f = fixture();
  const waiting = f.window.BottleLive.start(f.options);
  const rejected = assert.rejects(waiting, error => error.name === 'AbortError');
  await f.waitSocket();
  f.window.BottleLive.stop();
  await rejected;
  assert.equal(f.sockets[0].readyState, 3);
  assert.equal(f.listeners.size, 0);
});

test('hidden document, page departure and disconnected canvas stop capture', async () => {
  for (const reason of ['hidden', 'pagehide', 'disconnected']) {
    const f = fixture(), handle = await f.begun();
    if (reason === 'hidden') { f.document.visibilityState = 'hidden'; f.listeners.get('visibilitychange')(); }
    if (reason === 'pagehide') f.listeners.get('pagehide')();
    if (reason === 'disconnected') { f.options.canvas.isConnected = false; f.step(0); }
    assert.equal(handle.state, 'stopped');
    assert.equal(f.sockets[0].readyState, 3);
  }
});

test('every VideoFrame closes even when encoding throws', async () => {
  const f = fixture(), handle = await f.begun();
  f.encoders[0].throwOnEncode = true;
  f.step(0);
  assert.equal(f.frames[0].closed, true);
  assert.equal(handle.state, 'error');
});

test('loopback permission and unsupported codec produce actionable errors', async () => {
  const denied = fixture({ denied: true });
  await assert.rejects(denied.window.BottleLive.start(denied.options), /本地网络访问/);
  assert.equal(denied.sockets.length, 0);
  const unsupported = fixture({ unsupported: true });
  await assert.rejects(unsupported.window.BottleLive.start(unsupported.options), /H.264/);
  assert.equal(unsupported.sockets.length, 0);
});

test('only the authenticated loopback session endpoint is accepted', async () => {
  const f = fixture();
  f.options.session.live.endpoint = 'wss://example.test/bottle?token=secret';
  await assert.rejects(f.window.BottleLive.start(f.options), /地址无效/);
  assert.equal(f.sockets.length, 0);
  assert.ok(!source.includes('getDisplayMedia'));
});
