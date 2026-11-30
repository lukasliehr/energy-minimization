// Ten points on the three-sphere S^3 in R^4. The harmonic energy, the sum of 1/|x - y|^2
// over all pairs, has exactly two minimizers, both with the energy 45/2:
//   P  the Petersen configuration: one point in the direction of the midpoint of every
//      edge of a regular simplex with the centre 0,
//   Q  two regular pentagons on the great circles of two orthogonal planes.
// See https://github.com/lukasliehr/Harmonic-Energy-10-Points-S3.
// The page shows both. There is no competitor. The unit of the energy line is the excess
// 1/12 of a regular simplex together with the opposite simplex, an equilibrium with the
// energy 271/12.

import { IDENTITY, closeness, determinant, orthonormalize } from '../../shared/chart.js';
import { polygonPose, polygons, quarter } from '../../shared/circles.js';

// The first group is drawn in blue, the second in green.
const GROUPS_P = [1, 1, 1, 1, 0, 0, 0, 0, 0, 0];     // the tetrahedron, then the octahedron
const GROUPS_Q = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1];     // the two pentagons

const E1 = [1, 0, 0, 0], E2 = [0, 1, 0, 0], E3 = [0, 0, 1, 0], E4 = [0, 0, 0, 1];
const turn = (k) => (2 * Math.PI * k) / 5;

/**
 * The frame of the picture for the position t of the bar, see shared/circles.js. The
 * centre of the picture moves along a quarter of a great circle from E3 (t = 0) to E1
 * (t = 1). In the middle it is the point (E1 + E3) / sqrt(2).
 */
export const frame = quarter(E1, E2, E3, E4);

/**
 * Q: the pentagon in blue in the plane of the first two coordinates with a point at E1,
 * the pentagon in green in the plane of the last two with a point at E3. So at t = 0 the
 * centre of the picture is a point of the green pentagon and the blue one is regular on
 * a circle of radius 1/2, and at t = 1 it is the other way round. In the middle the two
 * circles are two linked rings.
 */
export const Q = polygons(5, 5);

/**
 * The vertices of a regular simplex with the centre 0. The turn by 72 degrees in the
 * first plane and by 144 degrees in the second maps each vertex to the next one. The
 * vertex 0 is the centre of the picture in the middle of the bar.
 */
export const SIMPLEX = [0, 1, 2, 3, 4].map((i) => [Math.cos(turn(i)), Math.sin(turn(i)), Math.cos(turn(2 * i)), Math.sin(turn(2 * i))]
  .map((x) => x * Math.SQRT1_2));
/** The edges of the simplex: the four at the vertex 0, then the six others. */
export const EDGES = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]];

/**
 * P: the point of the edge i j is (v_i + v_j) / sqrt(3/2). Two points have the inner
 * product 1/6 if their edges have a common vertex, and -2/3 otherwise.
 *   t = 1/2  the centre is the vertex 0. The four points of the edges at this vertex
 *            have the distance 52.2 degrees from it and are a regular tetrahedron of the
 *            radius 0.29 in the picture. The six others have the distance 114.1 degrees
 *            and are a regular octahedron of the radius 0.63 around it. The points 14
 *            and 23 lie on the vertical axis.
 *   else     the same two bodies, seen from a point that is up to 45 degrees away. The
 *            two ends of the bar give the same picture, by the symmetry of P that maps
 *            the vertex i of the simplex to the vertex 2 i.
 * No point comes closer than 20.9 degrees to the point opposite to the centre.
 *
 * P and Q lie close to each other. The points of the edges i, i + 1 have the distance
 * 20.9 degrees from the circle of the blue pentagon, those of the edges i, i + 2 from
 * the circle of the green one. Each point of P has the distance 40.9 degrees from a
 * point of Q of its own, and on the straight way between them the energy rises by 0.04
 * at most. The copy of Q with a turn of 180 degrees in both planes is even closer, at
 * 20.9 degrees. It is not used, because at each end of the bar one of its points would
 * be opposite to the centre and so have no place in the picture.
 */
export const P = Float64Array.from(EDGES.flatMap(([i, j]) => SIMPLEX[i].map((x, k) => (x + SIMPLEX[j][k]) / Math.sqrt(3 / 2))));

const INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const dot = (Y, i, j) => Y[4 * i] * Y[4 * j] + Y[4 * i + 1] * Y[4 * j + 1] + Y[4 * i + 2] * Y[4 * j + 2] + Y[4 * i + 3] * Y[4 * j + 3];
const near = (x, y) => Math.abs(x - y) < 0.05;

const PERMUTATIONS = [0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].flatMap((b) => [0, 1, 2, 3].flatMap((c) => [0, 1, 2, 3]
  .filter((d) => new Set([a, b, c, d]).size === 4).map((d) => [a, b, c, d]))));

// The four points of the tetrahedron of P are a basis of R^4. These are the vectors of
// the dual basis: the inner product of DUAL[k] with the point l is 1 for k = l and 0 otherwise.
const TETRAHEDRON = [0, 1, 2, 3].map((k) => Array.from(P.subarray(4 * k, 4 * k + 4)));
const DUAL = TETRAHEDRON.map((v) => v.map((x, c) => (6 / 5) * (x - TETRAHEDRON.reduce((sum, w) => sum + w[c], 0) / 9)));

/**
 * A motion U of S^3 that maps P onto its copy Y, whose colouring is groups. There are 24
 * of them, one for each order of the four points of the tetrahedron, and each of these
 * points is the image of a point of the tetrahedron of P. The result is the one that is
 * closest to the motion W and has the same determinant, as in polygonPose.
 */
function poseP(Y, groups, W) {
  const tetrahedron = INDICES.filter((i) => groups[i] === 1);
  const sign = Math.sign(determinant(W));
  let best = null, bestScore = -Infinity;
  for (const order of PERMUTATIONS) {
    // U is the sum of (image of a point) (dual vector of the point)^T.
    const U = new Float64Array(16);
    order.forEach((to, k) => {
      const i = tetrahedron[to];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) U[4 * r + c] += Y[4 * i + r] * DUAL[k][c];
    });
    orthonormalize(U);
    if (Math.sign(determinant(U)) !== sign) continue;
    const score = closeness(W, U);
    if (score > bestScore) { bestScore = score; best = U; }
  }
  return best;
}

/** The same for Q. There are 100 of them, see polygonPose. */
const poseQ = (Y, groups, W) => polygonPose(5, 5, Y, groups, W);

/** Of several colourings of Y, the one for which the picture has to turn least: its motion is closest to W. */
const closest = (colourings, Y, W, pose) => colourings
  .map((groups) => [groups, closeness(W, pose(Y, groups, W))])
  .reduce((best, candidate) => (candidate[1] > best[1] ? candidate : best))[0];

/**
 * The colouring of a copy Y of P, or null: all inner products are 1/6 or -2/3, and the
 * points fall into a tetrahedron and an octahedron. There are five ways to do so, one
 * for each vertex of the simplex: the four points of the edges at this vertex have the
 * inner products 1/6 with each other.
 */
function detectP(Y, W) {
  const neighbours = (i, j) => near(dot(Y, i, j), 1 / 6);
  if (!INDICES.every((i) => INDICES.every((j) => j <= i || neighbours(i, j) || near(dot(Y, i, j), -2 / 3)))) return null;
  const tetrahedra = [];
  for (let a = 0; a < 10; a++) for (let b = a + 1; b < 10; b++) for (let c = b + 1; c < 10; c++) for (let d = c + 1; d < 10; d++) {
    const four = [a, b, c, d];
    if (four.every((i) => four.every((j) => j <= i || neighbours(i, j)))) tetrahedra.push(four);
  }
  if (tetrahedra.length !== 5) return null;
  return closest(tetrahedra.map((four) => INDICES.map((i) => (four.includes(i) ? 1 : 0))), Y, W, poseP);
}

const COS72 = Math.cos(turn(1)), COS144 = Math.cos(turn(2));

/**
 * The colouring of a copy Y of Q, or null: two sets of five points with the inner
 * products of a regular pentagon that are orthogonal to each other. Either of them can
 * be the blue one.
 */
function detectQ(Y, W) {
  const inPentagon = (i, j) => near(dot(Y, i, j), COS72) || near(dot(Y, i, j), COS144);
  const first = [0, ...INDICES.filter((j) => j > 0 && inPentagon(0, j))];
  if (first.length !== 5) return null;
  const side = INDICES.map((i) => (first.includes(i) ? 0 : 1));
  const fits = INDICES.every((i) => INDICES.every((j) => j <= i || (side[i] === side[j] ? inPentagon(i, j) : near(dot(Y, i, j), 0))));
  if (!fits) return null;
  return closest([side, side.map((g) => 1 - g)], Y, W, poseQ);
}

/**
 * The colouring of a copy Y of one of the two minimizers, or null if Y is no copy. W is
 * the motion that carries the minimizer of the description to where the page shows it.
 */
const detectGroups = (Y, current, W = IDENTITY) => detectP(Y, W) ?? detectQ(Y, W);

/** The number of the minimizer with this colouring: 0 for P, 1 for Q. */
const shapeOf = (groups) => (groups.filter((g) => g === 1).length === 4 ? 0 : 1);

/** A motion of S^3 that maps the minimizer with the number shape onto its copy Y. */
const pose = (Y, groups, W, shape) => (shape === 0 ? poseP(Y, groups, W) : poseQ(Y, groups, W));

export const problem = {
  n: 10,
  dim: 4,
  // The theorem is about the harmonic energy, which is the Riesz energy with s = 2.
  exponent: { fixed: 2 },
  energyName: 'Harmonic energy',
  groupColors: ['--upper', '--lower'],
  pointRadius: 0.042,
  // In P the 30 pairs of nearest neighbours have the distance 1.29 and the 15 other
  // pairs 1.83. In Q the sides of the pentagons have the length 1.18, the 25 pairs across
  // 1.41 and the diagonals 1.90.
  lines: { near: 1.5, far: 1.7 },
  // Lines between points of different groups are drawn thinner by this factor.
  crossWeight: 0.3,
  randomSeparation: 0.35,

  // Both minimizers. The first one is what the page and the overview show at the start.
  minimizers: [
    { make: () => P.slice(), groups: GROUPS_P },
    { make: () => Q.slice(), groups: GROUPS_Q },
  ],
  minimizer: () => P.slice(),
  minimizerGroups: GROUPS_P,
  shapeOf,
  detectGroups,
  pose,
  // The excess of a regular simplex together with the opposite simplex.
  excessScale: 1 / 12,

  // The bar that turns the three-sphere, with the positions at which it clicks into place
  // and their names for each of the two minimizers. A position without a name has none.
  view: {
    initial: 0.5,
    marks: [0, 0.5, 1],
    frame,
    labels: [['', 'Nested', ''], ['Pentagon', 'Linked', 'Pentagon']],
  },
};
