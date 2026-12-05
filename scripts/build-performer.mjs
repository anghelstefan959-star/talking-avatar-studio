import * as THREE from 'three';
import { exportGlb } from './export-glb.mjs';
import { facePoint, lipPoint, morphTargets, mouthY, teethPoint } from './facial-rig.mjs';

const model = new THREE.Group();
model.name = 'Stage performer';
const head = new THREE.Group();
head.name = 'Head';
model.add(head);
const sphere = new THREE.SphereGeometry(1, 48, 32);
const material = (color, roughness = .7, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
const skin = material(0xc58b71);
const lips = material(0x814b45, .56);
const hair = material(0x111016, .87);
const hat = material(0x191922, .95);
const ribbon = material(0x08090e, .62);
const jacket = material(0x171a25, .6);
const shirt = material(0xf1e9db, .85);
const white = material(0xfff5dd, .5);
const dark = material(0x21121c, .9);
const iris = material(0x35231e, .5);
const silver = material(0x9da6b6, .3, .7);

function mesh(parent, name, geometry, surface, position = [0, 0, 0], scale = [1, 1, 1]) {
  const part = new THREE.Mesh(geometry, surface);
  part.name = name;
  part.position.set(...position);
  part.scale.set(...scale);
  parent.add(part);
  return part;
}
const oval = (parent, name, surface, position, scale) => mesh(parent, name, sphere, surface, position, scale);
function curve(parent, name, surface, points, radius) {
  const path = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
  return mesh(parent, name, new THREE.TubeGeometry(path, 24, radius, 8, false), surface);
}
function polygon(parent, name, surface, vertices) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3));
  geometry.setIndex([0, 1, 2]);
  geometry.computeVertexNormals();
  return mesh(parent, name, geometry, surface);
}

oval(model, 'Shoulders', jacket, [0, -1.12, -.08], [1.01, .43, .43]);
oval(model, 'Torso', jacket, [0, -1.40, -.07], [.77, .35, .37]);
oval(model, 'White shirt', shirt, [0, -1.19, .29], [.32, .45, .10]);
oval(model, 'Neck', skin, [0, -.69, -.01], [.245, .37, .255]);
for (const side of [-1, 1]) {
  polygon(model, 'Shirt collar', shirt, [[side * .025, -.91, .407], [side * .25, -.78, .23], [side * .22, -1.15, .41]]);
  polygon(model, 'Jacket lapel', ribbon, [[side * .30, -.80, .25], [side * .54, -1.06, .36], [side * .19, -1.48, .355]]);
  curve(model, 'Lapel piping', silver, [[side * .32, -.82, .27], [side * .52, -1.06, .37], [side * .21, -1.45, .368]], .009);
  for (let i = 0; i < 3; i++) {
    oval(model, 'Shoulder stud', silver, [side * (.57 + i * .10), -.91 - i * .035, .28], [.016, .016, .013]);
  }
}
for (let i = 0; i < 3; i++) oval(model, 'Shirt button', dark, [0, -1.16 - .14 * i, .397], [.015, .015, .01]);

function morphPart(name, geometry, surface, deform) {
  const position = geometry.getAttribute('position');
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = morphTargets.map(target => {
    const values = [];
    for (let i = 0; i < position.count; i++) {
      const xyz = [position.getX(i), position.getY(i), position.getZ(i)];
      const changed = deform(xyz, target, i);
      values.push(...changed.map((value, axis) => value - xyz[axis]));
    }
    const attribute = new THREE.Float32BufferAttribute(values, 3);
    attribute.name = target;
    return attribute;
  });
  return mesh(head, name, geometry, surface);
}

const face = new THREE.SphereGeometry(1, 64, 40, Math.PI, Math.PI);
const vertices = face.getAttribute('position');
for (let i = 0; i < vertices.count; i++) {
  const y = vertices.getY(i);
  const x = vertices.getX(i);
  const z = vertices.getZ(i);
  const taper = y < 0 ? 1 + .26 * y : 1;
  vertices.setXYZ(i, x * .61 * taper, .30 + y * .86, z * .50);
}
face.computeVertexNormals();
morphPart('Back of head and jaw', face, skin, facePoint);

for (const side of [-1, 1]) {
  oval(head, 'Ear', skin, [side * .586, .21, -.02], [.085, .155, .065]);
  const eye = new THREE.Group();
  eye.name = side < 0 ? 'EyeLeft' : 'EyeRight';
  eye.position.set(side * .237, .42, .439);
  eye.rotation.y = side * .17;
  head.add(eye);
  oval(eye, 'Eyeliner', dark, [0, 0, 0], [.153, .066, .035]);
  oval(eye, 'Eye white', white, [0, .002, .013], [.132, .047, .029]);
  oval(eye, 'Iris', iris, [-side * .008, .004, .039], [.050, .044, .014]);
  oval(eye, 'Pupil', hair, [-side * .008, .004, .052], [.023, .030, .006]);
  oval(eye, 'Catchlight', white, [-.017, .020, .058], [.010, .010, .004]);
  curve(head, 'Eyebrow', hair, [[side * .10, .57, .463], [side * .24, .60, .451], [side * .37, .55, .391]], .023);
  curve(head, 'Nostril', lips, [[side * .035, .14, .596], [side * .068, .135, .582], [side * .087, .15, .557]], .009);
}
oval(head, 'Nose bridge', skin, [0, .32, .50], [.059, .187, .095]);
oval(head, 'Nose tip', skin, [0, .16, .573], [.079, .057, .065]);

// The front facial surface surrounds a real mouth opening and shares its rim.
const segments = 96;
function surface(name, rows, pointFor, surfaceMaterial) {
  const points = [];
  const indices = [];
  for (let row = 0; row <= rows; row++) {
    for (let i = 0; i <= segments; i++) {
      points.push(...pointFor(i / segments * Math.PI * 2, row / rows, null));
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < segments; i++) {
      const a = row * (segments + 1) + i;
      const b = a + segments + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return morphPart(name, geometry, surfaceMaterial, (_xyz, target, i) => {
    const row = Math.floor(i / (segments + 1));
    const angle = (i % (segments + 1)) / segments * Math.PI * 2;
    return pointFor(angle, row / rows, target);
  });
}

surface('Face and jaw', 28, (angle, distance, target) => {
  const rim = lipPoint(angle, 1, target);
  const neutralRim = lipPoint(angle, 1, null);
  const sin = Math.sin(angle);
  const y = .30 + sin * .86;
  const taper = sin < 0 ? 1 + .26 * sin : 1;
  const edge = [Math.cos(angle) * .61 * taper, y, 0];
  const x = THREE.MathUtils.lerp(neutralRim[0], edge[0], distance);
  const faceY = THREE.MathUtils.lerp(neutralRim[1], edge[1], distance);
  const normalizedY = (faceY - .30) / .86;
  const localTaper = normalizedY < 0 ? 1 + .26 * normalizedY : 1;
  const inside = Math.max(0, 1 - (x / (.61 * localTaper)) ** 2 - normalizedY ** 2);
  const sphereZ = .50 * Math.sqrt(inside);
  const rimSphereZ = .50 * Math.sqrt(Math.max(0,
    1 - (neutralRim[0] / (.61 * (1 + .26 * Math.min(0, (neutralRim[1] - .30) / .86)))) ** 2
    - ((neutralRim[1] - .30) / .86) ** 2));
  const neutral = [x, faceY, sphereZ + (neutralRim[2] - rimSphereZ) * (1 - distance) ** 4];
  const deformed = facePoint(neutral, target);
  const deformedRim = facePoint(neutralRim, target);
  const weight = (1 - distance) ** 3;
  return deformed.map((value, axis) => value + (rim[axis] - deformedRim[axis]) * weight);
}, skin);

surface('Lips', 4, (angle, ring, target) => lipPoint(angle, ring, target), lips);
surface('Mouth interior', 8, (angle, depth, target) => {
  const boundary = lipPoint(angle, 0, target);
  const top = lipPoint(Math.PI / 2, 0, target);
  const bottom = lipPoint(Math.PI * 1.5, 0, target);
  const center = [0, (top[1] + bottom[1]) / 2, .335];
  return boundary.map((value, axis) =>
    THREE.MathUtils.lerp(value, center[axis], axis === 2 ? Math.sqrt(depth) : depth));
}, dark);

// Teeth retain their shape. The lower dental arch follows the same hinge as the jaw.
for (const lower of [false, true]) {
  for (let tooth = 0; tooth < 8; tooth++) {
    const x = (tooth - 3.5) * .031;
    const height = lower ? .025 : .032;
    const y = lower ? mouthY - .032 : mouthY + .014;
    const geometry = new THREE.BoxGeometry(.030, height, .022, 1, 1, 1);
    geometry.translate(x, y, .432 - x * x * .9);
    morphPart(lower ? 'Lower tooth' : 'Upper tooth', geometry, white,
      (xyz, target) => teethPoint(xyz, target, lower));
  }
}

// Layered curls follow the side and back of the head, with a loose strand at the forehead.
for (let row = 0; row < 7; row++) {
  for (let i = 0; i < 15; i++) {
    const angle = .76 + i / 14 * (2 * Math.PI - 1.52);
    const y = .91 - row * .16;
    const radius = .60 - Math.max(0, y - .72) * .15;
    oval(head, 'Hair curl', hair, [Math.sin(angle) * radius, y, Math.cos(angle) * .48 - .075],
      [.09 + .008 * Math.sin(i * 3), .13, .095]);
  }
}
curve(head, 'Forehead curl', hair, [[-.32, .96, .34], [-.36, .80, .43], [-.24, .69, .48], [-.27, .57, .48], [-.21, .53, .47]], .028);
curve(head, 'Loose curl', hair, [[.35, .89, .38], [.40, .72, .40], [.37, .57, .43], [.42, .46, .39]], .022);

const fedora = new THREE.Group();
fedora.position.set(0, 1.03, -.075);
fedora.rotation.z = -.095;
fedora.rotation.x = -.10;
head.add(fedora);
oval(fedora, 'Fedora brim', hat, [0, 0, 0], [.91, .046, .70]);
const crown = new THREE.CylinderGeometry(.50, .58, .43, 64);
mesh(fedora, 'Fedora crown', crown, hat, [0, .235, -.03], [1, 1, .84]);
mesh(fedora, 'Fedora ribbon', new THREE.CylinderGeometry(.573, .58, .10, 64), ribbon, [0, .066, -.03], [1, 1, .84]);
oval(fedora, 'Crown top', hat, [0, .449, -.03], [.50, .025, .42]);
curve(fedora, 'Crown crease', ribbon, [[0, .473, -.30], [0, .469, -.02], [0, .473, .26]], .012);

await exportGlb(model, new URL('../public/performer.glb', import.meta.url));
