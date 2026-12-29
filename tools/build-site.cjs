'use strict';

// A static publish directory keeps repository maintenance files out of the site.
// Add any new public page/asset roots here when expanding the website.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist');
const publicPaths = [
  "3dmodeling",
  "about",
  "animation",
  "contact",
  "css",
  "graphics",
  "img",
  "photography",
  "portfolio",
  "products",
  "video",
  "AlienPlanet.html",
  "CNAME",
  "favicon.ico",
  "apple-touch-icon.png",
  "index.html",
  "main.js",
  "robots.txt",
  "sitemap.xml",
  "docs/2026-Eric-Souza-Resume.pdf"
];

for (const relative of publicPaths) {
  if (!fs.existsSync(path.join(root, relative))) {
    throw new Error('Missing public site source: ' + relative);
  }
}

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

for (const relative of publicPaths) {
  const source = path.join(root, relative);
  const destination = path.join(output, relative);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.cpSync(source, destination, { recursive: true, force: false, errorOnExist: true });
}

// Render only published routes. The partials themselves stay outside dist.
const { renderPage } = require('./render-page.cjs');
function renderDirectory(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) renderDirectory(file);
    else if (entry.name === 'index.html') {
      const route = path.relative(output, file).split(path.sep).join('/');
      const html = renderPage(route);
      fs.writeFileSync(file, html);
      if (process.argv.includes('--sync')) fs.writeFileSync(path.join(root, route), html);
    }
  }
}
renderDirectory(output);
