// Checks the numerics for ten points on the three-sphere against the theorem of
// https://github.com/lukasliehr/Harmonic-Energy-10-Points-S3. Run with: npm test
import assert from 'node:assert/strict';
import { space } from '../../shared/math.js';
import { IDENTITY, arc, between, closeness, determinant, image, inverse, orthonormalize, transform } from '../../shared/chart.js';
import { EDGES, P, Q, SIMPLEX, frame, problem } from '../src/problem.js';

const S3 = space(4);
const close = (x, y, tol, what) => assert.ok(Math.abs(x - y) <= tol, `${what}: ${x} vs ${y}`);
const F = new Float64Array(40);
const INDICES = [...Array(10).keys()];
const [groupsP, groupsQ] = problem.minimizers.map((minimizer) => minimizer.groups);
const dot = (Y, i, j) => [0, 1, 2, 3].reduce((sum, k) => sum + Y[4 * i + k] * Y[4 * j + k], 0);
const degrees = (x) => (Math.acos(Math.max(-1, Math.min(1, x))) * 180) / Math.PI;

// Both minimizers have the energy 45/2 and are critical points on the sphere.
for (const [name, X] of [['P', P], ['Q', Q]]) {
  close(S3.energy(X, 2), 45 / 2, 1e-13, `E(${name})`);
  assert.ok(S3.forces(X, 2, F) < 1e-13, `${name} is a critical point`);
  for (const i of INDICES) close(Math.hypot(...X.subarray(4 * i, 4 * i + 4)), 1, 1e-15, `norm of point ${i} of ${name}`);
}
assert.deepEqual(Array.from(problem.minimizer()), Array.from(P));
assert.deepEqual(problem.minimizerGroups, groupsP);

// The simplex is regular with the centre 0.
for (let i = 0; i < 5; i++) {
  for (let j = 0; j < 5; j++) {
    close(SIMPLEX[i].reduce((sum, x, k) => sum + x * SIMPLEX[j][k], 0), i === j ? 1 : -1 / 4, 1e-15, 'the simplex');
  }
}
// P: the inner product is 1/6 if the edges have a common vertex, and -2/3 otherwise. The
// second kind are the 15 edges of the Petersen graph, three at each point.
const common = (i, j) => EDGES[i].some((v) => EDGES[j].includes(v));
for (const i of INDICES) {
  for (const j of INDICES) if (j > i) close(dot(P, i, j), common(i, j) ? 1 / 6 : -2 / 3, 1e-14, 'inner products of P');
  assert.equal(INDICES.filter((j) => j !== i && !common(i, j)).length, 3);
}
// The points in green are those of the four edges at the vertex 0.
assert.deepEqual(groupsP, EDGES.map((edge) => (edge.includes(0) ? 1 : 0)));
// Q: two regular pentagons in orthogonal planes.
for (const i of INDICES) {
  for (const j of INDICES) {
    if (j <= i) continue;
    const apart = Math.min((j - i) % 5, (i - j + 10) % 5);
    close(dot(Q, i, j), groupsQ[i] !== groupsQ[j] ? 0 : Math.cos((2 * Math.PI * apart) / 5), 1e-14, 'inner products of Q');
  }
}
// P has 30 pairs of nearest neighbours, Q has 10 sides and 25 pairs across. No other pair gets a line.
const drawnP = S3.lines(P, problem.lines), drawnQ = S3.lines(Q, problem.lines);
assert.equal(drawnP.length, 30);
assert.ok(drawnP.every(([i, j]) => common(i, j)));
assert.equal(drawnQ.length, 35);
assert.ok([...drawnP, ...drawnQ].every((line) => line[2] === 1));

// The unit of the energy line: a simplex with the opposite simplex, a critical point with the energy 271/12.
const twoSimplices = Float64Array.from([...SIMPLEX, ...SIMPLEX.map((v) => v.map((x) => -x))].flat());
close(S3.energy(twoSimplices, 2), 271 / 12, 1e-13, 'energy of the two simplices');
close(S3.energy(twoSimplices, 2) - 45 / 2, problem.excessScale, 1e-13, 'excess of the two simplices');
assert.ok(S3.forces(twoSimplices, 2, F) < 1e-13, 'the two simplices are a critical point');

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
  const Y = S3.randomConfiguration(10), places = image(Y, f), back = new Float64Array(4);
  for (const i of INDICES) {
    inverse(places[3 * i], places[3 * i + 1], places[3 * i + 2], f, back);
    for (let k = 0; k < 4; k++) close(back[k], Y[4 * i + k], 1e-9, `inverse of the picture at t=${t}`);
  }
}

const places = (X, t) => {
  const picture = image(X, frame(t));
  return INDICES.map((i) => [picture[3 * i], picture[3 * i + 1], picture[3 * i + 2]]);
};
const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const sorted = (list) => list.slice().sort((a, b) => a - b);

// P in the middle of the bar: a regular tetrahedron inside a regular octahedron, both
// around the centre of the picture.
{
  const picture = places(P, 0.5);
  const inner = Math.acos(Math.sqrt(3 / 8)) / Math.PI, outer = Math.acos(-1 / Math.sqrt(6)) / Math.PI;
  close(inner, 0.29, 0.001, 'radius of the tetrahedron');
  close(outer, 0.634, 0.001, 'radius of the octahedron');
  for (const i of INDICES) close(Math.hypot(...picture[i]), groupsP[i] === 1 ? inner : outer, 1e-14, 'radius in the picture');
  for (const i of INDICES) {
    for (const j of INDICES) {
      if (j <= i || groupsP[i] !== groupsP[j]) continue;
      const side = groupsP[i] === 1 ? inner * Math.sqrt(8 / 3) : common(i, j) ? outer * Math.SQRT2 : 2 * outer;
      close(gap(picture[i], picture[j]), side, 1e-14, 'the two bodies are regular');
    }
  }
  // The points 14 and 23 are the vertices of the octahedron on the vertical axis.
  for (const i of [6, 7]) close(Math.hypot(picture[i][0], picture[i][1]), 0, 1e-14, 'on the axis');
  assert.ok(picture[6][2] * picture[7][2] < 0);
}
// The two ends of the bar give the same picture of P, and no point comes near the boundary.
{
  const distances = (t) => {
    const picture = places(P, t);
    return sorted(INDICES.flatMap((i) => INDICES.filter((j) => j > i).map((j) => gap(picture[i], picture[j]))));
  };
  const left = distances(0), right = distances(1);
  left.forEach((d, k) => close(d, right[k], 1e-13, 'the ends of the bar'));
  for (let t = 0; t <= 1; t += 0.01) for (const p of places(P, t)) assert.ok(Math.hypot(...p) < 0.885);
}
// Q at the left end of the bar: the blue pentagon is regular on the circle of radius 1/2,
// the green one is five points with equal gaps on a line through the centre. At the
// right end it is the other way round.
for (const [t, regular, onLine] of [[0, [0, 1, 2, 3, 4], [5, 6, 7, 8, 9]], [1, [5, 6, 7, 8, 9], [0, 1, 2, 3, 4]]]) {
  const picture = places(Q, t);
  for (const i of regular) close(Math.hypot(...picture[i]), 0.5, 1e-14, 'radius of the pentagon');
  sorted(regular.flatMap((i) => regular.filter((j) => j > i).map((j) => gap(picture[i], picture[j]))))
    .forEach((d, k) => close(d, Math.sin(Math.PI * (k < 5 ? 1 : 2) / 5), 1e-14, 'sides and diagonals in the picture'));
  sorted(onLine.map((i) => Math.hypot(...picture[i]))).forEach((r, k) => close(r, [0, 0.4, 0.4, 0.8, 0.8][k], 1e-14, 'the pentagon on its line'));
}
// In the middle no point of Q comes near the boundary of the ball.
for (const p of places(Q, 0.5)) assert.ok(Math.hypot(...p) < 0.7);

// The way from P to Q: every point goes 40.9 degrees to a point of its own, those of the
// edges i, i + 1 to the blue pentagon and those of the edges i, i + 2 to the green one,
// and the energy rises by 0.04 at most.
{
  const match = S3.bestMatching(P, Q), to = new Float64Array(40), Y = new Float64Array(40);
  const way = Math.cos(Math.atan(2 * Math.cos((2 * Math.PI) / 5) / (2 * Math.cos(Math.PI / 5)))) * Math.cos(Math.PI / 5);
  close(degrees(way), 40.9, 0.01, 'the length of the way');
  for (const i of INDICES) {
    to.set(Q.subarray(4 * match[i], 4 * match[i] + 4), 4 * i);
    close([0, 1, 2, 3].reduce((sum, k) => sum + P[4 * i + k] * to[4 * i + k], 0), way, 1e-14, 'every point goes the same way');
    const [a, b] = EDGES[i];
    assert.equal(groupsQ[match[i]], (b - a) % 5 === 1 || (b - a) % 5 === 4 ? 0 : 1);
  }
  let top = 0;
  for (let u = 0; u <= 1; u += 0.01) {
    S3.slerpConfiguration(P, to, u, Y);
    top = Math.max(top, S3.energy(Y, 2) - 45 / 2);
  }
  assert.ok(top > 0.03 && top < 0.041, `the energy on the way: ${top}`);
}

// Arcs are drawn in steps that are short in the picture.
for (const [X, drawn] of [[P, drawnP], [Q, drawnQ]]) {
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
assert.deepEqual(problem.detectGroups(P), groupsP);
assert.deepEqual(problem.detectGroups(Q), groupsQ);
assert.equal(problem.detectGroups(twoSimplices), null);
assert.equal(problem.detectGroups(S3.randomConfiguration(10)), null);
assert.equal(problem.shapeOf(groupsP), 0);
assert.equal(problem.shapeOf(groupsQ), 1);
/** Whether a colouring of a copy Y of the minimizer with the number shape is one of its colourings. */
const valid = (Y, groups, shape) => {
  const green = INDICES.filter((i) => groups[i] === 1), blue = INDICES.filter((i) => groups[i] === 0);
  if (shape === 0) return green.length === 4 && green.every((i) => green.every((j) => j === i || Math.abs(dot(Y, i, j) - 1 / 6) < 1e-9));
  return green.length === 5 && green.every((i) => blue.every((j) => Math.abs(dot(Y, i, j)) < 1e-9));
};
for (const [shape, X] of [[0, P], [1, Q]]) {
  const own = problem.minimizers[shape].groups;
  const same = problem.pose(X, own, IDENTITY, shape);
  close(closeness(same, IDENTITY), 4, 1e-12, 'the pose of a minimizer itself is the identity');
  for (let trial = 0; trial < 20; trial++) {
    // A random motion, also with determinant -1, and a relabelling.
    const R = orthonormalize(Float64Array.from({ length: 16 }, () => Math.random() - 0.5));
    const order = INDICES.slice().sort(() => Math.random() - 0.5);
    const moved = transform(R, X), Y = new Float64Array(40);
    order.forEach((from, to) => Y.set(moved.subarray(4 * from, 4 * from + 4), 4 * to));
    // Seen from the motion itself, the colouring is the one that the motion carries along.
    const carried = order.map((from) => own[from]);
    assert.deepEqual(problem.detectGroups(Y, null, R), carried);
    close(closeness(problem.pose(Y, carried, R, shape), R), 4, 1e-9, 'the pose that is closest to the motion is the motion');
    // Seen from the identity, it is one of the colourings of the copy.
    const groups = problem.detectGroups(Y, null);
    assert.ok(valid(Y, groups, shape), 'a colouring of the copy');
    assert.equal(problem.shapeOf(groups), shape);
    const U = problem.pose(Y, groups, IDENTITY, shape);
    assert.ok(determinant(U) > 0.999, 'the pose has the determinant of the identity');
    // U maps the minimizer onto Y, and each part onto the part of the same colour.
    const copy = transform(U, X), match = S3.bestMatching(copy, Y);
    for (const i of INDICES) {
      assert.equal(groups[match[i]], own[i]);
      for (let k = 0; k < 4; k++) close(copy[4 * i + k], Y[4 * match[i] + k], 1e-9, 'pose');
    }
    // The way from the identity to U consists of motions.
    const half = between(IDENTITY, U, 0.5);
    close(S3.energy(transform(half, X), 2), 45 / 2, 1e-12, 'a motion keeps the energy');
  }
}

// The relaxation of the page, from random starts and from the two disturbed simplices:
// the flow lowers the energy at every step and ends at a copy of one of the two minimizers.
const fRef = S3.referenceForce(P, 2);
let worstIncrease = 0, worstExcess = 0, mostSteps = 0;
const ends = [0, 0];
for (let trial = 0; trial < 40; trial++) {
  const Y = trial === 0 ? twoSimplices.slice() : S3.randomConfiguration(10, problem.randomSeparation);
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
    if (S3.energy(Y, 2) - 22.5 <= 1e-8) break;
    S3.perturb(Y, 2e-3);
  }
  worstExcess = Math.max(worstExcess, Math.abs(S3.energy(Y, 2) - 22.5));
  mostSteps = Math.max(mostSteps, steps);
  const groups = problem.detectGroups(Y, null);
  assert.ok(groups, 'the end of the relaxation is a copy of a minimizer');
  const shape = problem.shapeOf(groups), X = problem.minimizers[shape].make();
  ends[shape]++;
  // Its pose is a motion, and it carries the minimizer close to the relaxed points.
  const U = problem.pose(Y, groups, IDENTITY, shape), copy = transform(U, X), match = S3.bestMatching(copy, Y);
  close(S3.energy(copy, 2), 45 / 2, 1e-12, 'the pose is a motion');
  for (const i of INDICES) {
    for (let k = 0; k < 4; k++) close(copy[4 * i + k], Y[4 * match[i] + k], 0.05, 'the pose fits the relaxed points');
  }
}
console.table([{ n: 10, mostSteps, worstIncrease: worstIncrease.toExponential(1), worstExcess: worstExcess.toExponential(2), endsAtP: ends[0], endsAtQ: ends[1] }]);
assert.ok(worstIncrease <= 1e-12, 'flow steps lower the energy');
assert.ok(worstExcess <= 1e-8, 'the relaxation finds a minimizer');
assert.ok(ends[0] > 0 && ends[1] > 0, 'both minimizers are reached');
console.log('10-S3: all checks passed');
