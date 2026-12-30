import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const url = 'https://dutt.gr/blog/apotyximeni-paradosi-eshop.html';

test('failed delivery guide is discoverable and describes its scope', () => {
  const page = read('blog/apotyximeni-paradosi-eshop.html');
  assert.ok(page.includes(`<link rel="canonical" href="${url}">`));
  assert.ok(read('sitemap.xml').includes(`<loc>${url}</loc>`));
  for (const file of ['blog/index.html', 'blog/amesi-paradosi-eshop.html']) {
    assert.ok(read(file).includes('href="/blog/apotyximeni-paradosi-eshop.html"'));
  }
  const article = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(article['@type'], 'Article');
  assert.equal(article.mainEntityOfPage, url);
  assert.equal(article.author['@id'], 'https://dutt.gr/#organization');
  assert.ok(page.includes('Η DUTT εξυπηρετεί σήμερα αστικές διανομές στη Λάρισα'));
});
