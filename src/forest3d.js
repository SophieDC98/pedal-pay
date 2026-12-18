// The optional low-poly 3D forest for the year overview (see docs/adr/look.md).
// It is a progressive enhancement over the flat SVG forest: the app mounts it
// when WebGL is available and falls back to the SVG otherwise. The trees pop up
// one by one when the year view opens; under reduced motion they appear without
// the pop-in and nothing moves. Three.js is loaded lazily the first time this
// runs, so startup and the month view never pay for it.
//
// mount(canvas, { trees }) builds the scene and returns { update, destroy }.

const THREE_URL = new URL('../vendor/three.min.js', import.meta.url).href;
let threeLoading = null;

// Inject the vendored Three.js once; resolve with the global THREE.
function loadThree() {
  if (window.THREE) return Promise.resolve(window.THREE);
  if (threeLoading) return threeLoading;
  threeLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = THREE_URL;
    s.onload = () => (window.THREE ? resolve(window.THREE) : reject(new Error('THREE missing')));
    s.onerror = () => reject(new Error('could not load three.js'));
    document.head.append(s);
  });
  return threeLoading;
}

export function webglOk() {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
  } catch { return false; }
}

const RED = 0xE00020, GREY = 0x7C7C7C, DGREY = 0x4A4A4A, INK = 0x2A2A2A;

// Builds the scene once Three.js is loaded. Returns the handle the app keeps.
function build(THREE, canvas, trees) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Trunks and grass stay visible on VIVES black in dark mode.
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const TRUNK = dark ? 0x9A9A9A : DGREY, BLADE = dark ? 0xB0B0B0 : INK;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 2, 0.1, 100);
  camera.position.set(0, 4.9, 12.2);
  camera.lookAt(0, 0.9, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfcfcf, 0.75));
  const key = new THREE.DirectionalLight(0xffffff, 0.95);
  key.position.set(-6, 10, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
  scene.add(key);

  // The ground only catches the trees' shadows and is transparent otherwise,
  // so the forest sits on the page's own background, light or dark.
  const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.ShadowMaterial({ opacity: 0.18 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const mat = c => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.95, metalness: 0 });
  const mesh = (geo, c) => { const m = new THREE.Mesh(geo, mat(c)); m.castShadow = true; m.receiveShadow = true; return m; };
  const trunk = (h, rt = 0.14, rb = 0.18) => { const m = mesh(new THREE.CylinderGeometry(rt, rb, h, 6), TRUNK); m.position.y = h / 2; return m; };
  const lobe = (r, y, c = RED) => { const m = mesh(new THREE.IcosahedronGeometry(r, 1), c); m.position.y = y; m.rotation.y = Math.random() * 3; return m; };

  function leafy() { const g = new THREE.Group(); g.add(trunk(1.3));
    g.add(lobe(0.95, 2.0)); const a = lobe(0.62, 1.9); a.position.x = -0.7; g.add(a);
    const b = lobe(0.6, 1.95); b.position.x = 0.72; g.add(b); g.add(lobe(0.55, 2.5)); return g; }
  function roundtop() { const g = new THREE.Group(); g.add(trunk(1.6, 0.12, 0.16));
    [[0.78, 1.8], [0.82, 2.5], [0.6, 3.0]].forEach(([r, y]) => g.add(lobe(r, y))); return g; }
  function conifer() { const g = new THREE.Group(); g.add(trunk(0.9, 0.1, 0.14));
    [[0.95, 1.0, 1.1], [0.75, 0.95, 1.75], [0.55, 0.85, 2.35], [0.34, 0.75, 2.9]].forEach(([r, h, y]) => { const c = mesh(new THREE.ConeGeometry(r, h, 7), RED); c.position.y = y; g.add(c); }); return g; }
  function boulder(s) { const m = mesh(new THREE.IcosahedronGeometry(s, 0), GREY); m.position.y = s * 0.55; m.scale.y = 0.7; m.rotation.set(Math.random(), Math.random(), Math.random()); return m; }
  function bush() { const g = new THREE.Group();
    [[0, 0.3, 0, 0.32], [-0.24, 0.24, 0.05, 0.26], [0.26, 0.26, -0.05, 0.26]].forEach(([x, y, z, r]) => { const m = mesh(new THREE.IcosahedronGeometry(r, 1), RED); m.position.set(x, y, z); m.rotation.y = Math.random() * 3; g.add(m); }); return g; }
  function pebbles() { const g = new THREE.Group();
    [[0, 0.1, 0, 0.17], [0.24, 0.07, 0.05, 0.12], [-0.2, 0.06, -0.06, 0.1]].forEach(([x, y, z, r]) => { const m = mesh(new THREE.IcosahedronGeometry(r, 0), GREY); m.position.set(x, y, z); m.scale.y = 0.65; m.rotation.set(Math.random(), Math.random(), Math.random()); g.add(m); }); return g; }
  function grass() { const g = new THREE.Group();
    for (let i = 0; i < 7; i++) { const bl = mesh(new THREE.ConeGeometry(0.03, 0.3 + Math.random() * 0.12, 4), BLADE); bl.position.set((Math.random() - 0.5) * 0.34, 0.17, (Math.random() - 0.5) * 0.34); bl.rotation.z = (Math.random() - 0.5) * 0.5; g.add(bl); } return g; }
  function flowers() { const g = new THREE.Group();
    [[-0.12, 0], [0.1, 0.08], [0.02, -0.12]].forEach(([x, z]) => { const st = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 4), TRUNK); st.position.set(x, 0.17, z); g.add(st); const bl = mesh(new THREE.IcosahedronGeometry(0.075, 0), RED); bl.position.set(x, 0.36, z); g.add(bl); }); return g; }

  const forest = new THREE.Group();
  scene.add(forest);
  const place = (obj, x, z) => { obj.position.x = x; obj.position.z = z; forest.add(obj); return obj; };

  // One tree per tree in the caption (up to a cap), spread wide on a seeded
  // layout whose any prefix spreads evenly across the width (golden-ratio x).
  const TYPES = [leafy, conifer, roundtop];
  let seed = 12;
  const frng = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const MAX_TREES = 26;
  const SPOTS = Array.from({ length: MAX_TREES }, (_, i) => ({
    x: -5.4 + ((i * 0.61803398875) % 1) * 10.8, z: -1.3 + frng() * 2.8, make: TYPES[Math.floor(frng() * 3)], s: 0.48 + frng() * 0.2,
  }));

  // Decor is ambient, at full size: boulders, bushes, pebbles, grass, flowers.
  place(boulder(0.6), -0.6, 2.7); place(boulder(0.42), 4.0, 2.4);
  place(bush(), -4.7, 2.6); place(bush(), 4.9, 2.0);
  place(pebbles(), -2.5, 3.1); place(pebbles(), 2.8, 3.0);
  place(grass(), -4.0, 3.3); place(grass(), 1.1, 3.4); place(grass(), 4.8, 2.7);
  place(flowers(), 2.2, 3.2);

  function size() {
    const w = canvas.clientWidth || 320, h = canvas.clientHeight || 150;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  size();

  // Trees pop up one by one when the forest is mounted; it never spins.
  let raf = 0;
  const anims = [];
  const ease = p => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2; };
  function tick(now) {
    raf = 0;
    let active = false;
    for (const a of anims) {
      const p = (now - a.start) / 420;
      a.node.scale.setScalar(p <= 0 ? 0.0001 : p >= 1 ? a.target : a.target * ease(p));
      if (p < 1) active = true;
    }
    renderer.render(scene, camera);
    if (active) raf = requestAnimationFrame(tick);
  }
  const runLoop = () => { if (!raf) raf = requestAnimationFrame(tick); };

  const treeNodes = [];
  function setTrees(n) {
    const want = Math.max(1, Math.min(MAX_TREES, Math.round(n)));
    let order = 0;
    while (treeNodes.length < want) {
      const sp = SPOTS[treeNodes.length];
      const node = place(sp.make(), sp.x, sp.z);
      if (reduce) node.scale.setScalar(sp.s);
      else { node.scale.setScalar(0.0001); anims.push({ node, target: sp.s, start: performance.now() + 120 + order * 90 }); }
      treeNodes.push(node); order++;
    }
    while (treeNodes.length > want) forest.remove(treeNodes.pop());
    if (reduce) renderer.render(scene, camera); else runLoop();
  }
  setTrees(trees);

  const onResize = () => { size(); renderer.render(scene, camera); };
  window.addEventListener('resize', onResize);

  return {
    update(n) { setTrees(n); },
    destroy() {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      scene.traverse(o => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      renderer.dispose();
    },
  };
}

export async function mount(canvas, { trees }) {
  const THREE = await loadThree();
  return build(THREE, canvas, trees);
}
