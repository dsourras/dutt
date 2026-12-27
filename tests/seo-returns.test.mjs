import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const path = '/blog/epistrofes-eshop-courier.html';
const url = 'https://dutt.gr' + path;
const page = read(path.slice(1));

test('returns guide is discoverable and identifies its publisher', () => {
  assert.ok(page.includes(`<link rel="canonical" href="${url}">`));
  assert.ok(read('sitemap.xml').includes(`<loc>${url}</loc>`));
  for (const file of ['blog/index.html', 'blog/amesi-paradosi-eshop.html']) {
    assert.ok(read(file).includes(`href="${path}"`), file);
  }
  const data = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data['@type'], 'Article');
  assert.equal(data.mainEntityOfPage, url);
  assert.equal(data.publisher['@id'], 'https://dutt.gr/#organization');
});

test('returns guide explains availability and links to official guidance', () => {
  assert.match(page, /σήμερα αστικές διανομές στη Λάρισα/);
  assert.ok(page.includes('https://europa.eu/youreurope/citizens/consumers/shopping/returns/faq/index_el.htm'));
  assert.equal((page.match(/<h1>/g) || []).length, 1);
});
