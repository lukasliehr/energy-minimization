// Nine points on the three-sphere S^3 in R^4. The minimizer of the harmonic energy, the
// sum of 1/|x - y|^2 over all pairs, is a regular pentagon on a great circle together
// with a square on the great circle of the orthogonal plane. The minimal energy is 35/2.
// See https://github.com/lukasliehr/Harmonic-Energy-9-Points-S3.
// Its competitor here is a triangle times a triangle: nine points in a 3 x 3 grid on the
// torus between the two circles.

import { space } from '../../shared/math.js';
import { polygonPose, polygons, quarter, recognizer } from '../../shared/circles.js';

const S3 = space(4);
// Points 0 to 4 are the pentagon (group 0), points 5 to 8 the square (group 1).
const GROUPS = [0, 0, 0, 0, 0, 1, 1, 1, 1];

/** The pentagon in the plane of the first two coordinates, the square in the plane of the last two. */
export const MINIMIZER = polygons(5, 4);

/** Three by three points: an equilateral triangle in each of the two planes, at the radius 1/sqrt(2). */
export function triangles() {
  const Y = new Float64Array(36), r = Math.SQRT1_2;
  for (let j = 0; j < 3; j++) {
    for (let k = 0; k < 3; k++) {
      const o = 4 * (3 * j + k);
      Y[o] = r * Math.cos((2 * Math.PI * j) / 3); Y[o + 1] = r * Math.sin((2 * Math.PI * j) / 3);
      Y[o + 2] = r * Math.cos((2 * Math.PI * k) / 3); Y[o + 3] = r * Math.sin((2 * Math.PI * k) / 3);
    }
  }
  return Y;
}

/**
 * The frame of the picture for the position t of the bar, see shared/circles.js.
 * The centre of the picture moves along a quarter of a great circle:
 *   t = 0    it lies on the circle of the square, between two of its points. The pentagon
 *            is then a regular pentagon on a circle of radius 1/2, and the square is four
 *            points with equal gaps on the straight line through its middle.
 *   t = 1/2  it has the same distance from both circles, which appear as two linked rings.
 *   t = 1    it is a point of the pentagon. The square is then regular, and the pentagon
 *            is five points with equal gaps on a straight line.
 */
const H = Math.SQRT1_2;
export const frame = quarter([1, 0, 0, 0], [0, 1, 0, 0], [0, 0, H, H], [0, 0, -H, H]);

/** The pentagon and the square of a copy Y of the minimizer as a colouring, or null if Y is no copy. */
const detectGroups = recognizer(S3, MINIMIZER, GROUPS);

/** A motion of S^3 that maps the minimizer onto its copy Y, see polygonPose. There are 80 of them. */
const pose = (Y, groups, W) => polygonPose(5, 4, Y, groups, W);

export const problem = {
  n: 9,
  dim: 4,
  // The theorem is about the harmonic energy, which is the Riesz energy with s = 2.
  exponent: { fixed: 2 },
  energyName: 'Harmonic energy',
  groupColors: ['--upper', '--lower'],
  pointRadius: 0.045,
  // The sides of the pentagon have the length 1.18. The sides of the square and the 20
  // pairs of a point of the pentagon with a point of the square have the length 1.41.
  // All other pairs are further apart than 1.90. In the competitor the 18 edges have the
  // length 1.22 and the other pairs 1.73.
  lines: { near: 1.45, far: 1.6 },
  // Lines between points of different groups are drawn thinner by this factor.
  crossWeight: 0.3,
  randomSeparation: 0.35,
  // The energy is very flat around this minimizer: a configuration can be 0.006 away from
  // it with an energy that is only 4e-9 higher. So the relaxation stops a little earlier
  // than on the other pages, and the page then moves the points onto the exact copy.
  tolerance: 1e-7,

  minimizer: () => MINIMIZER.slice(),
  minimizerGroups: GROUPS,
  detectGroups,
  pose,

  competitor: {
    make: triangles,
    groups: new Array(9).fill(-1),
  },

  // The bar that turns the three-sphere, with the positions at which it clicks into place.
  view: { initial: 0.5, marks: [0, 0.5, 1], frame },
};
