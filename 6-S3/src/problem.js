// Six points on the three-sphere S^3 in R^4. The harmonic energy, the sum of 1/|x - y|^2
// over all pairs, has exactly two minimizers, both with the energy 13/2:
//   A  two opposite points together with a regular tetrahedron on the great two-sphere
//      of the orthogonal hyperplane,
//   B  two equilateral triangles on the great circles of two orthogonal planes.
// See https://github.com/lukasliehr/Harmonic-Energy-6-Points-S3.
// The page shows both. There is no competitor. The unit of the energy line is the excess
// 1/4 of the regular octahedron on a great two-sphere, the next equilibrium above them.

import { closeness, determinant, orthonormalize } from '../../shared/chart.js';
import { polygonPose, polygons, quarter } from '../../shared/circles.js';

// The first group is drawn in blue, the second in green.
const GROUPS_A = [0, 0, 1, 1, 1, 1];     // the pair, then the tetrahedron
const GROUPS_B = [0, 0, 0, 1, 1, 1];     // the two triangles

const E1 = [1, 0, 0, 0], E2 = [0, 1, 0, 0], E3 = [0, 0, 1, 0], E4 = [0, 0, 0, 1];
const combine = (...terms) => [0, 1, 2, 3].map((k) => terms.reduce((sum, [factor, v]) => sum + factor * v[k], 0));

/**
 * The frame of the picture for the position t of the bar, see shared/circles.js. The
 * centre of the picture moves along a quarter of a great circle from E3 (t = 0) to E1
 * (t = 1). Both minimizers are placed so that the part in blue is drawn as it is at the
 * left end of the bar, and the part in green at the right end.
 */
export const frame = quarter(E1, E2, E3, E4);

/**
 * B: the triangle in blue in the plane of the first two coordinates with a point at E1,
 * the triangle in green in the plane of the last two with a point at E3. So at t = 0 the
 * centre of the picture is a point of the green triangle and the blue one is regular on
 * a circle of radius 1/2, and at t = 1 it is the other way round.
 */
export const B = polygons(3, 3);

// The way of the centre, continued by this angle, ends at a point of the pair of A. So
// the centre comes close to that point, but does not reach it: the point opposite to the
// centre has no place in the picture, and here it would be the other point of the pair.
const TILT = (2 * Math.PI) / 180;
const POLE = combine([Math.cos(TILT), E1], [-Math.sin(TILT), E3]);
const APEX = combine([Math.cos(TILT), E3], [Math.sin(TILT), E1]);
const BASE = [0, 1, 2].map((k) => {
  const angle = (2 * Math.PI * k) / 3;
  return combine([-1 / 3, APEX], [(Math.sqrt(8) / 3) * Math.cos(angle), E2], [(Math.sqrt(8) / 3) * Math.sin(angle), E4]);
});

/**
 * A: the pair is POLE and its opposite point. The tetrahedron has the vertex APEX, which
 * lies on the way of the centre, and three more around it. In the picture the pair and
 * APEX lie on the vertical axis, and the three other vertices are a triangle around it.
 *   t = 0    the centre is almost APEX. The pair is drawn as it is: two points at the
 *            distance 1/2 below and above the centre. The great two-sphere of the
 *            tetrahedron is the horizontal plane through the centre.
 *   t = 1    the centre is almost POLE. The tetrahedron is drawn as it is, almost: on a
 *            sphere of radius 1/2 around the centre. The other point of the pair lies at
 *            the top of the boundary, which as a whole is one point of the three-sphere.
 */
export const A = Float64Array.from([POLE, POLE.map((x) => -x), APEX, ...BASE].flat());

const dot = (Y, i, j) => Y[4 * i] * Y[4 * j] + Y[4 * i + 1] * Y[4 * j + 1] + Y[4 * i + 2] * Y[4 * j + 2] + Y[4 * i + 3] * Y[4 * j + 3];
const near = (x, y) => Math.abs(x - y) < 0.05;
const INDICES = [0, 1, 2, 3, 4, 5];

/** The colouring of a copy Y of A, or null: two opposite points, and four more with the inner products -1/3. */
function detectA(Y) {
  const pairs = INDICES.flatMap((i) => INDICES.filter((j) => j > i && near(dot(Y, i, j), -1)).map((j) => [i, j]));
  if (pairs.length !== 1) return null;
  const [pair] = pairs, rest = INDICES.filter((i) => !pair.includes(i));
  const fits = rest.every((i) => near(dot(Y, i, pair[0]), 0) && rest.every((j) => j === i || near(dot(Y, i, j), -1 / 3)));
  return fits ? INDICES.map((i) => (pair.includes(i) ? 0 : 1)) : null;
}

/**
 * The colouring of a copy Y of B, or null: two triples with the inner products -1/2 that
 * are orthogonal to each other. Of the two ways to colour them, it is the one that
 * agrees more with the colouring current.
 */
function detectB(Y, current) {
  const first = [0, ...INDICES.filter((j) => j > 0 && near(dot(Y, 0, j), -1 / 2))];
  if (first.length !== 3) return null;
  const side = INDICES.map((i) => (first.includes(i) ? 0 : 1));
  const fits = INDICES.every((i) => INDICES.every((j) => j === i || near(dot(Y, i, j), side[i] === side[j] ? -1 / 2 : 0)));
  if (!fits) return null;
  const agreement = side.filter((g, i) => g === current?.[i]).length;
  const other = side.map((g) => 1 - g), otherAgreement = other.filter((g, i) => g === current?.[i]).length;
  return otherAgreement > agreement ? other : side;
}

/** The colouring of a copy Y of one of the two minimizers, or null if Y is no copy. */
const detectGroups = (Y, current) => detectA(Y) ?? detectB(Y, current);

/** The number of the minimizer with this colouring: 0 for A, 1 for B. */
const shapeOf = (groups) => (groups.filter((g) => g === 0).length === 2 ? 0 : 1);

const PERMUTATIONS = [0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].flatMap((b) => [0, 1, 2, 3].flatMap((c) => [0, 1, 2, 3]
  .filter((d) => new Set([a, b, c, d]).size === 4).map((d) => [a, b, c, d]))));

/**
 * A motion U of S^3 that maps A onto its copy Y, whose colouring is groups. There are
 * 48 of them: the pair can be exchanged, and the vertices of the tetrahedron can be
 * permuted. The result is the one that is closest to the motion W and has the same
 * determinant, as in polygonPose.
 */
function poseA(Y, groups, W) {
  const pair = INDICES.filter((i) => groups[i] === 0), tetrahedron = INDICES.filter((i) => groups[i] === 1);
  const vertices = [APEX, ...BASE];
  const sign = Math.sign(determinant(W));
  let best = null, bestScore = -Infinity;
  for (const [first, second] of [pair, [pair[1], pair[0]]]) {
    for (const order of PERMUTATIONS) {
      // U is the sum of (image of a point) (dual vector of the point)^T. The dual vectors
      // are POLE / 2 and -POLE / 2 for the pair, and 3/4 of the vertex for the tetrahedron.
      const U = new Float64Array(16);
      const add = (i, factor, v) => {
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) U[4 * r + c] += factor * Y[4 * i + r] * v[c];
      };
      add(first, 1 / 2, POLE);
      add(second, -1 / 2, POLE);
      order.forEach((to, k) => add(tetrahedron[to], 3 / 4, vertices[k]));
      orthonormalize(U);
      if (Math.sign(determinant(U)) !== sign) continue;
      const score = closeness(W, U);
      if (score > bestScore) { bestScore = score; best = U; }
    }
  }
  return best;
}

/** A motion of S^3 that maps the minimizer with the number shape onto its copy Y. */
const pose = (Y, groups, W, shape) => (shape === 0 ? poseA(Y, groups, W) : polygonPose(3, 3, Y, groups, W));

export const problem = {
  n: 6,
  dim: 4,
  // The theorem is about the harmonic energy, which is the Riesz energy with s = 2.
  exponent: { fixed: 2 },
  energyName: 'Harmonic energy',
  groupColors: ['--upper', '--lower'],
  pointRadius: 0.045,
  // In A the edges of the tetrahedron have the length 1.63 and the 8 pairs of a point of
  // the pair with a vertex 1.41. In B the sides of the triangles have the length 1.73
  // and the 9 pairs across 1.41. Opposite points, at the distance 2, get no line: there
  // is no shortest arc between them.
  lines: { near: 1.78, far: 1.88 },
  // Lines between points of different groups are drawn thinner by this factor.
  crossWeight: 0.3,
  randomSeparation: 0.35,

  // Both minimizers. The first one is what the page and the overview show at the start.
  minimizers: [
    { make: () => A.slice(), groups: GROUPS_A },
    { make: () => B.slice(), groups: GROUPS_B },
  ],
  minimizer: () => A.slice(),
  minimizerGroups: GROUPS_A,
  shapeOf,
  detectGroups,
  pose,
  // The excess of the regular octahedron on a great two-sphere, whose energy is 27/4.
  excessScale: 1 / 4,

  // The bar that turns the three-sphere, with the positions at which it clicks into place
  // and their names for each of the two minimizers.
  view: {
    initial: 0.5,
    marks: [0, 0.5, 1],
    frame,
    labels: [['Pair', 'Both', 'Tetrahedron'], ['Triangle', 'Linked', 'Triangle']],
  },
};
