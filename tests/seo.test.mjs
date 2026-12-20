import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(path.join(root, file), 'utf8');
const pages = ['astikes-dianomes.html', 'courier-larisa.html', 'blog/index.html', 'blog/amesi-paradosi-eshop.html', 'blog/epilogi-courier-epixeiriseis.html'];

test('Greek pages are discoverable, canonical and have descriptive metadata', () => {
  const sitemap = read('sitemap.xml');
  assert.match(read('robots.txt'), /Sitemap: https:\/\/dutt\.gr\/sitemap\.xml/);
  for (const file of pages) {
    const url = `https://dutt.gr/${file === 'blog/index.html' ? 'blog/' : file}`;
    const html = read(file);
    assert.match(html, /<html lang="el">/);
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
    assert.ok(sitemap.includes(`<loc>${url}</loc>`));
    assert.match(html, /<title>[^<]+<\/title>/);
    assert.match(html, /<meta name="description" content="[^"]+">/);
    assert.equal((html.match(/<h1>/g) || []).length, 1);
  }
  assert.match(read('index.html'), /href="\/courier-larisa\.html"/);
  assert.match(read('index.html'), /href="\/astikes-dianomes\.html"/);
  assert.match(read('index.html'), /href="\/blog\/"/);
});

test('national service information distinguishes current coverage from future expansion', () => {
  const page = read('astikes-dianomes.html');
  assert.match(page, /λειτουργεί προς το παρόν στη Λάρισα/);
  assert.match(page, /δεν εξυπηρετούνται προς το παρόν/);
  assert.match(page, /Αθήνα, τη Θεσσαλονίκη/);
  assert.match(page, /χωρίς να έχει ανακοινωθεί ημερομηνία/);
});

test('internal page and sitemap destinations exist in the release tree', () => {
  for (const file of pages) {
    for (const [, href] of read(file).matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      const pathname = href.split('#')[0];
      if (!pathname || pathname === '/') continue;
      const target = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
      assert.ok(existsSync(path.join(root, target)), `${file}: ${href}`);
    }
  }
  for (const [, url] of read('sitemap.xml').matchAll(/<loc>https:\/\/dutt\.gr(.*?)<\/loc>/g)) {
    const target = !url || url === '/' ? '/index.html' : url.endsWith('/') ? `${url}index.html` : url;
    assert.ok(existsSync(path.join(root, target)), `sitemap: ${url}`);
  }
});

test('organization identity and social profiles are machine-readable and visible', () => {
  const html = read('courier-larisa.html');
  const json = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1];
  const org = JSON.parse(json);
  assert.equal(org['@type'], 'Organization');
  assert.equal(org.name, 'DUTT');
  assert.equal(org.url, 'https://dutt.gr/');
  assert.equal(org.email, 'info@dutt.gr');
  assert.equal(org.address.addressLocality, 'Λάρισα');
  for (const url of org.sameAs) assert.ok(html.includes(`href="${url}"`));
  assert.match(html, /Συχνές ερωτήσεις/);
});
