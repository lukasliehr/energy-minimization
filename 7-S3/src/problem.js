// Seven points on the three-sphere S^3 in R^4. The minimizer of the harmonic energy, the
// sum of 1/|x - y|^2 over all pairs, is a square on a great circle together with an
// equilateral triangle on the great circle of the orthogonal plane. The minimal energy
// is 19/2. See https://github.com/lukasliehr/Harmonic-Energy-7-Points-S3.
// Its competitor here is the other way to split seven points between the two circles
// that is in equilibrium: a regular pentagon with two opposite points. Its energy is 41/4.

import { space } from '../../shared/math.js';
import { polygonPose, polygons, quarter, recognizer } from '../../shared/circles.js';

const S3 = space(4);
// Points 0 to 3 are the square (group 0), points 4 to 6 the triangle (group 1).
const GROUPS = [0, 0, 0, 0, 1, 1, 1];

/** The square in the plane of the first two coordinates, the triangle in the plane of the last two. */
export const MINIMIZER = polygons(4, 3);

/** A regular pentagon in the plane of the first two coordinates and two opposite points in the plane of the last two. */
export const pentagon = () => polygons(5, 2);

/**
 * The frame of the picture for the position t of the bar, see shared/circles.js.
 * The centre of the picture moves along a quarter of a great circle:
 *   t = 0    it is a point of the triangle. The square is then a square on a circle of
 *            radius 1/2, and the triangle is three points with equal gaps on the straight
 *            line through its middle.
 *   t = 1/2  it has the same distance from both circles, which appear as two linked rings.
 *   t = 1    it lies on the circle of the square, between two of its points. The triangle
 *            is then regular, and the square is four points with equal gaps on a straight line.
 */
const H = Math.SQRT1_2;
export const frame = quarter([H, H, 0, 0], [-H, H, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]);

/** The square and the triangle of a copy Y of the minimizer as a colouring, or null if Y is no copy. */
const detectGroups = recognizer(S3, MINIMIZER, GROUPS);

/** A motion of S^3 that maps the minimizer onto its copy Y, see polygonPose. There are 48 of them. */
const pose = (Y, groups, W) => polygonPose(4, 3, Y, groups, W);

export const problem = {
  n: 7,
  dim: 4,
  // The theorem is about the harmonic energy, which is the Riesz energy with s = 2.
  exponent: { fixed: 2 },
  energyName: 'Harmonic energy',
  groupColors: ['--upper', '--lower'],
  pointRadius: 0.045,
  // The sides of the square and the 12 pairs of a point of the square with a point of the
  // triangle have the length 1.41, the sides of the triangle 1.73. The diagonals of the
  // square have the length 2. In the competitor the sides of the pentagon have the length
  // 1.18 and its diagonals 1.90, which are not drawn.
  lines: { near: 1.78, far: 1.88 },
  // Lines between points of different groups are drawn thinner by this factor.
  crossWeight: 0.3,
  randomSeparation: 0.35,

  minimizer: () => MINIMIZER.slice(),
  minimizerGroups: GROUPS,
  detectGroups,
  pose,

  competitor: {
    make: pentagon,
    groups: [0, 0, 0, 0, 0, 1, 1],
  },

  // The bar that turns the three-sphere, with the positions at which it clicks into place.
  view: { initial: 0.5, marks: [0, 0.5, 1], frame },
};
