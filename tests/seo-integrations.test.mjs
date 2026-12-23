import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const page = read('downloads/integrations.html');
const url = 'https://dutt.gr/downloads/integrations.html';

test('integration page identifies its canonical URL and publisher', () => {
  assert.ok(page.includes(`<link rel="canonical" href="${url}">`));
  assert.ok(read('sitemap.xml').includes(`<loc>${url}</loc>`));
  const data = JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.equal(data['@type'], 'WebPage');
  assert.equal(data.url, url);
  assert.equal(data.publisher['@id'], 'https://dutt.gr/#organization');
});

test('integration guidance links to public pages and states current coverage', () => {
  assert.match(page, /Οι διανομές λειτουργούν σήμερα στη Λάρισα/);
  for (const [link, file] of [['/blog/amesi-paradosi-eshop.html', 'blog/amesi-paradosi-eshop.html'], ['/business/', 'business/index.html']]) {
    assert.ok(page.includes(`href="${link}"`));
    assert.ok(existsSync(new URL('../' + file, import.meta.url)));
  }
});
