import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const url = 'https://dutt.gr/downloads/woocommerce-installation.html';

test('WooCommerce installation guide is discoverable and linked in both directions', () => {
  const guide = read('downloads/woocommerce-installation.html');
  assert.ok(guide.includes(`<link rel="canonical" href="${url}">`));
  assert.ok(read('sitemap.xml').includes(`<loc>${url}</loc>`));
  assert.ok(guide.includes('<h1>Εγκατάσταση DUTT στο WooCommerce</h1>'));
  assert.ok(guide.includes('href="/downloads/integrations.html"'));
  assert.ok(read('downloads/integrations.html').includes('href="woocommerce-installation.html"'));
  assert.ok(guide.includes('Ready for Dutt pickup'));
  assert.ok(guide.includes('οι διανομές λειτουργούν σήμερα στη Λάρισα'));
});
