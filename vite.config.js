import { defineConfig } from 'vite';

// Each visualization is a page of its own in a folder named after its problem,
// for example 8-S2 for eight points on the sphere S^2. The code that the pages
// have in common is in shared/. To add a page, create the folder with an
// index.html and a description of the problem, list it under input and in
// overview/main.js, and add its figure to the page of its category: S2, S3 or
// lines. The start page, index.html, has the figures of the most recent pages.
//
// A relative base lets the built site run from any path,
// for example https://<user>.github.io/<repository>/.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      input: {
        index: 'index.html',
        S2: 'S2/index.html',
        S3: 'S3/index.html',
        lines: 'lines/index.html',
        links: 'links/index.html',
        about: 'about/index.html',
        'lines-R3': 'lines-R3/index.html',
        '6-S3': '6-S3/index.html',
        '7-S3': '7-S3/index.html',
        '8-S2': '8-S2/index.html',
        '9-S3': '9-S3/index.html',
        '10-S3': '10-S3/index.html',
        '11-S2': '11-S2/index.html',
        '14-S2': '14-S2/index.html',
      },
    },
  },
});
