// The page for lines through the origin: the sphere with the lines, the line that shows
// the coherence above its minimum, and the bar of controls with the number of lines.
// The configurations come from the description of the problem, see lines-R3/src/problem.js.
//
// The lines sit in places 0 to most - 1, see display.js. When nothing moves, the lines
// of the configuration are in the first places, in the order of the description.

import { SphereScene } from './scene.js';
import { Trace } from './trace.js';
import { endGroups, linePicture, lineSceneOptions, mostLines } from './display.js';
import { IDENTITY3, between, closestCopy, coherence, pairUp, randomLines, turned } from './lines.js';
import { connect } from './framed.js';

const $ = (id) => document.getElementById(id);
const DISPLAY_TOLERANCE = 5e-10;
// Two lines cannot be brought closer together than about four degrees.
const CLOSEST = Math.cos((4 * Math.PI) / 180);
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const minus = (text) => text.replace('-', '−');

export function start(problem) {
  const { configurations } = problem;
  const MOST = mostLines(problem);
  const first = configurations[problem.initial];

  const state = {
    stop: problem.initial,           // the position of the bar
    Y: new Float64Array(3 * MOST),   // the line in each place
    lengths: new Float64Array(MOST), // 1 for a line that is there, 0 for an empty place
    groups: new Array(MOST).fill(0), // 0: a line of the configuration, 1: its free line, -1: no structure
    // The optimal coherence for the number of lines. While that number changes, it goes
    // gradually from the old value to the new one. Two lines are joined if their inner
    // product is about this large, and the coherence is compared with it.
    level: first.coherence,
    // The optimal configuration where the page shows it, or showed it last.
    home: first.lines.slice(),
    mode: 'optimum',                 // 'optimum': an optimal configuration. 'free': anything else
    morph: null,
    dragging: false,
    excess: 0,
    dirty: true,
  };
  const trace = new Trace($('trace'));

  /** The colouring of the lines of a configuration. */
  const groupsOf = (configuration) => Array.from({ length: MOST }, (_, k) => (k === configuration.free ? 1 : 0));

  function settle(configuration, lines, mode, groups) {
    state.Y.fill(0);
    state.Y.set(lines);
    state.lengths.fill(0);
    state.lengths.fill(1, 0, configuration.n);
    state.groups = groups;
    state.mode = mode;
    state.level = configuration.coherence;
    scene?.setGroups(endGroups(groups));
    state.dirty = true;
  }

  /** The places with a line, also one that is coming or going. */
  const places = () => [...Array(MOST).keys()].filter((k) => state.lengths[k] > 0);
  /** The lines of these places one after the other. */
  const gathered = (list) => {
    const X = new Float64Array(3 * list.length);
    list.forEach((k, a) => X.set(state.Y.subarray(3 * k, 3 * k + 3), 3 * a));
    return X;
  };

  // ---- scene ----------------------------------------------------------------

  let scene = null;
  try {
    scene = new SphereScene($('scene'), {
      ...lineSceneOptions(problem),
      // A little smaller than the view allows, so that the page has air around the sphere.
      room: 1.16,
      handlers: {
        onInteract: () => scene.setAutoRotate(false),
        onDragStart: () => {
          if (state.morph) finish();
          state.dragging = true;
        },
        onDrag: (index, x, y, z) => {
          // The end that is held is one of the two ends of the line in this place.
          const k = index % MOST, side = index < MOST ? 1 : -1;
          const point = [side * x, side * y, side * z];
          for (const j of places()) {
            if (j === k) continue;
            const c = point[0] * state.Y[3 * j] + point[1] * state.Y[3 * j + 1] + point[2] * state.Y[3 * j + 2];
            if (Math.abs(c) > CLOSEST) return;
          }
          state.Y.set(point, 3 * k);
          state.mode = 'free';
          state.dirty = true;
        },
        onDragEnd: () => {
          // The lines stay where they were put. Minimize brings them back.
          state.dragging = false;
          state.dirty = true;
        },
      },
    });
  } catch (error) {
    console.error(error);
    $('fallback').hidden = false;
    $('scene').hidden = true;
  }

  // ---- moves ----------------------------------------------------------------

  /**
   * Move the lines to the n lines of target. pairs[p] is the place of the line that
   * goes to the line p of target, or -1 if that line is new: it then grows out of the
   * centre. A line that is not paired draws back into the centre. final has the
   * configuration, the mode and the colouring at the end.
   */
  function moveTo(target, n, pairs, final, duration = 800) {
    const fromY = state.Y.slice(), toY = state.Y.slice();
    const fromLengths = state.lengths.slice(), toLengths = new Float64Array(MOST);
    const groups = state.groups.slice();
    const empty = [...Array(MOST).keys()].filter((k) => !(state.lengths[k] > 0));
    pairs.forEach((place, p) => {
      const k = place >= 0 ? place : empty.shift();
      toY.set(target.subarray(3 * p, 3 * p + 3), 3 * k);
      if (place < 0) fromY.set(target.subarray(3 * p, 3 * p + 3), 3 * k);
      toLengths[k] = 1;
      groups[k] = final.groups[p];
    });
    state.groups = groups;
    scene?.startGroupTransition(endGroups(groups));
    state.mode = 'free';
    state.morph = {
      fromY, toY, fromLengths, toLengths, fromLevel: state.level, toLevel: final.configuration.coherence,
      start: performance.now(), duration, final: { ...final, lines: target.slice(0, 3 * n) },
    };
  }

  function stepMorph(now) {
    const { fromY, toY, fromLengths, toLengths, fromLevel, toLevel, start: began, duration } = state.morph;
    const u = Math.min((now - began) / duration, 1), eased = ease(u);
    state.level = fromLevel + (toLevel - fromLevel) * eased;
    for (let k = 0; k < MOST; k++) {
      state.lengths[k] = fromLengths[k] + (toLengths[k] - fromLengths[k]) * eased;
      if (state.lengths[k] > 0) between(fromY.subarray(3 * k, 3 * k + 3), toY.subarray(3 * k, 3 * k + 3), eased, state.Y, 3 * k);
    }
    scene?.setGroupBlend(eased);
    if (u >= 1) finish();
    state.dirty = true;
  }

  /** End the move that is running: the lines take the places of the description. */
  function finish() {
    const { final } = state.morph;
    state.morph = null;
    settle(final.configuration, final.lines, final.mode, final.groups);
    if (final.mode === 'optimum') state.home = final.lines.slice();
  }

  /** The lines of X, which are paired with places, in the order of the places: for each line of X its place. */
  const toPlaces = (match, list) => match.map((a) => (a >= 0 ? list[a] : -1));

  /** Go to the position stop of the bar: the lines move to the copy of its configuration that is closest to them. */
  function go(stop, duration = 700) {
    const configuration = configurations[stop];
    state.stop = stop;
    showStop();
    const list = places(), current = gathered(list);
    const free = Array.from({ length: configuration.n }, (_, p) => p === configuration.free);
    const { U, match } = closestCopy(configuration.lines, configuration.n, current, list.length, free);
    moveTo(turned(U, configuration.lines), configuration.n, toPlaces(match, list),
      { configuration, mode: 'optimum', groups: groupsOf(configuration) }, duration);
  }

  /** Move the lines to given lines for the number of lines that is shown, each to the one that is closest. */
  function moveInPlace(target, final, duration) {
    const configuration = configurations[state.stop];
    const list = places();
    moveTo(target, configuration.n, toPlaces(pairUp(target, configuration.n, gathered(list), list.length), list),
      { configuration, ...final }, duration);
  }

  /**
   * Bring the lines to the closest copy of the optimal configuration. A free line stays
   * where it is if it is not too close to another line there.
   */
  function minimize() {
    if (state.mode === 'optimum' || state.excess < DISPLAY_TOLERANCE) return;
    const configuration = configurations[state.stop];
    const list = places(), current = gathered(list);
    const free = Array.from({ length: configuration.n }, (_, p) => p === configuration.free);
    const { U, match } = closestCopy(configuration.lines, configuration.n, current, list.length, free);
    const target = turned(U, configuration.lines);
    const p = configuration.free;
    if (p !== undefined && match[p] >= 0) {
      const kept = target.slice();
      kept.set(current.subarray(3 * match[p], 3 * match[p] + 3), 3 * p);
      if (coherence(kept, configuration.n) <= configuration.coherence + 1e-12) target.set(kept);
    }
    // A longer way takes longer: between 0.7 and 2 seconds.
    let furthest = 0;
    match.forEach((a, q) => {
      if (a < 0) return;
      const c = Math.abs(target[3 * q] * current[3 * a] + target[3 * q + 1] * current[3 * a + 1] + target[3 * q + 2] * current[3 * a + 2]);
      furthest = Math.max(furthest, Math.acos(Math.min(1, c)));
    });
    moveTo(target, configuration.n, toPlaces(match, list),
      { configuration, mode: 'optimum', groups: groupsOf(configuration) }, 700 + 1300 * Math.min(1, furthest / 1.2));
  }

  // ---- drawing --------------------------------------------------------------

  function refresh() {
    // The coherence of the lines. A line that is coming or going counts by its length, and
    // the minimum goes along from the old number of lines to the new one. So neither the
    // number nor the line below the picture jumps when the number of lines changes.
    const list = places();
    const value = coherence(gathered(list), list.length, list.map((k) => state.lengths[k]));
    state.excess = value - state.level;
    if (scene) {
      const { positions, sizes, faces, edges } = linePicture(problem, state.Y, state.lengths, state.level);
      scene.setPositions(positions);
      scene.setSizes(sizes);
      scene.setFaces(faces);
      scene.setEdges(edges);
    }
    const optimal = state.mode === 'optimum' || state.excess < DISPLAY_TOLERANCE;
    $('energy-value').textContent = minus(value.toFixed(3));
    $('status').dataset.state = optimal ? 'good' : 'warn';
    $('status').querySelector('.status-icon').textContent = optimal ? '✓' : '▲';
    $('status-text').textContent = optimal ? 'minimum' : state.excess < 0.0005 ? '<0.001' : `+${state.excess.toFixed(3)}`;
    $('status').title = optimal ? 'The coherence is at its global minimum' : 'Coherence above the global minimum';
    $('btn-relax').disabled = Boolean(state.morph) || optimal;
  }

  /** Height of the line in [0, 1): the coherence above the minimum, in units of problem.excessScale. */
  function excessLevel() {
    if (state.mode === 'optimum' || state.excess < DISPLAY_TOLERANCE) return 0;
    const x = state.excess / problem.excessScale;
    return x / (x + 3);
  }

  // ---- controls -------------------------------------------------------------

  // The bar has one position for each configuration, with its name above it.
  const slider = $('stop-slider'), marks = $('stop-marks');
  slider.max = configurations.length - 1;
  configurations.forEach((configuration, stop) => {
    const mark = document.createElement('button');
    mark.type = 'button';
    mark.className = 'mark';
    mark.dataset.stop = stop;
    mark.textContent = configuration.name;
    mark.setAttribute('aria-label', `${configuration.n} lines`);
    // The handle is 16px wide, so its centre runs from 8px to 8px before the end.
    mark.style.left = `calc(8px + (100% - 16px) * ${stop / (configurations.length - 1)})`;
    mark.addEventListener('click', () => { if (stop !== state.stop) go(stop); });
    marks.append(mark);
  });

  function showStop() {
    slider.value = state.stop;
    marks.querySelectorAll('.mark').forEach((mark, stop) => mark.setAttribute('aria-pressed', String(stop === state.stop)));
    $('energy-name').textContent = `Coherence of ${configurations[state.stop].n} lines`;
  }

  slider.addEventListener('input', () => {
    const stop = Number(slider.value);
    if (stop !== state.stop) go(stop);
  });

  $('btn-optimum').addEventListener('click', () => {
    moveInPlace(state.home, { mode: 'optimum', groups: groupsOf(configurations[state.stop]) });
  });
  $('btn-random').addEventListener('click', () => {
    moveInPlace(randomLines(configurations[state.stop].n), { mode: 'free', groups: new Array(MOST).fill(-1) });
  });
  $('btn-relax').addEventListener('click', minimize);

  // ---- back to the start ------------------------------------------------------

  let restoring = null;

  /**
   * Bring the page back to what it shows at first, within the given time in milliseconds:
   * the first configuration in the position of the description, without zoom. A page
   * inside the overview does this while it closes, because this is what its figure on
   * the overview shows. Gives a promise that is kept when everything has arrived, or
   * null if nothing has to move.
   */
  function restore(duration) {
    const zoom = scene?.zoom ?? 1;
    const list = places();
    let apart = Boolean(state.morph) || state.stop !== problem.initial || state.mode !== 'optimum' || list.length !== first.n;
    for (let k = 0; k < 3 * first.n && !apart; k++) apart = Math.abs(state.Y[k] - first.lines[k]) > 1e-7;
    if (!apart && Math.abs(zoom - 1) < 1e-3) return null;
    if (apart) {
      state.stop = problem.initial;
      showStop();
      moveTo(first.lines, first.n, toPlaces(pairUp(first.lines, first.n, gathered(list), list.length), list),
        { configuration: first, mode: 'optimum', groups: groupsOf(first) }, duration);
    }
    const began = state.morph?.start ?? performance.now();
    return new Promise((resolve) => {
      restoring = { start: began, duration, zoom, resolve, arrived: false };
    });
  }

  function stepRestore(now) {
    const { start: began, duration, zoom } = restoring;
    const u = Math.min((now - began) / duration, 1);
    if (zoom !== 1) scene?.setZoom(u >= 1 ? 1 : zoom + (1 - zoom) * ease(u));
    restoring.arrived = u >= 1;
  }

  // ---- start ----------------------------------------------------------------

  scene?.setAutoRotate(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  scene?.applyColors();
  settle(first, first.lines, 'optimum', groupsOf(first));
  showStop();

  window.addEventListener('resize', () => trace.invalidate());
  connect(scene, { restore });

  if (import.meta.env.DEV) window.__app = { state, scene, trace, go, IDENTITY3 };

  function frameOfAnimation(now) {
    if (restoring) stepRestore(now);
    if (state.morph) stepMorph(now);
    if (state.dirty) {
      state.dirty = false;
      refresh();
    }
    trace.update(now, excessLevel());
    scene?.render();
    if (restoring?.arrived) {
      const { resolve } = restoring;
      restoring = null;
      resolve();
    }
    requestAnimationFrame(frameOfAnimation);
  }
  requestAnimationFrame(frameOfAnimation);
}
