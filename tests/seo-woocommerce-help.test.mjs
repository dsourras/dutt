import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

test('checkout help explains shipping zone order and links to WooCommerce documentation', () => {
  const page = readFileSync(new URL('../downloads/woocommerce-installation.html', import.meta.url), 'utf8');
  assert.ok(page.includes('Γιατί δεν εμφανίζεται η DUTT στο checkout;'));
  assert.ok(page.includes('την πρώτη ζώνη που ταιριάζει'));
  assert.ok(page.includes('https://woocommerce.com/document/setting-up-shipping-zones/'));
  assert.ok(page.includes('χωρίς το Merchant Key'));
});
