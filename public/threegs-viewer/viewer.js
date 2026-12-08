(() => {
  'use strict';

  // MIT-licensed PlayCanvas engine. The night bee is fetched from its publisher.
  const ENGINE_URL = 'https://cdn.jsdelivr.net/npm/playcanvas@2.15.0/build/playcanvas.min.mjs';
  const MODEL_URL = 'https://storageqiniu1.narrowgate.space/app%2Fbase%2F035_a190b46b557e4ffbabcd3739842b776f.sog';
  const WIDTH = 800;
  const HEIGHT = 1280;
  const ORBIT_SECONDS = 30;
  const SPIN_SECONDS = 16;
  const HOME = { yaw: 0.48, pitch: 0.56, distance: 126 };
  const UPRIGHT_VIEW = { yaw: 0, pitch: 0, distance: 106 };
  // The scanned bee points almost along +X after its 180° import correction.
  const UPRIGHT_ROLL = 268.35;
  const TARGET = [0, -0.2, -1.5];
  const canvas = document.getElementById('scene');
  const status = document.getElementById('status');
  const reset = document.getElementById('reset');
  const display = window.ThreeGS = { canvas, state: 'loading', error: null, rotationMode: 'off' };
  const view = { ...HOME };
  let app;
  let camera;
  let specimen;
  let spinPivot;
  let upright = false;
  let spinDegrees = 0;
  let pointer = null;
  let lastX = 0;
  let lastY = 0;

  function fail(message, cause) {
    display.state = 'error';
    display.error = message;
    status.textContent = message;
    status.hidden = false;
    reset.hidden = true;
    if (cause) console.error(cause);
  }

  function moveCamera() {
    const horizontal = Math.cos(view.pitch) * view.distance;
    camera.setPosition(
      TARGET[0] + Math.sin(view.yaw) * horizontal,
      TARGET[1] + Math.sin(view.pitch) * view.distance,
      TARGET[2] + Math.cos(view.yaw) * horizontal,
    );
    camera.lookAt(...TARGET);
  }

  function rotate(horizontal, vertical) {
    view.yaw += horizontal;
    view.pitch = Math.max(-1.42, Math.min(1.42, view.pitch + vertical));
    moveCamera();
  }

  function zoom(amount) {
    view.distance = Math.max(28, Math.min(260, view.distance * Math.exp(amount)));
    moveCamera();
  }

  function setControls() {
    canvas.addEventListener('pointerdown', (event) => {
      if (display.state !== 'ready' || event.button !== 0 || pointer !== null) return;
      pointer = event.pointerId;
      lastX = event.clientX;
      lastY = event.clientY;
      canvas.setPointerCapture(pointer);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (event.pointerId !== pointer) return;
      rotate((lastX - event.clientX) * .008, (event.clientY - lastY) * .008);
      lastX = event.clientX;
      lastY = event.clientY;
    });
    canvas.addEventListener('lostpointercapture', () => { pointer = null; });
    canvas.addEventListener('wheel', (event) => {
      if (display.state !== 'ready') return;
      event.preventDefault();
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 180 : 1);
      zoom(Math.max(-.35, Math.min(.35, pixels * .0018)));
    }, { passive: false });
    canvas.addEventListener('keydown', (event) => {
      if (display.state !== 'ready') return;
      switch (event.key) {
        case 'ArrowLeft': rotate(.085, 0); break;
        case 'ArrowRight': rotate(-.085, 0); break;
        case 'ArrowUp': rotate(0, .085); break;
        case 'ArrowDown': rotate(0, -.085); break;
        case '+': case '=': zoom(-.12); break;
        case '-': zoom(.12); break;
        case 'Home': resetView(); break;
        default: return;
      }
      event.preventDefault();
    });
    reset.addEventListener('click', resetView);
  }

  function resetView() {
    upright = display.rotationMode === 'spin';
    spinDegrees = 0;
    spinPivot.setLocalEulerAngles(0, 0, 0);
    specimen.setLocalEulerAngles(0, 0, upright ? UPRIGHT_ROLL : 180);
    Object.assign(view, upright ? UPRIGHT_VIEW : HOME);
    moveCamera();
  }

  function confirmRender() {
    const probe = document.createElement('canvas');
    probe.width = 24;
    probe.height = 38;
    const context = probe.getContext('2d', { willReadFrequently: true });
    const deadline = performance.now() + 15000;
    function check() {
      if (display.state !== 'loading') return;
      try {
        context.drawImage(canvas, 0, 0, probe.width, probe.height);
        const pixels = context.getImageData(0, 0, probe.width, probe.height).data;
        // A white clear or an uninitialized framebuffer is not a rendered model.
        const backgroundRendered = pixels[0] >= 250 && pixels[1] >= 250 && pixels[2] >= 250;
        const subjectRendered = pixels.some((value, index) => index % 4 !== 3 && value < 230);
        if (backgroundRendered && subjectRendered) {
          display.state = 'ready';
          status.hidden = true;
          reset.hidden = false;
          return;
        }
        if (performance.now() < deadline) setTimeout(check, 120);
        else fail('夜木蜂已下载，但画面还未渲染。请刷新后重试。');
      } catch (error) {
        fail('夜木蜂画面无法用于相框同步。', error);
      }
    }
    requestAnimationFrame(check);
  }

  async function start() {
    const pc = await import(ENGINE_URL).catch((error) => {
      fail('3D 渲染组件加载失败。请刷新后重试。', error);
      return null;
    });
    if (!pc) return;

    try {
      app = new pc.Application(canvas, { graphicsDeviceOptions: {
        alpha: false, antialias: false, preserveDrawingBuffer: true,
      } });
      app.graphicsDevice.maxPixelRatio = 1;
      app.setCanvasResolution(pc.RESOLUTION_FIXED, WIDTH, HEIGHT);
      camera = new pc.Entity('Camera');
      camera.addComponent('camera', {
        clearColor: new pc.Color(1, 1, 1, 1), nearClip: .1, farClip: 600, fov: 44,
      });
      app.root.addChild(camera);
      moveCamera();
      setControls();
      app.on('update', (seconds) => {
        if (display.state !== 'ready' || pointer !== null) return;
        if (display.rotationMode === 'orbit') {
          if (upright) resetView();
          rotate(-2 * Math.PI * seconds / ORBIT_SECONDS, 0);
        } else if (display.rotationMode === 'spin') {
          if (!upright) resetView();
          spinDegrees = (spinDegrees + 360 * seconds / SPIN_SECONDS) % 360;
          spinPivot.setLocalEulerAngles(0, spinDegrees, 0);
        }
      });
      app.start();
      canvas.addEventListener('webglcontextlost', () => {
        fail('3D 显示连接中断。请刷新后重试。');
      });
    } catch (error) {
      fail('无法打开 WebGL 3D 展示。', error);
      return;
    }

    const splat = new pc.Asset('夜木蜂', 'gsplat', { url: MODEL_URL, filename: 'night-bee.sog' });
    splat.once('error', (error) => fail('夜木蜂数据加载失败。请检查网络后刷新。', error));
    splat.once('load', () => {
      try {
        spinPivot = new pc.Entity('标本自转轴');
        spinPivot.setLocalPosition(...TARGET);
        specimen = new pc.Entity('夜木蜂');
        specimen.addComponent('gsplat', { asset: splat });
        specimen.setLocalPosition(-TARGET[0], -TARGET[1], -TARGET[2]);
        specimen.setLocalEulerAngles(0, 0, 180);
        spinPivot.addChild(specimen);
        app.root.addChild(spinPivot);
        confirmRender();
      } catch (error) {
        fail('夜木蜂已下载，但无法渲染。', error);
      }
    });
    app.assets.add(splat);
    app.assets.load(splat);
  }

  void start();
})();
