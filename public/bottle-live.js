(function (global) {
  'use strict';

  const WIDTH = 800;
  const HEIGHT = 1280;
  const FPS = 24;
  const MAX_BUFFER = 256 * 1024;
  const CONNECT_MESSAGE = '未能连接本机助手。请确认助手已启动，并在浏览器提示中允许本地网络访问后重试。';
  let active = null;

  function abortError() {
    const error = new Error('实时投屏已取消。');
    error.name = 'AbortError';
    return error;
  }

  function validate(options) {
    const session = options?.session?.live || options?.session;
    if (!options?.canvas || typeof options.canvas.getContext !== 'function'
        || !options.deviceId || typeof options.deviceId !== 'string') {
      throw new Error('请先选择相框并打开瓶中帆船。');
    }
    if (!session || !/^[a-f0-9]{48}$/.test(session.token || '')
        || session.width !== WIDTH || session.height !== HEIGHT || session.fps !== FPS
        || !Number.isFinite(session.expiresIn) || session.expiresIn <= 0) {
      throw new Error('实时投屏会话无效，请重新连接。');
    }
    let endpoint;
    try { endpoint = new URL(session.endpoint); } catch { throw new Error('本机助手地址无效。'); }
    if (endpoint.protocol !== 'ws:' || endpoint.hostname !== '127.0.0.1'
        || endpoint.port !== '18769' || endpoint.pathname !== '/bottle'
        || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
      throw new Error('本机助手地址无效。');
    }
    if (global.isSecureContext === false) throw new Error('请通过 HTTPS 网站打开实时投屏。');
    if (!global.VideoEncoder || !global.VideoFrame || !global.WebSocket) {
      throw new Error('此浏览器暂不支持实时画面编码，请使用最新版 Chrome 后重试。');
    }
    return session;
  }

  async function encoderConfig() {
    const base = {
      codec: 'avc1.420028', width: WIDTH, height: HEIGHT, framerate: FPS,
      bitrate: 3000000, latencyMode: 'realtime', alpha: 'discard',
      avc: { format: 'annexb' },
    };
    for (const hardwareAcceleration of ['prefer-hardware', 'no-preference']) {
      const config = { ...base, hardwareAcceleration };
      const result = await global.VideoEncoder.isConfigSupported(config);
      if (result.supported) return config;
    }
    throw new Error('此浏览器未提供可用的 H.264 实时编码器，请使用最新版 Chrome 后重试。');
  }

  function createController(options, session) {
    const source = options.canvas;
    const document = global.document;
    const output = document.createElement('canvas');
    output.width = WIDTH;
    output.height = HEIGHT;
    const context = output.getContext('2d', { alpha: false, desynchronized: true });
    if (!context) throw new Error('无法建立实时画面，请刷新页面后重试。');
    const stats = { sent: 0, sentBytes: 0, dropped: 0, acknowledgements: 0,
      acknowledgedFrames: 0, rejectedFrames: 0, lastAcknowledgedSequence: -1,
      helperQueue: 0, pendingBytes: 0, encodeQueue: 0 };
    let state = 'connecting', stopped = false, socket = null, encoder = null;
    let animation = 0, timeout = 0, resolveReady, rejectReady, rejectAbort;
    let nextFrameAt = 0, lastKeyAt = -Infinity, lastTimestamp = -1;
    let wantKey = true, requireKey = true, lastNotice = -Infinity;
    const startTime = global.performance.now();
    const aborted = new Promise((resolve, reject) => { rejectAbort = reject; });
    const handle = {
      deviceId: options.deviceId,
      get state() { return state; },
      get stats() { return { ...stats }; },
      stop() { finish('stopped', '实时投屏已停止。'); },
    };

    function notify(message, force = false) {
      const now = global.performance.now();
      if (!force && now - lastNotice < 1000) return;
      lastNotice = now;
      stats.pendingBytes = socket?.bufferedAmount || 0;
      stats.encodeQueue = encoder?.encodeQueueSize || 0;
      try { options.onStatus?.({ state, message, stats: { ...stats } }); } catch {}
    }

    function finish(nextState, message, error) {
      if (stopped) return;
      stopped = true;
      state = nextState;
      global.cancelAnimationFrame(animation);
      global.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', visibility);
      global.removeEventListener('pagehide', pagehide);
      if (encoder && encoder.state !== 'closed') {
        try { encoder.close(); } catch {}
      }
      if (socket && socket.readyState < 2) {
        try { socket.close(1000, 'stopped'); } catch {}
      }
      rejectAbort(error || abortError());
      rejectReady?.(error || abortError());
      if (active === controller) active = null;
      notify(message, true);
    }

    function fail(message) {
      const error = new Error(message);
      finish('error', message, error);
    }

    function visibility() {
      if (document.visibilityState === 'hidden') finish('stopped', '页面已切到后台，实时投屏已停止。');
    }

    function pagehide() { finish('stopped', '已离开页面，实时投屏已停止。'); }

    function dropped() {
      stats.dropped++;
      wantKey = true;
    }

    function encoded(chunk) {
      if (stopped) return;
      if (socket.readyState !== 1) return fail('本机连接已断开，请检查助手和 USB 后重新连接。');
      if ((requireKey && chunk.type !== 'key')
          || socket.bufferedAmount + chunk.byteLength > MAX_BUFFER) {
        dropped();
        requireKey = true;
        notify('连接暂时拥堵，正在同步最新画面。');
        return;
      }
      try {
        const bytes = new Uint8Array(chunk.byteLength);
        chunk.copyTo(bytes);
        socket.send(bytes);
        if (chunk.type === 'key') requireKey = false;
        stats.sent++;
        stats.sentBytes += bytes.byteLength;
        notify(state === 'streaming' ? '实时画面通道正在同步。' : '已连接，正在等待相框接收画面。');
      } catch { fail('画面发送中断，请检查助手和 USB 后重新连接。'); }
    }

    function capture(now) {
      if (stopped) return;
      animation = global.requestAnimationFrame(capture);
      if (document.visibilityState === 'hidden' || source.isConnected === false) {
        finish('stopped', '画面已关闭，实时投屏已停止。');
        return;
      }
      if (now < nextFrameAt) return;
      const interval = 1000 / FPS;
      nextFrameAt = now + interval - (now - nextFrameAt) % interval;
      if (encoder.encodeQueueSize >= 2 || socket.bufferedAmount >= MAX_BUFFER) {
        dropped();
        notify('连接暂时拥堵，正在同步最新画面。');
        return;
      }
      if (!source.width || !source.height) return;
      let frame;
      try {
        const scale = Math.min(WIDTH / source.width, HEIGHT / source.height);
        const width = source.width * scale, height = source.height * scale;
        context.fillStyle = source.ownerDocument?.body?.style?.backgroundColor || '#f5ead8';
        context.fillRect(0, 0, WIDTH, HEIGHT);
        context.drawImage(source, (WIDTH - width) / 2, (HEIGHT - height) / 2, width, height);
        const timestamp = Math.max(lastTimestamp + 1, Math.round((now - startTime) * 1000));
        frame = new global.VideoFrame(output, { timestamp, duration: Math.round(1000000 / FPS) });
        const keyFrame = wantKey || now - lastKeyAt >= 1000;
        encoder.encode(frame, { keyFrame });
        lastTimestamp = timestamp;
        if (keyFrame) { lastKeyAt = now; wantKey = false; }
      } catch { fail('无法读取或编码瓶中画面，请重新打开创作室后重试。'); }
      finally { frame?.close(); }
    }

    function message(event, config) {
      if (stopped) return;
      if (typeof event.data !== 'string' || event.data.length > 8192) {
        fail('本机助手返回了无效响应，请重新连接。');
        return;
      }
      let data;
      try { data = JSON.parse(event.data); } catch { return fail('本机助手返回了无效响应，请重新连接。'); }
      if (!data || typeof data !== 'object') return;
      if (data.type === 'ping') {
        try { socket.send(JSON.stringify({ type: 'pong' })); } catch { fail(CONNECT_MESSAGE); }
      } else if (data.type === 'ready' && state === 'connecting') {
        global.clearTimeout(timeout);
        try {
          encoder = new global.VideoEncoder({ output: encoded,
            error: () => fail('实时画面编码中断，请重新连接。') });
          encoder.configure(config);
          state = 'ready';
          notify('本机助手已连接，正在同步画面。', true);
          animation = global.requestAnimationFrame(capture);
          resolveReady(handle);
        } catch { fail('无法启动实时 H.264 编码，请重新连接。'); }
      } else if (data.type === 'ack' && encoder) {
        if (!Number.isSafeInteger(data.seq) || data.seq < 0
            || data.seq <= stats.lastAcknowledgedSequence) return;
        stats.lastAcknowledgedSequence = data.seq;
        stats.acknowledgements++;
        if (Number.isSafeInteger(data.queue) && data.queue >= 0) stats.helperQueue = data.queue;
        if (data.needKeyFrame === true || data.accepted === false) {
          wantKey = true;
          requireKey = true;
        }
        if (data.accepted === true) {
          stats.acknowledgedFrames++;
          const firstAck = state !== 'streaming';
          state = 'streaming';
          notify('相框通道已接收画面，正在同步。', firstAck);
        } else if (data.accepted === false) {
          stats.rejectedFrames++;
          state = 'ready';
          notify('相框正在等待关键画面，正在重新同步。');
        }
      } else if (data.type === 'stats' && encoder) {
        if (Number.isSafeInteger(data.queue) && data.queue >= 0) stats.helperQueue = data.queue;
      } else if (data.type === 'error') {
        fail('相框实时画面未能启动，请检查本机助手、USB 和相框连接后重试。');
      }
    }

    async function connect() {
      document.addEventListener('visibilitychange', visibility);
      global.addEventListener('pagehide', pagehide);
      notify('正在连接本机助手，请允许浏览器访问本机连接。', true);
      const setup = async () => {
        if (document.visibilityState === 'hidden') throw new Error('请将页面切回前台后再启动实时投屏。');
        if (global.navigator?.permissions) {
          try {
            const permission = await global.navigator.permissions.query({ name: 'loopback-network' });
            if (permission.state === 'denied') {
              throw new Error('浏览器未允许本机访问。请在网站权限中允许本地网络访问后重试。');
            }
          } catch (error) {
            if (error.name !== 'TypeError') throw error;
          }
        }
        return encoderConfig();
      };
      const config = await Promise.race([setup(), aborted]);
      if (stopped) throw abortError();
      return new Promise((resolve, reject) => {
        resolveReady = resolve; rejectReady = reject;
        try {
          socket = new global.WebSocket(session.endpoint);
          socket.binaryType = 'arraybuffer';
          socket.onopen = () => {
            if (stopped) return;
            try {
              socket.send(JSON.stringify({ type: 'hello', token: session.token,
                width: WIDTH, height: HEIGHT, fps: FPS, codec: 'h264-annexb' }));
            } catch { fail(CONNECT_MESSAGE); }
          };
          socket.onmessage = event => message(event, config);
          socket.onerror = () => fail(CONNECT_MESSAGE);
          socket.onclose = () => {
            if (!stopped) fail('本机连接已断开，请检查助手和 USB 后重新连接。');
          };
          timeout = global.setTimeout(() => fail(CONNECT_MESSAGE), Math.min(45000, session.expiresIn * 1000));
        } catch { fail(CONNECT_MESSAGE); }
      });
    }

    const controller = { handle, connect, stop: handle.stop,
      fail: error => finish('error', error.message, error) };
    return controller;
  }

  global.BottleLive = {
    async start(options) {
      const session = validate(options);
      this.stop();
      const controller = createController(options, session);
      active = controller;
      try { return await controller.connect(); }
      catch (error) { controller.fail(error); throw error; }
    },
    stop() { active?.stop(); },
  };
})(window);
