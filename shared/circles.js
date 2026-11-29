// Two regular polygons on the great circles of two orthogonal planes of R^4. Several
// minimizers of the harmonic energy on the three-sphere S^3 have this form: a triangle
// with a triangle for six points, a square with a triangle for seven, a pentagon with a
// square for nine. This file has what their pages share: the configuration, the frames
// of the picture for the positions of the bar, the recognition of a copy, and the
// motions of S^3 that map the configuration onto a copy.

import { closeness, determinant, orthonormalize } from './chart.js';

/**
 * A regular polygon with m points in the plane of the first two coordinates, followed
 * by one with n points in the plane of the last two. Each has a point on the first axis
 * of its plane.
 */
export function polygons(m, n) {
  const X = new Float64Array(4 * (m + n));
  for (let k = 0; k < m; k++) {
    X[4 * k] = Math.cos((2 * Math.PI * k) / m);
    X[4 * k + 1] = Math.sin((2 * Math.PI * k) / m);
  }
  for (let k = 0; k < n; k++) {
    X[4 * (m + k) + 2] = Math.cos((2 * Math.PI * k) / n);
    X[4 * (m + k) + 3] = Math.sin((2 * Math.PI * k) / n);
  }
  return X;
}

/**
 * The frames of the picture for the positions t of the bar, see chart.js. The centre of
 * the picture moves along a quarter of a great circle, from the point b (t = 0) to the
 * point a (t = 1). a, a2, b, b2 have to be an orthonormal basis of R^4. a2 and b2 are
 * the x-axis and the y-axis of the picture, and its z-axis points back along the way.
 *
 * If a and a2 span the plane of one polygon and b and b2 the plane of the other, then:
 *   t = 0    the polygon of a is drawn as it is, on a circle of radius 1/2, and the
 *            polygon of b lies on the straight line through its middle.
 *   t = 1/2  the centre has the same distance from both circles, which appear as two
 *            linked rings.
 *   t = 1    the polygon of b is drawn as it is.
 * A point of the polygon of b that is opposite to b would lie on the boundary of the
 * ball at t = 0, so b should not be opposite to one, and likewise for a.
 */
export function quarter(a, a2, b, b2) {
  return (t) => {
    const tau = (t * Math.PI) / 2, c = Math.cos(tau), s = Math.sin(tau);
    const frame = new Float64Array(16);
    for (let k = 0; k < 4; k++) {
      frame[k] = c * b[k] + s * a[k];
      frame[4 + k] = a2[k];
      frame[8 + k] = b2[k];
      frame[12 + k] = s * b[k] - c * a[k];
    }
    return frame;
  };
}

/**
 * A function that finds the two parts of a copy Y of the configuration X as a colouring,
 * or gives null if Y is no copy. groups is the colouring of X with the values 0 and 1.
 * A point is recognized by its distances to the other points, so the points of the two
 * parts must differ in these. S is the space of the configurations, see math.js.
 */
export function recognizer(S, X, groups) {
  const profiles = [0, 1].map((g) => S.profile(X, groups.indexOf(g)));
  const first = groups.filter((g) => g === 0).length;
  return (Y) => {
    const found = [];
    for (let i = 0; i < groups.length; i++) {
      const p = S.profile(Y, i);
      const g = profiles.findIndex((q) => q.every((d, k) => Math.abs(d - p[k]) < 0.02));
      if (g < 0) return null;
      found.push(g);
    }
    return found.filter((g) => g === 0).length === first ? found : null;
  };
}

/** The points of one group of Y in the order in which they follow each other on their circle. */
function around(Y, members) {
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3];
  const at = (m) => Array.from(Y.subarray(4 * m, 4 * m + 4));
  const u = at(members[0]);
  // The second direction comes from the member that is least aligned with the first one.
  // Opposite points of a square would not span the plane.
  const w = members.slice(1).map(at).reduce((best, y) => (Math.abs(dot(y, u)) < Math.abs(dot(best, u)) ? y : best));
  const c = dot(w, u);
  let v = w.map((x, k) => x - c * u[k]);
  const length = Math.sqrt(dot(v, v));
  v = v.map((x) => x / length);
  return members
    .map((m) => {
      const y = Y.subarray(4 * m, 4 * m + 4);
      return [m, Math.atan2(dot(y, v), dot(y, u))];
    })
    .sort((p, q) => p[1] - q[1])
    .map((p) => p[0]);
}

/**
 * A motion U of S^3 that maps polygons(m, n) onto its copy Y, whose colouring is groups.
 * There are 4 m n of them, since each polygon can be turned and reflected. The result is
 * the one that is closest to the motion W and has the same determinant, so that the
 * picture can pass from W to it without a jump. The matrices are stored as in chart.js.
 */
export function polygonPose(m, n, Y, groups, W) {
  const first = around(Y, groups.flatMap((g, i) => (g === 0 ? [i] : [])));
  const second = around(Y, groups.flatMap((g, i) => (g === 1 ? [i] : [])));
  const sign = Math.sign(determinant(W));
  let best = null, bestScore = -Infinity;
  for (let turnM = 0; turnM < m; turnM++) {
    for (const wayM of [1, -1]) {
      for (let turnN = 0; turnN < n; turnN++) {
        for (const wayN of [1, -1]) {
          // U sends the k-th point of the first polygon to first[turnM + wayM k], and likewise
          // for the second. The columns of U are the images of the four unit vectors.
          const U = new Float64Array(16);
          for (let k = 0; k < m; k++) {
            const i = first[(((turnM + wayM * k) % m) + m) % m];
            for (let r = 0; r < 4; r++) {
              U[4 * r] += (2 / m) * Math.cos((2 * Math.PI * k) / m) * Y[4 * i + r];
              U[4 * r + 1] += (2 / m) * Math.sin((2 * Math.PI * k) / m) * Y[4 * i + r];
            }
          }
          for (let k = 0; k < n; k++) {
            const i = second[(((turnN + wayN * k) % n) + n) % n];
            for (let r = 0; r < 4; r++) {
              U[4 * r + 2] += (2 / n) * Math.cos((2 * Math.PI * k) / n) * Y[4 * i + r];
              U[4 * r + 3] += (2 / n) * Math.sin((2 * Math.PI * k) / n) * Y[4 * i + r];
            }
          }
          orthonormalize(U);
          if (Math.sign(determinant(U)) !== sign) continue;
          const score = closeness(W, U);
          if (score > bestScore) { bestScore = score; best = U; }
        }
      }
    }
  }
  return best;
}
