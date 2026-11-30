// What the scene draws for a configuration: the places of the points, the faces of the
// polyhedron and the lines. For a problem on the ordinary sphere the points are drawn
// where they are. For a problem on the three-sphere they are drawn inside the ball, see
// chart.js, and the lines are arcs of great circles.

import { hullFaces, space } from './math.js';
import { arc, image } from './chart.js';
import { closePairs } from './lines.js';

/** frame is the frame of the picture, for problems on the three-sphere only. */
export function picture(problem, Y, frame) {
  const pairs = space(problem.dim ?? 3).lines(Y, problem.lines);
  if (!problem.view) return { positions: Y, faces: hullFaces(Y), edges: pairs };
  return {
    positions: image(Y, frame),
    faces: [],
    edges: pairs.map(([i, j, weight]) => [i, j, weight, arc(Y, i, j, frame)]),
  };
}

/** The options of the scene that depend on the problem. */
export function sceneOptions(problem) {
  return {
    count: problem.n,
    groupColors: problem.groupColors,
    pointRadius: problem.pointRadius,
    inside: Boolean(problem.view),
    crossWeight: problem.crossWeight ?? 1,
  };
}

// ---- lines through the centre ------------------------------------------------
//
// A page for lines shows each line by its two ends on the sphere and the segment between
// them. The scene has room for the largest number of lines, most: the line in place k
// has the ends k and most + k. A line can be there in part, with a length between 0
// and 1, while it comes or goes. Two lines that are close are joined at both of their
// pairs of neighbouring ends, which gives a polyhedron with a centre of symmetry.

/** The largest number of lines of the configurations of a problem. */
export const mostLines = (problem) => Math.max(...problem.configurations.map((configuration) => configuration.n));

/**
 * What the scene draws for the lines in the places of Y: lengths[k] is the length of the
 * line in place k, and level is the coherence around which two lines count as close.
 */
export function linePicture(problem, Y, lengths, level) {
  const most = mostLines(problem);
  const positions = new Float64Array(6 * most), sizes = new Float64Array(2 * most);
  const places = [];
  for (let k = 0; k < most; k++) {
    const length = lengths[k];
    if (!(length > 0)) continue;
    places.push(k);
    for (let c = 0; c < 3; c++) {
      positions[3 * k + c] = length * Y[3 * k + c];
      positions[3 * (most + k) + c] = -length * Y[3 * k + c];
    }
    // The ends shrink to nothing as they reach the centre.
    sizes[k] = sizes[most + k] = Math.min(1, 2.5 * length) ** 2;
  }
  // The polyhedron of all ends.
  const ends = [...places, ...places.map((k) => most + k)];
  const corners = new Float64Array(3 * ends.length);
  ends.forEach((m, a) => corners.set(positions.subarray(3 * m, 3 * m + 3), 3 * a));
  const faces = ends.length >= 4 ? hullFaces(corners).map((face) => face.map((a) => ends[a])) : [];
  // The segments through the centre, then the joins of close lines.
  const edges = places.map((k) => [k, most + k, 0.5 * Math.min(1, 2.5 * lengths[k]), null, true]);
  const there = new Float64Array(3 * places.length);
  places.forEach((k, a) => there.set(Y.subarray(3 * k, 3 * k + 3), 3 * a));
  for (const [a, b, sign, weight] of closePairs(there, places.length, level, problem.contact)) {
    const i = Math.min(places[a], places[b]), j = Math.max(places[a], places[b]);
    const shown = weight * Math.min(lengths[i], lengths[j]) ** 2;
    if (shown < 0.01) continue;
    if (sign > 0) edges.push([i, j, shown], [most + i, most + j, shown]);
    else edges.push([i, most + j, shown], [j, most + i, shown]);
  }
  return { positions, sizes, faces, edges };
}

/** The options of the scene for a problem about lines. */
export function lineSceneOptions(problem) {
  return { count: 2 * mostLines(problem), groupColors: ['--upper', '--lower'], pointRadius: problem.pointRadius, antipodal: true };
}

/** The colouring of the ends for the colouring of the lines in the places. */
export const endGroups = (groups) => [...groups, ...groups];
