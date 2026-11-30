// Lines through the origin of R^3.
//
// A line is given by one of its two unit vectors, and a configuration of n lines by a
// Float64Array with three numbers for each. The coherence of a configuration is the
// largest |<x, y>| over its pairs of lines, the cosine of the smallest angle between
// two of them. Two configurations are copies of each other if an orthogonal map turns
// one into the other, up to the order of the lines and the choice of the unit vectors.

import { assignment } from './math.js';

const ip = (X, i, Y, j) => X[3 * i] * Y[3 * j] + X[3 * i + 1] * Y[3 * j + 1] + X[3 * i + 2] * Y[3 * j + 2];

/**
 * The coherence of the first n lines of X. With lengths, a line can be there in part: a
 * pair then counts by the shorter of its two lengths, between 0 and 1, so that the value
 * changes gradually while a line comes or goes.
 */
export function coherence(X, n = X.length / 3, lengths = null) {
  let most = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const share = lengths ? Math.min(lengths[i], lengths[j]) : 1;
      most = Math.max(most, share * Math.abs(ip(X, i, X, j)));
    }
  }
  return most;
}

/**
 * The pairs of lines that are close: [i, j, sign, weight], where sign is that of the
 * inner product of the two unit vectors. A pair counts fully from the inner product
 * level - near on and not at all below level - far, so that nothing appears or vanishes
 * abruptly while a line moves.
 */
export function closePairs(X, n, level, { near, far }) {
  const pairs = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const c = ip(X, i, X, j);
      const u = Math.max(0, Math.min(1, (Math.abs(c) - (level - far)) / (far - near)));
      const weight = u * u * (3 - 2 * u);
      if (weight > 0.01) pairs.push([i, j, c < 0 ? -1 : 1, weight]);
    }
  }
  return pairs;
}

/** n lines from their matrix of inner products G, which has to have the rank 3. The first three lines must span R^3. */
export function fromGram(G) {
  const n = G.length, X = new Float64Array(3 * n);
  X[0] = 1;
  X[3] = G[0][1]; X[4] = Math.sqrt(1 - G[0][1] ** 2);
  X[6] = G[0][2]; X[7] = (G[1][2] - X[3] * X[6]) / X[4]; X[8] = Math.sqrt(1 - X[6] ** 2 - X[7] ** 2);
  for (let i = 3; i < n; i++) {
    const x = G[0][i], y = (G[1][i] - X[3] * x) / X[4], z = (G[2][i] - X[6] * x - X[7] * y) / X[8];
    X.set([x, y, z], 3 * i);
  }
  return X;
}

/** A root of the polynomial with the given coefficients, highest first, by Newton's method from a nearby start. */
export function root(coefficients, start) {
  let x = start;
  for (let k = 0; k < 60; k++) {
    let p = 0, dp = 0;
    for (const a of coefficients) { dp = dp * x + p; p = p * x + a; }
    const step = p / dp;
    x -= step;
    if (Math.abs(step) < 1e-16) break;
  }
  return x;
}

// ---- orthogonal maps: 3 x 3 matrices, stored row by row -----------------------

export const IDENTITY3 = Float64Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]);

/** The lines of X moved by the matrix U. */
export function turned(U, X, out = new Float64Array(X.length)) {
  for (let o = 0; o < X.length; o += 3) {
    const a = X[o], b = X[o + 1], c = X[o + 2];
    for (let r = 0; r < 3; r++) out[o + r] = U[3 * r] * a + U[3 * r + 1] * b + U[3 * r + 2] * c;
  }
  return out;
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The orthonormal vectors e1 = u, e2 in the plane of u and v, and e3 = hand (e1 x e2), as the columns of a matrix. */
function frameOf(u, v, hand) {
  const c = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const w = [v[0] - c * u[0], v[1] - c * u[1], v[2] - c * u[2]], length = Math.hypot(...w);
  const e2 = w.map((x) => x / length), e3 = cross(u, e2).map((x) => hand * x);
  return [u[0], e2[0], e3[0], u[1], e2[1], e3[1], u[2], e2[2], e3[2]];
}

/** A times the transpose of B. */
const timesTranspose = (A, B) => {
  const M = new Float64Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) M[3 * r + c] += A[3 * r + k] * B[3 * c + k];
  return M;
};

/** The orthogonal matrix that is closest to M, by Newton's iteration for the polar factor, or null if M is singular. */
function orthogonalPart(M) {
  let U = Float64Array.from(M);
  for (let k = 0; k < 60; k++) {
    const [a, b, c, d, e, f, g, h, i] = U;
    const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    if (!(Math.abs(det) > 1e-9)) return null;
    // The transpose of the inverse is the matrix of the cofactors, divided by the determinant.
    const T = [e * i - f * h, f * g - d * i, d * h - e * g, c * h - b * i, a * i - c * g, b * g - a * h, b * f - c * e, c * d - a * f, a * e - b * d];
    let change = 0;
    const next = new Float64Array(9);
    for (let m = 0; m < 9; m++) {
      next[m] = 0.5 * (U[m] + T[m] / det);
      change = Math.max(change, Math.abs(next[m] - U[m]));
    }
    U = next;
    if (change < 1e-15) break;
  }
  return U;
}

/**
 * The copy of the configuration X that is closest to the lines Y: an orthogonal map U
 * and, for each line p of X, the line match[p] of Y that it is paired with and the
 * sign[p] with which U x_p lies on the side of that unit vector. The sum of
 * 1 - |<U x_p, y>| over the pairs is as small as the search finds it. If the two have
 * different numbers of lines, the lines left over have match -1. A line p of X with
 * free[p] does not count: it is paired with what is left.
 */
export function closestCopy(X, nx, Y, ny, free = []) {
  const m = Math.max(nx, ny);
  const cost = Array.from({ length: m }, () => new Float64Array(m));
  const image = new Float64Array(3 * nx);
  /** The best pairing for the map U, and its cost. */
  const pairing = (U) => {
    turned(U, X.subarray(0, 3 * nx), image);
    for (let p = 0; p < m; p++) {
      for (let i = 0; i < m; i++) cost[p][i] = p < nx && i < ny && !free[p] ? 1 - Math.abs(ip(image, p, Y, i)) : 0;
    }
    const match = assignment(cost);
    let total = 0;
    for (let p = 0; p < m; p++) total += cost[p][match[p]];
    return { match, total };
  };
  /** Improve U in turns: the best pairing for U, then the best map for the pairing. */
  const refine = (U) => {
    let best = { U, ...pairing(U) };
    for (let round = 0; round < 12; round++) {
      const M = new Float64Array(9);
      for (let p = 0; p < nx; p++) {
        const i = best.match[p];
        if (i >= ny || free[p]) continue;
        const s = ip(turned(best.U, X.subarray(3 * p, 3 * p + 3)), 0, Y, i) < 0 ? -1 : 1;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) M[3 * r + c] += s * Y[3 * i + r] * X[3 * p + c];
      }
      const V = orthogonalPart(M);
      if (!V) break;
      const next = { U: V, ...pairing(V) };
      if (!(next.total < best.total - 1e-15)) break;
      best = next;
    }
    return best;
  };

  // Maps to start from: one that carries a pair of lines of X to a pair of lines of Y.
  const at = (Z, i) => [Z[3 * i], Z[3 * i + 1], Z[3 * i + 2]];
  const firm = [...Array(nx).keys()].filter((p) => !free[p]);
  const candidates = [];
  for (const a of firm.slice(0, 3)) {
    // The partner of a is the line that is closest to orthogonal to it.
    const b = firm.filter((p) => p !== a).reduce((best, p) => (Math.abs(ip(X, a, X, p)) < Math.abs(ip(X, a, X, best)) ? p : best));
    const from = frameOf(at(X, a), at(X, b), 1);
    for (let i = 0; i < ny; i++) {
      for (let j = 0; j < ny; j++) {
        if (j === i || Math.abs(ip(Y, i, Y, j)) > 0.98) continue;
        for (const side of [1, -1]) {
          for (const hand of [1, -1]) {
            const U = timesTranspose(frameOf(at(Y, i), at(Y, j).map((x) => side * x), hand), from);
            candidates.push({ U, total: pairing(U).total });
          }
        }
      }
    }
  }
  candidates.sort((p, q) => p.total - q.total);
  let best = null;
  for (const candidate of candidates.slice(0, 6)) {
    const refined = refine(candidate.U);
    if (!best || refined.total < best.total) best = refined;
  }
  best ??= { U: IDENTITY3, ...pairing(IDENTITY3) };
  const image2 = turned(best.U, X.subarray(0, 3 * nx));
  const match = [], sign = [];
  for (let p = 0; p < nx; p++) {
    const i = best.match[p] < ny ? best.match[p] : -1;
    match.push(i);
    sign.push(i >= 0 && ip(image2, p, Y, i) < 0 ? -1 : 1);
  }
  return { U: best.U, match, sign, total: best.total };
}

/**
 * For each line of X the line of Y that it is best paired with where they are, without
 * a turn: match[p] is a line of Y, or -1 for a line of X that is left over.
 */
export function pairUp(X, nx, Y, ny) {
  const m = Math.max(nx, ny);
  const cost = Array.from({ length: m }, (_, p) => Float64Array.from({ length: m }, (_, i) => (p < nx && i < ny ? 1 - Math.abs(ip(X, p, Y, i)) : 0)));
  return assignment(cost).slice(0, nx).map((i) => (i < ny ? i : -1));
}

/** The line at the share t of the shorter way from the line x to the line y, written to out at offset o. */
export function between(x, y, t, out, o) {
  let c = x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const s = c < 0 ? -1 : 1;
  c = Math.min(1, Math.abs(c));
  const omega = Math.acos(c), sine = Math.sin(omega);
  const wa = sine > 1e-9 ? Math.sin((1 - t) * omega) / sine : 1 - t;
  const wb = s * (sine > 1e-9 ? Math.sin(t * omega) / sine : t);
  const p = [wa * x[0] + wb * y[0], wa * x[1] + wb * y[1], wa * x[2] + wb * y[2]], length = Math.hypot(...p);
  out[o] = p[0] / length; out[o + 1] = p[1] / length; out[o + 2] = p[2] / length;
}

/** n random lines, no two closer than the given inner product allows. */
export function randomLines(n, most = 0.97) {
  const X = new Float64Array(3 * n);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  for (let i = 0; i < n; i++) {
    for (let attempt = 0; attempt < 200; attempt++) {
      const v = [gauss(), gauss(), gauss()], length = Math.hypot(...v);
      X.set(v.map((x) => x / length), 3 * i);
      let fits = true;
      for (let j = 0; j < i && fits; j++) fits = Math.abs(ip(X, i, X, j)) < most;
      if (fits) break;
    }
  }
  return X;
}
