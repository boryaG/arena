/*
 * 3D arena (Three.js r149, js/vendor/three.min.js).
 * The game logic never touches Three.js directly; ui.js calls Arena3D.
 *
 * World units: arena radius ~9.4, monsters ~1.6 tall, pedestals at radius 6.3.
 * The arena sits on a cliff top; the valley floor is 30 units below.
 */
const Arena3D = (() => {
  const T = THREE;
  T.ColorManagement.legacyMode = false;   // treat hex colours as sRGB, so they come out as vivid as picked
  const SEAT_R = 6.3, ARENA_R = 9.4, PED_TOP = 0.5;
  let renderer, scene, camera, clock, labelsBox;
  let mode = 'lobby', orbit = 0, shakeT = 0;
  let players = [];
  let pile, pileScale = 1, pileTarget = 1;
  const flyers = [];           // coins in flight
  const tmpV = new T.Vector3();

  // ---------- procedural textures ----------
  function canvasTex(size, draw, repeat) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); }
    return t;
  }
  function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  function speckle(g, n, r, colors, alpha) {
    const R = rng(11);
    for (let i = 0; i < n; i++) {
      g.globalAlpha = alpha * R();
      g.fillStyle = colors[Math.floor(R() * colors.length)];
      g.beginPath(); g.arc(R() * r, R() * r, 0.5 + R() * 2.2, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }

  const tex = {};
  function makeTextures() {
    // arena top: concentric slabs with radial joints
    tex.arenaTop = canvasTex(2048, (g, s) => {
      const c = s / 2;
      g.fillStyle = '#e6dfcf'; g.fillRect(0, 0, s, s);
      speckle(g, 26000, s, ['#cfc4ad', '#f7f2e6', '#bfb39a', '#d9cdb4'], 0.5);
      const rings = [0.25, 0.29, 0.62, 0.66, 0.97];
      g.strokeStyle = 'rgba(120,100,70,.45)'; g.lineWidth = 3;
      rings.forEach((r) => { g.beginPath(); g.arc(c, c, r * c, 0, 7); g.stroke(); });
      // darker band between the pedestal ring and the edge
      g.globalAlpha = .18; g.fillStyle = '#8f7f60';
      g.beginPath(); g.arc(c, c, 0.97 * c, 0, 7); g.arc(c, c, 0.66 * c, 0, 7, true); g.fill(); g.globalAlpha = 1;
      [[0.29, 0.62, 12, 0], [0.66, 0.97, 20, 0.3]].forEach(([a, b, n, off]) => {
        for (let i = 0; i < n; i++) {
          const t = (i / n + off / n) * Math.PI * 2;
          g.beginPath(); g.moveTo(c + Math.cos(t) * a * c, c + Math.sin(t) * a * c);
          g.lineTo(c + Math.cos(t) * b * c, c + Math.sin(t) * b * c); g.stroke();
        }
      });
    });
    // fur strands: each pixel's brightness is how tall that strand is
    tex.fur = canvasTex(512, (g, s) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
      const R = rng(77);
      for (let i = 0; i < 9000; i++) {
        const v = Math.floor(70 + R() * 185);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.beginPath(); g.arc(R() * s, R() * s, 1.6 + R() * 2.6, 0, 7); g.fill();
      }
    }, 1);
    tex.fur.encoding = T.LinearEncoding;
    tex.fur.repeat.set(3, 3);
    tex.stoneSide = canvasTex(512, (g, s) => {
      g.fillStyle = '#c9bea5'; g.fillRect(0, 0, s, s);
      speckle(g, 9000, s, ['#a89b80', '#ddd3bd', '#8e826a'], 0.6);
      g.strokeStyle = 'rgba(90,75,55,.5)'; g.lineWidth = 3;
      for (let y = 0; y <= s; y += s / 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); }
      for (let row = 0; row < 4; row++) for (let x = (row % 2) * s / 8; x < s; x += s / 4) {
        g.beginPath(); g.moveTo(x, row * s / 4); g.lineTo(x, (row + 1) * s / 4); g.stroke();
      }
    }, 1);
    tex.stoneSide.repeat.set(8, 1);
    tex.pedTop = canvasTex(512, (g, s) => {
      const c = s / 2;
      g.fillStyle = '#f0eadc'; g.fillRect(0, 0, s, s);
      speckle(g, 6000, s, ['#d9cfb8', '#fffaf0', '#c8bb9e'], 0.5);
      g.strokeStyle = 'rgba(150,125,80,.55)'; g.lineWidth = 6;
      [0.42, 0.5].forEach((r) => { g.beginPath(); g.arc(c, c, r * c, 0, 7); g.stroke(); });
      g.fillStyle = 'rgba(214,176,102,.35)'; g.beginPath(); g.arc(c, c, 0.2 * c, 0, 7); g.fill();
    });
    tex.grass = canvasTex(512, (g, s) => {
      g.fillStyle = '#5f8f3a'; g.fillRect(0, 0, s, s);
      speckle(g, 14000, s, ['#4b7a2c', '#78a64a', '#3d6a25', '#8cb85a'], 0.7);
      const R = rng(5);
      g.lineWidth = 1.4;
      for (let i = 0; i < 2600; i++) {
        const x = R() * s, y = R() * s, h = 4 + R() * 7;
        g.strokeStyle = R() < .5 ? 'rgba(48,85,30,.8)' : 'rgba(150,195,95,.7)';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + R() * 3 - 1.5, y - h); g.stroke();
      }
    }, 1);
    tex.cliff = canvasTex(512, (g, s) => {
      g.fillStyle = '#8a7a63'; g.fillRect(0, 0, s, s);
      speckle(g, 12000, s, ['#6d5f4b', '#a8977b', '#5a4e3e', '#b6a688'], 0.7);
      g.strokeStyle = 'rgba(60,50,38,.5)'; g.lineWidth = 2;
      const R = rng(9);
      for (let i = 0; i < 60; i++) { const x = R() * s; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + R() * 40 - 20, s); g.stroke(); }
    }, 1);
    tex.cliff.repeat.set(6, 3);
    const cardFace = (bg1, bg2, sym, col) => canvasTex(256, (g, s) => {
      const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, bg1); gr.addColorStop(1, bg2);
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(255,225,160,.8)'; g.lineWidth = 10; g.strokeRect(14, 14, s - 28, s - 28);
      g.fillStyle = col; g.font = 'bold 150px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(sym, s / 2, s / 2 + 8);
    });
    tex.cardRed = cardFace('#f04a4a', '#9e1717', '♥', '#fff');
    tex.cardBlack = cardFace('#4b4e58', '#121317', '♠', '#fff');
    tex.cardNone = cardFace('#a3a5a2', '#6f726f', '?', '#fff');
    tex.cardBack = canvasTex(256, (g, s) => {
      g.fillStyle = '#9a9c98'; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 6;
      for (let i = -s; i < s * 2; i += 26) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s, s); g.stroke(); }
      g.strokeStyle = '#e7e7e2'; g.lineWidth = 14; g.strokeRect(8, 8, s - 16, s - 16);
    });
  }

  // ---------- environment for shiny metal ----------
  function makeEnvironment() {
    const env = new T.Scene();
    const geo = new T.SphereGeometry(50, 32, 16);
    const cols = [];
    const top = new T.Color('#eaf5ff').multiplyScalar(.9), mid = new T.Color('#bcd9f0').multiplyScalar(.75), low = new T.Color('#4f7a33').multiplyScalar(.6);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 50;
      const c = y > 0 ? mid.clone().lerp(top, y) : mid.clone().lerp(low, Math.min(1, -y * 3));
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    env.add(new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
    const sun = new T.Mesh(new T.SphereGeometry(6, 16, 8), new T.MeshBasicMaterial({ color: new T.Color(9, 8.4, 7) }));
    sun.position.set(25, 30, 15); env.add(sun);
    const pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.03).texture;
  }

  // ---------- static world ----------
  const std = (o) => new T.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0 }, o));
  const shadow = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; return m; };

  // Roughen a shape. Vertices that share a corner move together, so no cracks open up.
  function jitter(geo, amt, seed) {
    const R = rng(seed), p = geo.attributes.position, moved = new Map();
    for (let i = 0; i < p.count; i++) {
      const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      if (!moved.has(key)) moved.set(key, [(R() - .5) * amt, (R() - .5) * amt * .6, (R() - .5) * amt]);
      const d = moved.get(key);
      p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function rock(size, seed, color = '#77786f') {
    const g = jitter(new T.DodecahedronGeometry(size, 1), size * .35, seed);
    g.scale(1, .6, 1);
    return shadow(new T.Mesh(g, std({ color, flatShading: true, roughness: .95 })));
  }

  function tree(h) {
    const g = new T.Group();
    const trunk = shadow(new T.Mesh(new T.CylinderGeometry(.18 * h, .25 * h, h * .5, 7), std({ color: '#6b4a2e' })));
    trunk.position.y = h * .25; g.add(trunk);
    const leaf = std({ color: '#3f6f2a', flatShading: true });
    [[1.1, .55], [.85, .95], [.55, 1.3]].forEach(([r, y]) => {
      const c = shadow(new T.Mesh(jitter(new T.ConeGeometry(r * h * .6, h * .7, 8), .08 * h, h * 100 | 0), leaf));
      c.position.y = y * h; g.add(c);
    });
    return g;
  }

  function buildWorld() {
    scene.background = new T.Color('#a9cbe3');
    scene.fog = new T.Fog('#a9cbe3', 55, 140);

    // valley floor far below
    const ground = new T.Mesh(new T.PlaneGeometry(400, 400), std({ map: tex.grass }));
    tex.grass.repeat.set(1, 1);
    const groundTex = tex.grass.clone(); groundTex.needsUpdate = true; groundTex.repeat.set(60, 60);
    ground.material.map = groundTex;
    ground.rotation.x = -Math.PI / 2; ground.position.y = -30; ground.receiveShadow = true;
    scene.add(ground);
    const R = rng(21);
    for (let i = 0; i < 70; i++) {
      const a = R() * Math.PI * 2, d = 16 + R() * 70;
      const t = tree(2.5 + R() * 3);
      t.position.set(Math.cos(a) * d, -30, Math.sin(a) * d);
      scene.add(t);
    }
    for (let i = 0; i < 40; i++) {
      const a = R() * Math.PI * 2, d = 14 + R() * 60;
      const r = rock(1 + R() * 2.5, i + 1);
      r.position.set(Math.cos(a) * d, -29.6, Math.sin(a) * d); r.rotation.y = R() * 6;
      scene.add(r);
    }

    // the cliff the arena stands on
    const cliffGeo = jitter(new T.CylinderGeometry(11.2, 7.5, 30, 40, 10, true), .9, 3);
    const cliff = shadow(new T.Mesh(cliffGeo, std({ map: tex.cliff, flatShading: true, roughness: 1 })));
    cliff.position.y = -15.4; scene.add(cliff);
    const lip = shadow(new T.Mesh(new T.CylinderGeometry(11, 11.2, .8, 48), std({ map: tex.grass })));
    lip.position.y = -.75; scene.add(lip);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + R() * .2;
      const r = rock(.35 + R() * .5, 50 + i, '#86877d');
      r.position.set(Math.cos(a) * (10.2 + R() * .6), -.3, Math.sin(a) * (10.2 + R() * .6));
      scene.add(r);
    }

    // arena platform: steps + slab top
    const step2 = shadow(new T.Mesh(new T.CylinderGeometry(10.3, 10.5, .45, 72), [std({ map: tex.stoneSide }), std({ color: '#cdc2a9' }), std({ color: '#cdc2a9' })]));
    step2.position.y = -.5; scene.add(step2);
    const step1 = shadow(new T.Mesh(new T.CylinderGeometry(9.85, 9.95, .4, 72), [std({ map: tex.stoneSide }), std({ color: '#d8ceb7' }), std({ color: '#d8ceb7' })]));
    step1.position.y = -.25; scene.add(step1);
    const top = shadow(new T.Mesh(new T.CylinderGeometry(ARENA_R, ARENA_R, .3, 96), [std({ map: tex.stoneSide }), std({ map: tex.arenaTop, roughness: .8 }), std({ color: '#cfc4ab' })]));
    top.position.y = -.15; scene.add(top);

    // central basin with coins
    const basinMat = std({ color: '#d7aea4', roughness: .7 });
    const basin = shadow(new T.Mesh(new T.CylinderGeometry(2.7, 2.9, .45, 64), basinMat));
    basin.position.y = .2; scene.add(basin);
    const rim = shadow(new T.Mesh(new T.TorusGeometry(2.55, .2, 16, 72), std({ color: '#e4c4b8', roughness: .6 })));
    rim.rotation.x = Math.PI / 2; rim.position.y = .44; scene.add(rim);
    const inner = new T.Mesh(new T.CircleGeometry(2.4, 64), std({ color: '#a9766d', roughness: .9 }));
    inner.rotation.x = -Math.PI / 2; inner.position.y = .43; inner.receiveShadow = true; scene.add(inner);
    buildPile();

    // light
    scene.add(new T.HemisphereLight('#dfefff', '#5d7a3c', .3));
    const sun = new T.DirectionalLight('#fff1d6', 1.25);
    sun.position.set(9, 18, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = .02;
    scene.add(sun);
  }

  function buildPile() {
    const coinGeo = new T.CylinderGeometry(.24, .24, .07, 24);
    const coinMat = new T.MeshStandardMaterial({ color: '#ffb81c', metalness: 1, roughness: .22, envMapIntensity: 1.6, emissive: '#3a2200' });
    const R = rng(4), list = [];
    for (let i = 0; i < 70; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 1.9;
      const h = Math.max(1, Math.round((1 - d / 1.9) * 12 + R() * 3));
      for (let k = 0; k < h; k++) list.push([Math.cos(a) * d + (R() - .5) * .04, .48 + k * .075, Math.sin(a) * d + (R() - .5) * .04, (R() - .5) * .25]);
    }
    for (let i = 0; i < 60; i++) {   // loose coins on top, tilted
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 1.2;
      list.push([Math.cos(a) * d, .48 + (1 - d / 1.2) * .95 + R() * .1, Math.sin(a) * d, (R() - .5) * 1.4]);
    }
    pile = new T.InstancedMesh(coinGeo, coinMat, list.length);
    const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
    list.forEach(([x, y, z, tilt], i) => {
      e.set(tilt, R() * 6, tilt * .5); q.setFromEuler(e);
      m.compose(new T.Vector3(x, y, z), q, new T.Vector3(1, 1, 1));
      pile.setMatrixAt(i, m);
    });
    pile.castShadow = pile.receiveShadow = true;
    scene.add(pile);
  }

  // ---------- seats, monsters, cards ----------
  const seatObjs = [];
  function seatPos(i, n) {
    const a = Math.PI / 2 + (i * 2 * Math.PI) / n;   // seat 0 faces the camera
    return { a, x: Math.cos(a) * SEAT_R, z: Math.sin(a) * SEAT_R };
  }

  function buildSeat(x, z) {
    const g = new T.Group();
    const base = shadow(new T.Mesh(new T.CylinderGeometry(1.32, 1.4, .16, 48), std({ color: '#cbbfa5' })));
    base.position.y = .08; g.add(base);
    const body = shadow(new T.Mesh(new T.CylinderGeometry(1.1, 1.18, .42, 48), [std({ map: tex.stoneSide }), std({ map: tex.pedTop, roughness: .75 }), std({ color: '#ccc' })]));
    body.position.y = .3; g.add(body);
    const rim = shadow(new T.Mesh(new T.TorusGeometry(1.1, .08, 12, 64), std({ color: '#d9ae55', metalness: .8, roughness: .35 })));
    rim.rotation.x = Math.PI / 2; rim.position.y = .51; g.add(rim);
    g.position.set(x, 0, z);
    scene.add(g);
    return g;
  }

  // Shell fur: copies of a shape, each a bit bigger, showing only the taller strands.
  let FUR_LAYERS = 14;
  function addFur(parent, geo, scale, pos, color, len, tip) {
    for (let i = 1; i <= FUR_LAYERS; i++) {
      const k = i / FUR_LAYERS;
      const mat = new T.MeshStandardMaterial({
        color: color.clone().lerp(tip, k * .22), roughness: 1,
        alphaMap: tex.fur, alphaTest: .22 + k * .68, side: T.FrontSide
      });
      const m = new T.Mesh(geo, mat);
      m.scale.copy(scale).multiplyScalar(1 + len * k);
      m.position.copy(pos); m.position.y -= k * len * .25;   // tips droop a little
      m.castShadow = i === 1;
      parent.add(m);
    }
  }

  function monster(color, isHuman) {
    const c = new T.Color(color);
    const dark = c.clone().multiplyScalar(.62), light = c.clone().lerp(new T.Color('#fff'), .45);
    const skin = new T.MeshStandardMaterial({ color: c, roughness: .9 });
    const skinDk = new T.MeshStandardMaterial({ color: dark, roughness: .6 });
    const root = new T.Group();      // placed on the seat, faces the centre
    const rig = new T.Group();       // animated (bob, tilt, jump)
    root.add(rig);

    const bodyGeo = new T.SphereGeometry(.62, 40, 28);
    const body = shadow(new T.Mesh(bodyGeo, skin));
    body.scale.set(1, 1.12, .95); body.position.y = .8; rig.add(body);
    addFur(rig, bodyGeo, body.scale, body.position, c, .26, light);
    const bellyGeo = new T.SphereGeometry(.45, 32, 20);
    const belly = new T.Mesh(bellyGeo, new T.MeshStandardMaterial({ color: light, roughness: 1 }));
    belly.scale.set(1, 1.1, .55); belly.position.set(0, .64, .42); rig.add(belly);
    addFur(rig, bellyGeo, belly.scale, belly.position, light, .14, new T.Color('#fff'));
    // fluffy tuft on top of the head
    for (let i = 0; i < 5; i++) {
      const tuft = new T.Mesh(new T.SphereGeometry(.09, 12, 8), new T.MeshStandardMaterial({ color: light, roughness: 1 }));
      tuft.scale.set(1, 1.8, 1); tuft.position.set((i - 2) * .06, 1.55 + Math.abs(i - 2) * -.03, .05);
      tuft.rotation.z = (i - 2) * .35; rig.add(tuft);
    }
    [-1, 1].forEach((s) => {
      const horn = shadow(new T.Mesh(new T.ConeGeometry(.13, .4, 20), skinDk));
      horn.position.set(s * .3, 1.42, -.02); horn.rotation.z = -s * .38; rig.add(horn);
    });
    const eyes = [], pupils = [];
    [-1, 1].forEach((s) => {
      const eye = new T.Mesh(new T.SphereGeometry(.17, 24, 16), new T.MeshStandardMaterial({ color: '#fff', roughness: .15 }));
      eye.position.set(s * .2, 1.08, .58); rig.add(eye); eyes.push(eye);
      const pupil = new T.Mesh(new T.SphereGeometry(.1, 16, 12), new T.MeshStandardMaterial({ color: '#111', roughness: .1 }));
      pupil.position.set(s * .2, 1.07, .72); rig.add(pupil); pupils.push(pupil);
      const glint = new T.Mesh(new T.SphereGeometry(.03, 8, 6), new T.MeshBasicMaterial({ color: '#fff' }));
      glint.position.set(s * .2 + .035, 1.11, .81); rig.add(glint);
    });
    const mouth = new T.Mesh(new T.SphereGeometry(.09, 16, 10), new T.MeshStandardMaterial({ color: '#3a1010', roughness: .6 }));
    mouth.scale.set(1.2, .45, .4); mouth.position.set(0, .82, .74); rig.add(mouth);

    const arms = [-1, 1].map((s) => {
      const pivot = new T.Group(); pivot.position.set(s * .56, .95, .02);
      const arm = shadow(new T.Mesh(new T.CapsuleGeometry(.12, .34, 6, 14), skinDk));
      arm.position.y = -.26; pivot.add(arm);
      pivot.rotation.z = s * .32; rig.add(pivot);
      return pivot;
    });
    const feet = [-1, 1].map((s) => {
      const f = shadow(new T.Mesh(new T.SphereGeometry(.21, 20, 12), skinDk));
      f.scale.set(1.05, .55, 1.35); f.position.set(s * .25, .1, .12); rig.add(f);
      return f;
    });
    if (isHuman) {
      const scarfMat = std({ color: '#f2b81c', roughness: .7 });
      const scarf = shadow(new T.Mesh(new T.TorusGeometry(.5, .13, 14, 40), scarfMat));
      scarf.rotation.x = Math.PI / 2; scarf.position.y = .55; rig.add(scarf);
      const tail = shadow(new T.Mesh(new T.BoxGeometry(.2, .45, .08), scarfMat));
      tail.position.set(.25, .35, -.5); tail.rotation.z = .25; rig.add(tail);
    }
    return { root, rig, arms, feet, eyes, pupils, mouth };
  }

  function buildCard() {
    const g = new T.Group();
    const side = std({ color: '#e8e8e2' });
    const back = std({ map: tex.cardBack, roughness: .6 });
    const face = std({ map: tex.cardNone, roughness: .6 });
    const box = shadow(new T.Mesh(new T.BoxGeometry(.62, .03, .86), [side, side, back, face, side, side]), true, true);
    g.add(box);
    g.visible = false;
    scene.add(g);
    return { g, box, face };
  }

  function clearPlayers() {
    players.forEach((p) => { if (p.m) scene.remove(p.m.root); if (p.card) scene.remove(p.card.g); });
    seatObjs.forEach((s) => scene.remove(s)); seatObjs.length = 0;
    labelsBox.innerHTML = '';
    players = [];
  }

  function setPlayers(list) {
    clearPlayers();
    players = list;
    const n = list.length;
    const hi = Math.max(0, list.findIndex((p) => p.isHuman));
    list.forEach((p, i) => {
      const s = seatPos((i - hi + n) % n, n);
      seatObjs.push(buildSeat(s.x, s.z));
      const m = monster(p.color, p.isHuman);
      m.root.position.set(s.x, PED_TOP, s.z);
      m.root.lookAt(0, PED_TOP, 0);
      scene.add(m.root);
      const card = buildCard();
      const t = .44;
      card.home = new T.Vector3(s.x * (1 - t), .02, s.z * (1 - t));
      card.g.position.copy(card.home);
      card.g.rotation.y = -s.a + Math.PI / 2;
      Object.assign(p, { m, card, seatA: s.a, anim: { mode: 'idle', t: Math.random() * 10 } });
      labelsBox.appendChild(p.el);
    });
  }

  // ---------- per-frame animation ----------
  function animatePlayer(p, dt) {
    const A = p.anim, m = p.m;
    A.t += dt;
    const t = A.t;
    if (A.mode === 'idle' || A.mode === 'think') {
      m.rig.position.y = Math.abs(Math.sin(t * 2.2)) * .04;
      m.rig.scale.set(1 + Math.sin(t * 4.4) * .012, 1 - Math.sin(t * 4.4) * .012, 1);
      m.arms[0].rotation.z = -.32 + Math.sin(t * 2) * .06;
      m.arms[1].rotation.z = A.mode === 'think' ? 2.5 + Math.sin(t * 9) * .25 : .32 - Math.sin(t * 2) * .06;
      if (A.hop > 0) { A.hop -= dt; m.rig.position.y += Math.sin((1 - A.hop / .35) * Math.PI) * .35; }
    } else if (A.mode === 'fall') {
      if (t < .75) {                                  // teeter on the edge
        m.rig.rotation.x = Math.sin(t * 20) * .28 * (t / .75) - t * .5;
        m.arms[0].rotation.z = -1.5 - Math.sin(t * 30) * .7;
        m.arms[1].rotation.z = 1.5 + Math.sin(t * 30) * .7;
      } else {
        if (!A.launched) {
          A.launched = true;
          const out = new T.Vector3(Math.cos(p.seatA), 0, Math.sin(p.seatA));
          A.vel = out.multiplyScalar(6 + Math.random() * 2).setY(6.5 + Math.random() * 1.5);
          A.spin = new T.Vector3((Math.random() - .5) * 9, (Math.random() - .5) * 6, (Math.random() - .5) * 9);
          m.root.position.y += .05;
        }
        A.vel.y -= 16 * dt;
        m.root.position.addScaledVector(A.vel, dt);
        m.rig.rotation.x += A.spin.x * dt; m.rig.rotation.y += A.spin.y * dt; m.rig.rotation.z += A.spin.z * dt;
        m.arms[0].rotation.z = -2 - Math.sin(t * 34) * .9;
        m.arms[1].rotation.z = 2 + Math.sin(t * 34 + 1) * .9;
        m.feet[0].position.z = .12 + Math.sin(t * 28) * .15;
        m.feet[1].position.z = .12 - Math.sin(t * 28) * .15;
        if (m.root.position.y < -40) { scene.remove(m.root); A.mode = 'gone'; }
      }
    } else if (A.mode === 'win') {
      m.rig.position.y = Math.abs(Math.sin(t * 6)) * .9;
      m.rig.rotation.y = Math.sin(t * 3) * .4;
      m.arms[0].rotation.z = -2.7 + Math.sin(t * 14) * .3;
      m.arms[1].rotation.z = 2.7 - Math.sin(t * 14) * .3;
    }
  }

  function animateCard(p, dt) {
    const c = p.card;
    if (!c.anim) return;
    c.anim.t += dt;
    const k = Math.min(1, c.anim.t / c.anim.d);
    if (c.anim.type === 'drop') {
      c.g.position.y = c.home.y + (1 - k) * (1 - k) * 2.2;
      c.g.scale.setScalar(.5 + .5 * k);
    } else if (c.anim.type === 'flip') {
      c.box.rotation.z = Math.PI * k;
      c.g.position.y = c.home.y + Math.sin(k * Math.PI) * .7;
    }
    if (k >= 1) c.anim = null;
  }

  function project(v) {
    tmpV.copy(v).project(camera);
    const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
    return { x: (tmpV.x * .5 + .5) * w, y: (-tmpV.y * .5 + .5) * h, behind: tmpV.z > 1 };
  }

  function placeLabels() {
    for (const p of players) {
      if (!p.el || !p.m) continue;
      const head = p.m.root.position.clone();
      head.y += 2.05 + p.m.rig.position.y;
      const s = project(head);
      p.el.style.transform = `translate(${s.x}px, ${s.y}px)`;
      p.el.style.visibility = s.behind || p.anim.mode === 'gone' ? 'hidden' : 'visible';
      if (p.meEl) {
        const feet = p.m.root.position.clone();
        feet.add(new T.Vector3(Math.cos(p.seatA), 0, Math.sin(p.seatA)).multiplyScalar(1.45));
        const f = project(feet);
        p.meEl.style.transform = `translate(${f.x}px, ${f.y}px)`;
      }
    }
  }

  // ---------- camera ----------
  function frameCamera(dt) {
    const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight, a = w / h;
    const tanH = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(11.4 / (tanH * a), 11.5 / tanH);
    let ang = Math.PI / 2;
    if (mode === 'lobby') { orbit += dt * .08; ang += orbit; }
    const elev = a < 1 ? .82 : .7;
    camera.position.set(Math.cos(ang) * dist * Math.cos(elev), dist * Math.sin(elev), Math.sin(ang) * dist * Math.cos(elev));
    const look = new T.Vector3(0, .3, a < 1 ? .8 : 1.6);
    if (shakeT > 0) {
      shakeT -= dt;
      const s = shakeT * .9;
      camera.position.x += (Math.random() - .5) * s; camera.position.y += (Math.random() - .5) * s;
    }
    camera.lookAt(look);
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // shift the picture up so the cards at the bottom don't cover the arena
    const shift = w < h ? -h * .07 : Math.min(h * .1, 80);
    camera.setViewOffset(w, h, 0, shift, w, h);
    camera.updateProjectionMatrix();
  }

  function loop() {
    const dt = Math.min(clock.getDelta(), .1);
    frameCamera(dt);
    players.forEach((p) => { if (p.m && p.anim.mode !== 'gone') animatePlayer(p, dt); if (p.card) animateCard(p, dt); });
    pileScale += (pileTarget - pileScale) * Math.min(1, dt * 2);
    pile.scale.set(1, pileScale, 1);
    for (let i = flyers.length - 1; i >= 0; i--) {
      const f = flyers[i];
      f.t += dt;
      const k = Math.min(1, Math.max(0, f.t / f.d));
      f.mesh.visible = f.t > 0;
      f.mesh.position.lerpVectors(f.from, f.to, k);
      f.mesh.position.y += Math.sin(k * Math.PI) * 3;
      f.mesh.rotation.x += dt * 12; f.mesh.rotation.z += dt * 7;
      if (k >= 1) { scene.remove(f.mesh); flyers.splice(i, 1); }
    }
    renderer.render(scene, camera);
    placeLabels();
    requestAnimationFrame(loop);
  }

  // ---------- public API ----------
  return {
    ok: false,
    init(canvasBox, labels) {
      labelsBox = labels;
      try {
        renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      } catch (e) {
        canvasBox.innerHTML = '<p class="nogl">This game needs WebGL (3D graphics), which this browser has turned off.</p>';
        return false;
      }
      // ?quality=low for weak devices (and the automated tests): no shadows, fewer pixels
      const low = /[?&]quality=low/.test(location.search);
      renderer.setPixelRatio(low ? .6 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputEncoding = T.sRGBEncoding;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = .95;
      renderer.shadowMap.enabled = !low;
      FUR_LAYERS = low ? 4 : 14;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      canvasBox.appendChild(renderer.domElement);
      scene = new T.Scene();
      camera = new T.PerspectiveCamera(38, 1, .5, 300);
      clock = new T.Clock();
      makeTextures();
      makeEnvironment();
      buildWorld();
      window.addEventListener('resize', resize);
      resize();
      requestAnimationFrame(loop);
      this.ok = true;
      return true;
    },
    setMode(m) { mode = m; if (m === 'game') orbit = 0; },
    setPlayers,
    resetPile() { pileTarget = 1; },
    setThinking(p, on) { if (p.anim.mode === 'idle' || p.anim.mode === 'think') p.anim.mode = on ? 'think' : 'idle'; },
    hop(p) { p.anim.hop = .35; },
    hideCard(p) { const c = p.card; c.g.visible = false; c.box.rotation.z = 0; c.g.position.copy(c.home); c.anim = null; },
    placeCard(p) { const c = p.card; c.g.visible = true; c.box.rotation.z = 0; c.anim = { type: 'drop', t: 0, d: .35 }; },
    revealCard(p, choice) {
      const c = p.card;
      c.face.map = choice === 'red' ? tex.cardRed : choice === 'black' ? tex.cardBlack : tex.cardNone;
      c.face.needsUpdate = true;
      c.g.visible = true;
      c.anim = { type: 'flip', t: -Math.random() * .25, d: .5 };
    },
    fall(p) { p.anim = { mode: 'fall', t: 0 }; p.card.g.visible = false; },
    win(p) { p.anim = { mode: 'win', t: 0 }; p.card.g.visible = false; },
    coinsTo(winners) {
      pileTarget = .25;
      const geo = new T.CylinderGeometry(.24, .24, .07, 20);
      const mat = new T.MeshStandardMaterial({ color: '#ffb81c', metalness: 1, roughness: .22, envMapIntensity: 1.6, emissive: '#3a2200' });
      winners.forEach((p) => {
        for (let i = 0; i < 22; i++) {
          const mesh = new T.Mesh(geo, mat); mesh.castShadow = true; mesh.visible = false;
          const from = new T.Vector3((Math.random() - .5) * 2, 1, (Math.random() - .5) * 2);
          const to = p.m.root.position.clone().add(new T.Vector3((Math.random() - .5) * .6, 1 + Math.random() * .6, (Math.random() - .5) * .6));
          scene.add(mesh);
          flyers.push({ mesh, from, to, t: -i * .05, d: .9 });
        }
      });
    },
    shake() { shakeT = .35; }
  };
})();
