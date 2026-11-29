// Checks the numerics for six points on the three-sphere against the theorem of
// https://github.com/lukasliehr/Harmonic-Energy-6-Points-S3. Run with: npm test
import assert from 'node:assert/strict';
import { space } from '../../shared/math.js';
import { IDENTITY, arc, between, closeness, determinant, image, inverse, orthonormalize, transform } from '../../shared/chart.js';
import { A, B, frame, problem } from '../src/problem.js';

const S3 = space(4);
const close = (x, y, tol, what) => assert.ok(Math.abs(x - y) <= tol, `${what}: ${x} vs ${y}`);
const F = new Float64Array(24);
const [groupsA, groupsB] = problem.minimizers.map((minimizer) => minimizer.groups);
const dot = (Y, i, j) => [0, 1, 2, 3].reduce((sum, k) => sum + Y[4 * i + k] * Y[4 * j + k], 0);

// Both minimizers have the energy 13/2 and are critical points on the sphere.
for (const [name, X] of [['A', A], ['B', B]]) {
  close(S3.energy(X, 2), 13 / 2, 1e-13, `E(${name})`);
  assert.ok(S3.forces(X, 2, F) < 1e-13, `${name} is a critical point`);
  for (let i = 0; i < 6; i++) close(Math.hypot(...X.subarray(4 * i, 4 * i + 4)), 1, 1e-15, `norm of point ${i} of ${name}`);
}
assert.deepEqual(Array.from(problem.minimizer()), Array.from(A));
assert.deepEqual(problem.minimizerGroups, groupsA);

// A: two opposite points and a regular tetrahedron in the hyperplane orthogonal to them.
close(dot(A, 0, 1), -1, 1e-14, 'the pair');
for (let i = 2; i < 6; i++) {
  close(dot(A, 0, i), 0, 1e-14, 'the tetrahedron is orthogonal to the pair');
  for (let j = i + 1; j < 6; j++) close(dot(A, i, j), -1 / 3, 1e-14, 'the tetrahedron is regular');
}
// B: two equilateral triangles in orthogonal planes.
for (let i = 0; i < 6; i++) {
  for (let j = i + 1; j < 6; j++) close(dot(B, i, j), groupsB[i] === groupsB[j] ? -1 / 2 : 0, 1e-14, 'the triangles');
}
// A has 6 edges and 8 pairs across, B has 6 sides and 9 pairs across. The pair of A gets no line.
const drawnA = S3.lines(A, problem.lines), drawnB = S3.lines(B, problem.lines);
assert.equal(drawnA.length, 14);
assert.equal(drawnB.length, 15);
assert.ok([...drawnA, ...drawnB].every((line) => line[2] === 1));

// The unit of the energy line: the octahedron on a great two-sphere, a critical point with the energy 27/4.
const octahedron = Float64Array.from([1, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, -1, 0]);
close(S3.energy(octahedron, 2) - 13 / 2, problem.excessScale, 1e-13, 'excess of the octahedron');
assert.ok(S3.forces(octahedron, 2, F) < 1e-13, 'the octahedron is a critical point');

// The frames of the picture are orthonormal, and the picture can be inverted.
for (const t of [0, 0.25, 0.5, 0.8, 1]) {
  const f = frame(t);
  for (let a = 0; a < 4; a++) {
    for (let b = 0; b < 4; b++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += f[4 * a + k] * f[4 * b + k];
      close(sum, a === b ? 1 : 0, 1e-14, `frame(${t}) vectors ${a}, ${b}`);
    }
  }
  const Y = S3.randomConfiguration(6), P = image(Y, f), back = new Float64Array(4);
  for (let i = 0; i < 6; i++) {
    inverse(P[3 * i], P[3 * i + 1], P[3 * i + 2], f, back);
    for (let k = 0; k < 4; k++) close(back[k], Y[4 * i + k], 1e-9, `inverse of the picture at t=${t}`);
  }
}

const places = (X, t) => {
  const P = image(X, frame(t));
  return [0, 1, 2, 3, 4, 5].map((i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]]);
};
const TILT = 2 / 180;                    // the angle by which A is turned, as a share of pi

// B at the left end of the bar: the blue triangle is regular on the circle of radius 1/2,
// the green one is three points with equal gaps on a line through the centre. At the
// right end it is the other way round.
for (const [t, regular, onLine] of [[0, [0, 1, 2], [3, 4, 5]], [1, [3, 4, 5], [0, 1, 2]]]) {
  const P = places(B, t);
  for (const i of regular) {
    close(Math.hypot(...P[i]), 0.5, 1e-14, 'radius of the triangle');
    for (const j of regular) if (j !== i) close(Math.hypot(...P[i].map((x, c) => x - P[j][c])), Math.sqrt(3) / 2, 1e-14, 'side in the picture');
  }
  const radii = onLine.map((i) => Math.hypot(...P[i])).sort((a, b) => a - b);
  [0, 2 / 3, 2 / 3].forEach((r, k) => close(radii[k], r, 1e-14, 'the triangle on its line'));
}
// A: the pair and the first vertex of the tetrahedron lie on the vertical axis for every
// position of the bar, the pair always at the distance 1 from each other.
for (const t of [0, 0.3, 0.5, 1]) {
  const P = places(A, t);
  for (const i of [0, 1, 2]) close(Math.hypot(P[i][0], P[i][1]), 0, 1e-12, 'on the axis');
  close(P[1][2] - P[0][2], 1, 1e-12, 'the pair in the picture');
  close(P[0][2], -(0.5 + TILT - t / 2), 1e-12, 'height of the first point of the pair');
  // The three other vertices are a horizontal equilateral triangle around the axis.
  for (const i of [3, 4, 5]) {
    close(P[i][2], P[3][2], 1e-12, 'the base is horizontal');
    close(Math.hypot(P[i][0], P[i][1]), Math.hypot(P[3][0], P[3][1]), 1e-12, 'the base is centred');
  }
}
// At the left end the pair is drawn as it is, up to the turn of A.
{
  const P = places(A, 0);
  close(P[0][2], -0.5 - TILT, 1e-12, 'lower point of the pair');
  close(P[1][2], 0.5 - TILT, 1e-12, 'upper point of the pair');
  for (const i of [3, 4, 5]) assert.ok(Math.abs(P[i][2]) < 0.01, 'the two-sphere of the tetrahedron is almost a plane');
}
// At the right end the tetrahedron is almost regular on the sphere of radius 1/2, and the
// far point of the pair is almost on the boundary.
{
  const P = places(A, 1);
  for (const i of [2, 3, 4, 5]) close(Math.hypot(...P[i]), 0.5, 0.012, 'radius of the tetrahedron');
  for (let i = 2; i < 6; i++) {
    for (let j = i + 1; j < 6; j++) close(Math.hypot(...P[i].map((x, c) => x - P[j][c])), Math.sqrt(8 / 3) / 2, 0.02, 'edge in the picture');
  }
  close(Math.hypot(...P[0]), TILT, 1e-12, 'the near point of the pair');
  close(Math.hypot(...P[1]), 1 - TILT, 1e-12, 'the far point of the pair');
}
// In the middle no point of either minimizer comes near the boundary of the ball.
for (const X of [A, B]) for (const p of places(X, 0.5)) assert.ok(Math.hypot(...p) < 0.76);

// Arcs are drawn in steps that are short in the picture, also those that run along the
// boundary at the right end of the bar.
for (const [X, drawn] of [[A, drawnA], [B, drawnB]]) {
  for (const t of [0, 0.5, 1]) {
    for (const [i, j] of drawn) {
      for (const piece of arc(X, i, j, frame(t))) {
        for (let k = 0; k + 5 < piece.length; k += 3) {
          assert.ok(Math.hypot(piece[k + 3] - piece[k], piece[k + 4] - piece[k + 1], piece[k + 5] - piece[k + 2]) < 0.09, 'a short step');
        }
      }
    }
  }
}

// The groups and the pose of a copy of each minimizer.
assert.deepEqual(problem.detectGroups(A), groupsA);
assert.deepEqual(problem.detectGroups(B, groupsB), groupsB);
assert.deepEqual(problem.detectGroups(B, groupsB.map((g) => 1 - g)), groupsB.map((g) => 1 - g));
assert.equal(problem.detectGroups(octahedron), null);
assert.equal(problem.detectGroups(S3.randomConfiguration(6)), null);
assert.equal(problem.shapeOf(groupsA), 0);
assert.equal(problem.shapeOf(groupsB), 1);
for (const [shape, X] of [[0, A], [1, B]]) {
  const own = problem.minimizers[shape].groups;
  const same = problem.pose(X, own, IDENTITY, shape);
  close(closeness(same, IDENTITY), 4, 1e-12, 'the pose of a minimizer itself is the identity');
  for (let trial = 0; trial < 20; trial++) {
    // A random motion, also with determinant -1, and a relabelling.
    const R = orthonormalize(Float64Array.from({ length: 16 }, () => Math.random() - 0.5));
    const order = [...Array(6).keys()].sort(() => Math.random() - 0.5);
    const moved = transform(R, X), Y = new Float64Array(24);
    order.forEach((from, to) => Y.set(moved.subarray(4 * from, 4 * from + 4), 4 * to));
    const expected = order.map((from) => own[from]);
    const groups = problem.detectGroups(Y, expected);
    assert.deepEqual(groups, expected);
    assert.equal(problem.shapeOf(groups), shape);
    const U = problem.pose(Y, groups, IDENTITY, shape);
    assert.ok(determinant(U) > 0.999, 'the pose has the determinant of the identity');
    // U maps the minimizer onto Y, and each part onto the part of the same colour.
    const copy = transform(U, X), match = S3.bestMatching(copy, Y);
    for (let i = 0; i < 6; i++) {
      assert.equal(groups[match[i]], own[i]);
      for (let k = 0; k < 4; k++) close(copy[4 * i + k], Y[4 * match[i] + k], 1e-9, 'pose');
    }
    // The way from the identity to U consists of motions.
    const half = between(IDENTITY, U, 0.5);
    close(S3.energy(transform(half, X), 2), 13 / 2, 1e-12, 'a motion keeps the energy');
  }
}

// The relaxation of the page, from random starts and from the disturbed octahedron: the
// flow lowers the energy at every step and ends at a copy of one of the two minimizers.
const fRef = S3.referenceForce(A, 2);
let worstIncrease = 0, worstExcess = 0, mostSteps = 0;
const ends = [0, 0];
for (let trial = 0; trial < 60; trial++) {
  const Y = trial === 0 ? octahedron.slice() : S3.randomConfiguration(6, problem.randomSeparation);
  if (trial === 0) S3.perturb(Y, 2e-3);
  let steps = 0;
  for (let round = 0; round < 7; round++) {
    let previous = S3.energy(Y, 2, true);
    while (S3.flowStep(Y, 2, 0.01) >= 1e-4 * fRef && steps < 400000) {
      const current = S3.energy(Y, 2, true);
      worstIncrease = Math.max(worstIncrease, current - previous);
      previous = current;
      steps++;
    }
    const solver = { eta: 0.05 };
    for (let pass = 0; pass < 400; pass++) {
      const result = S3.descend(Y, 2, solver, 50);
      if (result.stalled || result.gmax < 1e-10 * fRef) break;
    }
    if (S3.energy(Y, 2) - 6.5 <= 1e-8) break;
    S3.perturb(Y, 2e-3);
  }
  worstExcess = Math.max(worstExcess, Math.abs(S3.energy(Y, 2) - 6.5));
  mostSteps = Math.max(mostSteps, steps);
  const groups = problem.detectGroups(Y, groupsA);
  assert.ok(groups, 'the end of the relaxation is a copy of a minimizer');
  const shape = problem.shapeOf(groups), X = problem.minimizers[shape].make();
  ends[shape]++;
  // Its pose is a motion, and it carries the minimizer close to the relaxed points.
  const U = problem.pose(Y, groups, IDENTITY, shape), copy = transform(U, X), match = S3.bestMatching(copy, Y);
  close(S3.energy(copy, 2), 13 / 2, 1e-12, 'the pose is a motion');
  for (let i = 0; i < 6; i++) {
    for (let k = 0; k < 4; k++) close(copy[4 * i + k], Y[4 * match[i] + k], 0.05, 'the pose fits the relaxed points');
  }
}
console.table([{ n: 6, mostSteps, worstIncrease: worstIncrease.toExponential(1), worstExcess: worstExcess.toExponential(2), endsAtA: ends[0], endsAtB: ends[1] }]);
assert.ok(worstIncrease <= 1e-12, 'flow steps lower the energy');
assert.ok(worstExcess <= 1e-8, 'the relaxation finds a minimizer');
assert.ok(ends[0] > 0 && ends[1] > 0, 'both minimizers are reached');
console.log('6-S3: all checks passed');
