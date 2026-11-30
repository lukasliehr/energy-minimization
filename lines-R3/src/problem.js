// Lines through the origin of R^3 whose smallest angle is as large as possible, for 4
// to 12 lines. The coherence of a configuration, the largest |<x, y>| over its pairs of
// lines, is then as small as possible. The optimal configurations are those of
// H. Cohn, J. Gómez-Serrano, L. Kryvonos, L. Liehr and M. A. Taylor, Small real
// projective codes, https://hexagonmath.org/2611.01288v1, with the Lean proofs at
// https://github.com/henrycohn/line-packings. They are unique up to orthogonal maps,
// except that there are two for 9 lines, and that one of the 10 lines can move within a
// region without a change of the coherence.

import { fromGram, root } from '../../shared/lines.js';

const SQRT5 = Math.sqrt(5);
const lines = (vectors) => Float64Array.from(vectors.flatMap((v) => {
  const length = Math.hypot(...v);
  return v.map((x) => x / length);
}));
const ring = (count, radius, height, offset = 0) => Array.from({ length: count }, (_, k) => {
  const angle = (2 * Math.PI * (k + offset)) / count;
  return [radius * Math.cos(angle), radius * Math.sin(angle), height];
});

// 4 lines: the diagonals of a cube.
const DIAGONALS = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
// 6 lines: the diagonals of a regular icosahedron, one of them vertical. Any 5 of them are optimal as well.
const ICOSAHEDRON = [[0, 0, 1], ...ring(5, 2 / SQRT5, 1 / SQRT5)];
// 7 lines: the diagonals of a cube and the normals of its faces.
const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

// 8 lines: the coherence is a root of a polynomial of degree 9, and the inner products
// are rational functions of it.
const C8 = root([1537, 677, -584, -80, 146, -78, -80, -8, 5, 1], 0.6476);
function eight() {
  const c = C8;
  const A = -(57 * c ** 4 - 498 * c ** 3 - 196 * c ** 2 + 98 * c + 43) / (1537 * c ** 4 + 914 * c ** 3 + 96 * c ** 2 + 62 * c + 31);
  const B = -(4 * c * c - c - 1) / (c + 1);
  const D = -((c - 1) * (13 * c ** 3 + 3 * c * c - 3 * c - 1)) / (2 * c * (c + 1) * (3 * c + 1));
  const E = (c * (31 * c ** 3 + 11 * c * c - 7 * c - 3)) / ((c + 1) ** 2 * (3 * c + 1));
  const F = (1537 * c ** 5 + 419 * c ** 4 - 582 * c ** 3 - 186 * c * c + 29 * c + 15) / (8 * (65 * c ** 3 + 31 * c * c - 4 * c - 2));
  const H = (1537 * c ** 5 - 51 * c ** 4 - 1020 * c ** 3 - 284 * c * c + 75 * c + 31) / (2 * (5 * c + 3) * (35 * c * c + 10 * c - 1));
  const J = -(c * (9 * c * c - 2 * c - 3)) / (c + 1) ** 2;
  const K = (16 * c ** 4 - 7 * c ** 3 - 5 * c * c + 3 * c + 1) / (c + 1) ** 3;
  return fromGram([
    [1, A, A, c, c, c, -c, -D],
    [A, 1, -c, c, -c, D, A, -c],
    [A, -c, 1, -c, c, c, F, -J],
    [c, c, -c, 1, B, -B, -c, B],
    [c, -c, c, B, 1, E, H, K],
    [c, D, c, -B, E, 1, J, -c],
    [-c, A, F, -c, H, J, 1, -c],
    [-D, -c, -J, B, K, -c, -c, 1],
  ]);
}

// 9 lines: two configurations with the same coherence, a root of 13 x^3 + x^2 - 5 x - 1.
const C9 = root([13, 1, -5, -1], 0.6694);
function nine(second) {
  const c = C9, a = (13 * c * c - 4 * c - 3) / 2, b = (13 * c * c - 6 * c - 1) / 2;
  return fromGram(second ? [
    [1, c, c, c, a, b, a, b, b],
    [c, 1, a, c, c, c, -a, -b, -a],
    [c, a, 1, -a, -c, b, c, c, a],
    [c, c, -a, 1, c, -a, -c, a, c],
    [a, c, -c, c, 1, a, -c, -c, a],
    [b, c, b, -a, a, 1, c, -b, -c],
    [a, -a, c, -c, -c, c, 1, a, -c],
    [b, -b, c, a, -c, -b, a, 1, c],
    [b, -a, a, c, a, -c, -c, c, 1],
  ] : [
    [1, -c, -a, -c, a, c, -c, -c, -a],
    [-c, 1, c, c, a, -c, a, a, -c],
    [-a, c, 1, c, c, a, -c, -a, -c],
    [-c, c, c, 1, c, -a, -a, c, -a],
    [a, a, c, c, 1, c, -c, b, a],
    [c, -c, a, -a, c, 1, -c, a, b],
    [-c, a, -c, -a, -c, -c, 1, b, b],
    [-c, a, -a, c, b, a, b, 1, c],
    [-a, -c, -c, -a, a, b, b, c, 1],
  ]);
}

// 10 lines: six lines around the vertical axis, three horizontal ones, and a tenth line
// that touches none of them. It is vertical here, and it can move away from that by 5.7
// to 6.7 degrees, depending on the direction, without a change of the coherence.
const C10 = 6 / (3 + Math.sqrt(33));
const ten = () => lines([
  ...ring(6, Math.sqrt(2 - 2 * C10), Math.sqrt(2 * C10 - 1)),
  ...ring(12, 1, 0, 1).filter((_, k) => k % 4 === 0).slice(0, 3),
  [0, 0, 1],
]);

// 11 lines: the vertical line and two rings of five lines around it.
const C11 = root([5, 200, -115, -40, 15, 0, -1], 0.7144);
function eleven() {
  const c = C11, a = Math.sqrt((SQRT5 * (c + 1)) / 5 - c);
  return lines([[0, 0, 1], ...ring(5, Math.sqrt(1 - a * a), a), ...ring(5, Math.sqrt(1 - c * c), c, 0.5)]);
}

// 12 lines: the diagonals of a rhombicuboctahedron.
const SILVER = 1 + Math.SQRT2;
const TWELVE = [0, 1, 2].flatMap((axis) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([p, q]) => {
  const v = [p, q];
  v.splice(axis, 0, SILVER);
  return v;
}));

/**
 * The configurations in the order of the bar: the number of lines, the name of the
 * position on the bar, the optimal coherence, the lines, and the number of a line that
 * is free to move, if there is one.
 */
export const CONFIGURATIONS = [
  { n: 4, name: '4', coherence: 1 / 3, lines: lines(DIAGONALS) },
  { n: 5, name: '5', coherence: 1 / SQRT5, lines: lines(ICOSAHEDRON.slice(1)) },
  { n: 6, name: '6', coherence: 1 / SQRT5, lines: lines(ICOSAHEDRON) },
  { n: 7, name: '7', coherence: 1 / Math.sqrt(3), lines: lines([...DIAGONALS, ...AXES]) },
  { n: 8, name: '8', coherence: C8, lines: eight() },
  { n: 9, name: '9', coherence: C9, lines: nine(false) },
  { n: 9, name: '9′', coherence: C9, lines: nine(true) },
  { n: 10, name: '10', coherence: C10, lines: ten(), free: 9 },
  { n: 11, name: '11', coherence: C11, lines: eleven() },
  { n: 12, name: '12', coherence: (7 + 4 * Math.SQRT2) / 17, lines: lines(TWELVE) },
];

export const problem = {
  kind: 'lines',
  configurations: CONFIGURATIONS,
  // The page and the overview show the twelve lines at the start.
  initial: CONFIGURATIONS.length - 1,
  pointRadius: 0.042,
  // Two lines are joined where their inner product is close to the optimal coherence or
  // above it. In the optimal configurations every other pair is below it by 0.037 or more.
  contact: { near: 0.01, far: 0.03 },
  // The unit of the line that shows the coherence above the minimum.
  excessScale: 0.03,
};
