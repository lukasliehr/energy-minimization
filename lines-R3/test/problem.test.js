// Checks the configurations of lines against H. Cohn, J. Gómez-Serrano, L. Kryvonos,
// L. Liehr and M. A. Taylor, Small real projective codes,
// https://hexagonmath.org/2611.01288v1. Run with: npm test
import assert from 'node:assert/strict';
import { between, closePairs, closestCopy, coherence, pairUp, randomLines, turned } from '../../shared/lines.js';
import { linePicture, lineSceneOptions, mostLines } from '../../shared/display.js';
import { CONFIGURATIONS, problem } from '../src/problem.js';

const close = (x, y, tol, what) => assert.ok(Math.abs(x - y) <= tol, `${what}: ${x} vs ${y}`);
const ip = (X, i, Y, j) => X[3 * i] * Y[3 * j] + X[3 * i + 1] * Y[3 * j + 1] + X[3 * i + 2] * Y[3 * j + 2];
const value = (coefficients, x) => coefficients.reduce((sum, a) => sum * x + a, 0);
const byName = Object.fromEntries(CONFIGURATIONS.map((configuration) => [configuration.name, configuration]));

assert.deepEqual(CONFIGURATIONS.map((configuration) => configuration.n), [4, 5, 6, 7, 8, 9, 9, 10, 11, 12]);
assert.equal(mostLines(problem), 12);
assert.equal(CONFIGURATIONS[problem.initial].n, 12);

// The coherences of Table 1 of the paper.
close(byName['4'].coherence, 1 / 3, 1e-15, '4 lines');
close(byName['5'].coherence, 1 / Math.sqrt(5), 1e-15, '5 lines');
close(byName['6'].coherence, 1 / Math.sqrt(5), 1e-15, '6 lines');
close(byName['7'].coherence, 1 / Math.sqrt(3), 1e-15, '7 lines');
close(byName['8'].coherence, 0.647588, 1e-6, '8 lines');
close(value([1537, 677, -584, -80, 146, -78, -80, -8, 5, 1], byName['8'].coherence), 0, 1e-12, 'the polynomial of 8 lines');
close(byName['9'].coherence, 0.669362, 1e-6, '9 lines');
close(value([13, 1, -5, -1], byName['9'].coherence), 0, 1e-13, 'the polynomial of 9 lines');
close(byName['10'].coherence, 6 / (3 + Math.sqrt(33)), 1e-15, '10 lines');
close(byName['11'].coherence, 0.714434, 1e-6, '11 lines');
close(value([5, 200, -115, -40, 15, 0, -1], byName['11'].coherence), 0, 1e-12, 'the polynomial of 11 lines');
close(byName['12'].coherence, 1 / (7 - 4 * Math.SQRT2), 1e-14, '12 lines');

// Each configuration consists of unit vectors and has the stated coherence. The pairs
// that reach it are the contacts, and every other pair stays below it by a clear gap,
// so that the page joins exactly the contacts.
const CONTACTS = { 4: 6, 5: 10, 6: 15, 7: 12, 8: 14, 9: 19, '9′': 18, 10: 18, 11: 20, 12: 24 };
const DEGREES = { 8: [3, 3, 3, 3, 4, 4, 4, 4], 10: [0, 4, 4, 4, 4, 4, 4, 4, 4, 4], 11: [3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 5], 12: new Array(12).fill(4) };
for (const { n, name, lines, coherence: c, free } of CONFIGURATIONS) {
  assert.equal(lines.length, 3 * n);
  for (let i = 0; i < n; i++) close(Math.hypot(lines[3 * i], lines[3 * i + 1], lines[3 * i + 2]), 1, 1e-14, `norm of line ${i} of ${name}`);
  close(coherence(lines, n), c, 1e-14, `coherence of ${name}`);
  const degree = new Array(n).fill(0);
  let contacts = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const product = Math.abs(ip(lines, i, lines, j));
      if (Math.abs(product - c) < 1e-12) { contacts++; degree[i]++; degree[j]++; } else assert.ok(product < c - 0.037, `gap of ${name}: ${c - product}`);
    }
  }
  assert.equal(contacts, CONTACTS[name], `contacts of ${name}`);
  if (DEGREES[name]) assert.deepEqual(degree.slice().sort((a, b) => a - b), DEGREES[name], `degrees of ${name}`);
  // The free line of ten lines touches no other line.
  if (free !== undefined) assert.equal(degree[free], 0);
  const joined = closePairs(lines, n, c, problem.contact);
  assert.equal(joined.length, contacts);
  assert.ok(joined.every((pair) => pair[3] === 1));
}

// The two configurations of nine lines are no copies of each other: the sums of the
// squares of their inner products differ, as in the paper.
{
  const c = byName['9'].coherence, a = (13 * c * c - 4 * c - 3) / 2, b = (13 * c * c - 6 * c - 1) / 2;
  const squares = ({ lines }) => {
    let sum = 0;
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) sum += ip(lines, i, lines, j) ** 2;
    return sum;
  };
  close(squares(byName['9']), 9 + 38 * c * c + 26 * a * a + 8 * b * b, 1e-12, 'first configuration of 9 lines');
  close(squares(byName['9′']), 9 + 36 * c * c + 24 * a * a + 12 * b * b, 1e-12, 'second configuration of 9 lines');
  assert.ok(squares(byName['9']) - squares(byName['9′']) > 0.1);
  assert.ok(closestCopy(byName['9'].lines, 9, byName['9′'].lines, 9).total > 0.05);
}

// The free line of ten lines: it can leave the vertical by the angle of the paper, which
// depends on the direction, and not by more.
{
  const { lines, coherence: c, free } = byName['10'];
  const t = Math.sqrt(2 * c - 1), r = Math.sqrt(2 - 2 * c);
  for (const phi of [0, Math.PI / 12, Math.PI / 6]) {
    const a = r * Math.cos(phi);
    const most = 2 * Math.atan((a - Math.sqrt(a * a + t * t - c * c)) / (c + t));
    assert.ok(most > 0.099 && most < 0.118, `the angle of the free line: ${most}`);
    for (const [theta, stays] of [[most - 1e-6, true], [most + 1e-6, false]]) {
      const moved = lines.slice();
      moved.set([Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)], 3 * free);
      assert.equal(coherence(moved, 10) <= c + 1e-12, stays, `free line at ${theta}, ${phi}`);
    }
  }
}

// A copy of a configuration is found again: after an orthogonal map, a change of the
// order and of the unit vectors, the closest copy is the copy itself.
const randomMap = () => {
  const q = [0, 0, 0, 0].map(() => Math.random() - 0.5), length = Math.hypot(...q);
  const [w, x, y, z] = q.map((v) => v / length);
  const R = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
  // Half of the maps are reflections.
  return Float64Array.from(Math.random() < 0.5 ? R : R.map((v) => -v));
};
for (const { n, name, lines, free } of CONFIGURATIONS) {
  const flags = Array.from({ length: n }, (_, p) => p === free);
  for (let trial = 0; trial < 12; trial++) {
    const moved = turned(randomMap(), lines), Y = new Float64Array(3 * n);
    const order = [...Array(n).keys()].sort(() => Math.random() - 0.5);
    order.forEach((from, to) => {
      const side = Math.random() < 0.5 ? -1 : 1;
      for (let k = 0; k < 3; k++) Y[3 * to + k] = side * moved[3 * from + k];
    });
    const { U, match, sign, total } = closestCopy(lines, n, Y, n, flags);
    assert.ok(total < 1e-12, `closest copy of ${name}: ${total}`);
    // The pairing may differ from the one that made Y by a symmetry of the configuration.
    assert.equal(new Set(match).size, n);
    const copy = turned(U, lines);
    for (let p = 0; p < n; p++) {
      for (let k = 0; k < 3; k++) close(sign[p] * copy[3 * p + k], Y[3 * match[p] + k], 1e-9, `the copy of ${name}`);
    }
    // The map is orthogonal.
    for (let a = 0; a < 3; a++) {
      for (let b = 0; b < 3; b++) close(U[3 * a] * U[3 * b] + U[3 * a + 1] * U[3 * b + 1] + U[3 * a + 2] * U[3 * b + 2], a === b ? 1 : 0, 1e-12, 'orthogonal');
    }
  }
}
// With one line more or less the lines that stay move little, and one line is left over.
for (let k = 0; k + 1 < CONFIGURATIONS.length; k++) {
  const from = CONFIGURATIONS[k], to = CONFIGURATIONS[k + 1];
  const { U, match } = closestCopy(to.lines, to.n, from.lines, from.n);
  assert.equal(match.filter((i) => i < 0).length, to.n - from.n);
  assert.equal(new Set(match.filter((i) => i >= 0)).size, from.n);
  const copy = turned(U, to.lines);
  for (let p = 0; p < to.n; p++) {
    if (match[p] >= 0) assert.ok(Math.abs(ip(copy, p, from.lines, match[p])) > Math.cos(0.45), `from ${from.name} to ${to.name}`);
  }
}

// A line that is there in part counts by its length, so that the coherence changes
// gradually while a line comes or goes.
{
  const { lines, coherence: c } = byName['12'], full = new Array(12).fill(1);
  close(coherence(lines, 12, full), c, 1e-15, 'all lines there');
  // Without one line, the eleven others still have the coherence of the twelve.
  close(coherence(lines, 12, full.map((x, k) => (k === 0 ? 0 : x))), c, 1e-15, 'one line gone');
  close(coherence(lines.subarray(0, 6), 2, [1, 0.5]), 0.5 * Math.abs(ip(lines, 0, lines, 1)), 1e-15, 'a line that is half there');
}

// Pairing without a turn, and the way between two lines.
{
  const X = byName['12'].lines;
  assert.deepEqual(pairUp(X, 12, X, 12), [...Array(12).keys()]);
  assert.deepEqual(pairUp(X, 12, X.subarray(0, 15), 5).filter((i) => i >= 0).sort((a, b) => a - b), [0, 1, 2, 3, 4]);
  const out = new Float64Array(3), x = [1, 0, 0], y = [-Math.SQRT1_2, -Math.SQRT1_2, 0];
  between(x, y, 0, out, 0);
  close(out[0], 1, 1e-15, 'start of the way');
  between(x, y, 1, out, 0);
  // The way is the shorter one, to the other unit vector of the line.
  close(out[0], Math.SQRT1_2, 1e-15, 'end of the way');
  close(out[1], Math.SQRT1_2, 1e-15, 'end of the way');
  between(x, y, 0.5, out, 0);
  close(Math.hypot(...out), 1, 1e-15, 'a unit vector on the way');
  close(Math.acos(out[0]), Math.PI / 8, 1e-12, 'the middle of the way');
  const random = randomLines(12);
  assert.ok(coherence(random, 12) < 0.97);
}

// What the scene draws: two ends for each line, the segment between them, and two joins
// for each contact. A line that is half there is drawn at half its length.
for (const { n, name, lines, coherence: c } of CONFIGURATIONS) {
  const most = mostLines(problem), Y = new Float64Array(3 * most), lengths = new Float64Array(most).fill(1, 0, n);
  Y.set(lines);
  const { positions, sizes, faces, edges } = linePicture(problem, Y, lengths, c);
  assert.equal(positions.length, 6 * most);
  assert.equal(lineSceneOptions(problem).count, 2 * most);
  for (let k = 0; k < most; k++) {
    assert.equal(sizes[k], k < n ? 1 : 0);
    assert.equal(sizes[most + k], k < n ? 1 : 0);
    for (let m = 0; m < 3; m++) close(positions[3 * (most + k) + m], -positions[3 * k + m], 0, 'opposite ends');
  }
  assert.equal(edges.filter((edge) => edge[4]).length, n, `segments of ${name}`);
  assert.equal(edges.filter((edge) => !edge[4]).length, 2 * CONTACTS[name], `joins of ${name}`);
  assert.ok(edges.every(([i, j]) => i < j && j < 2 * most));
  // Every join has the length of a contact.
  for (const [i, j] of edges.filter((edge) => !edge[4])) {
    close(Math.hypot(positions[3 * i] - positions[3 * j], positions[3 * i + 1] - positions[3 * j + 1], positions[3 * i + 2] - positions[3 * j + 2]), Math.sqrt(2 - 2 * c), 1e-12, `a join of ${name}`);
  }
  assert.ok(faces.length >= 6 && faces.every((face) => face.length >= 3 && face.every((m) => sizes[m] === 1)));
  lengths[0] = 0.5;
  const half = linePicture(problem, Y, lengths, c);
  close(Math.hypot(half.positions[0], half.positions[1], half.positions[2]), 0.5, 1e-15, 'a line that is half there');
  assert.ok(half.sizes[0] === 1 && half.edges.every((edge) => edge[2] <= 1));
}
console.log('lines-R3: all checks passed');
