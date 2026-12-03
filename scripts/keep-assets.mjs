// Keeps the files of earlier versions of the site in the new version.
//
// The stylesheets, scripts and fonts in dist/assets have a fingerprint of their contents
// in their names, and every page names the files that it needs. A browser may keep a
// page for ten minutes. So for a while after a new version is published, a visitor can
// still have a page of the version before, and the files that this page names have to
// exist: without its stylesheets a page is shown as plain text, and without its scripts
// it has no figures.
//
// Run after `npm run build`, with the address of the published site:
//
//   node scripts/keep-assets.mjs https://<user>.github.io/<repository>/
//
// The script takes the list of the files of the published site, copies those that the
// new version does not have into dist/assets, and writes the list for the new version,
// dist/assets/kept.json. A file is kept for KEEP_DAYS after it was first published. If
// the published site cannot be reached, nothing is copied and the build goes on.

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const KEEP_DAYS = 7;
const MOST = 600;                         // never keep more files than this
const DIST = 'dist', ASSETS = join(DIST, 'assets'), RECORD = 'kept.json';
// A name of a file in the folder of the assets: no folders, nothing that leads elsewhere.
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.[A-Za-z0-9]+$/;
// The files that a page names: "assets/name". A stylesheet or a script names the files
// beside it as "./name".
const FILE = '([A-Za-z0-9][A-Za-z0-9._-]*\\.(?:css|js|woff2|woff|ttf|svg|png|jpg|webp))';
const IN_PAGE = new RegExp(`assets/${FILE}`, 'g'), BESIDE = new RegExp(`\\./${FILE}`, 'g');

const site = (process.argv[2] ?? '').replace(/\/*$/, '/');
if (!/^https?:\/\//.test(site)) {
  console.log('keep-assets: no address of the published site given, nothing kept');
  process.exit(0);
}

async function get(path) {
  try {
    const response = await fetch(new URL(path, site), { signal: AbortSignal.timeout(20000), cache: 'no-store' });
    return response.ok ? response : null;
  } catch {
    return null;
  }
}

/** All pages of the new version, as paths from the root of the site. */
function pages(folder = '') {
  return readdirSync(join(DIST, folder)).flatMap((entry) => {
    const path = folder ? `${folder}/${entry}` : entry;
    if (statSync(join(DIST, path)).isDirectory()) return path === 'assets' ? [] : pages(path);
    return entry.endsWith('.html') ? [path] : [];
  });
}

/**
 * The files of the published site with the time at which each was first published.
 * The site says this itself in assets/kept.json. A site from before this script does
 * not, and then the files are found by reading its pages and the files that they name.
 */
async function published() {
  const record = await get(`assets/${RECORD}`);
  if (record) {
    try {
      const { files } = await record.json();
      if (files && typeof files === 'object') return new Map(Object.entries(files));
    } catch {
      // Not a list: read the pages instead.
    }
  }
  const found = new Map(), queue = [];
  const note = (text, pattern) => {
    for (const [, name] of text.matchAll(pattern)) {
      if (!found.has(name)) {
        found.set(name, new Date().toISOString());
        queue.push(name);
      }
    }
  };
  for (const page of pages()) {
    const response = await get(page.replace(/index\.html$/, ''));
    if (response) note(await response.text(), IN_PAGE);
  }
  // Scripts name further scripts, and stylesheets name fonts.
  while (queue.length) {
    const name = queue.shift();
    if (!/\.(?:css|js)$/.test(name)) continue;
    const response = await get(`assets/${name}`);
    if (response) note(await response.text(), BESIDE);
  }
  return found;
}

const now = new Date();
const fresh = new Set(readdirSync(ASSETS).filter((name) => name !== RECORD));
const before = await published();
const files = {};
for (const name of fresh) files[name] = before.get(name) ?? now.toISOString();

let kept = 0, missing = 0, old = 0;
for (const [name, since] of before) {
  if (fresh.has(name) || !NAME.test(name) || name === RECORD) continue;
  const age = (now - new Date(since)) / 86400000;
  if (!(age < KEEP_DAYS) || Object.keys(files).length >= MOST) { old++; continue; }
  const response = await get(`assets/${name}`);
  if (!response) { missing++; continue; }
  writeFileSync(join(ASSETS, name), Buffer.from(await response.arrayBuffer()));
  files[name] = since;
  kept++;
}
writeFileSync(join(ASSETS, RECORD), `${JSON.stringify({ files }, null, 1)}\n`);
console.log(`keep-assets: ${fresh.size} files of the new version, ${kept} kept from earlier versions`
  + `${old ? `, ${old} too old` : ''}${missing ? `, ${missing} no longer there` : ''}`);

// A check of the result: every file that a page of the new version names is there.
for (const page of pages()) {
  for (const [, name] of readFileSync(join(DIST, page), 'utf8').matchAll(IN_PAGE)) {
    if (!files[name]) throw new Error(`${page} names ${name}, which is not in ${ASSETS}`);
  }
}
