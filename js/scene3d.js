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
  let targetGroup = null;   // duel target arcs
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
    tex.grass = groundTex(THEMES.meadow);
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

  // ---------- arena themes (each arena on the map uses one) ----------
  const THEMES = {
    meadow:  { base: '#5f8f3a', dots: ['#4b7a2c', '#78a64a', '#3d6a25', '#8cb85a'], blades: ['rgba(48,85,30,.8)', 'rgba(150,195,95,.7)'], sky: '#a9cbe3', leaf: '#3f6f2a', rock: '#77786f', cliff: '#ffffff' },
    jungle:  { base: '#2f7a3a', dots: ['#24602d', '#3f9a4a', '#1d4f25', '#5cb85c'], blades: ['rgba(20,70,30,.8)', 'rgba(120,200,110,.7)'], sky: '#9fd8c8', leaf: '#1f6b2f', rock: '#5f6b5a', cliff: '#d8e8c8' },
    desert:  { base: '#d6b06a', dots: ['#c99d55', '#e6c88a', '#b88a45', '#efd9a5'], sky: '#f1d3a0', leaf: '#6f8f3a', rock: '#b0835a', cliff: '#ffc79a' },
    frost:   { base: '#e9f1fa', dots: ['#d6e3f1', '#ffffff', '#c5d6ea', '#f6fbff'], sky: '#cfe2f3', leaf: '#e3eef8', rock: '#9fb0c4', cliff: '#c8d8f0' },
    volcano: { base: '#3a2c27', dots: ['#2a1d19', '#4a352d', '#5a2a14', '#ff6a1f'], sky: '#7a4a40', leaf: '#3a3330', rock: '#3d3433', cliff: '#8a7068' },
    candy:   { base: '#f6e9ff', dots: ['#ffffff', '#fde2f3', '#e3dcff', '#ffd6ec'], sky: '#f6c9e6', leaf: '#ff9ad5', rock: '#cbbcf5', cliff: '#e8d4ff' },
    night:   { base: '#24304a', dots: ['#1b2438', '#2f3d5c', '#3b4a6e', '#9fb4ff'], sky: '#2a3354', leaf: '#2a4a5a', rock: '#4a5470', cliff: '#7a86a8' }
  };
  function groundTex(th) {
    return canvasTex(512, (g, s) => {
      g.fillStyle = th.base; g.fillRect(0, 0, s, s);
      speckle(g, 14000, s, th.dots, 0.7);
      if (!th.blades) return;
      const R = rng(5);
      g.lineWidth = 1.4;
      for (let i = 0; i < 2600; i++) {
        const x = R() * s, y = R() * s, h = 4 + R() * 7;
        g.strokeStyle = th.blades[R() < .5 ? 0 : 1];
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + R() * 3 - 1.5, y - h); g.stroke();
      }
    }, 1);
  }
  const W = {};            // world parts the theme recolours
  const themeTex = {};
  let themeName = 'meadow';
  function setTheme(name) {
    const th = THEMES[name] || THEMES.meadow;
    themeName = name;
    if (!themeTex[name]) {
      const lip = groundTex(th);
      const ground = lip.clone(); ground.needsUpdate = true; ground.repeat.set(60, 60);
      themeTex[name] = { lip, ground };
    }
    W.ground.material.map = themeTex[name].ground; W.ground.material.needsUpdate = true;
    W.lip.material.map = themeTex[name].lip; W.lip.material.needsUpdate = true;
    W.cliff.material.color.set(th.cliff);
    W.leaf.color.set(th.leaf);
    W.rock.color.set(th.rock);
    W.rimRock.color.set(th.rock).offsetHSL(0, 0, .06);
    scene.background.set(th.sky);
    scene.fog.color.set(th.sky);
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

  function rock(size, seed, mat) {
    const g = jitter(new T.DodecahedronGeometry(size, 1), size * .35, seed);
    g.scale(1, .6, 1);
    return shadow(new T.Mesh(g, mat || W.rock));
  }

  function tree(h) {
    const g = new T.Group();
    const trunk = shadow(new T.Mesh(new T.CylinderGeometry(.18 * h, .25 * h, h * .5, 7), std({ color: '#6b4a2e' })));
    trunk.position.y = h * .25; g.add(trunk);
    const leaf = W.leaf;
    [[1.1, .55], [.85, .95], [.55, 1.3]].forEach(([r, y]) => {
      const c = shadow(new T.Mesh(jitter(new T.ConeGeometry(r * h * .6, h * .7, 8), .08 * h, h * 100 | 0), leaf));
      c.position.y = y * h; g.add(c);
    });
    return g;
  }

  function buildWorld() {
    scene.background = new T.Color('#a9cbe3');
    scene.fog = new T.Fog('#a9cbe3', 55, 140);
    W.leaf = std({ color: '#3f6f2a', flatShading: true });
    W.rock = std({ color: '#77786f', flatShading: true, roughness: .95 });
    W.rimRock = std({ color: '#86877d', flatShading: true, roughness: .95 });

    // valley floor far below
    const ground = new T.Mesh(new T.PlaneGeometry(400, 400), std({ map: tex.grass }));
    tex.grass.repeat.set(1, 1);
    const groundTex = tex.grass.clone(); groundTex.needsUpdate = true; groundTex.repeat.set(60, 60);
    ground.material.map = groundTex;
    ground.rotation.x = -Math.PI / 2; ground.position.y = -30; ground.receiveShadow = true;
    scene.add(ground); W.ground = ground;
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
    cliff.position.y = -15.4; scene.add(cliff); W.cliff = cliff;
    const lip = shadow(new T.Mesh(new T.CylinderGeometry(11, 11.2, .8, 48), std({ map: tex.grass })));
    lip.position.y = -.75; scene.add(lip); W.lip = lip;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + R() * .2;
      const r = rock(.35 + R() * .5, 50 + i, W.rimRock);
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

  // Shell fur: copies of a mesh, each a bit bigger, showing only the taller strands.
  // The shells are children of the mesh, so they follow its position, rotation and scale.
  let FUR_LAYERS = 14;
  const furMats = new Map();
  function furOn(mesh, len, tipMix = .25) {
    if (!len) return mesh;
    const base = mesh.material.color;
    for (let i = 1; i <= FUR_LAYERS; i++) {
      const k = i / FUR_LAYERS;
      const key = base.getHexString() + ':' + i + ':' + tipMix;
      if (!furMats.has(key)) {
        furMats.set(key, new T.MeshStandardMaterial({
          color: base.clone().lerp(new T.Color('#fff'), k * tipMix), roughness: 1,
          alphaMap: tex.fur, alphaTest: .22 + k * .68
        }));
      }
      const shell = new T.Mesh(mesh.geometry, furMats.get(key));
      shell.scale.setScalar(1 + len * k);
      shell.position.y = -k * len * .12;     // tips droop a little
      mesh.add(shell);
    }
    return mesh;
  }

  // Cartoon animals. All share one rig so the fall and win animations work for every species.
  const SPECIES = {
    wolf:      { c: '#8d97a8', c2: '#eef0f4', c3: '#4e5666' },
    fox:       { c: '#ff7a1a', c2: '#fff3e3', c3: '#2b1a12' },
    giraffe:   { c: '#f6c343', c2: '#fff1c9', c3: '#9a4f1f', headY: 2.3, headR: .34 },
    elephant:  { c: '#9aaabd', c2: '#d5dde8', c3: '#6c7b8e', headR: .5 },
    lion:      { c: '#eaa93c', c2: '#fff0cc', c3: '#a3501c' },
    rabbit:    { c: '#f4efe9', c2: '#ffc9d6', c3: '#cfc7bf' },
    cat:       { c: '#9aa3b8', c2: '#eef1f6', c3: '#5b6478' },
    dog:       { c: '#c08a55', c2: '#f6e7d3', c3: '#5e3a1e' },
    bird:      { c: '#3aa0ff', c2: '#d6ecff', c3: '#ffb02e' },
    crocodile: { c: '#4fb34f', c2: '#d4ecb0', c3: '#2e7d32', fur: .08 },
    kangaroo:  { c: '#c98b4e', c2: '#f0d2ad', c3: '#8a5a2b' }
  };

  function animal(kind) {
    const S = SPECIES[kind] || SPECIES.fox;
    const mat = (col, rough = .9) => new T.MeshStandardMaterial({ color: col, roughness: rough });
    const M = { c: mat(S.c), c2: mat(S.c2), c3: mat(S.c3), white: mat('#ffffff', .3), black: mat('#141414', .25),
      pink: mat('#ff8fab', .6), orange: mat('#ff9a1f', .5) };
    const FUR = S.fur ?? .26;
    const root = new T.Group();   // placed on the seat, faces the centre
    const rig = new T.Group();    // animated: bob, tilt, jump, spin
    root.add(rig);
    const sph = (r, seg = 28) => new T.SphereGeometry(r, seg, Math.round(seg * .7));
    function add(geo, m, pos, scale, rot, parent = rig, fur = 0) {
      const mesh = new T.Mesh(geo, m);
      mesh.position.set(...pos);
      if (scale) mesh.scale.set(...scale);
      if (rot) mesh.rotation.set(...rot);
      mesh.castShadow = true;
      parent.add(mesh);
      return furOn(mesh, fur);
    }
    const tube = (pts, r) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), 24, r, 10, false);

    const H = S.headY || 1.32, R = S.headR || .46;
    const bird = kind === 'bird';

    // body + belly
    add(sph(bird ? .6 : .5, 36), M.c, [0, bird ? .72 : .62, 0], [1, 1.08, .92], null, rig, FUR);
    add(sph(.36), M.c2, [0, .56, bird ? .36 : .3], [1, 1.1, .55], null, rig, FUR * .6);
    // head
    if (kind === 'giraffe') add(new T.CylinderGeometry(.16, .22, 1.4, 20), M.c, [0, 1.55, -.02], null, [.08, 0, 0], rig, FUR * .8);
    add(sph(R, 36), M.c, [0, H, 0], [1, .95, .95], null, rig, FUR);

    // eyes: big and cartoony
    const eyes = [], pupils = [];
    const eyeY = kind === 'crocodile' ? H + .27 : H + .08, eyeZ = kind === 'crocodile' ? R * .55 : R * .82;
    const eyeR = kind === 'giraffe' ? .11 : .135;
    [-1, 1].forEach((s) => {
      if (kind === 'crocodile') add(sph(.15), M.c, [s * .17, H + .22, R * .45]);
      const e = add(sph(eyeR, 20), M.white, [s * .17, eyeY, eyeZ]);
      eyes.push(e);
      const p = add(sph(eyeR * .6, 16), M.black, [s * .17, eyeY - .01, eyeZ + eyeR * .75]);
      pupils.push(p);
      add(sph(.025, 8), new T.MeshBasicMaterial({ color: '#fff' }), [s * .17 + .03, eyeY + .04, eyeZ + eyeR * 1.2]);
    });
    let mouth = add(sph(.07, 14), mat('#3a1010', .6), [0, H - .2, R * .88], [1.3, .5, .4]);

    // arms (or wings) on pivots at the shoulders
    const arms = [-1, 1].map((s) => {
      const pivot = new T.Group(); pivot.position.set(s * (bird ? .55 : .44), bird ? .95 : .82, .02);
      if (bird) add(sph(.3), M.c, [0, -.25, -.02], [.35, 1, .75], null, pivot, FUR * .8);
      else add(new T.CapsuleGeometry(.1, .26, 6, 12), M.c, [0, -.22, 0], null, null, pivot, FUR * .6);
      pivot.rotation.z = s * .32; rig.add(pivot);
      return pivot;
    });
    const bigFeet = kind === 'kangaroo', footMat = bird ? M.orange : kind === 'rabbit' ? M.c : M.c3;
    const feet = [-1, 1].map((s) => add(sph(.17, 16), footMat, [s * .2, .08, bigFeet ? .3 : .12], [1.05, .55, bigFeet ? 2.6 : 1.4]));

    let tail = null;
    const ear = (pos, r, h, rotZ, col = M.c, inner = M.pink) => {
      add(new T.ConeGeometry(r, h, 16), col, pos, [1, 1, .55], [0, 0, rotZ], rig, FUR * .5);
      if (inner) add(new T.ConeGeometry(r * .55, h * .7, 12), inner, [pos[0], pos[1] - h * .08, pos[2] + .05], [1, 1, .3], [0, 0, rotZ]);
    };
    const snout = (len, w = .2, col = M.c2) => {
      add(sph(w), col, [0, H - .1, R * .8], [1, .75, len], null, rig, FUR * .5);
      add(sph(.06, 12), M.black, [0, H - .04, R * .8 + w * len * .95]);
      mouth.position.set(0, H - .2, R * .8 + w * len * .6);
    };

    switch (kind) {
      case 'wolf':
        ear([-.25, H + .4, -.02], .14, .34, .35, M.c3); ear([.25, H + .4, -.02], .14, .34, -.35, M.c3);
        snout(1.4);
        tail = add(sph(.2), M.c, [0, .5, -.55], [.8, .8, 2], [-.7, 0, 0], rig, .5);
        break;
      case 'fox':
        ear([-.26, H + .42, -.02], .16, .4, .4, M.c); ear([.26, H + .42, -.02], .16, .4, -.4, M.c);
        [-1, 1].forEach((s) => add(new T.ConeGeometry(.07, .14, 12), M.c3, [s * .36, H + .6, -.02], null, [0, 0, -s * .4]));
        snout(1.7, .18);
        tail = add(sph(.26), M.c, [0, .48, -.62], [.85, .85, 2.1], [-.6, 0, 0], rig, .5);
        add(sph(.16), M.c2, [0, .9, -1.05], null, null, rig, .5);
        break;
      case 'giraffe':
        add(sph(.2), M.c2, [0, H - .1, R * .8], [1, .8, 1.3], null, rig, FUR * .4);
        mouth.position.set(0, H - .19, R * 1.25);
        [-1, 1].forEach((s) => {
          add(new T.CylinderGeometry(.035, .04, .26, 8), M.c3, [s * .11, H + .42, -.04]);
          add(sph(.06, 10), M.c3, [s * .11, H + .56, -.04]);
          add(sph(.1, 12), M.c, [s * .38, H + .12, -.02], [1.6, .55, .7], [0, 0, s * .4]);
        });
        // spots on the body and neck
        for (let i = 0; i < 16; i++) {
          const onNeck = i < 7;
          const y = onNeck ? 1.05 + i * .17 : .35 + Math.random() * .6;
          const a = (i * 2.4) % (Math.PI * 2);
          const r = onNeck ? .2 - (y - 1) * .03 : .48;
          add(sph(.075 + Math.random() * .04, 10), M.c3, [Math.sin(a) * r, y, Math.cos(a) * r * .95], [1, 1, .35], [0, a, 0]);
        }
        tail = add(new T.CylinderGeometry(.03, .03, .5, 8), M.c, [0, .5, -.5], null, [-.5, 0, 0]);
        break;
      case 'elephant':
        [-1, 1].forEach((s) => {
          add(sph(.4), M.c, [s * .52, H, -.05], [1, 1.15, .22], [0, s * .45, 0], rig, FUR * .5);
          add(sph(.28), M.pink, [s * .5, H - .02, .01], [1, 1.1, .1], [0, s * .45, 0]);
          add(new T.ConeGeometry(.045, .3, 10), M.white, [s * .15, H - .3, R * .8], null, [2.2, 0, 0]);
        });
        add(tube([[0, H - .05, R * .75], [0, H - .35, R * 1.05], [0, H - .7, R * 1.12], [0, H - .9, R * .95], [0, H - .85, R * .8]], .11), M.c, [0, 0, 0], null, null, rig, FUR * .3);
        mouth.position.set(0, H - .28, R * .78);
        tail = add(new T.CylinderGeometry(.03, .03, .4, 8), M.c, [0, .45, -.48], null, [-.5, 0, 0]);
        break;
      case 'lion':
        add(sph(.62), M.c3, [0, H - .02, -.12], [1, 1, .62], null, rig, .45);
        [-1, 1].forEach((s) => add(sph(.12), M.c, [s * .3, H + .36, .05], [1, 1, .5], null, rig, FUR * .5));
        [-1, 1].forEach((s) => add(sph(.13), M.c2, [s * .09, H - .14, R * .85], [1, .85, .9], null, rig, FUR * .4));
        add(sph(.07, 12), mat('#8a3b3b', .5), [0, H - .05, R * 1.02], [1.3, .8, .8]);
        mouth.position.set(0, H - .26, R * .9);
        tail = add(new T.CylinderGeometry(.035, .035, .7, 8), M.c, [0, .55, -.6], null, [-.9, 0, 0]);
        add(sph(.12), M.c3, [0, .82, -.88], null, null, rig, .5);
        break;
      case 'rabbit':
        [-1, 1].forEach((s) => {
          add(new T.CapsuleGeometry(.1, .5, 6, 12), M.c, [s * .14, H + .65, -.05], [1, 1, .6], [0, 0, -s * .15], rig, FUR * .5);
          add(new T.CapsuleGeometry(.055, .4, 6, 10), M.c2, [s * .14, H + .65, .01], [1, 1, .3], [0, 0, -s * .15]);
          add(new T.BoxGeometry(.065, .1, .03), M.white, [s * .034, H - .26, R * .9]);
        });
        add(sph(.06, 12), M.pink, [0, H - .06, R * .95], [1.2, .8, .8]);
        tail = add(sph(.16), M.white, [0, .45, -.5], null, null, rig, .6);
        break;
      case 'cat':
        ear([-.25, H + .36, 0], .15, .28, .3, M.c); ear([.25, H + .36, 0], .15, .28, -.3, M.c);
        [-1, 1].forEach((s) => {
          add(sph(.11), M.c2, [s * .08, H - .14, R * .85], [1, .8, .8], null, rig, FUR * .3);
          for (let w = -1; w <= 1; w++) add(new T.CylinderGeometry(.006, .006, .45, 4), M.white, [s * .28, H - .12 + w * .04, R * .85], null, [0, 0, Math.PI / 2 + w * .15 * s]);
        });
        add(sph(.05, 12), M.pink, [0, H - .06, R * .98], [1.2, .8, .8]);
        mouth.position.set(0, H - .24, R * .9);
        tail = add(tube([[0, .35, -.4], [0, .45, -.75], [0, .9, -.85], [0, 1.25, -.7]], .07), M.c, [0, 0, 0], null, null, rig, .4);
        break;
      case 'dog':
        [-1, 1].forEach((s) => add(sph(.2), M.c3, [s * .44, H - .08, 0], [.55, 1.25, .35], [0, 0, s * .3], rig, FUR * .6));
        snout(1.2, .23);
        add(sph(.08, 12), M.black, [0, H - .02, R * 1.1]);
        add(sph(.08, 12), M.pink, [.04, H - .32, R * 1.05], [1, .4, 1.4], [.5, 0, 0]);
        add(sph(.17), M.c3, [-.17, H + .1, R * .65], [1, 1, .35], null, rig, FUR * .3);
        tail = add(new T.CapsuleGeometry(.06, .3, 6, 10), M.c, [0, .6, -.5], null, [-.7, 0, 0], rig, .4);
        break;
      case 'bird':
        add(new T.ConeGeometry(.1, .3, 14), M.orange, [0, H - .06, R + .1], null, [Math.PI / 2, 0, 0]);
        mouth.visible = false;
        for (let i = -1; i <= 1; i++) add(new T.CapsuleGeometry(.04, .22, 4, 8), M.c3, [i * .07, H + .48, -.02], null, [0, 0, i * .35]);
        tail = new T.Group(); tail.position.set(0, .55, -.55); rig.add(tail);
        for (let i = -1; i <= 1; i++) add(sph(.14), M.c, [i * .1, 0, -.15], [.5, .25, 1.6], [.5, i * .3, 0], tail, FUR * .5);
        break;
      case 'crocodile':
        add(sph(.3), M.c, [0, H - .12, R + .2], [.95, .45, 1.9], null, rig, FUR);
        [-1, 1].forEach((s) => {
          for (let i = 0; i < 4; i++) add(new T.ConeGeometry(.03, .08, 6), M.white, [s * .2, H - .22, R + i * .14], null, [Math.PI, 0, 0]);
          add(sph(.025, 8), M.black, [s * .06, H - .02, R + .72]);
        });
        mouth.visible = false;
        for (let i = 0; i < 6; i++) add(new T.ConeGeometry(.06, .14, 8), M.c3, [0, .4 + i * .16, -.46 + i * .02], null, [-.4, 0, 0]);
        tail = add(new T.ConeGeometry(.22, 1.1, 14), M.c, [0, .28, -.85], [1, 1, .6], [-1.35, 0, 0], rig, FUR);
        break;
      case 'kangaroo':
        ear([-.2, H + .42, -.02], .12, .42, .2, M.c); ear([.2, H + .42, -.02], .12, .42, -.2, M.c);
        snout(1.1, .2);
        // pouch with a baby peeking out
        add(sph(.24, 20), M.c2, [0, .46, .38], [1.1, .7, .55], null, rig, FUR * .4);
        add(sph(.13, 20), M.c, [0, .7, .42], null, null, rig, FUR * .4);
        [-1, 1].forEach((s) => {
          add(sph(.04, 10), M.white, [s * .05, .74, .53]);
          add(sph(.024, 8), M.black, [s * .05, .74, .565]);
        });
        tail = add(new T.ConeGeometry(.16, 1.1, 14), M.c, [0, .3, -.7], null, [-1.15, 0, 0], rig, FUR * .6);
        break;
    }
    const top = kind === 'giraffe' ? H + .7 : kind === 'rabbit' ? H + R + .6 : H + R + .3;
    return { root, rig, arms, feet, eyes, pupils, mouth, tail, top };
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
      const m = animal(p.species);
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
      if (m.tail) m.tail.rotation.y = Math.sin(t * (p.species === 'dog' ? 14 : 3)) * (p.species === 'dog' ? .5 : .15);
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
      head.y += p.m.top + .25 + p.m.rig.position.y;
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
    const pulse = 1 + Math.sin(performance.now() / 180) * .06;
    players.forEach((p) => { const r = p.m && p.m.ring; if (r && r.visible) r.scale.setScalar(r.userData.pulse ? pulse : 1.08); });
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
    setTheme(name) { if (this.ok) setTheme(name); },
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
    shake() { shakeT = .35; },

    // Duel: where a player's body is on screen (CSS pixels), for tapping animals in 3D
    screenPos(p) {
      if (!p.m) return null;
      const v = p.m.root.position.clone(); v.y += p.m.top * .45;
      const r = renderer.domElement.getBoundingClientRect();
      const s = project(v);
      return { x: r.left + s.x, y: r.top + s.y };
    },
    // the candidate whose body is closest to a tap, within reach
    playerAt(clientX, clientY, candidates) {
      const reach = Math.max(48, Math.min(window.innerWidth, window.innerHeight) * .09);
      let best = null, bestD = Infinity;
      for (const p of candidates) {
        const s = this.screenPos(p);
        if (!s) continue;
        const d = Math.hypot(s.x - clientX, (s.y - clientY) * .8);
        if (d < bestD) { bestD = d; best = p; }
      }
      return bestD <= reach ? best : null;
    },
    // Duel: pulsing red rings under animals you can pick, a gold ring under your target
    setRings(pickable, target) {
      players.forEach((p) => {
        if (!p.m) return;
        const want = p === target ? 'gold' : pickable.includes(p) ? 'red' : null;
        if (!p.m.ring) {
          p.m.ring = new T.Mesh(new T.TorusGeometry(1.08, .07, 10, 48), new T.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: .85 }));
          p.m.ring.rotation.x = Math.PI / 2; p.m.ring.position.y = .04;
          p.m.root.add(p.m.ring);
        }
        p.m.ring.visible = !!want;
        if (want) p.m.ring.material.color.set(want === 'gold' ? '#ffd43b' : '#ff3b3b');
        p.m.ring.userData.pulse = want === 'red';
      });
    },

    // Duel: glowing arcs from each picker's head to the head of the player they picked
    showTargets(pairs) {
      this.clearTargets();
      targetGroup = new T.Group();
      pairs.forEach(({ from, to, color }) => {
        if (!from.m || !to.m) return;
        const a = from.m.root.position.clone().setY(from.m.root.position.y + from.m.top - .2);
        const b = to.m.root.position.clone().setY(to.m.root.position.y + to.m.top - .2);
        const mid = a.clone().lerp(b, .5); mid.y += 2.2 + a.distanceTo(b) * .15;
        const curve = new T.QuadraticBezierCurve3(a, mid, b);
        const mat = new T.MeshBasicMaterial({ color, transparent: true, opacity: .9 });
        targetGroup.add(new T.Mesh(new T.TubeGeometry(curve, 32, .05, 8, false), mat));
        const tip = new T.Mesh(new T.ConeGeometry(.16, .4, 12), mat);
        tip.position.copy(curve.getPoint(.97));
        tip.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), curve.getTangent(.97).normalize());
        targetGroup.add(tip);
      });
      scene.add(targetGroup);
    },
    clearTargets() {
      if (!targetGroup) return;
      scene.remove(targetGroup);
      targetGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      targetGroup = null;
    }
  };
})();
