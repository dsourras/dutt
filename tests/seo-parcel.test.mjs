import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const file = 'blog/pos-stelno-dema-courier.html';
const url = 'https://dutt.gr/' + file;
const page = read(file);

test('parcel guide is discoverable and identifies its publisher and canonical URL', () => {
  assert.match(page, /<html lang="el">/);
  assert.equal((page.match(/<h1>/g) || []).length, 1);
  assert.ok(page.includes(`<link rel="canonical" href="${url}">`));
  assert.ok(read('sitemap.xml').includes(`<loc>${url}</loc>`));
  for (const source of ['blog/index.html', 'courier-larisa.html']) {
    assert.ok(read(source).includes(`href="/${file}"`), source);
  }
  const article = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(article['@type'], 'Article');
  assert.equal(article.mainEntityOfPage, url);
  assert.equal(article.author['@id'], 'https://dutt.gr/#organization');
});

test('parcel advice links to current terms and describes confirmed coverage and vehicle limits', () => {
  assert.match(page, /Η υπηρεσία λειτουργεί σήμερα στη Λάρισα/);
  assert.match(page, /45 × 45 × 45 cm/);
  assert.match(page, /20 kg/);
  for (const anchor of ['el-items', 'el-prohibited', 'pricing', 'el-delivery']) {
    assert.ok(read('service-terms.html').includes(`id="${anchor}"`), anchor);
  }
  for (const anchor of ['el-prohibited', 'pricing', 'el-delivery']) {
    assert.ok(page.includes(`href="/service-terms.html#${anchor}"`), anchor);
  }
});
