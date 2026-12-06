/* An original voxel schooner. Forward is +X; the origin is the waterline. */
(function () {
  'use strict';

  function createShip(THREE) {
    const group = new THREE.Group();
    group.name = 'The Marmalade — octopus captain’s schooner';
    const palette = {
      cream: '#fff0c8', ivory: '#fff9e6', coral: '#f47f72', rose: '#d85f66',
      mint: '#80c9bb', mintLight: '#bfe4cf', lavender: '#b5a2d9', lilac: '#d3bee5',
      plum: '#6d587e', navy: '#3f5265', teak: '#bd8c72', sand: '#e2bb8a',
      brass: '#d9a757', gold: '#f2cd77', rope: '#977965', ink: '#354954'
    };
    const materials = {};
    Object.keys(palette).forEach(key => {
      materials[key] = new THREE.MeshStandardMaterial({
        color: palette[key], roughness: key === 'brass' || key === 'gold' ? .36 : .73,
        metalness: key === 'brass' || key === 'gold' ? .45 : .02
      });
    });
    const cube = new THREE.BoxGeometry(1, 1, 1);
    const batches = new Map();
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const ropes = [];
    const sails = [];
    const flags = [];
    const lights = [];

    function block(color, x, y, z, sx = .08, sy = .08, sz = .08, rx = 0, ry = 0, rz = 0) {
      if (!batches.has(color)) batches.set(color, []);
      batches.get(color).push([x, y, z, sx, sy, sz, rx, ry, rz]);
    }

    function beam(color, a, b, width = .045, depth = width) {
      const direction = new THREE.Vector3().subVectors(b, a);
      const center = new THREE.Vector3().addVectors(a, b).multiplyScalar(.5);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, direction.length(), depth), materials[color]);
      mesh.position.copy(center);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    }

    function rope(a, b, sag = 0) {
      const points = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        points.push(new THREE.Vector3(
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag,
          a[2] + (b[2] - a[2]) * t
        ));
      }
      ropes.push(points);
    }

    function halfWidth(x) {
      if (x > .97) return Math.max(.035, .54 * Math.sqrt((1.75 - x) / .78));
      if (x < -1.32) return .54 - (-1.32 - x) * .39;
      return .54;
    }

    // Small staggered, individually coloured timbers give the hull real voxel relief.
    const step = .0875;
    for (let row = 0; row < 7; row++) {
      const y = -.438 + row * step;
      const fullness = [.37, .57, .73, .85, .94, 1, 1][row];
      for (let i = 0; i < 40; i++) {
        const x = -1.70625 + i * step;
        const z = halfWidth(x) * fullness;
        let color = row < 2 ? 'plum' : row < 4 ? 'coral' : row === 4 ? 'cream' : row === 5 ? 'coral' : 'ivory';
        if ((i + row * 3) % 13 === 0) color = row < 4 ? 'rose' : 'sand';
        block(color, x, y, -z + step * .35, step * .98, step * .96, step);
        block(color, x, y, z - step * .35, step * .98, step * .96, step);
      }
    }
    for (let i = 0; i < 36; i++) {
      block(i % 3 ? 'plum' : 'coral', -1.575 + i * step, -.453, 0, step, .054, .16);
    }
    for (let i = 0; i < 39; i++) {
      const x = -1.66 + i * step;
      const width = halfWidth(x) - .06;
      for (let j = -5; j <= 5; j++) {
        const z = j * step;
        if (Math.abs(z) <= width) {
          block((i + j * 3) % 9 === 0 ? 'cream' : (j % 2 ? 'sand' : 'teak'), x, .164, z, step * .98, .065, step * .96);
        }
      }
    }
    // Raised stern quarterdeck and the coral transom, with lavender inset windows.
    for (let i = 0; i < 8; i++) {
      for (let j = -4; j <= 4; j++) {
        block((i + j) % 3 ? 'cream' : 'sand', -1.61 + i * .0875, .277, j * .0875, .087, .075, .086);
      }
    }
    block('coral', -1.685, .155, 0, .09, .34, .74);
    for (const z of [-.23, 0, .23]) {
      block('brass', -1.737, .175, z, .025, .155, .17);
      block('lavender', -1.754, .175, z, .019, .105, .12);
      block('cream', -1.768, .175, z, .02, .018, .12);
      block('cream', -1.77, .175, z, .02, .105, .018);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const x = -1.15 + i * .43;
        const z = side * (halfWidth(x) + .012);
        block('brass', x, -.065, z, .135, .135, .028);
        block('navy', x, -.065, z + side * .019, .079, .079, .024);
        block('gold', x - .035, -.027, z + side * .034, .028, .022, .014);
      }
      for (let i = 0; i < 12; i++) {
        const x = -1.58 + i * .278;
        const z = side * (halfWidth(x) - .025);
        const y = x < -.94 ? .49 : .375;
        block(i % 3 ? 'cream' : 'mint', x, y, z, .045, .25, .047);
        block('gold', x, y + .137, z, .063, .034, .063);
        if (i < 11) {
          const nx = x + .278;
          const nz = side * (halfWidth(nx) - .025);
          rope([x, y + .075, z], [nx, nx < -.94 ? .565 : .45, nz], .026);
        }
      }
      // Short cream bulwarks retain the open deck silhouette.
      for (let i = 0; i < 33; i++) {
        const x = -1.47 + i * .09;
        block(i % 4 === 0 ? 'mint' : 'cream', x, .255, side * (halfWidth(x) - .03), .088, .073, .067);
      }
    }
    block('mint', -1.01, .22, 0, .12, .09, .65);
    block('mint', -.94, .29, 0, .12, .09, .65);

    // A gridded cargo hatch, planked bowsprit and two little deck guns.
    block('plum', -.10, .226, 0, .53, .09, .43);
    for (let i = 0; i < 6; i++) block('cream', -.315 + i * .085, .279, 0, .024, .025, .4);
    for (let i = 0; i < 5; i++) block('cream', -.1, .282, -.17 + i * .085, .49, .024, .024);
    beam('sand', new THREE.Vector3(1.30, .24, 0), new THREE.Vector3(2.06, .53, 0), .07);
    for (const side of [-1, 1]) {
      const z = side * .34;
      block('lavender', .59, .254, z, .25, .09, .18);
      block('navy', .59, .338, z + side * .07, .10, .10, .28);
      block('brass', .59, .338, z + side * .23, .125, .125, .045);
      block('ink', .59, .338, z + side * .255, .065, .065, .012);
      for (const x of [.515, .665]) block('plum', x, .248, z + side * .025, .07, .07, .23);
    }

    function crate(x, y, z, color) {
      block(color, x, y, z, .23, .23, .23);
      for (const offset of [-.087, .087]) {
        block('cream', x + offset, y, z + .12, .029, .23, .018);
        block('cream', x + offset, y, z - .12, .029, .23, .018);
        block('cream', x, y + .12, z + offset, .23, .018, .029);
      }
      block('coral', x, y, z + .132, .025, .27, .021, 0, 0, .73);
    }
    crate(-.67, .31, .28, 'mint');
    crate(-.55, .31, -.28, 'lavender');
    crate(-.69, .53, .27, 'sand');
    crate(1.07, .31, -.22, 'coral');
    for (let coil = 0; coil < 3; coil++) {
      const cx = coil === 0 ? .95 : coil === 1 ? -.64 : 1.39;
      const cz = coil === 0 ? .27 : coil === 1 ? -.15 : .05;
      for (let i = 0; i < 28; i++) {
        const angle = i / 28 * Math.PI * 4;
        const radius = .035 + i / 28 * .072;
        block('rope', cx + Math.cos(angle) * radius, .222 + i * .0004, cz + Math.sin(angle) * radius, .037, .025, .037);
      }
    }

    // Masts and yards are segmented timbers, with brass joining bands.
    const masts = [{ x: .39, top: 3.25 }, { x: -.81, top: 2.79 }];
    for (const mast of masts) {
      for (let y = .22; y < mast.top; y += .09) {
        const size = y < 1.5 ? .086 : .069;
        block(Math.round(y * 11) % 7 === 0 ? 'brass' : 'cream', mast.x, Math.min(y, mast.top - .04), 0, size, .087, size);
      }
      block('brass', mast.x, mast.top - .03, 0, .10, .06, .10);
      for (const side of [-1, 1]) {
        rope([mast.x, mast.top - .14, 0], [mast.x - .18, .37, side * .47]);
        rope([mast.x, mast.top - .65, 0], [mast.x + .25, .36, side * .47]);
        for (let i = 1; i < 10; i++) {
          const t = i / 11;
          rope([mast.x - .18 * t, mast.top - .14 - (mast.top - .51) * t, side * .47 * t],
               [mast.x + .25 * t, mast.top - .65 - (mast.top - 1.01) * t, side * .47 * t]);
        }
      }
    }
    rope([-.81, 2.65, 0], [-1.65, .55, 0]);
    rope([.39, 3.14, 0], [2.06, .53, 0]);
    rope([-.81, 2.7, 0], [.39, 3.15, 0], .06);

    function flushBlocks(target, pending) {
      pending.forEach((entries, color) => {
        const mesh = new THREE.InstancedMesh(cube, materials[color], entries.length);
        mesh.name = 'Voxels · ' + color;
        entries.forEach((entry, i) => {
          position.set(entry[0], entry[1], entry[2]);
          scale.set(entry[3], entry[4], entry[5]);
          euler.set(entry[6], entry[7], entry[8]);
          rotation.setFromEuler(euler);
          matrix.compose(position, rotation, scale);
          mesh.setMatrixAt(i, matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        target.add(mesh);
      });
    }

    function sail(x, top, width, height, emblem, phase) {
      const pivot = new THREE.Group();
      pivot.position.set(x, top, 0);
      pivot.name = emblem ? 'Sun compass mainsail' : 'Curved cream voxel canvas';
      const entries = new Map();
      const columns = Math.round(width / .08);
      const rows = Math.round(height / .08);
      for (let row = 0; row <= rows; row++) {
        const v = row / rows;
        for (let column = 0; column <= columns; column++) {
          const u = column / columns * 2 - 1;
          const half = width / 2 * (1 - .12 * Math.sin(v * Math.PI));
          const z = u * half;
          const y = -v * height + .08 * u * u * v;
          const belly = Math.sin(v * Math.PI) * (.21 + .025 * Math.sin(u * 3)) * (1 - u * u * .63);
          let color = (row + column * 2) % 15 === 0 ? 'cream' : 'ivory';
          if (column === 0 || column === columns || row === rows) color = row % 3 ? 'mintLight' : 'mint';
          if (row === 0) color = 'sand';
          if (emblem) {
            const eu = u * 1.65;
            const ev = (v - .48) * 2;
            const distance = Math.sqrt(eu * eu + ev * ev);
            const star = (Math.abs(eu) < .065 && Math.abs(ev) < .40) ||
                         (Math.abs(ev) < .065 && Math.abs(eu) < .40) ||
                         (Math.abs(Math.abs(eu) - Math.abs(ev)) < .045 && distance < .32);
            if ((distance > .28 && distance < .39) || star) color = 'mint';
            if (distance < .12) color = 'coral';
          }
          if (!entries.has(color)) entries.set(color, []);
          entries.get(color).push([belly + .042, y, z, .048, height / rows * .97, width / columns * .97, 0, 0, 0]);
        }
      }
      flushBlocks(pivot, entries);
      group.add(pivot);
      sails.push({ pivot, phase });
      beam('cream', new THREE.Vector3(x, top + .045, -width * .57), new THREE.Vector3(x, top + .045, width * .57), .055);
      for (const side of [-1, 1]) rope([x, top, side * width * .5], [x - .18, .40, side * .46], .025);
    }
    sail(.39, 3.00, 1.47, .85, false, .4);
    sail(.39, 2.025, 1.81, 1.04, true, 1.2);
    sail(-.81, 2.45, 1.40, 1.03, false, 2.2);

    function pennant(x, y, color, phase) {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      for (let i = 0; i < 6; i++) {
        const height = .15 * (1 - i / 6);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(.066, height, .025), materials[i % 2 ? color : 'cream']);
        mesh.position.set(-.05 - i * .064, -.03, Math.sin(i * .8) * .025);
        pivot.add(mesh);
      }
      group.add(pivot);
      flags.push({ pivot, phase });
    }
    pennant(.39, 3.17, 'coral', 0);
    pennant(-.81, 2.70, 'mint', 1.3);

    // The tiny captain is a lilac octopus with eight voxel-curled tentacles.
    const captain = { x: -1.23, y: .53, z: -.05 };
    for (let ix = -2; ix <= 2; ix++) {
      for (let iy = -2; iy <= 2; iy++) {
        for (let iz = -2; iz <= 2; iz++) {
          if (ix * ix + iy * iy + iz * iz <= 5.5) {
            block(iy > 0 ? 'lilac' : 'lavender', captain.x + ix * .061, captain.y + .08 + iy * .062,
                  captain.z + iz * .061, .065, .065, .065);
          }
        }
      }
    }
    for (let arm = 0; arm < 8; arm++) {
      const angle = arm / 8 * Math.PI * 2;
      for (let i = 0; i < 9; i++) {
        const t = i / 8;
        const curl = angle + t * 1.5;
        const radius = .10 + .16 * Math.sin(t * Math.PI * .7);
        block(i > 5 ? 'lilac' : 'lavender', captain.x + Math.cos(curl) * radius,
              captain.y - .02 - Math.sin(t * Math.PI) * .13 + t * .02,
              captain.z + Math.sin(curl) * radius, .060 - t * .022, .049, .060 - t * .022);
      }
    }
    for (const z of [-.071, .056]) {
      block('ivory', captain.x + .15, captain.y + .105, captain.z + z, .022, .067, .057);
      block('ink', captain.x + .164, captain.y + .105, captain.z + z, .013, .034, .031);
    }
    block('mint', captain.x, captain.y + .242, captain.z, .36, .045, .29);
    block('navy', captain.x - .03, captain.y + .285, captain.z, .23, .07, .20);
    block('gold', captain.x + .093, captain.y + .28, captain.z, .022, .06, .063);
    // A brass telescope rests in one raised arm; a coral lens rim gives it a focal glint.
    beam('brass', new THREE.Vector3(-1.08, .67, .065), new THREE.Vector3(-.70, .79, .08), .071);
    beam('gold', new THREE.Vector3(-.84, .745, .075), new THREE.Vector3(-.67, .80, .08), .096);
    block('mint', -.661, .805, .08, .025, .082, .081, 0, 0, -.30);
    block('ivory', -.642, .81, .08, .012, .038, .049, 0, 0, -.30);
    rope([-1.11, .58, .06], [-.91, .72, .075]);

    // A small eight-spoked helm behind the captain.
    block('teak', -1.49, .44, .22, .065, .26, .065);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2;
      block(i % 2 ? 'brass' : 'gold', -1.48, .61 + Math.sin(a) * .13, .22 + Math.cos(a) * .13, .038, .045, .045);
    }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      block('sand', -1.48, .61 + Math.sin(a) * .066, .22 + Math.cos(a) * .066, .034, .15, .028, a, 0, 0);
    }

    const lanternMaterial = new THREE.MeshStandardMaterial({ color: '#ffd38a', emissive: '#ffad45', emissiveIntensity: .45, roughness: .35 });
    for (const side of [-1, 1]) {
      const x = -1.52, z = side * .40;
      block('plum', x, .64, z, .046, .30, .046);
      block('mint', x, .80, z, .17, .054, .17);
      block('brass', x, .647, z, .14, .035, .14);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(.10, .12, .10), lanternMaterial);
      glass.position.set(x, .723, z);
      group.add(glass);
      for (const dx of [-.06, .06]) for (const dz of [-.06, .06]) block('brass', x + dx, .721, z + dz, .018, .13, .018);
      const light = new THREE.PointLight('#ffb55e', .025, 1.7, 2);
      light.position.set(x, .75, z);
      group.add(light);
      lights.push(light);
    }

    flushBlocks(group, batches);
    const ropePositions = [];
    ropes.forEach(points => {
      for (let i = 0; i < points.length - 1; i++) {
        ropePositions.push(points[i].x, points[i].y, points[i].z, points[i + 1].x, points[i + 1].y, points[i + 1].z);
      }
    });
    const ropeGeometry = new THREE.BufferGeometry();
    ropeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(ropePositions, 3));
    const rigging = new THREE.LineSegments(ropeGeometry, new THREE.LineBasicMaterial({ color: '#75696b', transparent: true, opacity: .72 }));
    rigging.name = 'Fine standing rigging and ratlines';
    group.add(rigging);

    function update(t, wind, night) {
      const strength = Number.isFinite(wind) ? Math.min(1, Math.max(0, wind)) : .45;
      const darkness = Number.isFinite(night) ? Math.min(1, Math.max(0, night)) : 0;
      sails.forEach(sail => {
        sail.pivot.rotation.y = Math.sin(t * 1.35 + sail.phase) * (.016 + strength * .025);
        sail.pivot.scale.x = .88 + strength * .3 + Math.sin(t * 1.65 + sail.phase) * .045;
      });
      flags.forEach(flag => {
        flag.pivot.rotation.y = Math.sin(t * (3.2 + strength) + flag.phase) * .25;
        flag.pivot.rotation.x = Math.sin(t * 2.7 + flag.phase) * .10;
      });
      lanternMaterial.emissiveIntensity = .30 + darkness * 2.6;
      lights.forEach((light, i) => {
        light.intensity = (.012 + darkness * .20) * (1 + .06 * Math.sin(t * 5.7 + i));
      });
    }

    update(0, .45, 0);
    return { group, update, hullBottom: -.48, mastTop: 3.25 };
  }

  if (typeof window !== 'undefined') window.createShip = createShip;
  else globalThis.createShip = createShip;
})();
