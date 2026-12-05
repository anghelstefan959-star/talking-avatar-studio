import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const morphNames = ['jawOpen', 'mouthFunnel', 'mouthSmile', 'mouthClose', 'mouthShrugLower', 'mouthPucker', 'mouthStretch'];
const poses = {
  REST: [0, 0, 0, 0, 0, 0, 0],
  A: [.94, .69, 0, 0, 0, 0, 0],
  EI: [.32, 0, .75, 0, 0, 0, .12],
  MBP: [0, 0, 0, 1, 0, 0, 0],
  FV: [.06, 0, 0, 0, .93, 0, .14],
  U: [.12, 0, 0, 0, 0, .92, 0],
  LTD: [.15, 0, 0, 0, 0, 0, .64]
};

export function setupAvatar(canvas, reset, sample, onRender) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.17;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 40);
  scene.add(new THREE.HemisphereLight(0xdbd7ff, 0x51527c, 2.1));
  function light(color, intensity, position) {
    const key = new THREE.DirectionalLight(color, intensity);
    key.position.set(...position);
    scene.add(key);
  }
  light(0xe7efff, 3.0, [-3, 5, 5]);
  light(0x9f86ff, 4.8, [4, 3, -3]);
  light(0x92cafc, 1.3, [3, -1, 4]);

  const loader = new GLTFLoader();
  const models = new Map();
  let displayed;
  let revision = 0;

  async function loadModel(url) {
    const { scene: avatar } = await loader.loadAsync(url);
    const parts = [];
    avatar.traverse(part => {
      if (!part.morphTargetDictionary) return;
      const indices = morphNames.map(name => part.morphTargetDictionary[name]);
      if (indices.every(Number.isInteger)) {
        parts.push({ weights: part.morphTargetInfluences, indices });
      }
    });
    const head = avatar.getObjectByName('Head');
    if (!head || !parts.length) throw new Error('Modelul nu are morph targets compatibile.');
    const eyes = ['EyeLeft', 'EyeRight'].map(name => avatar.getObjectByName(name)).filter(Boolean);
    return { avatar, parts, head, eyes };
  }

  async function selectModel(url) {
    const request = ++revision;
    if (!models.has(url)) {
      models.set(url, loadModel(url).catch(error => {
        models.delete(url);
        throw error;
      }));
    }
    try {
      const next = await models.get(url);
      if (request !== revision) return false;
      if (displayed) {
        next.avatar.rotation.copy(displayed.avatar.rotation);
        scene.remove(displayed.avatar);
      }
      displayed = next;
      scene.add(next.avatar);
      return true;
    } catch (error) {
      if (request !== revision) return false;
      throw error;
    }
  }

  new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.position.set(0, .12, Math.max(6.5, 5.1 / camera.aspect));
    camera.lookAt(0, -.09, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }).observe(canvas);

  let drag;
  let yaw = -.13;
  let tilt = 0;
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, yaw, tilt };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag || !event.isPrimary) return;
    yaw = THREE.MathUtils.clamp(drag.yaw + (event.clientX - drag.x) * .009, -1.1, 1.1);
    tilt = THREE.MathUtils.clamp(drag.tilt + (event.clientY - drag.y) * .006, -.45, .45);
  });
  canvas.addEventListener('lostpointercapture', () => { drag = undefined; });
  reset.addEventListener('click', () => { yaw = -.13; tilt = 0; });

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const initial = performance.now();
  const morphWeights = new Float32Array(morphNames.length);
  let seconds = 0;
  renderer.setAnimationLoop(now => {
    const frame = sample();
    if (!displayed) return;
    const { avatar, parts, head, eyes } = displayed;
    const from = poses[frame?.from] ?? poses.REST;
    const to = poses[frame?.to] ?? poses.REST;
    morphWeights.forEach((_, axis) => {
      morphWeights[axis] = THREE.MathUtils.lerp(from[axis], to[axis], frame?.blend ?? 1);
    });
    for (const { weights, indices } of parts) {
      indices.forEach((index, axis) => { weights[index] = morphWeights[axis]; });
    }
    avatar.rotation.y = THREE.MathUtils.lerp(avatar.rotation.y, yaw, .16);
    avatar.rotation.x = THREE.MathUtils.lerp(avatar.rotation.x, tilt, .16);
    if (!frame?.paused) seconds = (now - initial) / 1000;
    head.rotation.z = reducedMotion.matches ? 0 : Math.sin(seconds * 1.2) * .017;
    const blink = (seconds + 1.35) % 4.7;
    const eyelid = reducedMotion.matches || blink > .17 ? 1 : 1 - Math.sin(blink / .17 * Math.PI) * .90;
    for (const eye of eyes) eye.scale.y = eyelid;
    renderer.render(scene, camera);
    onRender(frame, morphWeights, now);
  });
  return selectModel;
}
