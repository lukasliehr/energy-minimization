// The pages with figures: the start page with the most recent results and one page for
// each category. Each has small turning figures, one for a problem, which lead to the
// pages of the problems. To add a problem, import its description here and add a tile
// to the page of its category.

import { SphereScene } from '../shared/scene.js';
import { endGroups, linePicture, lineSceneOptions, picture, sceneOptions } from '../shared/display.js';
import { problem as eightPoints } from '../8-S2/src/problem.js';
import { problem as elevenPoints } from '../11-S2/src/problem.js';
import { problem as fourteenPoints } from '../14-S2/src/problem.js';
import { problem as sixPointsS3 } from '../6-S3/src/problem.js';
import { problem as sevenPointsS3 } from '../7-S3/src/problem.js';
import { problem as ninePointsS3 } from '../9-S3/src/problem.js';
import { problem as tenPointsS3 } from '../10-S3/src/problem.js';
import { problem as linesR3 } from '../lines-R3/src/problem.js';

const problems = {
  '8-S2': eightPoints, '11-S2': elevenPoints, '14-S2': fourteenPoints,
  '6-S3': sixPointsS3, '7-S3': sevenPointsS3, '9-S3': ninePointsS3, '10-S3': tenPointsS3,
  'lines-R3': linesR3,
};
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// Everything on the page except a page that is open: it fades and cannot be used while one is.
const body = document.body;
const parts = [...document.querySelectorAll('.masthead, .overview, .footnote')];
const tiles = [...document.querySelectorAll('.tile')];
const scenes = new Map();          // the scene of each tile that has one
let drawing = true;

for (const tile of tiles) {
  // The address in full. A relative one would change its meaning when a page opens,
  // because the window then has the address of that page.
  tile.setAttribute('href', tile.href);
  const canvas = tile.querySelector('canvas');
  const problem = problems[canvas.dataset.problem];
  try {
    const scene = problem.kind === 'lines' ? linesScene(canvas, problem) : pointsScene(canvas, problem);
    scene.setAutoRotate(!calm);
    scenes.set(tile, scene);
  } catch (error) {
    // Without WebGL the tile still shows its label and leads to the page.
    console.error(error);
  }
}

/** The figure of a problem about points: its minimizer. */
function pointsScene(canvas, problem) {
  const minimizer = problem.minimizer(problem.exponent.fixed ?? problem.exponent.initial);
  // A problem on the three-sphere is shown at the starting position of its bar.
  const { positions, faces, edges } = picture(problem, minimizer, problem.view?.frame(problem.view.initial));
  const scene = new SphereScene(canvas, { ...sceneOptions(problem), interactive: false });
  scene.applyColors();
  scene.setGroups(problem.minimizerGroups);
  scene.setPositions(positions);
  scene.setFaces(faces);
  scene.setEdges(edges);
  return scene;
}

/** The figure of a problem about lines: the configuration that its page shows at the start. */
function linesScene(canvas, problem) {
  const { n, lines, coherence, free } = problem.configurations[problem.initial];
  const count = lineSceneOptions(problem).count / 2;
  const Y = new Float64Array(3 * count), lengths = new Float64Array(count).fill(1, 0, n);
  Y.set(lines);
  const { positions, sizes, faces, edges } = linePicture(problem, Y, lengths, coherence);
  const scene = new SphereScene(canvas, { ...lineSceneOptions(problem), interactive: false });
  scene.applyColors();
  scene.setGroups(endGroups(Array.from({ length: count }, (_, k) => (k === free ? 1 : 0))));
  scene.setPositions(positions);
  scene.setSizes(sizes);
  scene.setFaces(faces);
  scene.setEdges(edges);
  return scene;
}

let frames = 0;
function frame() {
  if (drawing) for (const scene of scenes.values()) scene.render();
  // The figures appear once they are drawn: their covers go, see style.css. This waits
  // for the second picture, because a phone may show the first one a frame late.
  if (frames < 2 && ++frames === 2) body.classList.add('ready');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (import.meta.env.DEV) window.__overview = { tiles, scenes };

// ---- opening a page ---------------------------------------------------------
//
// A click on a figure opens its page in a frame that lies over the overview. The other
// figures fade. The frame starts so small that the sphere of the page lies exactly on
// the sphere of the figure, seen from the same direction, and grows until the page
// fills the window. Closing the page runs the same motion backwards. The page takes
// part in this, see shared/framed.js.
//
// While a page is open the window has the address of that page. So reloading it, or
// passing the address on, gives the page itself, and the back button of the browser
// closes the page.
//
// The page is fetched already when the pointer goes down on a figure, a moment before
// the click, so that it is there sooner.

const FADE = 110;                  // the other figures go, in milliseconds, as in style.css
const GROW = 400;
const REVEAL = 120;                // the controls of the page appear this long after the frame starts to grow
const SHRINK = 400;
const SETTLE = 480;                // the same when the points of the page have to go back to the minimizer on the way
const SWAP = 80;                   // the figure takes over from the frame
const PATIENCE = 6000;             // a page that is not there by then is loaded in the ordinary way
const UNUSED = 3000;               // a page that was fetched ahead is dropped if no click follows
const EASE = 'cubic-bezier(0.6, 0, 0.2, 1)';
const EASE_OUT = 'cubic-bezier(0.3, 0, 0.1, 1)';   // starts at once and comes to rest softly

const home = window.location.href;
const title = document.title;
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, Math.max(0, milliseconds)));
let shown = null;                  // the page that is open: { tile, frame, phase, since, leaving }
let ahead = null;                  // a page that is fetched ahead of the click: { tile, frame }

// With a modifier key the browser opens the page in a new tab or window.
const plain = (event) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

for (const tile of tiles) {
  tile.addEventListener('pointerdown', (event) => {
    if (plain(event)) prepare(tile);
  });
  tile.addEventListener('click', (event) => {
    if (!plain(event)) return;
    event.preventDefault();
    if (shown) return;
    window.history.pushState({ page: true }, '', tile.getAttribute('href'));
    open(tile);
  });
  tile.addEventListener('blur', () => tile.classList.remove('quiet'));
}

window.addEventListener('message', (event) => {
  if (event.origin !== window.location.origin) return;
  const type = event.data?.type;
  const from = (entry) => entry && event.source === entry.frame.contentWindow;
  if (type === 'page:ready' && (from(ahead) || from(shown))) (from(ahead) ? ahead : shown).frame.dataset.ready = 'yes';
  if (!from(shown)) return;
  if (type === 'page:ready') arrive(shown);
  if (type === 'page:close') dismiss(event.data.keys === true);
});
window.addEventListener('keydown', (event) => {
  // A key shows where the keyboard is, see leave().
  for (const tile of tiles) tile.classList.remove('quiet');
  if (event.key === 'Escape' && shown) dismiss(true);
});
window.addEventListener('popstate', follow);

/** Show what the address of the window says: a page or the overview. */
function follow() {
  const address = window.location.origin + window.location.pathname;
  const tile = tiles.find((candidate) => candidate.getAttribute('href') === address);
  if (tile && !shown) open(tile);
  else if (!tile && shown) leave(shown);
}

/** Close the page because the page asks for it, keys: with the keyboard. */
function dismiss(keys) {
  if (shown) shown.keys = keys;
  if (window.history.state?.page) {
    window.history.back();         // the address changes, and follow() closes the page
  } else {
    window.history.replaceState(null, '', home);
    leave(shown);
  }
}

/** A frame with the page of a tile. It cannot be seen or used until the page has arrived. */
function frameOf(tile) {
  const frame = document.createElement('iframe');
  frame.className = 'page-frame';
  frame.dataset.role = 'page';
  frame.title = tile.getAttribute('aria-label');
  frame.inert = true;
  frame.src = tile.getAttribute('href');
  document.body.append(frame);
  return frame;
}

/** Fetch the page of a tile ahead of the click that is likely to follow. */
function prepare(tile) {
  if (shown || ahead?.tile === tile) return;
  ahead?.frame.remove();
  const entry = { tile, frame: frameOf(tile) };
  ahead = entry;
  setTimeout(() => {
    if (ahead !== entry) return;
    entry.frame.remove();
    ahead = null;
  }, UNUSED);
}

function open(tile) {
  if (ahead && ahead.tile !== tile) ahead.frame.remove();
  const frame = ahead?.tile === tile ? ahead.frame : frameOf(tile);
  ahead = null;
  const page = { tile, frame, phase: 'loading', since: performance.now(), leaving: false };
  shown = page;
  tile.classList.add('chosen');
  body.classList.add('away');
  for (const part of parts) part.inert = true;
  if (frame.dataset.ready) arrive(page);
  // If the page does not answer, load it in the ordinary way. The window has its address already.
  setTimeout(() => {
    if (shown === page && page.phase === 'loading') window.location.reload();
  }, PATIENCE);
}

/** The transform of the frame that puts the sphere of the page on the sphere of its figure. */
function onFigure({ tile, frame }) {
  const scene = scenes.get(tile), large = frame.contentWindow.page.circle();
  if (calm || !scene || !large) return null;
  const box = tile.querySelector('canvas').getBoundingClientRect(), small = scene.circle();
  const scale = small.radius / large.radius;
  const x = box.left + small.x - scale * large.x, y = box.top + small.y - scale * large.y;
  return `translate(${x}px, ${y}px) scale(${scale})`;
}

/** The page has drawn its first picture: put it on the figure and let it grow. */
async function arrive(page) {
  if (page.phase !== 'loading') return;
  page.phase = 'opening';
  // The other figures have to be gone before the frame covers their places.
  await wait(FADE - (performance.now() - page.since));
  const { tile, frame } = page, inside = frame.contentWindow.page;
  const start = onFigure(page);
  if (start) inside.look(scenes.get(tile).direction());
  frame.style.opacity = '1';
  tile.classList.add('covered');
  drawing = false;
  document.title = frame.contentDocument.title;
  setTimeout(() => inside.reveal(), start ? REVEAL : 0);
  const motion = start
    ? frame.animate([{ transform: start }, { transform: 'none' }], { duration: GROW, easing: EASE_OUT })
    : frame.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 2 * FADE, easing: 'ease' });
  await motion.finished;
  page.phase = 'open';
  frame.style.pointerEvents = 'auto';
  frame.inert = false;
  frame.focus();
  if (page.leaving) leave(page);
}

/** Close the page: the frame shrinks back onto the figure, and the other figures return. */
async function leave(page) {
  if (page.phase === 'opening') {
    page.leaving = true;           // arrive() closes the page as soon as it is open
    return;
  }
  if (page.phase === 'closing') return;
  const { tile, frame } = page, arrived = page.phase === 'open';
  page.phase = 'closing';
  document.title = title;
  if (arrived) {
    const inside = frame.contentWindow.page, scene = scenes.get(tile);
    frame.style.pointerEvents = 'none';
    frame.inert = true;
    inside.conceal();
    drawing = true;
    const end = onFigure(page);
    if (end) {
      // On the way the page goes back to what the figure shows: the minimizer as at the
      // start. So the figure can take over without a jump.
      const settled = inside.restore(SETTLE);
      const motion = frame.animate([{ transform: 'none' }, { transform: end }], { duration: settled ? SETTLE : SHRINK, easing: EASE, fill: 'forwards' });
      await Promise.all([motion.finished, settled]);
      // The figure goes on from the direction in which the page shows the sphere now.
      scene.setDirection(inside.direction());
      scene.render();
    }
    tile.classList.remove('covered');
    await frame.animate([{ opacity: 1 }, { opacity: 0 }], { duration: end ? SWAP : 2 * FADE, easing: 'ease', fill: 'forwards' }).finished;
  }
  frame.remove();
  tile.classList.remove('chosen');
  body.classList.remove('away');
  for (const part of parts) part.inert = false;
  // The keyboard goes on from the figure. The frame that marks this is drawn only if the
  // page was closed with the keyboard: after a tap or a click a phone would draw it too.
  tile.classList.toggle('quiet', !page.keys);
  tile.focus({ preventScroll: true });
  shown = null;
  follow();                        // the address may have changed in the meantime
}
