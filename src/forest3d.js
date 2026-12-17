// The optional low-poly 3D forest for the year overview (see docs/adr/look.md).
// It is a progressive enhancement over the flat SVG forest: the app only mounts
// it when WebGL is available and the browser is not asking for reduced motion,
// and falls back to the SVG otherwise. Three.js is loaded lazily the first time
// this runs, so startup and the month view never pay for it.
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

const RED = 0xE00020, GREY = 0x7C7C7C, DGREY = 0x4A4A4A, WHITE = 0xF4F4F4, INK = 0x2A2A2A;

// Builds the scene once Three.js is loaded. Returns the handle the app keeps.
function build(THREE, canvas, trees) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, 2, 0.1, 100);
  camera.position.set(0, 5.2, 13.5);
  camera.lookAt(0, 1.1, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfcfcf, 0.75));
  const key = new THREE.DirectionalLight(0xffffff, 0.95);
  key.position.set(-6, 10, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
  scene.add(key);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshStandardMaterial({ color: WHITE, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const mat = c => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.95, metalness: 0 });
  const mesh = (geo, c) => { const m = new THREE.Mesh(geo, mat(c)); m.castShadow = true; m.receiveShadow = true; return m; };
  const trunk = (h, rt = 0.14, rb = 0.18) => { const m = mesh(new THREE.CylinderGeometry(rt, rb, h, 6), DGREY); m.position.y = h / 2; return m; };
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
    for (let i = 0; i < 7; i++) { const bl = mesh(new THREE.ConeGeometry(0.03, 0.3 + Math.random() * 0.12, 4), INK); bl.position.set((Math.random() - 0.5) * 0.34, 0.17, (Math.random() - 0.5) * 0.34); bl.rotation.z = (Math.random() - 0.5) * 0.5; g.add(bl); } return g; }
  function flowers() { const g = new THREE.Group();
    [[-0.12, 0], [0.1, 0.08], [0.02, -0.12]].forEach(([x, z]) => { const st = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 4), DGREY); st.position.set(x, 0.17, z); g.add(st); const bl = mesh(new THREE.IcosahedronGeometry(0.075, 0), RED); bl.position.set(x, 0.36, z); g.add(bl); }); return g; }

  const forest = new THREE.Group();
  scene.add(forest);
  const place = (obj, x, z) => { obj.position.x = x; obj.position.z = z; forest.add(obj); return obj; };

  // One tree per tree in the caption (up to a cap), on a fixed, seeded layout
  // whose any prefix spreads evenly across the width (golden-ratio x).
  const TYPES = [leafy, conifer, roundtop];
  let seed = 12;
  const frng = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const MAX_TREES = 26;
  const SPOTS = Array.from({ length: MAX_TREES }, (_, i) => ({
    x: -5.2 + ((i * 0.61803398875) % 1) * 10.4, z: -1 + frng() * 2.8, make: TYPES[Math.floor(frng() * 3)], s: 0.5 + frng() * 0.22,
  }));
  const treeNodes = [];
  function setTrees(n) {
    const want = Math.max(1, Math.min(MAX_TREES, Math.round(n)));
    while (treeNodes.length < want) { const sp = SPOTS[treeNodes.length]; const node = sp.make(); node.scale.setScalar(sp.s); treeNodes.push(place(node, sp.x, sp.z)); }
    while (treeNodes.length > want) forest.remove(treeNodes.pop());
  }
  setTrees(trees);

  // Decor is ambient (does not scale): boulders, bushes, pebbles, grass, flowers.
  place(boulder(0.6), -0.4, 2.2); place(boulder(0.42), 3.2, 2.1);
  place(bush(), -3.8, 2.3); place(bush(), 4.2, 1.9);
  place(pebbles(), -1.9, 2.7); place(pebbles(), 2.1, 2.6);
  place(grass(), -3.1, 2.9); place(grass(), 0.9, 3.0); place(grass(), 4.6, 2.4);
  place(flowers(), 1.7, 2.8);

  let raf = 0, t = 0, running = true;
  function size() {
    const w = canvas.clientWidth || 320, h = canvas.clientHeight || 150;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function frame() {
    if (!running) return;
    if (!reduce) { t += 0.0035; forest.rotation.y = Math.sin(t) * 0.3; }
    renderer.render(scene, camera);
    raf = reduce ? 0 : requestAnimationFrame(frame);
  }
  const onResize = () => { size(); if (reduce) renderer.render(scene, camera); };
  window.addEventListener('resize', onResize);
  size();
  if (reduce) renderer.render(scene, camera); else frame();

  return {
    update(n) { setTrees(n); if (reduce) renderer.render(scene, camera); },
    destroy() {
      running = false;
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
