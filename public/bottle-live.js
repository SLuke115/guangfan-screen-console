(function (global) {
  'use strict';

  const WIDTH = 800;
  const HEIGHT = 1280;
  const FPS = 24;
  const MAX_BUFFER = 256 * 1024;
  const english = global.document?.documentElement?.lang === 'en';
  const copy = (zh, en) => english ? en : zh;
  const CONNECT_MESSAGE = copy('未能连接本机助手。请确认助手已启动，并在浏览器提示中允许本地网络访问后重试。', 'Could not connect to the local assistant. Start it, allow local network access when the browser asks, and try again.');
  const INVALID_ADDRESS = copy('本机助手地址无效。', 'The local assistant address is invalid.');
  const DISCONNECTED = copy('本机连接已断开，请检查助手和 USB 后重新连接。', 'The local connection was lost. Check the assistant and USB connection, then reconnect.');
  const CONGESTED = copy('连接暂时拥堵，正在同步最新画面。', 'The connection is busy. Syncing the newest frame.');
  const INVALID_RESPONSE = copy('本机助手返回了无效响应，请重新连接。', 'The local assistant sent an invalid response. Reconnect and try again.');
  let active = null;

  function abortError() {
    const error = new Error(copy('实时投屏已取消。', 'Live sync was canceled.'));
    error.name = 'AbortError';
    return error;
  }

  function validate(options) {
    const session = options?.session?.live || options?.session;
    if (!options?.canvas || typeof options.canvas.getContext !== 'function'
        || !options.deviceId || typeof options.deviceId !== 'string') {
      throw new Error(copy('请先选择相框并打开三维场景。', 'Select a frame and open a 3D scene first.'));
    }
    if (!session || !/^[a-f0-9]{48}$/.test(session.token || '')
        || session.width !== WIDTH || session.height !== HEIGHT || session.fps !== FPS
        || !Number.isFinite(session.expiresIn) || session.expiresIn <= 0) {
      throw new Error(copy('实时投屏会话无效，请重新连接。', 'The live sync session is invalid. Reconnect and try again.'));
    }
    let endpoint;
    try { endpoint = new URL(session.endpoint); } catch { throw new Error(INVALID_ADDRESS); }
    if (endpoint.protocol !== 'ws:' || endpoint.hostname !== '127.0.0.1'
        || endpoint.port !== '18769' || endpoint.pathname !== '/bottle'
        || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
      throw new Error(INVALID_ADDRESS);
    }
    if (global.isSecureContext === false) throw new Error(copy('请通过 HTTPS 网站打开实时投屏。', 'Open this site over HTTPS to use live sync.'));
    if (!global.VideoEncoder || !global.VideoFrame || !global.WebSocket) {
      throw new Error(copy('此浏览器暂不支持实时画面编码，请使用最新版 Chrome 后重试。', 'This browser does not support live video encoding. Try the latest version of Chrome.'));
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
    throw new Error(copy('此浏览器未提供可用的 H.264 实时编码器，请使用最新版 Chrome 后重试。', 'This browser has no available H.264 encoder for live sync. Try the latest version of Chrome.'));
  }

  function createController(options, session) {
    const source = options.canvas;
    const document = global.document;
    const output = document.createElement('canvas');
    output.width = WIDTH;
    output.height = HEIGHT;
    const context = output.getContext('2d', { alpha: false, desynchronized: true });
    if (!context) throw new Error(copy('无法建立实时画面，请刷新页面后重试。', 'Could not prepare the live feed. Refresh the page and try again.'));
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
      stop() { finish('stopped', copy('实时投屏已停止。', 'Live sync has stopped.')); },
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
      if (document.visibilityState === 'hidden') finish('stopped', copy('页面已切到后台，实时投屏已停止。', 'Live sync stopped when this page moved to the background.'));
    }

    function pagehide() { finish('stopped', copy('已离开页面，实时投屏已停止。', 'Live sync stopped when you left the page.')); }

    function dropped() {
      stats.dropped++;
      wantKey = true;
    }

    function encoded(chunk) {
      if (stopped) return;
      if (socket.readyState !== 1) return fail(DISCONNECTED);
      if ((requireKey && chunk.type !== 'key')
          || socket.bufferedAmount + chunk.byteLength > MAX_BUFFER) {
        dropped();
        requireKey = true;
        notify(CONGESTED);
        return;
      }
      try {
        const bytes = new Uint8Array(chunk.byteLength);
        chunk.copyTo(bytes);
        socket.send(bytes);
        if (chunk.type === 'key') requireKey = false;
        stats.sent++;
        stats.sentBytes += bytes.byteLength;
        notify(state === 'streaming'
          ? copy('实时画面通道正在同步。', 'Live sync is active.')
          : copy('已连接，正在等待相框接收画面。', 'Connected. Waiting for the frame to receive video.'));
      } catch { fail(copy('画面发送中断，请检查助手和 USB 后重新连接。', 'The feed was interrupted. Check the assistant and USB connection, then reconnect.')); }
    }

    function capture(now) {
      if (stopped) return;
      animation = global.requestAnimationFrame(capture);
      if (document.visibilityState === 'hidden' || source.isConnected === false) {
        finish('stopped', copy('画面已关闭，实时投屏已停止。', 'Live sync stopped when the scene closed.'));
        return;
      }
      if (now < nextFrameAt) return;
      const interval = 1000 / FPS;
      nextFrameAt = now + interval - (now - nextFrameAt) % interval;
      if (encoder.encodeQueueSize >= 2 || socket.bufferedAmount >= MAX_BUFFER) {
        dropped();
        notify(CONGESTED);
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
      } catch { fail(copy('无法读取或编码瓶中画面，请重新打开创作室后重试。', 'Could not capture or encode the scene. Reopen the scene and try again.')); }
      finally { frame?.close(); }
    }

    function message(event, config) {
      if (stopped) return;
      if (typeof event.data !== 'string' || event.data.length > 8192) {
        fail(INVALID_RESPONSE);
        return;
      }
      let data;
      try { data = JSON.parse(event.data); } catch { return fail(INVALID_RESPONSE); }
      if (!data || typeof data !== 'object') return;
      if (data.type === 'ping') {
        try { socket.send(JSON.stringify({ type: 'pong' })); } catch { fail(CONNECT_MESSAGE); }
      } else if (data.type === 'ready' && state === 'connecting') {
        global.clearTimeout(timeout);
        try {
          encoder = new global.VideoEncoder({ output: encoded,
            error: () => fail(copy('实时画面编码中断，请重新连接。', 'Live video encoding was interrupted. Reconnect and try again.')) });
          encoder.configure(config);
          state = 'ready';
          notify(copy('本机助手已连接，正在同步画面。', 'Local assistant connected. Syncing video.'), true);
          animation = global.requestAnimationFrame(capture);
          resolveReady(handle);
        } catch { fail(copy('无法启动实时 H.264 编码，请重新连接。', 'Could not start live H.264 encoding. Reconnect and try again.')); }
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
          notify(copy('相框通道已接收画面，正在同步。', 'The frame is receiving the live feed.'), firstAck);
        } else if (data.accepted === false) {
          stats.rejectedFrames++;
          state = 'ready';
          notify(copy('相框正在等待关键画面，正在重新同步。', 'Waiting for a keyframe to resync.'));
        }
      } else if (data.type === 'stats' && encoder) {
        if (Number.isSafeInteger(data.queue) && data.queue >= 0) stats.helperQueue = data.queue;
      } else if (data.type === 'error') {
        fail(copy('相框实时画面未能启动，请检查本机助手、USB 和相框连接后重试。', 'Live sync could not start. Check the local assistant, USB connection, and frame, then try again.'));
      }
    }

    async function connect() {
      document.addEventListener('visibilitychange', visibility);
      global.addEventListener('pagehide', pagehide);
      notify(copy('正在连接本机助手，请允许浏览器访问本机连接。', 'Connecting to the local assistant. Allow local network access if your browser asks.'), true);
      const setup = async () => {
        if (document.visibilityState === 'hidden') throw new Error(copy('请将页面切回前台后再启动实时投屏。', 'Return to this page before starting live sync.'));
        if (global.navigator?.permissions) {
          try {
            const permission = await global.navigator.permissions.query({ name: 'loopback-network' });
            if (permission.state === 'denied') {
          throw new Error(copy('浏览器未允许本机访问。请在网站权限中允许本地网络访问后重试。', 'Local network access is blocked. Allow it in this site’s browser permissions and try again.'));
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
          if (!stopped) fail(DISCONNECTED);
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
