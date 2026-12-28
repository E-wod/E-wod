'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const version = 'shared27';

// Expand shared markup at build time so all routes work without client-side includes.
function renderPage(relative) {
  const route = '/' + relative.replace(/index\.html$/, '');
  const prefix = '../'.repeat(relative.split('/').length - 1);
  function expand(html, stack = []) {
    return html.replace(/{{include ([\w/-]+)}}/g, (_, name) => {
      if (stack.includes(name)) throw new Error('Circular include: ' + name);
      const file = path.join(__dirname, 'partials', name + '.html');
      let content = fs.readFileSync(file, 'utf8').replace(/\r?\n$/, '');
      if (name === 'header') {
        content = content.replace(/href="(\/[^/]+\/)"/g, (link, target) => {
          if (route === target) return link + ' aria-current="page"';
          if (route.startsWith(target)) return link + ' aria-current="location"';
          return link;
        });
      }
      return expand(content, [...stack, name]);
    });
  }
  const html = expand(fs.readFileSync(path.join(root, relative), 'utf8'))
    .replaceAll('{{root}}', prefix).replaceAll('{{version}}', version);
  if (html.includes('{{')) throw new Error('Unresolved template in ' + relative);
  return html;
}

module.exports = { renderPage };
