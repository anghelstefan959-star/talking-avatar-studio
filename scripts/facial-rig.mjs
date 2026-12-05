export const morphTargets = [
  'jawOpen', 'mouthFunnel', 'mouthSmile', 'mouthClose',
  'mouthShrugLower', 'mouthPucker', 'mouthStretch'
];

export const mouthY = -.13;
const hingeY = .17;
const hingeZ = -.075;

function smoothstep(value, low, high) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

export function rotateJaw([x, y, z], opening) {
  const angle = .24 * opening;
  const dy = y - hingeY;
  const dz = z - hingeZ;
  return [x, hingeY + dy * Math.cos(angle) - dz * Math.sin(angle),
    hingeZ + dy * Math.sin(angle) + dz * Math.cos(angle)];
}

// Each target describes an anatomical change from the same closed neutral pose.
export function lipPoint(angle, ring, target) {
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const upper = sin >= 0;
  const center = 1 - cos * cos;
  let width = .183;
  let gap = upper ? .002 : -.002;
  let thickness = upper ? .022 : .025;
  let shift = 0;
  let forward = 0;
  let jaw = 0;

  if (target === 'jawOpen') {
    jaw = 1;
    gap = upper ? .016 : -.010;
  } else if (target === 'mouthFunnel') {
    width -= .035;
    gap = upper ? .013 : -.018;
    forward = .033;
  } else if (target === 'mouthSmile') {
    width += .044;
    shift = .025 * cos * cos;
    thickness *= .8;
  } else if (target === 'mouthClose') {
    gap = upper ? .0003 : -.0003;
    forward = .003;
  } else if (target === 'mouthShrugLower') {
    gap = upper ? .014 : .007;
    forward = upper ? 0 : .028;
    if (!upper) thickness *= 1.15;
  } else if (target === 'mouthPucker') {
    width -= .070;
    gap = upper ? .014 : -.014;
    forward = .063;
    thickness *= 1.15;
  } else if (target === 'mouthStretch') {
    width += .032;
    gap = upper ? .010 : -.015;
    thickness *= .85;
  }

  const x = cos * (width + ring * .025);
  // Preserve the vermilion thickness while opening, with a small Cupid's bow.
  const cupid = upper ? -.0035 * Math.exp(-Math.pow(cos / .24, 2)) : 0;
  let y = mouthY + sin * (Math.abs(gap) + ring * thickness) + shift + cupid * ring;
  if (!upper && target === 'mouthShrugLower') y = mouthY + center * .007 - ring * thickness * -sin;
  const bulge = Math.sin(ring * Math.PI) * .010;
  const z = .457 - x * x * .48 + center * forward + bulge;
  const point = [x, y, z];
  if (upper || !jaw) return point;
  const rotated = rotateJaw(point, jaw);
  const influence = Math.pow(-sin, .65);
  return point.map((value, axis) => value + (rotated[axis] - value) * influence);
}

export function facePoint([x, y, z], target) {
  if (target === 'jawOpen') {
    const weight = smoothstep(hingeY - y, 0, .38);
    const rotated = rotateJaw([x, y, z], 1);
    return [x, y + (rotated[1] - y) * weight, z + (rotated[2] - z) * weight];
  }
  const influence = Math.exp(-Math.pow(x / .31, 2) - Math.pow((y - mouthY) / .20, 2));
  if (target === 'mouthSmile') return [x + Math.sign(x) * .023 * influence, y + .012 * influence, z];
  if (target === 'mouthPucker' || target === 'mouthFunnel') {
    return [x * (1 - .06 * influence), y, z + .012 * influence];
  }
  return [x, y, z];
}

export function teethPoint([x, y, z], target, lower) {
  if (target === 'jawOpen' && lower) return rotateJaw([x, y, z], 1);
  return [x, y, z];
}
