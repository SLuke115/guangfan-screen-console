(() => {
  'use strict';

  // MIT-licensed PlayCanvas engine. Specimens are fetched from their publisher.
  const ENGINE_URL = 'https://cdn.jsdelivr.net/npm/playcanvas@2.15.0/build/playcanvas.min.mjs';
  const english = new URLSearchParams(location.search).get('lang') === 'en';
  const copy = (zh, en) => english ? en : zh;
  const SPECIMENS = [
    {
      id: '82', name: copy('夜木蜂', 'Night-flying Carpenter Bee'), model: 'https://storageqiniu1.narrowgate.space/app%2Fbase%2F035_a190b46b557e4ffbabcd3739842b776f.sog',
      center: [0, .2, -1.5], upright: [0, 0, 268.35], orbitDistance: 126, spinDistance: 106,
    },
    {
      id: '125', name: copy('大紫蛱蝶', 'Great Purple Emperor'), model: 'https://storageqiniu1.narrowgate.space/app%2Fbase%2F106_250a66cdf2694dceb2f1809e2b4b06d6.sog',
      center: [-.181, -.477, 1.329], upright: [-92.04, .04, -93.62], orbit: [-92.04, .04, -93.62],
      home: { yaw: .2, pitch: .1 }, orbitDistance: 120, spinDistance: 110,
    },
    {
      id: '3', name: copy('中华扁锹甲', 'Chinese Flat Stag Beetle'), model: 'https://storageqiniu1.narrowgate.space/app%2Fbase%2F002%20%E4%B8%AD%E5%8D%8E%E6%89%81%E9%94%B9%E7%94%B2%20%E6%A8%A1%E5%9E%8B_c25f9ffb78984a688ba5abeda6a6b6a8.sog',
      center: [-1.336, -2.749, .102], upright: [-88.12, 6.09, -89.01], orbitDistance: 76, spinDistance: 84,
    },
  ];
  const WIDTH = 800;
  const HEIGHT = 1280;
  const ORBIT_SECONDS = 30;
  const SPIN_SECONDS = 16;
  const HOME = { yaw: 0.48, pitch: 0.56 };
  const canvas = document.getElementById('scene');
  const status = document.getElementById('status');
  const reset = document.getElementById('reset');
  let profile = SPECIMENS[0];
  const display = window.ThreeGS = {
    canvas, state: 'loading', error: null, rotationMode: 'off', specimenId: profile.id,
    catalog: SPECIMENS.map(({ id, name }) => ({
      id, name, source: `https://www.narrowgate.space/index.html#/insect?id=${id}&lang=${english ? 'en-US' : 'zh-CN'}`,
    })),
  };
  if (english) {
    document.documentElement.lang = 'en';
    document.querySelector('.viewer').setAttribute('aria-label', 'Interactive 3D insect specimen');
    reset.textContent = 'Reset view';
    status.textContent = `Loading ${profile.name}…`;
    labelSpecimen(profile.name);
  }
  const view = { ...HOME, distance: profile.orbitDistance };
  let app;
  let camera;
  let specimenAsset;
  let specimenPose;
  let spinPivot;
  let upright = false;
  let spinDegrees = 0;
  let pointer = null;
  let lastX = 0;
  let lastY = 0;

  function labelSpecimen(name) {
    document.title = `${name} · 3DGS`;
    canvas.setAttribute('aria-label', copy(
      `${name}。拖动旋转，滚轮缩放。键盘方向键也可旋转。`,
      `${name}. Drag to orbit, scroll to zoom, or use the arrow keys to rotate.`,
    ));
  }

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
      Math.sin(view.yaw) * horizontal,
      Math.sin(view.pitch) * view.distance,
      Math.cos(view.yaw) * horizontal,
    );
    camera.lookAt(0, 0, 0);
  }

  function rotate(horizontal, vertical) {
    view.yaw += horizontal;
    view.pitch = Math.max(-1.42, Math.min(1.42, view.pitch + vertical));
    moveCamera();
  }

  function zoom(amount) {
    const size = profile.orbitDistance;
    view.distance = Math.max(size * 28 / 126, Math.min(size * 260 / 126, view.distance * Math.exp(amount)));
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
    specimenPose.setLocalEulerAngles(...(upright ? profile.upright : profile.orbit || [0, 0, 180]));
    Object.assign(view, upright ? { yaw: 0, pitch: 0, distance: profile.spinDistance }
      : { ...HOME, ...profile.home, distance: profile.orbitDistance });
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
        else fail(copy('标本已下载，但画面还未渲染。请切换标本或刷新后重试。', 'The specimen downloaded, but it could not be rendered. Switch specimens or refresh the page.'));
      } catch (error) {
        fail(copy('标本画面无法用于相框同步。', 'This specimen could not be sent to the frame.'), error);
      }
    }
    requestAnimationFrame(check);
  }

  function loadSpecimen(pc, next) {
    display.state = 'loading';
    display.error = null;
    display.specimenId = next.id;
    status.textContent = copy(`正在加载${next.name}…`, `Loading ${next.name}…`);
    status.hidden = false;
    reset.hidden = true;
    const asset = new pc.Asset(next.name, 'gsplat', { url: next.model, filename: `${next.id}.sog` });
    let settled = false;
    const timeout = setTimeout(() => loadFailed(new Error('Specimen load timed out.')), 75000);

    function loadFailed(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      asset.unload();
      app.assets.remove(asset);
      const message = copy(`${next.name}加载失败，请检查网络后重试。`, `Could not load ${next.name}. Check your connection and try again.`);
      if (!specimenAsset) {
        fail(message, error);
        return;
      }
      display.state = 'ready';
      display.specimenId = profile.id;
      display.error = message;
      status.hidden = true;
      reset.hidden = false;
      console.error(error);
    }

    asset.once('error', loadFailed);
    asset.once('load', () => {
      if (settled) {
        asset.unload();
        return;
      }
      const pivot = new pc.Entity('标本自转轴');
      const pose = new pc.Entity('标本朝向');
      try {
        const model = new pc.Entity(next.name);
        model.addComponent('gsplat', { asset });
        model.setLocalPosition(...next.center.map(value => -value));
        pose.addChild(model);
        pivot.addChild(pose);
        app.root.addChild(pivot);
      } catch (error) {
        pivot.destroy();
        loadFailed(error);
        return;
      }
      settled = true;
      clearTimeout(timeout);
      if (specimenAsset) {
        spinPivot.destroy();
        specimenAsset.unload();
        app.assets.remove(specimenAsset);
      }
      spinPivot = pivot;
      specimenPose = pose;
      specimenAsset = asset;
      profile = next;
      labelSpecimen(next.name);
      resetView();
      confirmRender();
    });
    app.assets.add(asset);
    app.assets.load(asset);
  }

  async function start() {
    const pc = await import(ENGINE_URL).catch((error) => {
      fail(copy('3D 渲染组件加载失败。请刷新后重试。', 'Could not load the 3D renderer. Refresh the page and try again.'), error);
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
        fail(copy('3D 显示连接中断。请刷新后重试。', 'The 3D display stopped. Refresh the page and try again.'));
      });
    } catch (error) {
      fail(copy('无法打开 WebGL 3D 展示。', 'Could not start the WebGL 3D viewer.'), error);
      return;
    }

    display.selectSpecimen = (id) => {
      if (display.state === 'loading' || (display.state === 'ready' && display.specimenId === id)) return;
      const next = SPECIMENS.find(specimen => specimen.id === id);
      if (next) loadSpecimen(pc, next);
    };
    loadSpecimen(pc, profile);
  }

  void start();
})();
