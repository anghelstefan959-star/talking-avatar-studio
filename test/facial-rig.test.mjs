import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lipPoint, morphTargets, rotateJaw, teethPoint } from '../scripts/facial-rig.mjs';

test('lower dental arch follows the jaw hinge while upper teeth remain fixed', () => {
  const upper = [.08, -.12, .43];
  const lower = [.08, -.17, .43];
  assert.deepEqual(teethPoint(upper, 'jawOpen', false), upper);
  assert.deepEqual(teethPoint(lower, 'jawOpen', true), rotateJaw(lower, 1));
  const opened = rotateJaw(lower, 1);
  assert(opened[1] < lower[1]);
  assert(opened[2] < lower[2]);
  const radius = ([, y, z]) => Math.hypot(y - .17, z + .075);
  assert(Math.abs(radius(opened) - radius(lower)) < 1e-10);
});

test('bilabial closure seals the center without inverting the lips', () => {
  const top = lipPoint(Math.PI / 2, 0, 'mouthClose');
  const bottom = lipPoint(Math.PI * 1.5, 0, 'mouthClose');
  assert(top[1] > bottom[1]);
  assert(top[1] - bottom[1] < .001);
  const openTop = lipPoint(Math.PI / 2, 0, 'jawOpen');
  const openBottom = lipPoint(Math.PI * 1.5, 0, 'jawOpen');
  assert(openTop[1] - openBottom[1] > .1);
});

test('mouth corners join and lip thickness survives all morph targets', () => {
  for (const target of morphTargets) {
    const nearTop = lipPoint(1e-9, 0, target);
    const nearBottom = lipPoint(2 * Math.PI - 1e-9, 0, target);
    assert(Math.hypot(...nearTop.map((v, i) => v - nearBottom[i])) < .00001);
    for (const angle of [Math.PI / 2, Math.PI * 1.5]) {
      const inside = lipPoint(angle, 0, target);
      const outside = lipPoint(angle, 1, target);
      const thickness = Math.hypot(...inside.map((v, i) => v - outside[i]));
      assert(thickness > .01 && thickness < .05, target + ' lip thickness');
    }
  }
});
