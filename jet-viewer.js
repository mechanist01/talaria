import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// Talaria Jet, outer skin only. Model axes: X aft (nose at -X), Y up, Z span, metres.
const canvas = document.getElementById('gl');
const stage = canvas.parentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;

const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
const VIEWS = {
  hero:  [-1.55, 0.62, 1.55],
  top:   [0, 2.7, 0.03],
  side:  [0, 0.05, 2.6],
  front: [-2.4, 0.12, 0.001],
};
camera.position.set(...VIEWS.hero);

const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-2, 3, 2); scene.add(key);
const rim = new THREE.DirectionalLight(0xbfc6d0, 2.8); rim.position.set(2, 0.6, -2.5); scene.add(rim);
scene.add(new THREE.HemisphereLight(0x3a3e45, 0x000000, 0.8));

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.enablePan = false;
controls.minDistance = 0.9; controls.maxDistance = 4.2;
controls.autoRotate = !reduce; controls.autoRotateSpeed = 0.55;

const pivot = new THREE.Group(); scene.add(pivot);

const M = {
  skin:   new THREE.MeshStandardMaterial({ color: 0x191b1f, metalness: 0.15, roughness: 0.36 }),
  dark:   new THREE.MeshStandardMaterial({ color: 0x030304, metalness: 0, roughness: 1, side: THREE.DoubleSide }),
  nozzle: new THREE.MeshStandardMaterial({ color: 0x3a3d43, metalness: 0.9, roughness: 0.32, side: THREE.DoubleSide }),
};

function onFail() { const l = document.getElementById('loading'); if (l) l.textContent = 'Model unavailable'; }
new GLTFLoader().load('talaria-jet.glb', (g) => {
  const root = g.scene;
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.geometry.attributes.color) o.geometry.deleteAttribute('color');
    const k = (o.name || o.parent?.name || 'skin').split('_')[0];
    o.geometry = toCreasedNormals(o.geometry, THREE.MathUtils.degToRad(k === 'nozzle' ? 60 : 32));
    o.material = M[k] || M.skin;
  });
  let box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  root.scale.setScalar(1.4 / size.x);            // fit the 1.97 m airframe to the stage
  box = new THREE.Box3().setFromObject(root);
  root.position.sub(box.getCenter(new THREE.Vector3()));
  pivot.add(root);
  document.getElementById('loading')?.remove();
}, undefined, onFail);

// view buttons
const bS = document.getElementById('b-spin');
const viewBtns = { top: document.getElementById('b-top'), side: document.getElementById('b-side'), front: document.getElementById('b-front') };
let goal = null;
const cur = new THREE.Spherical();
function setSpin(on) { controls.autoRotate = on; bS.setAttribute('aria-pressed', on); }
function setView(name) {
  goal = new THREE.Spherical().setFromVector3(new THREE.Vector3(...VIEWS[name]));
  if (narrow()) goal.radius *= 1.7;
  setSpin(false);
  Object.entries(viewBtns).forEach(([k, b]) => b.setAttribute('aria-pressed', k === name));
}
bS.onclick = () => {
  setSpin(!controls.autoRotate); goal = null;
  Object.values(viewBtns).forEach((b) => b.setAttribute('aria-pressed', false));
};
Object.entries(viewBtns).forEach(([k, b]) => { b.onclick = () => setView(k); });
controls.addEventListener('start', () => {
  goal = null;
  Object.values(viewBtns).forEach((b) => b.setAttribute('aria-pressed', false));
});
bS.setAttribute('aria-pressed', controls.autoRotate);

function narrow() { return stage.clientWidth / stage.clientHeight < 1; }
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  if (w > 900) camera.setViewOffset(w, h, -w * 0.17, h * 0.12, w, h);
  else camera.setViewOffset(w, h, 0, h * 0.13, w, h);   // lift the model clear of the headline on phones
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage); resize();
if (narrow()) camera.position.multiplyScalar(1.7);   // narrow screens: back off so the length fits

function tick() {
  if (goal) {   // move in spherical coordinates so the view turns cleanly instead of spiralling in
    const k = reduce ? 1 : 0.09;
    cur.setFromVector3(camera.position);
    let dT = goal.theta - cur.theta;
    dT = Math.atan2(Math.sin(dT), Math.cos(dT));
    cur.theta += dT * k; cur.phi += (goal.phi - cur.phi) * k; cur.radius += (goal.radius - cur.radius) * k;
    const done = Math.abs(dT) < 0.002 && Math.abs(goal.phi - cur.phi) < 0.002 && Math.abs(goal.radius - cur.radius) < 0.002;
    camera.position.setFromSpherical(done ? goal : cur);
    if (done) goal = null;
  }
  pivot.position.y = reduce ? 0 : Math.sin(performance.now() / 1400) * 0.006;
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();
