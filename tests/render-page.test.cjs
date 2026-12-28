const test = require('node:test');
const assert = require('node:assert/strict');
const { renderPage } = require('../tools/render-page.cjs');

test('navigation retains page and section state at each depth', () => {
  for (const [file, current] of [
    ['index.html', null],
    ['products/index.html', 'page'],
    ['products/hoodies/index.html', 'location'],
    ['graphics/branding/index.html', null],
  ]) {
    const header = renderPage(file).match(/<header[\s\S]*?<\/header>/)[0];
    assert.equal((header.match(/aria-current=/g) || []).length, current ? 1 : 0);
    if (current) assert.ok(header.includes('href="/products/" aria-current="' + current + '"'));
  }
});

test('gallery markup resolves assets at both route depths', () => {
  const overview = renderPage('3dmodeling/index.html');
  const detail = renderPage('3dmodeling/characters/index.html');
  const group = detail.match(/<section class="project-group"[\s\S]*?<\/section>/)[0];
  assert.ok(group.includes('../../img/'));
  assert.ok(overview.includes(group.replaceAll('../../', '../')));
});
